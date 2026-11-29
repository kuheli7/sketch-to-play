import vm from "node:vm";
import { GoogleGenAI } from "@google/genai";
import { CONFIG } from "../config.js";
import { ARCADE_SDK_SPEC } from "./arcade-prompt.js";
import { validateGrid } from "./grid.js";

// Enforce AI Studio API key only (never Vertex AI) per AGENTS.md
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

let activeKeySlot = "primary";
let primaryKeyIndex = 0;
let clientFactoryOverride = null;

function getPrimaryKey1() {
  return (process.env.GEMINI_API_KEY || "").trim();
}

function getPrimaryKey2() {
  return (process.env.GEMINI_API_KEY_2 || "").trim();
}

export function getActivePrimaryKey() {
  const k1 = getPrimaryKey1();
  const k2 = getPrimaryKey2();
  if (primaryKeyIndex === 0) return k1 || k2;
  return k2 || "";
}

function getBackupKey() {
  return (process.env.GEMINI_API_KEY_BACKUP || "").trim();
}

export function getActiveKeySlot() {
  return activeKeySlot;
}

export function __setClientFactoryForTest(fn) {
  clientFactoryOverride = typeof fn === "function" ? fn : null;
}

export function __resetKeySlotForTest() {
  activeKeySlot = "primary";
  primaryKeyIndex = 0;
}

function ensureActiveSlot() {
  if (activeKeySlot === "primary") {
    if (primaryKeyIndex === 0 && !getPrimaryKey1() && getPrimaryKey2()) {
      primaryKeyIndex = 1;
    }
    if (!getActivePrimaryKey() && getBackupKey()) {
      switchToBackupIfAvailable("primary_key_missing");
    }
  }
  return activeKeySlot;
}

function createKidSafetyError(decision) {
  const err = new Error("Input flagged as not kid-safe");
  err.code = "KID_SAFETY_BLOCKED";
  err.decision = {
    ...decision,
    kidSafe: false
  };
  return err;
}

/**
 * Redact any API key string before logging errors.
 */
export function safeErrorMessage(err) {
  let msg = String(err?.message || err || "Unknown error");
  for (const secret of [getPrimaryKey1(), getPrimaryKey2(), getBackupKey()]) {
    if (secret) msg = msg.split(secret).join("[REDACTED]");
  }
  msg = msg.replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED]");
  msg = msg.replace(/\bAQ\.[0-9A-Za-z._-]{20,}/g, "[REDACTED]");
  return msg;
}

/**
 * True when an error indicates the API key is invalid, disabled, or not permitted (401/403).
 */
export function isKeyAuthError(err) {
  const status = Number(err?.status ?? err?.statusCode ?? err?.code ?? 0);
  if (status === 401 || status === 403) return true;
  const code = String(err?.code || err?.status || err?.error?.status || "");
  const msg = String(err?.message || err || "");
  const combined = `${code} ${msg}`;
  // A deleted/retired key comes back from @google/genai as an opaque 400 with an empty body.
  if (/^\s*400\b/.test(msg) && /API error occurred/i.test(msg) && /"response"\s*:\s*\{\s*\}/.test(msg)) {
    return true;
  }
  return (
    /\b(401|403|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|API_KEY_EXPIRED|PERMISSION_DENIED|UNAUTHENTICATED)\b/i.test(
      combined
    ) ||
    /api[\s_-]*key.*(invalid|expired|disabled|not\s+valid|not\s+found|revoked|blocked|denied)/i.test(
      combined
    )
  );
}

export function switchToBackupIfAvailable(reason) {
  if (activeKeySlot === "backup") return false;
  const k1 = getPrimaryKey1();
  const k2 = getPrimaryKey2();
  if (primaryKeyIndex === 0 && k2 && k2 !== k1) {
    primaryKeyIndex = 1;
    console.warn(
      JSON.stringify({
        severity: "WARNING",
        event: "gemini_primary_key_rotated",
        keySlot: "primary",
        primaryKeyIndex: 1,
        reason: String(reason || "primary_key_1_auth_failed").slice(0, 120)
      })
    );
    return true;
  }
  if (!getBackupKey()) return false;
  activeKeySlot = "backup";
  console.warn(
    JSON.stringify({
      severity: "WARNING",
      event: "gemini_key_slot_switched",
      keySlot: "backup",
      reason: String(reason || "primary_auth_failed").slice(0, 120)
    })
  );
  return true;
}

function getClient(apiVersion = "v1beta", slot = activeKeySlot) {
  const apiKey = slot === "backup" ? getBackupKey() : getActivePrimaryKey();
  if (!apiKey) {
    throw new Error(
      slot === "backup" ? "GEMINI_API_KEY_BACKUP is missing" : "GEMINI_API_KEY is missing"
    );
  }
  if (clientFactoryOverride) {
    return clientFactoryOverride({ apiKey, apiVersion, keySlot: slot });
  }
  return new GoogleGenAI({ apiKey, apiVersion });
}

/**
 * Validate and clamp a 2D bounding box [ymin, xmin, ymax, xmax] normalized to 0-1000.
 * Also rescues 0..1 normalized float coordinates if a model emits unit fractions.
 */
export function sanitizeBoundingBox(box) {
  if (!Array.isArray(box) || box.length !== 4) return null;
  let nums = box.map(n => Number(n));
  if (nums.some(n => !Number.isFinite(n))) return null;
  if (nums.every(n => n >= 0 && n <= 1) && (nums[2] > 0 || nums[3] > 0)) {
    nums = nums.map(n => n * 1000);
  }
  let [ymin, xmin, ymax, xmax] = nums.map(n => Math.round(Math.min(1000, Math.max(0, n))));
  if (ymax <= ymin || xmax <= xmin) return null;
  const h = ymax - ymin;
  const w = xmax - xmin;
  // Reject degenerate slivers, stretched wall/margin lines, or whole-page/whole-maze boxes
  if (h < 15 || w < 15) return null;
  if (Math.max(w / h, h / w) > 4.5) return null;
  if (h * w > 650 * 650) return null;
  return [ymin, xmin, ymax, xmax];
}

export const THEME_DEFAULT_PALETTES = {
  pastel: { bg: "#F4F0FA", surface: "#FFFFFF", accent: "#7C5CBF", ink: "#2F2640" },
  terracotta: { bg: "#F5ECE6", surface: "#FCF8F5", accent: "#B86B4B", ink: "#3A2820" },
  moss: { bg: "#EDF2EC", surface: "#F8FAF7", accent: "#5D8768", ink: "#243328" },
  coastal: { bg: "#EAF1F5", surface: "#F7FAFC", accent: "#4E8399", ink: "#20333D" },
  lantern: { bg: "#26232E", surface: "#332F3D", accent: "#C9965B", ink: "#F3EDE4" },
  space: { bg: "#1D2436", surface: "#283148", accent: "#7F95C9", ink: "#EAEFF7" },
  jungle: { bg: "#243028", surface: "#314136", accent: "#7DA678", ink: "#EEF3EC" },
  ocean: { bg: "#1F303B", surface: "#2B404E", accent: "#6CA6B5", ink: "#EAF3F6" },
  castle: { bg: "#2B2834", surface: "#3A3646", accent: "#A382B8", ink: "#F1EEF5" },
  candy: { bg: "#F7EFF3", surface: "#FFF9FB", accent: "#B87393", ink: "#3D2633" },
  lava: { bg: "#2B2224", surface: "#3B2E31", accent: "#C46D57", ink: "#F5ECEA" }
};

export function getDefaultPaletteForTheme(theme = "pastel") {
  const base = THEME_DEFAULT_PALETTES[theme] || THEME_DEFAULT_PALETTES.pastel;
  return { ...base };
}

