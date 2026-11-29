import "dotenv/config";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import multer from "multer";
import { CONFIG } from "./config.js";
import {
  validateGrid,
  adaptGridFallback,
  buildFiveLevelPack,
  MODE_REMIX_DEFAULTS,
  SAMPLE_LEVELS
} from "./lib/grid.js";
import {
  generateLevelFromSketch,
  generateNextStagesInBackground,
  adaptLevelWithCoach,
  transcribeIdeaAudio,
  synthesizeSpeech,
  inferFallbackMode,
  inferDifficultyFromRequest,
  isObviouslyUnsafePrompt,
  sanitizeBoundingBox,
  sanitizeHeroEmoji,
  sanitizePalette,
  sanitizeTwist,
  getDefaultPaletteForTheme,
  safeErrorMessage
} from "./lib/gemini.js";
import { registerMediaRoutes } from "./lib/media.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set("trust proxy", 1);

app.use(express.json({ limit: "15mb" }));
app.use((err, _req, res, next) => {
  if (err && (err.type === "entity.parse.failed" || err instanceof SyntaxError)) {
    return res.status(400).json({ error: "Invalid JSON payload." });
  }
  return next(err);
});
app.use(express.static(path.join(__dirname, "public")));
app.use("/samples", express.static(path.join(__dirname, "samples")));

// Lightweight in-memory per-IP rate limiter to protect hackathon quota
const rateBuckets = new Map();
export function __resetRateLimitForTest() {
  rateBuckets.clear();
}
function apiRateLimit(req, res, next) {
  const ip = req.ip || req.socket?.remoteAddress || "local";
  const now = Date.now();
  if (rateBuckets.size > 500) {
    for (const [k, v] of rateBuckets) {
      if (now - v.windowStart > CONFIG.RATE_LIMIT_WINDOW_MS) rateBuckets.delete(k);
    }
  }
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
    const isAudio =
      file.fieldname === "audio" &&
      (/^(?:audio\/|video\/webm\b|video\/mp4\b)/i.test(file.mimetype) ||
        (file.mimetype === "application/octet-stream" && /\.(?:webm|mp4|m4a|ogg|wav|mp3)$/i.test(file.originalname || "")));
    if (isImage || isAudio) return cb(null, true);
    return cb(new Error(`Unsupported upload field or mime type: ${file.fieldname} (${file.mimetype})`));
  }
});

function normalizeAudioMime(rawMime) {
  const base = String(rawMime || "").split(";")[0].trim().toLowerCase();
  if (base === "video/webm") return "audio/webm";
  if (base === "video/mp4") return "audio/mp4";
  if (base.startsWith("audio/")) return base;
  return "audio/webm";
}

function parseDataUrl(dataUrl, expectedPrefix) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:([^;,]+)(?:;[^,]*)*;base64,(.+)$/);
  if (!match) return null;
  let mimeType = match[1].trim().toLowerCase();
  if (expectedPrefix === "audio/" && (mimeType === "video/webm" || mimeType === "video/mp4")) {
    mimeType = mimeType.replace(/^video\//, "audio/");
  }
  if (!mimeType.startsWith(expectedPrefix)) return null;
  const buffer = Buffer.from(match[2], "base64");
  return { buffer, mimeType };
}

