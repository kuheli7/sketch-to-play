import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";
import { CONFIG } from "./config.js";
import { validateGrid, adaptGridFallback, SAMPLE_LEVELS } from "./lib/grid.js";
import {
  generateLevelFromSketch,
  adaptLevelWithCoach,
  transcribeIdeaAudio
} from "./lib/gemini.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();

app.use(express.json({ limit: "15mb" }));
app.use(express.static(path.join(__dirname, "public")));
app.use("/samples", express.static(path.join(__dirname, "samples")));

// Lightweight in-memory per-IP rate limiter to protect hackathon quota
const rateBuckets = new Map();
function apiRateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || "local";
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || now - entry.windowStart > CONFIG.RATE_LIMIT_WINDOW_MS) {
    rateBuckets.set(ip, { windowStart: now, count: 1 });
    return next();
  }
  entry.count += 1;
  if (entry.count > CONFIG.RATE_LIMIT_MAX_REQUESTS) {
    return res.status(429).json({
      error: "Too many requests — take a quick breath and try again in a few seconds!"
    });
  }
  return next();
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: CONFIG.MAX_IMAGE_BYTES,
    files: 2
  },
  fileFilter: (_req, file, cb) => {
    const isImage = file.fieldname === "image" && /^image\//i.test(file.mimetype);
    const isAudio = file.fieldname === "audio" && /^audio\//i.test(file.mimetype);
    if (isImage || isAudio) return cb(null, true);
    return cb(new Error(`Unsupported upload field or mime type: ${file.fieldname} (${file.mimetype})`));
  }
});

function parseDataUrl(dataUrl, expectedPrefix) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1].toLowerCase();
  if (!mimeType.startsWith(expectedPrefix)) return null;
  const buffer = Buffer.from(match[2], "base64");
  return { buffer, mimeType };
}

function findEntityCoord(grid, target) {
  for (let y = 0; y < grid.length; y++) {
    const x = grid[y].indexOf(target);
    if (x !== -1) return { x, y };
  }
  return null;
}

function clampNum(val, min, max, fallback) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  return Number(Math.min(max, Math.max(min, n)).toFixed(2));
}

function clampPhysics(raw = {}) {
  const p = raw && typeof raw === "object" ? raw : {};
  const lapsRaw = Number(p.laps);
  const laps = Number.isFinite(lapsRaw) ? Math.min(3, Math.max(1, Math.round(lapsRaw))) : 1;
  return {
    speed: clampNum(p.speed, 0.6, 1.6, 1.0),
    drift: clampNum(p.drift, 0.6, 1.6, 1.0),
    gravity: clampNum(p.gravity, 0.6, 1.6, 1.0),
    jumpForce: clampNum(p.jumpForce, 0.6, 1.6, 1.0),
    fireRate: clampNum(p.fireRate, 0.6, 1.6, 1.0),
    laps
  };
}

function tunePhysicsFallback(raw, targetDifficulty) {
  const base = clampPhysics(raw);
  if (targetDifficulty === "easier") {
    return clampPhysics({
      ...base,
      speed: base.speed * 0.92,
      gravity: base.gravity * 0.88,
      jumpForce: base.jumpForce * 1.08,
      fireRate: base.fireRate * 1.15
    });
  }
  return clampPhysics({
    ...base,
    speed: base.speed * 1.12,
    gravity: base.gravity * 1.06,
    fireRate: base.fireRate * 0.95
  });
}

function pickSampleFallback(preferredMode, note) {
  const sample =
    SAMPLE_LEVELS.find(s => s.gameMode === preferredMode) || SAMPLE_LEVELS[0];
  const validated = validateGrid(sample.grid, { gameMode: sample.gameMode });
  return {
    title: sample.title,
    story: sample.story,
    theme: sample.theme,
    gameMode: sample.gameMode,
    fallbackGenre: sample.fallbackGenre || "quest",
    physics: clampPhysics(sample.physics),
    sprites: sample.sprites,
    grid: validated.grid,
    fixes: validated.fixes,
    sketchNotes: sample.sketchNotes,
    voiceSummary: "",
    customGame: sample.customGame || null,
    decision: null,
    interactionId: null,
    stats: validated.stats,
    source: "sample",
    model: "sample-fallback",
    buildMs: 0,
    note
  };
}

app.get("/healthz", (_req, res) => {
  res.status(200).type("text/plain").send("ok");
});

app.get("/api/samples", (_req, res) => {
  res.json({ samples: SAMPLE_LEVELS });
});

