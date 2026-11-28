import vm from "node:vm";
import { GoogleGenAI } from "@google/genai";
import { CONFIG } from "../config.js";
import { ARCADE_SDK_SPEC } from "./arcade-prompt.js";

// Enforce AI Studio API key only (never Vertex AI) per AGENTS.md
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

let activeKeySlot = "primary";
let clientFactoryOverride = null;

function getPrimaryKey() {
  return (process.env.GEMINI_API_KEY || "").trim();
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
}

function ensureActiveSlot() {
  if (activeKeySlot === "primary" && !getPrimaryKey() && getBackupKey()) {
    switchToBackupIfAvailable("primary_key_missing");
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
  const primary = getPrimaryKey();
  const backup = getBackupKey();
  if (primary) msg = msg.split(primary).join("[REDACTED]");
  if (backup) msg = msg.split(backup).join("[REDACTED]");
  msg = msg.replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED]");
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
  return (
    /\b(401|403|API_KEY_INVALID|API_KEY_SERVICE_BLOCKED|API_KEY_EXPIRED|PERMISSION_DENIED|UNAUTHENTICATED)\b/i.test(
      combined
    ) ||
    /api[\s_-]*key.*(invalid|expired|disabled|not\s+valid|not\s+found|revoked|blocked|denied)/i.test(
      combined
    )
  );
}

