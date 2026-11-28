import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { getActiveKeySlot, isKeyAuthError, safeErrorMessage } from "./gemini.js";

// Enforce AI Studio API key only (never Vertex AI) per AGENTS.md
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const HERO_VIDEO_PATH = path.resolve(__dirname, "..", "public", "media", "hero.mp4");
const HERO_POSTER_PATH = path.resolve(__dirname, "..", "public", "media", "hero.jpg");
const WORLDS_DIR_PATH = path.resolve(__dirname, "..", "public", "media", "worlds");

const ART_PRIMARY_MODEL = "gemini-3.1-flash-lite-image";
const ART_FALLBACK_MODEL = "gemini-nano-banana-2.1";
const VIDEO_MODEL = "gemini-omni-1.2-flash";

const ART_TIMEOUT_MS = 20000;
const ART_PRIMARY_BUDGET_MS = 12500;
const ART_MAX_BYTES = 260 * 1024; // ~250 KB soft target
const ART_CACHE_MAX = 40;
const ART_CACHE_MAX_BYTES = 12 * 1024 * 1024; // 12 MB cap to keep RAM tight
const SKETCH_REF_MAX_BYTES = 2 * 1024 * 1024;

const TRAILER_HOURLY_CAP = 20;
const TRAILER_HOUR_MS = 60 * 60 * 1000;
const TRAILER_VISITOR_LOCK_MS = 2 * 60 * 1000;
const TRAILER_POLL_TIMEOUT_MS = 12000;
const TRAILER_CREATE_TIMEOUT_MS = 18000;
const TRAILER_VIDEO_CACHE_MAX = 3;
const TRAILER_VIDEO_CACHE_TTL_MS = 5 * 60 * 1000;
const TRAILER_VIDEO_MAX_BYTES = 15 * 1024 * 1024;

const SAFE_ID_RE = /^[A-Za-z0-9_.:-]{4,180}$/;

const artCache = new Map();
let artCacheBytes = 0;
const artInFlight = new Map();
// Read-through byte cache purely to accelerate browser <video> Range scrubbing on the same instance.
// Polling and video fetching remain 100% stateless across Cloud Run instances on cache miss.
const trailerVideoCache = new Map();

// Guard rails for trailer generation (not a job map — polling is 100% stateless via Gemini ID)
const trailerHourTimestamps = [];
const trailerVisitorLocks = new Map();

let clientFactoryOverride = null;
let primaryKeyAuthFailed = false;
let staticMediaCache = null;

function getStaticMediaSnapshot() {
  if (staticMediaCache) return staticMediaCache;
  let staticWorlds = 0;
  try {
    if (fs.existsSync(WORLDS_DIR_PATH)) {
      staticWorlds = fs.readdirSync(WORLDS_DIR_PATH).filter(f => /\.(jpe?g|webp|png)$/i.test(f)).length;
    }
  } catch {
    staticWorlds = 0;
  }
  staticMediaCache = {
    heroVideo: fs.existsSync(HERO_VIDEO_PATH),
    heroPoster: fs.existsSync(HERO_POSTER_PATH),
    staticWorlds
  };
  return staticMediaCache;
}

export function __setMediaClientFactoryForTest(fn) {
  clientFactoryOverride = typeof fn === "function" ? fn : null;
}

export function __resetMediaStateForTest() {
  artCache.clear();
  artCacheBytes = 0;
  artInFlight.clear();
  trailerVideoCache.clear();
  trailerHourTimestamps.length = 0;
  trailerVisitorLocks.clear();
  primaryKeyAuthFailed = false;
  staticMediaCache = null;
}

function isMockMode() {
  const v = String(process.env.MEDIA_MOCK || "").trim().toLowerCase();
  return v === "1" || v === "true";
}

function getPrimaryKey() {
  return (process.env.GEMINI_API_KEY || "").trim();
}

function canUseLiveMedia() {
  if (isMockMode()) return true;
  if (primaryKeyAuthFailed || getActiveKeySlot() === "backup") return false;
  return Boolean(getPrimaryKey());
}

function getMediaClient(apiVersion = "v1beta") {
  const apiKey = getPrimaryKey();
  if (!apiKey) {
    throw new Error("Primary GEMINI_API_KEY is missing");
  }
  if (clientFactoryOverride) {
    return clientFactoryOverride({ apiKey, apiVersion });
  }
  return new GoogleGenAI({ apiKey, apiVersion });
}

function withTimeout(promise, ms, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function cleanText(val, maxLen = 140) {
  return String(val || "")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLen);
}

function cleanHex(val) {
  const s = String(val || "").trim().toLowerCase();
  return /^#[0-9a-f]{3,8}$/.test(s) ? s : "";
}

function normalizePalette(raw) {
  if (!raw || typeof raw !== "object") return null;
  const bg = cleanHex(raw.bg);
  const surface = cleanHex(raw.surface);
  const accent = cleanHex(raw.accent);
  const ink = cleanHex(raw.ink);
  if (!bg && !surface && !accent && !ink) return null;
  return { bg, surface, accent, ink };
}

function parseImageDataUrl(dataUrl, maxBytes = SKETCH_REF_MAX_BYTES) {
  if (!dataUrl || typeof dataUrl !== "string") return null;
  const match = dataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=\s]+)$/i);
  if (!match) return null;
  const rawMime = match[1].toLowerCase();
  const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
  const b64 = match[2].replace(/\s+/g, "");
  const approxBytes = Math.floor((b64.length * 3) / 4);
  if (approxBytes <= 0 || approxBytes > maxBytes) return null;
  return { mimeType, base64: b64 };
}