app.post(
  "/api/level",
  apiRateLimit,
  (req, res, next) => {
    if (req.is("multipart/form-data")) {
      upload.fields([
        { name: "image", maxCount: 1 },
        { name: "audio", maxCount: 1 }
      ])(req, res, err => {
        if (err) {
          return res.status(400).json({ error: err.message || "Invalid file upload" });
        }
        next();
      });
    } else {
      next();
    }
  },
  async (req, res) => {
    const preferredMode = CONFIG.ALLOWED_MODES.includes(req.body?.preferredMode)
      ? req.body.preferredMode
      : "auto";
    const userPrompt = String(req.body?.prompt || "").trim().slice(0, CONFIG.MAX_PROMPT_CHARS);

    let imageBuffer = req.files?.image?.[0]?.buffer || null;
    let imageMimeType = req.files?.image?.[0]?.mimetype || null;
    if (!imageBuffer && req.body?.imageDataUrl) {
      const parsedImg = parseDataUrl(req.body.imageDataUrl, "image/");
      if (parsedImg) {
        imageBuffer = parsedImg.buffer;
        imageMimeType = parsedImg.mimeType;
      }
    }

    let audioBuffer = req.files?.audio?.[0]?.buffer || null;
    let audioMimeType = req.files?.audio?.[0]?.mimetype || null;
    if (!audioBuffer && req.body?.audioDataUrl) {
      const parsedAudio = parseDataUrl(req.body.audioDataUrl, "audio/");
      if (parsedAudio) {
        audioBuffer = parsedAudio.buffer;
        audioMimeType = parsedAudio.mimeType;
      }
    }

    if (audioBuffer && audioBuffer.length > CONFIG.MAX_AUDIO_BYTES) {
      audioBuffer = null;
      audioMimeType = null;
    }

    if (!imageBuffer && !userPrompt && !audioBuffer) {
      return res.status(400).json({
        error: "Please snap or upload a drawing (or describe your game idea) first!"
      });
    }

    const tStart = Date.now();
    try {
      const { data, decision, interactionId, model } = await generateLevelFromSketch({
        imageBuffer,
        imageMimeType,
        audioBuffer,
        audioMimeType,
        userPrompt,
        preferredMode
      });

      const fallbackGenre = CONFIG.BUILT_IN_ENGINES.includes(data.fallbackGenre)
        ? data.fallbackGenre
        : "blaster";

      let chosenMode =
        preferredMode !== "auto"
          ? preferredMode
          : CONFIG.ALLOWED_MODES.includes(data.gameMode)
            ? data.gameMode
            : "quest";

      let customGame = null;
      if (chosenMode === "custom") {
        if (data.customGame?.code) {
          customGame = {
            genreLabel: String(data.customGame.genreLabel || "Custom Arcade").slice(0, 32),
            controlsHint: String(data.customGame.controlsHint || "Arrow keys / WASD + Action / Tap").slice(0, 110),
            code: data.customGame.code
          };
        } else {
          chosenMode = fallbackGenre;
        }
      }

      const chosenTheme = CONFIG.ALLOWED_THEMES.includes(data.theme)
        ? data.theme
        : "pastel";

      const gridValidationMode = chosenMode === "custom" ? fallbackGenre : chosenMode;
      const validated = validateGrid(data.grid, { gameMode: gridValidationMode });
      if (!validated.ok) {
        return res.json(
          pickSampleFallback(
            chosenMode,
            "Gemini had trouble tracing that sketch, so we loaded a sample game you can tweak!"
          )
        );
      }

      const buildMs = Date.now() - tStart;
      console.log(
        JSON.stringify({
          severity: "INFO",
          event: "api_level",
          source: "gemini",
          model,
          chosenMode,
          fixesCount: validated.fixes.length,
          hasCustomGame: Boolean(customGame),
          buildMs
        })
      );

      return res.json({
        title: String(data.title || "My Sketch Game").slice(0, 40),
        story: String(
          data.story || "Guide your hero past the hazards and reach the goal!"
        ).slice(0, 320),
        theme: chosenTheme,
        gameMode: chosenMode,
        fallbackGenre,
        physics: clampPhysics(data.physics),
        sprites: {
          hero: data.heroEmoji || "🦊",
          coin: data.coinEmoji || "🪙",
          foe: data.foeEmoji || "👾",
          goal: data.goalEmoji || "🏁",
          coinLabel: String(data.coinLabel || "Coins").slice(0, 24),
          foeLabel: String(data.foeLabel || "Foes").slice(0, 24)
        },
        grid: validated.grid,
        fixes: validated.fixes,
        sketchNotes: String(data.sketchNotes || "").slice(0, 200),
        voiceSummary: String(data.voiceSummary || userPrompt || "").slice(0, 240),
        customGame,
        decision,
        interactionId,
        stats: validated.stats,
        source: "gemini",
        model,
        buildMs,
        note: null
      });
    } catch (err) {
      console.error(
        JSON.stringify({
          severity: "WARNING",
          event: "api_level_fallback",
          error: String(err?.message || err)
        })
      );
      return res.json(
        pickSampleFallback(
          preferredMode === "auto" ? "quest" : preferredMode,
          "Gemini was busy, so we loaded a playable sample game — feel free to edit or retry!"
        )
      );
    }
  }
);

