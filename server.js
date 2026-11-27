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

function pickSampleFallback(preferredMode, note) {
  const sample =
    SAMPLE_LEVELS.find(s => s.gameMode === preferredMode) || SAMPLE_LEVELS[0];
  const validated = validateGrid(sample.grid, { gameMode: sample.gameMode });
  return {
    title: sample.title,
    story: sample.story,
    theme: sample.theme,
    gameMode: sample.gameMode,
    sprites: sample.sprites,
    grid: validated.grid,
    fixes: validated.fixes,
    sketchNotes: sample.sketchNotes,
    voiceSummary: "",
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
      const { data, model } = await generateLevelFromSketch({
        imageBuffer,
        imageMimeType,
        audioBuffer,
        audioMimeType,
        userPrompt,
        preferredMode
      });

      const chosenMode =
        preferredMode !== "auto"
          ? preferredMode
          : CONFIG.ALLOWED_MODES.includes(data.gameMode)
            ? data.gameMode
            : "quest";

      const chosenTheme = CONFIG.ALLOWED_THEMES.includes(data.theme)
        ? data.theme
        : "pastel";

      const validated = validateGrid(data.grid, { gameMode: chosenMode });
      if (!validated.ok) {
        return res.json(
          pickSampleFallback(
            chosenMode,
            "Gemini had trouble tracing that sketch, so we loaded a sample level you can tweak!"
          )
        );
      }

      return res.json({
        title: String(data.title || "My Sketch Maze").slice(0, 40),
        story: String(
          data.story || "Guide your hero past the traps and reach the goal!"
        ).slice(0, 320),
        theme: chosenTheme,
        gameMode: chosenMode,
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
        stats: validated.stats,
        source: "gemini",
        model,
        buildMs: Date.now() - tStart,
        note: null
      });
    } catch (err) {
      console.error(`[api/level] fallback triggered: ${err?.message || err}`);
      return res.json(
        pickSampleFallback(
          preferredMode === "auto" ? "quest" : preferredMode,
          "Gemini was busy, so we loaded a playable sample maze — feel free to edit or retry!"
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
    title = "My Maze"
  } = req.body || {};

  const safeMode = CONFIG.ALLOWED_MODES.includes(gameMode) ? gameMode : "quest";
  const baseCheck = validateGrid(grid, { gameMode: safeMode });
  if (!baseCheck.ok) {
    return res.status(400).json({ error: "Invalid grid provided for adaptation." });
  }

  const origGrid = baseCheck.grid;
  const origP = findEntityCoord(origGrid, "P");
  const origF = findEntityCoord(origGrid, "F");
  const tStart = Date.now();

  try {
    const { data, target, model } = await adaptLevelWithCoach({
      grid: origGrid,
      deaths: Number(deaths) || 0,
      timeSec: Number(timeSec) || 0,
      coins: Number(coins) || 0,
      totalCoins: Number(totalCoins) || 0,
      won: Boolean(won),
      requestedMode,
      gameMode: safeMode,
      title: String(title || "My Maze").slice(0, 40)
    });

    // Enforce exact same width/height and preserve P & F positions
    let candidate = Array.isArray(data.grid) ? data.grid : [];
    const sameShape =
      candidate.length === origGrid.length &&
      candidate.every(r => typeof r === "string" && r.length === origGrid[0].length);

    if (!sameShape) {
      throw new Error("Adapted grid changed dimensions");
    }

    // Re-pin P and F to exact original coordinates before validateGrid
    const pinned = candidate.map(r => [...r.replace(/[PF]/g, ".")]);
    if (origP) pinned[origP.y][origP.x] = "P";
    if (origF) pinned[origF.y][origF.x] = "F";

    const validated = validateGrid(pinned.map(r => r.join("")), { gameMode: safeMode });
    if (!validated.ok) {
      throw new Error("Adapted grid failed path validation");
    }

    return res.json({
      grid: validated.grid,
      hint: String(data.hint || "Keep going — watch the enemy rhythm!").slice(0, 120),
      difficultyChange: data.difficultyChange || target,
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
    const fb = adaptGridFallback(origGrid, target, safeMode);
    return res.json({
      grid: fb.grid,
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