const THEME_PALETTES = {
  pastel: { bg: "#ece6f7", mid: "#dfd7ef", accent: "#c5b5e3", glow: "#f7f1e3", dark: false },
  terracotta: { bg: "#efe2da", mid: "#e2cbc0", accent: "#c99684", glow: "#f6ebe1", dark: false },
  moss: { bg: "#e2ece5", mid: "#cddfd3", accent: "#8fb39d", glow: "#f1f6ef", dark: false },
  coastal: { bg: "#e0ebf2", mid: "#c8dde9", accent: "#7fa7be", glow: "#eef5f9", dark: false },
  lantern: { bg: "#272436", mid: "#353149", accent: "#b89f78", glow: "#5e5478", dark: true },
  space: { bg: "#1f273c", mid: "#2b3652", accent: "#7b93bd", glow: "#495b85", dark: true },
  galaxy: { bg: "#22243d", mid: "#303357", accent: "#8e82be", glow: "#545184", dark: true },
  jungle: { bg: "#dde9df", mid: "#c4d8c8", accent: "#7c9e82", glow: "#eef4ea", dark: false },
  forest: { bg: "#dce7dd", mid: "#c2d6c5", accent: "#75977c", glow: "#edf4eb", dark: false },
  meadow: { bg: "#e6efe4", mid: "#d1e2ce", accent: "#8eb08c", glow: "#f5f8f0", dark: false },
  ocean: { bg: "#dcebf0", mid: "#c0dbe5", accent: "#6d9eb2", glow: "#eef7fa", dark: false },
  castle: { bg: "#e5e1ec", mid: "#d1cadc", accent: "#8d82a6", glow: "#f2eef6", dark: false },
  candy: { bg: "#f4e6ef", mid: "#ebd4e3", accent: "#c996b5", glow: "#fbf2f7", dark: false },
  lava: { bg: "#38282c", mid: "#4d3538", accent: "#bd7463", glow: "#6f4a4b", dark: true },
  detective: { bg: "#262834", mid: "#343748", accent: "#b79d76", glow: "#4f5368", dark: true },
  noir: { bg: "#232530", mid: "#313444", accent: "#9e97ad", glow: "#4a4d62", dark: true },
  desert: { bg: "#f2e7d8", mid: "#e5d3bc", accent: "#c79e72", glow: "#faf2e6", dark: false },
  sunset: { bg: "#f0dfd8", mid: "#e3c8c2", accent: "#c98b88", glow: "#faf0e6", dark: false },
  snow: { bg: "#e6eef4", mid: "#d3e1ec", accent: "#8da9c2", glow: "#f6fafd", dark: false },
  winter: { bg: "#e2ebf3", mid: "#cddce9", accent: "#82a1be", glow: "#f4f8fc", dark: false }
};