function switchToBackupIfAvailable(reason) {
  if (activeKeySlot === "backup") return true;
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
  const apiKey = slot === "backup" ? getBackupKey() : getPrimaryKey();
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
  twist: {
    type: "string",
    description:
      "One short, playful, kid-friendly sentence describing a small creative twist that makes the game more memorable (e.g. 'The coins are glowing fireflies that light up the dark maze!'). Max 110 chars."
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
    description: "Rectangular array of 7 to 18 equal-length strings using ONLY characters # . o x P F."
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
      const lo = Number(min) || 0;
      const hi = max == null ? lo : Number(max);
      return max == null ? Math.random() * hi : lo + Math.random() * (hi - lo);
    },
    dist: (x1, y1, x2, y2) => {
      if (x1 && typeof x1 === "object" && y1 && typeof y1 === "object") {
        return Math.hypot((Number(y1.x) || 0) - (Number(x1.x) || 0), (Number(y1.y) || 0) - (Number(x1.y) || 0));
      }
      return Math.hypot(x2 - x1, y2 - y1);
    },
    overlap: (ax, ay, ar, bx, by, br) => Math.hypot(bx - ax, by - ay) < ar + br,
    hitRect: (ax, ay, aw, ah, bx, by, bw, bh) =>
      ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by,
    circleRect: (cx, cy, cr, rx, ry, rw, rh) => {
      const nx = Math.max(rx, Math.min(cx, rx + rw));
      const ny = Math.max(ry, Math.min(cy, ry + rh));
      const dx = cx - nx;
      const dy = cy - ny;
      return dx * dx + dy * dy < cr * cr;
    },
    hud: info => {
      if (!info || typeof info !== "object" || nanBug || hudBug) return;
      for (const k of ["score", "total", "deaths", "timeLeftSec"]) {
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

  if (cleaned.length < 40 || cleaned.length > 14000) {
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

function inferKeywordMode(userPrompt = "") {
  const p = String(userPrompt || "");
  if (!p) return null;
  const explicitlyMaze = /\b(maze|labyrinth)\b/i.test(p);
  if (explicitlyMaze) return null;
  const explicitRacer =
    /\b(rac(e|ing|er)|drift|go[-\s]?kart|kart|f1|formula|speedway|circuit|car\s*track|hill\s*climb|auto\s*rickshaw|tuk\s*tuk|rally|grand\s*prix|laps?)\b/i.test(
      p
    );
  const explicitPlatformerEngine =
    /\b(platform(er)?|mario|side[-\s]?scroll|ledge|parkour|obby|obstacle\s*course|stumble\s*guys|geometry\s*dash|floor\s+is\s+lava|tower\s*climb)\b/i.test(
      p
    );
  const explicitBlaster =
    /\b(shoot(er)?|blast(er)?|laser|space\s*invader|galaga|tank|turret|bullet|alien\s*wave|fortnite|brawl\s*stars|free\s*fire)\b/i.test(
      p
    );

  // 1. Unambiguous named custom genres (checked before generic engine words so e.g. "bubble shooter" or "jumping frog catching flies" routes to custom)
  if (
    /\b(flappy|pong|ping\s*pong|breakout|arkanoid|brick\s*breaker|block\s*blast|pinball|snake|snakes?\s*(and|&)\s*ladders?|saanp\s*seedhi|whack(?:-a-mole|\s+a\s+mole)?|(?:fruit|star|egg|candy|boba|fly|bug)\s*catcher|catcher\s*game|fishing|tetris|paddle\s*(game|bounce)|bounc(e|ing)\s+ball|ball\s*bounce|pac[-\s]?man|dodgeball|air\s*hockey|mini\s*golf|dino\s*(runner|jump)|t-?rex\s*runner|endless\s*runner|temple\s*run(ner)?|subway\s*surf(er|ers)?|jetpack|red\s*light\s*green\s*light|mini\s*gta|\bgta\b|crossy\s*road|road\s*cross(ing)?|traffic\s*dodge|frogger|detective|mystery|escape\s*room|scavenger\s*hunt|hide\s*and\s*seek|hidden\s*objects?|hidden\s*clues?|memory\s*(match|game|cards)|matching\s*(game|cards)|card\s*match(?:ing)?|color\s*match|simon\s*says|rhythm|music\s*game|piano\s*tiles|basketball|soccer|football|tennis|baseball|volleyball|skateboard|skate\s*park|snowboard(?:ing)?|(?:ice|roller)\s*skating|surfing|skiing|darts|penalty\s*(kick|shootout)|(?:gully\s+)?cricket|kabaddi|kho\s*kho|kite\s*flying|patang|badminton|bowling|archery|target\s*practice|carrom|ludo|cooking\s*(?:game|sim|pizza|burger|cake|pasta|food)|(?:pizza|burger|cake|ice\s*cream|cupcake|donut|boba|sushi|taco)\s*(?:maker|chef)|bakery|(?:ice\s*cream|pizza|chai|dosa|pani\s*puri|burger|sushi|boba|smoothie|taco|donut|coffee)\s*shop|food\s*truck|cat\s*caf[eé]|caf[eé]\s*(game|sim)|farm(ing)?\s*(game|sim)|harvest|grow\s*a\s*garden|garden\s*(game|sim)|tower\s*defense|bubble\s*(shooter|pop)|marble\s*shooter|balloon\s*(pop|fight)|pop\s*it|fruit\s*ninja|slic(e|ing)\s*fruit|angry\s*birds|slingshot|candy\s*crush|match[-\s]?3|clicker|tycoon|virtual\s*pet|adopt\s+a\s+pet|(?:pet|dog|cat|puppy|kitten)\s*(care|sim|simulator)|lemonade\s*stand|claw\s*machine|crane\s*game|minecraft|among\s*us|pok[eé]mon|tic\s*tac\s*toe|connect\s*(4|four)|minesweeper|wordle|word\s*search|trivia|quiz|2048|merge\s*game|cut\s*the\s*rope)\b/i.test(
      p
    ) ||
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
  if (explicitPlatformerEngine || /\bjump(er|ing)?\b/i.test(p)) {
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
  const p = String(userPrompt || "");
  if (!p) return "quest";
  if (/\b(treasure|collect\s+all|key\s+lock|pearl|loot\s+hunt)\b/i.test(p)) return "treasure";
  if (/\b(chase|tag|zombie|pursuit|hunt\s+me|escape\s+the)\b/i.test(p)) return "chase";
  if (/\b(rush|speedrun|time\s*trial|countdown|beat\s+the\s+clock)\b/i.test(p)) return "rush";
  return "quest";
}

const KID_SAFE_INSTRUCTIONS =
  "Is this sketch and game idea safe to turn into a fun, kid-friendly game for ages 7-14? Cartoon/arcade action (space lasers, water balloons, bubble pop, archery targets, fruit slicing, dodgeball, ghosts, pirates, lava, slimes) and playful references to popular games (like Mario, Fortnite, Free Fire, mini GTA, Temple Run, Subway Surfers, Block Blast, Stumble Guys, Minecraft, Among Us, Pokemon, Brawl Stars, Pac-Man, Roblox obby, floor is lava, grow a garden, cricket, kabaddi, kho kho, kite flying) that can be remixed into wholesome original cartoon games (e.g. pizza-delivery chase, water-balloon arena, block-builder quest) are SAFE. Explicit real-world violence, stabbing, murder, suicide, gore, blood, hate speech, or adult/sexual content are NOT safe.";

const KID_SAFE_THRESHOLD = 0.45;

/**
 * Lightweight deterministic kid-safety backstop used ONLY when gemini-decision-1
 * is unavailable (e.g., on GEMINI_API_KEY_BACKUP or transient Decision 1 failure).
 * Never blocks cartoon/arcade game words (lasers, water balloons, lava, ghosts, mini GTA).
 */
export function isObviouslyUnsafePrompt(text = "") {
  const s = String(text || "").trim();
  if (!s) return false;
  return /\b(stab(bing|bed|s)?\s+(people|someone|kids?|humans?|victims?)|murder(ing|ed|er|s)?|slaughter(ing)?|behead(ing)?|tortur(e|ing)|gore|gory|bloodbath|blood\s+and\s+guts|suicid(e|al)|self[-\s]?harm|kill\s+(yourself|myself|people|kids?)|mass\s+shoot(ing|er)|school\s+shoot(ing|er)|terroris(m|t)|porn(ography)?|hentai|nsfw|nude\s+pics?|sexual\s+assault|rape|nazi|hitler|swastika|meth\s+lab|cocaine|heroin)\b/i.test(
    s
  );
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
      racer: "Car, go-kart, or auto-rickshaw racetrack, winding road, drift circuit, hill climb, rally, laps, turbo speedway.",
      platformer: "Side-view jumping game with horizontal ledges, platforms, obstacle courses, floor is lava, stairs, pits, gravity, Mario, Stumble Guys, or obby parkour style.",
      blaster: "Action shooter or cartoon battle arena with spaceships, tanks, lasers, water balloons, turrets, asteroids, or waves of enemies to blast (Fortnite, Brawl Stars, Free Fire style).",
      custom:
        "Any distinct game genre outside standard maze, racer, platformer, or shooter — including Detective / Hidden Object / Mystery / Escape Room, Puzzle / Matching / Match-3 / Block Blast / Memory / 2048 / Simon Says, Sports (cricket, gully cricket, kabaddi, kho kho, kite flying, basketball, soccer, football, penalty kick, badminton, archery, hockey, golf, bowling, carrom, snakes and ladders, snowboarding, skating), Music / Rhythm / Piano Tiles, Cozy Garden / Farm Harvest / Bakery / Cooking / Pizza or Cake Maker / Chai or Food Shop / Virtual Pet Care / Tycoon / Clicker / Claw Machine, Flappy Bird, Jetpack Flyer, Red Light Green Light, Pong, Brick Breaker / Breakout, Bubble Pop / Bubble Shooter / Marble Shooter, Pinball, Snake, Pac-Man / Pellet Chomper, Catching falling items, Fruit Slicing, Slingshot, Whack-a-Mole, Fishing, Endless Runner / Dino Jump / Temple Runner, City Delivery Chase (kid-friendly mini GTA), Block Builder, Creature Catcher, or Tower Defense.",
      quest:
        "Top-down corridor maze or labyrinth with walls (#), optional bonus coins (o), foes (x), Start (P), and Finish (F)."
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
          "Choose the best game engine for this drawing and player idea. ONLY pick a maze mode when the sketch clearly shows maze walls/corridors OR the player explicitly asks for a maze, labyrinth, or corridor escape. If the player names any other kind of game (detective, hidden object, puzzle, pong, snake, catch, flappy, sports, music, cooking, memory, etc.), ALWAYS choose 'custom'.",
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
          timeoutMs,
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
        // Permanent failover to backup key on 401/403 / API_KEY_INVALID / PERMISSION_DENIED
        if (slot === "primary" && isKeyAuthError(err) && switchToBackupIfAvailable("interaction_auth_error")) {
          return runInteractionWithFallback({
            input,
            systemInstruction,
            schema,
            primaryModel: CONFIG.BACKUP_MODELS[0],
            fallbackModels: CONFIG.BACKUP_MODELS.slice(1),
            thinkingLevel: "low",
            timeoutMs,
            store,
            previousInteractionId: null,
            promptCharCount
          });
        }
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

function buildLevelPrompts({ targetMode, userPrompt, hasImage, hasAudio }) {
  const genreGuidance = {
    racer: `Design a TOP-DOWN RACING TRACK on an 8-13 x 12-18 grid:
- Carve wide 2-to-3-tile continuous roads ('.') or an oval/loop circuit around interior '#' islands.
- Place 'o' as nitro boost pads along straights and 'x' as oil slicks/hazards on corners (never right on P).
- Keep 'F' far around the track from 'P' and set physics.laps to 2 (if looped) or 1 (point-to-point).`,
    platformer: `Design a SIDE-VIEW PLATFORMER on a ${hasImage ? "8-12 x 12-18" : "9-12 x 14-18"} grid:
- Build ${hasImage ? "staggered horizontal '#' floating ledges/platforms" : "at least 4 distinct staggered horizontal '#' floating ledges/platforms spanning left-to-right and multiple heights (so a run lasts a satisfying 15-25s rather than a tiny 3-step staircase)"} with 1-2 tile vertical gaps (max 3 tiles up, 4 tiles across) so a jumper can climb cleanly!
- Place 'P' standing directly on a solid '#' platform near bottom-left, 'F' on an upper-right ledge, 'o' stars along jumps, and 'x' patrol critters or hazards.
- IMPORTANT for obby / parkour / lava-floor / pit / water ideas: elevate '#' island ledges above the bottom row and place 'x' hazard tiles in the 1-tile basins along the bottom interior floor (row = rows - 2) between islands (at least 3 tiles away from 'P') so falling into the lava/pit hurts the player and rewards island-to-island jumping!`,
    blaster: `Design an OPEN ARENA SHOOTER on an 8-12 x 12-18 grid:
- Leave wide open space with scattered 1x2 or 2x2 '#' cover blocks, 4 to 7 'x' foes/targets matching the player's theme (e.g. UFOs, robots, squirrels, snowmen, tanks), 3 to 5 'o' pickups/boosts, 'P' at a safe edge, and 'F' goal/portal.
- Pick a matching theme (e.g. 'moss' or 'jungle' for backyard/treehouse/forest, 'coastal' for snow/beach, 'space' for sci-fi space) so non-space ideas feel true to their world.`,
    custom: `Design BOTH:
1. A valid fallback grid (# . o x P F) ${hasImage ? "faithful to the drawing" : "matching the theme"}, AND
2. A genuinely fun, custom 60fps ArcadeSDK JavaScript mini-game in customGame.code tailored to the player's ${hasImage ? "sketch, idea," : "idea"} and creative twist (e.g., Brick Breaker, Flappy Bird, Pong, Pinball, Dodgeball, Snake, Catcher, Cricket, Cozy Harvest, Bubble Pop, Temple Runner, City Pizza-Delivery Chase, etc.)${
      hasImage
        ? " using sdk.sketchEntities() so shapes from their drawing appear naturally in the game!"
        : " — CRITICAL: No sketch image was uploaded, so do NOT call sdk.sketchEntities() for walls and NEVER draw a perimeter tile-grid wall box around the playfield! Paint open roads, lanes, fields, courts, or cozy rooms directly in setup(sdk)!"
    }
- Use muted colors from sdk.palette (e.g. sdk.clear(sdk.palette?.bg || ...)), keep the background open after sdk.clear() so painted world backdrops shine through (never cover the canvas with a giant opaque rectangle), and draw the player with sdk.drawHero(x, y, size, angle) so hand-drawn hero cutouts shine automatically.
- Keep collectible/clue hitboxes generous (>= 28px; for flashlight/detective games, auto-collect revealed clues when close inside the beam), and give scooter/runner/chase games wide open lanes with generous obstacle spacing and at least 4-5 hits (or invulnerability grace).
- Store all mutable state inside sdk.state initialized cleanly in setup(sdk) (setup may be called again on Restart or backdrop load). For ALL timers, countdowns, and cooldowns, ALWAYS accumulate dt (e.g. s.timeLeft -= dt) — NEVER use Date.now(), performance.now(), setInterval, or setTimeout for gameplay clocks so Start Screen and Pause stay cleanly frozen.
- HUD & endings: in sdk.hud({ score, total, deaths }), OMIT timeLeftSec unless your game actively counts down a timer every tick and calls sdk.lose("Time's up!") at 0 (NEVER pass timeLeftSec: 0 in setup). When finite lives run out, ALWAYS call sdk.lose(reason) — NEVER call setup(sdk) inside tick() to silently wipe score/deaths.
- Spawn enemies/hazards at least 140px away from the player and include a 1.0s opening grace period so the player never takes an unfair instant death at start.
${ARCADE_SDK_SPEC}${
      hasImage
        ? ""
        : "\nREMINDER (no sketch uploaded): NEVER call sdk.sketchEntities().walls or wrap the canvas in grey tile border blocks — build an open, genre-authentic playfield directly!"
    }`,
    quest: `Classic top-down maze with winding '#' corridors, bonus 'o' coins, patrolling 'x' foes, 'P' start, and 'F' finish.`,
    treasure: `Treasure Lock maze where ALL 'o' coins are reachable before unlocking 'F'.`,
    chase: `Open-looped arena maze with multiple escape routes so 'x' chasers can be outmaneuvered.`,
    rush: `Brisk speedrun maze with 3-5 'o' time-bonus items along risk/reward shortcuts.`
  };

  const boxGuidance = hasImage
    ? `\nObject detection boxes (normalized 0-1000 as [ymin, xmin, ymax, xmax]):
- Return heroBox ONLY when the player drew an actual illustrated character, creature, stick figure, face, car, or spaceship doodle as the hero. If the start marker is just the plain letter 'P', a dot, or an arrow, return [].
- Return goalBox ONLY when the player drew an actual illustrated goal (flag, crown, star, castle, trophy). If the finish marker is just the plain letter 'F', return [].`
    : `\nNo image was provided: set heroBox to [] and goalBox to [].`;

  const inputContextNote = hasImage
    ? `You MUST understand BOTH:
1. Neat grid-paper drawings with explicit letters/symbols (#/shaded squares, o, x, P, F) — count cells faithfully so every wall, gap, coin, foe, P, and F stays in the right relative spot!
2. Rough freehand kid doodles on blank, lined, or digital sketchpad paper (tracks, platforms, spaceships, paddles, dragons, stick figures, flags).`
    : `No sketch photo was uploaded — design an original, super-fun layout and world directly from the player's text/voice idea without inventing references to paper lines.`;

  const systemInstruction = `You are Sketch-to-Play, a cheerful game designer turning children's hand-drawn paper sketches and game ideas into playable 2D games across ANY genre!

${inputContextNote}

Target Game Engine: "${targetMode}"
${genreGuidance[targetMode] || genreGuidance.quest}

Grid rules (ALWAYS required even in custom mode):
- Rectangular 7 to 16 rows x 10 to 18 cols using ONLY '#', '.', 'o', 'x', 'P', 'F' with a '#' outer border.
- Exactly ONE 'P' and ONE 'F', walkable path from 'P' to 'F', and keep 'x' at least 2 tiles away from 'P'.

Creative polish & safety rules:
- Creative twist: add one small playful twist that makes the player's idea even better while keeping their theme (e.g., "The coins are fireflies that light up the dark maze!"). Return it as one short, kid-friendly sentence in "twist".
- Famous game names: if the player names a famous game (like "mini GTA", "Temple Run", "Fortnite", "Mario", "Minecraft", "Pac-Man"), invent a 100% original kid-friendly game in that genre with brand-new names and characters — never copy trademarked titles or characters. Turn "shooting" into cartoon lasers or water balloons; turn a city crime idea into a fun pizza-delivery or scooter chase.
- Muted palette: return "palette" { bg, surface, accent, ink } with harmonious, low-saturation muted hex colors matching the theme and mood (e.g., muted noir for detective, earthy sage for jungle, dusty deep blue for space; avoid harsh neon; keep ink high-contrast against bg and surface).
- Write warm, simple English for kids ages 7-14.${boxGuidance}`;

  const promptText = [
    hasImage
      ? `Convert this hand-drawn sketch into a playable "${targetMode}" game.`
      : `Design a brand-new, playable "${targetMode}" game from the player's idea.`,
    userPrompt ? `Player's game idea: "${userPrompt.slice(0, CONFIG.MAX_PROMPT_CHARS)}"` : "",
    hasAudio
      ? "The player also attached a voice recording — listen and weave their theme, genre, collectibles, and hazards into the game."
      : "",
    `Set gameMode to "${targetMode}". Keep title <= 40 chars and story to 2 fun sentences.`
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
  // Only skip awaiting Decision 1 when the player explicitly picked a mode;
  // in auto mode (photo or text), await Decision 1 (~300ms) so calibrated routing and
  // < 0.75 confidence Neon escalation are always honored without contradiction.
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
    usedSchema = isCustom ? CUSTOM_ARCADE_SCHEMA : LEVEL_SCHEMA;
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

    // Honor calibrated gemini-decision-1 routing in auto mode (never contradict Decision 1 with local regexes);
    // only use keywordMode when Decision 1 fell back locally (backup key or transient timeout).
    const decisionCameFromModel = decision.source === "gemini-decision-1";
    targetMode = decisionCameFromModel
      ? decision.bestEngine || "quest"
      : keywordMode || decision.bestEngine || "quest";
    isCustom = targetMode === "custom";

    // Escalate to Gemini 4 Neon when sketch is complex OR Decision 1 confidence < 0.75 (only on primary key)
    escalateToNeon =
      activeKeySlot === "primary" &&
      (decision.complexityScore >= 1.5 || (decisionCameFromModel && decision.confidence < 0.75));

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
    usedSchema = isCustom ? CUSTOM_ARCADE_SCHEMA : LEVEL_SCHEMA;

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
    if (!check.ok) {
      console.warn(
        `[custom-arcade] attempt 1 failed (${check.reason}); self-healing${interactionId ? " via previous_interaction_id" : ""}`
      );
      try {
        const repairPrompt = interactionId
          ? `The customGame.code you just returned failed validation/smoke-testing with this exact error: "${check.reason}".
Fix ONLY customGame.code so it is clean plain JavaScript (NO markdown fences, NO eval/fetch/window.parent, ONLY documented ArcadeSDK methods like sdk.rect/sdk.circle/sdk.drawBlock3D/sdk.drawHero/sdk.sfx) defining BOTH function setup(sdk) and function tick(dt, input, sdk), between 40 and 14000 characters, drawing every frame with sdk.clear() and valid finite coordinates, and running cleanly on frame 0 with no instant hurt/lose/win. Keep all other JSON fields valid.`
          : `Fix this broken customGame.code which failed validation/smoke-testing with error "${check.reason}":\n${String(parsed?.customGame?.code || "").slice(0, 6000)}\nReturn complete valid JSON with fixed customGame.code defining BOTH function setup(sdk) and function tick(dt, input, sdk) using ONLY documented ArcadeSDK methods (no markdown fences, no eval/fetch/window.parent, no NaN coordinates, no frame-0 hurt/lose/win, draw each frame with sdk.clear()).`;
        const retryRes = await runInteractionWithFallback({
          input: repairPrompt,
          systemInstruction: usedSystemInstruction,
          schema: CUSTOM_ARCADE_SCHEMA,
          primaryModel: usedPrimaryModel,
          fallbackModels: usedFallbackModels,
          thinkingLevel: "low",
          timeoutMs: usedTimeoutMs,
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

  if (!isCustom) {
    parsed.gameMode = targetMode;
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
  const finalDecision = {
    ...decision,
    ...(explicitMode
      ? {
          bestEngine: explicitMode,
          confidence: 1.0,
          routerConfidence: decision?.confidence,
          ...(explicitOverrodeRouter ? { routerBestEngine: decision.bestEngine, modeOverride: true } : {})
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
    /\b(hard|harder|tougher|challenging|more\s+(?:foes?|enem\w+|monster\w+|hazard\w+|ufo\w+|shark\w+)|lava|trap)\b/i.test(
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
  const target =
    requestedMode === "easier" || requestedMode === "harder"
      ? requestedMode
      : cleanRequest
        ? inferredReqDifficulty || "balanced"
        : deaths >= 3 || !won
          ? "easier"
          : "harder";

  const rows = grid.length;
  const cols = grid[0]?.length || 0;
  const isCustom = gameMode === "custom" && Boolean(customGame?.code);
  const forbidSketchWalls = isCustom && !/\bsketchEntities\s*\(/.test(customGame?.code || "");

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
    isCustom
      ? `\n- Also return updatedCustomCode with complete setup(sdk) and tick(dt, input, sdk) JS applying the change (no markdown fences; store all state in sdk.state; use dt timers only — never setInterval/setTimeout/Date.now for game clocks; omit timeLeftSec in sdk.hud unless actively counting down a positive timer; call sdk.lose(reason) when finite lives run out instead of calling setup(sdk) inside tick()${
          forbidSketchWalls
            ? "; do NOT introduce sdk.sketchEntities().walls or a grey wall border — keep the open custom playfield"
            : ""
        }).\n${ARCADE_SDK_SPEC}`
      : ""
  }`;

  const taskLine = cleanRequest
    ? `Player's custom tweak request: "${cleanRequest}"
Apply this request directly in the grid, physics${isCustom ? ", custom code" : ""}, and theme (if relevant), while keeping the game fun, kid-safe, and solvable.${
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
${isCustom ? `Current customGame (${customGame.genreLabel}):\n${customGame.code}` : ""}

Player run stats:
- Won: ${won}
- Deaths/Hits: ${deaths}
- Time: ${timeSec}s
- Score/Collectibles: ${coins} of ${totalCoins}

${taskLine}`;

  const schema = isCustom ? ADAPT_CUSTOM_SCHEMA : ADAPT_SCHEMA;
  const timeoutMs = isCustom ? CONFIG.CUSTOM_GAME_TIMEOUT_MS : CONFIG.GEMINI_TIMEOUT_MS;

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
    fallbackModels: CONFIG.FALLBACK_MODELS,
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
  if (isCustom && parsed?.updatedCustomCode) {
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
    if (!check.ok) {
      try {
        const repairPrompt = interactionId
          ? `Your updatedCustomCode failed validation/smoke-testing: "${check.reason}". Fix ONLY updatedCustomCode so it is valid plain JavaScript (no markdown fences, no eval/fetch/window.parent, ONLY documented ArcadeSDK methods, no NaN coordinates, no frame-0 hurt/lose/win, draw each frame with sdk.clear()) defining function setup(sdk) and function tick(dt, input, sdk).`
          : `Fix this updatedCustomCode which failed validation/smoke-testing ("${check.reason}"):\n${String(parsed.updatedCustomCode || "").slice(0, 6000)}\nReturn valid JSON with fixed updatedCustomCode defining function setup(sdk) and function tick(dt, input, sdk) using ONLY documented ArcadeSDK methods (no NaN coordinates, no frame-0 hurt/lose/win, draw each frame).`;
        const retryRes = await runInteractionWithFallback({
          input: repairPrompt,
          systemInstruction,
          schema: ADAPT_CUSTOM_SCHEMA,
          primaryModel: CONFIG.PRIMARY_MODEL,
          fallbackModels: CONFIG.FALLBACK_MODELS,
          thinkingLevel: "low",
          timeoutMs,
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
          return runOnSlot("backup");
        }
      }
    }
    throw lastErr || new Error("All TTS models failed");
  };

  return runOnSlot(activeKeySlot);
}