function cleanSingleLine(raw, fallback, maxLen) {
  const s = String(raw || "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return (s || fallback).slice(0, maxLen);
}

function sanitizeSpriteEmoji(raw, fallback) {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  // Reject plain ASCII words (e.g. "fox", "hero") so canvas sprites stay crisp glyphs/emojis
  if (/^[A-Za-z0-9_\-\s]{2,}$/.test(trimmed)) return fallback;
  return Array.from(trimmed).slice(0, 4).join("");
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

function tunePhysicsFallback(raw, targetDifficulty, request = "") {
  const base = clampPhysics(raw);
  const req = String(request || "").toLowerCase();
  if (/\b(faster|speed\s*up|turbo|quicker|zoom)\b/.test(req)) {
    return clampPhysics({ ...base, speed: base.speed * 1.18, fireRate: base.fireRate * 1.1 });
  }
  if (/\b(slower|slow\s*down|chill|calm)\b/.test(req)) {
    return clampPhysics({ ...base, speed: base.speed * 0.85 });
  }
  if (/\b(higher\s*jump|moon|low\s*gravity|floaty|bouncy)\b/.test(req)) {
    return clampPhysics({ ...base, gravity: base.gravity * 0.8, jumpForce: base.jumpForce * 1.16 });
  }
  if (targetDifficulty === "easier") {
    return clampPhysics({
      ...base,
      speed: base.speed * 0.92,
      gravity: base.gravity * 0.88,
      jumpForce: base.jumpForce * 1.08,
      fireRate: base.fireRate * 1.15
    });
  }
  if (targetDifficulty === "balanced") {
    return base;
  }
  return clampPhysics({
    ...base,
    speed: base.speed * 1.12,
    gravity: base.gravity * 1.06,
    fireRate: base.fireRate * 0.95
  });
}

function inferThemeFromRequest(request = "") {
  const req = String(request || "").toLowerCase();
  if (!req) return null;
  if (/\b(lava|volcano|magma|fire)\b/.test(req)) return "lava";
  if (/\b(space|galaxy|star|moon|alien|nebula)\b/.test(req)) return "space";
  if (/\b(ocean|sea|water|underwater|reef|shark)\b/.test(req)) return "ocean";
  if (/\b(ice|icy|snow|winter|arctic|frozen)\b/.test(req)) return "coastal";
  if (/\b(jungle|dino|swamp|rainforest)\b/.test(req)) return "jungle";
  if (/\b(forest|woods|nature|garden|moss|meadow)\b/.test(req)) return "moss";
  if (/\b(castle|knight|dungeon|dragon)\b/.test(req)) return "castle";
  if (/\b(candy|sweet|cake|sugar|rainbow)\b/.test(req)) return "candy";
  if (/\b(spooky|haunted|night|midnight|noir|detective|lantern)\b/.test(req)) return "lantern";
  if (/\b(desert|sand|egypt|sunset|canyon|terracotta)\b/.test(req)) return "terracotta";
  return null;
}

export function pickSampleFallback(preferredMode = "quest", note = "", decision = null, userPrompt = "") {
  const promptArg =
    !userPrompt && arguments.length === 2 && (preferredMode === "custom" || preferredMode === "auto")
      ? String(note || "")
      : String(userPrompt || "");
  const p = promptArg.trim();
  const hasExplicitBuiltInOrMaze =
    preferredMode === "auto" &&
    /\b(maze|labyrinth|rac(?:e|ing|er)|go[-\s]?kart|f1|speedway|platform(?:er)?|side[-\s]?scroll\w*|obby|space\s*blast(?:er)?|twin[-\s]?stick|\bblaster\b)\b/i.test(
      p
    );

  let sample = null;
  if ((preferredMode === "custom" || (preferredMode === "auto" && !hasExplicitBuiltInOrMaze)) && p) {
    if (/\b(othello|reversi|flip(?:\s*(?:tactics|disc|board|tile))?|disc\s*flip)\b/i.test(p)) {
      sample = SAMPLE_LEVELS.find(s => s.id === "othello-tactics-ai");
    } else if (
      /\b(four[\s-]*in[\s-]*a[\s-]*row|4[\s-]*in[\s-]*a[\s-]*row|connect(?:\s*(?:4|four))?|gomoku|tic[\s-]*tac[\s-]*toe|checkers|draughts|chess|battleships?|dots\s*(?:and|&)\s*boxes|mancala|ludo|snakes?\s*(?:and|&)\s*ladders?|board(?:\s*game)?|table[-\s]?top|turn[\s-]*based)\b/i.test(
        p
      )
    ) {
      sample = SAMPLE_LEVELS.find(s => s.id === "four-in-a-row-ai");
    } else if (
      /\b(brick(?:\s*breaker)?|breakout|arkanoid|block\s*(?:breaker|blast)|paddle|pong|ping[\s-]*pong|table\s*tennis|pinball)\b/i.test(
        p
      )
    ) {
      sample = SAMPLE_LEVELS.find(s => s.id === "crystal-brick-breaker");
    } else if (
      /\b(detective|manor|mystery|clues?|hidden|flashlight|lantern|escape\s*room|scavenger\s*hunt|hide\s*(?:and|&)\s*seek)\b/i.test(
        p
      )
    ) {
      sample = SAMPLE_LEVELS.find(s => s.id === "manor-detective");
    } else if (
      /\b(catch\w*|fruits?|apples?|starfruits?|berries|berry|basket|bucket|harvest|orchard|garden|juggl\w*)\b/i.test(
        p
      )
    ) {
      sample = SAMPLE_LEVELS.find(s => s.id === "fruit-catcher");
    } else if (
      /\b(run(?:ner)?|endless|sunstone|temple|subway|dino|hurdle|dash|skate\w*|surf\w*)\b/i.test(p)
    ) {
      sample = SAMPLE_LEVELS.find(s => s.id === "sunstone-runner");
    } else if (/\b(flap\w*|dragon|bird|pipes?|wings?)\b/i.test(p)) {
      sample = SAMPLE_LEVELS.find(s => s.id === "flappy-dragon");
    }
  }
  if (!sample) {
    const effectiveMode = preferredMode === "auto" ? (p ? inferFallbackMode(p) : "quest") : preferredMode;
    sample = SAMPLE_LEVELS.find(s => s.gameMode === effectiveMode) || SAMPLE_LEVELS[0];
  }
  const validated = validateGrid(sample.grid, {
    gameMode: sample.gameMode === "custom" ? sample.fallbackGenre || "quest" : sample.gameMode
  });
  const fbObj = {
    id: sample.id,
    title: sample.title,
    story: sample.story,
    twist: sample.twist || null,
    theme: sample.theme,
    palette: sanitizePalette(sample.palette, sample.theme),
    gameMode: sample.gameMode,
    fallbackGenre: sample.fallbackGenre || "quest",
    physics: clampPhysics(sample.physics),
    sprites: sample.sprites,
    grid: validated.grid,
    fixes: validated.fixes,
    verification: validated.verification,
    heroBox: null,
    goalBox: null,
    sketchNotes: sample.sketchNotes,
    voiceSummary: "",
    customGame: sample.customGame || null,
    decision,
    interactionId: null,
    stats: validated.stats,
    currentStage: 1,
    totalLevels: 5,
    source: "sample",
    model: "sample-fallback",
    buildMs: 0,
    note
  };
  fbObj.levels = buildFiveLevelPack(fbObj);
  return fbObj;
}

app.get(["/health", "/healthz"], (_req, res) => {
  res.status(200).type("text/plain").send("ok");
});

app.get("/api/samples", (_req, res) => {
  res.set("Cache-Control", "public, max-age=60");
  res.json({ samples: SAMPLE_LEVELS });
});

app.post("/api/validate", (req, res) => {
  res.set("Cache-Control", "no-store");
  const { grid, mode, gameMode, fallbackGenre } = req.body || {};
  const rawMode = mode || gameMode || "quest";
  const safeMode = CONFIG.ALLOWED_MODES.includes(rawMode) ? rawMode : "quest";
  const gridMode =
    safeMode === "custom"
      ? CONFIG.BUILT_IN_ENGINES.includes(fallbackGenre)
        ? fallbackGenre
        : "quest"
      : safeMode;

  const validated = validateGrid(grid, { gameMode: gridMode, preserveGoalPosition: true });
  if (!validated.ok) {
    return res.status(400).json({ error: "Invalid grid provided for validation." });
  }

  const normalizedInput =
    typeof grid === "string"
      ? grid.split(/\r?\n/).map(s => s.trimEnd()).filter(Boolean)
      : Array.isArray(grid)
        ? grid
        : null;
  const changed =
    !normalizedInput ||
    normalizedInput.length !== validated.grid.length ||
    normalizedInput.some((row, idx) => row !== validated.grid[idx]);

  return res.json({
    ok: true,
    grid: validated.grid,
    verification: validated.verification,
    changed,
    fixes: validated.fixes,
    stats: validated.stats,
    modeDefaults: MODE_REMIX_DEFAULTS[gridMode] || MODE_REMIX_DEFAULTS.quest
  });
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
    res.set("Cache-Control", "no-store");
    const preferredMode = CONFIG.ALLOWED_MODES.includes(req.body?.preferredMode)
      ? req.body.preferredMode
      : "auto";
    const userPrompt = String(req.body?.prompt || "").trim().slice(0, CONFIG.MAX_PROMPT_CHARS);

    let imageBuffer = req.files?.image?.[0]?.buffer || null;
    let imageMimeType = req.files?.image?.[0]?.mimetype || null;
    if (!imageBuffer && req.body?.imageDataUrl) {
      const parsedImg = parseDataUrl(req.body.imageDataUrl, "image/");
      if (parsedImg) {
        if (parsedImg.buffer.length > CONFIG.MAX_IMAGE_BYTES) {
          return res.status(400).json({ error: "Sketch photo is too large (max 10 MB)." });
        }
        imageBuffer = parsedImg.buffer;
        imageMimeType = parsedImg.mimeType;
      }
    }

    let audioBuffer = req.files?.audio?.[0]?.buffer || null;
    let audioMimeType = req.files?.audio?.[0]?.mimetype
      ? normalizeAudioMime(req.files.audio[0].mimetype)
      : null;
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
      const { unusablePhoto, data, decision, interactionId, model } = await generateLevelFromSketch({
        imageBuffer,
        imageMimeType,
        audioBuffer,
        audioMimeType,
        userPrompt,
        preferredMode
      });

      if (unusablePhoto || !data) {
        const fb = pickSampleFallback(
          preferredMode === "auto" ? (userPrompt ? "auto" : "racer") : preferredMode,
          decision?.photoTip || "We couldn't clearly see a drawing in that photo — try brighter light or Draw Here!",
          decision || null,
          userPrompt
        );
        fb.buildMs = Date.now() - tStart;
        return res.json(fb);
      }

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
            genreLabel: cleanSingleLine(data.customGame.genreLabel, "Custom Arcade", 32),
            controlsHint: cleanSingleLine(data.customGame.controlsHint, "Arrow keys / WASD + Action / Tap", 110),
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
      let validated = validateGrid(data.grid, { gameMode: gridValidationMode });
      if (!validated.ok && chosenMode === "custom" && customGame) {
        const defaultSample = SAMPLE_LEVELS.find(s => s.gameMode === gridValidationMode) || SAMPLE_LEVELS[0];
        validated = validateGrid(defaultSample.grid, { gameMode: gridValidationMode });
      }
      if (!validated.ok) {
        const fb = pickSampleFallback(
          chosenMode,
          "Gemini had trouble tracing that sketch, so we loaded a sample game you can tweak!",
          decision || null,
          userPrompt
        );
        fb.buildMs = Date.now() - tStart;
        return res.json(fb);
      }

      const verification = {
        ...validated.verification,
        checks: [...(validated.verification?.checks || [])]
      };
      if (customGame && data.customGame?.smokeTested) {
        verification.checks.push("Custom ArcadeSDK 20-frame sandbox test passed");
      }
      if (decision?.selfHealed) {
        verification.checks.push("Self-healed custom game code via previous_interaction_id");
      }

      const heroBox = imageBuffer && !decision?.unusablePhoto ? sanitizeBoundingBox(data.heroBox) : null;
      const goalBox = imageBuffer && !decision?.unusablePhoto ? sanitizeBoundingBox(data.goalBox) : null;
      const buildMs = Date.now() - tStart;
      console.log(
        JSON.stringify({
          severity: "INFO",
          event: "api_level",
          source: "gemini",
          keySlot: decision?.keySlot || "primary",
          model,
          chosenMode,
          escalated: Boolean(decision?.escalated),
          selfHealed: Boolean(decision?.selfHealed),
          fixesCount: validated.fixes.length,
          wallsOpened: verification.wallsOpened || 0,
          hasHeroBox: Boolean(heroBox),
          hasCustomGame: Boolean(customGame),
          buildMs
        })
      );

      const modeSpriteDef =
        MODE_REMIX_DEFAULTS[chosenMode]?.sprites ||
        MODE_REMIX_DEFAULTS[fallbackGenre]?.sprites ||
        MODE_REMIX_DEFAULTS.quest.sprites;
      const levelPayload = {
        title: cleanSingleLine(data.title, "My Sketch Game", 40),
        story: cleanSingleLine(
          data.story,
          "Guide your hero past the hazards and reach the goal!",
          320
        ),
        twist: sanitizeTwist(data.twist),
        theme: chosenTheme,
        palette: sanitizePalette(data.palette, chosenTheme),
        gameMode: chosenMode,
        fallbackGenre,
        physics: clampPhysics(data.physics),
        sprites: {
          hero: sanitizeHeroEmoji(data.heroEmoji, modeSpriteDef.hero),
          coin: sanitizeSpriteEmoji(data.coinEmoji, modeSpriteDef.coin),
          foe: sanitizeSpriteEmoji(data.foeEmoji, modeSpriteDef.foe),
          goal: sanitizeSpriteEmoji(data.goalEmoji, modeSpriteDef.goal),
          coinLabel: cleanSingleLine(data.coinLabel, modeSpriteDef.coinLabel, 24),
          foeLabel: cleanSingleLine(data.foeLabel, modeSpriteDef.foeLabel, 24)
        },
        grid: validated.grid,
        fixes: validated.fixes,
        verification,
        heroBox,
        goalBox,
        sketchNotes: cleanSingleLine(data.sketchNotes, "", 200),
        voiceSummary: cleanSingleLine(data.voiceSummary || userPrompt, "", 240),
        customGame,
        decision,
        interactionId,
        stats: validated.stats,
        currentStage: 1,
        totalLevels: 5,
        source: "gemini",
        model,
        buildMs,
        note: decision?.unusablePhoto ? decision.photoTip : null
      };
      levelPayload.levels = buildFiveLevelPack(levelPayload).map((stg, idx) =>
        idx === 0 ? stg : { ...stg, provisional: true }
      );
      levelPayload.levelsPending = true;
      return res.json(levelPayload);
    } catch (err) {
      if (err?.code === "KID_SAFETY_BLOCKED") {
        console.warn(
          JSON.stringify({
            severity: "WARNING",
            event: "api_level_kid_safety_blocked"
          })
        );
        const safeFb = pickSampleFallback(
          preferredMode === "auto" ? "racer" : preferredMode,
          "Let's keep it kid-friendly! Here's a fun game instead. Try a different idea.",
          err.decision || { kidSafe: false },
          ""
        );
        safeFb.buildMs = Date.now() - tStart;
        return res.json(safeFb);
      }
      console.error(
        JSON.stringify({
          severity: "WARNING",
          event: "api_level_fallback",
          error: safeErrorMessage(err)
        })
      );
      const fb = pickSampleFallback(
        preferredMode,
        "Gemini was busy, so we loaded a playable sample game — feel free to edit or retry!",
        null,
        userPrompt
      );
      fb.buildMs = Date.now() - tStart;
      return res.json(fb);
    }
  }
);

app.post("/api/levels/next", apiRateLimit, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const {
    title = "My Sketch Game",
    story = "",
    twist = "",
    gameMode = "quest",
    fallbackGenre = "quest",
    theme = "pastel",
    grid = [],
    physics = null,
    previousInteractionId = null
  } = req.body || {};

  const safeMode = CONFIG.ALLOWED_MODES.includes(gameMode) ? gameMode : "quest";
  const gridMode =
    safeMode === "custom"
      ? CONFIG.BUILT_IN_ENGINES.includes(fallbackGenre)
        ? fallbackGenre
        : "quest"
      : safeMode;

  let baseCheck = validateGrid(grid, { gameMode: gridMode, preserveGoalPosition: true });
  if (!baseCheck.ok) {
    const defaultSample = SAMPLE_LEVELS.find(s => s.gameMode === gridMode) || SAMPLE_LEVELS[0];
    baseCheck = validateGrid(defaultSample.grid, { gameMode: gridMode, preserveGoalPosition: true });
  }

  const basePhys = clampPhysics(physics);
  const fallbackPack = buildFiveLevelPack({
    gameMode: safeMode,
    fallbackGenre: gridMode,
    grid: baseCheck.grid,
    physics: basePhys
  });
  const tStart = Date.now();

  try {
    const aiRes = await generateNextStagesInBackground({
      title: cleanSingleLine(title, "My Sketch Game", 40),
      story: cleanSingleLine(story, "", 200),
      twist: cleanSingleLine(twist, "", 120),
      gameMode: safeMode,
      theme: CONFIG.ALLOWED_THEMES.includes(theme) ? theme : "pastel",
      grid: baseCheck.grid,
      previousInteractionId: typeof previousInteractionId === "string" ? previousInteractionId : null
    });

    const byStage = new Map();
    for (const item of aiRes.stages || []) {
      const n = Math.round(Number(item?.stage));
      if (n >= 2 && n <= 5 && !byStage.has(n)) {
        byStage.set(n, item);
      }
    }

    const stages = [];
    for (let stgNum = 2; stgNum <= 5; stgNum++) {
      const fbStage = fallbackPack[stgNum - 1];
      const cand = byStage.get(stgNum);
      const rawTitle = cleanSingleLine(cand?.stageTitle, fbStage.stageTitle, 34);
      const stageTitle = /^stage\s*\d/i.test(rawTitle) ? rawTitle : `Stage ${stgNum} · ${rawTitle}`;

      if (safeMode === "custom") {
        const diffScale = Number(
          Math.max(1.05, Math.min(1.55, Number(cand?.difficultyScale) || fbStage.difficultyScale)).toFixed(2)
        );
        stages.push({
          ...fbStage,
          stage: stgNum,
          stageTitle,
          difficultyScale: diffScale,
          provisional: false
        });
      } else {
        const check = Array.isArray(cand?.grid)
          ? validateGrid(cand.grid, { gameMode: gridMode })
          : { ok: false };
        const useAiGrid = Boolean(check.ok && Array.isArray(check.grid) && check.grid.length >= 5);
        const mult = Math.max(1.02, Math.min(1.35, Number(cand?.speedMultiplier) || (1 + (stgNum - 1) * 0.05)));
        stages.push({
          ...fbStage,
          stage: stgNum,
          stageTitle,
          grid: useAiGrid ? check.grid : fbStage.grid,
          verification: useAiGrid ? check.verification : fbStage.verification,
          stats: useAiGrid ? check.stats : fbStage.stats,
          physics: {
            ...fbStage.physics,
            speed: Number(Math.min(1.85, (basePhys.speed || 1) * mult).toFixed(2))
          },
          provisional: false
        });
      }
    }

    return res.json({
      ok: true,
      stages,
      source: "gemini",
      model: aiRes.model,
      buildMs: Date.now() - tStart
    });
  } catch (err) {
    console.warn(`[api/levels/next] fallback pack used: ${safeErrorMessage(err)}`);
    return res.json({
      ok: true,
      stages: fallbackPack.slice(1).map(s => ({ ...s, provisional: false })),
      source: "fallback",
      model: "local-pack",
      buildMs: Date.now() - tStart
    });
  }
});