function hexLuminance(hex) {
  if (typeof hex !== "string") return null;
  const s = hex.trim().replace(/^#/, "");
  let r, g, b;
  if (s.length === 3 && /^[0-9a-fA-F]{3}$/.test(s)) {
    r = parseInt(s[0] + s[0], 16);
    g = parseInt(s[1] + s[1], 16);
    b = parseInt(s[2] + s[2], 16);
  } else if (s.length >= 6 && /^[0-9a-fA-F]{6}/.test(s)) {
    r = parseInt(s.slice(0, 2), 16);
    g = parseInt(s.slice(2, 4), 16);
    b = parseInt(s.slice(4, 6), 16);
  } else {
    return null;
  }
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

const THEME_ALIASES = {
  ice: "snow",
  icy: "snow",
  frost: "snow",
  arctic: "snow",
  glacier: "snow",
  volcano: "lava",
  volcanic: "lava",
  magma: "lava",
  fire: "lava",
  underwater: "ocean",
  sea: "ocean",
  reef: "coastal",
  coral: "coastal",
  beach: "coastal",
  lagoon: "coastal",
  pirate: "coastal",
  spooky: "lantern",
  haunted: "lantern",
  midnight: "lantern",
  mystery: "detective",
  garden: "meadow",
  orchard: "meadow",
  farm: "meadow",
  park: "meadow",
  spring: "meadow",
  sports: "meadow",
  stadium: "meadow",
  glade: "forest",
  autumn: "terracotta",
  canyon: "terracotta",
  sand: "desert",
  pyramid: "desert",
  nebula: "space",
  cosmic: "galaxy",
  cyber: "galaxy",
  neon: "galaxy",
  astro: "space",
  fairy: "pastel",
  magic: "pastel",
  wizard: "pastel",
  potion: "pastel",
  enchanted: "pastel",
  crystal: "snow",
  kingdom: "castle",
  sweet: "candy",
  bakery: "candy"
};

function canonicalizeTheme(theme) {
  const raw = String(theme || "pastel").toLowerCase().trim();
  return THEME_ALIASES[raw] || raw || "pastel";
}

function isDarkMood(theme, palette, gameMode, textHint = "") {
  const lum = hexLuminance(palette?.bg);
  if (lum !== null) return lum < 0.36;
  if (/\b(detective|mystery|clue|noir|sleuth|midnight|spooky|haunted|nebula|galaxy)\b/i.test(textHint)) {
    return true;
  }
  const fallback = THEME_PALETTES[canonicalizeTheme(theme)];
  if (fallback) return Boolean(fallback.dark);
  return gameMode === "blaster";
}

const THEME_SCENE_HINTS = {
  pastel: "cozy dreamy lavender storybook garden with soft rounded stone arches and pastel blossoms along the outer rim",
  terracotta: "warm sunlit terracotta canyon mesas, dusty peach hills, and cream clouds tucked along the far edges",
  lava: "soft muted twilight volcanic ridges, gentle ember-tinted clouds, and warm basalt silhouettes framing the outer corners",
  moss: "soft rolling sage-green meadow hills, botanical watercolor leaves, and fluffy morning clouds framing the outer edges",
  jungle: "lush muted tropical botanical leaves, gentle mossy vines, and dappled sunlight framing the outer corners",
  forest: "peaceful misty pine and oak treetops with dappled watercolor sunlight framing the outer edges",
  meadow: "airy sunlit meadow hills, wildflowers, and puffy cream clouds framing the outer rim",
  coastal: "gentle sea-glass coastal mist, soft coral silhouettes, and delicate rising pearl bubbles tucked around the outer corners",
  ocean: "gentle underwater sea-glass glow with swaying muted teal kelp, soft coral silhouettes, and pearl bubbles along the outer corners",
  space: "soft dusty deep-indigo space nebula clouds, tiny warm stars, and a faint ringed pastel planet tucked near the outer corners",
  galaxy: "dreamy muted indigo-violet cosmic nebula clouds and delicate twinkling stars framing the outer perimeter",
  lantern: "cozy muted storybook noir parlor arches, soft bookshelves, and warm golden lantern glow around the outer edges",
  detective: "cozy muted storybook detective study with arched bookshelves and warm soft lamp light framing the outer edges",
  noir: "atmospheric muted twilight city rooftops, soft rain-mist, and gentle warm streetlamp glow along the far edges",
  castle: "dreamy distant storybook stone castle towers, fluttering pennants, and soft lavender clouds along the outer rim",
  candy: "whimsical pastel rose cotton-candy clouds and distant fairytale confectionery spires along the outer edges",
  desert: "warm sunlit sandstone dunes, distant soft mesas, and calm pale-apricot sky framing the outer perimeter",
  sunset: "soft peach and dusty-rose twilight clouds with distant calm horizon silhouettes along the outer edges",
  snow: "serene pale winter alpine pines, soft snowdrifts, and delicate drifting snowflakes framing the outer corners",
  winter: "cozy frosted pastel winter hills, distant snow-dusted firs, and soft sparkling sky mist around the outer rim"
};

function inferCustomWorldMood(title, story, twist) {
  const text = `${title || ""} ${story || ""} ${twist || ""}`.toLowerCase();
  if (/\b(detective|mystery|clue|noir|sleuth|house|mansion|room)\b/.test(text)) {
    return THEME_SCENE_HINTS.detective;
  }
  if (/\b(lava|volcano|magma|ember|inferno)\b/.test(text)) {
    return THEME_SCENE_HINTS.lava;
  }
  if (/\b(snow|winter|ice|icy|arctic|sled|frost)\b/.test(text)) {
    return THEME_SCENE_HINTS.snow;
  }
  if (/\b(castle|knight|kingdom|dungeon|tower|princess)\b/.test(text)) {
    return THEME_SCENE_HINTS.castle;
  }
  if (/\b(dragon|flappy|sky|cloud|fly|bird|wings|glide)\b/.test(text)) {
    return "dreamy high-altitude pastel clouds, soft sunlit mist, and distant storybook spire silhouettes along the outer edges";
  }
  if (/\b(soccer|football|basketball|tennis|hockey|baseball|stadium|pitch|goalie|shootout|skate|golf)\b/.test(text)) {
    return "sunny pastel neighborhood sports park and stadium pennants with fluffy clouds tucked along the outer edges";
  }
  if (/\b(music|rhythm|beat|piano|guitar|concert|dance|band|melody|disco|sing)\b/.test(text)) {
    return "dreamy pastel storybook theater curtains, gentle warm stage mist, and soft sparkling light motes around the outer corners";
  }
  if (/\b(pirate|island|cove|harbor|lagoon|sailboat)\b/.test(text)) {
    return "gentle painted tropical lagoon palms, misty sea-glass horizon, and soft sandy coves framing the outer perimeter";
  }
  if (/\b(wizard|witch|potion|spell|alchemy|unicorn|enchanted|fairy)\b/.test(text)) {
    return "whimsical enchanted storybook arches, soft drifting lavender stardust, and cozy glowing sparkles along the outer edges";
  }
  if (/\b(ocean|sea|reef|fish|underwater|submarine|coral|pearl|shark)\b/.test(text)) {
    return THEME_SCENE_HINTS.ocean;
  }
  if (/\b(space|star|planet|rocket|alien|galaxy|comet|astro)\b/.test(text)) {
    return THEME_SCENE_HINTS.space;
  }
  if (/\b(robot|mech|factory|workshop|lab|circuit|gadget|cyber)\b/.test(text)) {
    return "cozy pastel inventor workshop shelves, soft drifting watercolor gears, and calm misty sky framing the outer corners";
  }
  if (/\b(desert|canyon|egypt|pyramid|dune|cactus|sunstone)\b/.test(text)) {
    return THEME_SCENE_HINTS.desert;
  }
  if (/\b(city|street|pizza|scooter|town|rooftop|delivery)\b/.test(text)) {
    return "charming pastel storybook town rooftops, soft distant streetlamps, and fluffy clouds framing the outer edges";
  }
  if (/\b(race|car|drift|track|speed|turbo|rally|road)\b/.test(text)) {
    return "scenic countryside speedway vista with soft distant hills and clouds around the outer rim";
  }
  if (/\b(jungle|forest|dino|garden|fruit|farm|meadow|tree|pond)\b/.test(text)) {
    return "cozy painted botanical leaves, gentle rolling hills, and warm dappled sunlight around the outer edges";
  }
  if (/\b(candy|sweet|bakery|cake|cookie|ice\s*cream|sugar|boba)\b/.test(text)) {
    return "whimsical pastel confectionery hills and fluffy cotton-candy clouds framing the outer rim";
  }
  return "whimsical storybook miniature game world with soft atmospheric scenery framing the outer edges";
}

function buildMockBackdropDataUrl({ theme = "pastel", palette = null, gameMode = "quest", title = "", story = "", twist = "" } = {}) {
  const fallback = THEME_PALETTES[canonicalizeTheme(theme)] || THEME_PALETTES.pastel;
  const bg = palette?.bg || fallback.bg;
  const mid = palette?.surface || fallback.mid;
  const accent = palette?.accent || fallback.accent;
  const isNight = isDarkMood(theme, palette, gameMode, `${title} ${story} ${twist}`);
  const glow = isNight ? "#5a557c" : fallback.glow;
  const stars = isNight
    ? [
        `<circle cx="66" cy="58" r="2.2" fill="#fff7dc" fill-opacity="0.72"/>`,
        `<circle cx="118" cy="112" r="1.6" fill="#fff7dc" fill-opacity="0.58"/>`,
        `<circle cx="564" cy="64" r="2.4" fill="#fff7dc" fill-opacity="0.75"/>`,
        `<circle cx="516" cy="118" r="1.5" fill="#fff7dc" fill-opacity="0.55"/>`,
        `<circle cx="592" cy="186" r="1.8" fill="#fff7dc" fill-opacity="0.52"/>`,
        `<circle cx="52" cy="196" r="1.7" fill="#fff7dc" fill-opacity="0.5"/>`
      ].join("")
    : [
        `<circle cx="76" cy="148" r="3" fill="${glow}" fill-opacity="0.72"/>`,
        `<circle cx="574" cy="158" r="3.5" fill="${glow}" fill-opacity="0.68"/>`,
        `<circle cx="520" cy="54" r="2.5" fill="${glow}" fill-opacity="0.62"/>`
      ].join("");

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360">`,
    `<defs>`,
    `<linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">`,
    `<stop offset="0%" stop-color="${bg}"/>`,
    `<stop offset="65%" stop-color="${mid}"/>`,
    `<stop offset="100%" stop-color="${bg}"/>`,
    `</linearGradient>`,
    `<radialGradient id="halo" cx="50%" cy="46%" r="54%">`,
    `<stop offset="0%" stop-color="${glow}" stop-opacity="${isNight ? "0.42" : "0.65"}"/>`,
    `<stop offset="100%" stop-color="${bg}" stop-opacity="0"/>`,
    `</radialGradient>`,
    `</defs>`,
    `<rect width="640" height="360" fill="url(#sky)"/>`,
    `<rect width="640" height="360" fill="url(#halo)"/>`,
    `<ellipse cx="90" cy="70" rx="120" ry="52" fill="${accent}" fill-opacity="0.18"/>`,
    `<ellipse cx="560" cy="82" rx="130" ry="58" fill="${accent}" fill-opacity="0.16"/>`,
    `<path d="M0 300 Q120 265 250 296 T510 292 T640 278 L640 360 L0 360 Z" fill="${accent}" fill-opacity="0.22"/>`,
    `<path d="M0 326 Q180 302 360 324 T640 314 L640 360 L0 360 Z" fill="${accent}" fill-opacity="0.30"/>`,
    stars,
    `</svg>`
  ].join("");
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}

function inferSpecificThemeRefinement(canonicalTheme, title, story, twist) {
  const text = `${title || ""} ${story || ""} ${twist || ""}`.toLowerCase();
  if (!text.trim()) return null;
  // Because CONFIG.ALLOWED_THEMES maps snow/winter/ice onto "coastal", desert/sunset onto
  // "terracotta", and specialized genres onto coarse buckets, honor unmistakable world cues
  // so Coach's "icy snow track" paints snowy pines instead of underwater coral & bubbles.
  if (/\b(snow|winter|ice|icy|arctic|sled|frost|snowmobile|blizzard|glacier|penguin)\b/.test(text)) {
    return THEME_SCENE_HINTS.snow;
  }
  if (canonicalTheme === "terracotta" && /\b(desert|pyramid|dune|cactus|egypt|oasis)\b/.test(text)) {
    return THEME_SCENE_HINTS.desert;
  }
  if (canonicalTheme === "terracotta" && /\b(sunset|twilight|dusk|golden\s*hour)\b/.test(text)) {
    return THEME_SCENE_HINTS.sunset;
  }
  if (
    (canonicalTheme === "lantern" || canonicalTheme === "pastel") &&
    /\b(detective|mystery|clue|noir|sleuth|manor|mansion)\b/.test(text)
  ) {
    return THEME_SCENE_HINTS.detective;
  }
  if ((canonicalTheme === "coastal" || canonicalTheme === "ocean") && /\b(pirate|lagoon|island|cove|harbor|sailboat)\b/.test(text)) {
    return "gentle painted tropical lagoon palms, misty sea-glass horizon, and soft sandy coves framing the outer perimeter";
  }
  if (canonicalTheme === "moss" && /\b(forest|pine|woods|treehouse|timber)\b/.test(text)) {
    return THEME_SCENE_HINTS.forest;
  }
  if (/\b(soccer|football|basketball|tennis|hockey|baseball|stadium|pitch|goalie|shootout|skate|golf)\b/.test(text)) {
    return "sunny pastel neighborhood sports park and stadium pennants with fluffy clouds tucked along the outer edges";
  }
  if (/\b(music|rhythm|beat|piano|guitar|concert|dance|band|melody|disco)\b/.test(text)) {
    return "dreamy pastel storybook theater curtains, gentle warm stage mist, and soft sparkling light motes around the outer corners";
  }
  if (/\b(robot|mech|factory|workshop|circuit|gadget)\b/.test(text)) {
    return "cozy pastel inventor workshop shelves, soft drifting watercolor gears, and calm misty sky framing the outer corners";
  }
  return null;
}

function resolveThemeSceneHint({ theme, title, story, twist, gameMode }) {
  const modeHints = {
    racer: "scenic speedway vista seen gently around the far edges",
    platformer: "dreamy drifting clouds and distant layered hills along the outer rim",
    blaster: "soft dusty deep-space nebula glow and tiny distant stars around the edges",
    custom: "whimsical storybook miniature game world framing the edges",
    quest: "cozy magical garden courtyard and soft stone arches along the far perimeter",
    treasure: "enchanted storybook ruins and soft glowing fireflies near the edges",
    chase: "twilight misty forest clearing framed softly around the border",
    rush: "breezy sunlit meadow hills and pastel clouds around the edges"
  };
  const canonicalTheme = canonicalizeTheme(theme);
  const specificThemeHint =
    canonicalTheme && canonicalTheme !== "pastel" ? THEME_SCENE_HINTS[canonicalTheme] : null;
  if (gameMode === "custom") {
    const customHint = inferCustomWorldMood(title, story, twist);
    if (customHint !== "whimsical storybook miniature game world with soft atmospheric scenery framing the outer edges") {
      return customHint;
    }
    return specificThemeHint || customHint;
  }
  const refined = inferSpecificThemeRefinement(canonicalTheme, title, story, twist);
  if (refined) return refined;
  if (specificThemeHint) return specificThemeHint;
  // Even on built-in modes with default "pastel" theme, honor strong world cues in title/story
  // (e.g., a backyard water-balloon blaster or icy sled racer)
  const inferred = inferCustomWorldMood(title, story, twist);
  if (inferred !== "whimsical storybook miniature game world with soft atmospheric scenery framing the outer edges") {
    return inferred;
  }
  return modeHints[gameMode] || modeHints.quest;
}

function buildArtPrompt({ title, story, theme, gameMode, palette, twist, hasSketch }) {
  const worldMood = resolveThemeSceneHint({ theme, title, story, twist, gameMode });
  const darkWorld = isDarkMood(theme, palette, gameMode, `${title} ${story} ${twist}`);
  const paletteDesc = palette
    ? `Harmonize with these muted colors: background ${palette.bg || "soft neutral"}, surface ${palette.surface || "soft tint"}, accent ${palette.accent || "muted pastel"}.`
    : `Theme mood: ${theme || "pastel"}.`;
  const centerRule = darkWorld
    ? "- Keep the entire middle 70% a deep, calm, misty twilight tone with very low contrast so bright game tiles and sprites drawn on top pop cleanly."
    : "- Keep the entire middle 70% very calm, airy, hazy, and low-contrast pale pastel so a game board drawn on top stays crisp and easy to read.";
  const lightingRule = darkWorld
    ? "- Muted twilight / nocturnal storybook palette (soft dusky indigo, slate, warm lantern amber highlights), gentle diffused glow, no harsh glare or black outlines."
    : "- Muted, low-saturation harmonious colors (like cozy indie picture-book art), soft diffused lighting, no harsh black outlines.";

  const lines = [
    "Paint a soft, muted, low-contrast gouache and watercolor storybook background illustration for a children's 2D browser game.",
    `World concept: "${title || "Dreamy Sketch World"}" — ${story || "A cozy whimsical adventure."} ${twist ? `Creative detail: ${twist}.` : ""}`.trim(),
    `Environment: ${worldMood}. ${paletteDesc}`,
    "Composition rules (strict):",
    centerRule,
    "- Place gentle painterly scenery, soft clouds, foliage, hills, or atmospheric mist only around the outer edges and corners.",
    lightingRule,
    "- Strictly NO text, NO letters, NO numbers, NO logos, NO UI boxes, NO grid lines, and NO characters or busy objects in the center.",
    "- Kid-friendly, warm, peaceful, and charming."
  ];
  if (hasSketch) {
    lines.push(
      "- Loosely echo the playful storybook vibe and shapes from the attached kid's drawing as soft background scenery, without drawing grid lines, stick letters, or dark pencil marks."
    );
  }
  return lines.join("\n");
}

function extractOutputImage(interaction) {
  if (interaction?.output_image?.data) {
    return {
      data: interaction.output_image.data,
      mimeType: interaction.output_image.mime_type || "image/jpeg"
    };
  }
  const steps = interaction?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i]?.type === "model_output" && Array.isArray(steps[i].content)) {
      for (let j = steps[i].content.length - 1; j >= 0; j--) {
        const part = steps[i].content[j];
        if (part?.type === "image" && part.data) {
          return {
            data: part.data,
            mimeType: part.mime_type || "image/jpeg"
          };
        }
      }
    }
  }
  return null;
}

