import vm from "node:vm";
import { GoogleGenAI } from "@google/genai";
import { CONFIG } from "../config.js";

// Enforce AI Studio API key only (never Vertex AI) per AGENTS.md
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

function getClient(apiVersion = "v1beta") {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is missing");
  }
  return new GoogleGenAI({ apiKey, apiVersion });
}

const PHYSICS_SCHEMA = {
  type: "object",
  properties: {
    speed: { type: "number", description: "Player movement/car speed multiplier from 0.7 to 1.5 (1.0 default)." },
    drift: { type: "number", description: "Racer grip/drift multiplier from 0.7 to 1.4 (1.0 default)." },
    gravity: { type: "number", description: "Platformer gravity multiplier from 0.6 to 1.5 (1.0 default)." },
    jumpForce: { type: "number", description: "Platformer jump height multiplier from 0.8 to 1.4 (1.0 default)." },
    fireRate: { type: "number", description: "Blaster fire rate multiplier from 0.7 to 1.5 (1.0 default)." },
    laps: { type: "integer", description: "Number of laps for racer tracks (1 to 3)." }
  },
  required: ["speed", "drift", "gravity", "jumpForce", "fireRate", "laps"]
};

const LEVEL_PROPERTIES = {
  title: {
    type: "string",
    description: "Fun, kid-friendly level title, 2 to 5 words, max 40 characters."
  },
  story: {
    type: "string",
    description: "Kid-friendly 2-sentence story introducing the game adventure in English."
  },
  theme: {
    type: "string",
    enum: CONFIG.ALLOWED_THEMES,
    description: "Visual theme matching the sketch/idea."
  },
  gameMode: {
    type: "string",
    enum: CONFIG.ALLOWED_MODES,
    description: "Best gameplay engine: 'racer', 'platformer', 'blaster', 'custom', 'quest', 'treasure', 'chase', or 'rush'."
  },
  coinLabel: {
    type: "string",
    description: "Short plural noun for collectibles/pickups, e.g. Coins, Nitro Pads, Stars, Power Cells."
  },
  foeLabel: {
    type: "string",
    description: "Short plural noun for hazards/enemies, e.g. Ghosts, Oil Slicks, Slimes, UFOs."
  },
  heroEmoji: { type: "string", description: "Single emoji for the player hero/car/ship." },
  coinEmoji: { type: "string", description: "Single emoji for collectibles/boosts." },
  foeEmoji: { type: "string", description: "Single emoji for enemies/hazards." },
  goalEmoji: { type: "string", description: "Single emoji for the finish/goal." },
  sketchNotes: {
    type: "string",
    description: "One short sentence telling the player what Gemini recognized in their drawing."
  },
  voiceSummary: {
    type: "string",
    description: "Short summary of any text or voice idea provided, or empty string if none."
  },
  physics: PHYSICS_SCHEMA,
  grid: {
    type: "array",
    items: { type: "string" },
    description: "Rectangular array of 7 to 18 equal-length strings using ONLY characters # . o x P F."
  }
};

const LEVEL_REQUIRED = [
  "title",
  "story",
  "theme",
  "gameMode",
  "coinLabel",
  "foeLabel",
  "heroEmoji",
  "coinEmoji",
  "foeEmoji",
  "goalEmoji",
  "sketchNotes",
  "voiceSummary",
  "physics",
  "grid"
];

const LEVEL_SCHEMA = {
  type: "object",
  properties: LEVEL_PROPERTIES,
  required: LEVEL_REQUIRED
};

const CUSTOM_ARCADE_SCHEMA = {
  type: "object",
  properties: {
    ...LEVEL_PROPERTIES,
    fallbackGenre: {
      type: "string",
      enum: ["racer", "platformer", "blaster", "quest"],
      description: "Best built-in 60fps fallback genre if needed."
    },
    customGame: {
      type: "object",
      properties: {
        genreLabel: {
          type: "string",
          description: "Short 2-3 word label of the custom game, e.g. 'Brick Breaker', 'Flappy Dragon', 'Pinball'."
        },
        controlsHint: {
          type: "string",
          description: "Clear 1-line control instructions for keyboard & touch, max 100 chars."
        },
        code: {
          type: "string",
          description: "Plain JavaScript defining function setup(sdk) and function tick(dt, input, sdk) using ArcadeSDK. No markdown fences."
        }
      },
      required: ["genreLabel", "controlsHint", "code"]
    }
  },
  required: [...LEVEL_REQUIRED, "fallbackGenre", "customGame"]
};

