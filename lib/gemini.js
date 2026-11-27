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

const LEVEL_SCHEMA = {
  type: "object",
  properties: {
    title: {
      type: "string",
      description: "Fun, kid-friendly level title, 2 to 5 words, max 40 characters."
    },
    story: {
      type: "string",
      description: "Kid-friendly 2-sentence story introducing the maze adventure in English."
    },
    theme: {
      type: "string",
      enum: CONFIG.ALLOWED_THEMES,
      description: "Visual theme matching the sketch/idea. Default to 'pastel' unless another world clearly fits."
    },
    gameMode: {
      type: "string",
      enum: CONFIG.ALLOWED_MODES,
      description: "Best gameplay mode: 'quest' (classic maze), 'treasure' (collect all coins to unlock finish), 'chase' (enemies actively stalk player), or 'rush' (beat the clock, coins add time)."
    },
    coinLabel: {
      type: "string",
      description: "Short plural noun for collectibles matching the story, e.g. Coins, Pearls, Stars, Gems."
    },
    foeLabel: {
      type: "string",
      description: "Short plural noun for hazards matching the story, e.g. Ghosts, Sharks, Slimes."
    },
    heroEmoji: { type: "string", description: "Single emoji for the player hero." },
    coinEmoji: { type: "string", description: "Single emoji for collectibles." },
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
    grid: {
      type: "array",
      items: { type: "string" },
      description: "Rectangular array of 7 to 18 equal-length strings using ONLY characters # . o x P F."
    }
  },
  required: [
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
    "grid"
  ]
};