function extractOutputVideo(interaction) {
  if (interaction?.output_video?.data || interaction?.output_video?.uri) {
    return {
      data: interaction.output_video.data || null,
      uri: interaction.output_video.uri || null,
      mimeType: interaction.output_video.mime_type || "video/mp4"
    };
  }
  const steps = interaction?.steps || [];
  for (let i = steps.length - 1; i >= 0; i--) {
    if (steps[i]?.type === "model_output" && Array.isArray(steps[i].content)) {
      for (let j = steps[i].content.length - 1; j >= 0; j--) {
        const part = steps[i].content[j];
        if (part?.type === "video" && (part.data || part.uri)) {
          return {
            data: part.data || null,
            uri: part.uri || null,
            mimeType: part.mime_type || "video/mp4"
          };
        }
      }
    }
  }
  return null;
}

function cacheArtSet(key, value) {
  const sizeBytes = typeof value?.imageDataUrl === "string" ? value.imageDataUrl.length : 0;
  const prev = artCache.get(key);
  if (prev) {
    artCacheBytes = Math.max(0, artCacheBytes - (prev.sizeBytes || 0));
    artCache.delete(key);
  }
  while (
    artCache.size >= ART_CACHE_MAX ||
    (artCache.size > 0 && artCacheBytes + sizeBytes > ART_CACHE_MAX_BYTES)
  ) {
    const oldestKey = artCache.keys().next().value;
    if (oldestKey === undefined) break;
    const oldestVal = artCache.get(oldestKey);
    artCacheBytes = Math.max(0, artCacheBytes - (oldestVal?.sizeBytes || 0));
    artCache.delete(oldestKey);
  }
  artCache.set(key, { ...value, sizeBytes });
  artCacheBytes += sizeBytes;
}