const ADAPT_SCHEMA = {
  type: "object",
  properties: {
    grid: {
      type: "array",
      items: { type: "string" },
      description: "Updated rectangular grid of the EXACT same row count and column width using ONLY # . o x P F, keeping P and F in the exact same coordinates."
    },
    physics: PHYSICS_SCHEMA,
    hint: {
      type: "string",
      description: "Encouraging, kid-friendly one-line coach tip specific to the player's run, max 120 characters."
    },
    difficultyChange: {
      type: "string",
      enum: ["easier", "harder", "balanced"],
      description: "Whether the adapted level was made easier or harder."
    }
  },
  required: ["grid", "physics", "hint", "difficultyChange"]
};

const ADAPT_CUSTOM_SCHEMA = {
  type: "object",
  properties: {
    ...ADAPT_SCHEMA.properties,
    updatedCustomCode: {
      type: "string",
      description: "Updated plain JavaScript with setup(sdk) and tick(dt, input, sdk) tuned easier or harder. No markdown fences."
    },
    controlsHint: {
      type: "string",
      description: "Optional updated 1-line control hint."
    }
  },
  required: ["grid", "physics", "hint", "difficultyChange", "updatedCustomCode"]
};

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function isRetryableStatus(err) {
  const status = err?.status || err?.code || 0;
  const msg = String(err?.message || "");
  return (
    status === 429 ||
    status === 503 ||
    status === 500 ||
    /\b(429|503|overload|rate limit|resource exhausted|unavailable)\b/i.test(msg)
  );
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

function extractOutputText(interaction) {
  if (interaction?.output_text) return interaction.output_text;
  const steps = interaction?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i]?.type === "model_output" && Array.isArray(steps[i].content)) {
      const text = steps[i].content
        .filter(c => c?.type === "text" && c.text)
        .map(c => c.text)
        .join("");
      if (text) return text;
    }
  }
  return "";
}

function parseJsonSafe(raw) {
  const trimmed = String(raw || "").trim();
  const cleaned = trimmed
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  return JSON.parse(cleaned);
}

/**
 * Strip markdown fences and syntax-check custom game JS without ever executing it on Node.
 */