app.post("/api/adapt", apiRateLimit, async (req, res) => {
  res.set("Cache-Control", "no-store");
  const {
    grid,
    deaths = 0,
    timeSec = 0,
    coins = 0,
    totalCoins = 0,
    won = false,
    requestedMode = "auto",
    direction = "auto",
    gameMode = "quest",
    fallbackGenre = "quest",
    theme = "pastel",
    sprites = null,
    title = "My Game",
    previousInteractionId = null,
    physics = null,
    customGame = null,
    request = ""
  } = req.body || {};

  const normDir = v => {
    const s = String(v || "").trim().toLowerCase();
    if (s === "easier" || s === "slower") return "easier";
    if (s === "harder" || s === "faster") return "harder";
    return "auto";
  };
  const effRequestedMode =
    normDir(requestedMode) !== "auto" ? normDir(requestedMode) : normDir(direction);

  const safeMode = CONFIG.ALLOWED_MODES.includes(gameMode) ? gameMode : "quest";
  const gridMode =
    safeMode === "custom"
      ? CONFIG.BUILT_IN_ENGINES.includes(fallbackGenre)
        ? fallbackGenre
        : "quest"
      : safeMode;
  const cleanRequest = String(request || "").trim().slice(0, CONFIG.MAX_PROMPT_CHARS);
  let baseCheck = validateGrid(grid, { gameMode: gridMode, preserveGoalPosition: true });
  if (!baseCheck.ok && safeMode === "custom") {
    const fallbackSample = SAMPLE_LEVELS.find(s => s.gameMode === gridMode) || SAMPLE_LEVELS[0];
    baseCheck = validateGrid(fallbackSample.grid, { gameMode: gridMode, preserveGoalPosition: true });
  }
  if (!baseCheck.ok) {
    return res.status(400).json({ error: "Invalid grid provided for adaptation." });
  }

  const origGrid = baseCheck.grid;
  const origP = findEntityCoord(origGrid, "P");
  const origF = findEntityCoord(origGrid, "F");
  const tStart = Date.now();

  try {
    const {
      data,
      customGame: adaptedCustom,
      customCodeSkipped,
      selfHealed,
      target,
      interactionId,
      model,
      keySlot
    } = await adaptLevelWithCoach({
        grid: origGrid,
        deaths: Number(deaths) || 0,
        timeSec: Number(timeSec) || 0,
        coins: Number(coins) || 0,
        totalCoins: Number(totalCoins) || 0,
        won: Boolean(won),
        requestedMode: effRequestedMode,
        gameMode: safeMode,
        theme: CONFIG.ALLOWED_THEMES.includes(theme) ? theme : "pastel",
        sprites: sprites && typeof sprites === "object" ? sprites : null,
        title: String(title || "My Game").slice(0, 40),
        previousInteractionId: typeof previousInteractionId === "string" ? previousInteractionId : null,
        physics,
        customGame,
        request: cleanRequest
      });

    let candidate = Array.isArray(data.grid)
      ? data.grid.map(r => (typeof r === "string" ? r.trim() : r))
      : [];
    if (
      candidate.length >= 3 &&
      candidate.every(r => typeof r === "string" && /^[^\s](?: [^\s])+$/.test(r))
    ) {
      candidate = candidate.map(r => r.replace(/ /g, ""));
    }
    const expectedCols = origGrid[0].length;
    const salvageableShape =
      candidate.length === origGrid.length &&
      candidate.every(r => typeof r === "string" && Math.abs(r.length - expectedCols) <= 1);

    let validated;
    if (salvageableShape) {
      const normalizedRows = candidate.map(r => {
        if (r.length === expectedCols) return r;
        if (r.length < expectedCols) return r + "#".repeat(expectedCols - r.length);
        return r.slice(0, expectedCols - 1) + "#";
      });
      const pinned = normalizedRows.map(r => [...r.replace(/[PF]/g, ".")]);
      if (origP) pinned[origP.y][origP.x] = "P";
      if (origF) pinned[origF.y][origF.x] = "F";
      validated = validateGrid(pinned.map(r => r.join("")), {
        gameMode: gridMode,
        preserveGoalPosition: true
      });
    }

    const safeCurrentTheme = CONFIG.ALLOWED_THEMES.includes(theme) ? theme : "pastel";
    const nextTheme = CONFIG.ALLOWED_THEMES.includes(data.theme) ? data.theme : undefined;
    const themeChanged = Boolean(nextTheme && nextTheme !== safeCurrentTheme);
    const baseTheme = nextTheme || safeCurrentTheme;
    const nextPalette =
      data.palette && typeof data.palette === "object"
        ? sanitizePalette(data.palette, baseTheme)
        : themeChanged
          ? getDefaultPaletteForTheme(nextTheme)
          : undefined;
    const nextPhysics = clampPhysics(data.physics || physics);
    const basePhysics = clampPhysics(physics);
    const physicsChanged = JSON.stringify(nextPhysics) !== JSON.stringify(basePhysics);

    const spriteBase = sprites && typeof sprites === "object" ? sprites : {};
    let nextSprites = null;
    if (data.heroEmoji || data.coinEmoji || data.foeEmoji || data.goalEmoji) {
      const nextHero = sanitizeHeroEmoji(data.heroEmoji, null);
      const nextCoin = sanitizeSpriteEmoji(data.coinEmoji, null);
      const nextFoe = sanitizeSpriteEmoji(data.foeEmoji, null);
      const nextGoal = sanitizeSpriteEmoji(data.goalEmoji, null);
      const merged = {
        ...spriteBase,
        ...(nextHero ? { hero: nextHero } : {}),
        ...(nextCoin ? { coin: nextCoin } : {}),
        ...(nextFoe ? { foe: nextFoe } : {}),
        ...(nextGoal ? { goal: nextGoal } : {})
      };
      if (JSON.stringify(merged) !== JSON.stringify(spriteBase)) {
        nextSprites = merged;
      }
    }

    if (!validated || !validated.ok) {
      const hasUsefulNonGridAdaptation =
        (safeMode === "custom" && Boolean(adaptedCustom)) ||
        Boolean(nextTheme || nextPalette || nextSprites || physicsChanged || (cleanRequest && data.hint));
      if (hasUsefulNonGridAdaptation) {
        validated = baseCheck;
      } else {
        throw new Error("Adapted grid failed validation");
      }
    }

    const change = data.difficultyChange || target;
    const difficultyScale = change === "easier" ? 0.8 : change === "harder" ? 1.22 : 1.0;
    const buildMs = Date.now() - tStart;

    console.log(
      JSON.stringify({
        severity: "INFO",
        event: "api_adapt",
        source: "gemini",
        keySlot: keySlot || "primary",
        model,
        gameMode: safeMode,
        difficultyChange: change,
        hasRequest: Boolean(cleanRequest),
        hasThemeChange: themeChanged,
        buildMs
      })
    );

    const customCodeReverted =
      safeMode === "custom" && Boolean(customGame?.code) && !adaptedCustom && !customCodeSkipped;
    const adaptVerification = {
      ...validated.verification,
      checks: [...(validated.verification?.checks || [])]
    };
    if (adaptedCustom?.smokeTested) {
      adaptVerification.checks.push("Custom ArcadeSDK 20-frame sandbox test passed");
    } else if (customCodeSkipped || customCodeReverted) {
      adaptVerification.checks.push("Preserved verified custom game code with tuned difficultyScale");
    }
    if (selfHealed) {
      adaptVerification.checks.push("Self-healed custom game code via previous_interaction_id");
    }

    const honestCustomFallbackHint = () => {
      const parts = [];
      if (change === "easier") parts.push("Slowed the pace to give you breathing room");
      else if (change === "harder") parts.push("cranked up the speed for a tougher run");
      else parts.push("Kept your arcade controls crisp");
      if (themeChanged) parts.push(`switched to the ${nextTheme} look`);
      if (nextSprites) parts.push("updated your sprites");
      const sentence =
        parts.length <= 2
          ? parts.join(" and ")
          : `${parts.slice(0, -1).join(", ")}, and ${parts[parts.length - 1]}`;
      return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}!`;
    };

    return res.json({
      grid: validated.grid,
      physics: nextPhysics,
      ...(nextTheme ? { theme: nextTheme } : {}),
      ...(nextPalette ? { palette: nextPalette } : {}),
      ...(nextSprites ? { sprites: nextSprites } : {}),
      customGame: adaptedCustom
        ? {
            genreLabel: cleanSingleLine(adaptedCustom.genreLabel, "Custom Arcade", 32),
            controlsHint: cleanSingleLine(adaptedCustom.controlsHint, "Arrow keys / WASD + Action / Tap", 110),
            code: adaptedCustom.code
          }
        : safeMode === "custom"
          ? customGame
          : null,
      difficultyScale,
      interactionId,
      hint: customCodeReverted
        ? cleanSingleLine(honestCustomFallbackHint(), "Tuned the game pace — jump back in!", 120)
        : cleanSingleLine(data.hint, "Keep going — watch the rhythm!", 120),
      difficultyChange: change,
      fixes: validated.fixes,
      verification: adaptVerification,
      stats: validated.stats,
      decision: {
        keySlot: keySlot || "primary",
        model,
        modelUsed: model,
        ...(selfHealed ? { selfHealed: true } : {})
      },
      source: "gemini",
      model,
      buildMs
    });
  } catch (err) {
    if (err?.code === "KID_SAFETY_BLOCKED" || (cleanRequest && isObviouslyUnsafePrompt(cleanRequest))) {
      console.warn(
        JSON.stringify({
          severity: "WARNING",
          event: "api_adapt_kid_safety_blocked"
        })
      );
      return res.json({
        grid: origGrid,
        physics: clampPhysics(physics),
        customGame: safeMode === "custom" ? customGame : null,
        difficultyScale: 1.0,
        interactionId: typeof previousInteractionId === "string" ? previousInteractionId : null,
        hint: "Let's keep it kid-friendly! Try asking for lava, space, turbo speed, or extra coins.",
        difficultyChange: "balanced",
        fixes: [],
        verification: baseCheck.verification,
        stats: baseCheck.stats,
        decision: { ...(err?.decision || {}), kidSafe: false },
        source: "safety-gate",
        model: err?.decision?.source === "gemini-decision-1" ? CONFIG.DECISION_MODEL : "local-safety-filter",
        buildMs: Date.now() - tStart
      });
    }
    console.warn(`[api/adapt] fallback triggered: ${safeErrorMessage(err)}`);
    const inferredFromReq = inferDifficultyFromRequest(cleanRequest);
    const target =
      effRequestedMode === "easier" || effRequestedMode === "harder"
        ? effRequestedMode
        : cleanRequest
          ? inferredFromReq || "balanced"
          : deaths >= 3 || !won
            ? "easier"
            : "harder";
    const fbTarget = target === "balanced" ? "easier" : target;
    const fb = adaptGridFallback(origGrid, fbTarget, gridMode, cleanRequest);
    const fbValidated = validateGrid(fb.grid, { gameMode: gridMode, preserveGoalPosition: true });
    const nextTheme = inferThemeFromRequest(cleanRequest);
    const difficultyScale = target === "easier" ? 0.8 : target === "harder" ? 1.22 : 1.0;
    let fallbackHint;
    if (safeMode === "custom") {
      if (/\b(faster|speed\s*up|turbo|quicker|zoom)\b/i.test(cleanRequest)) {
        fallbackHint = "Boosted the arcade speed for a faster, livelier run!";
      } else if (/\b(slower|slow\s*down|chill|calm)\b/i.test(cleanRequest)) {
        fallbackHint = "Dialed the arcade speed slower so you have extra time to react!";
      } else if (nextTheme) {
        fallbackHint = `Switched your arcade world to the ${nextTheme} palette${
          target === "easier" ? " and slowed the pace" : target === "harder" ? " and cranked up the challenge" : ""
        }!`;
      } else if (target === "easier") {
        fallbackHint = "Slowed the pace to give you extra breathing room!";
      } else if (target === "harder") {
        fallbackHint = "Cranked up the speed and challenge for a tougher run!";
      } else {
        fallbackHint = "Tuned your custom arcade settings — jump back in!";
      }
    } else {
      fallbackHint = cleanRequest
        ? `Coach applied a quick remix for "${cleanRequest.slice(0, 50)}"!`
        : fb.hint;
    }
    return res.json({
      grid: fbValidated.ok ? fbValidated.grid : fb.grid,
      physics: tunePhysicsFallback(physics, target, cleanRequest),
      ...(nextTheme ? { theme: nextTheme, palette: getDefaultPaletteForTheme(nextTheme) } : {}),
      customGame: safeMode === "custom" ? customGame : null,
      difficultyScale,
      interactionId: null,
      hint: fallbackHint,
      difficultyChange: target,
      fixes: fbValidated.fixes || [],
      verification: fbValidated.verification,
      stats: fbValidated.stats,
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
    res.set("Cache-Control", "no-store");
    let audioBuffer = req.file?.buffer || null;
    let audioMimeType = req.file?.mimetype ? normalizeAudioMime(req.file.mimetype) : null;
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
      return res.json({
        text: result.text,
        model: result.model,
        keySlot: result.keySlot || "primary",
        source: "gemini"
      });
    } catch (err) {
      console.warn(`[api/voice] failed: ${safeErrorMessage(err)}`);
      return res.json({ text: "", source: "fallback" });
    }
  }
);

app.post("/api/tts", apiRateLimit, async (req, res) => {
  const text = String(req.body?.text || "")
    .replace(/[*_`~]+/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, CONFIG.MAX_TTS_CHARS);
  if (!text) {
    return res.status(400).json({ error: "Please provide text to read aloud." });
  }
  const style = typeof req.body?.style === "string" ? req.body.style : undefined;
  const voice = typeof req.body?.voice === "string" ? req.body.voice : undefined;
  const wantsJson = req.body?.format === "json";

  try {
    const result = await synthesizeSpeech({ text, style, voice });
    if (wantsJson) {
      return res.json({
        audioBase64: result.audioBuffer.toString("base64"),
        mimeType: result.mimeType,
        model: result.model,
        keySlot: result.keySlot,
        source: "gemini"
      });
    }
    res.set("Cache-Control", "private, max-age=300");
    res.set("X-TTS-Model", result.model);
    res.set("X-Key-Slot", result.keySlot);
    return res.status(200).type(result.mimeType).send(result.audioBuffer);
  } catch (err) {
    console.warn(`[api/tts] failed: ${safeErrorMessage(err)}`);
    return res.status(503).json({
      error: "Voice narration is busy right now — try again in a moment!",
      source: "fallback"
    });
  }
});

registerMediaRoutes(app, { rateLimit: apiRateLimit });
app.get("/print.html", (_req, res) => {
  res.sendFile(path.join(__dirname, "public", "print.html"));
});

// Start server only when executed directly (so test scripts can import `app`)
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const portFlagIdx = process.argv.indexOf("--port");
  const listenPort =
    portFlagIdx !== -1 && Number(process.argv[portFlagIdx + 1]) > 0
      ? Number(process.argv[portFlagIdx + 1])
      : CONFIG.PORT;
  app.listen(listenPort, "0.0.0.0", () => {
    console.log(`Sketch-to-Play listening on http://localhost:${listenPort}`);
  });
}

export { app };