function cacheArtGet(key) {
  const hit = artCache.get(key);
  if (!hit) return null;
  artCache.delete(key);
  artCache.set(key, hit);
  return hit;
}

async function generateArtImage({ title, story, theme, gameMode, palette, twist, sketchRef }) {
  const t0 = Date.now();

  if (isMockMode()) {
    return {
      imageDataUrl: buildMockBackdropDataUrl({ theme, palette, gameMode, title, story, twist }),
      model: "media-mock",
      ms: Date.now() - t0
    };
  }

  if (!canUseLiveMedia()) {
    return { imageDataUrl: null, model: null, ms: Date.now() - t0 };
  }

  const prompt = buildArtPrompt({
    title,
    story,
    theme,
    gameMode,
    palette,
    twist,
    hasSketch: Boolean(sketchRef)
  });

  const input = sketchRef
    ? [
        { type: "text", text: prompt },
        { type: "image", mime_type: sketchRef.mimeType, data: sketchRef.base64 }
      ]
    : prompt;

  const client = getMediaClient("v1beta");
  const models = [
    { name: ART_PRIMARY_MODEL, size: "512" },
    { name: ART_FALLBACK_MODEL, size: "1K" }
  ];

  const deadline = t0 + ART_TIMEOUT_MS;

  for (let i = 0; i < models.length; i++) {
    const { name: model, size } = models[i];
    const remaining = deadline - Date.now();
    if (remaining < 1500) break;
    const budget = i === 0 ? Math.min(remaining, ART_PRIMARY_BUDGET_MS) : remaining;

    try {
      const interaction = await withTimeout(
        client.interactions.create({
          model,
          input,
          response_format: {
            type: "image",
            mime_type: "image/jpeg",
            aspect_ratio: "16:9",
            image_size: size
          },
          store: false
        }),
        budget,
        `MediaArt(${model})`
      );

      const img = extractOutputImage(interaction);
      if (!img?.data) {
        throw new Error(`No image returned by ${model}`);
      }
      const byteLen = Math.floor((img.data.length * 3) / 4);
      const ms = Date.now() - t0;
      const mimeType = img.mimeType || "image/jpeg";
      const imageDataUrl = `data:${mimeType};base64,${img.data}`;

      console.log(
        JSON.stringify({
          severity: "INFO",
          event: "media_art",
          model,
          bytes: byteLen,
          overTarget: byteLen > ART_MAX_BYTES,
          ms
        })
      );

      return { imageDataUrl, model, ms };
    } catch (err) {
      if (isKeyAuthError(err)) {
        primaryKeyAuthFailed = true;
      }
      console.warn(
        JSON.stringify({
          severity: "WARNING",
          event: "media_art_attempt_failed",
          model,
          ms: Date.now() - t0,
          error: safeErrorMessage(err)
        })
      );
      if (primaryKeyAuthFailed) break;
    }
  }

  return { imageDataUrl: null, model: null, ms: Date.now() - t0 };
}