export function sanitizeAndValidateArcadeCode(rawCode) {
  if (!rawCode || typeof rawCode !== "string") return { ok: false, code: "", reason: "Empty code" };
  const cleaned = rawCode
    .trim()
    .replace(/^```(?:javascript|js)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  if (cleaned.length < 40 || cleaned.length > 14000) {
    return { ok: false, code: "", reason: "Code length out of bounds" };
  }
  if (!/\bfunction\s+tick\b/.test(cleaned) || !/\bfunction\s+setup\b/.test(cleaned)) {
    return { ok: false, code: "", reason: "Missing setup(sdk) or tick(dt, input, sdk)" };
  }
  try {
    // Parses syntax only; does NOT execute any code on the server.
    new vm.Script(cleaned, { filename: "custom-arcade-syntax-check.js" });
    return { ok: true, code: cleaned };
  } catch (err) {
    return { ok: false, code: "", reason: err?.message || "Syntax error" };
  }
}

function inferKeywordMode(userPrompt = "") {
  const p = String(userPrompt || "");
  if (!p) return null;
  if (/\b(flappy|pong|breakout|brick\s*breaker|pinball|snake|whack|catch(ing)?|fishing|tetris|paddle|bounce|pac-?man)\b/i.test(p)) {
    return "custom";
  }
  if (/\b(rac(e|ing|er)|drift|kart|f1|formula|speedway|circuit|car\s*track|laps?)\b/i.test(p)) {
    return "racer";
  }
  if (/\b(platform(er)?|jump(er|ing)?|mario|side[-\s]?scroll|gravity|ledge|parkour)\b/i.test(p)) {
    return "platformer";
  }
  if (/\b(shoot(er)?|blast(er)?|laser|space\s*invader|galaga|tank|turret|bullet|alien\s*wave)\b/i.test(p)) {
    return "blaster";
  }
  return null;
}

/**
 * Fast ~200ms calibrated multimodal router via Gemini Decision 1 (v1beta, 0 output tokens).
 */
export async function routeSketchWithDecision({ imageBuffer, imageMimeType, userPrompt = "" }) {
  const fallback = {
    kidSafe: true,
    unusablePhoto: false,
    bestEngine: inferKeywordMode(userPrompt) || "quest",
    confidence: 0.5,
    complexityScore: 0.5,
    ms: 0,
    source: "fallback"
  };

  if (!imageBuffer && !userPrompt) return fallback;

  const t0 = Date.now();
  try {
    const betaClient = getClient("v1beta");
    const input = [];
    if (imageBuffer) {
      input.push({
        type: "image",
        data: imageBuffer.toString("base64"),
        mime_type: imageMimeType || "image/jpeg"
      });
    }
    input.push({
      type: "text",
      text: userPrompt
        ? `Player's game idea: "${userPrompt.slice(0, CONFIG.MAX_PROMPT_CHARS)}"`
        : "Hand-drawn game sketch on paper with no extra text prompt."
    });

    const result = await withTimeout(
      betaClient.decisions.create({
        model: CONFIG.DECISION_MODEL,
        input,
        questions: {
          is_kid_safe: {
            type: "noul",
            instructions: "Is this sketch and game idea safe, friendly, and appropriate for children ages 7-14?"
          },
          best_engine: {
            type: "choice",
            instructions: "Which game genre engine best matches this drawing and player idea?",
            criteria: {
              racer: "Car or kart racetrack, winding road, drift circuit, laps, turbo speedway.",
              platformer: "Side-view jumping game with horizontal ledges, platforms, stairs, pits, gravity, Mario style.",
              blaster: "Action shooter with spaceships, tanks, lasers, turrets, asteroids, or waves of enemies to blast.",
              custom: "Distinct arcade mechanic outside standard maze/racer/platformer/shooter, such as Flappy Bird, Pong, Brick Breaker / Breakout, Pinball, Snake, Catching falling items, Whack-a-Mole, or Fishing.",
              quest: "Classic top-down corridor maze or obstacle path from start to finish.",
              treasure: "Top-down treasure cave or key hunt where all collectibles must be gathered to unlock the exit.",
              chase: "Survival or tag maze where monsters actively chase the player.",
              rush: "Beat-the-clock speedrun maze with time bonuses."
            }
          },
          sketch_complexity: {
            type: "score",
            instructions: "How visually dense, messy, or complex is this sketch to interpret?",
            criteria: [
              "Clean grid paper or simple clear shapes",
              "Moderate freehand notebook doodle",
              "Dense, tilted, messy, or intricate freehand drawing requiring careful spatial reasoning"
            ]
          }
        }
      }),
      CONFIG.DECISION_TIMEOUT_MS,
      `Gemini(${CONFIG.DECISION_MODEL})`
    );

    const answers = result?.answers || {};
    const safeAns = answers.is_kid_safe;
    const engineAns = answers.best_engine;
    const compAns = answers.sketch_complexity;

    const bestEngine = CONFIG.ALLOWED_MODES.includes(engineAns?.choice)
      ? engineAns.choice
      : "quest";
    const confidence = Number((engineAns?.confidence ?? 0.5).toFixed(2));
    const complexityScore = Number((compAns?.score ?? 0.5).toFixed(2));
    const kidSafe = (safeAns?.noul ?? 0.99) >= 0.25;
    const ms = Date.now() - t0;

    console.log(
      JSON.stringify({
        severity: "INFO",
        event: "decision_route",
        model: CONFIG.DECISION_MODEL,
        bestEngine,
        confidence,
        complexityScore,
        kidSafe,
        ms
      })
    );

    return {
      kidSafe,
      unusablePhoto: false,
      bestEngine,
      confidence,
      complexityScore,
      ms,
      source: "gemini-decision-1"
    };
  } catch (err) {
    console.warn(`[decision] fallback reason=${err?.message || err}`);
    return { ...fallback, ms: Date.now() - t0 };
  }
}