app.post("/api/adapt", apiRateLimit, async (req, res) => {
  const {
    grid,
    deaths = 0,
    timeSec = 0,
    coins = 0,
    totalCoins = 0,
    won = false,
    requestedMode = "auto",
    gameMode = "quest",
    title = "My Game",
    previousInteractionId = null,
    physics = null,
    customGame = null
  } = req.body || {};

  const safeMode = CONFIG.ALLOWED_MODES.includes(gameMode) ? gameMode : "quest";
  const baseCheck = validateGrid(grid, {
    gameMode: safeMode === "custom" ? "quest" : safeMode
  });
  if (!baseCheck.ok) {
    return res.status(400).json({ error: "Invalid grid provided for adaptation." });
  }

  const origGrid = baseCheck.grid;
  const origP = findEntityCoord(origGrid, "P");
  const origF = findEntityCoord(origGrid, "F");
  const tStart = Date.now();

  try {
    const { data, customGame: adaptedCustom, target, interactionId, model } = await adaptLevelWithCoach({
      grid: origGrid,
      deaths: Number(deaths) || 0,
      timeSec: Number(timeSec) || 0,
      coins: Number(coins) || 0,
      totalCoins: Number(totalCoins) || 0,
      won: Boolean(won),
      requestedMode,
      gameMode: safeMode,
      title: String(title || "My Game").slice(0, 40),
      previousInteractionId: typeof previousInteractionId === "string" ? previousInteractionId : null,
      physics,
      customGame
    });

    let candidate = Array.isArray(data.grid) ? data.grid : [];
    const sameShape =
      candidate.length === origGrid.length &&
      candidate.every(r => typeof r === "string" && r.length === origGrid[0].length);

    let validated;
    if (sameShape) {
      const pinned = candidate.map(r => [...r.replace(/[PF]/g, ".")]);
      if (origP) pinned[origP.y][origP.x] = "P";
      if (origF) pinned[origF.y][origF.x] = "F";
      validated = validateGrid(pinned.map(r => r.join("")), {
        gameMode: safeMode === "custom" ? "quest" : safeMode
      });
    }

    if (!validated || !validated.ok) {
      if (safeMode === "custom" && adaptedCustom) {
        validated = baseCheck;
      } else {
        throw new Error("Adapted grid failed validation");
      }
    }

    const change = data.difficultyChange || target;
    const difficultyScale = change === "easier" ? 0.8 : change === "harder" ? 1.22 : 1.0;

    return res.json({
      grid: validated.grid,
      physics: clampPhysics(data.physics || physics),
      customGame: adaptedCustom || (safeMode === "custom" ? customGame : null),
      difficultyScale,
      interactionId,
      hint: String(data.hint || "Keep going — watch the rhythm!").slice(0, 120),
      difficultyChange: change,
      fixes: validated.fixes,
      stats: validated.stats,
      source: "gemini",
      model,
      buildMs: Date.now() - tStart
    });
  } catch (err) {
    console.warn(`[api/adapt] fallback triggered: ${err?.message || err}`);
    const target =
      requestedMode === "easier" || requestedMode === "harder"
        ? requestedMode
        : deaths >= 3 || !won
          ? "easier"
          : "harder";
    const fb = adaptGridFallback(origGrid, target, safeMode === "custom" ? "quest" : safeMode);
    const difficultyScale = target === "easier" ? 0.8 : 1.22;
    return res.json({
      grid: fb.grid,
      physics: tunePhysicsFallback(physics, target),
      customGame: safeMode === "custom" ? customGame : null,
      difficultyScale,
      interactionId: null,
      hint: fb.hint,
      difficultyChange: target,
      fixes: [],
      source: "fallback",
      model: "local-coach",
      buildMs: Date.now() - tStart
    });
  }
});

app.post(
  "/api/voice",
  apiRateLimit,
  (req, res, next) => {
    if (req.is("multipart/form-data")) {
      upload.single("audio")(req, res, err => {
        if (err) return res.status(400).json({ error: err.message });
        next();
      });
    } else {
      next();
    }
  },
  async (req, res) => {
    let audioBuffer = req.file?.buffer || null;
    let audioMimeType = req.file?.mimetype || null;
    if (!audioBuffer && req.body?.audioDataUrl) {
      const parsed = parseDataUrl(req.body.audioDataUrl, "audio/");
      if (parsed) {
        audioBuffer = parsed.buffer;
        audioMimeType = parsed.mimeType;
      }
    }
    if (!audioBuffer || audioBuffer.length === 0) {
      return res.status(400).json({ error: "No audio received." });
    }
    if (audioBuffer.length > CONFIG.MAX_AUDIO_BYTES) {
      return res.status(400).json({ error: "Voice clip is too long (max 3 MB)." });
    }
    try {
      const result = await transcribeIdeaAudio({ audioBuffer, audioMimeType });
      return res.json({ text: result.text, model: result.model, source: "gemini" });
    } catch (err) {
      console.warn(`[api/voice] failed: ${err?.message || err}`);
      return res.json({ text: "", source: "fallback" });
    }
  }
);

app.get("/print.html", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "print.html"));
});

// Start server only when executed directly (so test scripts can import `app`)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  app.listen(CONFIG.PORT, "0.0.0.0", () => {
    console.log(`Sketch-to-Play listening on http://localhost:${CONFIG.PORT}`);
  });
}

export { app };