function pruneTrailerGuards(now) {
  while (trailerHourTimestamps.length > 0 && now - trailerHourTimestamps[0] > TRAILER_HOUR_MS) {
    trailerHourTimestamps.shift();
  }
  for (const [ip, ts] of trailerVisitorLocks.entries()) {
    if (now - ts > TRAILER_VISITOR_LOCK_MS) {
      trailerVisitorLocks.delete(ip);
    }
  }
}

function getVisitorIp(req) {
  // Cloud Run sits behind Google's proxy without Express trust-proxy enabled;
  // read the leftmost X-Forwarded-For client address so visitors don't collide on one lock.
  const rawXff = req.headers?.["x-forwarded-for"];
  const xff = Array.isArray(rawXff) ? rawXff[0] : rawXff;
  if (typeof xff === "string" && xff.trim()) {
    const first = xff.split(",")[0].trim().replace(/[^0-9a-fA-F:.,_-]/g, "").slice(0, 64);
    if (first) return first;
  }
  return String(req.ip || req.socket?.remoteAddress || "local").slice(0, 64);
}

function buildTrailerPrompt({ title, story, theme, gameMode, palette, twist, hasArt }) {
  const worldMood = resolveThemeSceneHint({ theme, title, story, twist, gameMode });
  const paletteDesc = palette
    ? `Harmonize with muted colors (background ${palette.bg || "soft neutral"}, accent ${palette.accent || "muted pastel"}).`
    : "";
  return [
    "Create a charming 5-second looping mini-trailer in a single unbroken continuous shot with no scene cuts.",
    `Game world: "${title || "Sketch Adventure"}" (${gameMode || "arcade"}, ${theme || "pastel"} mood). ${story || ""} ${twist ? `Special twist: ${twist}.` : ""}`.trim(),
    hasArt
      ? "Bring this painted game world gently to life with soft drifting light particles, subtle camera glide, and cozy storybook motion."
      : `A softly painted watercolor miniature game world (${worldMood}) gently coming alive with drifting sparkles and a smooth subtle camera glide. ${paletteDesc}`.trim(),
    "Muted low-saturation storybook colors, peaceful magical atmosphere, kid-friendly. Strictly NO text, NO letters, NO logos, and NO dialogue."
  ].join(" ");
}

function isValidInteractionId(id) {
  return typeof id === "string" && SAFE_ID_RE.test(id);
}

function getCachedTrailerVideo(id) {
  const hit = trailerVideoCache.get(id);
  if (!hit) return null;
  if (Date.now() - hit.ts > TRAILER_VIDEO_CACHE_TTL_MS) {
    trailerVideoCache.delete(id);
    return null;
  }
  trailerVideoCache.delete(id);
  trailerVideoCache.set(id, hit);
  return hit;
}

function setCachedTrailerVideo(id, buf, contentType) {
  if (!buf || buf.length === 0 || buf.length > TRAILER_VIDEO_MAX_BYTES) return;
  if (trailerVideoCache.size >= TRAILER_VIDEO_CACHE_MAX) {
    const oldest = trailerVideoCache.keys().next().value;
    if (oldest !== undefined) trailerVideoCache.delete(oldest);
  }
  trailerVideoCache.set(id, { buf, contentType, ts: Date.now() });
}

async function fetchVideoBytesFromUri(uri) {
  if (!uri || typeof uri !== "string") return null;
  const apiKey = getPrimaryKey();
  if (!apiKey) return null;

  let downloadUrl = null;
  const fileMatch = uri.match(/files\/([A-Za-z0-9_-]+)/);
  if (fileMatch) {
    downloadUrl = `https://generativelanguage.googleapis.com/v1beta/files/${encodeURIComponent(fileMatch[1])}:download?alt=media`;
  } else if (/^https:\/\/generativelanguage\.googleapis\.com\//i.test(uri)) {
    downloadUrl = uri.includes("alt=media")
      ? uri
      : `${uri}${uri.includes("?") ? "&" : "?"}alt=media`;
  } else {
    return null;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TRAILER_POLL_TIMEOUT_MS);
  try {
    const resp = await fetch(downloadUrl, {
      method: "GET",
      headers: { "x-goog-api-key": apiKey },
      signal: controller.signal
    });
    if (!resp.ok) {
      if (resp.status === 401 || resp.status === 403) {
        primaryKeyAuthFailed = true;
      }
      return null;
    }
    const contentLen = Number(resp.headers.get("content-length") || 0);
    if (contentLen > TRAILER_VIDEO_MAX_BYTES) return null;
    const arrBuf = await resp.arrayBuffer();
    if (!arrBuf || arrBuf.byteLength === 0 || arrBuf.byteLength > TRAILER_VIDEO_MAX_BYTES) {
      return null;
    }
    return Buffer.from(arrBuf);
  } finally {
    clearTimeout(timer);
  }
}