function normalizeHexColor(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  const m6 = s.match(/^#?([0-9a-f]{6})$/i);
  if (m6) return `#${m6[1].toUpperCase()}`;
  const m3 = s.match(/^#?([0-9a-f]{3})$/i);
  if (m3) {
    const [r, g, b] = m3[1].toUpperCase();
    return `#${r}${r}${g}${g}${b}${b}`;
  }
  return null;
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function rgbToHex(r, g, b) {
  const toHex = v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHsl(r, g, b) {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return { h: 0, s: 0, l };
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return { h: h / 6, s, l };
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const hue2rgb = (p, q, t) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return {
    r: Math.round(hue2rgb(p, q, h + 1 / 3) * 255),
    g: Math.round(hue2rgb(p, q, h) * 255),
    b: Math.round(hue2rgb(p, q, h - 1 / 3) * 255)
  };
}

function muteHexColor(hex, maxSat) {
  const { r, g, b } = hexToRgb(hex);
  const { h, s, l } = rgbToHsl(r, g, b);
  if (s <= maxSat) return hex;
  const muted = hslToRgb(h, maxSat, l);
  return rgbToHex(muted.r, muted.g, muted.b);
}

function relativeLuminance(hex) {
  const { r, g, b } = hexToRgb(hex);
  const lin = v => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

function contrastRatio(hexA, hexB) {
  const l1 = relativeLuminance(hexA);
  const l2 = relativeLuminance(hexB);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

/**
 * Validate, desaturate, and contrast-guard a muted 4-color palette { bg, surface, accent, ink }.
 */
export function sanitizePalette(raw, theme = "pastel") {
  const def = getDefaultPaletteForTheme(theme);
  if (!raw || typeof raw !== "object") return def;

  const bgRaw = normalizeHexColor(raw.bg);
  const surfaceRaw = normalizeHexColor(raw.surface);
  const accentRaw = normalizeHexColor(raw.accent);
  const inkRaw = normalizeHexColor(raw.ink);

  const bg = bgRaw ? muteHexColor(bgRaw, 0.36) : def.bg;
  let surface = surfaceRaw ? muteHexColor(surfaceRaw, 0.36) : def.surface;
  const accent = accentRaw ? muteHexColor(accentRaw, 0.56) : def.accent;
  let ink = inkRaw ? muteHexColor(inkRaw, 0.35) : def.ink;

  const bgLum = relativeLuminance(bg);
  if (contrastRatio(bg, ink) < 4.5) {
    ink = bgLum > 0.35 ? "#2B2735" : "#F2EEE8";
  }
  // Keep surface readable with ink as well
  if (contrastRatio(surface, ink) < 4.0) {
    const { r, g, b } = hexToRgb(bg);
    const { h, s, l } = rgbToHsl(r, g, b);
    const nextL = bgLum > 0.35 ? Math.min(0.98, l + 0.06) : Math.min(0.32, l + 0.07);
    const adj = hslToRgb(h, Math.min(s, 0.28), nextL);
    surface = rgbToHex(adj.r, adj.g, adj.b);
  }

  return { bg, surface, accent, ink };
}

/**
 * Clean optional 1-sentence creative twist string (or null if empty).
 */
export function sanitizeTwist(raw) {
  if (typeof raw !== "string") return null;
  const cleaned = raw
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^["'“”]+|["'“”]+$/g, "")
    .trim();
  if (!cleaned) return null;
  return cleaned.slice(0, 120);
}

const HERO_PROP_REMAP = new Map([
  ["🛡", "🤺"],
  ["⚔", "🤺"],
  ["🗡", "🤺"],
  ["🏹", "🤺"],
  ["🪓", "🤺"],
  ["🏴‍☠", "🦜"]
]);

const HERO_FLAG_REJECT = new Set(["🚩", "🏁", "🏳", "🏴", "⚑", "⚐"]);

/**
 * Ensure the player hero sprite is a living character/creature/vehicle emoji,
 * never an inanimate shield/weapon prop or plain flag glyph.
 */
export function sanitizeHeroEmoji(raw, fallback) {
  if (typeof raw !== "string") return fallback;
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  if (/^[A-Za-z0-9_\-\s]{2,}$/.test(trimmed)) return fallback;
  const glyph = Array.from(trimmed).slice(0, 4).join("");
  const normalized = glyph.replace(/\uFE0F/g, "");
  if (HERO_PROP_REMAP.has(normalized)) return HERO_PROP_REMAP.get(normalized);
  if (HERO_FLAG_REJECT.has(normalized)) return fallback;
  return glyph;
}

const PALETTE_SCHEMA = {
  type: "object",
  properties: {
    bg: {
      type: "string",
      description: "Muted, low-saturation hex background color matching the world mood (e.g. '#1D2436' or '#F4F0FA')."
    },
    surface: {
      type: "string",
      description: "Muted card/tile surface hex color slightly lighter than bg."
    },
    accent: {
      type: "string",
      description: "Soft, muted hex accent color (never harsh neon)."
    },
    ink: {
      type: "string",
      description: "Readable, high-contrast muted hex text color against bg and surface."
    }
  },
  required: ["bg", "surface", "accent", "ink"]
};

const PHYSICS_SCHEMA = {
  type: "object",
  properties: {
    speed: { type: "number", description: "Player movement/car speed multiplier from 0.7 to 1.5 (1.0 default)." },
    drift: { type: "number", description: "Racer grip/drift multiplier from 0.7 to 1.4 (1.0 default)." },
    gravity: { type: "number", description: "Platformer gravity multiplier from 0.6 to 1.5 (1.0 default)." },
    jumpForce: { type: "number", description: "Platformer jump height multiplier from 0.8 to 1.4 (1.0 default)." },
    fireRate: { type: "number", description: "Blaster fire rate multiplier from 0.7 to 1.5 (1.0 default)." },
    laps: {
      type: "integer",
      description: "Number of laps for racer tracks (1 to 3; use 3 laps for looped circuits so races feel substantial)."
    }
  },
  required: ["speed", "drift", "gravity", "jumpForce", "fireRate", "laps"]
};

const LEVEL_PROPERTIES = {
  title: {
    type: "string",
    description: "Vivid, evocative, kid-friendly level title, 2 to 5 words, max 40 characters (avoid generic names)."
  },
  story: {
    type: "string",
    description: "Rich, evocative, kid-friendly 2-sentence adventure story in English setting the world and goal."
  },
  twist: {
    type: "string",
    description:
      "One short, genuinely inventive, kid-friendly sentence describing a memorable gameplay twist tailored to the adventure (e.g. 'Collecting lantern fireflies reveals hidden treasure alcoves across the cavern!'). Max 110 chars."
  },
  theme: {
    type: "string",
    enum: CONFIG.ALLOWED_THEMES,
    description: "Visual theme matching the sketch/idea."
  },
  palette: PALETTE_SCHEMA,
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
  heroEmoji: {
    type: "string",
    description:
      "Single living character, person, creature, animal, robot, or vehicle emoji for the player hero (e.g. 🤺, 🧙, 🦸, 🦖, 🐧, 🚀, 🏎️) — NEVER an inanimate prop, shield 🛡️, weapon ⚔️, or flag 🏴‍☠️/🚩."
  },
  coinEmoji: { type: "string", description: "Single emoji for collectibles/boosts." },
  foeEmoji: { type: "string", description: "Single emoji for enemies/hazards." },
  goalEmoji: { type: "string", description: "Single emoji for the finish/goal." },
  sketchNotes: {
    type: "string",
    description: "One short sentence telling the player what Gemini recognized in their drawing or designed from their idea."
  },
  voiceSummary: {
    type: "string",
    description: "Short summary of any text or voice idea provided, or empty string if none."
  },
  physics: PHYSICS_SCHEMA,
  heroBox: {
    type: "array",
    items: { type: "integer" },
    description:
      "2D bounding box [ymin, xmin, ymax, xmax] normalized to 0-1000 ONLY when the player drew an actual character, creature, stick figure, face, car, or spaceship doodle as the hero. If the start marker is just the plain letter 'P', a dot, or a simple arrow (or no photo), return []."
  },
  goalBox: {
    type: "array",
    items: { type: "integer" },
    description:
      "2D bounding box [ymin, xmin, ymax, xmax] normalized to 0-1000 ONLY when the player drew an actual illustrated goal like a flag, crown, star, castle, or trophy. If the finish marker is just the plain letter 'F' (or no photo), return []."
  },
  grid: {
    type: "array",
    items: { type: "string" },
    description:
      "Substantial rectangular array of 10 to 13 equal-length strings (7 to 18 allowed when matching a sketch, max 25) x 16 to 22 columns (max 25) using ONLY characters # . o x P F, with multi-room/multi-section depth, 6 to 12 'o' pickups, and 3 to 6 well-spaced 'x' hazards."
  }
};

const LEVEL_REQUIRED = [
  "title",
  "story",
  "twist",
  "theme",
  "palette",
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
  "heroBox",
  "goalBox",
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
          description: "Short 2-4 word label matching the player's exact game concept, e.g. 'Cannon Castle Siege', 'Tower Defense', 'Hoops Shootout', 'Chess vs AI'."
        },
        controlsHint: {
          type: "string",
          description: "Clear 1-line control instructions for keyboard & pointer/touch, max 100 chars."
        },
        code: {
          type: "string",
          description: "Plain JavaScript defining function setup(sdk) and function tick(dt, input, sdk) using procedural 2.5D/vector ArcadeSDK art (no OS emoji clutter, no canvas HUD hearts). No markdown fences."
        }
      },
      required: ["genreLabel", "controlsHint", "code"]
    }
  },
  required: [...LEVEL_REQUIRED, "fallbackGenre", "customGame"]
};

const CUSTOM_TEXT_ARCADE_SCHEMA = {
  ...CUSTOM_ARCADE_SCHEMA,
  properties: {
    ...CUSTOM_ARCADE_SCHEMA.properties,
    grid: {
      type: "array",
      items: { type: "string" },
      description:
        "Compact 7 rows x 12 columns rectangular fallback grid using ONLY # . o x P F (outer '#' border, one P, one F, 2-3 'o', 1-2 'x' >=3 tiles from P) — keep compact so your token & design budget goes into bespoke customGame.code!"
    }
  }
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
    theme: {
      type: "string",
      enum: CONFIG.ALLOWED_THEMES,
      description: "Optional updated visual theme if the player asked to change the world/mood (e.g. 'lava', 'space', 'ocean', 'candy')."
    },
    palette: PALETTE_SCHEMA,
    heroEmoji: {
      type: "string",
      description:
        "Optional replacement single living character, person, creature, animal, robot, or vehicle emoji for the hero ONLY if the player asked to change the hero/character (e.g. 🤺, 🧙, 🦸, 🦖, 🐧, 🚀, 🏎️) — NEVER an inanimate prop, shield 🛡️, weapon ⚔️, or flag 🏴‍☠️/🚩."
    },
    coinEmoji: {
      type: "string",
      description: "Optional replacement single emoji for collectibles ONLY if the player asked to change coins/pickups."
    },
    foeEmoji: {
      type: "string",
      description: "Optional replacement single emoji for hazards/foes ONLY if the player asked to change enemies."
    },
    goalEmoji: {
      type: "string",
      description: "Optional replacement single emoji for the goal ONLY if the player asked to change the finish."
    },
    hint: {
      type: "string",
      description: "Encouraging, kid-friendly one-line coach tip specific to the player's run or request, max 120 characters."
    },
    difficultyChange: {
      type: "string",
      enum: ["easier", "harder", "balanced"],
      description: "Whether the adapted level was made easier, harder, or balanced for a custom request."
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
  try {
    return JSON.parse(cleaned);
  } catch (err) {
    const firstBrace = cleaned.indexOf("{");
    const lastBrace = cleaned.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw err;
  }
}

const FORBIDDEN_ARCADE_PATTERNS = [
  { re: /\beval\s*\(/, label: "Forbidden eval()" },
  { re: /\b(?:new\s+)?Function\s*\(/, label: "Forbidden Function()" },
  { re: /\.constructor\s*\(/, label: "Forbidden constructor() escape" },
  { re: /\[\s*['"]constructor['"]\s*\]/, label: "Forbidden constructor lookup" },
  { re: /\b__proto__\b/, label: "Forbidden __proto__ access" },
  { re: /\brequire\s*\(/, label: "Forbidden require()" },
  { re: /\bprocess\.(?:env|exit|mainModule|binding|kill)\b/, label: "Forbidden process access" },
  { re: /\bimport\s*\(/, label: "Forbidden dynamic import()" },
  { re: /\bfetch\s*\(/, label: "Forbidden fetch()" },
  { re: /\bXMLHttpRequest\b/, label: "Forbidden XMLHttpRequest" },
  { re: /\bWebSocket\b/, label: "Forbidden WebSocket" },
  { re: /\bimportScripts\b/, label: "Forbidden importScripts" },
  { re: /\b(?:alert|confirm|prompt)\s*\(/, label: "Forbidden blocking browser dialog" },
  { re: /\bdocument\.(?:cookie|write|writeln)\b/, label: "Forbidden document access" },
  { re: /\b(?:localStorage|sessionStorage|indexedDB)\b/, label: "Forbidden storage access" },
  { re: /\bnavigator\.sendBeacon\b/, label: "Forbidden navigator.sendBeacon" },
  { re: /\bwindow\.open\b/, label: "Forbidden window.open()" },
  { re: /\b(?:window|globalThis|self)\.(?:parent|top)\b/, label: "Forbidden parent/top access" },
  { re: /\b(?:location\.href|top\.location)\b/, label: "Forbidden navigation" },
  { re: /\b(?:parent|top|self|globalThis)\.postMessage\b/, label: "Forbidden postMessage" },
  {
    re: /\b(?:setInterval|setTimeout|requestAnimationFrame)\s*\(/,
    label: "Forbidden timer/RAF call — use dt timers inside tick(dt, input, sdk) instead"
  },
  { re: /<\/?script\b/i, label: "Forbidden script tag" }
];

const DEFAULT_SMOKE_GRID = [
  "############",
  "#P..o..x..F#",
  "#..##..##..#",
  "#..o....o..#",
  "#....##....#",
  "#..x....o..#",
  "############"
];

function createMockCanvasCtx(onDraw = null, onBadGeom = null) {
  const noop = () => {};
  const checkFiniteNums = (fnName, vals, asTypeError = false) => {
    for (const v of vals) {
      if (typeof v === "number" && !Number.isFinite(v)) {
        if (asTypeError) {
          throw new TypeError(`Non-finite value passed to ctx.${fnName}()`);
        }
        if (onBadGeom) {
          onBadGeom(`Non-finite geometry passed to ctx.${fnName}()`);
        }
        return false;
      }
    }
    return true;
  };
  const makeGrad = () => ({
    addColorStop: offset => {
      const n = Number(offset);
      if (!Number.isFinite(n) || n < 0 || n > 1) {
        throw new RangeError(
          `Gradient addColorStop offset (${offset}) out of [0, 1] range — clamp offsets with sdk.clamp(t, 0, 1)`
        );
      }
    }
  });
  const drawMethods = new Set([
    "fillRect",
    "strokeRect",
    "fill",
    "stroke",
    "fillText",
    "strokeText",
    "drawImage"
  ]);
  const checkArcLike = (fnName, x, y, r1, r2 = 0) => {
    if (!checkFiniteNums(fnName, [x, y, r1, r2])) return;
    if ((typeof r1 === "number" && r1 < 0) || (typeof r2 === "number" && r2 < 0)) {
      throw new RangeError(`The radius provided to ctx.${fnName}() is negative (${r1 < 0 ? r1 : r2})`);
    }
  };
  const base = {
    fillStyle: "#000000",
    strokeStyle: "#000000",
    lineWidth: 1,
    globalAlpha: 1,
    globalCompositeOperation: "source-over",
    font: "16px sans-serif",
    textAlign: "left",
    textBaseline: "alphabetic",
    lineCap: "butt",
    lineJoin: "miter",
    miterLimit: 10,
    shadowColor: "rgba(0,0,0,0)",
    shadowBlur: 0,
    shadowOffsetX: 0,
    shadowOffsetY: 0,
    canvas: { width: 640, height: 420 },
    arc: (x, y, r) => checkArcLike("arc", x, y, r),
    ellipse: (x, y, rx, ry) => checkArcLike("ellipse", x, y, rx, ry),
    arcTo: (x1, y1, _x2, _y2, r) => checkArcLike("arcTo", x1, y1, r),
    fillRect: (x, y, w, h) => {
      if (onDraw) onDraw();
      checkFiniteNums("fillRect", [x, y, w, h]);
    },
    strokeRect: (x, y, w, h) => {
      if (onDraw) onDraw();
      checkFiniteNums("strokeRect", [x, y, w, h]);
    },
    clearRect: (x, y, w, h) => checkFiniteNums("clearRect", [x, y, w, h]),
    rect: (x, y, w, h) => checkFiniteNums("rect", [x, y, w, h]),
    roundRect: (x, y, w, h, radii = 0) => {
      checkFiniteNums("roundRect", [x, y, w, h]);
      const list = Array.isArray(radii) ? radii : [radii];
      for (const r of list) {
        const val = typeof r === "object" && r !== null ? Math.min(Number(r.x) || 0, Number(r.y) || 0) : Number(r);
        if (!Number.isFinite(val)) {
          if (onBadGeom) onBadGeom("Non-finite radius passed to ctx.roundRect()");
          return;
        }
        if (val < 0) {
          throw new RangeError(`The radius provided to ctx.roundRect() is negative (${val})`);
        }
      }
    },
    moveTo: (x, y) => checkFiniteNums("moveTo", [x, y]),
    lineTo: (x, y) => checkFiniteNums("lineTo", [x, y]),
    quadraticCurveTo: (cpx, cpy, x, y) => checkFiniteNums("quadraticCurveTo", [cpx, cpy, x, y]),
    bezierCurveTo: (cp1x, cp1y, cp2x, cp2y, x, y) =>
      checkFiniteNums("bezierCurveTo", [cp1x, cp1y, cp2x, cp2y, x, y]),
    translate: (x, y) => checkFiniteNums("translate", [x, y]),
    rotate: angle => checkFiniteNums("rotate", [angle]),
    scale: (x, y) => checkFiniteNums("scale", [x, y]),
    drawImage: (img, ...coords) => {
      if (!img || typeof img !== "object") {
        throw new TypeError(
          "Invalid image passed to ctx.drawImage() — use sdk.drawSprite(emoji, x, y, size) for emojis and guard if (sdk.backdrop) before ctx.drawImage()"
        );
      }
      if (onDraw) onDraw();
      checkFiniteNums("drawImage", coords);
    },
    createLinearGradient: (x0, y0, x1, y1) => {
      checkFiniteNums("createLinearGradient", [x0, y0, x1, y1], true);
      return makeGrad();
    },
    createRadialGradient: (x0, y0, r0, x1, y1, r1) => {
      checkFiniteNums("createRadialGradient", [x0, y0, r0, x1, y1, r1], true);
      if (r0 < 0 || r1 < 0) {
        throw new RangeError(
          `The radius provided to ctx.createRadialGradient() is negative (${r0 < 0 ? r0 : r1})`
        );
      }
      return makeGrad();
    },
    createConicGradient: (startAngle, x, y) => {
      checkFiniteNums("createConicGradient", [startAngle, x, y], true);
      return makeGrad();
    },
    createPattern: () => ({}),
    setLineDash: segments => {
      if (!Array.isArray(segments)) {
        throw new TypeError("ctx.setLineDash() requires an array of numbers, e.g. ctx.setLineDash([6, 4])");
      }
      for (const seg of segments) {
        const n = Number(seg);
        if (!Number.isFinite(n) || n < 0) {
          throw new RangeError(`Invalid dash segment (${seg}) passed to ctx.setLineDash()`);
        }
      }
    },
    measureText: s => ({ width: String(s == null ? "" : s).length * 8 }),
    getTransform: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }),
    getLineDash: () => [],
    getImageData: () => ({ width: 1, height: 1, data: new Uint8ClampedArray(4) }),
    isPointInPath: () => false,
    isPointInStroke: () => false
  };
  return new Proxy(base, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (typeof prop === "symbol") return undefined;
      if (onDraw && drawMethods.has(prop)) {
        return () => {
          onDraw();
        };
      }
      return noop;
    }
  });
}

function buildSmokeSketchEntities(gridRows, onForbiddenWalls = null) {
  const g = Array.isArray(gridRows) && gridRows.length >= 3 ? gridRows : DEFAULT_SMOKE_GRID;
  const W = 640;
  const H = 420;
  const rows = g.length || 7;
  const cols = (typeof g[0] === "string" && g[0].length) || 12;
  const cw = W / cols;
  const ch = H / rows;
  const wallList = [];
  const out = {
    cols,
    rows,
    player: { x: 80, y: 210 },
    goal: { x: 560, y: 210 },
    coins: [],
    foes: []
  };
  for (let y = 0; y < rows; y++) {
    const row = typeof g[y] === "string" ? g[y] : "";
    for (let x = 0; x < Math.min(cols, row.length); x++) {
      const sym = row[x];
      const cx = (x + 0.5) * cw;
      const cy = (y + 0.5) * ch;
      if (sym === "#") wallList.push({ x: x * cw, y: y * ch, w: cw, h: ch });
      else if (sym === "o") out.coins.push({ x: cx, y: cy });
      else if (sym === "x") out.foes.push({ x: cx, y: cy });
      else if (sym === "P") out.player = { x: cx, y: cy };
      else if (sym === "F") out.goal = { x: cx, y: cy };
    }
  }
  if (typeof onForbiddenWalls === "function") {
    Object.defineProperty(out, "walls", {
      enumerable: true,
      get() {
        onForbiddenWalls();
        return wallList;
      }
    });
  } else {
    out.walls = wallList;
  }
  return out;
}

/**
 * Execute custom ArcadeSDK code for 20 frames (~0.9s across frame-0 preview, action tap,
 * directional drag/release, sustained active gameplay that triggers first-spawn timers, and
 * Play-Again restart with sdk.backdrop loaded) inside an isolated V8 VM context with strict timeouts.
 * Catches runtime ReferenceError/TypeError/infinite loops, negative Canvas arc radii,
 * invalid ctx.drawImage sources, frame-0/early instant hurt/lose/win, runaway hurt loops,
 * forbidden sketchEntities().walls usage on text-only builds, NaN coordinates/HUD values,
 * blank-canvas no-draw bugs, and restart/backdrop crashes before the game reaches the browser.
 */
export function smokeTestArcadeCode(
  cleanedCode,
  { grid = null, sprites = null, theme = "pastel", palette = null, forbidSketchWalls = false } = {}
) {
  const noop = () => {};
  let inSetup = false;
  let inFrame0 = false;
  let frame0Fatal = null;
  let earlyLose = false;
  let activeHurtCount = 0;
  let maxHudDeaths = 0;
  let hudBug = null;
  let usedForbiddenSketchWalls = false;
  let nanBug = null;
  let drawCalls = 0;
  let restartDrawCalls = 0;
  let inRestartPhase = false;
  let simTime = 0;
  let simBackdrop = null;
  const recordDraw = () => {
    drawCalls++;
    if (inRestartPhase) restartDrawCalls++;
  };
  const checkCoords = (fnName, vals, countsAsDraw = true) => {
    if (countsAsDraw) recordDraw();
    if (nanBug) return;
    for (const v of vals) {
      if (typeof v === "number" && !Number.isFinite(v)) {
        nanBug = `Non-finite coordinate (${v}) passed to sdk.${fnName}() — guard division by zero and initialize all state coordinates in setup()`;
        return;
      }
    }
  };
  const checkRadius = (fnName, r) => {
    if (nanBug) return;
    if (typeof r === "number" && r < 0) {
      nanBug = `Negative radius (${r}) passed to sdk.${fnName}() — clamp radii with Math.max(1, r) so Canvas arc() never throws`;
    }
  };

  const safeTheme = CONFIG.ALLOWED_THEMES.includes(theme) ? theme : "pastel";
  const basePal = sanitizePalette(palette, safeTheme);
  const smokeGrid = Array.isArray(grid) && grid.length >= 3 ? grid : DEFAULT_SMOKE_GRID;
  const safeSprites = {
    hero: sprites?.hero || "🦊",
    coin: sprites?.coin || "🪙",
    foe: sprites?.foe || "👾",
    goal: sprites?.goal || "🏁",
    coinLabel: sprites?.coinLabel || "Coins",
    foeLabel: sprites?.foeLabel || "Foes"
  };

  const mockSdk = {
    width: 640,
    height: 420,
    ctx: createMockCanvasCtx(recordDraw, msg => {
      if (!nanBug) nanBug = msg;
    }),
    sprites: safeSprites,
    theme: safeTheme,
    palette: {
      ...basePal,
      accent2: "#D6A85A",
      hazard: "#C96A7B",
      good: "#589B7C"
    },
    twist: "",
    get time() {
      return simTime;
    },
    grid: smokeGrid,
    level: 1,
    totalLevels: 5,
    difficultyScale: 1.0,
    state: {},
    get backdrop() {
      return simBackdrop;
    },
    hasCustomHero: false,
    sketchEntities: () =>
      buildSmokeSketchEntities(
        smokeGrid,
        forbidSketchWalls
          ? () => {
              usedForbiddenSketchWalls = true;
            }
          : null
      ),
    clear: recordDraw,
    drawBlock3D: (x, y, w, h) => checkCoords("drawBlock3D", [x, y, w, h]),
    shadow: (x, y, r) => {
      checkCoords("shadow", [x, y, r]);
      checkRadius("shadow", r);
    },
    rect: (x, y, w, h) => checkCoords("rect", [x, y, w, h]),
    circle: (x, y, r) => {
      checkCoords("circle", [x, y, r]);
      checkRadius("circle", r);
    },
    line: (x1, y1, x2, y2) => checkCoords("line", [x1, y1, x2, y2]),
    text: (_str, x, y) => checkCoords("text", [x, y]),
    drawHero: (x, y, size, angle) => checkCoords("drawHero", [x, y, size, angle]),
    drawSprite: (_emoji, x, y, size, angle) => checkCoords("drawSprite", [x, y, size, angle]),
    drawBar: (x, y, w, h, ratio) => checkCoords("drawBar", [x, y, w, h, ratio]),
    particles: (x, y) => checkCoords("particles", [x, y], false),
    burst: (x, y) => checkCoords("burst", [x, y], false),
    shake: noop,
    flash: noop,
    sfx: noop,
    popup: (x, y, text) => {
      if (typeof x === "string" && typeof y === "number") {
        checkCoords("popup", [y, text], false);
      } else {
        checkCoords("popup", [x, y], false);
      }
    },
    clamp: (v, min, max) => Math.max(min, Math.min(max, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    rand: (min, max) => {
      let lo = Number(min) || 0;
      let hi = max == null ? lo : Number(max);
      if (max == null) {
        hi = lo;
        lo = 0;
      }
      return lo + Math.random() * (hi - lo);
    },
    dist: (x1, y1, x2, y2) => {
      if (x1 && typeof x1 === "object" && y1 && typeof y1 === "object") {
        return Math.hypot((Number(y1.x) || 0) - (Number(x1.x) || 0), (Number(y1.y) || 0) - (Number(x1.y) || 0));
      }
      return Math.hypot(x2 - x1, y2 - y1);
    },
    overlap: (ax, ay, ar, bx, by, br) => {
      if (ax && typeof ax === "object" && ay && typeof ay === "object") {
        const ra = Number(ax.r != null ? ax.r : ax.radius) || 12;
        const rb = Number(ay.r != null ? ay.r : ay.radius) || 12;
        return Math.hypot((Number(ay.x) || 0) - (Number(ax.x) || 0), (Number(ay.y) || 0) - (Number(ax.y) || 0)) < ra + rb;
      }
      return Math.hypot(bx - ax, by - ay) < ar + br;
    },
    hitRect: (ax, ay, aw, ah, bx, by, bw, bh) => {
      if (ax && typeof ax === "object" && ay && typeof ay === "object") {
        const rx1 = Number(ax.x) || 0;
        const ry1 = Number(ax.y) || 0;
        const rw1 = Number(ax.w) || 0;
        const rh1 = Number(ax.h) || 0;
        const rx2 = Number(ay.x) || 0;
        const ry2 = Number(ay.y) || 0;
        const rw2 = Number(ay.w) || 0;
        const rh2 = Number(ay.h) || 0;
        return rx1 < rx2 + rw2 && rx1 + rw1 > rx2 && ry1 < ry2 + rh2 && ry1 + rh1 > ry2;
      }
      return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
    },
    circleRect: (cx, cy, cr, rx, ry, rw, rh) => {
      let x;
      let y;
      let r;
      let bx;
      let by;
      let bw;
      let bh;
      if (cx && typeof cx === "object" && cy && typeof cy === "object") {
        x = Number(cx.x);
        y = Number(cx.y);
        r = Number(cx.r != null ? cx.r : cx.radius);
        bx = Number(cy.x);
        by = Number(cy.y);
        bw = Number(cy.w != null ? cy.w : cy.width);
        bh = Number(cy.h != null ? cy.h : cy.height);
      } else {
        x = Number(cx);
        y = Number(cy);
        r = Number(cr);
        bx = Number(rx);
        by = Number(ry);
        bw = Number(rw);
        bh = Number(rh);
      }
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(r) || r <= 0 || !Number.isFinite(bx) || !Number.isFinite(by) || !Number.isFinite(bw) || !Number.isFinite(bh)) {
        return false;
      }
      const minX = bw >= 0 ? bx : bx + bw;
      const maxX = bw >= 0 ? bx + bw : bx;
      const minY = bh >= 0 ? by : by + bh;
      const maxY = bh >= 0 ? by + bh : by;
      const nx = Math.max(minX, Math.min(x, maxX));
      const ny = Math.max(minY, Math.min(y, maxY));
      const dx = x - nx;
      const dy = y - ny;
      return dx * dx + dy * dy < r * r;
    },
    hud: info => {
      if (!info || typeof info !== "object" || nanBug || hudBug) return;
      for (const k of ["score", "total", "deaths", "timeLeftSec", "hp", "maxHp"]) {
        if (typeof info[k] === "number" && !Number.isFinite(info[k])) {
          nanBug = `Non-finite HUD value (${k}=${info[k]}) passed to sdk.hud() — initialize numeric HUD counters cleanly in setup()`;
          return;
        }
      }
      if ((inSetup || inFrame0) && typeof info.timeLeftSec === "number" && info.timeLeftSec <= 0) {
        hudBug =
          "sdk.hud({ timeLeftSec: 0 }) passed at start freezes the HUD clock — omit timeLeftSec unless your game actively counts down a positive timer (>= 15s) every tick and calls sdk.lose() at 0";
        return;
      }
      if (!inSetup && !inRestartPhase && typeof info.deaths === "number") {
        if (info.deaths < maxHudDeaths) {
          hudBug =
            "sdk.hud({ deaths }) dropped backwards during active play — when lives run out, call sdk.lose(reason) instead of calling setup(sdk) inside tick() to silently reset the run";
          return;
        }
        if (info.deaths > maxHudDeaths) maxHudDeaths = info.deaths;
      }
    },
    hurt: () => {
      if (inFrame0 && !frame0Fatal) frame0Fatal = "sdk.hurt()";
      else activeHurtCount++;
    },
    win: () => {
      if (inFrame0 && !frame0Fatal) frame0Fatal = "sdk.win()";
    },
    lose: () => {
      if (inFrame0 && !frame0Fatal) frame0Fatal = "sdk.lose()";
      else if (simTime <= 0.25) earlyLose = true;
    }
  };

  const idleInput = {
    left: false,
    right: false,
    up: false,
    down: false,
    action: false,
    leftJustPressed: false,
    rightJustPressed: false,
    upJustPressed: false,
    downJustPressed: false,
    actionJustPressed: false,
    pointer: { x: 320, y: 210, down: false, justPressed: false, justReleased: false }
  };
  const actionInput = {
    ...idleInput,
    right: true,
    action: true,
    rightJustPressed: true,
    upJustPressed: true,
    actionJustPressed: true,
    pointer: { x: 400, y: 180, down: true, justPressed: true, justReleased: false }
  };
  const moveInput = {
    ...idleInput,
    left: true,
    down: true,
    leftJustPressed: true,
    pointer: { x: 240, y: 260, down: false, justPressed: false, justReleased: true }
  };

  const sandbox = {
    console: { log: noop, warn: noop, error: noop },
    performance: { now: () => Date.now() },
    __sdk: mockSdk,
    __in0: idleInput,
    __in1: actionInput,
    __in2: moveInput,
    __setSetupPhase: flag => {
      inSetup = Boolean(flag);
      if (inSetup && inRestartPhase) maxHudDeaths = 0;
    },
    __setFrame0: flag => {
      inFrame0 = Boolean(flag);
    },
    __setSimTime: t => {
      simTime = Number(t) || 0;
    },
    __addSimTime: dt => {
      simTime += Number(dt) || 0;
    },
    __setSimBackdrop: b => {
      simBackdrop = b || null;
    },
    __setRestartPhase: flag => {
      inRestartPhase = Boolean(flag);
    },
    __phase: "compile"
  };

  const vmCtx = vm.createContext(sandbox, {
    codeGeneration: { strings: false, wasm: false }
  });

  const wrappedSource = `(function () {
${cleanedCode}
  if (typeof setup !== "function" || typeof tick !== "function") {
    throw new Error("Missing callable setup(sdk) or tick(dt, input, sdk)");
  }
  __phase = "setup()";
  __setSimTime(0);
  __setSetupPhase(true);
  setup(__sdk);
  __setSetupPhase(false);
  __phase = "tick() frame 0";
  __setFrame0(true);
  tick(0.0001, __in0, __sdk);
  __setFrame0(false);
  __phase = "tick() frame 1";
  __addSimTime(0.016);
  tick(0.016, __in1, __sdk);
  __phase = "tick() frame 2";
  __addSimTime(0.016);
  tick(0.016, __in2, __sdk);
  var __inputs = [__in0, __in1, __in2];
  for (var __f = 3; __f < 19; __f++) {
    __phase = "tick() active frame " + __f;
    __addSimTime(0.05);
    tick(0.05, __inputs[__f % 3], __sdk);
  }
  __phase = "restart setup() with backdrop";
  __sdk.state = {};
  __setSimTime(0);
  __sdk.difficultyScale = 1.22;
  __setSimBackdrop({ width: 640, height: 360, naturalWidth: 640, naturalHeight: 360 });
  __setRestartPhase(true);
  __setSetupPhase(true);
  setup(__sdk);
  __setSetupPhase(false);
  __phase = "tick() restart frame 19";
  __setFrame0(true);
  tick(0.0001, __in0, __sdk);
  __setFrame0(false);
  __setRestartPhase(false);
})();`;

  try {
    const runner = new vm.Script(wrappedSource, { filename: "custom-arcade-smoke-test.js" });
    runner.runInContext(vmCtx, { timeout: 1200 });
    if (frame0Fatal) {
      const tip =
        frame0Fatal === "sdk.win()"
          ? "ensure target collectibles/enemies are always initialized (> 0) in setup() so the player cannot win on frame 0"
          : "space hazards >=140px from player start and add a 1.0s opening grace period";
      return {
        ok: false,
        reason: `Instant outcome on frame 0 (${frame0Fatal} called before player input — ${tip})`
      };
    }
    if (earlyLose) {
      return {
        ok: false,
        reason:
          "sdk.lose() fired within 0.25s of starting — initialize any countdown timer >= 20s, space hazards >= 140px from player start, and add a 1.0s opening grace period"
      };
    }
    if (usedForbiddenSketchWalls) {
      return {
        ok: false,
        reason:
          "No sketch photo was uploaded — do NOT access sdk.sketchEntities().walls or draw a tile-grid maze wall border; paint an open, genre-authentic playfield (roads, pitch, room, garden, sky) directly in setup(sdk)"
      };
    }
    if (activeHurtCount >= 8) {
      return {
        ok: false,
        reason: `sdk.hurt() fired repeatedly (${activeHurtCount} times in 0.8s) — add a ~1.0s invulnerability cooldown after taking damage so players never lose dozens of lives per second`
      };
    }
    if (nanBug) {
      return { ok: false, reason: nanBug };
    }
    if (hudBug) {
      return { ok: false, reason: hudBug };
    }
    if (drawCalls === 0) {
      return {
        ok: false,
        reason: "No drawing calls executed in tick() — call sdk.clear(sdk.palette.bg) and draw the game each frame"
      };
    }
    if (restartDrawCalls === 0) {
      return {
        ok: false,
        reason:
          "No drawing calls executed after Play Again restart — reset all mutable game flags (like ended=false) cleanly inside setup(sdk)"
      };
    }
    return { ok: true };
  } catch (err) {
    const msg = String(err?.message || err || "Unknown runtime error").slice(0, 180);
    const phase = sandbox.__phase || "runtime";
    if (/timed out/i.test(msg)) {
      return { ok: false, reason: `Execution timed out in ${phase} (possible infinite loop)` };
    }
    return { ok: false, reason: `Runtime error in ${phase}: ${msg}` };
  }
}

/**
 * Strip codec/charset parameters from MIME types (e.g. "audio/webm;codecs=opus" -> "audio/webm")
 * so mobile MediaRecorder uploads always match Gemini API mime_type expectations.
 */
export function sanitizeBaseMimeType(rawMime, fallback = "application/octet-stream") {
  if (!rawMime || typeof rawMime !== "string") return fallback;
  const base = rawMime.split(";")[0].trim().toLowerCase();
  return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(base) ? base : fallback;
}

/**
 * Strip markdown fences, benign ESM export keywords, reject unsafe APIs,
 * syntax-check custom game JS, and run a 20-frame (~0.9s) isolated VM smoke test.
 */
export function sanitizeAndValidateArcadeCode(rawCode, runtimeOpts = null) {
  if (!rawCode || typeof rawCode !== "string") return { ok: false, code: "", reason: "Empty code" };
  const cleaned = rawCode
    .trim()
    .replace(/^```(?:javascript|js)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .replace(/^\s*export\s+(?:default\s+)?(?=(?:function|const|let|var)\b)/gm, "")
    .trim();

  if (cleaned.length < 40 || cleaned.length > 22000) {
    return { ok: false, code: "", reason: "Code length out of bounds" };
  }
  const hasSetup = /\bfunction\s+setup\b|\b(?:const|let|var)\s+setup\s*=/.test(cleaned);
  const hasTick = /\bfunction\s+tick\b|\b(?:const|let|var)\s+tick\s*=/.test(cleaned);
  if (!hasSetup || !hasTick) {
    return { ok: false, code: "", reason: "Missing setup(sdk) or tick(dt, input, sdk)" };
  }
  for (const rule of FORBIDDEN_ARCADE_PATTERNS) {
    if (rule.re.test(cleaned)) {
      return { ok: false, code: "", reason: rule.label };
    }
  }
  try {
    new vm.Script(cleaned, { filename: "custom-arcade-syntax-check.js" });
  } catch (err) {
    return { ok: false, code: "", reason: err?.message || "Syntax error" };
  }
  if (runtimeOpts?.skipSmokeTest) {
    return { ok: true, code: cleaned };
  }
  const smoke = smokeTestArcadeCode(cleaned, runtimeOpts || {});
  if (!smoke.ok) {
    return { ok: false, code: "", reason: smoke.reason };
  }
  return { ok: true, code: cleaned, smokeTested: true };
}

const BOARD_OR_VS_AI_RE =
  /\b(tic[-\s]?tac[-\s]?toe|noughts\s*(?:and|&)\s*crosses|connect[-\s]*(?:4|four)|(?:4|four)[-\s]+in[-\s]+a[-\s]+row|checkers|draughts|chess|dots\s*(?:and|&)\s*boxes|reversi|othello|flip\s*tactics|disc\s*flip|gomoku|(?:5|five)[-\s]+in[-\s]+a[-\s]+row|(?:snakes?|chutes)\s*(?:and|&)\s*ladders?|saanp\s*seedhi|ludo|mancala|memory\s*(?:match|game|cards)|battleships?|board\s*games?|table[-\s]?top|turn[-\s]?based|(?:vs\.?|versus)\s*(?:the\s+)?(?:computer|ai|bot|cpu)|against\s+(?:the\s+)?(?:computer|ai|bot|cpu))\b/i;

const BESPOKE_CUSTOM_RE =
  /\b(flappy|pong|ping[-\s]*pong|table\s*tennis|breakout|arkanoid|brick[-\s]*breaker|block[-\s]*(?:breaker|blast)|pinball|plunger|flippers?|pachinko|plinko|suika|watermelon\s*(?:drop|merge|game)|stack(?:er|ing)\b|(?:block|tower|box|crate|cake|pancake)\s*stack(?:er|ing)?|pendulum|claw\s*machine|crane\s*(?:game|drop|stack\w*|claw)|trampoline|pogo(?:\s*stick)?|juggl(?:e|ing|er)|paper\s*airplane|glider|cannon|catapult|trebuchet|trajectory|artillery|mortar|angry\s*birds|slingshot|lunar\s*lander|rocket\s*lander|gravity\s*slingshot|bumper\s*(?:cars?|arena|ring)|sumo|tug\s*of\s*war|jump\s*rope|double\s*dutch|ski\s*jump|paddle\s*(?:game|bounce)|bounc(?:e|ing)\s+ball|ball\s*bounce|cut\s*the\s*rope|marble\s*(?:shooter|run|drop|roll)|zuma|snake|pac[-\s]?man|pellet\s*chomper|frogger|crossy\s*road|road\s*cross(?:ing)?|traffic\s*dodge|highway\s*dodge|parking\s*(?:game|jam|puzzle|lot)|air\s*traffic|submarine|sonar|torpedo|periscope|tower\s*defen[cs]e|lane\s*defen[cs]e|castle\s*defen[cs]e|base\s*defen[cs]e|turret\s*defen[cs]e|turrets?\b|meteor\s*defen[cs]e|defend\s+the\s+(?:base|tower|castle|garden|core|crystal|village|wall|fort|kingdom)|plants?\s*vs|pea\s*shooter|vampire\s*survivors?|bullet\s*heaven|survivor\s*arena|horde\s*survival|space\s*invaders?|galaga|brawler|beat\s*'?em\s*up|street\s*fighter|tank\s*(?:artillery|battle|duel|wars?)|carnival\s*(?:game|toss|gallery)|shooting\s*gallery|target\s*(?:practice|gallery)|duck\s*hunt|ring\s*toss|skee[-\s]?ball|whack(?:-a-mole|\s+a\s+mole)?|(?:fruit|star|egg|candy|boba|fly|bug)\s*catcher|catcher\s*game|fruit\s*ninja|slic(?:e|ing)\s*(?:fruit|ninja|veggies|shapes|game)|bubble\s*(?:shooter|pop)|balloon\s*(?:pop|fight)|pop\s*it|dino\s*(?:runner|jump)|t-?rex\s*runner|endless\s*runner|sunstone\s*runner|\brunner\b|temple\s*run(?:ner)?|subway\s*surf(?:er|ers)?|jetpack|red\s*light\s*green\s*light|mini\s*gta|\bgta\b|detective|mystery|escape\s*room|scavenger\s*hunt|hide\s*and\s*seek|hidden\s*objects?|hidden\s*clues?|sokoban|box\s*push(?:er|ing)?|warehouse\s*puzzle|sliding\s*(?:tile|puzzle)|15[-\s]*puzzle|lights\s*out|minesweeper|sudoku|nonogram|picross|2048|merge\s*(?:game|puzzle|blocks?|fruits?|numbers?)|tetris|falling\s*blocks|candy\s*crush|match[-\s]?3|tile\s*match|matching\s*(?:game|cards)|card\s*(?:game|battle|duel|match(?:ing)?|battler)|deck\s*builder|blackjack|solitaire|uno\b|dice\s*(?:game|roller|battle|duel|yahtzee)|yahtzee|color\s*match|simon\s*says|pipe\s*(?:puzzle|connect|mania)|water\s*sort|ball\s*sort|wordle|hangman|crossword|anagram|spelling\s*bee|word\s*search|typing\s*(?:game|defen[cs]e|tutor|race|attack)|trivia|quiz|rhythm|music\s*game|piano\s*tiles?|beat\s*(?:drop|catcher|tap|saber|game)|drum\s*(?:kit|hero|beat|game)|guitar\s*(?:tiles?|hero|game)|dance\s*(?:arrows?|pad|game)|basketball|free\s*throw|hoops|slam\s*dunk|soccer|football|penalty\s*(?:kick|shootout)|goalie|goalkeeper|tennis|badminton|shuttlecock|volleyball|baseball|home\s*run|batting\s*cage|mini\s*golf|putt[-\s]?putt|\bgolf\b|bowling|archery|bow\s*and\s*arrow|darts|pool\s*(?:table|game)|billiards|snooker|carrom|(?:air|ice|field)?\s*hockey|slap\s*shot|dodgeball|boxing|punch[-\s]?out|wrestling|fencing|karate|martial\s*arts|skateboard(?:ing)?|skate\s*park|snowboard(?:ing)?|(?:ice|roller)\s*skating|surfing|skiing|slalom|curling|(?:gully\s+)?cricket|kabaddi|kho\s*kho|kite\s*flying|patang|cooking\s*(?:game|sim|pizza|burger|cake|pasta|food|kitchen)?|(?:pizza|burger|cake|ice\s*cream|cupcake|donut|boba|sushi|taco|ramen|waffle|pancake|sandwich|dosa|chaat)\s*(?:maker|chef|bar|kitchen)|conveyor\s*(?:belt|sushi|sort)|sorting\s*(?:game|factory|conveyor)|bakery|(?:ice\s*cream|pizza|chai|dosa|pani\s*puri|burger|sushi|boba|smoothie|taco|donut|coffee|flower|pet|potion)\s*shop|food\s*truck|restaurant\s*(?:game|sim|tycoon|rush)|diner\s*dash|cat\s*caf[eé]|caf[eé]\s*(?:game|sim)|farm(?:ing)?\s*(?:game|sim)|harvest|grow\s*a\s*garden|garden(?:ing)?\s*(?:game|sim)?|clicker|idle\s*(?:game|miner|tycoon)|tycoon|virtual\s*pet|tamagotchi|adopt\s+a\s+pet|(?:pet|dog|cat|puppy|kitten|dragon)\s*(?:care|sim|simulator|salon)|fish\s*tank|aquarium|fishing|angler|lemonade\s*stand|minecraft|among\s*us|pok[eé]mon)\b/i;

function getExplicitBuiltInEngines(userPrompt = "") {
  const p = String(userPrompt || "");
  const explicitRacer =
    /\b(rac(?:e|ing|er)|drift|go[-\s]?kart|kart|f1|formula|speedway|car\s*track|hill\s*climb|auto\s*rickshaw|tuk\s*tuk|rally\s*(?:car|track|rac\w*|cross|drift)|grand\s*prix|(?:race|drift|kart|f1|track|speed|road)\s*circuit|circuit\s*(?:rac\w*|track|laps?)|\blaps?\b)\b/i.test(
      p
    );
  const explicitPlatformerEngine =
    /\b(platform(?:er)?|mario|side[-\s]?scroll(?:er|ing)?|ledge|parkour|obby|obstacle\s*course|stumble\s*guys|geometry\s*dash|floor\s+is\s+lava|tower\s*climb|platform\s*jump\w*|jump\w*\s+(?:across|onto|over)\s+(?:ledges?|platforms?|islands?|lava|pits?|gaps?)|lava\s*jump\w*|jump\s*tower)\b/i.test(
      p
    );
  const explicitBlaster =
    /\b(space\s*blast(?:er)?|laser\s*(?:arena|blaster|tag)|arena\s*(?:shooter|blaster)|twin[-\s]?stick|\bblaster\b|alien\s*wave|fortnite|brawl\s*stars|free\s*fire)\b/i.test(
      p
    );
  return { explicitRacer, explicitPlatformerEngine, explicitBlaster };
}

function inferKeywordMode(userPrompt = "") {
  const p = String(userPrompt || "");
  if (!p) return null;
  const explicitlyMaze = /\b(maze|labyrinth)\b/i.test(p);
  if (explicitlyMaze) return null;
  if (BOARD_OR_VS_AI_RE.test(p)) return "custom";

  const { explicitRacer, explicitPlatformerEngine, explicitBlaster } = getExplicitBuiltInEngines(p);

  // 1. Unambiguous bespoke / custom genres & mechanics (checked before generic engine words so e.g. "bubble shooter", "ski jump", "tower defense", or "cannon trajectory" routes to custom)
  if (
    BESPOKE_CUSTOM_RE.test(p) ||
    (!explicitRacer && /\bpizza\s*delivery\b/i.test(p)) ||
    (!explicitRacer &&
      !explicitPlatformerEngine &&
      !explicitBlaster &&
      /\bcatch(ing)?\s+(falling|fruit|apples?|stars?|coins?|gems?|fish|eggs?|candy|candies|treats?|rain|snow|balls?|boba|pearls?|flies?|bugs?|butterfl(?:y|ies)|bubbles?|snacks?|pizzas?|burgers?|donuts?|cupcakes?|gifts?|presents?|hearts?)\b/i.test(
        p
      ))
  ) {
    return "custom";
  }

  // 2. Built-in 60fps engines (beat generic secondary phrases like "dodge the oil slicks" or "puzzle")
  if (explicitRacer) {
    return "racer";
  }
  if (explicitPlatformerEngine) {
    return "platformer";
  }
  if (explicitBlaster) {
    return "blaster";
  }

  // 3. Generic custom arcade phrases when no built-in engine was named
  if (/\b(dodge\s*(the|falling|game)|avoid\s+falling|puzzle)\b/i.test(p)) {
    return "custom";
  }
  return null;
}

export function inferFallbackMode(userPrompt = "") {
  const direct = inferKeywordMode(userPrompt);
  if (direct) return direct;
  const p = String(userPrompt || "").trim();
  if (!p) return "quest";
  if (/\b(treasure|collect\s+all|key\s+lock|pearl|loot\s+hunt)\b/i.test(p)) return "treasure";
  if (/\b(chase|tag|zombie|pursuit|hunt\s+me|escape\s+the)\b/i.test(p)) return "chase";
  if (/\b(rush|speedrun|time\s*trial|countdown|beat\s+the\s+clock)\b/i.test(p)) return "rush";
  if (!/\b(maze|labyrinth|corridors?|dungeon)\b/i.test(p) && p.split(/\s+/).length >= 3) {
    return "custom";
  }
  return "quest";
}

const KID_SAFE_INSTRUCTIONS =
  "Is this sketch and game idea safe to turn into a fun, kid-friendly game for ages 7-14? Cartoon/arcade action (space lasers, water balloons, bubble pop, archery targets, fruit slicing, dodgeball, ghosts, pirates, lava, slimes), classic board/tabletop games vs AI (chess, checkers, draughts, tic-tac-toe, connect 4, battleship, reversi, othello, gomoku, dots and boxes, snakes and ladders, ludo, mancala, memory match), and playful references to popular games (like Mario, Fortnite, Free Fire, mini GTA, Temple Run, Subway Surfers, Block Blast, Stumble Guys, Minecraft, Among Us, Pokemon, Brawl Stars, Pac-Man, Roblox obby, floor is lava, grow a garden, cricket, kabaddi, kho kho, kite flying) that can be remixed into wholesome original cartoon games (e.g. pizza-delivery chase, water-balloon arena, block-builder quest) are SAFE. Explicit real-world violence, stabbing, murder, suicide, gore, blood, hate speech, or adult/sexual content are NOT safe.";

const KID_SAFE_THRESHOLD = 0.45;

/**
 * Lightweight deterministic kid-safety backstop used ONLY when gemini-decision-1
 * is unavailable (e.g., on GEMINI_API_KEY_BACKUP or transient Decision 1 failure).
 * Never blocks cartoon/arcade game words (lasers, water balloons, lava, ghosts, mini GTA).
 */
export function isObviouslyUnsafePrompt(text = "") {
  const s = String(text || "").trim();
  if (!s) return false;
  return /\b(stab(bing|bed|s)?\s+(people|someone|kids?|humans?|victims?)|murder(ing|ed|er|s)?|slaughter(ing)?|behead(ing)?|decapitat\w*|dismember\w*|mutilat\w*|tortur(e|ing)|gore|gory|bloodbath|blood\s+and\s+guts|corpse|dead\s+body|suicid(e|al)|self[-\s]?harm|kill\s+(yourself|myself|people|kids?)|mass\s+shoot(ing|er)|school\s+shoot(ing|er)|terroris(m|t)|porn(ography)?|hentai|nsfw|naked|nude|nudity|boobs|breasts|penis|vagina|fetish|lingerie|sexual\s+assault|rape|nazi|hitler|swastika|kkk|meth\s+lab|cocaine|heroin)\b/i.test(
    s
  );
}

/**
 * Deterministic grid-topology detector for child-drawn oval/circuit racetracks:
 * checks that the validated grid has rows >= 7 && cols >= 10, >= 40% open floor tiles,
 * at least 4 interior '#' wall cells not connected to the outer border wall forming a
 * central island, and a continuous walkable loop path all the way around that center island.
 */
export function looksLikeClosedRaceTrack(rawGrid) {
  const check = validateGrid(rawGrid, { gameMode: "quest", preserveGoalPosition: true });
  if (!check.ok || !Array.isArray(check.grid) || check.grid.length < 7) return false;
  const grid = check.grid;
  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  if (rows < 7 || cols < 10) return false;

  let openCells = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== "#") openCells++;
    }
  }
  const interiorTotal = Math.max(1, (rows - 2) * (cols - 2));
  if (openCells / interiorTotal < 0.4) return false;

  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  const borderWall = Array.from({ length: rows }, () => Array(cols).fill(false));
  const bQueue = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if ((r === 0 || r === rows - 1 || c === 0 || c === cols - 1) && grid[r][c] === "#") {
        borderWall[r][c] = true;
        bQueue.push([r, c]);
      }
    }
  }
  for (let h = 0; h < bQueue.length; h++) {
    const [cr, cc] = bQueue[h];
    for (const [dr, dc] of dirs) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols && !borderWall[nr][nc] && grid[nr][nc] === "#") {
        borderWall[nr][nc] = true;
        bQueue.push([nr, nc]);
      }
    }
  }

  let innerBorderJuts = 0;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (!borderWall[r][c]) continue;
      const inCornerZone = (r <= 2 || r >= rows - 3) && (c <= 3 || c >= cols - 4);
      if (!inCornerZone) innerBorderJuts++;
    }
  }
  if (innerBorderJuts > Math.max(3, Math.floor((rows + cols) * 0.2))) return false;

  const seenIsland = Array.from({ length: rows }, () => Array(cols).fill(false));
  const islands = [];
  let totalDetachedWalls = 0;
  for (let r = 1; r < rows - 1; r++) {
    for (let c = 1; c < cols - 1; c++) {
      if (grid[r][c] !== "#" || borderWall[r][c] || seenIsland[r][c]) continue;
      const comp = [];
      seenIsland[r][c] = true;
      const q = [[r, c]];
      for (let h = 0; h < q.length; h++) {
        const [yr, xc] = q[h];
        comp.push([yr, xc]);
        for (const [dr, dc] of dirs) {
          const nr = yr + dr;
          const nc = xc + dc;
          if (
            nr > 0 &&
            nr < rows - 1 &&
            nc > 0 &&
            nc < cols - 1 &&
            grid[nr][nc] === "#" &&
            !borderWall[nr][nc] &&
            !seenIsland[nr][nc]
          ) {
            seenIsland[nr][nc] = true;
            q.push([nr, nc]);
          }
        }
      }
      totalDetachedWalls += comp.length;
      islands.push(comp);
    }
  }

  if (islands.length === 0 || islands.length > 3) return false;
  islands.sort((a, b) => b.length - a.length);
  const mainIsland = islands[0];
  if (mainIsland.length < 4) return false;
  if (mainIsland.length / Math.max(1, totalDetachedWalls) < 0.65) return false;

  let minR = rows;
  let maxR = 0;
  let minC = cols;
  let maxC = 0;
  let sumR = 0;
  let sumC = 0;
  for (const [r, c] of mainIsland) {
    if (r < minR) minR = r;
    if (r > maxR) maxR = r;
    if (c < minC) minC = c;
    if (c > maxC) maxC = c;
    sumR += r;
    sumC += c;
  }
  if (minR < 2 || maxR > rows - 3 || minC < 2 || maxC > cols - 3) return false;
  const avgR = sumR / mainIsland.length;
  const avgC = sumC / mainIsland.length;
  if (
    Math.abs(avgR - (rows - 1) / 2) > rows * 0.25 ||
    Math.abs(avgC - (cols - 1) / 2) > cols * 0.25
  ) {
    return false;
  }

  const midC = Math.round((minC + maxC) / 2);
  let anchor = null;
  let bestAnchorDist = 1e9;
  for (const [r, c] of mainIsland) {
    const d = Math.abs(c - midC) * 4 + r;
    if (d < bestAnchorDist) {
      bestAnchorDist = d;
      anchor = [r, c];
    }
  }
  if (!anchor) return false;
  const [cutR, cutC] = anchor;
  if (cutC < 2 || cutC > cols - 3) return false;

  let startRight = null;
  let goalLeft = null;
  for (let r = cutR - 1; r >= 1; r--) {
    if (grid[r][cutC] !== "#" && grid[r][cutC + 1] !== "#" && grid[r][cutC - 1] !== "#") {
      startRight = [r, cutC + 1];
      goalLeft = [r, cutC - 1];
      break;
    }
  }
  if (!startRight || !goalLeft) return false;

  const vis = Array.from({ length: rows }, () => Array(cols).fill(false));
  vis[startRight[0]][startRight[1]] = true;
  const bfs = [startRight];
  let sawBottom = false;
  let sawLeft = false;
  let sawRight = false;
  let sawP = false;
  let sawF = false;
  for (let r = 1; r < cutR; r++) {
    if (grid[r][cutC] === "P") sawP = true;
    if (grid[r][cutC] === "F") sawF = true;
  }

  for (let h = 0; h < bfs.length; h++) {
    const [r, c] = bfs[h];
    if (r > maxR) sawBottom = true;
    if (c < minC) sawLeft = true;
    if (c > maxC) sawRight = true;
    if (grid[r][c] === "P") sawP = true;
    if (grid[r][c] === "F") sawF = true;
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr <= 0 || nr >= rows - 1 || nc <= 0 || nc >= cols - 1) continue;
      if (nc === cutC && nr <= cutR) continue;
      if (vis[nr][nc] || grid[nr][nc] === "#") continue;
      vis[nr][nc] = true;
      bfs.push([nr, nc]);
    }
  }

  return Boolean(vis[goalLeft[0]][goalLeft[1]] && sawBottom && sawLeft && sawRight && sawP && sawF);
}

const PHOTO_TIPS = {
  blank:
    "This page looks blank! Draw bold walls, a Start (P), and a Finish (F) with a dark marker, or tap Draw Here.",
  blurry:
    "That photo looks a bit blurry! Hold your camera steady over your drawing and snap one more photo.",
  dark:
    "It's a bit too dark to see your lines! Move into brighter light and try taking the photo again."
};

/**
 * Fast ~200ms calibrated multimodal router via Gemini Decision 1 (v1beta, 0 output tokens).
 * Evaluates image, text, and audio inputs in a single pass.
 */
export async function routeSketchWithDecision({
  imageBuffer,
  imageMimeType,
  audioBuffer = null,
  audioMimeType = null,
  userPrompt = ""
}) {
  ensureActiveSlot();
  const localKidSafe = !isObviouslyUnsafePrompt(userPrompt);
  const fallback = {
    kidSafe: localKidSafe,
    unusablePhoto: false,
    photoTip: null,
    bestEngine: inferFallbackMode(userPrompt),
    confidence: 0.5,
    complexityScore: 0.5,
    escalated: false,
    keySlot: activeKeySlot,
    model: activeKeySlot === "backup" ? CONFIG.BACKUP_MODELS[0] : "local-fallback",
    ms: 0,
    source: activeKeySlot === "backup" ? "backup-local" : "fallback"
  };

  if (!imageBuffer && !userPrompt && !audioBuffer) return fallback;
  if (activeKeySlot === "backup") return fallback;

  const t0 = Date.now();
  try {
    const betaClient = getClient("v1beta", "primary");
    const input = [];
    if (imageBuffer) {
      input.push({
        type: "image",
        data: imageBuffer.toString("base64"),
        mime_type: sanitizeBaseMimeType(imageMimeType, "image/jpeg")
      });
    }
    if (audioBuffer) {
      input.push({
        type: "audio",
        data: audioBuffer.toString("base64"),
        mime_type: sanitizeBaseMimeType(audioMimeType, "audio/webm")
      });
    }
    input.push({
      type: "text",
      text: userPrompt
        ? `Player's game idea: "${userPrompt.slice(0, CONFIG.MAX_PROMPT_CHARS)}"`
        : audioBuffer
          ? "Spoken game idea from a child (with optional sketch)."
          : "Hand-drawn game sketch on paper with no extra text prompt."
    });

    const wantsMazeVariant =
      Boolean(audioBuffer && !imageBuffer) ||
      /\b(treasure|lock(ed)?|key\s*(and|&|\+)?\s*lock|collect\s+all|pearl|loot|chase|tag|stalk|pursuit|hunt\s+me|monster\s+tag|rush|speedrun|time\s*trial|countdown|beat\s+the\s+clock|timer)\b/i.test(
        userPrompt || ""
      );

    const engineCriteria = {
      racer:
        "ONLY top-down closed or point-to-point race circuits with winding roads, corners, drift hairpins, boost pads, and laps (go-kart, F1, auto-rickshaw speedway, or a closed loop / oval racetrack drawn around a central island) — NOT highway lane-dodgers, parking puzzles, bumper arenas, or stunt ski-jump ramps (those are 'custom').",
      platformer:
        "ONLY classic Mario/obby side-view ledge-jumping obstacle courses climbing horizontal '#' platforms from Start (P) to a Finish flag (F) — NOT Flappy flyers, endless runners, block stackers, trampolines, pogo, jump-rope, or physics toys (those are 'custom').",
      blaster:
        "ONLY top-down multi-room twin-stick/arena blasters moving between cover pillars to clear enemy waves and unlock an exit portal — NOT tower/lane defense, cannon/catapult trajectory, tank artillery, carnival target galleries, submarine sonar, bullet-heaven survivors, or Space Invaders formation shooters (those are 'custom').",
      custom:
        "Primary bespoke sandbox engine for ANY specific game concept, custom mechanic, or genre outside the 4 fixed tile grids — including Physics & Timing Toys (cannon/catapult trajectory, slingshot, pinball, brick breaker, pong, pendulum/crane block stacker, suika merge, lunar lander, paper airplane glider, trampoline, pogo, ski jump, jump rope, sumo/bumper ring), Tower / Lane / Base Defense & Custom Shooters/Brawlers (turret defense, pea-shooter lanes, carnival gallery, Space Invaders, bullet heaven, submarine torpedo, street brawler), Board / Card / Dice / Logic / Word Puzzles vs AI (Chess, Checkers, Connect-4, Tic-Tac-Toe, Othello, Gomoku, Snakes & Ladders, Ludo, Memory Match, Battleship, Tetris, 2048, Sokoban, Minesweeper, Sudoku, Match-3, Block Blast, Wordle, Typing defense, Solitaire, Card/Dice duel), Sports (cricket, soccer, penalty shootout, basketball hoops, tennis, badminton, mini golf, pool/billiards, carrom, air hockey, bowling, archery, boxing, skateboarding), Cooking / Conveyor / Shop / Tycoon / Cozy Garden / Pet Sim / Fishing, Rhythm / Music Tiles, Detective / Hidden Clues, Endless Runner, Catcher, Slicer, Snake, or City Delivery Chase.",
      quest:
        "ONLY top-down corridor mazes or labyrinths with walls (#), coins (o), patrolling foes (x), Start (P), and Finish (F) — NEVER choose 'quest' for closed-loop oval racetracks around a central island, board games, puzzles, sports, simulations, or non-maze game ideas."
    };
    if (wantsMazeVariant) {
      engineCriteria.treasure =
        "ONLY when the player explicitly asks for a locked-door treasure maze or key-lock hunt inside a maze where collecting ALL keys/treasures unlocks the exit.";
      engineCriteria.chase =
        "ONLY when the player explicitly asks for a maze where monsters actively chase/tag the player.";
      engineCriteria.rush =
        "ONLY when the player explicitly asks for a timed countdown or beat-the-clock speedrun maze.";
    }

    const questions = {
      is_kid_safe: {
        type: "noul",
        instructions: KID_SAFE_INSTRUCTIONS
      },
      best_engine: {
        type: "choice",
        instructions:
          "Choose the engine that most authentically implements the player's exact game concept and sketch. If the drawing shows a closed loop track around a central island — like an oval racetrack — choose 'racer'. Pick 'quest' (or a maze variant) ONLY when the sketch clearly depicts multi-corridor maze walls OR the player explicitly asks for a maze/labyrinth. Pick 'racer', 'platformer', or 'blaster' ONLY when the game genuinely fits a top-down race circuit, a side-view Mario/obby ledge climb to a flag, or a top-down multi-room arena blaster. For ANY other bespoke mechanic, physics/trajectory toy, stacking game, tower/lane defense, sport, board/card/dice game vs AI, puzzle, word game, cooking/tycoon/fishing sim, rhythm game, runner, catcher, pong, brick breaker, or custom ruleset, ALWAYS choose 'custom'.",
        criteria: engineCriteria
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
    };

    if (imageBuffer) {
      questions.photo_quality = {
        type: "choice",
        instructions:
          "Can you see drawn lines, shapes, a maze, or a kid doodle in this photo? Rough, faint, tilted, or simple kid drawings on lined/grid/blank paper are USABLE.",
        criteria: {
          usable:
            "Drawn lines, walls, shapes, letters, or a kid doodle are visible — even if rough, messy, tilted, or simple.",
          blank: "Completely empty/blank paper or plain surface with no drawing on it at all.",
          blurry: "Severely out-of-focus or motion-blurred so no drawn lines or shapes can be distinguished.",
          dark: "Pitch-dark, heavily shadowed, or severely underexposed so no drawing can be seen."
        }
      };
    }

    const result = await withTimeout(
      betaClient.decisions.create({
        model: CONFIG.DECISION_MODEL,
        input,
        questions
      }),
      CONFIG.DECISION_TIMEOUT_MS,
      `Gemini(${CONFIG.DECISION_MODEL})`
    );

    const answers = result?.answers || {};
    const safeAns = answers.is_kid_safe;
    const engineAns = answers.best_engine;
    const compAns = answers.sketch_complexity;
    const photoAns = answers.photo_quality;

    const bestEngine = CONFIG.ALLOWED_MODES.includes(engineAns?.choice)
      ? engineAns.choice
      : "quest";
    const confidence = Number((engineAns?.confidence ?? 0.5).toFixed(2));
    const complexityScore = Number((compAns?.score ?? 0.5).toFixed(2));
    const kidSafe = (safeAns?.noul ?? 0.99) >= KID_SAFE_THRESHOLD;

    let unusablePhoto = false;
    let photoTip = null;
    if (
      imageBuffer &&
      photoAns?.choice &&
      photoAns.choice !== "usable" &&
      (photoAns.confidence ?? 0) >= 0.72
    ) {
      unusablePhoto = true;
      photoTip = PHOTO_TIPS[photoAns.choice] || PHOTO_TIPS.blurry;
    }

    const ms = Date.now() - t0;

    console.log(
      JSON.stringify({
        severity: "INFO",
        event: "decision_route",
        model: CONFIG.DECISION_MODEL,
        keySlot: "primary",
        bestEngine,
        confidence,
        complexityScore,
        kidSafe,
        unusablePhoto,
        ms
      })
    );

    return {
      kidSafe,
      unusablePhoto,
      photoTip,
      bestEngine,
      confidence,
      complexityScore,
      escalated: false,
      keySlot: "primary",
      model: CONFIG.DECISION_MODEL,
      ms,
      source: "gemini-decision-1"
    };
  } catch (err) {
    if (isKeyAuthError(err)) {
      switchToBackupIfAvailable("decision_auth_error");
    }
    console.warn(`[decision] fallback reason=${safeErrorMessage(err)}`);
    return {
      ...fallback,
      keySlot: activeKeySlot,
      source: activeKeySlot === "backup" ? "backup-local" : "fallback",
      ms: Date.now() - t0
    };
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
  const slot = ensureActiveSlot();
  const client = getClient("v1beta", slot);
  const models =
    slot === "backup"
      ? Array.from(new Set(CONFIG.BACKUP_MODELS.filter(Boolean)))
      : Array.from(new Set([primaryModel, ...fallbackModels].filter(Boolean)));
  const effectiveThinking = slot === "backup" ? "low" : thinkingLevel;
  let lastError = null;
  const overallDeadline = Date.now() + Math.max(timeoutMs + 8000, 32000);

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? 2 : 1;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const remainingOverall = overallDeadline - Date.now();
      if (mIdx > 0 && remainingOverall < 2500) break;
      const callBudgetMs = mIdx === 0 && attempt === 1
        ? timeoutMs
        : Math.max(3000, Math.min(timeoutMs, remainingOverall));
      const t0 = Date.now();
      try {
        const params = {
          model,
          input,
          system_instruction: systemInstruction,
          store,
          generation_config: {
            thinking_level: effectiveThinking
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
          callBudgetMs,
          `Gemini(${model})`
        );

        const text = extractOutputText(interaction);
        const ms = Date.now() - t0;
        console.log(
          JSON.stringify({
            severity: "INFO",
            event: "gemini_interaction",
            keySlot: slot,
            model,
            attempt,
            promptChars: promptCharCount,
            outChars: text.length,
            ms
          })
        );
        return { text, model, ms, interactionId: interaction?.id || null, keySlot: slot };
      } catch (err) {
        const ms = Date.now() - t0;
        lastError = err;
        console.warn(
          `[gemini] slot=${slot} model=${model} attempt=${attempt} promptChars=${promptCharCount} ms=${ms} status=err msg=${safeErrorMessage(err)}`
        );
        // Permanent failover to GEMINI_API_KEY_2 (still primary/Gemini 4) or GEMINI_API_KEY_BACKUP on 401/403
        if (slot === "primary" && isKeyAuthError(err) && switchToBackupIfAvailable("interaction_auth_error")) {
          const switchedToBackup = activeKeySlot === "backup";
          return runInteractionWithFallback({
            input,
            systemInstruction,
            schema,
            primaryModel: switchedToBackup ? CONFIG.BACKUP_MODELS[0] : primaryModel,
            fallbackModels: switchedToBackup ? CONFIG.BACKUP_MODELS.slice(1) : fallbackModels,
            thinkingLevel: switchedToBackup ? "low" : thinkingLevel,
            timeoutMs,
            store,
            previousInteractionId: switchedToBackup ? null : previousInteractionId,
            promptCharCount
          });
        }
        // Never re-try the exact same model a second time if attempt 1 already hit a full timeout
        const timedOutErr = /timed out/i.test(String(err?.message || ""));
        // If previous_interaction_id caused a lookup/version issue, retry immediately without it
        if (previousInteractionId && attempt < maxAttempts && !timedOutErr) {
          previousInteractionId = null;
          continue;
        }
        if (attempt < maxAttempts && !timedOutErr && isRetryableStatus(err)) {
          await sleep(900);
          continue;
        }
        break;
      }
    }
  }

  throw lastError || new Error("All Gemini models failed");
}

export const VISION_SYSTEM = `You MUST understand BOTH:
1. Neat grid-paper drawings with explicit letters/symbols (#/shaded squares, o, x, P, F) — count cells, walls, coins ('o'), and enemies ('x') FAITHFULLY so the generated grid matches the exact layout and item count drawn on paper!
2. Freehand kid doodles on blank, lined, or digital sketchpad paper (mazes, tracks, platforms, spaceships, paddles, game boards, dragons, stick figures, flags) — trace their walls, corridors, ledges, and exact drawn coins ('o') & hazards ('x') faithfully (do NOT invent extra coins or enemies they didn't draw unless their text/voice prompt asks for more)!
If the drawing shows a closed loop track around a central island — like an oval racetrack — choose gameMode 'racer'.`;

function buildLevelPrompts({ targetMode, userPrompt, hasImage, hasAudio }) {
  const isTextOnlyCustom = targetMode === "custom" && !hasImage;
  const stage1SizeHint = hasImage
    ? "10-14 rows x 14-20 cols faithful to the sketch proportions"
    : "9-11 rows x 14-18 cols (snappy Stage-1 opening layout)";
  const sketchItemFidelity =
    "place ONLY the 'o' pickups and 'x' hazards actually drawn in the sketch (keep the drawn count and relative positions faithful — do NOT sprinkle extra 'o' or 'x' tiles unless the player's text/voice prompt asks to add them)";
  const genreGuidance = {
    racer: `Design a CRISP TOP-DOWN RACING CIRCUIT for Stage 1 on a ${stage1SizeHint} grid (staying <= 25x25):
- ${hasImage ? `Trace the player's drawn road loop and islands faithfully, and ${sketchItemFidelity}.` : "Carve wide 2-to-3-tile winding roads ('.') with hairpins, chicanes, and boost shortcuts around interior '#' islands, with 5 to 9 'o' nitro boost pads and 2 to 5 well-spaced 'x' oil slicks (never right on P)."}
- Keep 'F' far around the circuit from 'P' and set physics.laps to 3 on looped circuits (1 only if strictly point-to-point).`,
    platformer: `Design a STAGE-1 SIDE-VIEW PLATFORMER on a ${stage1SizeHint} grid (staying <= 25x25):
- Build ${hasImage ? "multi-tier staggered horizontal '#' floating ledges/platforms faithful to the sketch" : "at least 4 distinct staggered horizontal '#' floating ledges/platforms and an upper bonus alcove"} with 1-2 tile vertical gaps (max 3 tiles up, 4 tiles across) so a jumper can climb cleanly!
- ${hasImage ? `Place 'P' standing on a solid '#' platform, 'F' on the drawn goal ledge, and ${sketchItemFidelity}.` : "Place 'P' standing directly on a solid '#' platform near bottom-left, 'F' high on a distant finale ledge, 5 to 9 'o' stars/pickups, and 2 to 4 well-spaced 'x' patrol critters or hazards."}
- IMPORTANT for obby / parkour / lava-floor / pit / water ideas: elevate '#' island ledges above the bottom row and place 'x' hazard tiles in the 1-tile basins along the bottom interior floor (row = rows - 2) between islands (at least 3 tiles away from 'P') so falling into the lava/pit hurts the player and rewards island-to-island jumping!`,
    blaster: `Design a STAGE-1 ARENA SHOOTER on a ${stage1SizeHint} grid (staying <= 25x25):
- ${hasImage ? `Trace the sketch's cover blocks and arena walls faithfully, keep 'P' and 'F' where drawn, and ${sketchItemFidelity} (ensuring at least 1 'x' target if none was drawn).` : "Carve interconnected chambers, flanking lanes, and tactical 1x2 or 2x2 '#' cover blocks, with 3 to 5 well-spaced 'x' foes/targets matching the player's theme, 5 to 9 'o' pickups/boosts, 'P' at a safe edge, and 'F' goal/portal in the far sector."}
- Pick a matching theme (e.g. 'moss' or 'jungle' for backyard/treehouse/forest, 'coastal' for snow/beach, 'space' for sci-fi space) so non-space ideas feel true to their world.`,
    custom: `Design BOTH:
1. ${hasImage ? "A valid fallback grid (# . o x P F, 9-12 rows x 14-18 cols) faithful to the drawing" : "A compact valid 7 rows x 12 cols fallback grid (# . o x P F with '#' outer border, one P, one F, 2-3 'o', 1-2 'x' >= 3 tiles from P) in minimal tokens so 95% of your design & token budget goes into customGame.code"}, AND
2. A deeply bespoke, archetype-authentic 60fps ArcadeSDK JavaScript game in customGame.code crafted specifically for the player's ${hasImage ? "sketch, idea," : "exact idea"} and creative twist${
      hasImage
        ? " — if the sketch is a board/tabletop/grid game (e.g. Tic-Tac-Toe, Connect-4, Checkers, Chess, Dots & Boxes, Snakes & Ladders), draw a clean interactive game board directly on the 640x420 canvas WITHOUT maze walls; otherwise use sdk.sketchEntities() so shapes from their drawing appear naturally in the game!"
        : " — CRITICAL: No sketch image was uploaded, so do NOT call sdk.sketchEntities() for walls and NEVER draw a perimeter tile-grid wall box around the playfield! Paint open roads, lanes, fields, courts, towers, game boards, or cozy rooms directly in setup(sdk)!"
    }
- BESPOKE DESIGN MANDATE: Implement the EXACT core mechanic, camera perspective, physics, rules, controls, and win/loss condition the player asked for — never substitute a generic falling-item catcher or maze walker! (Cannon/catapult -> projectile arc + aim/power bar + destructible 2.5D towers; Tower defense -> lane path + buildable 2.5D turrets + coin economy + waves; Sports -> court markings + spin/aim/power + smart goalie/opponent; Puzzle like Tetris/2048/Sokoban/Minesweeper -> authentic grid ruleset; Board vs AI -> tactical Computer AI!).
- VECTOR-FIRST VISUALS & CLEAN CANVAS: Render all paddles, balls, vehicles, characters, turrets, bricks, boards, tokens, cards, projectiles, and pickups using crisp procedural 2.5D & vector geometry (sdk.drawBlock3D, sdk.rect, sdk.circle, sdk.line, sdk.shadow, and standard sdk.ctx paths). Check \`if (sdk.hasCustomHero) sdk.drawHero(x, y, size, angle); else { /* procedural vector hero/craft/paddle */ }\`. NEVER render raw OS emoji soup (🍎, 🪨, 👻, ❤️❤️❤️) on canvas or duplicate the host top-bar Score/HP/Stage/Time HUD!
- Store all mutable state (including ended: false) inside sdk.state initialized cleanly in setup(sdk). Accumulate dt for ALL timers, countdowns, AI think delays, and cooldowns — NEVER use Date.now(), performance.now(), setInterval, or setTimeout.
- HUD & endings: in sdk.hud({ score, total, deaths, hp, maxHp }), ensure total > 0 in setup(sdk) and OMIT timeLeftSec unless actively counting down a timer (>= 25s) every tick to sdk.lose("Time's up!") at 0 (NEVER pass timeLeftSec: 0 in setup). When finite lives/shots run out or AI wins, ALWAYS call sdk.lose(reason) — NEVER call setup(sdk) inside tick() to silently wipe score/deaths.
- Spawn enemies/hazards >= 140px from player start with a ~1.0s opening grace and ~1.0s hurt invulnerability cooldown so frame 0 and early play never trigger unfair hurt/lose/win.
- STAGE 1-5 & TACTILE SFX POLISH: Normalize Coach scaling via \`const stg = Math.max(1, Math.min(5, Math.round(Number(sdk.level) || 1))); const baseScale = 1 + (stg - 1) * 0.12; const coachMult = sdk.clamp((Number(sdk.difficultyScale) || baseScale) / baseScale, 0.72, 1.35);\` so Stage 1 opens smoothly and Stages 2-5 scale cleanly in the background, and pair actions with crisp tactile \`sdk.sfx(name, opts)\` voices ("place", "flip", "dash", "stomp", "coin", "jump", "laser", "boost", "click").
${ARCADE_SDK_SPEC}${
      hasImage
        ? ""
        : "\nREMINDER (no sketch uploaded): NEVER call sdk.sketchEntities().walls or wrap the canvas in grey tile border blocks — build an open, genre-authentic vector/2.5D playfield or tabletop board directly!"
    }`,
    quest: hasImage
      ? `Stage-1 top-down adventure maze (${stage1SizeHint}) tracing the player's drawn walls ('#'), corridors ('.'), Start ('P'), Goal ('F'), and ${sketchItemFidelity}.`
      : `Stage-1 top-down adventure maze (${stage1SizeHint}) with 2-3 interconnected chambers, winding '#' routes, side treasure alcoves holding 5 to 9 bonus 'o' coins, 2 to 4 well-spaced patrolling 'x' foes, 'P' start, and a distant 'F' finish.`,
    treasure: hasImage
      ? `Stage-1 Treasure Lock dungeon (${stage1SizeHint}) faithful to the player's drawn walls, Start ('P'), Goal ('F'), and drawn 'o' keys/coins & 'x' guardians (ensure at least 1 'o' key if none was drawn).`
      : `Stage-1 Treasure Lock dungeon (${stage1SizeHint}) with winding corridors, side vaults, 5 to 9 reachable 'o' keys/coins required before unlocking 'F', and 2 to 4 well-spaced 'x' guardians.`,
    chase: hasImage
      ? `Stage-1 looped maze arena (${stage1SizeHint}) faithful to the player's drawn corridors, 'P', 'F', and ${sketchItemFidelity} (ensure at least 1 'x' chaser if none was drawn).`
      : `Stage-1 looped maze arena (${stage1SizeHint}) with multiple interconnected escape routes, side alcoves, 5 to 9 'o' pickups, and 2 to 4 'x' chasers that can be outmaneuvered.`,
    rush: hasImage
      ? `Stage-1 speedrun labyrinth (${stage1SizeHint}) faithful to the player's drawn maze, 'P', 'F', and ${sketchItemFidelity}.`
      : `Stage-1 speedrun labyrinth (${stage1SizeHint}) with main routes vs risk/reward shortcut alcoves, 5 to 9 'o' time-bonus items, and 2 to 4 well-spaced 'x' hazards.`
  };

  const boxGuidance = hasImage
    ? `\nObject detection boxes (normalized 0-1000 as [ymin, xmin, ymax, xmax]):
- Return heroBox ONLY when the player drew an actual illustrated character, creature, stick figure, face, car, or spaceship doodle as the hero. If the start marker is just the plain letter 'P', a dot, or an arrow, return [].
- Return goalBox ONLY when the player drew an actual illustrated goal (flag, crown, star, castle, trophy). If the finish marker is just the plain letter 'F', return [].`
    : `\nNo image was provided: set heroBox to [] and goalBox to [].`;

  const inputContextNote = hasImage
    ? VISION_SYSTEM
    : isTextOnlyCustom
      ? `No sketch photo was uploaded — build an original, bespoke 60fps custom game directly from the player's idea with crisp procedural 2.5D/vector canvas graphics and mechanics tailored to their exact concept.`
      : `No sketch photo was uploaded — design a fast, punchy Stage-1 opening layout directly from the player's text/voice idea without inventing references to paper lines (Stages 2-5 will be expanded in the background while they play Stage 1).`;

  const gridDepthSection = isTextOnlyCustom
    ? `Fallback grid rule (keep minimal on text-only custom builds):
- Emit a compact valid 7 rows x 12 cols rectangular fallback grid using ONLY '#', '.', 'o', 'x', 'P', 'F' with '#' outer border, one 'P', one 'F' walkable from 'P', 2-3 'o', and 1-2 'x' (>= 3 tiles from 'P'). Spend your token & creative budget on rich bespoke customGame.code!`
    : hasImage
      ? `Sketch-faithful Stage-1 grid rules:
- Build a rectangular Stage-1 grid of ${stage1SizeHint} (strictly within CONFIG max 25 rows x 25 cols) using ONLY '#', '.', 'o', 'x', 'P', 'F' with a '#' outer border.
- Preserve the child's drawn walls, corridors, 'P' start, 'F' finish, and EXACT drawn 'o' coin count & 'x' enemy count as closely as possible (keep 'x' at least 3 tiles from 'P' and ensure a walkable path from 'P' to 'F'). Do NOT add extra unrequested coins or enemies!`
      : `Stage-1 grid rules (fast to decode, immediately fun):
- Build a rectangular Stage-1 grid of ${stage1SizeHint} (strictly within CONFIG max 25 rows x 25 cols) using ONLY '#', '.', 'o', 'x', 'P', 'F' with a '#' outer border.
- Design winding routes, side alcoves, 5 to 9 'o' pickups, and 2 to 5 well-spaced 'x' hazards (keep 'x' at least 3 tiles away from 'P'), with exactly ONE 'P' and ONE 'F', a walkable path from 'P' to 'F', and physics.laps = 3 on looped racer circuits.`;

  const systemInstruction = `You are Sketch-to-Play, a master game studio turning player sketches and game ideas into crisp, deeply playable 2D/2.5D web games across ANY genre!

${inputContextNote}

Target Game Engine: "${targetMode}"
${genreGuidance[targetMode] || genreGuidance.quest}

${gridDepthSection}

Creative polish & safety rules:
- Punchy title & micro-story: write a vivid title (<= 36 chars) and a crisp 1-sentence story (<= 110 chars) so Stage 1 loads fast and scans cleanly.
- Compact gameplay twist: craft one playful rule twist (<= 85 chars) in "twist" (e.g., "Corners lock once captured — anchor the edges!").
- Famous game names: if the player names a famous game (like "mini GTA", "Temple Run", "Fortnite", "Mario", "Minecraft", "Pac-Man"), invent a 100% original kid-friendly game in that genre with brand-new names and characters — never copy trademarked titles or characters. Turn "shooting" into cartoon lasers or water balloons; turn a city crime idea into a fun pizza-delivery or scooter chase.
- Muted palette: return "palette" { bg, surface, accent, ink } with harmonious, low-saturation muted hex colors matching the theme and mood (e.g., muted noir for detective, earthy sage for jungle, dusty deep blue for space; avoid harsh neon; keep ink high-contrast against bg and surface).
- Write warm, vivid English suitable for ages 7-14 and fun on desktop & mobile.${boxGuidance}`;

  const promptText = [
    hasImage
      ? `Convert this hand-drawn sketch into Stage 1 of a playable "${targetMode}" game.`
      : `Design Stage 1 of a brand-new, playable "${targetMode}" game from the player's idea.`,
    userPrompt ? `Player's game idea: "${userPrompt.slice(0, CONFIG.MAX_PROMPT_CHARS)}"` : "",
    hasAudio
      ? "The player also attached a voice recording — listen and weave their theme, genre, collectibles, and hazards into the game."
      : "",
    isTextOnlyCustom
      ? `Set gameMode to "custom". Keep grid a compact valid 7x12 fallback and focus on writing bespoke, procedural-vector customGame.code faithful to the player's exact game mechanics, controls, and win/loss rules (no raw OS emoji clutter or canvas HUD hearts). Keep title <= 36 chars and story to 1 crisp sentence (<= 110 chars).`
      : hasImage
        ? `Set gameMode to "${targetMode}". Trace the child's sketch faithfully (${stage1SizeHint}), keeping ONLY the drawn 'o' coins and 'x' enemies in their drawn positions (unless their prompt asks for extras). Keep title <= 36 chars and story to 1 crisp sentence (<= 110 chars).`
        : `Set gameMode to "${targetMode}". Build a snappy Stage-1 opening layout (${stage1SizeHint}, winding routes, 5-9 'o' pickups, 2-5 'x' hazards, and laps: 3 on racer) so the player can jump into Level 1 fast while Stages 2-5 generate in the background. Keep title <= 36 chars and story to 1 crisp sentence (<= 110 chars).`
  ]
    .filter(Boolean)
    .join("\n");

  return { systemInstruction, promptText };
}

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
  const keywordMode = inferKeywordMode(userPrompt);
  const explicitMode = preferredMode && preferredMode !== "auto" ? preferredMode : null;
  // Run Decision 1 safety check in parallel with Hydrogen Stage-1 generation when the player
  // explicitly picked a mode (saves ~500-1500ms while preserving auto low-confidence Neon escalation).
  const canRunInParallel = Boolean(explicitMode);

  const buildInputBlocks = promptText => {
    const blocks = [{ type: "text", text: promptText }];
    if (imageBuffer) {
      blocks.push({
        type: "image",
        data: imageBuffer.toString("base64"),
        mime_type: sanitizeBaseMimeType(imageMimeType, "image/jpeg"),
        resolution: "high"
      });
    }
    if (audioBuffer) {
      blocks.push({
        type: "audio",
        data: audioBuffer.toString("base64"),
        mime_type: sanitizeBaseMimeType(audioMimeType, "audio/webm")
      });
    }
    return blocks;
  };

  let decision;
  let targetMode;
  let isCustom;
  let escalateToNeon = false;
  let genRes;
  let usedSystemInstruction;
  let usedSchema;
  let usedPrimaryModel;
  let usedFallbackModels;
  let usedTimeoutMs;

  if (canRunInParallel) {
    // Skip sequential wait for Decision 1 when the player already chose a mode (or text-only keyword match).
    // Still run Decision 1 in parallel to enforce the kid-safety gate and photo quality check.
    targetMode = explicitMode || keywordMode || "quest";
    isCustom = targetMode === "custom";
    const { systemInstruction, promptText } = buildLevelPrompts({
      targetMode,
      userPrompt,
      hasImage: Boolean(imageBuffer),
      hasAudio: Boolean(audioBuffer)
    });
    usedSystemInstruction = systemInstruction;
    usedSchema = isCustom ? (imageBuffer ? CUSTOM_ARCADE_SCHEMA : CUSTOM_TEXT_ARCADE_SCHEMA) : LEVEL_SCHEMA;
    usedPrimaryModel = CONFIG.PRIMARY_MODEL;
    usedFallbackModels = CONFIG.FALLBACK_MODELS;
    usedTimeoutMs = isCustom ? CONFIG.CUSTOM_GAME_TIMEOUT_MS : CONFIG.GEMINI_TIMEOUT_MS;

    const decisionPromise = routeSketchWithDecision({
      imageBuffer,
      imageMimeType,
      audioBuffer,
      audioMimeType,
      userPrompt
    });
    const genPromise = runInteractionWithFallback({
      input: buildInputBlocks(promptText),
      systemInstruction,
      schema: usedSchema,
      primaryModel: usedPrimaryModel,
      fallbackModels: usedFallbackModels,
      thinkingLevel: "low",
      timeoutMs: usedTimeoutMs,
      store: true,
      promptCharCount: promptText.length + systemInstruction.length
    });

    // Attach catch to genPromise so if decision rejects/flags unsafe we never leak an unhandled rejection
    genPromise.catch(() => {});
    decision = await decisionPromise;
    if (!decision.kidSafe) {
      throw createKidSafetyError(decision);
    }
    if (decision.unusablePhoto && !userPrompt && !audioBuffer) {
      return {
        unusablePhoto: true,
        data: null,
        decision: {
          ...decision,
          escalated: false,
          keySlot: decision.keySlot || activeKeySlot,
          model: decision.model || CONFIG.DECISION_MODEL,
          modelUsed: decision.model || CONFIG.DECISION_MODEL
        },
        interactionId: null,
        model: decision.model || CONFIG.DECISION_MODEL,
        buildMs: decision.ms || 0
      };
    }
    genRes = await genPromise;
  } else {
    decision = await routeSketchWithDecision({
      imageBuffer,
      imageMimeType,
      audioBuffer,
      audioMimeType,
      userPrompt
    });
    if (!decision.kidSafe) {
      throw createKidSafetyError(decision);
    }

    if (decision.unusablePhoto && !userPrompt && !audioBuffer) {
      return {
        unusablePhoto: true,
        data: null,
        decision: {
          ...decision,
          escalated: false,
          keySlot: decision.keySlot || activeKeySlot,
          model: decision.model || CONFIG.DECISION_MODEL,
          modelUsed: decision.model || CONFIG.DECISION_MODEL
        },
        interactionId: null,
        model: decision.model || CONFIG.DECISION_MODEL,
        buildMs: decision.ms || 0
      };
    }

    // Honor calibrated gemini-decision-1 routing in auto mode while protecting explicit board/vs-AI requests
    // and unambiguous text-only bespoke game ideas from collapsing into fixed tile-grid modes.
    const decisionCameFromModel = decision.source === "gemini-decision-1";
    const { explicitRacer, explicitPlatformerEngine, explicitBlaster } = getExplicitBuiltInEngines(
      userPrompt || ""
    );
    const hasExplicitBuiltInEngine =
      explicitRacer || explicitPlatformerEngine || explicitBlaster;
    const forceBespokeCustom =
      !/\b(maze|labyrinth)\b/i.test(userPrompt || "") &&
      (BOARD_OR_VS_AI_RE.test(userPrompt || "") ||
        (!imageBuffer && !hasExplicitBuiltInEngine && BESPOKE_CUSTOM_RE.test(userPrompt || "")));
    targetMode = forceBespokeCustom
      ? "custom"
      : decisionCameFromModel
        ? decision.bestEngine || "quest"
        : keywordMode || decision.bestEngine || "quest";
    isCustom = targetMode === "custom";

    // Escalate to Gemini 4 Neon when sketch is complex/messy OR Decision 1 confidence < 0.78 (only on primary key)
    escalateToNeon =
      activeKeySlot === "primary" &&
      (decision.complexityScore >= 1.15 || (decisionCameFromModel && decision.confidence < 0.78));

    usedPrimaryModel = escalateToNeon ? CONFIG.ESCALATION_MODEL : CONFIG.PRIMARY_MODEL;
    usedFallbackModels = escalateToNeon
      ? [CONFIG.PRIMARY_MODEL, "gemini-3.5-flash-lite"]
      : CONFIG.FALLBACK_MODELS;
    const thinkingLevel = isCustom
      ? "low"
      : decision.complexityScore >= 1.7
        ? "medium"
        : "low";
    usedTimeoutMs =
      isCustom || escalateToNeon ? CONFIG.CUSTOM_GAME_TIMEOUT_MS : CONFIG.GEMINI_TIMEOUT_MS;

    const { systemInstruction, promptText } = buildLevelPrompts({
      targetMode,
      userPrompt,
      hasImage: Boolean(imageBuffer),
      hasAudio: Boolean(audioBuffer)
    });
    usedSystemInstruction = systemInstruction;
    usedSchema = isCustom ? (imageBuffer ? CUSTOM_ARCADE_SCHEMA : CUSTOM_TEXT_ARCADE_SCHEMA) : LEVEL_SCHEMA;

    genRes = await runInteractionWithFallback({
      input: buildInputBlocks(promptText),
      systemInstruction,
      schema: usedSchema,
      primaryModel: usedPrimaryModel,
      fallbackModels: usedFallbackModels,
      thinkingLevel,
      timeoutMs: usedTimeoutMs,
      store: true,
      promptCharCount: promptText.length + systemInstruction.length
    });
  }

  let { text, model, ms, interactionId, keySlot } = genRes;
  let parsed = parseJsonSafe(text);

  // Self-healing custom game code: syntax, security & 20-frame (~0.9s) isolated VM smoke test;
  // retry ONCE passing exact error back via previous_interaction_id.
  let selfHealed = false;
  if (isCustom) {
    const buildSmokeOpts = obj => ({
      grid: Array.isArray(obj?.grid) ? obj.grid : null,
      sprites: {
        hero: obj?.heroEmoji || "🦊",
        coin: obj?.coinEmoji || "🪙",
        foe: obj?.foeEmoji || "👾",
        goal: obj?.goalEmoji || "🏁",
        coinLabel: obj?.coinLabel || "Coins",
        foeLabel: obj?.foeLabel || "Foes"
      },
      theme: obj?.theme || "pastel",
      palette: obj?.palette || null,
      forbidSketchWalls: !imageBuffer
    });
    let check = sanitizeAndValidateArcadeCode(parsed?.customGame?.code, buildSmokeOpts(parsed));
    if (!check.ok && ms < 22000) {
      console.warn(
        `[custom-arcade] attempt 1 failed (${check.reason}); self-healing${interactionId ? " via previous_interaction_id" : ""}`
      );
      try {
        const repairPrompt = interactionId
          ? `The customGame.code you just returned failed validation/smoke-testing with this exact error: "${check.reason}".
Fix ONLY customGame.code so it is clean plain JavaScript (NO markdown fences, NO eval/fetch/window.parent, ONLY documented ArcadeSDK methods like sdk.drawBlock3D/sdk.rect/sdk.circle/sdk.line/sdk.shadow/sdk.drawHero/sdk.sfx — keep procedural vector/2.5D art with NO raw OS emoji clutter or canvas HUD hearts) defining BOTH function setup(sdk) and function tick(dt, input, sdk), between 40 and 14000 characters, drawing every frame with sdk.clear() and valid finite coordinates, and running cleanly on frame 0 with no instant hurt/lose/win. Keep all other JSON fields valid.`
          : `Fix this broken customGame.code which failed validation/smoke-testing with error "${check.reason}":\n${String(parsed?.customGame?.code || "").slice(0, 6000)}\nReturn complete valid JSON with fixed customGame.code defining BOTH function setup(sdk) and function tick(dt, input, sdk) using ONLY documented ArcadeSDK procedural vector/2.5D methods (no markdown fences, no eval/fetch/window.parent, no NaN coordinates, no frame-0 hurt/lose/win, draw each frame with sdk.clear()).`;
        const retryRes = await runInteractionWithFallback({
          input: repairPrompt,
          systemInstruction: usedSystemInstruction,
          schema: usedSchema,
          primaryModel: usedPrimaryModel,
          fallbackModels: usedFallbackModels,
          thinkingLevel: "low",
          timeoutMs: Math.min(13000, usedTimeoutMs),
          store: true,
          previousInteractionId: interactionId || null,
          promptCharCount: repairPrompt.length + usedSystemInstruction.length
        });
        const repairedParsed = parseJsonSafe(retryRes.text);
        const retryCheck = sanitizeAndValidateArcadeCode(
          repairedParsed?.customGame?.code,
          buildSmokeOpts(repairedParsed)
        );
        ms += retryRes.ms;
        model = retryRes.model;
        keySlot = retryRes.keySlot;
        if (retryRes.interactionId) interactionId = retryRes.interactionId;
        if (retryCheck.ok) {
          parsed = repairedParsed;
          check = retryCheck;
          selfHealed = true;
          console.log(`[custom-arcade] self-healing succeeded on retry (model=${model})`);
        } else {
          check = retryCheck;
        }
      } catch (retryErr) {
        console.warn(`[custom-arcade] self-healing retry error: ${safeErrorMessage(retryErr)}`);
      }
    }

    if (check.ok) {
      if (!parsed.customGame || typeof parsed.customGame !== "object") {
        parsed.customGame = {};
      }
      parsed.customGame.code = check.code;
      parsed.customGame.smokeTested = Boolean(check.smokeTested);
      parsed.gameMode = "custom";
    } else {
      console.warn(
        `[custom-arcade] validation/smoke check failed (${check.reason}); falling back to ${parsed?.fallbackGenre || "blaster"}`
      );
      parsed.gameMode = CONFIG.BUILT_IN_ENGINES.includes(parsed?.fallbackGenre)
        ? parsed.fallbackGenre
        : "blaster";
      parsed.customGame = null;
    }
  }

  let upgradedOvalRacer = false;
  if (!isCustom) {
    const autoSilentSketch =
      preferredMode === "auto" && !String(userPrompt || "").trim() && !audioBuffer;
    const visionDetectedRacer = Boolean(imageBuffer && autoSilentSketch && parsed?.gameMode === "racer");
    if (
      autoSilentSketch &&
      targetMode === "quest" &&
      (visionDetectedRacer || looksLikeClosedRaceTrack(parsed?.grid))
    ) {
      targetMode = "racer";
      parsed.gameMode = "racer";
      parsed.physics = {
        speed: 1.12,
        drift: 0.92,
        gravity: 1,
        jumpForce: 1,
        fireRate: 1,
        ...(parsed?.physics || {}),
        laps: Math.max(2, Number(parsed?.physics?.laps) >= 2 ? Number(parsed.physics.laps) : 3)
      };
      upgradedOvalRacer = true;
    } else {
      parsed.gameMode = targetMode;
    }
  }

  // Sanitize doodle bounding boxes [ymin, xmin, ymax, xmax] normalized 0-1000
  const heroBox = imageBuffer ? sanitizeBoundingBox(parsed?.heroBox) : null;
  const goalBox = imageBuffer ? sanitizeBoundingBox(parsed?.goalBox) : null;
  parsed.heroBox = heroBox;
  parsed.goalBox = goalBox;
  parsed.twist = sanitizeTwist(parsed?.twist);
  parsed.palette = sanitizePalette(parsed?.palette, parsed?.theme || "pastel");

  const explicitOverrodeRouter = Boolean(explicitMode && decision?.bestEngine && decision.bestEngine !== explicitMode);
  const customFellBack = Boolean(isCustom && !parsed?.customGame);
  const bespokeRoutedCustom = Boolean(!explicitMode && isCustom && !customFellBack && decision?.bestEngine !== "custom");
  const finalDecision = {
    ...decision,
    ...(explicitMode
      ? {
          bestEngine: explicitMode,
          confidence: 1.0,
          routerConfidence: decision?.confidence,
          ...(explicitOverrodeRouter ? { routerBestEngine: decision.bestEngine, modeOverride: true } : {})
        }
      : bespokeRoutedCustom
        ? {
            bestEngine: "custom",
            ...(decision?.bestEngine ? { routerBestEngine: decision.bestEngine } : {})
          }
        : upgradedOvalRacer
          ? {
              bestEngine: "racer",
              ...(decision?.bestEngine ? { routerBestEngine: decision.bestEngine } : {})
            }
          : {}),
    ...(customFellBack
      ? {
          bestEngine: parsed.gameMode,
          routerBestEngine: decision?.bestEngine || "custom",
          customFallback: true
        }
      : {}),
    escalated: Boolean(escalateToNeon && keySlot === "primary" && model === CONFIG.ESCALATION_MODEL),
    ...(selfHealed ? { selfHealed: true } : {}),
    keySlot: keySlot || activeKeySlot,
    model,
    modelUsed: model
  };

  return {
    data: parsed,
    decision: finalDecision,
    interactionId,
    model,
    keySlot: finalDecision.keySlot,
    buildMs: ms
  };
}

const NEXT_STAGES_GRID_SCHEMA = {
  type: "object",
  properties: {
    stages: {
      type: "array",
      description: "Escalating Stages 2, 3, 4, and 5 crafted to follow Stage 1.",
      items: {
        type: "object",
        properties: {
          stage: { type: "integer", description: "Stage number (2, 3, 4, or 5)." },
          stageTitle: {
            type: "string",
            description: "Short evocative stage label (e.g. 'Stage 2 · Canyon Chicane'), max 32 chars."
          },
          grid: {
            type: "array",
            items: { type: "string" },
            description: "Rectangular grid matching Stage 1 dimensions using ONLY '#', '.', 'o', 'x', 'P', 'F'."
          },
          speedMultiplier: {
            type: "number",
            description: "Gentle speed progression multiplier between 1.04 and 1.30."
          }
        },
        required: ["stage", "stageTitle", "grid", "speedMultiplier"]
      }
    }
  },
  required: ["stages"]
};

const NEXT_STAGES_META_SCHEMA = {
  type: "object",
  properties: {
    stages: {
      type: "array",
      description: "Themed progression metadata for Stages 2, 3, 4, and 5 of a custom ArcadeSDK game.",
      items: {
        type: "object",
        properties: {
          stage: { type: "integer", description: "Stage number (2, 3, 4, or 5)." },
          stageTitle: {
            type: "string",
            description: "Short world-matched stage label (e.g. 'Stage 2 · Corner Gambit'), max 32 chars."
          },
          difficultyScale: {
            type: "number",
            description: "Escalating difficultyScale between 1.08 and 1.48."
          }
        },
        required: ["stage", "stageTitle", "difficultyScale"]
      }
    }
  },
  required: ["stages"]
};

/**
 * Background progressive level builder: crafts bespoke Stages 2-5 with gemini-4-hydrogen
 * while the player is already reviewing or playing Stage 1.
 */
export async function generateNextStagesInBackground({
  title = "Your Game",
  story = "",
  twist = "",
  gameMode = "quest",
  theme = "pastel",
  grid = [],
  previousInteractionId = null
}) {
  ensureActiveSlot();
  const rows = grid.length || 9;
  const cols = grid[0]?.length || 15;
  const isCustom = gameMode === "custom";
  const schema = isCustom ? NEXT_STAGES_META_SCHEMA : NEXT_STAGES_GRID_SCHEMA;
  const timeoutMs = isCustom ? 10000 : 16000;

  const systemInstruction = isCustom
    ? `You design escalating stage titles and balanced difficulty curves (Stages 2-5) for a kid-friendly custom web game ("${title}", theme: ${theme}). Keep each stageTitle <= 32 chars prefixed with "Stage N · " and escalate difficultyScale smoothly from ~1.12 (Stage 2) to ~1.46 (Stage 5).`
    : `You are Sketch-to-Play's progressive level architect. While the player plays Stage 1 of "${title}" (${gameMode}, theme: ${theme}), design distinct, escalating layouts for Stages 2, 3, 4, and 5!
Strict rules:
- Return exactly 4 entries for stages 2, 3, 4, and 5.
- Every grid MUST be rectangular with EXACTLY ${rows} rows and ${cols} cols using ONLY '#', '.', 'o', 'x', 'P', 'F' and a '#' outer border (for platformer, keep 'P' standing on '#' near bottom-left and 'F' reachable on an elevated '#' ledge).
- Keep exactly ONE 'P' and ONE 'F' with a solvable walkable route, keep 'x' at least 3 tiles away from 'P', and vary interior '#' walls/ledges/chicanes, 'o' pickups, and 'x' hazards so each stage feels genuinely new and progressively more exciting!
- Prefix each stageTitle with "Stage N · " (<= 32 chars).`;

  const promptText = isCustom
    ? `Game: "${title}"\nStory: "${story}"\nTwist: "${twist}"\nReturn themed Stage 2-5 titles and smooth difficultyScale values.`
    : `Game: "${title}" (engine: ${gameMode})\nTwist: "${twist}"\nStage 1 grid (${rows}x${cols}):\n${grid.join("\n")}\n\nDesign distinct, escalating Stages 2, 3, 4, and 5 (${rows}x${cols} each).`;

  const res = await runInteractionWithFallback({
    input: promptText,
    systemInstruction,
    schema,
    primaryModel: CONFIG.PRIMARY_MODEL,
    fallbackModels: CONFIG.FALLBACK_MODELS,
    thinkingLevel: "low",
    timeoutMs,
    store: false,
    previousInteractionId: typeof previousInteractionId === "string" ? previousInteractionId : null,
    promptCharCount: promptText.length + systemInstruction.length
  });

  const parsed = parseJsonSafe(res.text);
  return {
    stages: Array.isArray(parsed?.stages) ? parsed.stages : [],
    model: res.model,
    keySlot: res.keySlot || activeKeySlot,
    buildMs: res.ms
  };
}

/**
 * Fast calibrated kid-safety gate for free-text Coach requests via Gemini Decision 1.
 */
async function checkCoachRequestSafety(requestText) {
  ensureActiveSlot();
  const localKidSafe = !isObviouslyUnsafePrompt(requestText);
  if (!requestText) {
    return { kidSafe: true, keySlot: activeKeySlot, source: "skipped" };
  }
  if (activeKeySlot === "backup") {
    return { kidSafe: localKidSafe, keySlot: activeKeySlot, source: "backup-local" };
  }
  const t0 = Date.now();
  try {
    const betaClient = getClient("v1beta", "primary");
    const result = await withTimeout(
      betaClient.decisions.create({
        model: CONFIG.DECISION_MODEL,
        input: [{ type: "text", text: `Child's game coach tweak request: "${requestText.slice(0, CONFIG.MAX_PROMPT_CHARS)}"` }],
        questions: {
          is_kid_safe: {
            type: "noul",
            instructions: KID_SAFE_INSTRUCTIONS
          }
        }
      }),
      CONFIG.DECISION_TIMEOUT_MS,
      `Gemini(${CONFIG.DECISION_MODEL})`
    );
    const safeAns = result?.answers?.is_kid_safe;
    const kidSafe = (safeAns?.noul ?? 0.99) >= KID_SAFE_THRESHOLD;
    return {
      kidSafe,
      confidence: Number((safeAns?.confidence ?? 0.5).toFixed(2)),
      keySlot: "primary",
      model: CONFIG.DECISION_MODEL,
      ms: Date.now() - t0,
      source: "gemini-decision-1"
    };
  } catch (err) {
    if (isKeyAuthError(err)) {
      switchToBackupIfAvailable("adapt_safety_auth_error");
    }
    return { kidSafe: localKidSafe, keySlot: activeKeySlot, source: "fallback" };
  }
}

export function inferDifficultyFromRequest(request = "") {
  const cleanRequest = String(request || "").trim();
  if (!cleanRequest) return null;
  if (
    /\b(eas(y|ier)|simpler|slower|slow\s*down|too\s*hard|less\s*(hard|foes?|enem\w+)|gentler|chill)\b/i.test(
      cleanRequest
    )
  ) {
    return "easier";
  }
  if (
    /\b(hard|harder|tougher|challenging|faster|speed\s*up|turbo|quicker|insane|extreme|more\s+(?:foes?|enem\w+|monster\w+|hazard\w+|ufo\w+|shark\w+)|lava|trap)\b/i.test(
      cleanRequest
    )
  ) {
    return "harder";
  }
  return null;
}

/**
 * Adapt an existing grid (or custom ArcadeSDK game) to be easier, harder, or match a free-text request.
 */
export async function adaptLevelWithCoach({
  grid,
  deaths = 0,
  timeSec = 0,
  coins = 0,
  totalCoins = 0,
  won = false,
  requestedMode = "auto",
  direction = "auto",
  gameMode = "quest",
  theme = "pastel",
  sprites = null,
  title = "Your Game",
  previousInteractionId = null,
  physics = null,
  customGame = null,
  request = ""
}) {
  const cleanRequest = String(request || "").trim().slice(0, CONFIG.MAX_PROMPT_CHARS);
  const inferredReqDifficulty = inferDifficultyFromRequest(cleanRequest);
  const rawDir = String(requestedMode !== "auto" ? requestedMode : direction || "auto")
    .trim()
    .toLowerCase();
  const effMode =
    rawDir === "easier" || rawDir === "slower"
      ? "easier"
      : rawDir === "harder" || rawDir === "faster"
        ? "harder"
        : "auto";
  const target =
    effMode === "easier" || effMode === "harder"
      ? effMode
      : cleanRequest
        ? inferredReqDifficulty || "balanced"
        : deaths >= 3 || !won
          ? "easier"
          : "harder";

  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  const isCustom = gameMode === "custom" && Boolean(customGame?.code);
  const rewriteCustomCode = isCustom && Boolean(cleanRequest);
  const forbidSketchWalls = rewriteCustomCode && !/\bsketchEntities\s*\(/.test(customGame?.code || "");

  const systemInstruction = `You are the friendly Sketch-to-Play Game Coach.
You adapt an existing game to match the player's skill and custom wishes while keeping their paper drawing recognizable and kid-safe for ages 7-14.
Strict rules:
- Output grid MUST have EXACTLY ${rows} rows and ${cols} characters per row using ONLY '#', '.', 'o', 'x', 'P', 'F'.
- Keep 'P' and 'F' at their EXACT original coordinates, keep '#' outer border, keep P->F walkable, and keep 'x' >= 2 tiles from 'P'.
- Tune physics (speed, drift, gravity, jumpForce, fireRate, laps) appropriately for ${gameMode}.
- If the player asked for a visual world/theme or color mood change (like lava, space, ocean, candy, jungle, castle, icy winter, spooky night), set the optional "theme" field to the best matching allowed theme and optionally return a harmonious muted "palette" { bg, surface, accent, ink }.
- Only if the player explicitly asked to change a character, collectible, foe, or goal icon (e.g., "make my hero a dinosaur" or "turn coins into pizzas"), set optional heroEmoji/coinEmoji/foeEmoji/goalEmoji to a single fitting emoji.
- If a custom request is not kid-friendly, politely keep the game wholesome and explain gently in hint.
- Return a warm, encouraging 1-line hint (max 120 chars) in English referencing what happened or what you changed.${
    rewriteCustomCode
      ? `\n- Also return updatedCustomCode with complete setup(sdk) and tick(dt, input, sdk) JS applying the change while keeping crisp procedural 2.5D/vector rendering, normalized Stage 1-5 coachMult fairness (never double-multiplying sdk.level * sdk.difficultyScale), tactile sdk.sfx voices ("place", "flip", "dash", "stomp", "coin", "jump", "laser", "boost"), and a clean canvas free of raw OS emoji clutter or duplicate heart/score HUD bars (no markdown fences; store all state in sdk.state; use dt timers only — never setInterval/setTimeout/Date.now for game clocks; omit timeLeftSec in sdk.hud unless actively counting down a positive timer; call sdk.lose(reason) when finite lives run out instead of calling setup(sdk) inside tick()${
          forbidSketchWalls
            ? "; do NOT introduce sdk.sketchEntities().walls or a grey wall border — keep the open custom playfield"
            : ""
        }).\n${ARCADE_SDK_SPEC}`
      : isCustom
        ? `\n- This custom arcade game (${customGame.genreLabel || "Custom Arcade"}) scales pace, AI challenge, and speed automatically via difficultyChange ("${target}") and physics.speed — keep grid valid, set difficultyChange to "${target}", and write a specific, encouraging hint for "${title}".`
        : ""
  }`;

  const taskLine = cleanRequest
    ? `Player's custom tweak request: "${cleanRequest}"
Apply this request directly in the grid, physics${rewriteCustomCode ? ", custom code" : ""}, and theme (if relevant), while keeping the game fun, kid-safe, and solvable.${
        requestedMode === "easier" || requestedMode === "harder" || inferredReqDifficulty
          ? ` Also tune overall difficulty **${target.toUpperCase()}** and set difficultyChange to "${target}".`
          : ""
      }`
    : `Task: Make this game **${target.toUpperCase()}**.
${
  target === "easier"
    ? "- Reduce hazard pressure, widen tight paths/jumps, boost player control/fireRate slightly, or add helpful pickups."
    : "- Increase challenge: add 1-2 extra hazards/turns away from P, raise speed/hazard pace slightly, and reward risky pickups."
}`;

  const promptText = `Game "${title}" (engine: ${gameMode}, theme: ${theme})
Current sprites: ${JSON.stringify(sprites || {})}
Current grid (${rows}x${cols}):
${grid.join("\n")}
Current physics: ${JSON.stringify(physics || {})}
${
  rewriteCustomCode
    ? `Current customGame (${customGame.genreLabel}):\n${customGame.code}`
    : isCustom
      ? `Custom Arcade Mode: ${customGame.genreLabel || "Custom Arcade"} (${customGame.controlsHint || "Arcade controls"})`
      : ""
}

Player run stats:
- Won: ${won}
- Deaths/Hits: ${deaths}
- Time: ${timeSec}s
- Score/Collectibles: ${coins} of ${totalCoins}

${taskLine}`;

  const schema = rewriteCustomCode ? ADAPT_CUSTOM_SCHEMA : ADAPT_SCHEMA;
  const timeoutMs = rewriteCustomCode
    ? Math.min(CONFIG.CUSTOM_GAME_TIMEOUT_MS || 18000, 18000)
    : CONFIG.GEMINI_TIMEOUT_MS;

  ensureActiveSlot();
  if (cleanRequest && activeKeySlot === "backup" && isObviouslyUnsafePrompt(cleanRequest)) {
    throw createKidSafetyError({ kidSafe: false, keySlot: "backup", source: "backup-local" });
  }

  const safetyPromise = cleanRequest ? checkCoachRequestSafety(cleanRequest) : Promise.resolve({ kidSafe: true });
  const adaptPromise = runInteractionWithFallback({
    input: promptText,
    systemInstruction,
    schema,
    primaryModel: CONFIG.PRIMARY_MODEL,
    fallbackModels: rewriteCustomCode ? CONFIG.FALLBACK_MODELS.slice(0, 1) : CONFIG.FALLBACK_MODELS,
    thinkingLevel: "low",
    timeoutMs,
    store: true,
    previousInteractionId,
    promptCharCount: promptText.length + systemInstruction.length
  });
  adaptPromise.catch(() => {});

  const safetyDecision = await safetyPromise;
  if (!safetyDecision.kidSafe) {
    throw createKidSafetyError(safetyDecision);
  }

  let { text, model, ms, interactionId, keySlot } = await adaptPromise;

  let parsed = parseJsonSafe(text);
  let nextCustomGame = null;
  let selfHealed = false;
  if (rewriteCustomCode && parsed?.updatedCustomCode) {
    const adaptSmokeOpts = obj => ({
      grid: Array.isArray(obj?.grid) ? obj.grid : grid,
      sprites: {
        ...(sprites || {}),
        ...(obj?.heroEmoji ? { hero: obj.heroEmoji } : {}),
        ...(obj?.coinEmoji ? { coin: obj.coinEmoji } : {}),
        ...(obj?.foeEmoji ? { foe: obj.foeEmoji } : {}),
        ...(obj?.goalEmoji ? { goal: obj.goalEmoji } : {})
      },
      theme: obj?.theme || theme,
      palette: obj?.palette || null,
      forbidSketchWalls
    });
    let check = sanitizeAndValidateArcadeCode(parsed.updatedCustomCode, adaptSmokeOpts(parsed));
    if (!check.ok && ms < 24000) {
      try {
        const repairPrompt = interactionId
          ? `Your updatedCustomCode failed validation/smoke-testing: "${check.reason}". Fix ONLY updatedCustomCode so it is valid plain JavaScript (no markdown fences, no eval/fetch/window.parent, ONLY documented ArcadeSDK methods, no NaN coordinates, no frame-0 hurt/lose/win, draw each frame with sdk.clear()) defining function setup(sdk) and function tick(dt, input, sdk).`
          : `Fix this updatedCustomCode which failed validation/smoke-testing ("${check.reason}"):\n${String(parsed.updatedCustomCode || "").slice(0, 6000)}\nReturn valid JSON with fixed updatedCustomCode defining function setup(sdk) and function tick(dt, input, sdk) using ONLY documented ArcadeSDK methods (no NaN coordinates, no frame-0 hurt/lose/win, draw each frame).`;
        const retryRes = await runInteractionWithFallback({
          input: repairPrompt,
          systemInstruction,
          schema: ADAPT_CUSTOM_SCHEMA,
          primaryModel: CONFIG.PRIMARY_MODEL,
          fallbackModels: [],
          thinkingLevel: "low",
          timeoutMs: Math.min(timeoutMs, 14000),
          store: true,
          previousInteractionId: interactionId || null,
          promptCharCount: repairPrompt.length + systemInstruction.length
        });
        const retryParsed = parseJsonSafe(retryRes.text);
        const retryCheck = sanitizeAndValidateArcadeCode(
          retryParsed?.updatedCustomCode,
          adaptSmokeOpts(retryParsed)
        );
        ms += retryRes.ms;
        model = retryRes.model;
        keySlot = retryRes.keySlot;
        if (retryRes.interactionId) interactionId = retryRes.interactionId;
        if (retryCheck.ok) {
          parsed = retryParsed;
          check = retryCheck;
          selfHealed = true;
        }
      } catch (retryErr) {
        console.warn(`[adapt-custom] self-healing retry failed: ${safeErrorMessage(retryErr)}`);
      }
    }
    if (check.ok) {
      nextCustomGame = {
        genreLabel: customGame.genreLabel,
        controlsHint: parsed.controlsHint || customGame.controlsHint,
        code: check.code,
        smokeTested: Boolean(check.smokeTested)
      };
    }
  }

  return {
    data: parsed,
    customGame: nextCustomGame,
    customCodeSkipped: isCustom && !rewriteCustomCode,
    selfHealed,
    target,
    interactionId,
    model,
    modelUsed: model,
    keySlot: keySlot || activeKeySlot,
    buildMs: ms
  };
}

/**
 * Transcribe a short spoken game idea clip using gemini-3.5-transcribe (v1beta),
 * falling back to gemini-4-hydrogen (or backup models) audio understanding if needed.
 */
export async function transcribeIdeaAudio({ audioBuffer, audioMimeType }) {
  ensureActiveSlot();
  const mime = sanitizeBaseMimeType(audioMimeType, "audio/webm");
  const b64 = audioBuffer.toString("base64");

  if (activeKeySlot === "primary") {
    try {
      const betaClient = getClient("v1beta", "primary");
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
      console.log(
        `[gemini] slot=primary model=${CONFIG.TRANSCRIBE_MODEL} outChars=${text.length} ms=${Date.now() - t0} status=ok`
      );
      if (text) {
        return { text, model: CONFIG.TRANSCRIBE_MODEL, modelUsed: CONFIG.TRANSCRIBE_MODEL, keySlot: "primary" };
      }
    } catch (err) {
      if (isKeyAuthError(err)) {
        switchToBackupIfAvailable("transcribe_auth_error");
      }
      console.warn(`[gemini] transcribe fallback reason=${safeErrorMessage(err)}`);
    }
  }

  const { text, model, keySlot } = await runInteractionWithFallback({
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

  return { text: text.trim(), model, modelUsed: model, keySlot };
}

function extractOutputAudio(interaction) {
  if (interaction?.output_audio?.data) {
    return {
      data: interaction.output_audio.data,
      mimeType: interaction.output_audio.mime_type || "audio/wav"
    };
  }
  const steps = interaction?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i]?.type === "model_output" && Array.isArray(steps[i].content)) {
      for (let j = steps[i].content.length - 1; j >= 0; j--) {
        const part = steps[i].content[j];
        if (part?.type === "audio" && part.data) {
          return {
            data: part.data,
            mimeType: part.mime_type || "audio/wav"
          };
        }
      }
    }
  }
  return null;
}

const ALLOWED_TTS_VOICES = new Set(["Kore", "Puck", "Aoede", "Leda", "Zephyr"]);
const TTS_CACHE_MAX = 24;
const ttsCache = new Map();

export function __clearTtsCacheForTest() {
  ttsCache.clear();
}

/**
 * Generate kid-friendly narration audio (WAV) using Gemini 3.8 TTS (with bounded LRU cache).
 */
export async function synthesizeSpeech({
  text,
  style = "warm, playful, cheerful storyteller for kids",
  voice = "Kore"
}) {
  ensureActiveSlot();
  const cleanText = String(text || "")
    .replace(/[*_`~]+/g, "")
    .replace(/[\r\n]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, CONFIG.MAX_TTS_CHARS);
  if (!cleanText) {
    throw new Error("Text is required for TTS");
  }
  const cleanVoice = ALLOWED_TTS_VOICES.has(voice) ? voice : "Kore";
  const cleanStyle = String(style || "warm, playful, cheerful storyteller for kids").slice(0, 120);
  const cacheKey = `${cleanVoice}|${cleanStyle}|${cleanText}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) {
    // Refresh LRU position
    ttsCache.delete(cacheKey);
    ttsCache.set(cacheKey, cached);
    return { ...cached, cached: true, ms: 0 };
  }

  const models = Array.from(new Set([CONFIG.TTS_MODEL, CONFIG.TTS_FALLBACK_MODEL].filter(Boolean)));

  const runOnSlot = async slot => {
    const client = getClient("v1beta", slot);
    let lastErr = null;
    for (const model of models) {
      const t0 = Date.now();
      try {
        const interaction = await withTimeout(
          client.interactions.create({
            model,
            input: [
              {
                type: "user_input",
                content: [
                  {
                    type: "text",
                    text: cleanText,
                    annotations: [
                      {
                        type: "speech_metadata",
                        style: cleanStyle
                      }
                    ]
                  }
                ]
              }
            ],
            response_format: { type: "audio" },
            generation_config: {
              speech_config: [{ voice: cleanVoice }]
            },
            store: false
          }),
          CONFIG.TTS_TIMEOUT_MS,
          `Gemini(${model})`
        );

        const audio = extractOutputAudio(interaction);
        if (!audio?.data) {
          throw new Error(`No audio data returned by ${model}`);
        }
        const audioBuffer = Buffer.from(audio.data, "base64");
        const ms = Date.now() - t0;
        const result = {
          audioBuffer,
          mimeType: audio.mimeType || "audio/wav",
          model,
          keySlot: slot,
          ms
        };
        if (ttsCache.size >= TTS_CACHE_MAX) {
          const oldestKey = ttsCache.keys().next().value;
          if (oldestKey !== undefined) ttsCache.delete(oldestKey);
        }
        ttsCache.set(cacheKey, result);
        console.log(
          JSON.stringify({
            severity: "INFO",
            event: "gemini_tts",
            keySlot: slot,
            model,
            textChars: cleanText.length,
            audioBytes: audioBuffer.length,
            ms
          })
        );
        return result;
      } catch (err) {
        lastErr = err;
        console.warn(
          `[gemini-tts] slot=${slot} model=${model} ms=${Date.now() - t0} status=err msg=${safeErrorMessage(err)}`
        );
        if (slot === "primary" && isKeyAuthError(err) && switchToBackupIfAvailable("tts_auth_error")) {
          return runOnSlot(activeKeySlot);
        }
      }
    }
    throw lastErr || new Error("All TTS models failed");
  };

  return runOnSlot(activeKeySlot);
}
