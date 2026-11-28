/**
 * Sketch-to-Play Side-View Platformer Mode (60fps)
 * Registered on window.SketchModes.platformer.
 *
 * Guarantees platformer reach >= 3 tiles up and >= 4 tiles across on a single full jump,
 * grounds floating starts/foes safely, provides coyote time, jump buffering, variable jump height,
 * anti-tunneling head-stomp with squash + bounce + block-bump foe flip, bouncing coin pops,
 * theme-aware skies + platform surface trim, smooth following camera for wide/tall levels,
 * 4-directional off-screen goal indicator, and SketchSFX audio hooks.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const HERO_HW = 0.28;
  const HERO_HH = 0.36;
  const FOE_HH = 0.32;

  const COYOTE_TIME = 0.13;
  const JUMP_BUFFER_TIME = 0.15;
  const BASE_GRAVITY = 26.0;
  const BASE_JUMP_SPEED = 13.4; // > 3.35 tiles single-jump height
  const BASE_RUN_SPEED = 5.9;   // > 5.4 tiles single-jump span even from standing start
  const MIN_JUMP_HEIGHT = 3.25; // Strict floor >= 3 tiles up (accounting for discrete dt)
  const MIN_JUMP_SPAN = 4.7;    // Strict floor >= 4 tiles across from standing start
  const DOUBLE_JUMP_FACTOR = 0.9;
  const FALL_GRAV_MULT = 1.22;
  const CUT_GRAV_MULT = 1.68;
  const JUMP_CUT_FACTOR = 0.6;
  const MIN_JUMP_TIME = 0.055; // Minimum rise before jump-cut so ultra-fast taps still clear 1-tile steps
  const APEX_GRAV_MULT = 0.85;
  const FAST_FALL_GRAV_MULT = 1.85;
  const MAX_FALL_SPEED = 15.5;
  const MAX_FAST_FALL_SPEED = 18.2;
  const CAM_EDGE_PAD = 10;
  const COIN_STREAK_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];
  const HAZARD_EMOJIS = new Set(["🔥", "🌋", "🌊", "💧", "🌵", "⚡", "☠️", "💀", "☄️"]);
  const reducedMotionQuery =
    typeof global.matchMedia === "function"
      ? global.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function prefersReducedMotion() {
    return Boolean(reducedMotionQuery?.matches);
  }

  // Soft, muted low-saturation storybook palettes (harmonizes with full-screen stage, 2.5D lighting & generated backdrops)
  const SKY_PALETTES = {
    pastel: {
      top: "#DFDAF0",
      horizon: "#F6F3FA",
      sun: "#F2E2B6",
      sunGlow: "rgba(242, 226, 182, 0.3)",
      cloud: "rgba(255, 255, 255, 0.78)",
      stars: false,
      grid: "rgba(120, 112, 162, 0.028)",
      hillBack: "rgba(166, 156, 206, 0.24)",
      hillFront: "rgba(214, 192, 208, 0.3)",
      shrub: "rgba(154, 144, 194, 0.24)",
      soil: "#8D80B4",
      soilDark: "#6E6294",
      soilSide: "#625688",
      soilSpeck: "rgba(255, 255, 255, 0.14)",
      cap: "#D6CEE8",
      capTop: "#EEEAF8",
      capHighlight: "#FAF8FE",
      capShade: "#B2A7CE",
      capSide: "#A599C4",
      ledgeBody: "#9589BC",
      ledgeShade: "#75699A",
      ledgeSide: "#695D8E",
      accentBloom: "#D9A6B8"
    },
    moss: {
      top: "#C7DFEA",
      horizon: "#EFF5F5",
      sun: "#F2E2AD",
      sunGlow: "rgba(242, 226, 173, 0.34)",
      cloud: "rgba(255, 255, 255, 0.8)",
      stars: false,
      grid: "rgba(92, 134, 114, 0.025)",
      hillBack: "rgba(138, 178, 154, 0.26)",
      hillFront: "rgba(164, 198, 172, 0.34)",
      shrub: "rgba(112, 158, 128, 0.28)",
      soil: "#9B7B62",
      soilDark: "#7C5F49",
      soilSide: "#6E523E",
      soilSpeck: "rgba(248, 236, 220, 0.18)",
      cap: "#699C7A",
      capTop: "#92BF9E",
      capHighlight: "#B7DAC0",
      capShade: "#4E7A5E",
      capSide: "#497357",
      ledgeBody: "#A3836A",
      ledgeShade: "#81654E",
      ledgeSide: "#725742",
      accentBloom: "#EBDCA4"
    },
    jungle: {
      top: "#C6DFE6",
      horizon: "#EEF5F2",
      sun: "#F0DFAA",
      sunGlow: "rgba(240, 223, 170, 0.34)",
      cloud: "rgba(255, 255, 255, 0.8)",
      stars: false,
      grid: "rgba(86, 130, 108, 0.025)",
      hillBack: "rgba(128, 170, 146, 0.26)",
      hillFront: "rgba(154, 190, 162, 0.34)",
      shrub: "rgba(102, 148, 120, 0.28)",
      soil: "#92745D",
      soilDark: "#735844",
      soilSide: "#654B39",
      soilSpeck: "rgba(244, 232, 216, 0.18)",
      cap: "#5E9270",
      capTop: "#86B595",
      capHighlight: "#ADD3B9",
      capShade: "#447154",
      capSide: "#3F694E",
      ledgeBody: "#9A7C64",
      ledgeShade: "#7A5F4A",
      ledgeSide: "#6B523F",
      accentBloom: "#E8CF96"
    },
    terracotta: {
      top: "#EAD8C9",
      horizon: "#F8F2EB",
      sun: "#EED29E",
      sunGlow: "rgba(238, 210, 158, 0.34)",
      cloud: "rgba(255, 252, 247, 0.78)",
      stars: false,
      grid: "rgba(168, 122, 98, 0.025)",
      hillBack: "rgba(198, 152, 128, 0.24)",
      hillFront: "rgba(218, 180, 154, 0.32)",
      shrub: "rgba(182, 132, 108, 0.25)",
      soil: "#AF755D",
      soilDark: "#8B5843",
      soilSide: "#7C4D3A",
      soilSpeck: "rgba(248, 232, 216, 0.18)",
      cap: "#D09B70",
      capTop: "#E7BE99",
      capHighlight: "#F5DAC0",
      capShade: "#AB7A52",
      capSide: "#9E6E47",
      ledgeBody: "#B67D65",
      ledgeShade: "#905D48",
      ledgeSide: "#80513D",
      accentBloom: "#EDE0BE"
    },
    lava: {
      top: "#E4CFC4",
      horizon: "#F6EFEA",
      sun: "#E8BE92",
      sunGlow: "rgba(232, 190, 146, 0.32)",
      cloud: "rgba(252, 246, 242, 0.7)",
      stars: false,
      grid: "rgba(156, 104, 92, 0.025)",
      hillBack: "rgba(182, 134, 122, 0.24)",
      hillFront: "rgba(206, 162, 146, 0.3)",
      shrub: "rgba(164, 112, 98, 0.24)",
      soil: "#795A5A",
      soilDark: "#5B4142",
      soilSide: "#4E3637",
      soilSpeck: "rgba(242, 206, 182, 0.2)",
      cap: "#C47A62",
      capTop: "#DD9D86",
      capHighlight: "#EFC0AE",
      capShade: "#9B5B46",
      capSide: "#8D503D",
      ledgeBody: "#846463",
      ledgeShade: "#634848",
      ledgeSide: "#553D3D",
      accentBloom: "#E8C496"
    },
    coastal: {
      top: "#C7DFE8",
      horizon: "#F0F6F9",
      sun: "#F2E6B8",
      sunGlow: "rgba(242, 230, 184, 0.34)",
      cloud: "rgba(255, 255, 255, 0.8)",
      stars: false,
      grid: "rgba(92, 142, 162, 0.025)",
      hillBack: "rgba(136, 178, 194, 0.24)",
      hillFront: "rgba(170, 204, 214, 0.32)",
      shrub: "rgba(112, 162, 174, 0.24)",
      soil: "#B89A7A",
      soilDark: "#967B5D",
      soilSide: "#856B4E",
      soilSpeck: "rgba(250, 242, 228, 0.2)",
      cap: "#69A6B1",
      capTop: "#95C8D1",
      capHighlight: "#BCE0E6",
      capShade: "#4E838D",
      capSide: "#467780",
      ledgeBody: "#C0A282",
      ledgeShade: "#9A7E60",
      ledgeSide: "#8A6F52",
      accentBloom: "#EFE8CA"
    },
    ocean: {
      top: "#C7DFE8",
      horizon: "#F0F6F9",
      sun: "#F2E6B8",
      sunGlow: "rgba(242, 230, 184, 0.34)",
      cloud: "rgba(255, 255, 255, 0.8)",
      stars: false,
      grid: "rgba(92, 142, 162, 0.025)",
      hillBack: "rgba(136, 178, 194, 0.24)",
      hillFront: "rgba(170, 204, 214, 0.32)",
      shrub: "rgba(112, 162, 174, 0.24)",
      soil: "#B89A7A",
      soilDark: "#967B5D",
      soilSide: "#856B4E",
      soilSpeck: "rgba(250, 242, 228, 0.2)",
      cap: "#69A6B1",
      capTop: "#95C8D1",
      capHighlight: "#BCE0E6",
      capShade: "#4E838D",
      capSide: "#467780",
      ledgeBody: "#C0A282",
      ledgeShade: "#9A7E60",
      ledgeSide: "#8A6F52",
      accentBloom: "#EFE8CA"
    },
    candy: {
      top: "#ECDCE6",
      horizon: "#FAF4F8",
      sun: "#F2E6BC",
      sunGlow: "rgba(242, 230, 188, 0.34)",
      cloud: "rgba(255, 255, 255, 0.82)",
      stars: false,
      grid: "rgba(170, 118, 142, 0.025)",
      hillBack: "rgba(204, 164, 186, 0.24)",
      hillFront: "rgba(224, 192, 210, 0.32)",
      shrub: "rgba(188, 142, 168, 0.24)",
      soil: "#BD8AA2",
      soilDark: "#9B6D83",
      soilSide: "#8B5E74",
      soilSpeck: "rgba(252, 242, 248, 0.22)",
      cap: "#EBD9E3",
      capTop: "#FAF2F7",
      capHighlight: "#FFFFFF",
      capShade: "#CBB0C0",
      capSide: "#BEA0B1",
      ledgeBody: "#C492A9",
      ledgeShade: "#A07288",
      ledgeSide: "#906378",
      accentBloom: "#DC9BB6"
    },
    lantern: {
      top: "#CBC4E0",
      horizon: "#EEEBF6",
      sun: "#F3EBC8",
      sunGlow: "rgba(243, 235, 200, 0.32)",
      cloud: "rgba(255, 255, 255, 0.52)",
      stars: true,
      grid: "rgba(118, 112, 158, 0.028)",
      hillBack: "rgba(128, 122, 170, 0.26)",
      hillFront: "rgba(160, 152, 196, 0.32)",
      shrub: "rgba(124, 116, 168, 0.26)",
      soil: "#666088",
      soilDark: "#4E486C",
      soilSide: "#423C5E",
      soilSpeck: "rgba(226, 222, 244, 0.16)",
      cap: "#9189BC",
      capTop: "#B7B1DA",
      capHighlight: "#D4D0EC",
      capShade: "#70689B",
      capSide: "#625A8B",
      ledgeBody: "#6F6892",
      ledgeShade: "#544E74",
      ledgeSide: "#474164",
      accentBloom: "#ECE2B8"
    },
    space: {
      top: "#C5C3DC",
      horizon: "#ECECF5",
      sun: "#F2EAC6",
      sunGlow: "rgba(242, 234, 198, 0.32)",
      cloud: "rgba(255, 255, 255, 0.48)",
      stars: true,
      grid: "rgba(112, 114, 156, 0.028)",
      hillBack: "rgba(120, 122, 168, 0.26)",
      hillFront: "rgba(152, 152, 194, 0.32)",
      shrub: "rgba(116, 118, 164, 0.26)",
      soil: "#5F5E84",
      soilDark: "#474669",
      soilSide: "#3C3B5C",
      soilSpeck: "rgba(220, 222, 244, 0.18)",
      cap: "#8788BD",
      capTop: "#AEB0DA",
      capHighlight: "#CED0EC",
      capShade: "#67689C",
      capSide: "#5A5B8C",
      ledgeBody: "#68678F",
      ledgeShade: "#4D4C70",
      ledgeSide: "#414061",
      accentBloom: "#B8DCE8"
    },
    castle: {
      top: "#CFCBDC",
      horizon: "#F0EEF4",
      sun: "#F2E8C2",
      sunGlow: "rgba(242, 232, 194, 0.32)",
      cloud: "rgba(255, 255, 255, 0.54)",
      stars: true,
      grid: "rgba(120, 114, 154, 0.028)",
      hillBack: "rgba(134, 128, 168, 0.26)",
      hillFront: "rgba(166, 160, 194, 0.32)",
      shrub: "rgba(130, 124, 164, 0.26)",
      soil: "#716B8C",
      soilDark: "#575170",
      soilSide: "#4B4562",
      soilSpeck: "rgba(232, 228, 244, 0.16)",
      cap: "#9A93BA",
      capTop: "#BEB8D7",
      capHighlight: "#DAD6EA",
      capShade: "#797299",
      capSide: "#6B6489",
      ledgeBody: "#7A7496",
      ledgeShade: "#5E5878",
      ledgeSide: "#514B69",
      accentBloom: "#EAE0BA"
    },
    snow: {
      top: "#D4E3F0",
      horizon: "#F4F8FC",
      sun: "#F8F0CC",
      sunGlow: "rgba(248, 240, 204, 0.34)",
      cloud: "rgba(255, 255, 255, 0.86)",
      stars: false,
      grid: "rgba(104, 134, 166, 0.025)",
      hillBack: "rgba(154, 182, 208, 0.26)",
      hillFront: "rgba(196, 218, 236, 0.36)",
      shrub: "rgba(128, 162, 188, 0.25)",
      soil: "#7E8DA3",
      soilDark: "#606F86",
      soilSide: "#536178",
      soilSpeck: "rgba(242, 248, 255, 0.22)",
      cap: "#DCE8F4",
      capTop: "#F2F8FD",
      capHighlight: "#FFFFFF",
      capShade: "#B2C5D8",
      capSide: "#A2B7CC",
      ledgeBody: "#8897AD",
      ledgeShade: "#68778E",
      ledgeSide: "#5A687E",
      accentBloom: "#CFE6F6"
    },
    desert: {
      top: "#F0DFC8",
      horizon: "#FBF5EC",
      sun: "#F5D99A",
      sunGlow: "rgba(245, 217, 154, 0.36)",
      cloud: "rgba(255, 252, 245, 0.78)",
      stars: false,
      grid: "rgba(168, 132, 92, 0.025)",
      hillBack: "rgba(206, 170, 128, 0.24)",
      hillFront: "rgba(226, 196, 156, 0.34)",
      shrub: "rgba(162, 154, 110, 0.24)",
      soil: "#BA8E64",
      soilDark: "#966E49",
      soilSide: "#845F3D",
      soilSpeck: "rgba(252, 240, 218, 0.2)",
      cap: "#DCBA82",
      capTop: "#EED5A8",
      capHighlight: "#F9E9CA",
      capShade: "#BA965E",
      capSide: "#AA8751",
      ledgeBody: "#C2976C",
      ledgeShade: "#9C744E",
      ledgeSide: "#8B6542",
      accentBloom: "#E5C486"
    },
    sunset: {
      top: "#DFC4CF",
      horizon: "#F8EAE2",
      sun: "#F2C69B",
      sunGlow: "rgba(242, 198, 155, 0.36)",
      cloud: "rgba(255, 244, 238, 0.74)",
      stars: false,
      grid: "rgba(154, 108, 126, 0.026)",
      hillBack: "rgba(176, 134, 156, 0.26)",
      hillFront: "rgba(206, 162, 170, 0.32)",
      shrub: "rgba(154, 114, 138, 0.24)",
      soil: "#8D6B7D",
      soilDark: "#6E5061",
      soilSide: "#5F4353",
      soilSpeck: "rgba(250, 230, 224, 0.18)",
      cap: "#CE8F8A",
      capTop: "#E6B4AC",
      capHighlight: "#F5D4CE",
      capShade: "#A96E6B",
      capSide: "#99605D",
      ledgeBody: "#977486",
      ledgeShade: "#755667",
      ledgeSide: "#664959",
      accentBloom: "#F2D5A8"
    }
  };

  const THEME_ALIASES = {
    winter: "snow",
    ice: "snow",
    arctic: "snow",
    forest: "jungle",
    meadow: "moss",
    galaxy: "space",
    detective: "lantern",
    noir: "lantern",
    volcano: "lava"
  };

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function parseHexColor(hex) {
    if (typeof hex !== "string") return null;
    const clean = hex.trim().replace(/^#/, "");
    if (/^[0-9a-f]{3}$/i.test(clean)) {
      return {
        r: parseInt(clean[0] + clean[0], 16),
        g: parseInt(clean[1] + clean[1], 16),
        b: parseInt(clean[2] + clean[2], 16)
      };
    }
    if (/^[0-9a-f]{6}$/i.test(clean)) {
      return {
        r: parseInt(clean.slice(0, 2), 16),
        g: parseInt(clean.slice(2, 4), 16),
        b: parseInt(clean.slice(4, 6), 16)
      };
    }
    return null;
  }

  function rgbToHex(r, g, b) {
    const to2 = v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, "0");
    return `#${to2(r)}${to2(g)}${to2(b)}`;
  }

  function mixHex(hexA, hexB, t) {
    const a = parseHexColor(hexA);
    const b = parseHexColor(hexB);
    if (!a) return hexB;
    if (!b) return hexA;
    const f = clamp(t, 0, 1);
    return rgbToHex(a.r + (b.r - a.r) * f, a.g + (b.g - a.g) * f, a.b + (b.b - a.b) * f);
  }

  function rgbaFromHex(hex, alpha) {
    const c = parseHexColor(hex);
    if (!c) return `rgba(120, 112, 162, ${alpha})`;
    return `rgba(${c.r}, ${c.g}, ${c.b}, ${alpha})`;
  }

  function colorLuminance(hex) {
    const c = parseHexColor(hex);
    if (!c) return 0.5;
    return (0.299 * c.r + 0.587 * c.g + 0.114 * c.b) / 255;
  }

  function muteHex(hex, keepSat = 0.65) {
    const c = parseHexColor(hex);
    if (!c) return hex;
    const gray = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
    return rgbToHex(
      gray + (c.r - gray) * keepSat,
      gray + (c.g - gray) * keepSat,
      gray + (c.b - gray) * keepSat
    );
  }

  function resolvePlatformPalette(S) {
    const bodySwatch =
      typeof document !== "undefined" && document.body
        ? (document.body.getAttribute("data-swatch") || "").toLowerCase()
        : "";
    const levelSwatch = (S.currentLevelObj?.theme || "moss").toLowerCase();
    const swatch = bodySwatch || levelSwatch || "moss";
    const resolvedSwatch = THEME_ALIASES[swatch] || swatch;
    const base = SKY_PALETTES[resolvedSwatch] || SKY_PALETTES.moss;
    const custom = S?.currentLevelObj?.palette;
    // Honor manual swatch switching & Coach theme swaps just like game.js: skip stale or mismatched level.palette
    if (S?.ignoreStalePalette || !custom || typeof custom !== "object" || (bodySwatch && bodySwatch !== levelSwatch)) {
      return base;
    }

    const bgHex = parseHexColor(custom.bg) ? custom.bg.trim() : null;
    const surfHex = parseHexColor(custom.surface) ? custom.surface.trim() : null;
    const accHex = parseHexColor(custom.accent) ? custom.accent.trim() : null;
    const inkHex = parseHexColor(custom.ink) ? custom.ink.trim() : null;
    if (!bgHex && !surfHex && !accHex) return base;

    const cacheKey = `${swatch}|${bgHex || ""}|${surfHex || ""}|${accHex || ""}|${inkHex || ""}`;
    if (S._platPalCache && S._platPalCache.key === cacheKey) {
      return S._platPalCache.pal;
    }

    const mutedBg = bgHex ? muteHex(bgHex, 0.62) : base.top;
    const mutedSurf = surfHex ? muteHex(surfHex, 0.58) : base.soil;
    const mutedAcc = accHex ? muteHex(accHex, 0.68) : base.cap;
    const darkAnchor = inkHex ? mixHex(muteHex(inkHex, 0.4), "#231E34", 0.55) : "#2A243D";

    const bgLum = colorLuminance(mutedBg);
    const surfLum = colorLuminance(mutedSurf);
    const isDarkWorld = bgLum < 0.42;
    const isPaleBg = bgLum > 0.82;

    // Keep bright paper/card bg palettes gently tinted against base sky so white clouds & coins retain crisp contrast
    const topSky = isDarkWorld
      ? mixHex(mutedBg, "#C7C2DC", 0.46)
      : isPaleBg
        ? mixHex(base.top, mutedBg, 0.42)
        : mixHex(mutedBg, "#FFFFFF", 0.14);
    const horizonSky = isDarkWorld
      ? mixHex(mutedBg, "#ECEBF5", 0.68)
      : isPaleBg
        ? mixHex(base.horizon, mutedBg, 0.5)
        : mixHex(mutedBg, "#FAF8FC", 0.62);

    // Keep UI-card-white surface palettes from washing out earthy 2.5D platforms into flat light grey
    const rawSoil =
      surfLum > 0.72
        ? mixHex(base.soil, mixHex(mutedAcc, darkAnchor, 0.42), 0.35)
        : mixHex(mutedSurf, darkAnchor, surfLum > 0.58 ? 0.3 : 0.16);
    const soil = colorLuminance(rawSoil) < 0.22 ? mixHex(rawSoil, "#8C84A6", 0.3) : rawSoil;
    const soilDark = mixHex(soil, darkAnchor, 0.24);
    const soilSide = mixHex(soil, darkAnchor, 0.36);
    const ledgeBody = mixHex(soil, "#FFFFFF", 0.08);
    const ledgeShade = mixHex(ledgeBody, darkAnchor, 0.24);
    const ledgeSide = mixHex(ledgeBody, darkAnchor, 0.36);

    const cap = mixHex(mutedAcc, base.cap, 0.22);
    const capTop = mixHex(cap, "#FFFFFF", 0.3);
    const capHighlight = mixHex(cap, "#FFFFFF", 0.56);
    const capShade = mixHex(cap, darkAnchor, 0.24);
    const capSide = mixHex(cap, darkAnchor, 0.34);

    const pal = {
      ...base,
      top: topSky,
      horizon: horizonSky,
      stars: isDarkWorld || base.stars,
      cloud: isDarkWorld ? "rgba(255, 255, 255, 0.5)" : "rgba(255, 255, 255, 0.8)",
      grid: rgbaFromHex(soilSide, 0.03),
      hillBack: rgbaFromHex(mixHex(soil, topSky, 0.45), 0.25),
      hillFront: rgbaFromHex(mixHex(cap, horizonSky, 0.48), 0.32),
      shrub: rgbaFromHex(mixHex(cap, soil, 0.5), 0.26),
      soil,
      soilDark,
      soilSide,
      cap,
      capTop,
      capHighlight,
      capShade,
      capSide,
      ledgeBody,
      ledgeShade,
      ledgeSide,
      accentBloom: mixHex(capHighlight, "#F4E7BC", 0.45)
    };
    S._platPalCache = { key: cacheKey, pal };
    return pal;
  }

  function playSfx(name, opts) {
    if (global.SketchSFX && typeof global.SketchSFX.play === "function") {
      if (opts !== undefined) global.SketchSFX.play(name, opts);
      else global.SketchSFX.play(name);
    }
  }

  function getActiveSwatch(S) {
    const bodySwatch =
      typeof document !== "undefined" && document.body
        ? document.body.getAttribute("data-swatch")
        : null;
    return (bodySwatch || S.currentLevelObj?.theme || "moss").toLowerCase();
  }

  function isExternalStageBackdrop(S) {
    if (S?.backdropExternal) return true;
    if (typeof document === "undefined" || !document.body) return false;
    const cid = S?.rawCanvas?.id || S?.canvas?.id || "";
    if (cid !== "playCanvas") return false;
    if (!document.body.classList.contains("is-stage-mode")) return false;
    return Boolean(document.getElementById("stageBackdrop"));
  }

  function isDarkStageBackdrop(S) {
    if (!isExternalStageBackdrop(S)) return false;
    if (typeof document === "undefined") return false;
    const s3 = document.getElementById("screen3");
    if (!s3 || !s3.classList.contains("stage-mode")) return false;
    return !s3.classList.contains("stage-light");
  }

  function hasActiveBackdrop(S, api) {
    if (isExternalStageBackdrop(S)) return true;
    if (typeof api?.hasBackdrop === "function" && api.hasBackdrop()) return true;
    const img = S?.backdrop || S?.backdropImage || S?.bgImage || S?.backdropCanvas;
    if (!img) return false;
    const w = img.naturalWidth !== undefined ? img.naturalWidth : img.width;
    const h = img.naturalHeight !== undefined ? img.naturalHeight : img.height;
    return w > 0 && h > 0;
  }

  function getAnimTs(S, ts) {
    const nowTs = Number.isFinite(ts) ? ts : 0;
    if (S?.paused && !S?.silentPause && !S?.finished) {
      if (typeof S._platFrozenTs !== "number") S._platFrozenTs = nowTs;
      return S._platFrozenTs;
    }
    S._platFrozenTs = nowTs;
    return nowTs;
  }

  function getLogicalCanvasDims(S, layout) {
    const rows = S.playGrid.length || 7;
    const cols = (S.playGrid[0] && S.playGrid[0].length) || 12;
    if (layout && layout.tile > 0 && Number.isFinite(layout.offX) && Number.isFinite(layout.offY)) {
      const lw = Math.round(layout.offX * 2 + cols * layout.tile);
      const lh = Math.round(layout.offY * 2 + rows * layout.tile);
      if (lw > 0 && lh > 0) return { cw: lw, ch: lh };
    }
    return { cw: S.canvas?.width || 640, ch: S.canvas?.height || 420 };
  }

  function getPhysicsParams(physics = {}) {
    const gravScale = clamp(Number(physics.gravity) || 1, 0.7, 1.35);
    const jumpScale = clamp(Number(physics.jumpForce) || 1, 0.85, 1.35);
    const speedScale = clamp(Number(physics.speed) || 1, 0.75, 1.45);

    const gravity = BASE_GRAVITY * gravScale;
    const minJumpForHeight = Math.sqrt(2 * gravity * MIN_JUMP_HEIGHT);
    const jumpVel = Math.max(BASE_JUMP_SPEED * jumpScale, minJumpForHeight);

    // Exact rise + faster-fall airtime
    const airTime = (jumpVel / gravity) * (1 + 1 / Math.sqrt(FALL_GRAV_MULT));
    const minSpeedForSpan = MIN_JUMP_SPAN / Math.max(0.25, airTime);
    const runSpeed = Math.max(BASE_RUN_SPEED * speedScale, minSpeedForSpan);
    const foeSpeed = 1.9 * clamp(Number(physics.speed) || 1, 0.75, 1.35);

    return { gravity, jumpVel, runSpeed, foeSpeed };
  }

  function findGroundedRow(grid, col, startRow) {
    const rows = grid.length;
    if (!rows) return startRow;
    const cols = grid[0].length;
    const cx = clamp(col, 0, cols - 1);
    let r = clamp(startRow, 0, rows - 1);

    // If somehow inside a wall, search upward first for an open cell
    if (grid[r]?.[cx] === "#") {
      for (let up = r - 1; up >= 0; up--) {
        if (grid[up]?.[cx] !== "#") {
          r = up;
          break;
        }
      }
    }

    // Drop down onto the nearest floor tile below
    while (r + 1 < rows && grid[r + 1]?.[cx] !== "#") {
      r++;
    }
    return r;
  }

  function hasSolidFloor(grid, col, row) {
    return row + 1 < grid.length && grid[row]?.[col] !== "#" && grid[row + 1]?.[col] === "#";
  }

  function findGroundedSpawn(grid, col, startRow, hazardSet = null) {
    const rows = grid.length;
    if (!rows) return { col, row: startRow };
    const cols = (grid[0] && grid[0].length) || 0;
    const cx = clamp(col, 0, Math.max(0, cols - 1));
    const isHazard = (c, r) => Boolean(hazardSet && hazardSet.has(`${c},${r}`));
    const directRow = findGroundedRow(grid, cx, startRow);
    if (hasSolidFloor(grid, cx, directRow) && !isHazard(cx, directRow)) {
      return { col: cx, row: directRow };
    }

    // If an edited grid opened the bottom border or dropped a floating P straight into a floor hazard basin, find the nearest safe grounded tile
    let best = null;
    for (let dist = 1; dist < cols; dist++) {
      for (const dir of [1, -1]) {
        const nx = cx + dir * dist;
        if (nx <= 0 || nx >= cols - 1) continue;
        const candRow = findGroundedRow(grid, nx, startRow);
        if (hasSolidFloor(grid, nx, candRow) && !isHazard(nx, candRow)) {
          return { col: nx, row: candRow };
        }
        for (let r = rows - 2; r >= 0; r--) {
          if (hasSolidFloor(grid, nx, r) && !isHazard(nx, r)) {
            const score = dist * 3 + Math.abs(r - startRow);
            if (!best || score < best.score) {
              best = { col: nx, row: r, score };
            }
          }
        }
      }
      if (best) return { col: best.col, row: best.row };
    }
    if (hasSolidFloor(grid, cx, directRow)) {
      return { col: cx, row: directRow };
    }
    return { col: cx, row: clamp(startRow, 0, rows - 1) };
  }

  function findSafeFoeSpawn(grid, col, row, spawnX, spawnY, hazardSet = null) {
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;
    const isHazard = (c, r) => Boolean(hazardSet && hazardSet.has(`${c},${r}`));
    const groundedRow = findGroundedRow(grid, col, row);
    const groundedY = groundedRow + 1 - FOE_HH - 0.002;
    const baseX = col + 0.5;

    if (!isHazard(col, groundedRow) && Math.hypot(baseX - spawnX, groundedY - spawnY) >= 1.65) {
      return { x: baseX, y: groundedY };
    }

    // Foe landed too close to the grounded hero spawn or inside a floor hazard; nudge along the same ledge if possible
    for (let dist = 1; dist < cols; dist++) {
      for (const dir of [1, -1]) {
        const nx = col + dir * dist;
        if (nx <= 0 || nx >= cols - 1) continue;
        if (grid[groundedRow]?.[nx] === "#") continue;
        if (groundedRow + 1 < rows && grid[groundedRow + 1]?.[nx] !== "#") continue;
        if (isHazard(nx, groundedRow)) continue;
        const candX = nx + 0.5;
        if (Math.hypot(candX - spawnX, groundedY - spawnY) >= 1.8) {
          return { x: candX, y: groundedY };
        }
      }
    }

    // Otherwise try any grounded non-hazard column further away
    let best = { x: baseX, y: groundedY, d: -1 };
    for (let nx = 1; nx < cols - 1; nx++) {
      if (grid[row]?.[nx] === "#") continue;
      const gr = findGroundedRow(grid, nx, row);
      if (isHazard(nx, gr)) continue;
      const gy = gr + 1 - FOE_HH - 0.002;
      const d = Math.hypot(nx + 0.5 - spawnX, gy - spawnY);
      if (d > best.d && d >= 1.8) {
        best = { x: nx + 0.5, y: gy, d };
        if (d >= 2.5) break;
      }
    }
    return { x: best.x, y: best.y };
  }

  function bfsDistances(grid, startCol, startRow) {
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;
    const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
    if (startRow < 0 || startRow >= rows || startCol < 0 || startCol >= cols) return dist;
    if (grid[startRow]?.[startCol] === "#") return dist;
    const q = [[startCol, startRow]];
    dist[startRow][startCol] = 0;
    let head = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];
    while (head < q.length) {
      const [cx, cy] = q[head++];
      const nd = dist[cy][cx] + 1;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (grid[ny]?.[nx] === "#" || dist[ny][nx] !== -1) continue;
        dist[ny][nx] = nd;
        q.push([nx, ny]);
      }
    }
    return dist;
  }

  function sharesWalkableLedge(grid, colA, rowA, colB, rowB) {
    if (rowA !== rowB) return false;
    const rows = grid.length;
    if (rowA < 0 || rowA + 1 >= rows) return false;
    const cMin = Math.min(colA, colB);
    const cMax = Math.max(colA, colB);
    for (let c = cMin; c <= cMax; c++) {
      if (grid[rowA]?.[c] === "#") return false;
      if (grid[rowA + 1]?.[c] !== "#") return false;
    }
    return true;
  }

  function resolveHazardKind(S) {
    const theme = getActiveSwatch(S);
    const foeEmoji = String(S?.sprites?.foe || "").trim();
    const levelText = `${S?.currentLevelObj?.title || ""} ${S?.currentLevelObj?.story || ""} ${S?.currentLevelObj?.twist || ""}`.toLowerCase();

    if (
      foeEmoji === "🔥" ||
      foeEmoji === "🌋" ||
      foeEmoji === "☄️" ||
      /\b(lava|magma|fire|flame|volcano|molten)\b/.test(levelText)
    ) {
      return "lava";
    }
    if (
      foeEmoji === "🌊" ||
      foeEmoji === "💧" ||
      /\b(water|ocean|sea|river|tide|flood|pool|pond|lake)\b/.test(levelText)
    ) {
      return "water";
    }
    if (foeEmoji === "🌵" || /\b(spike|spikes|thorns|bramble|crystal)\b/.test(levelText)) {
      return "spikes";
    }
    if (theme === "lava" || theme === "terracotta") return "lava";
    if (theme === "ocean" || theme === "coastal") return "water";
    return "spikes";
  }

  function predictFloorHazardSet(S, spawnedFoes) {
    const grid = S.playGrid;
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;
    const set = new Set();
    if (rows < 3 || !Array.isArray(spawnedFoes) || !spawnedFoes.length) return set;

    const floorRow = rows - 2;
    const floorFoeCols = new Set();
    for (const f of spawnedFoes) {
      if (f.y === floorRow && grid[floorRow + 1]?.[f.x] === "#") {
        floorFoeCols.add(f.x);
      }
    }

    const theme = getActiveSwatch(S);
    const foeEmoji = String(S?.sprites?.foe || "").trim();
    const levelText = `${S?.currentLevelObj?.title || ""} ${S?.currentLevelObj?.story || ""} ${S?.currentLevelObj?.twist || ""}`.toLowerCase();
    const isHazardThemed =
      theme === "lava" ||
      HAZARD_EMOJIS.has(foeEmoji) ||
      /\b(lava|magma|obby|floor is|acid|spike|spikes|thorns|pit|tide|flood|quicksand)\b/.test(levelText);

    const rowFoeCols = new Map();
    for (const f of spawnedFoes) {
      if (f.y <= 0 || f.y >= rows - 1 || f.x <= 0 || f.x >= cols - 1) continue;
      if (grid[f.y + 1]?.[f.x] !== "#") continue;
      if (!rowFoeCols.has(f.y)) rowFoeCols.set(f.y, new Set());
      rowFoeCols.get(f.y).add(f.x);
    }

    // Any contiguous 1..4-tile recessed pit (#x#, #xx#, #xxx#, #xxxx# standing on #) becomes a carved hazard basin
    const recessedPitCells = new Set();
    for (const [fy, colSet] of rowFoeCols.entries()) {
      const sorted = Array.from(colSet).sort((a, b) => a - b);
      let i = 0;
      while (i < sorted.length) {
        let j = i;
        while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
        const runStart = sorted[i];
        const runEnd = sorted[j];
        const runLen = runEnd - runStart + 1;
        if (
          runLen <= 4 &&
          isVisiblePlatformTile(grid, runStart - 1, fy) &&
          isVisiblePlatformTile(grid, runEnd + 1, fy)
        ) {
          for (let c = runStart; c <= runEnd; c++) {
            recessedPitCells.add(`${c},${fy}`);
          }
        }
        i = j + 1;
      }
    }

    for (const f of spawnedFoes) {
      if (f.y <= 0 || f.y >= rows - 1 || f.x <= 0 || f.x >= cols - 1) continue;
      if (grid[f.y + 1]?.[f.x] !== "#") continue;
      if (recessedPitCells.has(`${f.x},${f.y}`)) {
        set.add(`${f.x},${f.y}`);
        continue;
      }
      if (f.y !== floorRow) continue;
      const hasAdjacentFloorX = floorFoeCols.has(f.x - 1) || floorFoeCols.has(f.x + 1);
      if (hasAdjacentFloorX || isHazardThemed) {
        set.add(`${f.x},${f.y}`);
      }
    }
    return set;
  }

  function classifyFloorHazards(S, spawnedFoes, spawnTile) {
    const grid = S.playGrid;
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;
    if (rows < 3 || !Array.isArray(spawnedFoes) || !spawnedFoes.length) {
      return { hazards: [], patrolSpawns: spawnedFoes || [] };
    }

    const candidateSet = predictFloorHazardSet(S, spawnedFoes);
    const kind = resolveHazardKind(S);
    const hazards = [];
    const patrolSpawns = [];
    const seenHazardCells = new Set();

    for (const f of spawnedFoes) {
      const key = `${f.x},${f.y}`;
      const isCandidate = candidateSet.has(key);
      const onStartOrFinish =
        (spawnTile && f.x === spawnTile.col && f.y === spawnTile.row) ||
        (S.finishPos && f.x === S.finishPos.x && f.y === S.finishPos.y);

      if (isCandidate) {
        // Never convert a Start/Finish-overlapping basin tile into either a death-trap or a phantom walking fire-slime
        if (!onStartOrFinish && !seenHazardCells.has(key)) {
          seenHazardCells.add(key);
          hazards.push({ col: f.x, row: f.y, kind });
        }
      } else {
        patrolSpawns.push(f);
      }
    }

    hazards.sort((a, b) => (a.row !== b.row ? a.row - b.row : a.col - b.col));
    return { hazards, patrolSpawns };
  }

  function hasCustomHeroImage(S) {
    const img = S?.heroImage;
    if (!img || img.complete === false) return false;
    const w = img.naturalWidth !== undefined ? img.naturalWidth : img.width;
    const h = img.naturalHeight !== undefined ? img.naturalHeight : img.height;
    return w > 0 && h > 0;
  }

  function isHazardAt(S, col, row) {
    if (!S?.platHazardMap) return false;
    return S.platHazardMap.has(`${col},${row}`);
  }

  function hasSpringAt(S, col, row) {
    if (!Array.isArray(S?.platSprings) || !S.platSprings.length) return false;
    return S.platSprings.some(sp => sp.col === col && sp.row === row);
  }

  function findSpringPads(S, spawnTile, foes, checkpoint) {
    const grid = S.playGrid;
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;
    if (rows < 5 || cols < 6) return [];

    const stage = Math.max(1, Math.min(5, Number(S.currentLevelObj?.currentStage) || 1));
    const maxSprings = stage >= 2 ? (cols < 14 ? 1 : 2) : 1;
    const { gravity, jumpVel } = getPhysicsParams(S.physics);
    const springVy = jumpVel * 1.36;
    const maxRiseRows = Math.max(5, Math.ceil((springVy * springVy) / (2 * gravity) + 0.65));
    const dStart = bfsDistances(grid, spawnTile.col, spawnTile.row);
    const candidates = [];

    for (let row = 2; row <= rows - 2; row++) {
      for (let col = 1; col <= cols - 2; col++) {
        if (grid[row]?.[col] !== ".") continue;
        if (grid[row + 1]?.[col] !== "#") continue;
        if (isHazardAt(S, col, row)) continue;
        if (spawnTile && Math.hypot(col - spawnTile.col, row - spawnTile.row) < 1.1) continue;
        if (S.finishPos && col === S.finishPos.x && row === S.finishPos.y) continue;
        if (checkpoint && col === checkpoint.col && row === checkpoint.row) continue;

        const ds = dStart[row]?.[col] ?? -1;
        if (ds < 1) continue;

        // Keep clear of initial patrol foe positions
        const nearFoe =
          Array.isArray(foes) &&
          foes.some(f => Math.hypot(f.x - (col + 0.5), f.y - (row + 0.5)) < 0.85);
        if (nearFoe) continue;

        // Require an unblocked vertical launch shaft (no '#' ceilings, hazards, or foes across the full spring climb)
        const shaftTopRow = Math.max(1, row - maxRiseRows);
        let shaftBlocked = false;
        for (let sy = row - 1; sy >= shaftTopRow; sy--) {
          if (grid[sy]?.[col] === "#" || isHazardAt(S, col, sy)) {
            shaftBlocked = true;
            break;
          }
          if (
            Array.isArray(foes) &&
            foes.some(f => Math.abs(f.x - (col + 0.5)) < 0.75 && Math.abs(f.y - (sy + 0.5)) < 0.75)
          ) {
            shaftBlocked = true;
            break;
          }
        }
        if (shaftBlocked) continue;

        // Avoid blocking 1-tile-tall tunnel mouths so horizontal floor traversal stays effortless
        const leftTunnelMouth =
          grid[row]?.[col - 1] !== "#" &&
          grid[row + 1]?.[col - 1] === "#" &&
          grid[row - 1]?.[col - 1] === "#";
        const rightTunnelMouth =
          grid[row]?.[col + 1] !== "#" &&
          grid[row + 1]?.[col + 1] === "#" &&
          grid[row - 1]?.[col + 1] === "#";
        if (leftTunnelMouth || rightTunnelMouth) continue;

        // Evaluate elevated ledges & collectibles reachable via spring launch
        let bestClimbScore = 0;
        let helpsUpperLedge = false;
        const minUy = Math.max(1, row - 5);
        const maxUy = row - 2;
        const minUx = Math.max(1, col - 3);
        const maxUx = Math.min(cols - 2, col + 3);

        for (let uy = minUy; uy <= maxUy; uy++) {
          if (grid[uy]?.[col] === "#" || isHazardAt(S, col, uy)) continue;
          for (let ux = minUx; ux <= maxUx; ux++) {
            const ch = grid[uy]?.[ux];
            if (ch === "#" || isHazardAt(S, ux, uy)) continue;
            const standable = grid[uy + 1]?.[ux] === "#" && !isHazardAt(S, ux, uy);
            const isReward = ch === "o" || ch === "F";
            if (!standable && !isReward) continue;
            if (
              Array.isArray(foes) &&
              foes.some(f => Math.abs(f.x - (ux + 0.5)) < 1.15 && Math.abs(f.y - (uy + 0.5)) < 0.9)
            ) {
              continue;
            }

            // Verify horizontal arc near apex isn't walled shut or lined with hazards
            let arcBlocked = false;
            const stepDir = ux >= col ? 1 : -1;
            for (let cx = col; cx !== ux; cx += stepDir) {
              if (grid[uy]?.[cx] === "#" || isHazardAt(S, cx, uy)) {
                arcBlocked = true;
                break;
              }
            }
            if (arcBlocked) continue;

            const climbRows = row - uy;
            if (standable && climbRows >= 2) helpsUpperLedge = true;

            let cand = climbRows >= 3 ? 28 + climbRows * 6 : 16 + climbRows * 3;
            const dx = Math.abs(ux - col);
            if (dx >= 1 && dx <= 2) cand += 10;
            if (isReward) cand += ch === "F" ? 14 : 9;
            if (cand > bestClimbScore) bestClimbScore = cand;
          }
        }

        if (!helpsUpperLedge || bestClimbScore <= 0) continue;

        let score = bestClimbScore - Math.min(16, ds * 0.22);
        if (grid[row]?.[col - 1] !== "#" && grid[row]?.[col + 1] !== "#") score += 6;
        if (isHazardAt(S, col - 1, row) || isHazardAt(S, col + 1, row)) score -= 8;
        if (Array.isArray(foes)) {
          const sharesFoeLedge = foes.some(f =>
            sharesWalkableLedge(grid, col, row, Math.floor(f.x), Math.floor(f.y + FOE_HH - 0.05))
          );
          if (sharesFoeLedge) score -= 5;
        }

        candidates.push({ col, row, score });
      }
    }

    candidates.sort((a, b) => b.score - a.score || a.row - b.row || a.col - b.col);

    const chosen = [];
    for (const c of candidates) {
      if (chosen.length >= maxSprings) break;
      if (chosen.some(p => Math.abs(p.col - c.col) < 5)) continue;
      chosen.push({
        col: c.col,
        row: c.row,
        x: c.col + 0.5,
        y: c.row + 1,
        boingAnim: 0,
        cooldown: 0
      });
    }
    return chosen;
  }

  function findCheckpointTile(grid, spawnCol, spawnRow, finishPos, foes, hazards) {
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;
    // Place automatic mid-level obby checkpoint on larger grids (width >= 14 or height >= 11)
    if (!finishPos || (cols < 14 && rows < 11)) return null;

    const hazardSet = new Set(Array.isArray(hazards) ? hazards.map(h => `${h.col},${h.row}`) : []);
    const dStart = bfsDistances(grid, spawnCol, spawnRow);
    const totalPath = dStart[finishPos.y]?.[finishPos.x] ?? -1;
    if (totalPath < 8) return null;

    const dGoal = bfsDistances(grid, finishPos.x, finishPos.y);
    let best = null;

    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        // Must be an empty walkable cell standing firmly on a solid platform tile, never on a floor hazard
        if (grid[y]?.[x] !== ".") continue;
        if (grid[y + 1]?.[x] !== "#") continue;
        if (hazardSet.has(`${x},${y}`)) continue;
        const ds = dStart[y][x];
        const dg = dGoal[y][x];
        if (ds < 3 || dg < 3) continue;

        const distStartEuclid = Math.hypot(x - spawnCol, y - spawnRow);
        const distGoalEuclid = Math.hypot(x - finishPos.x, y - finishPos.y);
        if (distStartEuclid < 2.8 || distGoalEuclid < 2.8) continue;

        // Score how closely this tile sits halfway along the reachable course
        const progress = ds / Math.max(1, ds + dg);
        let score = Math.abs(progress - 0.5) * 2.4;
        // Prefer tiles near the main shortest corridor rather than far-off corners
        score += Math.max(0, ds + dg - totalPath) * 0.045;
        // Prefer open headroom above the flag
        if (y > 0 && grid[y - 1]?.[x] === "#") score += 0.35;
        // Prefer interior ledge/island tiles over outer 1-tile cliff corners so checkpoints feel grounded and fair
        const openLeftDrop = x > 0 && grid[y + 1]?.[x - 1] !== "#";
        const openRightDrop = x + 1 < cols && grid[y + 1]?.[x + 1] !== "#";
        if (openLeftDrop) score += 0.24;
        if (openRightDrop) score += 0.24;
        // Prefer elevated mid-course ledges over the bottom ground floor when climbing levels offer them
        if (y === rows - 2) score += 0.32;
        // Avoid placing a checkpoint right next to a floor hazard basin when safer ledges exist
        if (hazardSet.has(`${x - 1},${y}`) || hazardSet.has(`${x + 1},${y}`)) score += 0.65;
        // Strongly prefer peaceful foe-free ledges so patrol foes neither cover the flag nor camp checkpoint respawns
        if (Array.isArray(foes)) {
          let sharesLedge = false;
          let closeFoe = false;
          for (const f of foes) {
            const fCol = Math.floor(f.x);
            const fRow = Math.floor(f.y + FOE_HH - 0.05);
            if (sharesWalkableLedge(grid, x, y, fCol, fRow)) {
              sharesLedge = true;
            }
            if (Math.hypot(f.x - (x + 0.5), f.y - (y + 0.5)) < 1.15) {
              closeFoe = true;
            }
          }
          if (sharesLedge) score += 0.72;
          else if (closeFoe) score += 0.4;
        }

        if (!best || score < best.score) {
          best = {
            col: x,
            row: y,
            x: x + 0.5,
            y: y + 0.5,
            spawnY: y + 1 - HERO_HH - 0.002,
            activated: false,
            reached: false,
            popAnim: 0,
            score
          };
        }
      }
    }

    if (!best) return null;
    delete best.score;
    return best;
  }

  function computeCameraMetrics(S, layout) {
    const rows = S.playGrid.length || 7;
    const cols = (S.playGrid[0] && S.playGrid[0].length) || 12;
    const { cw, ch } = getLogicalCanvasDims(S, layout);
    const pad = 14;

    // Only zoom/scroll when the level is too wide or tall to render at comfortable tile size (>= 36px at 420p, scaled for full-screen stage)
    const minComfortTile = Math.max(36, Math.round(ch * 0.085));
    const maxComfortTile = Math.max(46, Math.round(ch * 0.11));
    let viewTile = layout.tile;
    if (layout.tile < minComfortTile) {
      const fitYTile = Math.floor((ch - pad * 2) / rows);
      const minReadableTile = Math.min(maxComfortTile - 6, Math.floor((ch - pad * 2) / Math.min(rows, 10)));
      viewTile = Math.max(
        layout.tile,
        Math.min(maxComfortTile, Math.max(fitYTile, minReadableTile))
      );
    }

    const worldW = cols * viewTile;
    const worldH = rows * viewTile;
    const scrollingX = worldW > cw - CAM_EDGE_PAD * 2;
    const scrollingY = worldH > ch - CAM_EDGE_PAD * 2;

    const minCamX = scrollingX ? -CAM_EDGE_PAD : -(cw - worldW) / 2;
    const maxCamX = scrollingX ? worldW - cw + CAM_EDGE_PAD : -(cw - worldW) / 2;
    const minCamY = scrollingY ? -CAM_EDGE_PAD : -(ch - worldH) / 2;
    const maxCamY = scrollingY ? worldH - ch + CAM_EDGE_PAD : -(ch - worldH) / 2;

    return {
      rows,
      cols,
      cw,
      ch,
      viewTile,
      zoom: viewTile / Math.max(1, layout.tile),
      worldW,
      worldH,
      scrollingX,
      scrollingY,
      minCamX,
      maxCamX,
      minCamY,
      maxCamY
    };
  }

  function updateCamera(S, api, dt, snap = false) {
    if (!S.plat || !S.playGrid.length) return;
    const layout = api.getLayout();
    const m = computeCameraMetrics(S, layout);
    if (!S.platCam) {
      S.platCam = { x: m.minCamX, y: m.minCamY, lookAhead: 0, lookAheadY: 0, pushed: false };
    }

    const desiredLook = m.scrollingX
      ? S.plat.face * 1.1 + clamp(S.plat.vx * 0.08, -0.45, 0.45)
      : 0;
    const desiredLookY = m.scrollingY
      ? (S.plat.vy < -2.2 ? -0.55 : S.plat.fastFalling ? 0.55 : -0.22)
      : 0;
    if (snap) {
      S.platCam.lookAhead = desiredLook;
      S.platCam.lookAheadY = desiredLookY;
    } else {
      S.platCam.lookAhead += (desiredLook - S.platCam.lookAhead) * Math.min(1, 5.5 * dt);
      S.platCam.lookAheadY = (S.platCam.lookAheadY || 0) + (desiredLookY - (S.platCam.lookAheadY || 0)) * Math.min(1, 4.5 * dt);
    }

    const targetX = m.scrollingX
      ? clamp((S.plat.x + S.platCam.lookAhead) * m.viewTile - m.cw * 0.5, m.minCamX, m.maxCamX)
      : m.minCamX;
    const targetY = m.scrollingY
      ? clamp((S.plat.y + (S.platCam.lookAheadY || 0)) * m.viewTile - m.ch * 0.52, m.minCamY, m.maxCamY)
      : m.minCamY;

    if (snap) {
      S.platCam.x = targetX;
      S.platCam.y = targetY;
    } else {
      const fx = Math.min(1, 7.5 * dt);
      const fy = Math.min(1, 6.5 * dt);
      S.platCam.x += (targetX - S.platCam.x) * fx;
      S.platCam.y += (targetY - S.platCam.y) * fy;
    }

    S.platCam.cw = m.cw;
    S.platCam.ch = m.ch;
    S.platCam.offX = -S.platCam.x;
    S.platCam.offY = -S.platCam.y;
    S.platCam.viewTile = m.viewTile;
    S.platCam.zoom = m.zoom;
    S.platCam.scrollingX = m.scrollingX;
    S.platCam.scrollingY = m.scrollingY;
    S.platCam.layoutTile = layout.tile;
    S.platCam.layoutOffX = layout.offX;
    S.platCam.layoutOffY = layout.offY;
  }

  function toLayoutCoords(S, api, gx, gy) {
    const layout = api.getLayout();
    const cam = S.platCam;
    if (!cam || !cam.viewTile || !layout.tile) return { x: gx, y: gy };
    const screenX = cam.offX + gx * cam.viewTile;
    const screenY = cam.offY + gy * cam.viewTile;
    return {
      x: (screenX - layout.offX) / layout.tile,
      y: (screenY - layout.offY) / layout.tile
    };
  }

  function emitBurst(S, api, gx, gy, color) {
    const pt = toLayoutCoords(S, api, gx, gy);
    api.burst(pt.x, pt.y, color);
  }

  function isPopImplemented(fn) {
    if (typeof fn !== "function") return false;
    const src = fn.toString().replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").replace(/\s+/g, "");
    return !src.endsWith("{}");
  }

  function emitPop(S, api, gx, gy, text, color, scale = 1) {
    const pt = toLayoutCoords(S, api, gx, gy);
    if (isPopImplemented(api.pop)) {
      api.pop(pt.x, pt.y, text, color, scale);
    } else if (typeof api.addPopup === "function") {
      api.addPopup(pt.x, pt.y, text, color, scale);
    }
  }

  function spawnCoinBounce(S, gx, gy, vxOverride = null) {
    S.platCoinPops.push({
      x: gx,
      y: gy,
      vx: vxOverride !== null ? vxOverride : (Math.random() - 0.5) * 1.4,
      vy: -6.8,
      spin: 0,
      life: 0.58,
      maxLife: 0.58
    });
  }

  function spawnDust(S, gx, gy, count = 4, spread = 1.6, dirBias = 0, color = null) {
    for (let i = 0; i < count; i++) {
      const side = dirBias !== 0 ? dirBias : (i % 2 === 0 ? -1 : 1);
      S.platDust.push({
        x: gx + (Math.random() - 0.5) * 0.25,
        y: gy,
        vx: side * (0.35 + Math.random() * spread),
        vy: -(0.45 + Math.random() * 1.05),
        r: 0.08 + Math.random() * 0.06,
        life: 0.28 + Math.random() * 0.12,
        maxLife: 0.4,
        color
      });
    }
  }

  function spawnRing(S, gx, gy, color, maxRx = 0.52, maxRy = 0.22, life = 0.3) {
    S.platRings.push({
      x: gx,
      y: gy,
      color,
      maxRx,
      maxRy,
      life,
      maxLife: life
    });
  }

  function spawnBlockBump(S, col, row) {
    if (!S.platBumps) S.platBumps = [];
    const existing = S.platBumps.find(b => b.x === col && b.y === row);
    if (existing) {
      existing.life = existing.maxLife;
      return;
    }
    S.platBumps.push({ x: col, y: row, life: 0.14, maxLife: 0.14 });
  }

  function spawnTrailDot(S, gx, gy, color) {
    if (!S.platTrail) S.platTrail = [];
    if (S.platTrail.length >= 14) S.platTrail.shift();
    S.platTrail.push({
      x: gx,
      y: gy,
      color,
      life: 0.22,
      maxLife: 0.22
    });
  }

  function collectCoinAt(S, api, tx, ty, fromBump = false) {
    if (S.playGrid[ty]?.[tx] !== "o") return false;
    S.playGrid[ty][tx] = ".";
    S.coinsGot++;
    let streak = 1;
    if (S.plat) {
      S.plat.coinStreak = (S.plat.coinStreakTimer > 0 ? S.plat.coinStreak || 0 : 0) + 1;
      S.plat.coinStreakTimer = 2.4;
      streak = S.plat.coinStreak;
    }
    const cx = tx + 0.5;
    const cy = ty + 0.5;
    spawnCoinBounce(S, cx, cy, fromBump ? 0 : null);
    emitBurst(S, api, cx, cy, "#E5A93C");
    let remainingGridCoins = 0;
    for (let r = 0; r < S.playGrid.length; r++) {
      const row = S.playGrid[r];
      for (let c = 0; c < row.length; c++) {
        if (row[c] === "o") {
          remainingGridCoins++;
          break;
        }
      }
      if (remainingGridCoins > 0) break;
    }
    const clearedAllCoins = remainingGridCoins === 0 && (S.platInitialCoins || 0) >= 2 && !S.platAllCoinsGot;
    const semi = COIN_STREAK_SEMITONES[Math.min(streak - 1, COIN_STREAK_SEMITONES.length - 1)];
    const pitch = Math.pow(2, semi / 12);
    playSfx("coin", streak > 1 ? { pitch } : undefined);
    if (clearedAllCoins) {
      S.platAllCoinsGot = true;
      spawnRing(S, cx, cy, "#E4BE5E", 0.78, 0.34, 0.42);
      emitBurst(S, api, cx, cy - 0.15, "#F5D782");
      emitPop(S, api, cx, cy - 0.45, "ALL COINS!", "#D69424", 1.22);
      playSfx("boost", { pitch: 1.26 });
    } else {
      const popLabel = fromBump
        ? "BUMP +1!"
        : streak >= 2
          ? `${streak}x STREAK!`
          : "+1";
      const popScale = fromBump ? 1.08 : streak >= 4 ? 1.16 : streak >= 3 ? 1.12 : streak >= 2 ? 1.06 : 1;
      emitPop(S, api, cx, cy - 0.4, popLabel, "#E5A93C", popScale);
    }
    api.emitHud();
    return true;
  }

  function defeatFoe(S, api, f, labelText, fromBump = false, stompCombo = 1) {
    f.alive = false;
    f.squashed = 0.38;
    const combo = fromBump ? 1 : Math.max(1, stompCombo || 1);
    const bonusCoins = Math.min(3, combo);
    S.coinsGot += bonusCoins;
    S.coinsTotal += bonusCoins;
    for (let i = 0; i < bonusCoins; i++) {
      const offset = i - (bonusCoins - 1) * 0.5;
      const vxSpread =
        bonusCoins === 1
          ? (Math.random() - 0.5) * 1.6
          : offset * 1.55 + (Math.random() - 0.5) * 0.25;
      spawnCoinBounce(S, f.x + offset * 0.14, f.y - 0.18 - i * 0.05, vxSpread);
    }
    const accentCol = combo >= 3 ? "#D98A1C" : combo === 2 ? "#2B9EB3" : "#4B9F78";
    spawnDust(S, f.x, f.y + FOE_HH, 6 + (bonusCoins - 1) * 2, 2.2);
    spawnRing(S, f.x, f.y + (fromBump ? 0.1 : 0.22), accentCol, 0.58 + (bonusCoins - 1) * 0.08, 0.24, 0.34);
    emitBurst(S, api, f.x, f.y, accentCol);
    const resolvedLabel =
      labelText ||
      (fromBump
        ? "BUMP KO! +1"
        : combo >= 3
          ? `${combo}x AIR COMBO! +${bonusCoins}`
          : combo === 2
            ? "2x CHAIN! +2"
            : "STOMP! +1");
    const popScale = combo >= 3 ? 1.28 : combo === 2 ? 1.18 : fromBump ? 1.1 : 1.06;
    emitPop(S, api, f.x, f.y - 0.44, resolvedLabel, accentCol, popScale);
    if (typeof api.shake === "function") api.shake(combo >= 2 ? 5 : 4);
    const stompPitch = combo > 1 ? Math.pow(2, Math.min(combo - 1, 5) * 2 / 12) : null;
    playSfx("stomp", stompPitch ? { pitch: stompPitch } : undefined);
    api.emitHud();
  }

  function isVisiblePlatformTile(grid, x, y) {
    const rows = grid.length;
    if (!rows || y < 0 || y >= rows) return false;
    const cols = (grid[0] && grid[0].length) || 0;
    if (x < 0 || x >= cols) return false;
    if (grid[y]?.[x] !== "#") return false;
    // Never draw the outer ceiling border (open sky!)
    if (y === 0) return false;
    // Bottom row is continuous earth/ground
    if (y === rows - 1) return true;
    // Left/right outer border walls stay invisible sky unless an interior ledge connects into them
    if (x === 0) return grid[y]?.[1] === "#";
    if (x === cols - 1) return grid[y]?.[cols - 2] === "#";
    return true;
  }

  function getFloatingUndersideType(grid, x, y) {
    if (!isVisiblePlatformTile(grid, x, y)) return null;
    const rows = grid.length;
    if (y === rows - 1) return null;
    if (isVisiblePlatformTile(grid, x, y + 1)) return null;
    if (!isVisiblePlatformTile(grid, x, y - 1)) return "thin";
    // Scan the entire contiguous horizontal floating-underside run on row y:
    // if ANY tile in the run is a 1-row floating bridge (!hasTop), align the whole contiguous underside
    // flush to "thin" (0.74 * tile) so remixed-maze bridges & stepped shelves have zero bottom notches,
    // while standalone multi-row floating islands (every tile hasTop) keep chunky "island" (0.86 * tile) depth.
    const cols = (grid[0] && grid[0].length) || 0;
    for (let c = x - 1; c >= 0; c--) {
      if (!isVisiblePlatformTile(grid, c, y) || isVisiblePlatformTile(grid, c, y + 1)) break;
      if (!isVisiblePlatformTile(grid, c, y - 1)) return "thin";
    }
    for (let c = x + 1; c < cols; c++) {
      if (!isVisiblePlatformTile(grid, c, y) || isVisiblePlatformTile(grid, c, y + 1)) break;
      if (!isVisiblePlatformTile(grid, c, y - 1)) return "thin";
    }
    return "island";
  }

  function get25DDepths(tile) {
    return {
      sideDepth: Math.max(5, Math.round(tile * 0.16)),
      topDepth: Math.max(4, Math.round(tile * 0.14))
    };
  }

  function drawPlatformTile(S, ctx, x, y, px, py, tile, pal, hasBackdrop = false, darkStage = false) {
    const grid = S.playGrid;
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;

    if (!isVisiblePlatformTile(grid, x, y)) {
      return;
    }

    // Apply snappy Mario block-bump lift if this platform tile was just head-bumped
    let bumpLift = 0;
    if (S.platBumps && S.platBumps.length) {
      const bump = S.platBumps.find(b => b.x === x && b.y === y);
      if (bump) {
        const prog = 1 - clamp(bump.life / bump.maxLife, 0, 1);
        bumpLift = Math.sin(prog * Math.PI) * tile * 0.22;
      }
    }

    const isBottomGround = y === rows - 1;
    const hasTop = isVisiblePlatformTile(grid, x, y - 1);
    const hasBottom = isBottomGround || isVisiblePlatformTile(grid, x, y + 1);
    const hasLeft = x === 0 ? true : isVisiblePlatformTile(grid, x - 1, y);
    const hasRight = x === cols - 1 ? true : isVisiblePlatformTile(grid, x + 1, y);
    const hasUpperLeft = x > 0 && y > 0 && isVisiblePlatformTile(grid, x - 1, y - 1);
    const hasUpperRight = x + 1 < cols && y > 0 && isVisiblePlatformTile(grid, x + 1, y - 1);
    const hasLowerRight = x + 1 < cols && y + 1 < rows && isVisiblePlatformTile(grid, x + 1, y + 1);
    const isThinFloating = !hasTop && !hasBottom;
    const isIslandBottom = hasTop && !hasBottom;
    const isFloatingUnderside = isThinFloating || isIslandBottom;
    const undersideType = getFloatingUndersideType(grid, x, y);
    const isFlushThinUnderside = undersideType === "thin";

    const { sideDepth, topDepth } = get25DDepths(tile);

    // Seamless full-bleed ground & edge-connected ledges (scales generously for full-screen stages!)
    const bleedEdge = Math.max(240, tile * 8);
    const bleedLeft = x === 0 ? bleedEdge : 0;
    const bleedRight = x === cols - 1 ? bleedEdge : 0;
    const bleedBottom = isBottomGround ? Math.max(200, tile * 6) : 0;
    const overlapL = hasLeft && x > 0 ? 0.8 : 0;
    const overlapR = hasRight && x < cols - 1 ? 0.8 : 0;
    const overlapT = hasTop ? 0.8 : 0;
    const overlapB = hasBottom && !isBottomGround ? 0.8 : 0;

    const rx = px - bleedLeft - overlapL;
    const ry = py - bumpLift - overlapT;
    const rw = tile + bleedLeft + bleedRight + overlapL + overlapR;
    const rh = isFlushThinUnderside
      ? tile * 0.74 + overlapT
      : isIslandBottom
        ? tile * 0.86 + overlapT
        : tile + bleedBottom + overlapT + overlapB;

    const rOuter = Math.max(5, Math.round(tile * 0.2));
    const rBottom = isFloatingUnderside ? Math.max(6, Math.round(tile * 0.24)) : rOuter;
    const radii = [
      !hasTop && !hasLeft ? rOuter : 0,
      !hasTop && !hasRight ? Math.max(3, Math.round(rOuter * 0.5)) : 0,
      !hasBottom && !hasRight ? Math.max(4, Math.round(rBottom * 0.65)) : 0,
      !hasBottom && !hasLeft ? rBottom : 0
    ];

    const capH = Math.max(7, Math.round(tile * 0.25));
    const capY = py - bumpLift;
    const bodySideColor = isThinFloating ? (pal.ledgeSide || pal.ledgeShade) : (pal.soilSide || pal.soilDark);
    const capSideColor = pal.capSide || pal.capShade;
    const capTopColor = pal.capTop || pal.capHighlight;

    ctx.save();

    // 1. Seamless single-pass 2.5D directional drop shadow across the entire contiguous floating ledge/island (zero internal vertical tile seams!)
    const startsShadowRun =
      isFloatingUnderside &&
      (x === 0 || getFloatingUndersideType(grid, x - 1, y) !== undersideType);
    if (startsShadowRun) {
      let runEnd = x;
      while (runEnd + 1 < cols && getFloatingUndersideType(grid, runEnd + 1, y) === undersideType) {
        runEnd++;
      }
      const runHasLeftBlock = x === 0 || isVisiblePlatformTile(grid, x - 1, y);
      const runHasRightBlock = runEnd === cols - 1 || isVisiblePlatformTile(grid, runEnd + 1, y);
      const runBleedL = x === 0 ? bleedEdge : 0;
      const runBleedR = runEnd === cols - 1 ? bleedEdge : 0;
      const shDx = Math.round(sideDepth * 0.72);
      const shDy = Math.max(5, Math.round(topDepth * 1.15));
      const runLeftX = px - runBleedL;
      const runRightX = px + (runEnd - x + 1) * tile + runBleedR;
      const shLeft = runLeftX + (runHasLeftBlock ? 0 : shDx);
      const shRight = runRightX + (runHasRightBlock ? 0 : Math.round(sideDepth * 0.85));
      const shW = Math.max(4, shRight - shLeft);
      const shH = Math.max(7, Math.round(tile * 0.22));
      const baseBottomY = py + (undersideType === "thin" ? tile * 0.74 : tile * 0.86);
      const shRadii = [
        0,
        0,
        runHasRightBlock ? 0 : rBottom,
        runHasLeftBlock ? 0 : rBottom
      ];

      const shRgb = darkStage ? "10, 6, 22" : hasBackdrop ? "26, 20, 44" : "38, 32, 64";
      const contactTopA = darkStage ? 0.34 : hasBackdrop ? 0.24 : 0.14;
      const penumbraTopA = darkStage ? 0.22 : hasBackdrop ? 0.15 : 0.085;
      const penumbraY = baseBottomY - 2;
      const penumbraH = shH + Math.round(shDy * 0.65) + 3;
      const penGrad = ctx.createLinearGradient(0, penumbraY, 0, penumbraY + penumbraH);
      penGrad.addColorStop(0, `rgba(${shRgb}, ${penumbraTopA})`);
      penGrad.addColorStop(0.58, `rgba(${shRgb}, ${(penumbraTopA * 0.55).toFixed(3)})`);
      penGrad.addColorStop(1, `rgba(${shRgb}, 0)`);
      ctx.fillStyle = penGrad;
      ctx.beginPath();
      ctx.roundRect(shLeft, penumbraY, shW, penumbraH, shRadii);
      ctx.fill();

      // Tighter ambient-occlusion contact shadow darkest right under the floating underside (fades smoothly downward!)
      const contactY = baseBottomY - 3;
      const contactH = Math.max(6, Math.round(shH * 0.72));
      const contactGrad = ctx.createLinearGradient(0, contactY, 0, contactY + contactH);
      contactGrad.addColorStop(0, `rgba(${shRgb}, ${contactTopA})`);
      contactGrad.addColorStop(0.65, `rgba(${shRgb}, ${(contactTopA * 0.45).toFixed(3)})`);
      contactGrad.addColorStop(1, `rgba(${shRgb}, 0)`);
      ctx.fillStyle = contactGrad;
      ctx.beginPath();
      ctx.roundRect(
        shLeft + (runHasLeftBlock ? 0 : 1),
        contactY,
        Math.max(4, shW - (runHasLeftBlock ? 0 : 1) - (runHasRightBlock ? 0 : 2)),
        contactH,
        shRadii
      );
      ctx.fill();
    }

    // 2. Darker 2.5D right-side extruded depth face (lit from top-left -> right face is in shade!)
    if (!hasRight) {
      const sideFrontX = rx + rw;
      const sideBackX = sideFrontX + sideDepth;
      // If a floating shelf juts out immediately to the upper-right, tuck the pillar's right-side face cleanly
      // right up to the underside of that shelf so there is zero horizontal notch or diagonal overlap!
      const upperRightUnderside =
        hasTop && hasUpperRight ? getFloatingUndersideType(grid, x + 1, y - 1) : null;
      const overhangGap =
        upperRightUnderside === "thin"
          ? tile * 0.26
          : upperRightUnderside === "island"
            ? tile * 0.14
            : 0;
      const sideTopFrontY = hasTop ? ry - overhangGap : capY;
      const sideTopBackY = overhangGap > 0 ? sideTopFrontY : sideTopFrontY - topDepth;
      // When a lower step meets our bottom-right corner (hasLowerRight), terminate cleanly at py + tile so the seam meets the step's 2.5D top deck
      const sideBotFrontY = hasLowerRight ? py - bumpLift + tile : ry + rh;
      const sideBotBackY = sideBotFrontY - topDepth;

      // Lower earth / platform body right-side face (horizontal depth gradient avoids vertical seams on stacked cliffs!)
      const sideGrad = ctx.createLinearGradient(sideFrontX, sideTopFrontY, sideBackX, sideTopFrontY);
      sideGrad.addColorStop(0, bodySideColor);
      sideGrad.addColorStop(1, mixHex(bodySideColor, "#1F1A30", 0.22));
      ctx.fillStyle = sideGrad;
      ctx.beginPath();
      ctx.moveTo(sideFrontX - (hasTop ? 0 : 1), sideTopFrontY + (hasTop ? 0 : 1));
      ctx.lineTo(sideBackX, sideTopBackY);
      ctx.lineTo(sideBackX, sideBotBackY);
      ctx.lineTo(sideFrontX - (hasBottom ? 0 : 2), sideBotFrontY - (hasBottom ? 0 : 1));
      ctx.closePath();
      ctx.fill();

      // Upper turf / frosting cap right-side face (when top is exposed)
      if (!hasTop) {
        const capBotFrontY = Math.min(sideBotFrontY, capY + capH - 1.5);
        const capBotBackY = capBotFrontY - topDepth;
        ctx.fillStyle = capSideColor;
        ctx.beginPath();
        ctx.moveTo(sideFrontX - 1, capY);
        ctx.lineTo(sideBackX, capY - topDepth);
        ctx.lineTo(sideBackX, capBotBackY);
        ctx.lineTo(sideFrontX - 1, capBotFrontY);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 3. Main front earth / platform body face (solid on interior stacked rows for zero horizontal seams; subtle sunlit top gradient on exposed top rows)
    const frontBase = isThinFloating ? pal.ledgeBody : pal.soil;
    if (hasTop) {
      ctx.fillStyle = frontBase;
    } else {
      const frontLight = mixHex(frontBase, "#FFFFFF", 0.06);
      const frontGrad = ctx.createLinearGradient(rx, ry, rx, ry + Math.min(rh, tile * 1.4));
      frontGrad.addColorStop(0, frontLight);
      frontGrad.addColorStop(1, frontBase);
      ctx.fillStyle = frontGrad;
    }
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, radii);
    ctx.fill();

    // Bottom depth shade on floating ledges, island undersides, or deep earth
    if (isFloatingUnderside) {
      const shadeH = Math.max(5, tile * 0.17);
      ctx.fillStyle = isThinFloating ? pal.ledgeShade : pal.soilDark;
      ctx.beginPath();
      ctx.roundRect(rx, ry + rh - shadeH, rw, shadeH, [
        0,
        0,
        !hasRight ? Math.max(4, Math.round(rBottom * 0.65)) : 0,
        !hasLeft ? rBottom : 0
      ]);
      ctx.fill();
    } else if (!isBottomGround && !isVisiblePlatformTile(grid, x, y + 1)) {
      ctx.fillStyle = pal.soilDark;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(rx, ry + tile * 0.55, rw, tile * 0.45 + overlapB);
      ctx.globalAlpha = 1;
    } else if (isBottomGround) {
      // Deeper lower earth band on bottom ground
      ctx.fillStyle = pal.soilDark;
      ctx.globalAlpha = 0.34;
      ctx.fillRect(rx, py - bumpLift + tile * 0.62, rw, rh - tile * 0.62);
      ctx.globalAlpha = 1;
    }

    // Subtle sunlit rim highlight on exposed left cliff/ledge edge (facing top-left light!)
    if (!hasLeft) {
      ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
      ctx.fillRect(rx + 0.8, ry + (!hasTop ? capH : 0), 2, Math.max(2, rh - (!hasTop ? capH : 0) - rBottom * 0.5));
    }

    // Crisp subtle crease line separating front face from darker right-side face
    if (!hasRight) {
      ctx.fillStyle = "rgba(32, 26, 54, 0.18)";
      ctx.fillRect(rx + rw - 1.2, ry + (!hasTop ? 2 : 0), 1.4, Math.max(2, rh - (!hasBottom ? rBottom * 0.4 : 0)));
    }

    // Subtle organic pebble / stone specks inside soil/platform body (deterministic per tile)
    const hash = (x * 37 + y * 73) % 11;
    ctx.fillStyle = pal.soilSpeck;
    const speckY = isThinFloating ? ry + rh * 0.6 : py - bumpLift + tile * 0.56;
    const speckX = px + tile * (0.26 + (hash % 5) * 0.12);
    ctx.beginPath();
    ctx.ellipse(speckX, speckY, tile * 0.1, tile * 0.055, 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (hash % 2 === 0 && !isThinFloating) {
      ctx.beginPath();
      ctx.ellipse(px + tile * 0.72, py - bumpLift + tile * 0.78, tile * 0.075, tile * 0.045, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Exposed walkable 2.5D lighter top deck + front turf/frosting overhang!
    if (!hasTop) {
      const capOverL = hasLeft ? 0 : 1.2;
      const capOverR = hasRight ? 0 : 0.6;
      // When abutting a taller cliff on the upper-left, start cap & 2.5D deck flush at px so they never poke across the cliff's vertical crease
      const capX = hasUpperLeft ? px : rx - capOverL;
      const capW = hasUpperLeft
        ? tile + bleedRight + overlapR + capOverR
        : rw + capOverL + capOverR;
      const capRadii = [
        !hasLeft ? Math.max(3, Math.round(rOuter * 0.65)) : 0,
        !hasRight ? Math.max(2, Math.round(rOuter * 0.35)) : 0,
        !hasRight ? Math.max(3, Math.round(capH * 0.4)) : 0,
        !hasLeft ? Math.max(4, Math.round(capH * 0.45)) : 0
      ];

      // Subtle underside shadow right below front turf lip
      ctx.fillStyle = pal.capShade;
      ctx.beginPath();
      ctx.roundRect(capX, capY + 2, capW, capH, capRadii);
      ctx.fill();

      // Front turf / frosting overhang face
      ctx.fillStyle = pal.cap;
      ctx.beginPath();
      ctx.roundRect(capX, capY, capW, capH - 1.5, capRadii);
      ctx.fill();

      const aboveCh = y > 0 ? grid[y - 1]?.[x] : ".";
      const hazardAbove = y > 0 && isHazardAt(S, x, y - 1);

      // Cute scalloped grass/icing dips along the bottom of the front cap (skip beneath floor hazard basins so pools sit flush!)
      if (!hazardAbove) {
        ctx.fillStyle = pal.cap;
        const dipR = Math.max(2.6, tile * 0.085);
        ctx.beginPath();
        ctx.arc(px + tile * 0.28, capY + capH - 2, dipR, 0, Math.PI);
        ctx.arc(px + tile * 0.72, capY + capH - 2, dipR * 0.85, 0, Math.PI);
        ctx.fill();
      }

      // Lighter 2.5D sunlit top deck face receding up-and-right (vertical gradient avoids per-tile seams!)
      const deckFrontL = capX;
      const deckFrontR = capX + capW;
      const deckBackL = deckFrontL + sideDepth - (hasLeft && !hasUpperLeft ? 1.1 : 0);
      const deckBackR = hasUpperRight ? rx + rw : deckFrontR + sideDepth + (hasRight ? 1.1 : 0);
      const deckBackY = capY - topDepth;

      const topGrad = ctx.createLinearGradient(0, deckBackY, 0, capY + 1);
      topGrad.addColorStop(0, pal.capHighlight || capTopColor);
      topGrad.addColorStop(0.65, capTopColor);
      topGrad.addColorStop(1, mixHex(capTopColor, pal.cap, 0.2));

      ctx.fillStyle = topGrad;
      ctx.beginPath();
      ctx.moveTo(deckFrontL, capY + 1);
      ctx.lineTo(deckBackL, deckBackY);
      ctx.lineTo(deckBackR, deckBackY);
      ctx.lineTo(deckFrontR, capY + 1);
      ctx.closePath();
      ctx.fill();

      // Warm top-left sunlit rim on exposed left edge of the 2.5D deck
      if (!hasLeft) {
        ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(deckFrontL + 0.5, capY);
        ctx.lineTo(deckBackL + 0.5, deckBackY + 0.5);
        ctx.stroke();
      }

      // Crisp sunlit front-top edge sheen where top deck meets front face
      ctx.fillStyle = pal.capHighlight || capTopColor;
      ctx.globalAlpha = 0.68;
      ctx.fillRect(
        deckFrontL + (hasLeft ? 0 : 2),
        capY - 0.5,
        Math.max(2, capW - (hasLeft ? 0 : 2) - (hasRight ? 0 : 1)),
        Math.max(1.5, tile * 0.045)
      );
      ctx.globalAlpha = 1;

      // Soft directional shadow cast onto this deck when a higher cliff stands immediately to the upper-left
      if (hasUpperLeft) {
        const shGrad = ctx.createLinearGradient(deckFrontL, capY, deckFrontL + tile * 0.62, deckBackY);
        shGrad.addColorStop(0, "rgba(34, 28, 58, 0.22)");
        shGrad.addColorStop(1, "rgba(34, 28, 58, 0)");
        ctx.fillStyle = shGrad;
        ctx.beginPath();
        ctx.moveTo(deckFrontL, capY + 1);
        ctx.lineTo(deckBackL, deckBackY);
        ctx.lineTo(Math.min(deckBackR, deckBackL + tile * 0.55), deckBackY);
        ctx.lineTo(Math.min(deckFrontR, deckFrontL + tile * 0.48), capY + 1);
        ctx.closePath();
        ctx.fill();
      }

      // Occasional tiny decorative grass blade / storybook wildflower (or frost/mineral glint on snow/lava/space/castle) on the 2.5D top deck (skip beneath floor hazard basins!)
      const deckMidY = capY - topDepth * 0.42;
      if (hazardAbove) {
        // Darkened recessed basin shadow where lava/water/spikes sit carved into the ground
        ctx.fillStyle = "rgba(38, 24, 34, 0.28)";
        ctx.beginPath();
        ctx.moveTo(deckFrontL, capY + 1);
        ctx.lineTo(deckBackL, deckBackY);
        ctx.lineTo(deckBackR, deckBackY);
        ctx.lineTo(deckFrontR, capY + 1);
        ctx.closePath();
        ctx.fill();
      } else if (aboveCh === "." || aboveCh === "P") {
        const activeTheme = THEME_ALIASES[getActiveSwatch(S)] || getActiveSwatch(S);
        const isMineralOrSnow =
          activeTheme === "snow" ||
          activeTheme === "lava" ||
          activeTheme === "space" ||
          activeTheme === "castle";
        if (isMineralOrSnow) {
          if (hash === 2 || hash === 7) {
            const cx = px + tile * (hash === 2 ? 0.68 : 0.3);
            const cr = Math.max(2.1, tile * 0.056);
            ctx.fillStyle = activeTheme === "snow" ? "rgba(255, 255, 255, 0.88)" : (pal.accentBloom || "#E8C496");
            ctx.beginPath();
            ctx.moveTo(cx, deckMidY - cr * 1.45);
            ctx.lineTo(cx + cr * 0.8, deckMidY - cr * 0.45);
            ctx.lineTo(cx, deckMidY + cr * 0.35);
            ctx.lineTo(cx - cr * 0.8, deckMidY - cr * 0.45);
            ctx.closePath();
            ctx.fill();
          }
        } else {
          if ((x + y) % 3 === 1) {
            ctx.fillStyle = pal.cap;
            ctx.beginPath();
            ctx.moveTo(px + tile * 0.38, deckMidY + 1);
            ctx.lineTo(px + tile * 0.43, deckMidY - Math.max(3, tile * 0.095));
            ctx.lineTo(px + tile * 0.48, deckMidY + 1);
            ctx.closePath();
            ctx.fill();
          }
          if (hash === 2 || hash === 7) {
            const fx = px + tile * (hash === 2 ? 0.7 : 0.28);
            ctx.fillStyle = pal.capShade;
            ctx.fillRect(fx - 0.8, deckMidY - Math.max(3, tile * 0.085), 1.6, Math.max(3, tile * 0.085));
            ctx.fillStyle = pal.accentBloom || "#FFF099";
            ctx.beginPath();
            ctx.arc(fx, deckMidY - Math.max(3.5, tile * 0.105), Math.max(2, tile * 0.052), 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
    }

    // Subtle crisp storybook contour around exposed platform edges when a painted AI backdrop or 3D diorama is active
    if (hasBackdrop) {
      ctx.strokeStyle = darkStage ? "rgba(255, 250, 240, 0.16)" : "rgba(32, 24, 52, 0.2)";
      ctx.lineWidth = 1.1;
      if (!hasTop) {
        const contourBackL = (hasUpperLeft ? px : rx) + sideDepth - (hasLeft && !hasUpperLeft ? 1.1 : 0);
        const contourBackR = hasUpperRight ? rx + rw : rx + rw + sideDepth + (hasRight ? 1.1 : 0);
        ctx.beginPath();
        ctx.moveTo(contourBackL, capY - topDepth + 0.5);
        ctx.lineTo(contourBackR, capY - topDepth + 0.5);
        ctx.stroke();
      }
      if (isFloatingUnderside) {
        ctx.beginPath();
        ctx.moveTo(rx + (!hasLeft ? rBottom * 0.6 : 0), ry + rh - 0.4);
        ctx.lineTo(rx + rw - (!hasRight ? rBottom * 0.4 : 0), ry + rh - 0.4);
        ctx.stroke();
      }
      if (isThinFloating && !hasLeft) {
        ctx.beginPath();
        ctx.moveTo(rx, capY);
        ctx.lineTo(rx + sideDepth, capY - topDepth);
        ctx.stroke();
      }
    }

    ctx.restore();
  }

  function drawStarPath(ctx, rOuter, rInner) {
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? rOuter : rInner;
      const sx = Math.cos(ang) * r;
      const sy = Math.sin(ang) * r;
      if (i === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    }
    ctx.closePath();
  }

  function drawFacetedStarCoin25D(ctx, r, phaseAngle, tile) {
    const rawCos = Math.cos(phaseAngle);
    const rawSin = Math.sin(phaseAngle);
    const faceScale = Math.max(0.18, Math.abs(rawCos));
    const edgeDir = rawSin >= 0 ? 1 : -1;
    const edgeW = (1 - faceScale) * r * 0.44;
    const shiftX = -edgeDir * edgeW * 0.5;
    const backX = shiftX + edgeDir * Math.max(1.2, edgeW);
    const rx = r * faceScale;

    // 1. Extruded 3D metallic bronze rim band behind front face
    const rimGrad = ctx.createLinearGradient(0, -r, 0, r);
    rimGrad.addColorStop(0, "#BA842E");
    rimGrad.addColorStop(0.28, "#F2C96B");
    rimGrad.addColorStop(0.62, "#9C6C24");
    rimGrad.addColorStop(1, "#784F14");
    ctx.fillStyle = rimGrad;
    ctx.beginPath();
    ctx.ellipse(backX, 1.1, rx, r, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(Math.min(shiftX, backX), -r + 0.5, Math.abs(backX - shiftX), r * 2 - 1);

    if (faceScale < 0.82 && Math.abs(backX - shiftX) > 1.6) {
      ctx.strokeStyle = "rgba(92, 58, 12, 0.42)";
      ctx.lineWidth = 0.9;
      for (const frac of [-0.52, 0, 0.52]) {
        const my = frac * r;
        const span = Math.sqrt(Math.max(0, 1 - frac * frac)) * rx * 0.35;
        ctx.beginPath();
        ctx.moveTo(shiftX + edgeDir * span, my);
        ctx.lineTo(backX + edgeDir * span, my + 0.9);
        ctx.stroke();
      }
    }

    // 2. Scaled 2.5D beveled gold coin face + two-tone faceted 5-point center star
    ctx.save();
    ctx.translate(shiftX, 0);
    ctx.scale(faceScale, 1);

    const coinGrad = ctx.createLinearGradient(-r, -r, r, r);
    coinGrad.addColorStop(0, "#FFF7CC");
    coinGrad.addColorStop(0.45, "#F0C451");
    coinGrad.addColorStop(1, "#C48A26");
    ctx.fillStyle = coinGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#9C691C";
    ctx.lineWidth = Math.max(1.4, tile * 0.042);
    ctx.stroke();

    // Recessed warm-gold inner dish + sunlit inner bevel
    ctx.fillStyle = "rgba(184, 126, 30, 0.22)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "rgba(255, 251, 232, 0.88)";
    ctx.lineWidth = Math.max(1.2, tile * 0.038);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.75, 0, Math.PI * 2);
    ctx.stroke();

    // Two-tone faceted 5-point star emblem (#FFFDF0 lit half + #E5B242 shaded half)
    const starOuter = r * 0.52;
    const starInner = r * 0.24;
    ctx.save();
    drawStarPath(ctx, starOuter, starInner);
    ctx.fillStyle = "#E5B242";
    ctx.fill();
    ctx.clip();

    ctx.fillStyle = "#FFFDF0";
    ctx.beginPath();
    ctx.moveTo(0, -starOuter * 1.2);
    ctx.lineTo(-starOuter * 1.2, -starOuter * 1.2);
    ctx.lineTo(-starOuter * 1.2, starOuter * 1.2);
    ctx.lineTo(starOuter * 0.35, starOuter * 1.2);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = "rgba(150, 98, 22, 0.65)";
    ctx.lineWidth = Math.max(0.9, tile * 0.025);
    drawStarPath(ctx, starOuter, starInner);
    ctx.stroke();

    // Sweeping diagonal white specular highlight band across the spinning coin
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.91, 0, Math.PI * 2);
    ctx.clip();
    const sweepOffset = rawSin * r * 0.65;
    ctx.fillStyle = "rgba(255, 255, 255, 0.42)";
    ctx.beginPath();
    ctx.moveTo(-r * 0.95 + sweepOffset, -r);
    ctx.lineTo(-r * 0.48 + sweepOffset, -r);
    ctx.lineTo(r * 0.32 + sweepOffset, r);
    ctx.lineTo(-r * 0.15 + sweepOffset, r);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawPlatformCoin(S, _api, ctx, x, y, px, py, tile, ts) {
    const phaseAngle = prefersReducedMotion() ? x * 0.85 : (ts || 0) / 290 + x * 0.85;
    const faceScale = Math.max(0.18, Math.abs(Math.cos(phaseAngle)));
    const bobPhase = prefersReducedMotion() ? 0 : Math.sin((ts || 0) / 240 + x * 0.9);
    const bob = bobPhase * Math.max(2, tile * 0.065);
    const cx = px + tile / 2;
    const cy = py + tile / 2 + bob;
    const r = tile * 0.28;
    const { topDepth } = get25DDepths(tile);
    const floorDirectlyBelow = y + 1 < S.playGrid.length && S.playGrid[y + 1]?.[x] === "#";

    ctx.save();
    const shScale = 1 - bobPhase * 0.14;
    const shY = floorDirectlyBelow ? py + tile - topDepth * 0.32 : py + tile * 0.92;
    ctx.fillStyle = floorDirectlyBelow ? "rgba(35, 30, 56, 0.19)" : "rgba(35, 30, 56, 0.11)";
    ctx.beginPath();
    ctx.ellipse(
      cx + 2,
      shY,
      r * 0.76 * shScale * (0.68 + faceScale * 0.32),
      Math.max(2.2, tile * 0.052) * shScale,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.translate(cx, cy);

    // Warm golden radial aura
    const glow = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, r * 1.52);
    glow.addColorStop(0, "rgba(250, 214, 105, 0.32)");
    glow.addColorStop(1, "rgba(250, 214, 105, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.52, 0, Math.PI * 2);
    ctx.fill();

    drawFacetedStarCoin25D(ctx, r, phaseAngle, tile);

    // Crisp 4-point corner sparkle glint
    const glint = prefersReducedMotion() ? 0.8 : Math.sin((ts || 0) / 280 + x * 1.9);
    if (glint > 0.42) {
      const gs = Math.max(2.4, tile * 0.078) * ((glint - 0.42) / 0.58);
      ctx.save();
      ctx.translate(r * 0.74, -r * 0.72);
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.beginPath();
      ctx.moveTo(0, -gs);
      ctx.lineTo(gs * 0.3, -gs * 0.3);
      ctx.lineTo(gs, 0);
      ctx.lineTo(gs * 0.3, gs * 0.3);
      ctx.lineTo(0, gs);
      ctx.lineTo(-gs * 0.3, gs * 0.3);
      ctx.lineTo(-gs, 0);
      ctx.lineTo(-gs * 0.3, -gs * 0.3);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  function drawGoalFlagpole(S, _api, ctx, x, y, px, py, tile, ts) {
    const { topDepth } = get25DDepths(tile);
    const hasFloorBelow = y + 1 < S.playGrid.length && S.playGrid[y + 1]?.[x] === "#";
    const allCoins = Boolean(S.platAllCoinsGot);
    const poleX = px + tile * 0.31;
    const baseY = hasFloorBelow ? py + tile - topDepth * 0.22 : py + tile;
    const topY = py + tile * 0.13;
    const wave = prefersReducedMotion() ? 0 : Math.sin((ts || 0) / 210) * tile * 0.06;

    ctx.save();
    if (hasFloorBelow) {
      ctx.fillStyle = "rgba(35, 30, 56, 0.22)";
      ctx.beginPath();
      ctx.ellipse(poleX + tile * 0.12, baseY + 1, tile * 0.26, Math.max(2.5, tile * 0.058), 0, 0, Math.PI * 2);
      ctx.fill();

      // Sculpted 2.5D stepped summit pedestal with golden collar
      const pedW = tile * 0.38;
      const pedH = tile * 0.12;
      ctx.fillStyle = "#3E365C";
      ctx.beginPath();
      ctx.roundRect(poleX - pedW / 2 + 2, baseY - pedH + 1, pedW, pedH, 3.5);
      ctx.fill();
      ctx.fillStyle = "#69608E";
      ctx.beginPath();
      ctx.roundRect(poleX - pedW / 2, baseY - pedH, pedW, pedH * 0.72, 3.5);
      ctx.fill();
      ctx.fillStyle = "#E8C35A";
      ctx.beginPath();
      ctx.roundRect(poleX - pedW * 0.32, baseY - pedH - tile * 0.032, pedW * 0.64, tile * 0.048, 2);
      ctx.fill();
    } else {
      ctx.fillStyle = "rgba(38, 32, 64, 0.14)";
      ctx.beginPath();
      ctx.ellipse(poleX + 3, baseY + 2, tile * 0.28, tile * 0.068, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
      ctx.strokeStyle = "rgba(124, 116, 189, 0.28)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(poleX - tile * 0.12, baseY - tile * 0.08, tile * 0.11, 0, Math.PI * 2);
      ctx.arc(poleX + tile * 0.02, baseY - tile * 0.11, tile * 0.13, 0, Math.PI * 2);
      ctx.arc(poleX + tile * 0.18, baseY - tile * 0.09, tile * 0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // 2.5D cylindrical metallic flagpole mast
    ctx.strokeStyle = "rgba(52, 44, 86, 0.32)";
    ctx.lineWidth = Math.max(4.6, tile * 0.135);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(poleX + 0.8, baseY - tile * 0.09);
    ctx.lineTo(poleX + 0.8, topY);
    ctx.stroke();

    const mastGrad = ctx.createLinearGradient(poleX - 3, 0, poleX + 3, 0);
    mastGrad.addColorStop(0, "#FFFFFF");
    mastGrad.addColorStop(0.55, "#ECE9F6");
    mastGrad.addColorStop(1, "#C4BDDD");
    ctx.strokeStyle = mastGrad;
    ctx.lineWidth = Math.max(3, tile * 0.092);
    ctx.beginPath();
    ctx.moveTo(poleX, baseY - tile * 0.09);
    ctx.lineTo(poleX, topY);
    ctx.stroke();

    // Waving 2.5D Checkered Summit Banner
    const flagW = tile * 0.58;
    const flagH = tile * 0.36;
    const flagY0 = topY + tile * 0.045;
    const primaryCol = allCoins ? "#E09F2D" : "#D85B72";
    const strokeCol = allCoins ? "#9C6918" : "#99384B";

    const defineBannerPath = () => {
      ctx.beginPath();
      ctx.moveTo(poleX + 1, flagY0);
      ctx.quadraticCurveTo(
        poleX + flagW * 0.48,
        flagY0 + wave,
        poleX + flagW,
        flagY0 + flagH * 0.22 + wave * 0.78
      );
      ctx.lineTo(poleX + flagW * 0.88, flagY0 + flagH * 0.5 + wave * 0.65);
      ctx.lineTo(poleX + flagW, flagY0 + flagH * 0.84 + wave * 0.72);
      ctx.quadraticCurveTo(
        poleX + flagW * 0.48,
        flagY0 + flagH + wave * 0.45,
        poleX + 1,
        flagY0 + flagH
      );
      ctx.closePath();
    };

    ctx.save();
    defineBannerPath();
    ctx.fillStyle = primaryCol;
    ctx.fill();
    ctx.clip();

    // 2x3 waving checkered squares inside clipped banner
    const colsN = 3;
    const rowsN = 2;
    const cellW = (flagW * 0.86) / colsN;
    const cellH = flagH / rowsN;
    ctx.fillStyle = "#FFFDF4";
    for (let r = 0; r < rowsN; r++) {
      for (let c = 0; c < colsN; c++) {
        if ((r + c) % 2 === 1) {
          const cx0 = poleX + 1 + c * cellW;
          const waveShift = wave * ((c + 0.5) / colsN) * 0.65;
          ctx.fillRect(cx0, flagY0 + r * cellH + waveShift - 1, cellW + 0.8, cellH + 1.5);
        }
      }
    }

    // Subtle sunlit top sheen along banner
    ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
    ctx.fillRect(poleX, flagY0 - 4, flagW, flagH * 0.28);
    ctx.restore();

    defineBannerPath();
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = Math.max(1.25, tile * 0.035);
    ctx.stroke();

    // Sculpted 2.5D Golden Star Crest finial atop pole
    const crestR = Math.max(4.6, tile * 0.135);
    ctx.save();
    ctx.translate(poleX, topY - crestR * 0.18);
    ctx.fillStyle = "rgba(244, 200, 88, 0.34)";
    ctx.beginPath();
    ctx.arc(0, 0, crestR * 1.45, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#F5CF62";
    ctx.strokeStyle = "#9C691C";
    ctx.lineWidth = Math.max(1.2, tile * 0.032);
    drawStarPath(ctx, crestR, crestR * 0.46);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFFDF0";
    ctx.beginPath();
    ctx.arc(-crestR * 0.18, -crestR * 0.18, crestR * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawCheckpointFlag(ctx, cp, tile, offX, offY, ts) {
    if (!cp) return;
    const { topDepth } = get25DDepths(tile);
    const px = offX + cp.col * tile;
    const py = offY + cp.row * tile;
    const poleX = px + tile * 0.44;
    const baseY = py + tile - topDepth * 0.24;
    const popBounce = cp.popAnim > 0 ? 1 + Math.sin((1 - cp.popAnim) * Math.PI) * 0.24 : 1;
    const poleH = tile * (cp.activated ? 0.66 : 0.56);
    const wave = cp.activated ? Math.sin((ts || 0) / 210) * tile * 0.045 : 0;

    ctx.save();
    // Soft cast shadow rightward on the 2.5D top deck
    ctx.fillStyle = "rgba(35, 30, 56, 0.18)";
    ctx.beginPath();
    ctx.ellipse(poleX + tile * 0.09, baseY + 1, tile * 0.18, Math.max(2, tile * 0.045), 0, 0, Math.PI * 2);
    ctx.fill();

    // Anchor spring pop at base of post
    ctx.translate(poleX, baseY);
    ctx.scale(popBounce, popBounce);

    // Compact 2.5D marker pedestal
    const pedW = tile * 0.26;
    const pedH = tile * 0.09;
    ctx.fillStyle = cp.activated ? "#3C6E58" : "#565074";
    ctx.beginPath();
    ctx.roundRect(-pedW / 2 + 1.5, -pedH + 1, pedW, pedH, 2.5);
    ctx.fill();
    ctx.fillStyle = cp.activated ? "#5C9C80" : "#7D769E";
    ctx.beginPath();
    ctx.roundRect(-pedW / 2, -pedH, pedW, pedH * 0.7, 2.5);
    ctx.fill();

    // Sleek checkpoint post
    ctx.strokeStyle = "rgba(58, 52, 88, 0.26)";
    ctx.lineWidth = Math.max(3.6, tile * 0.1);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(0, -tile * 0.06);
    ctx.lineTo(0, -poleH);
    ctx.stroke();

    ctx.strokeStyle = "#F6F4FA";
    ctx.lineWidth = Math.max(2.2, tile * 0.068);
    ctx.beginPath();
    ctx.moveTo(0, -tile * 0.06);
    ctx.lineTo(0, -poleH);
    ctx.stroke();

    // Distinct compact checkpoint pennant (muted lavender before touch -> waving sage-teal once activated!)
    const flagW = tile * (cp.activated ? 0.44 : 0.34);
    const flagH = tile * (cp.activated ? 0.28 : 0.23);
    const flagTopY = -poleH + tile * 0.02;
    ctx.fillStyle = cp.activated ? "#58A686" : "#9E96BE";
    ctx.strokeStyle = cp.activated ? "#3D7C62" : "#776E99";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(1, flagTopY);
    if (cp.activated) {
      ctx.quadraticCurveTo(flagW * 0.5, flagTopY + wave, flagW, flagTopY + flagH * 0.5 + wave * 0.7);
      ctx.quadraticCurveTo(flagW * 0.5, flagTopY + flagH + wave * 0.5, 1, flagTopY + flagH);
    } else {
      ctx.lineTo(flagW, flagTopY + flagH * 0.65);
      ctx.lineTo(1, flagTopY + flagH);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Small crisp emblem on the pennant (checkmark dot when active, subtle diamond when resting)
    ctx.fillStyle = cp.activated ? "#FBF6E2" : "rgba(255, 255, 255, 0.75)";
    const ex = flagW * 0.34;
    const ey = flagTopY + flagH * 0.52 + wave * 0.3;
    const er = Math.max(1.8, tile * 0.048);
    ctx.beginPath();
    if (cp.activated) {
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
    } else {
      ctx.moveTo(ex, ey - er);
      ctx.lineTo(ex + er, ey);
      ctx.lineTo(ex, ey + er);
      ctx.lineTo(ex - er, ey);
      ctx.closePath();
    }
    ctx.fill();

    // Top finial bead
    ctx.fillStyle = cp.activated ? "#E4BE5E" : "#D6D0E8";
    ctx.strokeStyle = cp.activated ? "#A8772A" : "#7C74A0";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, -poleH, Math.max(2.8, tile * 0.08), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gentle sage/gold shimmer sparkles once checkpoint is active
    if (cp.activated) {
      for (let i = 0; i < 2; i++) {
        const ang = (ts || 0) / 620 + i * Math.PI;
        const sx = Math.cos(ang) * tile * 0.28 + tile * 0.1;
        const sy = -poleH * 0.6 + Math.sin(ang) * tile * 0.2;
        const alpha = 0.38 + 0.3 * Math.sin((ts || 0) / 240 + i * 2.1);
        ctx.fillStyle = i === 0 ? `rgba(88, 166, 134, ${alpha.toFixed(3)})` : `rgba(228, 190, 94, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(sx, sy, Math.max(1.6, tile * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawFloorHazards(S, ctx, tile, offX, offY, ts) {
    const hazards = S.platHazards;
    if (!Array.isArray(hazards) || !hazards.length) return;
    const { sideDepth, topDepth } = get25DDepths(tile);
    const tSec = (ts || 0) / 1000;

    // Group adjacent floor hazards of the same kind & row into seamless contiguous basins
    const runs = [];
    for (let i = 0; i < hazards.length; i++) {
      const h = hazards[i];
      const prev = runs[runs.length - 1];
      if (prev && prev.row === h.row && prev.kind === h.kind && prev.endCol + 1 === h.col) {
        prev.endCol = h.col;
      } else {
        runs.push({ startCol: h.col, endCol: h.col, row: h.row, kind: h.kind });
      }
    }

    const grid = S.playGrid;
    for (const run of runs) {
      const spanTiles = run.endCol - run.startCol + 1;
      const rx = offX + run.startCol * tile;
      const rw = spanTiles * tile;
      let basinBumpLift = 0;
      if (S.platBumps && S.platBumps.length) {
        const supportRow = run.row + 1;
        for (const b of S.platBumps) {
          if (b.y === supportRow && b.x >= run.startCol && b.x <= run.endCol) {
            const prog = 1 - clamp(b.life / b.maxLife, 0, 1);
            basinBumpLift = Math.max(basinBumpLift, Math.sin(prog * Math.PI) * tile * 0.22);
          }
        }
      }
      const deckY = offY + (run.row + 1) * tile - basinBumpLift;
      const capRecess = Math.max(7, Math.round(tile * 0.22));
      const baseY = deckY + capRecess;
      const surfY = deckY - Math.max(1.2, topDepth * 0.2);
      const poolH = Math.max(8, baseY - surfY);
      const backY = deckY - topDepth;
      const wallLeft = isVisiblePlatformTile(grid, run.startCol - 1, run.row);
      const wallRight = isVisiblePlatformTile(grid, run.endCol + 1, run.row);
      const backL = rx + (wallLeft ? sideDepth : sideDepth * 0.78);
      const backR = wallRight ? rx + rw - 1 : rx + rw + sideDepth * 0.72;
      const curbXs = [];
      if (!wallLeft) curbXs.push(rx);
      if (!wallRight) curbXs.push(rx + rw - 5);

      ctx.save();

      if (run.kind === "lava") {
        // Feathered elliptical warm magma glow rising above the lava pool (zero hard vertical box edges!)
        const glowCx = rx + rw * 0.5 + sideDepth * 0.32;
        const glowCy = surfY - topDepth * 0.25;
        const glowRx = rw * 0.56 + tile * 0.16;
        const glowRy = tile * 0.52;
        ctx.save();
        ctx.translate(glowCx, glowCy);
        ctx.scale(1, glowRy / Math.max(1, glowRx));
        const glowGrad = ctx.createRadialGradient(0, 0, glowRx * 0.18, 0, 0, glowRx);
        glowGrad.addColorStop(0, "rgba(232, 136, 86, 0.28)");
        glowGrad.addColorStop(0.62, "rgba(226, 122, 78, 0.11)");
        glowGrad.addColorStop(1, "rgba(226, 122, 78, 0)");
        ctx.fillStyle = glowGrad;
        ctx.beginPath();
        ctx.arc(0, 0, glowRx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        const steps = Math.max(10, spanTiles * 8);
        const waveAmp = Math.max(1.3, Math.min(2.6, topDepth * 0.34));
        const waveYAt = frac =>
          surfY + Math.sin(frac * spanTiles * Math.PI * 2 + tSec * 3.1) * waveAmp;
        const rBot = Math.max(5, Math.round(tile * 0.14));

        // 2.5D carved molten surface plane receding smoothly up-and-right into the earth top deck
        const deckLavaGrad = ctx.createLinearGradient(0, backY, 0, surfY + 3);
        deckLavaGrad.addColorStop(0, "#A94A35");
        deckLavaGrad.addColorStop(0.45, "#DB7B4E");
        deckLavaGrad.addColorStop(1, "#F2AE72");
        ctx.fillStyle = deckLavaGrad;
        ctx.beginPath();
        ctx.moveTo(rx + (wallLeft ? 1 : 2), surfY + 2);
        ctx.lineTo(backL, backY + 1);
        ctx.lineTo(backR, backY + 1);
        ctx.lineTo(rx + rw - (wallRight ? 1 : 2), surfY + 2);
        ctx.closePath();
        ctx.fill();

        // Warm glowing molten streaks across the receding 2.5D top plane
        ctx.strokeStyle = "rgba(255, 224, 158, 0.42)";
        ctx.lineWidth = 1.3;
        ctx.lineCap = "round";
        for (let c = run.startCol; c <= run.endCol; c++) {
          const sx = offX + (c + 0.22) * tile + sideDepth * 0.44 + Math.sin(tSec * 2.0 + c) * 2.5;
          const sy = backY + (surfY - backY) * 0.52;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + tile * 0.34, sy);
          ctx.stroke();
        }

        // Recessed inner back rim shadow along the carved earth bank
        ctx.strokeStyle = "rgba(86, 32, 24, 0.56)";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(backL, backY + 1.2);
        ctx.lineTo(backR, backY + 1.2);
        ctx.stroke();

        // Soft recessed crater shadow tucked seamlessly into the front earth cap below the lava
        ctx.fillStyle = "rgba(72, 30, 26, 0.42)";
        ctx.beginPath();
        ctx.roundRect(rx + 1, deckY - 1, rw - 2, capRecess + 3.5, [2, 2, rBot, rBot]);
        ctx.fill();

        // Undulating muted terracotta-amber lava front basin sunk smoothly into the ground cap
        const lavaGrad = ctx.createLinearGradient(0, surfY - 2, 0, baseY);
        lavaGrad.addColorStop(0, "#EE9F66");
        lavaGrad.addColorStop(0.36, "#D6704D");
        lavaGrad.addColorStop(0.82, "#B24C39");
        lavaGrad.addColorStop(1, "#8A382B");
        ctx.fillStyle = lavaGrad;
        ctx.beginPath();
        ctx.moveTo(rx + 2, baseY - rBot * 0.5);
        ctx.lineTo(rx + 2, waveYAt(0));
        for (let s = 1; s <= steps; s++) {
          const frac = s / steps;
          ctx.lineTo(rx + 2 + frac * (rw - 4), waveYAt(frac));
        }
        ctx.lineTo(rx + rw - 2, baseY - rBot * 0.5);
        ctx.quadraticCurveTo(rx + rw - 2, baseY, rx + rw - 2 - rBot * 0.7, baseY);
        ctx.lineTo(rx + 2 + rBot * 0.7, baseY);
        ctx.quadraticCurveTo(rx + 2, baseY, rx + 2, baseY - rBot * 0.5);
        ctx.closePath();
        ctx.fill();

        // Warm sunlit molten crest highlight following the exact wave meniscus
        ctx.strokeStyle = "rgba(252, 224, 162, 0.88)";
        ctx.lineWidth = Math.max(1.8, tile * 0.045);
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const wx = rx + 3 + frac * (rw - 6);
          const wy = waveYAt(frac) + 0.9;
          if (s === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();

        // 2.5D volcanic stone curbs seated flush inside exposed dry pool banks (skipped where a raised cliff wall forms the bank)
        const curbTopFrontY = surfY - 1.5;
        for (const curbX of curbXs) {
          ctx.fillStyle = "#946158";
          ctx.beginPath();
          ctx.moveTo(curbX, curbTopFrontY);
          ctx.lineTo(curbX + sideDepth * 0.78, backY);
          ctx.lineTo(curbX + 5 + sideDepth * 0.78, backY);
          ctx.lineTo(curbX + 5, curbTopFrontY);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = "#6B3F3A";
          ctx.beginPath();
          ctx.roundRect(curbX, curbTopFrontY, 5, baseY - curbTopFrontY + 1, 2.5);
          ctx.fill();
        }

        // Animated bubbling lava domes & tiny rising embers
        for (let c = run.startCol; c <= run.endCol; c++) {
          const phase = (tSec * 1.15 + c * 0.63) % 1;
          const bx = offX + (c + 0.3 + ((c * 37) % 5) * 0.1) * tile;
          const by = surfY + poolH * (0.48 - phase * 0.36);
          const br = Math.max(1.8, tile * (0.038 + Math.sin(phase * Math.PI) * 0.05));
          ctx.fillStyle = `rgba(250, 222, 162, ${(0.84 * (1 - phase * 0.35)).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(bx, by, br, 0, Math.PI * 2);
          ctx.fill();

          const emberPhase = (tSec * 0.85 + c * 0.41 + 0.5) % 1;
          const ex = offX + (c + 0.68) * tile + Math.sin(tSec * 2.5 + c) * tile * 0.08;
          const ey = backY - emberPhase * tile * 0.42;
          ctx.fillStyle = `rgba(248, 206, 134, ${((1 - emberPhase) * 0.68).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(ex, ey, Math.max(1.4, tile * 0.036), 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (run.kind === "water") {
        const steps = Math.max(10, spanTiles * 8);
        const waveAmp = Math.max(1.3, Math.min(2.6, topDepth * 0.34));
        const waveYAt = frac =>
          surfY + Math.sin(frac * spanTiles * Math.PI * 2.2 + tSec * 3.5) * waveAmp;
        const rBot = Math.max(5, Math.round(tile * 0.14));

        // 2.5D carved receding tide surface plane aligned with the earth 2.5D top deck
        const deckWaterGrad = ctx.createLinearGradient(0, backY, 0, surfY + 3);
        deckWaterGrad.addColorStop(0, "#467B8E");
        deckWaterGrad.addColorStop(0.5, "#6EAAC0");
        deckWaterGrad.addColorStop(1, "#90CAD9");
        ctx.fillStyle = deckWaterGrad;
        ctx.beginPath();
        ctx.moveTo(rx + (wallLeft ? 1 : 2), surfY + 2);
        ctx.lineTo(backL, backY + 1);
        ctx.lineTo(backR, backY + 1);
        ctx.lineTo(rx + rw - (wallRight ? 1 : 2), surfY + 2);
        ctx.closePath();
        ctx.fill();

        // Recessed inner back rim shadow along the carved sandy bank
        ctx.strokeStyle = "rgba(44, 82, 98, 0.46)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(backL, backY + 1.2);
        ctx.lineTo(backR, backY + 1.2);
        ctx.stroke();

        // Gentle sunlit surface shimmer streaks across the 2.5D water plane
        ctx.strokeStyle = "rgba(240, 250, 254, 0.52)";
        ctx.lineWidth = 1.4;
        ctx.lineCap = "round";
        for (let c = run.startCol; c <= run.endCol; c++) {
          const sx = offX + (c + 0.24) * tile + sideDepth * 0.44 + Math.sin(tSec * 2.2 + c) * 3;
          const sy = backY + (surfY - backY) * 0.52;
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx + tile * 0.36, sy);
          ctx.stroke();
        }

        // Soft recessed sandy-stone pool shadow tucked into the front ground cap
        ctx.fillStyle = "rgba(42, 74, 88, 0.38)";
        ctx.beginPath();
        ctx.roundRect(rx + 1, deckY - 1, rw - 2, capRecess + 3.5, [2, 2, rBot, rBot]);
        ctx.fill();

        // Muted coastal teal animated tide sunk smoothly into the ground cap
        const waterGrad = ctx.createLinearGradient(0, surfY - 2, 0, baseY);
        waterGrad.addColorStop(0, "#83BFD0");
        waterGrad.addColorStop(0.45, "#5592A5");
        waterGrad.addColorStop(1, "#3B6E80");
        ctx.fillStyle = waterGrad;
        ctx.beginPath();
        ctx.moveTo(rx + 2, baseY - rBot * 0.5);
        ctx.lineTo(rx + 2, waveYAt(0));
        for (let s = 1; s <= steps; s++) {
          const frac = s / steps;
          ctx.lineTo(rx + 2 + frac * (rw - 4), waveYAt(frac));
        }
        ctx.lineTo(rx + rw - 2, baseY - rBot * 0.5);
        ctx.quadraticCurveTo(rx + rw - 2, baseY, rx + rw - 2 - rBot * 0.7, baseY);
        ctx.lineTo(rx + 2 + rBot * 0.7, baseY);
        ctx.quadraticCurveTo(rx + 2, baseY, rx + 2, baseY - rBot * 0.5);
        ctx.closePath();
        ctx.fill();

        // Gentle sunlit seafoam crest following the exact wave curve
        ctx.strokeStyle = "rgba(240, 250, 253, 0.88)";
        ctx.lineWidth = Math.max(1.8, tile * 0.045);
        ctx.lineCap = "round";
        ctx.beginPath();
        for (let s = 0; s <= steps; s++) {
          const frac = s / steps;
          const wx = rx + 3 + frac * (rw - 6);
          const wy = waveYAt(frac) + 0.9;
          if (s === 0) ctx.moveTo(wx, wy);
          else ctx.lineTo(wx, wy);
        }
        ctx.stroke();

        // 2.5D weathered stone pier curbs seated flush inside exposed dry pool banks
        const curbTopFrontY = surfY - 1.5;
        for (const curbX of curbXs) {
          ctx.fillStyle = "#76A4B4";
          ctx.beginPath();
          ctx.moveTo(curbX, curbTopFrontY);
          ctx.lineTo(curbX + sideDepth * 0.78, backY);
          ctx.lineTo(curbX + 5 + sideDepth * 0.78, backY);
          ctx.lineTo(curbX + 5, curbTopFrontY);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = "#487484";
          ctx.beginPath();
          ctx.roundRect(curbX, curbTopFrontY, 5, baseY - curbTopFrontY + 1, 2.5);
          ctx.fill();
        }

        // Subtle rising water bubbles
        for (let c = run.startCol; c <= run.endCol; c++) {
          const phase = (tSec * 0.95 + c * 0.57) % 1;
          const bx = offX + (c + 0.5 + Math.sin(tSec * 2 + c) * 0.14) * tile;
          const by = baseY - poolH * (0.15 + phase * 0.7);
          ctx.strokeStyle = `rgba(238, 249, 252, ${((1 - phase) * 0.74).toFixed(3)})`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(bx, by, Math.max(1.8, tile * 0.045), 0, Math.PI * 2);
          ctx.stroke();
        }
      } else {
        // 2.5D faceted crystal spikes seated in a recessed oblique stone trough (glacier-ice blue on snow themes, muted rose-amethyst elsewhere)
        const isSnowTheme = (THEME_ALIASES[getActiveSwatch(S)] || getActiveSwatch(S)) === "snow";
        const spikeFloorY = deckY + 2;
        const troughH = Math.max(5, tile * 0.14);
        const troughTopY = spikeFloorY - troughH;

        // 2.5D oblique dark-stone recessed trough bed receding up-right into the ground deck
        ctx.fillStyle = isSnowTheme ? "#4D637B" : "#4A3E5E";
        ctx.beginPath();
        ctx.moveTo(rx + 2, troughTopY + 1);
        ctx.lineTo(backL + 1, backY + 0.5);
        ctx.lineTo(backR - 1, backY + 0.5);
        ctx.lineTo(rx + rw - 2, troughTopY + 1);
        ctx.closePath();
        ctx.fill();

        // Front stone trough rim
        ctx.fillStyle = isSnowTheme ? "#68829E" : "#625478";
        ctx.beginPath();
        ctx.roundRect(rx + 2, troughTopY, rw - 4, troughH, [3, 3, 2, 2]);
        ctx.fill();

        const spikesPerTile = 3;
        const totalSpikes = spanTiles * spikesPerTile;
        const innerW = rw - 6;
        const spikeW = innerW / totalSpikes;
        const spikeBaseY = spikeFloorY - troughH * 0.45;
        const spikeLightCol = isSnowTheme ? "#B4D9EE" : "#D4889A";
        const spikeShadeCol = isSnowTheme ? "#6D9EBE" : "#9C4A5E";
        const spikeStrokeCol = isSnowTheme ? "#4E7A9A" : "#7D394A";
        for (let i = 0; i < totalSpikes; i++) {
          const sx = rx + 3 + i * spikeW;
          const midX = sx + spikeW * 0.5;
          const hJitter = i % 2 === 0 ? 0.52 : 0.44;
          const tipY = deckY - tile * hJitter;

          // Subtle cast shadow shifted down-right onto the stone trough (lit from top-left)
          ctx.fillStyle = isSnowTheme ? "rgba(32, 52, 74, 0.26)" : "rgba(32, 22, 46, 0.28)";
          ctx.beginPath();
          ctx.moveTo(midX, spikeBaseY);
          ctx.lineTo(sx + spikeW + 2, spikeBaseY - topDepth * 0.38);
          ctx.lineTo(sx + spikeW - 0.6, spikeBaseY);
          ctx.closePath();
          ctx.fill();

          // Sunlit left facet (top-left light!)
          ctx.fillStyle = spikeLightCol;
          ctx.beginPath();
          ctx.moveTo(sx + 0.6, spikeBaseY);
          ctx.lineTo(midX, tipY);
          ctx.lineTo(midX, spikeBaseY);
          ctx.closePath();
          ctx.fill();

          // Shaded right facet
          ctx.fillStyle = spikeShadeCol;
          ctx.beginPath();
          ctx.moveTo(midX, tipY);
          ctx.lineTo(sx + spikeW - 0.6, spikeBaseY);
          ctx.lineTo(midX, spikeBaseY);
          ctx.closePath();
          ctx.fill();

          // Crisp rim contour + tiny sunlit tip glint
          ctx.strokeStyle = spikeStrokeCol;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx + 0.6, spikeBaseY);
          ctx.lineTo(midX, tipY);
          ctx.lineTo(sx + spikeW - 0.6, spikeBaseY);
          ctx.stroke();

          ctx.fillStyle = isSnowTheme ? "rgba(248, 253, 255, 0.92)" : "rgba(255, 246, 248, 0.85)";
          ctx.beginPath();
          ctx.arc(midX - 0.5, tipY + 1.5, Math.max(1.1, tile * 0.03), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();
    }
  }

  function drawSpringPads(S, ctx, tile, offX, offY, ts) {
    const springs = S.platSprings;
    if (!Array.isArray(springs) || !springs.length) return;
    const { topDepth } = get25DDepths(tile);
    const reduced = prefersReducedMotion();

    for (const sp of springs) {
      let bumpLift = 0;
      if (S.platBumps && S.platBumps.length) {
        const bump = S.platBumps.find(b => b.x === sp.col && b.y === sp.row + 1);
        if (bump) {
          const prog = 1 - clamp(bump.life / bump.maxLife, 0, 1);
          bumpLift = Math.sin(prog * Math.PI) * tile * 0.22;
        }
      }

      const cx = offX + sp.x * tile;
      const baseY = offY + (sp.row + 1) * tile - topDepth * 0.24 - bumpLift;
      const anim = clamp(sp.boingAnim || 0, 0, 1);
      const elapsedBoing = 1 - anim;
      const dampedWave =
        anim > 0
          ? reduced
            ? anim * 0.55
            : Math.sin(elapsedBoing * Math.PI * 3.4) * anim * 0.72 + anim * 0.42
          : 0;
      const idleBreath = !reduced && anim <= 0 ? Math.sin((ts || 0) / 360 + sp.col) * 0.014 : 0;
      const coilH = clamp(0.18 + dampedWave * 0.3 + idleBreath, 0.09, 0.52) * tile;
      const baseW = tile * 0.56;
      const baseH = Math.max(3.5, tile * 0.088);
      const capW = tile * (0.62 - clamp(dampedWave * 0.08, -0.05, 0.08));
      const capH = Math.max(5.5, tile * 0.145);
      const coilTopY = baseY - baseH - coilH;

      ctx.save();
      // Soft cast shadow on 2.5D top deck
      ctx.fillStyle = "rgba(35, 30, 56, 0.22)";
      ctx.beginPath();
      ctx.ellipse(cx + 2, baseY + 1.2, baseW * 0.58, Math.max(2.2, tile * 0.052), 0, 0, Math.PI * 2);
      ctx.fill();

      // 2.5D dark-slate bolted baseplate
      ctx.fillStyle = "#2E334D";
      ctx.beginPath();
      ctx.roundRect(cx - baseW / 2 + 1.4, baseY - baseH + 1, baseW, baseH, 3);
      ctx.fill();
      ctx.fillStyle = "#555D82";
      ctx.beginPath();
      ctx.roundRect(cx - baseW / 2, baseY - baseH, baseW, baseH * 0.72, 3);
      ctx.fill();
      ctx.fillStyle = "#D8DFEE";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(cx + side * baseW * 0.34, baseY - baseH * 0.52, Math.max(1.1, tile * 0.025), 0, Math.PI * 2);
        ctx.fill();
      }

      // Animated 3-coil chrome zig-zag spring
      const coilHalfW = tile * 0.18;
      const coils = 3;
      const stepH = coilH / coils;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      // Shaded back coil turns
      ctx.strokeStyle = "#64748B";
      ctx.lineWidth = Math.max(2, tile * 0.056);
      ctx.beginPath();
      for (let i = 0; i < coils; i++) {
        const y0 = baseY - baseH - i * stepH;
        const yMid = y0 - stepH * 0.5;
        ctx.moveTo(cx + coilHalfW, yMid);
        ctx.lineTo(cx - coilHalfW, y0 - stepH);
      }
      ctx.stroke();

      // Sunlit front chrome coil turns
      ctx.strokeStyle = "#F1F5F9";
      ctx.lineWidth = Math.max(2.2, tile * 0.062);
      ctx.beginPath();
      for (let i = 0; i < coils; i++) {
        const y0 = baseY - baseH - i * stepH;
        const yMid = y0 - stepH * 0.5;
        ctx.moveTo(cx - coilHalfW, y0);
        ctx.lineTo(cx + coilHalfW, yMid);
      }
      ctx.stroke();

      // Beveled 2.5D coral-red & cream bumper cap
      const capY = coilTopY - capH * 0.82;
      ctx.fillStyle = "#98273E";
      ctx.beginPath();
      ctx.roundRect(cx - capW / 2 + 1.5, capY + 1.6, capW, capH, 4.5);
      ctx.fill();

      const capGrad = ctx.createLinearGradient(cx - capW / 2, capY, cx + capW / 2, capY + capH);
      capGrad.addColorStop(0, "#FF758F");
      capGrad.addColorStop(0.45, "#E64866");
      capGrad.addColorStop(1, "#BE2E4B");
      ctx.fillStyle = capGrad;
      ctx.strokeStyle = "#8C2238";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - capW / 2, capY, capW, capH, 4.5);
      ctx.fill();
      ctx.stroke();

      // Warm cream racing trim band across cap skirt
      ctx.fillStyle = "#FFF7EB";
      ctx.fillRect(cx - capW * 0.44, capY + capH * 0.68, capW * 0.88, Math.max(1.5, capH * 0.18));

      // Crisp upward white vector chevron ^ on cap top
      const chevW = capW * 0.22;
      const chevCy = capY + capH * 0.4;
      ctx.strokeStyle = "#FFFFFF";
      ctx.lineWidth = Math.max(1.6, tile * 0.044);
      ctx.beginPath();
      ctx.moveTo(cx - chevW, chevCy + capH * 0.14);
      ctx.lineTo(cx, chevCy - capH * 0.18);
      ctx.lineTo(cx + chevW, chevCy + capH * 0.14);
      ctx.stroke();

      // Kinetic launch arc lines above cap during BOING!
      if (anim > 0.35 && !reduced) {
        ctx.strokeStyle = `rgba(232, 93, 117, ${(anim * 0.7).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.3, tile * 0.035);
        ctx.beginPath();
        ctx.arc(cx, capY - tile * 0.06, capW * 0.36, Math.PI * 1.18, Math.PI * 1.82);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  function drawOffscreenGoalPill(S, ctx, cam, colors, ts) {
    if (!cam || (!cam.scrollingX && !cam.scrollingY) || !S.finishPos) return;
    if (S.canvas?.id === "lensCanvas") return;
    const goalScreenX = cam.offX + (S.finishPos.x + 0.5) * cam.viewTile;
    const goalScreenY = cam.offY + (S.finishPos.y + 0.5) * cam.viewTile;
    const cw = cam.cw || S.canvas.width;
    const ch = cam.ch || S.canvas.height;
    const margin = 14;

    const offRight = goalScreenX > cw + margin;
    const offLeft = goalScreenX < -margin;
    const offBottom = goalScreenY > ch + margin;
    const offTop = goalScreenY < -margin;
    if (!offRight && !offLeft && !offBottom && !offTop) return;

    const dirX = offRight ? 1 : offLeft ? -1 : 0;
    const dirY = offBottom ? 1 : offTop ? -1 : 0;
    const arrowAng = Math.atan2(dirY, dirX);

    const uiScale = clamp(ch / 420, 0.86, 1.18);
    const motionMult = prefersReducedMotion() ? 0 : 1;
    const dirNudge = Math.sin((ts || 0) / 220) * 2.2 * uiScale * motionMult;
    const nudgeX = dirX * dirNudge;
    const nudgeY = dirY * dirNudge;
    const ix =
      (offRight ? cw - 36 * uiScale : offLeft ? 36 * uiScale : clamp(goalScreenX, 38 * uiScale, cw - 38 * uiScale)) +
      nudgeX;
    const iy =
      (offBottom ? ch - 26 * uiScale : offTop ? 26 * uiScale : clamp(goalScreenY, 28 * uiScale, ch - 28 * uiScale)) +
      nudgeY;
    const pulse = (1 + Math.sin((ts || 0) / 220) * 0.04 * motionMult) * uiScale;
    const accent = S.platAllCoinsGot ? "#D69424" : colors.sageCol || "#5B9B7E";

    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = "rgba(35, 34, 43, 0.16)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-26, -14, 52, 28, 14);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.stroke();

    // Mini vector summit pennant icon
    const flagCx = offLeft ? 9 : -10;
    ctx.save();
    ctx.translate(flagCx, 0);
    ctx.strokeStyle = "#3E365C";
    ctx.lineWidth = 1.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-3, 7);
    ctx.lineTo(-3, -7);
    ctx.stroke();

    ctx.fillStyle = S.platAllCoinsGot ? "#E09F2D" : "#D85B72";
    ctx.beginPath();
    ctx.moveTo(-2, -6.5);
    ctx.lineTo(7.5, -2.5);
    ctx.lineTo(-2, 1.5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = "#F5CF62";
    ctx.beginPath();
    ctx.arc(-3, -7.2, 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Crisp geometric vector chevron arrow pointing toward off-screen goal
    const arrowCx = offLeft ? -10 : 10;
    ctx.save();
    ctx.translate(arrowCx, 0);
    ctx.rotate(arrowAng);
    ctx.strokeStyle = "#23222B";
    ctx.lineWidth = 2.3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-5.5, 0);
    ctx.lineTo(4.5, 0);
    ctx.moveTo(0.2, -4.5);
    ctx.lineTo(5, 0);
    ctx.lineTo(0.2, 4.5);
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function drawPlatformFoe25D(ctx, tile, foe, fx, fy, topDepth, animTs) {
    const reduced = prefersReducedMotion();
    const isBeetle = foe.kind === "beetle";
    const facing = foe.dir < 0 ? -1 : 1;
    const lightX = -facing;

    ctx.save();
    if (!foe.alive) {
      const t = clamp(foe.squashed / 0.38, 0, 1);
      const popOut = 1 - t;
      ctx.globalAlpha = t;

      // Flattened 2.5D slime puddle or pancaked shell
      ctx.save();
      ctx.translate(fx, fy + tile * 0.22 - topDepth * 0.22);
      ctx.scale(1.45, 0.32);
      const r = tile * 0.3;
      if (isBeetle) {
        const shGrad = ctx.createLinearGradient(-r, -r, r, r);
        shGrad.addColorStop(0, "#F07A5B");
        shGrad.addColorStop(1, "#9E382B");
        ctx.fillStyle = shGrad;
        ctx.strokeStyle = "#541A15";
        ctx.lineWidth = Math.max(2, tile * 0.06);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#FAD390";
        ctx.fillRect(-r * 0.72, r * 0.2, r * 1.44, r * 0.32);
      } else {
        const slGrad = ctx.createLinearGradient(-r, -r, r, r);
        slGrad.addColorStop(0, "#EE7EB0");
        slGrad.addColorStop(1, "#9B3B72");
        ctx.fillStyle = slGrad;
        ctx.strokeStyle = "#68234B";
        ctx.lineWidth = Math.max(2, tile * 0.06);
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
      ctx.beginPath();
      ctx.ellipse(-r * 0.28, -r * 0.26, r * 0.34, r * 0.18, -0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // 2 springing 5-point vector stars
      for (const side of [-1, 1]) {
        const sx = fx + side * tile * (0.18 + popOut * 0.26);
        const sy = fy - tile * (0.05 + popOut * 0.26);
        const sr = Math.max(2.4, tile * 0.085 * t);
        ctx.save();
        ctx.translate(sx, sy);
        ctx.rotate(side * popOut * 1.8);
        ctx.fillStyle = "#F5CF62";
        ctx.strokeStyle = "#9C691C";
        ctx.lineWidth = 1;
        drawStarPath(ctx, sr, sr * 0.45);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.restore();
      return;
    }

    const hopNorm = reduced ? 0 : Math.abs(Math.sin(foe.bobPhase));
    const hop = hopNorm * tile * 0.064;
    const blinking = !reduced && ((animTs + (foe.idx || 0) * 890) % 3400) < 110;

    // Grounded deck shadow
    ctx.fillStyle = "rgba(35, 30, 56, 0.21)";
    ctx.beginPath();
    ctx.ellipse(
      fx + 2,
      fy + tile * (FOE_HH + 0.01) - topDepth * 0.26,
      tile * (0.28 - hopNorm * 0.03),
      tile * 0.058,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    ctx.translate(fx, fy - hop - topDepth * 0.26);
    ctx.scale(facing, 1);

    if (isBeetle) {
      // Variant 2: 2.5D Glossy Armored Shell Beetle (100% head-stompable)
      const waddle = reduced ? 0 : Math.sin(foe.bobPhase * 1.6) * tile * 0.055;
      ctx.fillStyle = "#2D2038";
      const legPositions = [-0.18, -0.05, 0.07, 0.19];
      for (let i = 0; i < 4; i++) {
        const step = (i % 2 === 0 ? 1 : -1) * waddle;
        ctx.beginPath();
        ctx.ellipse(legPositions[i] * tile + step, tile * 0.275, tile * 0.048, tile * 0.038, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Bobbing feeler antennae at front
      const antBob = reduced ? 0 : Math.sin(foe.bobPhase * 2) * tile * 0.025;
      ctx.strokeStyle = "#4A201E";
      ctx.lineWidth = Math.max(1.4, tile * 0.038);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tile * 0.16, -tile * 0.06);
      ctx.quadraticCurveTo(tile * 0.27, -tile * 0.2, tile * 0.31, -tile * 0.16 + antBob);
      ctx.stroke();
      ctx.fillStyle = "#F5CF62";
      ctx.beginPath();
      ctx.arc(tile * 0.31, -tile * 0.16 + antBob, Math.max(1.8, tile * 0.042), 0, Math.PI * 2);
      ctx.fill();

      // Dark visor face tucked under front shell rim
      ctx.fillStyle = "#221930";
      ctx.beginPath();
      ctx.ellipse(tile * 0.12, tile * 0.1, tile * 0.18, tile * 0.14, 0, 0, Math.PI * 2);
      ctx.fill();

      // Sculpted crimson-amber rounded shell dome
      const rw = tile * 0.31;
      const shellGrad = ctx.createRadialGradient(
        lightX * rw * 0.35,
        -rw * 0.45,
        rw * 0.08,
        0,
        0,
        rw * 1.18
      );
      shellGrad.addColorStop(0, "#F58A67");
      shellGrad.addColorStop(0.52, "#DF5E46");
      shellGrad.addColorStop(1, "#9A2F24");
      ctx.fillStyle = shellGrad;
      ctx.strokeStyle = "#541A15";
      ctx.lineWidth = Math.max(1.8, tile * 0.05);
      ctx.beginPath();
      ctx.moveTo(-rw, tile * 0.16);
      ctx.bezierCurveTo(-rw * 1.04, -tile * 0.32, rw * 0.88, -tile * 0.34, rw * 0.96, tile * 0.06);
      ctx.quadraticCurveTo(rw * 0.35, -tile * 0.04, -rw * 0.08, tile * 0.18);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Warm brass-cream shell skirt trim + curved ridge crease
      ctx.strokeStyle = "#FAD390";
      ctx.lineWidth = Math.max(1.8, tile * 0.046);
      ctx.beginPath();
      ctx.moveTo(-rw * 0.92, tile * 0.14);
      ctx.quadraticCurveTo(-rw * 0.25, tile * 0.19, rw * 0.05, tile * 0.14);
      ctx.stroke();

      ctx.strokeStyle = "rgba(84, 26, 21, 0.45)";
      ctx.lineWidth = Math.max(1.2, tile * 0.032);
      ctx.beginPath();
      ctx.arc(-tile * 0.04, tile * 0.02, rw * 0.62, -Math.PI * 0.82, -Math.PI * 0.22);
      ctx.stroke();

      // Top-left glossy shell highlight
      ctx.fillStyle = "rgba(255, 255, 255, 0.68)";
      ctx.beginPath();
      ctx.ellipse(lightX * tile * 0.09, -tile * 0.13, tile * 0.095, tile * 0.046, lightX * 0.35, 0, Math.PI * 2);
      ctx.fill();

      // Two glowing gold eyes inside dark visor
      for (const ex of [0.1, 0.21]) {
        if (blinking) {
          ctx.strokeStyle = "#FFE169";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(ex * tile - 2.2, tile * 0.1);
          ctx.lineTo(ex * tile + 2.2, tile * 0.1);
          ctx.stroke();
        } else {
          ctx.fillStyle = "#FFE169";
          ctx.beginPath();
          ctx.ellipse(ex * tile, tile * 0.1, tile * 0.04, tile * 0.052, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(ex * tile + lightX * tile * 0.01, tile * 0.082, Math.max(1, tile * 0.018), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else {
      // Variant 1: 2.5D Translucent Squishy Jelly Slime
      const jellyX = reduced ? 1 : 1 + Math.sin(foe.bobPhase * 2) * 0.09;
      const jellyY = reduced ? 1 : 1 - Math.sin(foe.bobPhase * 2) * 0.08;
      const baseBottom = tile * 0.27;
      ctx.translate(0, baseBottom);
      ctx.scale(jellyX, jellyY);
      ctx.translate(0, -baseBottom);

      const w = tile * 0.31;
      const topDome = -tile * 0.27;
      const slGrad = ctx.createRadialGradient(
        lightX * w * 0.34,
        -tile * 0.12,
        w * 0.08,
        0,
        tile * 0.04,
        w * 1.25
      );
      slGrad.addColorStop(0, "#F284B6");
      slGrad.addColorStop(0.55, "#CE548F");
      slGrad.addColorStop(1, "#8F2F66");

      ctx.fillStyle = slGrad;
      ctx.strokeStyle = "#68234B";
      ctx.lineWidth = Math.max(1.8, tile * 0.05);
      ctx.beginPath();
      ctx.moveTo(-w, baseBottom - tile * 0.04);
      ctx.bezierCurveTo(-w * 1.02, topDome * 0.72, -w * 0.45, topDome, 0, topDome);
      ctx.bezierCurveTo(w * 0.48, topDome, w * 1.04, topDome * 0.72, w, baseBottom - tile * 0.04);
      ctx.quadraticCurveTo(w * 0.5, baseBottom + tile * 0.03, 0, baseBottom + tile * 0.02);
      ctx.quadraticCurveTo(-w * 0.5, baseBottom + tile * 0.03, -w, baseBottom - tile * 0.04);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      // Translucent inner floating jelly core + bubbles
      ctx.fillStyle = "rgba(255, 206, 232, 0.36)";
      ctx.beginPath();
      ctx.ellipse(-tile * 0.03, tile * 0.04, tile * 0.15, tile * 0.11, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "rgba(255, 255, 255, 0.55)";
      ctx.beginPath();
      ctx.arc(-tile * 0.14, tile * 0.11, Math.max(1.3, tile * 0.032), 0, Math.PI * 2);
      ctx.fill();

      // Curved glossy white jelly highlight on world top-left
      ctx.fillStyle = "rgba(255, 255, 255, 0.74)";
      ctx.beginPath();
      ctx.ellipse(lightX * tile * 0.11, -tile * 0.11, tile * 0.088, tile * 0.042, lightX * 0.42, 0, Math.PI * 2);
      ctx.fill();

      // Mischievous slanted eyes + tiny fang facing foe.dir
      for (const [idxEye, ex] of [[0, 0.045], [1, 0.175]]) {
        const ey = -tile * 0.01;
        if (blinking) {
          ctx.strokeStyle = "#2E1024";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(ex * tile - 2.4, ey);
          ctx.lineTo(ex * tile + 2.4, ey);
          ctx.stroke();
        } else {
          ctx.fillStyle = "#2A0F21";
          ctx.beginPath();
          ctx.ellipse(ex * tile, ey, tile * 0.042, tile * 0.056, idxEye === 0 ? 0.12 : -0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(ex * tile + lightX * tile * 0.012, ey - tile * 0.018, Math.max(1.1, tile * 0.02), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Slanted brow crease + cheeky grin with tiny white fang
      ctx.strokeStyle = "#4F1738";
      ctx.lineWidth = Math.max(1.3, tile * 0.034);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(tile * 0.01, -tile * 0.085);
      ctx.lineTo(tile * 0.1, -tile * 0.055);
      ctx.moveTo(tile * 0.21, -tile * 0.085);
      ctx.lineTo(tile * 0.13, -tile * 0.055);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(tile * 0.11, tile * 0.085, tile * 0.055, 0.12, Math.PI - 0.12);
      ctx.stroke();

      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(tile * 0.13, tile * 0.11);
      ctx.lineTo(tile * 0.155, tile * 0.165);
      ctx.lineTo(tile * 0.175, tile * 0.105);
      ctx.closePath();
      ctx.fill();
    }

    ctx.restore();
  }

  function drawPlatformHero25D(ctx, tile, plat, colors, animTs, opts = {}) {
    const facing = opts.facing === -1 ? -1 : 1;
    const lightX = -facing;
    const dizzy = Boolean(opts.dizzy);
    const reduced = prefersReducedMotion();
    const vx = plat ? plat.vx || 0 : 0;
    const vy = plat ? plat.vy || 0 : 0;
    const onGround = plat ? Boolean(plat.onGround) : false;
    const walkPhase = plat ? plat.walkPhase || 0 : 0;
    const isRunning = onGround && Math.abs(vx) > 0.6;
    const r = tile * 0.28;

    // 1. Fluttering 2.5D Adventurer Cape / Scarf (flows behind body at x < 0)
    const scarfWave = reduced ? 0 : Math.sin((animTs || 0) / 110 - walkPhase) * tile * 0.048;
    const scarfStreamX = clamp(Math.abs(vx) * 0.032, 0, 0.16) * tile;
    const scarfBillowY = clamp(vy * 0.022, -0.14, 0.18) * tile;
    const tailEndX = -(tile * 0.34 + scarfStreamX);
    const tailEndY = tile * 0.09 - scarfBillowY + scarfWave;

    ctx.save();
    const scarfGrad = ctx.createLinearGradient(0, 0, tailEndX, tailEndY);
    scarfGrad.addColorStop(0, "#EE6C86");
    scarfGrad.addColorStop(1, "#B83B59");
    ctx.fillStyle = scarfGrad;
    ctx.strokeStyle = "#7D243B";
    ctx.lineWidth = Math.max(1.3, tile * 0.036);
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(-tile * 0.08, tile * 0.04);
    ctx.quadraticCurveTo(
      -tile * 0.22,
      tile * 0.01 - scarfBillowY * 0.55 - scarfWave * 0.4,
      tailEndX,
      tailEndY - tile * 0.055
    );
    ctx.lineTo(tailEndX + tile * 0.045, tailEndY + tile * 0.02);
    ctx.lineTo(tailEndX - tile * 0.015, tailEndY + tile * 0.085);
    ctx.quadraticCurveTo(
      -tile * 0.2,
      tile * 0.15 - scarfBillowY * 0.45 + scarfWave * 0.4,
      -tile * 0.06,
      tile * 0.14
    );
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2. Animated Running Boots (striding opposite in phase, tucked when airborne)
    const stride = isRunning && !reduced ? Math.sin(walkPhase) * tile * 0.115 : 0;
    const backLift = isRunning && !reduced ? Math.max(0, -Math.cos(walkPhase)) * tile * 0.048 : 0;
    const frontLift = isRunning && !reduced ? Math.max(0, Math.cos(walkPhase)) * tile * 0.048 : 0;
    const airTuckY = !onGround ? -tile * 0.045 : 0;
    const bootBaseY = tile * 0.285 + airTuckY;

    const drawBoot = (bx, by, rot) => {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(rot);
      ctx.fillStyle = "#483358";
      ctx.strokeStyle = "#281A33";
      ctx.lineWidth = Math.max(1.2, tile * 0.032);
      ctx.beginPath();
      ctx.ellipse(tile * 0.015, 0, tile * 0.088, tile * 0.056, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#F7F2EA";
      ctx.beginPath();
      ctx.ellipse(tile * 0.048, tile * 0.008, tile * 0.036, tile * 0.028, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    drawBoot(-tile * 0.075 - stride, bootBaseY - backLift, !onGround ? 0.22 : -stride / (tile * 0.42));

    // 3. Expressive Perky Explorer Ears (tilt back with speed, flare/droop with vy)
    const earSpeedTilt = -clamp(Math.abs(vx) * 0.04, 0, 0.2);
    const earVyTilt = clamp(vy * 0.025, -0.18, 0.22);

    const drawEar = (ex, ey, baseTilt, scaleEar) => {
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate(baseTilt + earSpeedTilt - earVyTilt * 0.65);
      ctx.scale(scaleEar, scaleEar);
      ctx.fillStyle = "#45A9A6";
      ctx.strokeStyle = "#1E4E56";
      ctx.lineWidth = Math.max(1.4, tile * 0.038);
      ctx.beginPath();
      ctx.moveTo(-tile * 0.068, tile * 0.03);
      ctx.quadraticCurveTo(-tile * 0.08, -tile * 0.17, 0, -tile * 0.22);
      ctx.quadraticCurveTo(tile * 0.08, -tile * 0.17, tile * 0.068, tile * 0.03);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#F7B2BD";
      ctx.beginPath();
      ctx.moveTo(-tile * 0.034, tile * 0.01);
      ctx.quadraticCurveTo(-tile * 0.038, -tile * 0.11, 0, -tile * 0.145);
      ctx.quadraticCurveTo(tile * 0.038, -tile * 0.11, tile * 0.034, tile * 0.01);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    drawEar(-tile * 0.11, -tile * 0.21, -0.22, 0.92);
    drawEar(tile * 0.1, -tile * 0.22, 0.12, 1.0);

    // 4. Sculpted 2.5D Rounded Body & Head (warm sky-mint lit from world top-left)
    const baseHeroHex = parseHexColor(colors?.heroCol) ? mixHex("#4AB3AE", colors.heroCol, 0.28) : "#4AB3AE";
    const litHeroHex = mixHex(baseHeroHex, "#BFF4EC", 0.58);
    const shadeHeroHex = mixHex(baseHeroHex, "#1F535C", 0.42);
    const strokeHeroHex = mixHex(baseHeroHex, "#132E35", 0.68);

    const bodyGrad = ctx.createRadialGradient(
      lightX * r * 0.38,
      -r * 0.42,
      r * 0.1,
      0,
      r * 0.06,
      r * 1.24
    );
    bodyGrad.addColorStop(0, litHeroHex);
    bodyGrad.addColorStop(0.55, baseHeroHex);
    bodyGrad.addColorStop(1, shadeHeroHex);

    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = strokeHeroHex;
    ctx.lineWidth = Math.max(1.8, tile * 0.048);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.03, r * 0.98, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Soft cream belly patch
    ctx.fillStyle = "#FFF9EC";
    ctx.beginPath();
    ctx.ellipse(tile * 0.045, tile * 0.12, r * 0.62, r * 0.48, 0, 0, Math.PI * 2);
    ctx.fill();

    // Snug coral neck-scarf collar wrap
    ctx.fillStyle = "#D95D78";
    ctx.strokeStyle = "#8B2B43";
    ctx.lineWidth = Math.max(1.1, tile * 0.028);
    ctx.beginPath();
    ctx.roundRect(-r * 0.78, tile * 0.065, r * 1.48, tile * 0.085, tile * 0.042);
    ctx.fill();
    ctx.stroke();

    // Front boot & cute swinging explorer paw
    drawBoot(tile * 0.085 + stride, bootBaseY - frontLift, !onGround ? -0.18 : stride / (tile * 0.42));

    const armRot = !onGround && vy < -1.5 ? -0.75 : -stride / (tile * 0.36);
    ctx.save();
    ctx.translate(-tile * 0.03, tile * 0.11);
    ctx.rotate(armRot);
    ctx.fillStyle = baseHeroHex;
    ctx.strokeStyle = strokeHeroHex;
    ctx.lineWidth = Math.max(1.2, tile * 0.032);
    ctx.beginPath();
    ctx.ellipse(0, tile * 0.045, tile * 0.052, tile * 0.072, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Top-left specular crown gleam
    ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
    ctx.beginPath();
    ctx.ellipse(lightX * r * 0.35, -r * 0.52, r * 0.28, r * 0.13, lightX * 0.35, 0, Math.PI * 2);
    ctx.fill();

    // Soft rosy cheek blush
    ctx.fillStyle = "rgba(235, 112, 138, 0.38)";
    ctx.beginPath();
    ctx.ellipse(tile * 0.015, tile * 0.015, tile * 0.044, tile * 0.026, 0, 0, Math.PI * 2);
    ctx.ellipse(tile * 0.215, tile * 0.015, tile * 0.038, tile * 0.024, 0, 0, Math.PI * 2);
    ctx.fill();

    // 5. Expressive Forward-Biased Eyes, Blink & Mouth
    const eyeXs = [0.06 * tile, 0.18 * tile];
    const eyeY = -0.055 * tile;
    if (dizzy) {
      ctx.strokeStyle = "#221933";
      ctx.lineWidth = Math.max(1.6, tile * 0.042);
      ctx.lineCap = "round";
      const xr = tile * 0.038;
      for (const ex of eyeXs) {
        ctx.beginPath();
        ctx.moveTo(ex - xr, eyeY - xr);
        ctx.lineTo(ex + xr, eyeY + xr);
        ctx.moveTo(ex + xr, eyeY - xr);
        ctx.lineTo(ex - xr, eyeY + xr);
        ctx.stroke();
      }
      ctx.fillStyle = "#B83B59";
      ctx.beginPath();
      ctx.arc(tile * 0.12, tile * 0.02, tile * 0.036, 0, Math.PI * 2);
      ctx.fill();
    } else {
      const blinking = !reduced && ((animTs || 0) % 3700) < 115;
      const pupilDy = clamp(vy * 0.012, -0.04, 0.04) * tile;
      for (const ex of eyeXs) {
        if (blinking) {
          ctx.strokeStyle = "#1E1830";
          ctx.lineWidth = Math.max(1.6, tile * 0.042);
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(ex, eyeY + tile * 0.012, tile * 0.04, Math.PI * 1.1, Math.PI * 1.9);
          ctx.stroke();
        } else {
          ctx.fillStyle = "#1D1830";
          ctx.beginPath();
          ctx.ellipse(ex, eyeY + pupilDy * 0.45, tile * 0.042, tile * 0.058, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(ex + lightX * tile * 0.012, eyeY - tile * 0.018 + pupilDy * 0.3, Math.max(1.2, tile * 0.02), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      const excitedMouth =
        !onGround &&
        (vy < -14.2 || (plat?.springLaunchTimer || 0) > 0 || (plat?.stompCombo || 0) >= 2);
      if (excitedMouth) {
        ctx.fillStyle = "#9E2A48";
        ctx.beginPath();
        ctx.ellipse(tile * 0.12, tile * 0.02, tile * 0.036, tile * 0.044, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FF99AC";
        ctx.beginPath();
        ctx.arc(tile * 0.12, tile * 0.036, tile * 0.022, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.strokeStyle = "#1E3A40";
        ctx.lineWidth = Math.max(1.4, tile * 0.036);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(tile * 0.12, tile * 0.005, tile * 0.042, 0.18, Math.PI - 0.18);
        ctx.stroke();
      }
    }
  }
  global.SketchModes.platformer = {
    init(S, api, spawnedFoes) {
      // Rectangularize any ragged short rows (e.g. unpadded sample/shared levels) with '#' so edges never trap the hero
      if (Array.isArray(S.playGrid) && S.playGrid.length > 0) {
        const maxCols = S.playGrid.reduce((m, row) => Math.max(m, row.length), 0);
        for (let r = 0; r < S.playGrid.length; r++) {
          while (S.playGrid[r].length < maxCols) {
            S.playGrid[r].push("#");
          }
        }
      }

      const predictedHazardSet = predictFloorHazardSet(S, spawnedFoes);
      const spawnTile = findGroundedSpawn(S.playGrid, S.startPos.x, S.startPos.y, predictedHazardSet);
      const spawnX = spawnTile.col + 0.5;
      const spawnY = spawnTile.row + 1 - HERO_HH - 0.002;
      S.platOriginSpawn = { x: spawnX, y: spawnY, col: spawnTile.col, row: spawnTile.row };
      S.platSpawn = { x: spawnX, y: spawnY, col: spawnTile.col, row: spawnTile.row };
      global.SketchSFX?.resetCoinStreak?.();

      const { hazards, patrolSpawns } = classifyFloorHazards(S, spawnedFoes, spawnTile);
      S.platHazards = hazards;
      S.platHazardMap = new Set(hazards.map(h => `${h.col},${h.row}`));

      S.platFoes = patrolSpawns.map((f, idx) => {
        const pos = findSafeFoeSpawn(S.playGrid, f.x, f.y, spawnX, spawnY, S.platHazardMap);
        return {
          x: pos.x,
          y: pos.y,
          dir: idx % 2 === 0 ? 1 : -1,
          kind: idx % 2 === 0 ? "slime" : "beetle",
          idx,
          alive: true,
          squashed: 0,
          bobPhase: idx * 1.7
        };
      });

      S.platCoinPops = [];
      S.platDust = [];
      S.platRings = [];
      S.platBumps = [];
      S.platTrail = [];
      S.platTumbles = [];
      S.platInitialCoins = S.coinsTotal || 0;
      S.platAllCoinsGot = false;
      S.platCheckpoint = findCheckpointTile(
        S.playGrid,
        spawnTile.col,
        spawnTile.row,
        S.finishPos,
        S.platFoes,
        S.platHazards
      );
      S.platSprings = findSpringPads(S, spawnTile, S.platFoes, S.platCheckpoint);
      S.plat = {
        x: spawnX,
        y: spawnY,
        vx: 0,
        vy: 0,
        onGround: true,
        coyote: COYOTE_TIME,
        jumpBuffer: 0,
        jumpHoldTracked: false,
        jumpCutApplied: false,
        minJumpTimer: 0,
        jumpsLeft: 2,
        face: S.finishPos && S.finishPos.x < spawnTile.col ? -1 : 1,
        invuln: 0,
        spawnGrace: 0.55,
        respawnAnim: 0,
        flipAnim: 0,
        springLaunchTimer: 0,
        stompCombo: 0,
        stompBoostTimer: 0,
        coinStreak: 0,
        coinStreakTimer: 0,
        squashX: 1,
        squashY: 1,
        walkPhase: 0,
        runDustTimer: 0,
        trailTimer: 0,
        fastFalling: false,
        tapQueued: false,
        bufferedFromTap: false
      };

      S.platCam = null;
      S._platFrozenTs = undefined;
      updateCamera(S, api, 0, true);
    },

    getHeroPos(S) {
      if (!S.plat) return { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
      if (S.platCam && S.platCam.viewTile && S.canvas) {
        const tile = S.platCam.layoutTile || 1;
        const offX = S.platCam.layoutOffX || 0;
        const offY = S.platCam.layoutOffY || 0;
        const sx = S.platCam.offX + S.plat.x * S.platCam.viewTile;
        const sy = S.platCam.offY + S.plat.y * S.platCam.viewTile;
        return {
          x: (sx - offX) / Math.max(1, tile),
          y: (sy - offY) / Math.max(1, tile)
        };
      }
      return { x: S.plat.x, y: S.plat.y };
    },

    getHudExtras(S) {
      const plat = S?.plat;
      const airChain =
        plat && !plat.onGround && (plat.stompCombo || 0) >= 2 ? plat.stompCombo : 0;
      const starStreak =
        plat &&
        (plat.coinStreakTimer === undefined || plat.coinStreakTimer > 0) &&
        (plat.coinStreak || 0) >= 2
          ? plat.coinStreak
          : 0;
      const foesAlive = Array.isArray(S?.platFoes) ? S.platFoes.filter(f => f.alive).length : 0;
      const springsCount = Array.isArray(S?.platSprings) ? S.platSprings.length : 0;
      return {
        airChain,
        starStreak,
        foesAlive,
        springsCount,
        checkpointReached: Boolean(
          S?.platSpawn?.isCheckpoint || S?.platCheckpoint?.activated || S?.platCheckpoint?.reached
        )
      };
    },

    onDeath(S, api, respawn) {
      // game.js triggerDeath() already triggers shake(8), flash("#DE6B7D"), and SketchSFX.play("hurt")
      if (respawn && S.plat) {
        // Spawn a playful cartoon tumble-and-poof ghost at the spot where the hero bonked
        if (!S.platTumbles) S.platTumbles = [];
        const deathFace = S.plat.face || 1;
        S.platTumbles.push({
          x: S.plat.x,
          y: Math.min(S.plat.y, S.playGrid.length - 0.5),
          vx: -deathFace * 1.9,
          vy: -5.6,
          rot: 0,
          vrot: -deathFace * 13.5,
          face: deathFace,
          life: 0.48,
          maxLife: 0.48
        });
        spawnDust(S, S.plat.x, Math.min(S.plat.y + 0.1, S.playGrid.length - 0.5), 6, 2.2);

        const sp = S.platSpawn || { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
        S.plat.x = sp.x;
        S.plat.y = sp.y;
        S.plat.vx = 0;
        S.plat.vy = 0;
        S.plat.face = S.finishPos && S.finishPos.x + 0.5 < sp.x ? -1 : 1;
        S.plat.onGround = true;
        S.plat.coyote = COYOTE_TIME;
        S.plat.jumpBuffer = 0;
        S.plat.bufferedFromTap = false;
        S.plat.tapQueued = false;
        S.plat.jumpHoldTracked = false;
        S.plat.jumpCutApplied = false;
        S.plat.minJumpTimer = 0;
        S.plat.jumpsLeft = 2;
        S.plat.stompCombo = 0;
        S.plat.stompBoostTimer = 0;
        S.plat.coinStreak = 0;
        S.plat.coinStreakTimer = 0;
        global.SketchSFX?.resetCoinStreak?.();
        S.plat.invuln = 1.15;
        S.plat.spawnGrace = 0;
        S.plat.respawnAnim = 0.34;
        S.plat.flipAnim = 0;
        S.plat.springLaunchTimer = 0;
        S.plat.squashX = 1.32;
        S.plat.squashY = 0.72;
        S.plat.trailTimer = 0;
        S.plat.fastFalling = false;
        S.platTrail = [];
        S.jumpQueued = false;
        S.actionQueued = false;
        if (Array.isArray(S.platSprings)) {
          for (const spItem of S.platSprings) {
            spItem.boingAnim = 0;
            spItem.cooldown = 0;
          }
        }

        // Keep Start & Checkpoint respawns 100% spawn-camp-proof: gently nudge/reverse any foe patrolling right beside the respawn point
        if (Array.isArray(S.platFoes)) {
          const cols = (S.playGrid[0] && S.playGrid[0].length) || 0;
          for (const f of S.platFoes) {
            if (!f.alive) continue;
            const dx = f.x - sp.x;
            const dy = f.y - sp.y;
            if (Math.hypot(dx, dy) < 2.0) {
              const pushDir = dx >= 0 ? 1 : -1;
              f.dir = pushDir;
              const fRow = Math.floor(f.y + FOE_HH - 0.05);
              nudgeSearch: for (const tryDir of [pushDir, -pushDir]) {
                for (let step = 0.5; step <= 2.2; step += 0.35) {
                  const candX = clamp(sp.x + tryDir * (1.85 + step * 0.3), 1.4, Math.max(1.4, cols - 1.4));
                  const candCol = Math.floor(candX);
                  if (
                    S.playGrid[fRow]?.[candCol] !== "#" &&
                    S.playGrid[fRow + 1]?.[candCol] === "#" &&
                    !isHazardAt(S, candCol, fRow) &&
                    !api.rectHitsWall(candX, f.y, 0.34, FOE_HH) &&
                    !hasSpringAt(S, Math.floor(candX), fRow)
                  ) {
                    f.x = candX;
                    f.dir = tryDir;
                    break nudgeSearch;
                  }
                }
              }
            }
          }
        }
        // Playful cartoon cloud poof + ring right at the respawn spot (Start or Checkpoint!)
        spawnDust(S, sp.x, sp.y + HERO_HH, 7, 2.1);
        spawnRing(
          S,
          sp.x,
          sp.y + HERO_HH * 0.85,
          sp.isCheckpoint ? "#58A686" : "#539EB8",
          0.62,
          0.24,
          0.32
        );
        updateCamera(S, api, 0, true);
      }
    },

    onAction() {},

    onPointerDown(S) {
      if (S.paused || S.finished) return;
      // Tapping anywhere on the canvas triggers a full jump (zero dead tap zones on mobile)
      S.jumpQueued = true;
      if (S.plat) S.plat.tapQueued = true;
    },

    update(S, api, rawDt) {
      if (S.paused || !S.plat) return;
      const dt = Math.min(0.05, Math.max(0, Number(rawDt) || 0));
      if (dt === 0) return;
      const plat = S.plat;
      const held = S.held;
      const { gravity, jumpVel, runSpeed, foeSpeed } = getPhysicsParams(S.physics);

      if (plat.invuln > 0) plat.invuln = Math.max(0, plat.invuln - dt);
      if (plat.spawnGrace > 0) plat.spawnGrace = Math.max(0, plat.spawnGrace - dt);
      if (plat.respawnAnim > 0) plat.respawnAnim = Math.max(0, plat.respawnAnim - dt);
      if (plat.flipAnim > 0) plat.flipAnim = Math.max(0, plat.flipAnim - dt);
      if (plat.springLaunchTimer > 0) plat.springLaunchTimer = Math.max(0, plat.springLaunchTimer - dt);
      if (plat.stompBoostTimer > 0) plat.stompBoostTimer = Math.max(0, plat.stompBoostTimer - dt);
      if (plat.coinStreakTimer > 0) {
        plat.coinStreakTimer = Math.max(0, plat.coinStreakTimer - dt);
        if (plat.coinStreakTimer === 0) {
          const hadStreak = (plat.coinStreak || 0) >= 2;
          plat.coinStreak = 0;
          global.SketchSFX?.resetCoinStreak?.();
          if (hadStreak) api.emitHud();
        }
      }
      if (S.platCheckpoint && S.platCheckpoint.popAnim > 0) {
        S.platCheckpoint.popAnim = Math.max(0, S.platCheckpoint.popAnim - dt * 2.4);
      }

      // Squash-and-stretch spring recovery
      plat.squashX += (1 - plat.squashX) * Math.min(1, 14 * dt);
      plat.squashY += (1 - plat.squashY) * Math.min(1, 14 * dt);

      // Horizontal movement (snappy on ground, responsive in air, crisp skid dust on quick turns)
      const move = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      if (plat.onGround && move !== 0 && Math.sign(plat.vx) === -move && Math.abs(plat.vx) > 2.2) {
        spawnDust(S, plat.x, plat.y + HERO_HH, 2, 1.3, -move);
      }
      if (move !== 0) plat.face = move;

      const targetVx = move * runSpeed;
      const accelRate = plat.onGround ? (move !== 0 ? 18 : 22) : (move !== 0 ? 12 : 6);
      plat.vx += (targetVx - plat.vx) * Math.min(1, accelRate * dt);
      if (Math.abs(plat.vx) < 0.04 && move === 0) plat.vx = 0;
      if (plat.onGround && Math.abs(plat.vx) > 0.6) {
        plat.walkPhase += Math.abs(plat.vx) * dt * 2.4;
        plat.runDustTimer = (plat.runDustTimer || 0) - dt;
        if (Math.abs(plat.vx) > runSpeed * 0.7 && plat.runDustTimer <= 0) {
          spawnDust(S, plat.x - plat.face * 0.16, plat.y + HERO_HH, 1, 0.7, -plat.face);
          plat.runDustTimer = 0.18;
        }
      }

      // Coyote time & air-jump tracking
      if (plat.onGround) {
        plat.coyote = COYOTE_TIME;
        plat.jumpsLeft = 2;
        if (plat.stompCombo > 0) {
          const hadAirChain = plat.stompCombo >= 2;
          plat.stompCombo = 0;
          if (hadAirChain) api.emitHud();
        }
      } else {
        if (plat.coyote > 0) {
          plat.coyote = Math.max(0, plat.coyote - dt);
        }
        // Once coyote window expires after walking off a ledge, only the 1 mid-air double jump remains
        if (plat.coyote <= 0 && plat.jumpsLeft > 1) {
          plat.jumpsLeft = 1;
        }
      }

      // Jump buffering
      const freshJumpPress = Boolean(S.jumpQueued || S.actionQueued);
      const fromTap = Boolean(plat.tapQueued);
      if (freshJumpPress) {
        plat.jumpBuffer = JUMP_BUFFER_TIME;
        plat.bufferedFromTap = fromTap;
      }
      S.jumpQueued = false;
      S.actionQueued = false;
      plat.tapQueued = false;

      const jumpHeld = Boolean(held.up || held.action);

      // Execute jump: ground/coyote jump (supports buffered pre-landing press) or fresh double jump
      if (plat.jumpBuffer > 0) {
        const isTapJump = Boolean(fromTap || plat.bufferedFromTap);
        if (plat.onGround || plat.coyote > 0) {
          plat.vy = -jumpVel;
          plat.onGround = false;
          plat.coyote = 0;
          plat.jumpBuffer = 0;
          plat.bufferedFromTap = false;
          plat.jumpsLeft = 1;
          // Track variable jump hold for keyboard/button presses (even ultra-quick <16ms taps);
          // direct canvas taps perform a full jump since canvas has no hold-release channel
          plat.jumpHoldTracked = !isTapJump;
          plat.jumpCutApplied = false;
          plat.minJumpTimer = MIN_JUMP_TIME;
          plat.squashX = 0.8;
          plat.squashY = 1.24;
          spawnDust(S, plat.x, plat.y + HERO_HH, 5, 1.8);
          emitBurst(S, api, plat.x, plat.y + 0.35, "#3BA3C7");
          playSfx("jump");
        } else if (freshJumpPress && plat.stompBoostTimer > 0 && plat.vy < 0) {
          // Forgiving post-stomp Jump tap upgrades a recent stomp bounce into a soaring SUPER BOUNCE without spending double-jump!
          const upgradedMult = plat.stompCombo >= 3 ? 1.32 : plat.stompCombo === 2 ? 1.24 : 1.16;
          plat.vy = Math.min(plat.vy, -jumpVel * upgradedMult);
          plat.stompBoostTimer = 0;
          plat.jumpBuffer = 0;
          plat.bufferedFromTap = false;
          plat.jumpHoldTracked = !isTapJump;
          plat.jumpCutApplied = false;
          plat.minJumpTimer = MIN_JUMP_TIME;
          plat.squashX = 0.76;
          plat.squashY = 1.28;
          spawnRing(S, plat.x, plat.y + HERO_HH * 0.8, "#E4BE5E", 0.68, 0.24, 0.32);
          emitBurst(S, api, plat.x, plat.y + 0.2, "#E4BE5E");
          emitPop(S, api, plat.x, plat.y - 0.5, "SUPER BOUNCE!", "#4B9F78", 1.2);
          playSfx("boost");
        } else if (freshJumpPress && plat.jumpsLeft > 0) {
          plat.vy = -jumpVel * DOUBLE_JUMP_FACTOR;
          plat.onGround = false;
          plat.jumpBuffer = 0;
          plat.bufferedFromTap = false;
          plat.jumpsLeft = Math.max(0, plat.jumpsLeft - 1);
          plat.jumpHoldTracked = !isTapJump;
          plat.jumpCutApplied = false;
          plat.minJumpTimer = MIN_JUMP_TIME * 0.85;
          plat.flipAnim = prefersReducedMotion() ? 0 : 0.28;
          plat.squashX = 0.78;
          plat.squashY = 1.26;
          spawnDust(S, plat.x, plat.y + HERO_HH, 6, 2.2);
          spawnDust(S, plat.x, plat.y + 0.08, 3, 1.5, 0, "#EAE5F8");
          spawnRing(S, plat.x, plat.y + HERO_HH * 0.9, "#7C74BD", 0.56, 0.18, 0.28);
          emitBurst(S, api, plat.x, plat.y + 0.32, "#7C74BD");
          playSfx("jump");
        }
      }

      if (plat.jumpBuffer > 0) {
        plat.jumpBuffer = Math.max(0, plat.jumpBuffer - dt);
        if (plat.jumpBuffer === 0) plat.bufferedFromTap = false;
      }

      if (plat.minJumpTimer > 0) {
        plat.minJumpTimer = Math.max(0, plat.minJumpTimer - dt);
      }

      // Variable jump height: release early (after minimum hop rise) for a crisp short hop
      const canCutJump = plat.vy < 0 && plat.jumpHoldTracked && !jumpHeld && plat.minJumpTimer <= 0;
      if (canCutJump && !plat.jumpCutApplied) {
        if (plat.vy < -3.2) {
          plat.vy *= JUMP_CUT_FACTOR;
        }
        plat.jumpCutApplied = true;
      }

      // Gravity curve: apex control + crisp jump-cut + snappy fall + responsive Down fast-fall for precise stomps & landings
      const fastFalling = Boolean(held.down && !plat.onGround && plat.vy > -1.0);
      plat.fastFalling = fastFalling;
      let effGravity = gravity;
      if (fastFalling) {
        effGravity = gravity * FAST_FALL_GRAV_MULT;
      } else if (canCutJump) {
        effGravity = gravity * CUT_GRAV_MULT;
      } else if (Math.abs(plat.vy) < 1.6 && jumpHeld && !plat.onGround) {
        effGravity = gravity * APEX_GRAV_MULT;
      } else if (plat.vy > 0) {
        effGravity = gravity * FALL_GRAV_MULT;
      }
      const fallCap = fastFalling ? MAX_FAST_FALL_SPEED : MAX_FALL_SPEED;
      plat.vy = Math.min(fallCap, plat.vy + effGravity * dt);

      // Subtle rising/stomp sparkle trail or downward dive flecks while fast-falling
      if (!plat.onGround && (plat.vy < -5.2 || (fastFalling && plat.vy > 7.5))) {
        plat.trailTimer = (plat.trailTimer || 0) - dt;
        if (plat.trailTimer <= 0) {
          const trailCol = fastFalling ? "#D6CEE8" : plat.stompCombo > 0 ? "#4B9F78" : "#7C74BD";
          spawnTrailDot(S, plat.x, plat.y + (fastFalling ? -0.18 : 0.14), trailCol);
          plat.trailTimer = fastFalling ? 0.055 : 0.048;
        }
      } else {
        plat.trailTimer = 0;
      }

      // Horizontal collision with subtle ledge toe-stub step-up forgiveness
      const nx = plat.x + plat.vx * dt;
      let steppedUp = false;
      if (!api.rectHitsWall(nx, plat.y, HERO_HW, HERO_HH)) {
        plat.x = nx;
      } else {
        // If airborne and barely clipping the top sliver of a walkable ledge, step up smoothly
        if (!plat.onGround && plat.vy > -2.5 && Math.abs(plat.vx) > 0.1) {
          const ledgeRow = Math.floor(plat.y + HERO_HH);
          const snapY = ledgeRow - HERO_HH - 0.002;
          const climbDist = plat.y - snapY;
          if (
            climbDist > 0 &&
            climbDist <= 0.2 &&
            !api.rectHitsWall(nx, snapY, HERO_HW, HERO_HH) &&
            !api.rectHitsWall(plat.x, snapY, HERO_HW, HERO_HH)
          ) {
            plat.x = nx;
            plat.y = snapY;
            plat.vy = 0;
            plat.onGround = true;
            plat.coyote = COYOTE_TIME;
            plat.jumpsLeft = 2;
            if (!hasSpringAt(S, Math.floor(nx), ledgeRow - 1)) {
              const hadAirChain = (plat.stompCombo || 0) >= 2;
              plat.stompCombo = 0;
              if (hadAirChain) api.emitHud();
            }
            plat.jumpHoldTracked = false;
            plat.jumpCutApplied = false;
            plat.fastFalling = false;
            plat.flipAnim = 0;
            plat.squashX = 1.12;
            plat.squashY = 0.88;
            spawnDust(S, plat.x, plat.y + HERO_HH, 3, 1.1);
            steppedUp = true;
          }
        }
        if (!steppedUp) {
          if (plat.vx > 0) {
            plat.x = Math.floor(nx + HERO_HW) - HERO_HW - 0.002;
          } else if (plat.vx < 0) {
            plat.x = Math.ceil(nx - HERO_HW) + HERO_HW + 0.002;
          }
          plat.vx = 0;
        }
      }

      // Vertical collision with provably safe corner-bonk forgiveness & Mario block-bump
      const wasOnGround = plat.onGround;
      const prevY = plat.y;
      const prevVy = plat.vy;
      const ny = plat.y + plat.vy * dt;
      if (steppedUp && plat.vy >= 0) {
        plat.onGround = true;
      } else if (!api.rectHitsWall(plat.x, ny, HERO_HW, HERO_HH)) {
        plat.y = ny;
        plat.onGround = false;
      } else {
        if (plat.vy > 0) {
          plat.y = Math.floor(ny + HERO_HH) - HERO_HH - 0.002;
          plat.onGround = true;
          plat.vy = 0;
          plat.jumpHoldTracked = false;
          plat.jumpCutApplied = false;
          plat.flipAnim = 0;
          if (!wasOnGround && prevVy > 3.6) {
            const impact = clamp((prevVy - 3.6) / 13.5, 0, 1);
            plat.squashX = 1.12 + impact * 0.22;
            plat.squashY = 0.89 - impact * 0.19;
            const landPal = resolvePlatformPalette(S);
            spawnDust(S, plat.x, plat.y + HERO_HH, impact > 0.65 ? 6 : 4, 1.3 + impact * 0.9);
            spawnDust(S, plat.x, plat.y + HERO_HH, impact > 0.65 ? 4 : 2, 1.6 + impact * 0.8, 0, landPal.capTop || landPal.cap);
          }
        } else {
          // Corner forgiveness when barely clipping a ledge edge while ascending (strictly wall-safe)
          let nudged = false;
          const nudgeSteps = [0.06, 0.12, 0.18, 0.24];
          const nudgeDirs = move !== 0 ? [move, -move] : [-1, 1];
          outerNudge: for (const step of nudgeSteps) {
            for (const dir of nudgeDirs) {
              const candX = plat.x + dir * step;
              if (
                !api.rectHitsWall(candX, ny, HERO_HW, HERO_HH) &&
                !api.rectHitsWall(candX, plat.y, HERO_HW, HERO_HH)
              ) {
                plat.x = candX;
                plat.y = ny;
                nudged = true;
                break outerNudge;
              }
            }
          }
          if (!nudged) {
            const ceilRow = Math.floor(ny - HERO_HH);
            let hitCol = Math.floor(plat.x);
            if (!isVisiblePlatformTile(S.playGrid, hitCol, ceilRow)) {
              const leftCol = Math.floor(plat.x - HERO_HW);
              const rightCol = Math.floor(plat.x + HERO_HW);
              if (isVisiblePlatformTile(S.playGrid, leftCol, ceilRow)) hitCol = leftCol;
              else if (isVisiblePlatformTile(S.playGrid, rightCol, ceilRow)) hitCol = rightCol;
            }
            const hitVisibleBlock = isVisiblePlatformTile(S.playGrid, hitCol, ceilRow);
            if (hitVisibleBlock) {
              spawnDust(S, plat.x, ceilRow + 1.02, 2, 0.9);
              spawnBlockBump(S, hitCol, ceilRow);
              let bumpedReward = false;
              if (ceilRow > 0 && S.playGrid[ceilRow - 1]?.[hitCol] === "o") {
                bumpedReward = collectCoinAt(S, api, hitCol, ceilRow - 1, true) || bumpedReward;
              }
              // Classic Mario bump: knock out any patrol foe standing directly on top of the bumped block!
              if (ceilRow > 0) {
                for (const f of S.platFoes) {
                  if (!f.alive) continue;
                  const onBumpedCol = Math.abs(f.x - (hitCol + 0.5)) < 0.72;
                  const onBumpedRow = Math.abs((f.y + FOE_HH) - ceilRow) < 0.35;
                  if (onBumpedCol && onBumpedRow) {
                    defeatFoe(S, api, f, "BUMP KO!", true);
                    bumpedReward = true;
                  }
                }
              }
              if (!bumpedReward) playSfx("click");
            }
            plat.y = Math.ceil(ny - HERO_HH) + HERO_HH + 0.002;
            plat.vy = 0;
          }
        }
      }

      // Pit safety net (in case a custom edited grid opens the bottom border)
      if (plat.y > S.playGrid.length + 0.6) {
        api.triggerDeath(true);
        return;
      }

      // Collect coins overlapping hero hitbox (forgiving corner sweep)
      const minTx = Math.floor(plat.x - HERO_HW);
      const maxTx = Math.floor(plat.x + HERO_HW);
      const minTy = Math.floor(plat.y - HERO_HH);
      const maxTy = Math.floor(plat.y + HERO_HH);
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          if (S.playGrid[ty]?.[tx] === "o") {
            collectCoinAt(S, api, tx, ty, false);
          }
        }
      }

      // 2.5D Coiled Spring Bounce Pads (high vertical launch, preserves horizontal momentum & stompCombo!)
      if (Array.isArray(S.platSprings) && S.platSprings.length) {
        for (const sp of S.platSprings) {
          if (sp.cooldown > 0) sp.cooldown = Math.max(0, sp.cooldown - dt);
          if (sp.boingAnim > 0) sp.boingAnim = Math.max(0, sp.boingAnim - dt * 2.6);
          if (
            sp.cooldown <= 0 &&
            plat.vy >= -1.2 &&
            Math.abs(plat.x - sp.x) < 0.46 &&
            plat.y + HERO_HH >= sp.y - 0.36 &&
            plat.y + HERO_HH <= sp.y + 0.18
          ) {
            const launchY = Math.min(plat.y, sp.y - HERO_HH - 0.18);
            if (!api.rectHitsWall(plat.x, launchY, HERO_HW, HERO_HH)) {
              plat.y = launchY;
            }
            plat.vy = -jumpVel * 1.36;
            plat.onGround = false;
            plat.coyote = 0;
            plat.jumpsLeft = 1;
            plat.jumpHoldTracked = false;
            plat.jumpCutApplied = false;
            plat.fastFalling = false;
            plat.springLaunchTimer = 0.38;
            plat.squashX = 0.72;
            plat.squashY = 1.34;
            sp.boingAnim = 1.0;
            sp.cooldown = 0.18;
            spawnRing(S, sp.x, sp.y - 0.18, "#E85D75", 0.68, 0.26, 0.34);
            spawnDust(S, sp.x, sp.y - 0.05, 5, 1.8, 0, "#FFE082");
            emitBurst(S, api, sp.x, sp.y - 0.18, "#E85D75");
            emitPop(S, api, sp.x, sp.row + 0.2, "BOING!", "#D94E67", 1.16);
            playSfx("jump", { pitch: 1.34 });
            break;
          }
        }
      }

      if (plat.onGround && plat.stompCombo > 0) {
        const hadAirChain = plat.stompCombo >= 2;
        plat.stompCombo = 0;
        if (hadAirChain) api.emitHud();
      }

      // Update bouncing coin animations, dust particles & expanding rings
      S.platCoinPops = S.platCoinPops.filter(c => {
        c.life -= dt;
        c.vy += 18 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.spin += 14 * dt;
        return c.life > 0;
      });
      S.platDust = S.platDust.filter(d => {
        d.life -= dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += 2.5 * dt;
        return d.life > 0;
      });
      S.platRings = S.platRings.filter(r => {
        r.life -= dt;
        return r.life > 0;
      });
      if (S.platBumps && S.platBumps.length) {
        S.platBumps = S.platBumps.filter(b => {
          b.life -= dt;
          return b.life > 0;
        });
      }
      if (S.platTrail && S.platTrail.length) {
        S.platTrail = S.platTrail.filter(t => {
          t.life -= dt;
          return t.life > 0;
        });
      }
      if (S.platTumbles && S.platTumbles.length) {
        S.platTumbles = S.platTumbles.filter(tb => {
          tb.life -= dt;
          tb.vy += 19 * dt;
          tb.x += tb.vx * dt;
          tb.y += tb.vy * dt;
          tb.rot += tb.vrot * dt;
          return tb.life > 0;
        });
      }

      // Mid-level obby checkpoint activation
      const cp = S.platCheckpoint;
      if (cp && !cp.activated && Math.hypot(plat.x - cp.x, plat.y - cp.y) < 0.78) {
        cp.activated = true;
        cp.reached = true;
        cp.popAnim = 1.0;
        S.platSpawn = {
          x: cp.x,
          y: cp.spawnY,
          col: cp.col,
          row: cp.row,
          isCheckpoint: true
        };
        spawnRing(S, cp.x, cp.row + 0.88, "#58A686", 0.72, 0.28, 0.38);
        spawnDust(S, cp.x, cp.row + 0.96, 6, 1.9);
        emitBurst(S, api, cp.x, cp.row + 0.45, "#58A686");
        emitPop(S, api, cp.x, cp.row + 0.08, "CHECKPOINT!", "#4B9F78", 1.16);
        playSfx("boost");
        api.emitHud();
      }

      // Floor hazard basins (bubbling lava, shimmering tide, or 2.5D spikes — forgiving hitbox so grazing edges stays fair)
      if (Array.isArray(S.platHazards) && S.platHazards.length && plat.invuln <= 0 && plat.spawnGrace <= 0) {
        const heroL = plat.x - HERO_HW * 0.85;
        const heroR = plat.x + HERO_HW * 0.85;
        const heroB = plat.y + HERO_HH;
        const heroT = plat.y - HERO_HH * 0.5;
        for (const h of S.platHazards) {
          const padL = isHazardAt(S, h.col - 1, h.row) ? 0 : 0.16;
          const padR = isHazardAt(S, h.col + 1, h.row) ? 0 : 0.16;
          const hzL = h.col + padL;
          const hzR = h.col + 1 - padR;
          const hzT = h.row + 0.48;
          const hzB = h.row + 1.02;
          if (heroR > hzL && heroL < hzR && heroB > hzT && heroT < hzB) {
            const burstColor = h.kind === "water" ? "#5EA6BA" : h.kind === "lava" ? "#DC7A54" : "#C66374";
            const label = h.kind === "water" ? "SPLASH!" : h.kind === "lava" ? "TOO HOT!" : "OUCH!";
            spawnDust(S, plat.x, h.row + 0.62, 6, 2.1, 0, burstColor);
            emitBurst(S, api, plat.x, h.row + 0.58, burstColor);
            emitPop(S, api, plat.x, h.row + 0.12, label, burstColor);
            api.triggerDeath(true);
            return;
          }
        }
      }

      // Gentle foe-to-foe bump turnaround so two patrol foes sharing a ledge bounce apart cleanly instead of stacking
      for (let i = 0; i < S.platFoes.length; i++) {
        const a = S.platFoes[i];
        if (!a.alive) continue;
        for (let j = i + 1; j < S.platFoes.length; j++) {
          const b = S.platFoes[j];
          if (!b.alive) continue;
          if (Math.abs(a.y - b.y) < 0.35 && Math.abs(a.x - b.x) < 0.64) {
            if (a.x <= b.x && (a.dir > 0 || b.dir < 0)) {
              a.dir = -1;
              b.dir = 1;
            } else if (a.x > b.x && (a.dir < 0 || b.dir > 0)) {
              a.dir = 1;
              b.dir = -1;
            }
          }
        }
      }

      // Patrol foes & anti-tunneling Mario-style head-stomp
      for (const f of S.platFoes) {
        if (!f.alive) {
          if (f.squashed > 0) f.squashed = Math.max(0, f.squashed - dt);
          continue;
        }
        f.bobPhase += dt * 7;

        const fnx = f.x + f.dir * foeSpeed * dt;
        const probeX = fnx + f.dir * 0.34;
        const foeRow = Math.floor(f.y + FOE_HH - 0.05);
        const probeCol = Math.floor(probeX);
        const aheadWall =
          api.isWallAt(probeX, f.y) ||
          isHazardAt(S, probeCol, foeRow) ||
          hasSpringAt(S, probeCol, foeRow);
        const floorBelow = api.isWallAt(probeX, f.y + FOE_HH + 0.18);
        if (aheadWall || !floorBelow) {
          const oppX = f.x - f.dir * 0.34;
          const oppCol = Math.floor(oppX);
          const oppWall =
            api.isWallAt(oppX, f.y) ||
            isHazardAt(S, oppCol, foeRow) ||
            hasSpringAt(S, oppCol, foeRow);
          const oppFloor = api.isWallAt(oppX, f.y + FOE_HH + 0.18);
          if (!oppWall && oppFloor) {
            f.dir *= -1;
          }
        } else {
          f.x = fnx;
        }

        if (Math.abs(plat.x - f.x) < 0.64 && Math.abs(plat.y - f.y) < 0.66) {
          const fallingOntoHead =
            (plat.vy > 0.2 || prevVy > 0.2 || !plat.onGround) &&
            (plat.y < f.y - 0.04 || prevY <= f.y - 0.2);
          if (fallingOntoHead) {
            const stompSnapY = Math.min(plat.y, f.y - 0.26);
            if (!api.rectHitsWall(plat.x, stompSnapY, HERO_HW, HERO_HH)) {
              plat.y = stompSnapY;
            }
            plat.stompCombo = (plat.stompCombo || 0) + 1;
            const combo = plat.stompCombo;
            const highBounce = jumpHeld || plat.jumpBuffer > 0;
            const bounceMult =
              combo >= 3
                ? highBounce
                  ? 1.32
                  : 1.18
                : combo === 2
                  ? highBounce
                    ? 1.24
                    : 1.08
                  : highBounce
                    ? 1.16
                    : 0.94;
            plat.vy = -jumpVel * bounceMult;
            plat.onGround = false;
            plat.jumpBuffer = 0;
            plat.bufferedFromTap = false;
            plat.stompBoostTimer = highBounce ? 0 : 0.11;
            plat.jumpHoldTracked = highBounce;
            plat.jumpCutApplied = false;
            plat.minJumpTimer = highBounce ? MIN_JUMP_TIME : 0;
            plat.jumpsLeft = 1;
            plat.invuln = Math.max(plat.invuln, 0.16);
            if (combo >= 3) {
              plat.flipAnim = prefersReducedMotion() ? 0 : 0.28;
            } else if (combo === 2) {
              plat.flipAnim = prefersReducedMotion() ? 0 : 0.26;
            }
            plat.squashX = highBounce || combo >= 2 ? 1.34 : 1.26;
            plat.squashY = highBounce || combo >= 2 ? 0.68 : 0.75;
            if (highBounce || combo >= 2) {
              const ringCol = combo >= 3 ? "#D98A1C" : combo === 2 ? "#2B9EB3" : "#E4BE5E";
              spawnRing(S, f.x, f.y + 0.12, ringCol, 0.74, 0.28, 0.34);
            }
            const bonusCoins = Math.min(3, combo);
            const label =
              combo >= 3
                ? `${combo}x AIR COMBO! +${bonusCoins}`
                : combo === 2
                  ? "2x CHAIN! +2"
                  : "STOMP! +1";
            defeatFoe(S, api, f, label, false, combo);
          } else if (plat.invuln <= 0 && plat.spawnGrace <= 0) {
            api.triggerDeath(true);
            return;
          }
        }
      }

      // Smooth following camera
      updateCamera(S, api, dt, false);

      // Goal check (game.js triggerWin() triggers flash, confetti, win overlay, and SketchSFX.play("win"))
      if (Math.hypot(plat.x - (S.finishPos.x + 0.5), plat.y - (S.finishPos.y + 0.5)) < 0.68) {
        plat.vx = 0;
        plat.vy = 0;
        plat.invuln = 0;
        plat.flipAnim = 0;
        plat.respawnAnim = 0;
        plat.fastFalling = false;
        plat.squashX = 0.84;
        plat.squashY = 1.22;
        emitBurst(S, api, plat.x, plat.y, "#4B9F78");
        emitBurst(S, api, S.finishPos.x + 0.5, S.finishPos.y + 0.35, "#E4BE5E");
        api.triggerWin();
      }
    },

    drawBackground(S, api, ctx, layout, colors, ts) {
      // Leave background transparent when a generated painted backdrop or 3D Stage diorama is active
      // (Note: in Stage mode, SketchScene3D renders immediately behind #playCanvas before /api/art arrives, avoiding any boxed sky card or 1-frame snap)
      let skyFadeAlpha = 1;
      if (isExternalStageBackdrop(S)) return;
      if (hasActiveBackdrop(S, api)) {
        const bdAlpha = typeof S.backdropAlpha === "number" ? clamp(S.backdropAlpha, 0, 1) : 1;
        if (bdAlpha >= 0.98) return;
        skyFadeAlpha = 1 - bdAlpha;
      }

      const animTs = getAnimTs(S, ts);
      const { cw, ch } = getLogicalCanvasDims(S, layout);
      const pal = resolvePlatformPalette(S);

      ctx.save();
      if (skyFadeAlpha < 1) ctx.globalAlpha = skyFadeAlpha;

      // Open storybook sky gradient (overdrawn 24px so screen shake never shows white canvas edges)
      const grad = ctx.createLinearGradient(0, -24, 0, ch + 24);
      grad.addColorStop(0, pal.top);
      grad.addColorStop(0.76, pal.horizon || colors.floorA);
      grad.addColorStop(1, pal.horizon || colors.floorA);
      ctx.fillStyle = grad;
      ctx.fillRect(-24, -24, cw + 48, ch + 48);

      const camX = S.platCam ? S.platCam.x : 0;
      const camY = S.platCam ? S.platCam.y : 0;
      const cols = (S.playGrid[0] && S.playGrid[0].length) || 16;
      const goalOnRight = !S.finishPos || S.finishPos.x >= cols * 0.5;
      const bgScale = clamp(ch / 420, 0.52, 1.35);

      ctx.save();

      // Glowing pastel sun (or crescent moon on twilight/space/lantern themes) placed opposite the Goal for clean contrast
      const orbBaseX = goalOnRight ? cw * 0.14 : cw * 0.85;
      const orbX = orbBaseX - clamp(camX * 0.04, -24, 24);
      const orbY = 54 * bgScale - clamp(camY * 0.04, -14 * bgScale, 14 * bgScale);
      ctx.fillStyle = pal.sunGlow || "rgba(255, 232, 140, 0.36)";
      ctx.beginPath();
      ctx.arc(orbX, orbY, 36 * bgScale, 0, Math.PI * 2);
      ctx.fill();

      if (!pal.stars) {
        // Gentle sunny outer corona ring
        ctx.fillStyle = pal.sunGlow || "rgba(255, 232, 140, 0.24)";
        ctx.globalAlpha = skyFadeAlpha * 0.5;
        const coronaPulse = prefersReducedMotion() ? 0 : Math.sin(animTs / 900) * 3;
        ctx.beginPath();
        ctx.arc(orbX, orbY, (48 + coronaPulse) * bgScale, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = skyFadeAlpha;
      }

      ctx.fillStyle = pal.sun || "#FFE680";
      ctx.beginPath();
      ctx.arc(orbX, orbY, 20 * bgScale, 0, Math.PI * 2);
      ctx.fill();
      if (pal.stars) {
        // Carve a charming crescent moon
        ctx.fillStyle = pal.top;
        ctx.beginPath();
        ctx.arc(orbX + 7.5 * bgScale, orbY - 4.8 * bgScale, 15.8 * bgScale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twinkling stars on twilight/space/lantern themes
      if (pal.stars) {
        for (let i = 0; i < 20; i++) {
          const sx = (((i * 97 + 41 - camX * 0.08) % cw) + cw) % cw;
          const sy = 16 * bgScale + ((i * 53) % Math.max(64, Math.floor(ch * 0.54)));
          const twinkle = 0.35 + 0.6 * Math.abs(Math.sin(animTs / 520 + i * 1.3));
          ctx.fillStyle = `rgba(255, 252, 230, ${twinkle.toFixed(3)})`;
          if (i % 5 === 0) {
            const sr = 3.8 * bgScale * twinkle;
            ctx.beginPath();
            ctx.moveTo(sx, sy - sr);
            ctx.lineTo(sx + sr * 0.3, sy - sr * 0.3);
            ctx.lineTo(sx + sr, sy);
            ctx.lineTo(sx + sr * 0.3, sy + sr * 0.3);
            ctx.lineTo(sx, sy + sr);
            ctx.lineTo(sx - sr * 0.3, sy + sr * 0.3);
            ctx.lineTo(sx - sr, sy);
            ctx.lineTo(sx - sr * 0.3, sy - sr * 0.3);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.arc(sx, sy, (i % 3 === 0 ? 2.2 : 1.4) * bgScale, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Fluffy parallax clouds (proportionally scaled for both phones and wide stages)
      ctx.fillStyle = pal.cloud;
      const drift = animTs * (prefersReducedMotion() ? 0.001 : 0.008) * bgScale;
      const cloudPad = 110 * bgScale;
      for (let i = 0; i < 5; i++) {
        const span = cw + cloudPad * 2;
        const cx = (((i * 195 * bgScale + 80 * bgScale + drift - camX * 0.2) % span) + span) % span - cloudPad;
        const cy = (38 + (i % 3) * 28) * bgScale - clamp(camY * 0.07, -14 * bgScale, 14 * bgScale);
        const r = (15 + (i % 3) * 4.5) * bgScale;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.9, cy - 5 * bgScale, r * 0.88, 0, Math.PI * 2);
        ctx.arc(cx + r * 1.75, cy + 1 * bgScale, r * 0.74, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant soft mountain / hill silhouettes (raised so rolling storybook hills peek warmly above the bottom ground on wide & stage canvases!)
      ctx.fillStyle = pal.hillBack || "rgba(124, 116, 189, 0.18)";
      const backStep = Math.max(150, Math.round(300 * bgScale));
      const backShift = -(camX * 0.22) % backStep;
      ctx.beginPath();
      ctx.moveTo(-24, ch + 24);
      for (let hx = backShift - backStep; hx <= cw + backStep + 24; hx += backStep) {
        ctx.quadraticCurveTo(hx + backStep * 0.5, ch - 196 * bgScale, hx + backStep, ch - 86 * bgScale);
      }
      ctx.lineTo(cw + 24, ch + 24);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.hillFront || "rgba(248, 212, 228, 0.26)";
      const hillStep = Math.max(120, Math.round(240 * bgScale));
      const hillShift = -(camX * 0.36) % hillStep;
      ctx.beginPath();
      ctx.moveTo(-24, ch + 24);
      for (let hx = hillShift - hillStep; hx <= cw + hillStep + 24; hx += hillStep) {
        ctx.quadraticCurveTo(hx + hillStep * 0.5, ch - 144 * bgScale, hx + hillStep, ch - 68 * bgScale);
      }
      ctx.lineTo(cw + 24, ch + 24);
      ctx.closePath();
      ctx.fill();

      // Subtle distant horizon bush / ridge puffs along the front hills
      ctx.fillStyle = pal.shrub || pal.hillBack || "rgba(116, 204, 156, 0.24)";
      const bushStep = Math.max(96, Math.round(190 * bgScale));
      const bushShift = -(camX * 0.44) % bushStep;
      for (let bx = bushShift - bushStep; bx <= cw + bushStep + 20; bx += bushStep) {
        const by = ch - 94 * bgScale;
        ctx.beginPath();
        ctx.arc(bx + 42 * bgScale, by, 13 * bgScale, 0, Math.PI * 2);
        ctx.arc(bx + 56 * bgScale, by - 5 * bgScale, 16 * bgScale, 0, Math.PI * 2);
        ctx.arc(bx + 72 * bgScale, by + 1 * bgScale, 12 * bgScale, 0, Math.PI * 2);
        ctx.fill();
      }

      // Whisper-faint notebook paper lines (subtle storybook cue without maze grid feel)
      const gridStep = S.platCam?.viewTile || layout.tile || 36;
      if (gridStep >= 18) {
        const ox = (((S.platCam ? S.platCam.offX : layout.offX) % gridStep) + gridStep) % gridStep;
        const oy = (((S.platCam ? S.platCam.offY : layout.offY) % gridStep) + gridStep) % gridStep;
        ctx.strokeStyle = pal.grid || "rgba(124, 116, 189, 0.032)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = ox; gx < cw; gx += gridStep) {
          ctx.moveTo(gx + 0.5, 0);
          ctx.lineTo(gx + 0.5, ch);
        }
        for (let gy = oy; gy < ch; gy += gridStep) {
          ctx.moveTo(0, gy + 0.5);
          ctx.lineTo(cw, gy + 0.5);
        }
        ctx.stroke();
      }
      ctx.restore();
      ctx.restore();
    },

    drawUnderTiles(S, api, ctx, layout) {
      const { cw, ch } = getLogicalCanvasDims(S, layout);
      if (!S.platCam || S.platCam.cw !== cw || S.platCam.ch !== ch || S.platCam.layoutTile !== layout.tile) {
        updateCamera(S, api, 0, true);
      }
      const cam = S.platCam;
      if (!cam) return;

      // Apply camera transform around game.js's tile loop and our drawActors
      ctx.save();
      ctx.translate(cam.offX, cam.offY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-layout.offX, -layout.offY);
      cam.pushed = true;
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile, ts) {
      const pal = resolvePlatformPalette(S);
      const hasBackdrop = hasActiveBackdrop(S, api);
      const darkStage = isDarkStageBackdrop(S);
      const animTs = getAnimTs(S, ts);

      if (ch === "#") {
        drawPlatformTile(S, ctx, x, y, px, py, tile, pal, hasBackdrop, darkStage);
        return true;
      }
      if (ch === "o") {
        drawPlatformCoin(S, api, ctx, x, y, px, py, tile, animTs);
        return true;
      }
      if (ch === "F") {
        drawGoalFlagpole(S, api, ctx, x, y, px, py, tile, animTs);
        return true;
      }
      return false;
    },

    drawActors(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;
      const plat = S.plat;
      const rows = S.playGrid.length;
      const { topDepth } = get25DDepths(tile);
      const animTs = getAnimTs(S, ts);

      // Subtle grounded Start pad decal anchored at the original Start P tile with a tiny goal-pointing chevron
      const startPad = S.platOriginSpawn || S.platSpawn;
      if (startPad) {
        const spx = offX + startPad.x * tile;
        const spy = offY + (startPad.y + HERO_HH) * tile - topDepth * 0.25;
        const goalDir = !S.finishPos || S.finishPos.x + 0.5 >= startPad.x ? 1 : -1;
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.56)";
        ctx.beginPath();
        ctx.roundRect(spx - tile * 0.28, spy - 2.2, tile * 0.56, 4.4, 2.2);
        ctx.fill();
        // Tiny subtle directional arrow on the deck pointing toward the Goal
        const chevX = spx + goalDir * tile * 0.14;
        ctx.fillStyle = "rgba(83, 158, 184, 0.72)";
        ctx.beginPath();
        ctx.moveTo(chevX + goalDir * 3.5, spy);
        ctx.lineTo(chevX - goalDir * 2.5, spy - 2.4);
        ctx.lineTo(chevX - goalDir * 2.5, spy + 2.4);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }

      // Obby floor hazard basins (bubbling lava, shimmering tide, or 2.5D spikes seated in the bottom floor)
      if (S.platHazards && S.platHazards.length) {
        drawFloorHazards(S, ctx, tile, offX, offY, animTs);
      }

      // Automatic mid-level obby checkpoint flag (drawn behind hero & foes)
      if (S.platCheckpoint) {
        drawCheckpointFlag(ctx, S.platCheckpoint, tile, offX, offY, animTs);
      }

      // Auto-placed 2.5D Coiled Spring Bounce Pads
      if (S.platSprings && S.platSprings.length) {
        drawSpringPads(S, ctx, tile, offX, offY, animTs);
      }

      // Subtle celebration sparkles around the Goal flag (extra golden shimmer once all coins are collected!)
      if (S.finishPos) {
        const gx = offX + (S.finishPos.x + 0.5) * tile;
        const gy = offY + (S.finishPos.y + 0.5) * tile;
        const allCoinsGlow = Boolean(S.platAllCoinsGot);
        const sparkleCount = allCoinsGlow ? 4 : 3;
        ctx.save();
        for (let i = 0; i < sparkleCount; i++) {
          const ang = animTs / (allCoinsGlow ? 540 : 700) + i * ((Math.PI * 2) / sparkleCount);
          const sx = gx + Math.cos(ang) * tile * 0.42;
          const sy = gy + Math.sin(ang) * tile * 0.34 - tile * 0.08;
          const alpha = (allCoinsGlow ? 0.52 : 0.35) + 0.3 * Math.sin(animTs / 260 + i * 2);
          ctx.fillStyle = allCoinsGlow
            ? `rgba(244, 206, 98, ${Math.min(0.95, alpha).toFixed(3)})`
            : `rgba(229, 169, 60, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.8, tile * (allCoinsGlow ? 0.068 : 0.055)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Expanding air-jump & stomp impact rings
      S.platRings.forEach(r => {
        const progress = 1 - clamp(r.life / r.maxLife, 0, 1);
        const alpha = (1 - progress) * 0.58;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(1.8, tile * 0.065 * (1 - progress * 0.4));
        ctx.beginPath();
        ctx.ellipse(
          offX + r.x * tile,
          offY + r.y * tile,
          tile * (0.14 + progress * r.maxRx),
          tile * (0.06 + progress * r.maxRy),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      });

      // Grounded shadow beneath hero on the 2.5D top deck (shifted slightly right for top-left light)
      if (plat) {
        let shadowY = null;
        let shadowCol = Math.floor(plat.x);
        let shadowGx = plat.x;
        const startRow = Math.floor(plat.y + HERO_HH);
        if (plat.onGround && startRow + 1 < rows && S.playGrid[startRow + 1]?.[shadowCol] !== "#") {
          const leftCol = Math.floor(plat.x - HERO_HW);
          const rightCol = Math.floor(plat.x + HERO_HW);
          if (S.playGrid[startRow + 1]?.[leftCol] === "#") {
            shadowY = startRow + 1;
            shadowCol = leftCol;
            shadowGx = Math.min(plat.x, leftCol + 0.88);
          } else if (S.playGrid[startRow + 1]?.[rightCol] === "#") {
            shadowY = startRow + 1;
            shadowCol = rightCol;
            shadowGx = Math.max(plat.x, rightCol + 0.12);
          }
        }
        if (shadowY === null) {
          for (let r = startRow; r < rows; r++) {
            if (S.playGrid[r]?.[shadowCol] === "#") {
              shadowY = r;
              break;
            }
          }
        }
        if (shadowY !== null) {
          const dist = Math.max(0, shadowY - (plat.y + HERO_HH));
          const idleSwell = plat.onGround && Math.abs(plat.vx) <= 0.6 ? Math.sin(animTs / 340) * 0.02 : 0;
          const overHazard = shadowY > 0 && isHazardAt(S, shadowCol, shadowY - 1);
          const alpha = clamp(0.25 - dist * 0.04, 0.05, 0.25) * (overHazard ? 0.48 : 1);
          const rx = tile * clamp(0.3 - dist * 0.025 - idleSwell, 0.14, 0.31);
          ctx.save();
          ctx.fillStyle = overHazard
            ? `rgba(88, 34, 28, ${alpha.toFixed(3)})`
            : `rgba(35, 30, 56, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(
            offX + shadowGx * tile + 2,
            offY + shadowY * tile - topDepth * 0.28,
            rx,
            tile * 0.068,
            0,
            0,
            Math.PI * 2
          );
          ctx.fill();
          ctx.restore();
        }
      }

      // Rising jump & stomp sparkle trail
      if (S.platTrail && S.platTrail.length) {
        ctx.save();
        S.platTrail.forEach(tr => {
          const frac = clamp(tr.life / tr.maxLife, 0, 1);
          ctx.globalAlpha = frac * 0.42;
          ctx.fillStyle = tr.color;
          ctx.beginPath();
          ctx.arc(offX + tr.x * tile, offY + tr.y * tile, tile * (0.06 + frac * 0.08), 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      // Dust puffs & landing turf flecks
      S.platDust.forEach(d => {
        const alpha = clamp(d.life / d.maxLife, 0, 1) * (d.color ? 0.78 : 0.55);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.fillStyle = d.color || "#FFFFFF";
        ctx.beginPath();
        ctx.arc(offX + d.x * tile, offY + d.y * tile, d.r * tile * (d.color ? 0.72 : 1), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Patrol foes (2.5D Animated Squishy Jelly Slimes & Armored Shell Beetles)
      S.platFoes.forEach(f => {
        if (!f.alive && f.squashed <= 0) return;
        const fx = offX + f.x * tile;
        const fy = offY + f.y * tile;
        drawPlatformFoe25D(ctx, tile, f, fx, fy, topDepth, animTs);
      });

      // Bouncing collected 3D-extruded faceted star coins
      S.platCoinPops.forEach(c => {
        const t = clamp(c.life / c.maxLife, 0, 1);
        const cx = offX + c.x * tile;
        const cy = offY + c.y * tile;
        const r = tile * 0.25;
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.6);
        ctx.translate(cx, cy);
        drawFacetedStarCoin25D(ctx, r, c.spin, tile);
        ctx.restore();
      });

      // Playful cartoon tumble ghost when the hero bonks & respawns
      const customHeroImg = hasCustomHeroImage(S);
      if (S.platTumbles && S.platTumbles.length) {
        S.platTumbles.forEach(tb => {
          const frac = clamp(tb.life / tb.maxLife, 0, 1);
          const tx = offX + tb.x * tile;
          const ty = offY + tb.y * tile;
          const tScale = 0.72 + frac * 0.28;
          ctx.save();
          ctx.globalAlpha = frac * 0.85;
          ctx.translate(tx, ty);
          ctx.save();
          ctx.rotate(tb.rot);
          ctx.scale(tb.face * tScale, tScale);
          if (customHeroImg) {
            api.drawHero(0, 1, tile * 0.72, 0);
          } else {
            drawPlatformHero25D(ctx, tile, null, colors, animTs, {
              facing: tb.face || 1,
              dizzy: true
            });
          }
          ctx.restore();

          // Crisp 5-point vector dizzy stars orbiting above bonked hero
          for (let i = 0; i < 2; i++) {
            const sa = tb.rot * 1.4 + i * Math.PI;
            const sr = Math.max(2.4, tile * 0.08);
            ctx.save();
            ctx.translate(Math.cos(sa) * tile * 0.38, Math.sin(sa) * tile * 0.22 - tile * 0.24);
            ctx.rotate(sa);
            ctx.fillStyle = "#F5CF62";
            ctx.strokeStyle = "#9C691C";
            ctx.lineWidth = 1;
            drawStarPath(ctx, sr, sr * 0.45);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        });
      }

      // Hero (custom kid hero cutout via api.drawHero OR Procedural 2.5D Expressive Platformer Hero)
      if (plat) {
        const px = offX + plat.x * tile;
        const py = offY + plat.y * tile - (plat.onGround ? topDepth * 0.24 : 0);
        const blinkDim = plat.invuln > 0 && Math.floor(plat.invuln * 12) % 2 === 1;
        const isRunning = plat.onGround && Math.abs(plat.vx) > 0.6;
        const walkBob = isRunning ? Math.abs(Math.sin(plat.walkPhase)) * tile * 0.065 : 0;
        const idleWave = plat.onGround && !isRunning ? Math.sin(animTs / 340) : 0;
        const idleBob = idleWave > 0 ? idleWave * tile * 0.036 : idleWave * tile * 0.012;
        const idleSquash = plat.onGround && !isRunning ? idleWave * 0.022 : 0;
        const airStretchY = !plat.onGround
          ? plat.fastFalling && plat.vy > 4
            ? 0.09
            : clamp(-plat.vy * 0.012, -0.07, 0.09)
          : 0;
        const respawnProg = plat.respawnAnim > 0 ? 1 - clamp(plat.respawnAnim / 0.34, 0, 1) : 1;
        const respawnScale =
          respawnProg < 1
            ? 0.45 + 0.55 * (1 - Math.pow(1 - respawnProg, 3)) + Math.sin(respawnProg * Math.PI) * 0.14
            : 1;
        const respawnWobble = respawnProg < 1 ? Math.sin(respawnProg * Math.PI * 3) * (1 - respawnProg) * 0.22 : 0;
        const sx = plat.squashX * (1 - airStretchY * 0.65 - idleSquash) * respawnScale;
        const sy = plat.squashY * (1 + airStretchY + idleSquash) * respawnScale;
        const flipProg = plat.flipAnim > 0 && !prefersReducedMotion() ? 1 - clamp(plat.flipAnim / 0.28, 0, 1) : 0;
        const flipAngle = flipProg > 0 ? flipProg * Math.PI * 2 : 0;
        const tilt = clamp(plat.vx * 0.025, -0.14, 0.14) + respawnWobble;

        // Crisp twin double-jump wings when airborne with mid-air jump still available
        if (!plat.onGround && plat.jumpsLeft > 0 && (plat.coyote <= 0 || plat.vy < -0.5 || plat.vy > 2.2)) {
          const flapWave = prefersReducedMotion() ? 0 : Math.sin(animTs / 85);
          const flutter = flapWave * tile * 0.04;
          const flapRot = flapWave * 0.16;
          ctx.save();
          ctx.globalAlpha = blinkDim ? 0.28 : 0.92;
          for (const side of [-1, 1]) {
            ctx.save();
            ctx.translate(px + side * tile * 0.36, py + tile * 0.02 + flutter);
            ctx.rotate(side * (-0.34 + flapRot));
            ctx.fillStyle = "#E4DFF4";
            ctx.strokeStyle = "rgba(92, 82, 148, 0.56)";
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.ellipse(side * tile * 0.02, tile * 0.045, tile * 0.095, tile * 0.048, side * 0.18, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#FFFFFF";
            ctx.strokeStyle = "rgba(92, 82, 148, 0.68)";
            ctx.lineWidth = 1.35;
            ctx.beginPath();
            ctx.ellipse(side * tile * 0.04, -tile * 0.015, tile * 0.12, tile * 0.062, side * -0.1, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.restore();
          }
          ctx.restore();
        }

        // Crisp downward slipstream wind streaks when holding Down for fast-fall dive
        if (!plat.onGround && plat.fastFalling && plat.vy > 6) {
          ctx.save();
          ctx.strokeStyle = "rgba(124, 116, 189, 0.45)";
          ctx.lineWidth = Math.max(1.4, tile * 0.04);
          ctx.lineCap = "round";
          for (const side of [-1, 1]) {
            const wx = px + side * tile * 0.34;
            const wy = py - tile * 0.28;
            ctx.beginPath();
            ctx.moveTo(wx, wy);
            ctx.lineTo(wx, wy - tile * 0.26);
            ctx.stroke();
          }
          ctx.restore();
        }

        ctx.save();
        if (blinkDim) ctx.globalAlpha = 0.42;
        ctx.translate(px, py - walkBob - idleBob);
        ctx.scale(plat.face * sx, sy);
        if (customHeroImg) {
          api.drawHero(0, 1, tile * 0.78, tilt * plat.face + flipAngle);
        } else {
          ctx.rotate(tilt * plat.face + flipAngle);
          drawPlatformHero25D(ctx, tile, plat, colors, animTs, {
            facing: plat.face || 1,
            dizzy: false
          });
        }
        ctx.restore();
      }

      // Restore camera transform before game.js draws screen-space particles, popups & overlays
      const cam = S.platCam;
      if (cam && cam.pushed) {
        ctx.restore();
        cam.pushed = false;
      }

      // 4-directional off-screen goal indicator pill for wide/tall scrolling levels (screen space)
      drawOffscreenGoalPill(S, ctx, cam, colors, animTs);
    },

    drawOverlay(S, _api, ctx, layout, _colors, ts) {
      if (!S.plat || S.canvas?.id === "lensCanvas" || S.finished) return;
      if (S.paused && S.silentPause) return;

      const plat = S.plat;
      const airChainActive = (plat.stompCombo || 0) >= 2 && !plat.onGround;
      const starStreakActive = (plat.coinStreak || 0) >= 2 && (plat.coinStreakTimer || 0) > 0;
      if (!airChainActive && !starStreakActive) return;

      const animTs = getAnimTs(S, ts);
      const { cw, ch } = getLogicalCanvasDims(S, layout);
      const is3Plus = airChainActive ? plat.stompCombo >= 3 : plat.coinStreak >= 4;
      const label = airChainActive
        ? `${plat.stompCombo}x AIR CHAIN`
        : `${plat.coinStreak}x STAR STREAK`;
      const accent = airChainActive
        ? is3Plus
          ? "#D98A1C"
          : "#2B9EB3"
        : "#D98A1C";
      const textCol = airChainActive && !is3Plus ? "#0F5E70" : "#8A5208";
      const barFrac = airChainActive
        ? clamp(0.32 + (1 - clamp((plat.vy + 12) / 26, 0, 1)) * 0.68, 0.2, 1)
        : clamp(plat.coinStreakTimer / 2.4, 0, 1);

      const uiScale = clamp(ch / 420, 0.88, 1.12);
      const pulse = prefersReducedMotion() ? 1 : 1 + Math.sin(animTs / 140) * 0.025;

      ctx.save();
      ctx.font = '800 11.5px "Plus Jakarta Sans", "DM Sans", sans-serif';
      const textW = ctx.measureText(label).width;
      const pillW = Math.max(126, Math.round(textW + 42));
      const pillH = 28;
      const cx = cw * 0.5;
      const cy = Math.max(20, Math.round(22 * uiScale));

      ctx.translate(cx, cy);
      ctx.scale(uiScale * pulse, uiScale * pulse);

      ctx.shadowColor = "rgba(28, 24, 46, 0.16)";
      ctx.shadowBlur = 8;
      ctx.shadowOffsetY = 2;
      ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
      ctx.strokeStyle = accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
      ctx.fill();
      ctx.shadowColor = "transparent";
      ctx.stroke();

      // Mini 5-point vector star icon
      ctx.save();
      ctx.translate(-pillW / 2 + 15, -1.5);
      ctx.fillStyle = "#F5CF62";
      ctx.strokeStyle = "#9C691C";
      ctx.lineWidth = 1;
      drawStarPath(ctx, 6.2, 2.8);
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Crisp uppercase combo typography
      ctx.fillStyle = textCol;
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, -pillW / 2 + 26, -1.5);

      // Draining combo bar along bottom inside edge
      const trackW = pillW - 26;
      const trackX = -trackW / 2;
      const trackY = pillH / 2 - 5.5;
      ctx.fillStyle = "rgba(120, 112, 162, 0.16)";
      ctx.beginPath();
      ctx.roundRect(trackX, trackY, trackW, 3, 1.5);
      ctx.fill();

      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.roundRect(trackX, trackY, Math.max(4, trackW * barFrac), 3, 1.5);
      ctx.fill();

      ctx.restore();
    },

    destroy(S) {
      if (!S) return;
      S._platPalCache = null;
      S._platFrozenTs = undefined;
      S.platCam = null;
      S.platSprings = [];
      S.platCoinPops = [];
      S.platDust = [];
      S.platRings = [];
      S.platBumps = [];
      S.platTrail = [];
      S.platTumbles = [];
    }
  };
})(window);