async function runInteractionWithFallback({
  input,
  systemInstruction,
  schema,
  primaryModel = CONFIG.PRIMARY_MODEL,
  fallbackModels = CONFIG.FALLBACK_MODELS,
  thinkingLevel = "medium",
  timeoutMs = CONFIG.GEMINI_TIMEOUT_MS,
  store = true,
  previousInteractionId = null,
  promptCharCount = 0
}) {
  const client = getClient();
  const models = Array.from(new Set([primaryModel, ...fallbackModels].filter(Boolean)));
  let lastError = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const t0 = Date.now();
      try {
        const params = {
          model,
          input,
          system_instruction: systemInstruction,
          store,
          generation_config: {
            thinking_level: thinkingLevel
          }
        };
        if (previousInteractionId && mIdx === 0 && attempt === 1) {
          params.previous_interaction_id = previousInteractionId;
        }
        if (schema) {
          params.response_format = {
            type: "text",
            mime_type: "application/json",
            schema
          };
        }

        const interaction = await withTimeout(
          client.interactions.create(params),
          timeoutMs,
          `Gemini(${model})`
        );

        const text = extractOutputText(interaction);
        const ms = Date.now() - t0;
        console.log(
          JSON.stringify({
            severity: "INFO",
            event: "gemini_interaction",
            model,
            attempt,
            promptChars: promptCharCount,
            outChars: text.length,
            ms
          })
        );
        return { text, model, ms, interactionId: interaction?.id || null };
      } catch (err) {
        const ms = Date.now() - t0;
        lastError = err;
        console.warn(
          `[gemini] model=${model} attempt=${attempt} promptChars=${promptCharCount} ms=${ms} status=err msg=${err?.message || err}`
        );
        // If previous_interaction_id caused a lookup/version issue, retry immediately without it
        if (previousInteractionId && attempt < maxAttempts) {
          previousInteractionId = null;
          continue;
        }
        if (attempt < maxAttempts && isRetryableStatus(err)) {
          await sleep(900);
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error("All Gemini models failed");
}

const ARCADE_SDK_SPEC = `
ArcadeSDK API available inside setup(sdk) and tick(dt, input, sdk):
- Canvas size: sdk.width (640), sdk.height (420), 2D context: sdk.ctx
- Game metadata: sdk.sprites ({ hero, coin, foe, goal }), sdk.theme, sdk.difficultyScale (number ~0.8..1.25; multiply hazard/enemy speed by this!)
- Sketch layout helper: sdk.sketchEntities() returns { cols, rows, player:{x,y}, goal:{x,y}, walls:[{x,y,w,h}], coins:[{x,y}], foes:[{x,y}] } mapped from the player's paper sketch into 640x420 pixel coordinates!
- Drawing helpers:
  - sdk.clear(bgHex)
  - sdk.drawSprite(emoji, x, y, sizePx)
  - sdk.drawBar(x, y, w, h, ratio0to1, fillColor)
  - sdk.burst(x, y, color)
  - sdk.popup(x, y, text, color)
- Math helpers: sdk.clamp(v, min, max), sdk.dist(x1, y1, x2, y2), sdk.overlap(ax, ay, ar, bx, by, br)
- Lifecycle callbacks:
  - sdk.hud({ score, total, deaths, timeLeftSec })
  - sdk.hurt()   // increments death counter & triggers visual feedback
  - sdk.win(stars1to3)
  - sdk.lose(reason)
- Input object passed every tick(dt, input, sdk) with dt in seconds (<= 0.05):
  - Held booleans: input.left, input.right, input.up, input.down, input.action
  - Edge triggers: input.upJustPressed, input.actionJustPressed
  - Pointer on canvas: input.pointer ({ x, y, down, justPressed })
Rules for customGame.code:
- Output plain JavaScript ONLY (NO markdown fences, NO HTML, NO import/fetch/eval/window/document/parent).
- Define BOTH: function setup(sdk) { ... } and function tick(dt, input, sdk) { ... }.
- Store state on sdk.state. Guard against ended state so sdk.win() / sdk.lose() only fires once.
- Support BOTH keyboard/D-pad AND touch/pointer controls smoothly! Keep code concise (<= 135 lines).
`;

/**
 * Turn a hand-drawn sketch + optional text/voice idea into a playable multi-genre or custom Any-Game level.
 */
export async function generateLevelFromSketch({
  imageBuffer,
  imageMimeType,
  audioBuffer,
  audioMimeType,
  userPrompt = "",
  preferredMode = "auto"
}) {
  const decision = await routeSketchWithDecision({ imageBuffer, imageMimeType, userPrompt });

  if (!decision.kidSafe) {
    throw new Error("Input flagged as not kid-safe");
  }

  const keywordMode = inferKeywordMode(userPrompt);
  const targetMode =
    preferredMode && preferredMode !== "auto"
      ? preferredMode
      : keywordMode || decision.bestEngine || "quest";

  const isCustom = targetMode === "custom";
  const escalateToNeon =
    isCustom || decision.complexityScore >= 1.25 || decision.confidence < 0.65;

  const primaryModel = escalateToNeon ? CONFIG.ESCALATION_MODEL : CONFIG.PRIMARY_MODEL;
  const fallbackModels = escalateToNeon
    ? [CONFIG.PRIMARY_MODEL, "gemini-3.5-flash-lite"]
    : [CONFIG.ESCALATION_MODEL, "gemini-3.5-flash-lite"];
  const thinkingLevel = isCustom
    ? "low"
    : decision.complexityScore >= 1.4
      ? "medium"
      : "low";
  const timeoutMs = isCustom ? CONFIG.CUSTOM_GAME_TIMEOUT_MS : CONFIG.GEMINI_TIMEOUT_MS;

  const genreGuidance = {
    racer: `Design a TOP-DOWN RACING TRACK on an 8-13 x 12-18 grid:
- Carve wide 2-to-3-tile continuous roads ('.') or an oval/loop circuit around interior '#' islands.
- Place 'o' as nitro boost pads along straights and 'x' as oil slicks/hazards on corners (never right on P).
- Keep 'F' far around the track from 'P' and set physics.laps to 2 (if looped) or 1 (point-to-point).`,
    platformer: `Design a SIDE-VIEW PLATFORMER on an 8-12 x 12-18 grid:
- Make the bottom row '#' ground, and build staggered horizontal '#' floating ledges/platforms with 1-2 tile vertical gaps so a jumper can climb!
- Place 'P' near bottom-left on solid '#' floor, 'F' on an upper-right ledge, 'o' stars along jumps, and 'x' patrol critters walking on ledges.`,
    blaster: `Design an OPEN ARENA SHOOTER on an 8-12 x 12-18 grid:
- Leave wide open space with scattered 1x2 or 2x2 '#' cover pillars, 4 to 7 'x' alien/tank foes, 3 to 5 'o' power cells, 'P' at a safe edge, and 'F' warp gate.`,
    custom: `Design BOTH:
1. A valid fallback grid (# . o x P F) faithful to the drawing, AND
2. A genuinely fun, custom 60fps ArcadeSDK JavaScript mini-game in customGame.code tailored to the player's sketch and idea (e.g., Brick Breaker, Flappy Bird, Pong, Pinball, Dodgeball, Snake, Catcher, etc.) using sdk.sketchEntities() so shapes from their drawing appear in the game!
${ARCADE_SDK_SPEC}`,
    quest: `Classic top-down maze with winding '#' corridors, bonus 'o' coins, patrolling 'x' foes, 'P' start, and 'F' finish.`,
    treasure: `Treasure Lock maze where ALL 'o' coins are reachable before unlocking 'F'.`,
    chase: `Open-looped arena maze with multiple escape routes so 'x' chasers can be outmaneuvered.`,
    rush: `Brisk speedrun maze with 3-5 'o' time-bonus items along risk/reward shortcuts.`
  };

  const systemInstruction = `You are Sketch-to-Play, a cheerful game designer turning children's hand-drawn paper sketches into playable 2D games across ANY genre!

You MUST understand BOTH:
1. Neat grid-paper drawings with explicit letters/symbols (#/shaded squares, o, x, P, F)
2. Rough freehand kid doodles on blank/lined paper (tracks, platforms, spaceships, paddles, dragons, stick figures, flags).

Target Game Engine: "${targetMode}"
${genreGuidance[targetMode] || genreGuidance.quest}

Grid rules (ALWAYS required even in custom mode):
- Rectangular 7 to 16 rows x 10 to 18 cols using ONLY '#', '.', 'o', 'x', 'P', 'F' with a '#' outer border.
- Exactly ONE 'P' and ONE 'F', walkable path from 'P' to 'F', and keep 'x' at least 2 tiles away from 'P'.
- Write warm, simple English for kids ages 7-14.`;

  const promptText = [
    `Convert this hand-drawn sketch into a playable "${targetMode}" game.`,
    userPrompt ? `Player's game idea: "${userPrompt.slice(0, CONFIG.MAX_PROMPT_CHARS)}"` : "",
    audioBuffer ? "The player also attached a voice recording — listen and weave their theme, genre, collectibles, and hazards into the game." : "",
    `Set gameMode to "${targetMode}". Keep title <= 40 chars and story to 2 fun sentences.`
  ]
    .filter(Boolean)
    .join("\n");

  const inputBlocks = [{ type: "text", text: promptText }];
  if (imageBuffer) {
    inputBlocks.push({
      type: "image",
      data: imageBuffer.toString("base64"),
      mime_type: imageMimeType || "image/jpeg",
      resolution: "high"
    });
  }
  if (audioBuffer) {
    inputBlocks.push({
      type: "audio",
      data: audioBuffer.toString("base64"),
      mime_type: audioMimeType || "audio/webm"
    });
  }

  const { text, model, ms, interactionId } = await runInteractionWithFallback({
    input: inputBlocks,
    systemInstruction,
    schema: isCustom ? CUSTOM_ARCADE_SCHEMA : LEVEL_SCHEMA,
    primaryModel,
    fallbackModels,
    thinkingLevel,
    timeoutMs,
    store: true,
    promptCharCount: promptText.length + systemInstruction.length
  });

  const parsed = parseJsonSafe(text);

  if (isCustom && parsed?.customGame) {
    const check = sanitizeAndValidateArcadeCode(parsed.customGame.code);
    if (check.ok) {
      parsed.customGame.code = check.code;
      parsed.gameMode = "custom";
    } else {
      console.warn(`[custom-arcade] syntax check failed (${check.reason}); falling back to ${parsed.fallbackGenre || "blaster"}`);
      parsed.gameMode = CONFIG.BUILT_IN_ENGINES.includes(parsed.fallbackGenre)
        ? parsed.fallbackGenre
        : "blaster";
      parsed.customGame = null;
    }
  }

  return {
    data: parsed,
    decision,
    interactionId,
    model,
    buildMs: ms
  };
}

/**
 * Adapt an existing grid (or custom ArcadeSDK game) to be easier or harder with stateful Coach memory.
 */
export async function adaptLevelWithCoach({
  grid,
  deaths = 0,
  timeSec = 0,
  coins = 0,
  totalCoins = 0,
  won = false,
  requestedMode = "auto",
  gameMode = "quest",
  title = "Your Game",
  previousInteractionId = null,
  physics = null,
  customGame = null
}) {
  const target =
    requestedMode === "easier" || requestedMode === "harder"
      ? requestedMode
      : deaths >= 3 || !won
        ? "easier"
        : "harder";

  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  const isCustom = gameMode === "custom" && Boolean(customGame?.code);

  const systemInstruction = `You are the friendly Sketch-to-Play Game Coach.
You adapt an existing game to match the player's skill while keeping their paper drawing recognizable.
Strict rules:
- Output grid MUST have EXACTLY ${rows} rows and ${cols} characters per row using ONLY '#', '.', 'o', 'x', 'P', 'F'.
- Keep 'P' and 'F' at their EXACT original coordinates, keep '#' outer border, keep P->F walkable, and keep 'x' >= 2 tiles from 'P'.
- Tune physics (speed, drift, gravity, jumpForce, fireRate, laps) appropriately for ${gameMode}.
- Return a warm, encouraging 1-line hint (max 120 chars) in English referencing what happened in their run.${
    isCustom ? `\n- Also return updatedCustomCode with complete setup(sdk) and tick(dt, input, sdk) JS tuned ${target.toUpperCase()} (no markdown fences).` : ""
  }`;

  const promptText = `Game "${title}" (engine: ${gameMode})
Current grid (${rows}x${cols}):
${grid.join("\n")}
Current physics: ${JSON.stringify(physics || {})}
${isCustom ? `Current customGame (${customGame.genreLabel}):\n${customGame.code}` : ""}

Player run stats:
- Won: ${won}
- Deaths/Hits: ${deaths}
- Time: ${timeSec}s
- Score/Collectibles: ${coins} of ${totalCoins}

Task: Make this game **${target.toUpperCase()}**.
${
  target === "easier"
    ? "- Reduce hazard pressure, widen tight paths/jumps, boost player control/fireRate slightly, or add helpful pickups."
    : "- Increase challenge: add 1-2 extra hazards/turns away from P, raise speed/hazard pace slightly, and reward risky pickups."
}`;

  const { text, model, ms, interactionId } = await runInteractionWithFallback({
    input: promptText,
    systemInstruction,
    schema: isCustom ? ADAPT_CUSTOM_SCHEMA : ADAPT_SCHEMA,
    primaryModel: isCustom ? CONFIG.ESCALATION_MODEL : CONFIG.PRIMARY_MODEL,
    fallbackModels: isCustom ? [CONFIG.PRIMARY_MODEL, "gemini-3.5-flash-lite"] : CONFIG.FALLBACK_MODELS,
    thinkingLevel: "low",
    timeoutMs: isCustom ? CONFIG.CUSTOM_GAME_TIMEOUT_MS : CONFIG.GEMINI_TIMEOUT_MS,
    store: true,
    previousInteractionId,
    promptCharCount: promptText.length + systemInstruction.length
  });

  const parsed = parseJsonSafe(text);
  let nextCustomGame = null;
  if (isCustom && parsed?.updatedCustomCode) {
    const check = sanitizeAndValidateArcadeCode(parsed.updatedCustomCode);
    if (check.ok) {
      nextCustomGame = {
        genreLabel: customGame.genreLabel,
        controlsHint: parsed.controlsHint || customGame.controlsHint,
        code: check.code
      };
    }
  }

  return {
    data: parsed,
    customGame: nextCustomGame,
    target,
    interactionId,
    model,
    buildMs: ms
  };
}

/**
 * Transcribe a short spoken game idea clip using gemini-3.5-transcribe (v1beta),
 * falling back to gemini-4-hydrogen audio understanding if needed.
 */
export async function transcribeIdeaAudio({ audioBuffer, audioMimeType }) {
  const mime = audioMimeType || "audio/webm";
  const b64 = audioBuffer.toString("base64");

  try {
    const betaClient = getClient("v1beta");
    const t0 = Date.now();
    const interaction = await withTimeout(
      betaClient.interactions.create({
        model: CONFIG.TRANSCRIBE_MODEL,
        input: [{ type: "audio", data: b64, mime_type: mime }],
        generation_config: {
          transcription_config: {
            language_codes: ["en-IN", "en-US", "hi-IN"],
            mode: "smart"
          }
        },
        store: false
      }),
      CONFIG.TRANSCRIBE_TIMEOUT_MS,
      `Gemini(${CONFIG.TRANSCRIBE_MODEL})`
    );
    const text = extractOutputText(interaction).trim();
    console.log(`[gemini] model=${CONFIG.TRANSCRIBE_MODEL} outChars=${text.length} ms=${Date.now() - t0} status=ok`);
    if (text) return { text, model: CONFIG.TRANSCRIBE_MODEL };
  } catch (err) {
    console.warn(`[gemini] transcribe fallback reason=${err?.message || err}`);
  }

  const { text, model } = await runInteractionWithFallback({
    input: [
      {
        type: "text",
        text: "Transcribe or translate the spoken game idea concisely into plain English (one or two sentences, no quotes)."
      },
      { type: "audio", data: b64, mime_type: mime }
    ],
    systemInstruction: "Return only the clean English transcription of what the speaker said.",
    thinkingLevel: "low",
    timeoutMs: CONFIG.TRANSCRIBE_TIMEOUT_MS,
    store: false,
    promptCharCount: 120
  });

  return { text: text.trim(), model };
}