export function registerMediaRoutes(app, { rateLimit } = {}) {
  const limitMiddleware = typeof rateLimit === "function" ? rateLimit : (_req, _res, next) => next();

  app.get("/api/media/status", (_req, res) => {
    res.set("Cache-Control", "no-store");
    const live = canUseLiveMedia();
    const mock = isMockMode();
    const assets = getStaticMediaSnapshot();
    return res.status(200).json({
      art: live,
      trailer: live,
      scene3d: true,
      mock,
      heroVideo: assets.heroVideo,
      heroPoster: assets.heroPoster,
      staticWorlds: assets.staticWorlds
    });
  });

  app.post("/api/art", limitMiddleware, async (req, res) => {
    const t0 = Date.now();
    res.set("Cache-Control", "no-store");
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};
      const title = cleanText(body.title, 60);
      const story = cleanText(body.story, 240);
      const theme = cleanText(body.theme, 32).toLowerCase() || "pastel";
      const gameMode = cleanText(body.gameMode, 32).toLowerCase() || "quest";
      const twist = cleanText(body.twist, 140);
      const palette = normalizePalette(body.palette);
      const sketchRef = parseImageDataUrl(body.sketchDataUrl, SKETCH_REF_MAX_BYTES);

      if (!isMockMode() && !canUseLiveMedia()) {
        return res.status(200).json({ imageDataUrl: null, model: null, ms: Date.now() - t0 });
      }

      const hash = crypto
        .createHash("sha256")
        .update(
          JSON.stringify({
            title: title.toLowerCase(),
            story: story.toLowerCase(),
            theme,
            gameMode,
            twist: twist.toLowerCase(),
            palette,
            sketchHash: sketchRef
              ? crypto.createHash("sha256").update(sketchRef.base64).digest("hex").slice(0, 16)
              : null,
            mock: isMockMode()
          })
        )
        .digest("hex");

      const cached = cacheArtGet(hash);
      if (cached) {
        return res.status(200).json({
          imageDataUrl: cached.imageDataUrl,
          model: cached.model,
          ms: Date.now() - t0,
          cached: true
        });
      }

      let pending = artInFlight.get(hash);
      if (!pending) {
        pending = generateArtImage({
          title,
          story,
          theme,
          gameMode,
          palette,
          twist,
          sketchRef
        }).finally(() => {
          artInFlight.delete(hash);
        });
        artInFlight.set(hash, pending);
      }

      const result = await pending;
      if (result?.imageDataUrl) {
        cacheArtSet(hash, {
          imageDataUrl: result.imageDataUrl,
          model: result.model
        });
      }

      return res.status(200).json({
        imageDataUrl: result?.imageDataUrl || null,
        model: result?.model || null,
        ms: Date.now() - t0
      });
    } catch (err) {
      console.warn(
        JSON.stringify({
          severity: "WARNING",
          event: "media_art_error",
          error: safeErrorMessage(err)
        })
      );
      return res.status(200).json({ imageDataUrl: null, model: null, ms: Date.now() - t0 });
    }
  });

  app.post("/api/trailer", limitMiddleware, async (req, res) => {
    const t0 = Date.now();
    const visitorIp = getVisitorIp(req);
    res.set("Cache-Control", "no-store");
    try {
      const body = req.body && typeof req.body === "object" ? req.body : {};

      if (isMockMode()) {
        const hasHero = fs.existsSync(HERO_VIDEO_PATH);
        return res.status(200).json({
          status: hasHero ? "completed" : "unavailable",
          url: hasHero ? "/media/hero.mp4" : null,
          model: "media-mock",
          ms: Date.now() - t0
        });
      }

      if (!canUseLiveMedia()) {
        return res.status(200).json({ status: "unavailable" });
      }

      const now = Date.now();
      pruneTrailerGuards(now);
      if (trailerHourTimestamps.length >= TRAILER_HOURLY_CAP) {
        return res.status(200).json({
          status: "unavailable",
          reason: "hourly_cap"
        });
      }
      if (trailerVisitorLocks.has(visitorIp)) {
        return res.status(200).json({
          status: "unavailable",
          reason: "in_progress"
        });
      }

      const title = cleanText(body.title, 60);
      const story = cleanText(body.story, 200);
      const theme = cleanText(body.theme, 32).toLowerCase() || "pastel";
      const gameMode = cleanText(body.gameMode, 32).toLowerCase() || "quest";
      const twist = cleanText(body.twist, 140);
      const palette = normalizePalette(body.palette);
      const artRef = parseImageDataUrl(body.artDataUrl || body.imageDataUrl, SKETCH_REF_MAX_BYTES);

      const prompt = buildTrailerPrompt({
        title,
        story,
        theme,
        gameMode,
        palette,
        twist,
        hasArt: Boolean(artRef)
      });

      const input = artRef
        ? [
            { type: "image", mime_type: artRef.mimeType, data: artRef.base64 },
            { type: "text", text: prompt }
          ]
        : prompt;

      trailerVisitorLocks.set(visitorIp, now);

      const client = getMediaClient("v1beta");
      const interaction = await withTimeout(
        client.interactions.create({
          model: VIDEO_MODEL,
          input,
          response_format: {
            type: "video",
            aspect_ratio: "16:9",
            duration: "5s",
            resolution: "360p"
          },
          background: true,
          store: true
        }),
        TRAILER_CREATE_TIMEOUT_MS,
        `MediaTrailerStart(${VIDEO_MODEL})`
      );

      if (!interaction?.id) {
        trailerVisitorLocks.delete(visitorIp);
        return res.status(200).json({ status: "unavailable" });
      }

      const status = String(interaction.status || "in_progress").toLowerCase();
      if (status === "failed" || status === "cancelled" || status === "incomplete") {
        trailerVisitorLocks.delete(visitorIp);
        return res.status(200).json({ status: "unavailable" });
      }

      // Count against the hourly cap only once Gemini actually accepted the job
      trailerHourTimestamps.push(now);

      if (status === "completed") {
        trailerVisitorLocks.delete(visitorIp);
        return res.status(200).json({
          id: interaction.id,
          status: "completed",
          url: `/api/trailer/${encodeURIComponent(interaction.id)}/video`,
          model: VIDEO_MODEL,
          ms: Date.now() - t0
        });
      }

      console.log(
        JSON.stringify({
          severity: "INFO",
          event: "media_trailer_started",
          model: VIDEO_MODEL,
          status,
          ms: Date.now() - t0
        })
      );

      return res.status(200).json({
        id: interaction.id,
        status: "in_progress",
        model: VIDEO_MODEL,
        ms: Date.now() - t0
      });
    } catch (err) {
      trailerVisitorLocks.delete(visitorIp);
      if (isKeyAuthError(err)) {
        primaryKeyAuthFailed = true;
      }
      console.warn(
        JSON.stringify({
          severity: "WARNING",
          event: "media_trailer_start_failed",
          error: safeErrorMessage(err)
        })
      );
      return res.status(200).json({ status: "unavailable" });
    }
  });

  app.get("/api/trailer/:id", async (req, res) => {
    const visitorIp = getVisitorIp(req);
    res.set("Cache-Control", "no-store");
    try {
      const id = String(req.params?.id || "").trim();
      if (!isValidInteractionId(id)) {
        return res.status(200).json({ status: "unavailable" });
      }

      if (isMockMode()) {
        const hasHero = fs.existsSync(HERO_VIDEO_PATH);
        return res.status(200).json({
          id,
          status: hasHero ? "completed" : "unavailable",
          url: hasHero ? "/media/hero.mp4" : null
        });
      }

      if (!canUseLiveMedia()) {
        return res.status(200).json({ status: "unavailable" });
      }

      const client = getMediaClient("v1beta");
      const interaction = await withTimeout(
        client.interactions.get(id),
        TRAILER_POLL_TIMEOUT_MS,
        "MediaTrailerPoll"
      );

      const status = String(interaction?.status || "in_progress").toLowerCase();
      if (status === "completed") {
        trailerVisitorLocks.delete(visitorIp);
        const video = extractOutputVideo(interaction);
        if (!video?.data && !video?.uri) {
          return res.status(200).json({ status: "unavailable" });
        }
        if (video.data) {
          setCachedTrailerVideo(
            id,
            Buffer.from(video.data, "base64"),
            video.mimeType || "video/mp4"
          );
        }
        return res.status(200).json({
          id,
          status: "completed",
          url: `/api/trailer/${encodeURIComponent(id)}/video`,
          mimeType: video.mimeType || "video/mp4"
        });
      }

      if (status === "failed" || status === "cancelled" || status === "incomplete") {
        trailerVisitorLocks.delete(visitorIp);
        return res.status(200).json({ id, status: "unavailable" });
      }

      return res.status(200).json({ id, status: "in_progress" });
    } catch (err) {
      trailerVisitorLocks.delete(visitorIp);
      if (isKeyAuthError(err)) {
        primaryKeyAuthFailed = true;
      }
      console.warn(
        JSON.stringify({
          severity: "WARNING",
          event: "media_trailer_poll_failed",
          error: safeErrorMessage(err)
        })
      );
      return res.status(200).json({ status: "unavailable" });
    }
  });

  app.get("/api/trailer/:id/video", async (req, res) => {
    try {
      const id = String(req.params?.id || "").trim();
      if (!isValidInteractionId(id) || (!isMockMode() && !canUseLiveMedia())) {
        return res.status(404).end();
      }
      if (isMockMode()) {
        if (fs.existsSync(HERO_VIDEO_PATH)) {
          return res.sendFile(HERO_VIDEO_PATH);
        }
        return res.status(404).end();
      }

      let buf = null;
      let contentType = "video/mp4";
      const cached = getCachedTrailerVideo(id);
      if (cached) {
        buf = cached.buf;
        contentType = cached.contentType;
      } else {
        const client = getMediaClient("v1beta");
        const interaction = await withTimeout(
          client.interactions.get(id),
          TRAILER_POLL_TIMEOUT_MS,
          "MediaTrailerVideoFetch"
        );
        if (String(interaction?.status || "").toLowerCase() !== "completed") {
          return res.status(404).end();
        }
        const video = extractOutputVideo(interaction);
        contentType = video?.mimeType || "video/mp4";
        if (video?.data) {
          buf = Buffer.from(video.data, "base64");
        } else if (video?.uri) {
          buf = await fetchVideoBytesFromUri(video.uri);
        }
        if (!buf || buf.length === 0) {
          return res.status(404).end();
        }
        setCachedTrailerVideo(id, buf, contentType);
      }

      const range = req.headers.range;
      res.set("Accept-Ranges", "bytes");
      res.set("Cache-Control", "private, max-age=300");
      if (range) {
        const match = String(range).match(/^bytes=(\d*)-(\d*)$/);
        if (match && (match[1] || match[2])) {
          let start;
          let end;
          if (!match[1] && match[2]) {
            // RFC 7233 suffix-byte-range-spec (e.g., bytes=-500)
            const suffix = Number(match[2]);
            if (!Number.isFinite(suffix) || suffix <= 0) {
              res.set("Content-Range", `bytes */${buf.length}`);
              return res.status(416).end();
            }
            start = Math.max(0, buf.length - suffix);
            end = buf.length - 1;
          } else {
            start = Number(match[1]);
            end = match[2] ? Math.min(Number(match[2]), buf.length - 1) : buf.length - 1;
          }
          if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start <= end && end < buf.length) {
            const chunk = buf.subarray(start, end + 1);
            res.set("Content-Range", `bytes ${start}-${end}/${buf.length}`);
            res.set("Content-Length", String(chunk.length));
            res.set("Content-Type", contentType);
            return req.method === "HEAD" ? res.status(206).end() : res.status(206).send(chunk);
          }
          res.set("Content-Range", `bytes */${buf.length}`);
          return res.status(416).end();
        }
      }
      res.set("Content-Length", String(buf.length));
      res.set("Content-Type", contentType);
      return req.method === "HEAD" ? res.status(200).end() : res.status(200).send(buf);
    } catch (err) {
      if (isKeyAuthError(err)) {
        primaryKeyAuthFailed = true;
      }
      console.warn(
        JSON.stringify({
          severity: "WARNING",
          event: "media_trailer_video_failed",
          error: safeErrorMessage(err)
        })
      );
      return res.status(404).end();
    }
  });
}