const ADAPT_SCHEMA = {
  type: "object",
  properties: {
    grid: {
      type: "array",
      items: { type: "string" },
      description: "Updated rectangular grid of the EXACT same row count and column width using ONLY # . o x P F, keeping P and F in the exact same coordinates."
    },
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
  required: ["grid", "hint", "difficultyChange"]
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

async function runInteractionWithFallback({
  input,
  systemInstruction,
  schema,
  thinkingLevel = "medium",
  timeoutMs = CONFIG.GEMINI_TIMEOUT_MS,
  promptCharCount = 0
}) {
  const client = getClient();
  const models = [CONFIG.PRIMARY_MODEL, ...CONFIG.FALLBACK_MODELS];
  let lastError = null;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1; // retry once on primary for 429/503

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const t0 = Date.now();
      try {
        const params = {
          model,
          input,
          system_instruction: systemInstruction,
          store: false,
          generation_config: {
            thinking_level: thinkingLevel
          }
        };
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
          `[gemini] model=${model} attempt=${attempt} promptChars=${promptCharCount} outChars=${text.length} ms=${ms} status=ok`
        );
        return { text, model, ms };
      } catch (err) {
        const ms = Date.now() - t0;
        lastError = err;
        console.warn(
          `[gemini] model=${model} attempt=${attempt} promptChars=${promptCharCount} ms=${ms} status=err msg=${err?.message || err}`
        );
        if (attempt < maxAttempts && isRetryableStatus(err)) {
          await sleep(1100);
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error("All Gemini models failed");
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
 * Turn a hand-drawn sketch (grid paper OR rough kid doodle) + optional text/voice idea
 * into a structured, playable level in a single multimodal Gemini call.
 */
export async function generateLevelFromSketch({
  imageBuffer,
  imageMimeType,
  audioBuffer,
  audioMimeType,
  userPrompt = "",
  preferredMode = "auto"
}) {
  const systemInstruction = `You are Sketch-to-Play, a cheerful game designer turning children's hand-drawn paper mazes and doodles into playable 2D grid levels.

You MUST understand BOTH:
1. Neat grid-paper levels with explicit letters/symbols (#/shaded squares, o, x, P, F)
2. Rough, imperfect freehand kid doodles on blank, lined, or graph paper (tilted, uneven lighting, marker squiggles, simple boxes).

How to interpret rough kid drawings faithfully onto an 8 to 15 row by 10 to 18 column grid:
- '#' (Wall): shaded squares, solid blocks, drawn wall lines, rectangles, caves, or outer boundary lines. Always leave a 1-tile '#' border around the outside edge.
- '.' (Floor): open/empty space, corridors, paths between lines.
- 'o' (Coin / Collectible): circles, dots, stars, pearls, hearts, or coins. If a child draws zero coins but mentions collecting items, add 3-5 'o' on open floor tiles.
- 'x' (Enemy / Hazard): X marks, angry faces, monsters, spikes, sharks, fire, or skulls. Keep enemies at least 2 tiles away from P!
- 'P' (Start): letter 'P', 'S', a stick figure, smiley face, hero doodle, or start arrow. Exactly ONE 'P'. If missing, place on an open top-left corridor tile.
- 'F' (Finish / Goal): letter 'F', 'G', a flag, star, trophy, house, door, or crown. Exactly ONE 'F'. If missing, place on an open tile far from 'P'.

CRITICAL PLAYABILITY RULES:
- Every row in 'grid' MUST have the exact same character length.
- Use ONLY the 6 characters '#', '.', 'o', 'x', 'P', 'F'.
- Ensure there is a walkable path from 'P' to 'F' (treat 'x' as passable during path checks).
- Write all text (title, story, labels, sketchNotes) in warm, simple English suitable for kids ages 7-14.`;

  const modeHint =
    preferredMode && preferredMode !== "auto"
      ? `The player explicitly requested gameMode "${preferredMode}". Use "${preferredMode}"!`
      : `Pick the best gameMode ('quest', 'treasure', 'chase', or 'rush') based on the drawing and any idea description.`;

  const promptText = [
    "Convert this hand-drawn sketch into a playable Sketch-to-Play level.",
    userPrompt ? `Player's written game idea: "${userPrompt.slice(0, CONFIG.MAX_PROMPT_CHARS)}"` : "",
    audioBuffer ? "The player also attached a short voice recording describing their game idea — listen to it and weave their theme, story, collectibles, and enemies into the level." : "",
    modeHint,
    "Keep title <= 40 characters and story to 2 fun sentences."
  ]
    .filter(Boolean)
    .join("\n");

  const inputBlocks = [{ type: "text", text: promptText }];

  if (imageBuffer) {
    inputBlocks.push({
      type: "image",
      data: imageBuffer.toString("base64"),
      mime_type: imageMimeType || "image/jpeg"
    });
  }

  if (audioBuffer) {
    inputBlocks.push({
      type: "audio",
      data: audioBuffer.toString("base64"),
      mime_type: audioMimeType || "audio/webm"
    });
  }

  const { text, model, ms } = await runInteractionWithFallback({
    input: inputBlocks,
    systemInstruction,
    schema: LEVEL_SCHEMA,
    thinkingLevel: "medium",
    timeoutMs: CONFIG.GEMINI_TIMEOUT_MS,
    promptCharCount: promptText.length + systemInstruction.length
  });

  const parsed = parseJsonSafe(text);
  return { data: parsed, model, buildMs: ms };
}

/**
 * Adapt an existing grid to be easier or harder with a specific, encouraging one-line coach hint.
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
  title = "Your Maze"
}) {
  const target =
    requestedMode === "easier" || requestedMode === "harder"
      ? requestedMode
      : deaths >= 3 || !won
        ? "easier"
        : "harder";

  const rows = grid.length;
  const cols = grid[0]?.length || 0;

  const systemInstruction = `You are the friendly Sketch-to-Play Maze Coach.
You adapt an existing grid level to match the player's skill while keeping the maze recognizable.
Strict rules:
- Output grid MUST have EXACTLY ${rows} rows and ${cols} characters per row.
- Use ONLY '#', '.', 'o', 'x', 'P', 'F'.
- Keep 'P' and 'F' at their EXACT original (row, col) coordinates.
- Keep a solid '#' outer border and a valid walkable path from P to F.
- Keep enemies 'x' at least 2 tiles away from P.
- Return a warm, encouraging 1-line hint (max 120 chars) in English referencing what happened in their run.`;

  const promptText = `Level "${title}" (mode: ${gameMode})
Current grid (${rows}x${cols}):
${grid.join("\n")}

Player run stats:
- Won: ${won}
- Deaths: ${deaths}
- Time: ${timeSec}s
- Coins collected: ${coins} of ${totalCoins}

Task: Make this level **${target.toUpperCase()}**.
${
  target === "easier"
    ? "- Remove 1-2 enemies ('x') or move them off narrow choke points, widen 1-3 blocking walls ('.'), and place helpful coins ('o') along the safer route."
    : "- Add 1-2 patrolling enemies ('x') in open lanes (not near P), add clever wall turns ('#') while keeping P->F solvable, and tuck bonus coins ('o') in riskier corners."
}`;

  const { text, model, ms } = await runInteractionWithFallback({
    input: promptText,
    systemInstruction,
    schema: ADAPT_SCHEMA,
    thinkingLevel: "low",
    timeoutMs: CONFIG.GEMINI_TIMEOUT_MS,
    promptCharCount: promptText.length + systemInstruction.length
  });

  const parsed = parseJsonSafe(text);
  return { data: parsed, target, model, buildMs: ms };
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
            language_codes: ["en-IN", "en-US"],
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

  // Fallback to gemini-4-hydrogen audio understanding
  const { text, model } = await runInteractionWithFallback({
    input: [
      {
        type: "text",
        text: "Transcribe the spoken game idea concisely in plain English (one or two sentences, no quotes or extra commentary)."
      },
      { type: "audio", data: b64, mime_type: mime }
    ],
    systemInstruction: "Return only the clean English transcription of what the speaker said.",
    thinkingLevel: "low",
    timeoutMs: CONFIG.TRANSCRIBE_TIMEOUT_MS,
    promptCharCount: 120
  });

  return { text: text.trim(), model };
}
