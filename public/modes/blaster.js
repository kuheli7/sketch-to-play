/**
 * Sketch-to-Play Space Blaster Mode (60fps)
 * Registered on window.SketchModes.blaster.
 * Features: multi-wave UFO battles with Commander mini-boss, telegraphed dodgeable
 * enemy plasma shots, hit flashes + shockwaves + screen shake, Triple-Laser power-up
 * + Rapid-Fire cells, subtle D-pad aim assist, thruster trails, Warp Gate beacon,
 * custom hero doodle support via api.drawHero, and SketchSFX audio.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const CARDINAL_DIRS = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1]
  ];

  function hash2(x, y, salt = 0) {
    let h = Math.imul(x + 37, 374761393) + Math.imul(y + 91, 668265263) + Math.imul(salt + 17, 1442695041);
    h = (h ^ (h >>> 13)) * 1274126177;
    return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
  }

  // Muted, low-saturation cosmic palettes (02:20 & 02:35 visual direction)
  const SPACE_PALETTES = {
    default: {
      sky: ["#13152A", "#1C1E3A", "#151C32"],
      neb1: ["rgba(126, 98, 178, 0.22)", "rgba(92, 74, 146, 0.08)"],
      neb2: ["rgba(76, 148, 178, 0.18)", "rgba(62, 108, 148, 0.07)"],
      neb3: "rgba(182, 128, 162, 0.08)",
      rockTop: ["#8E88AE", "#6F6892", "#524C74"],
      rockSide: "#342F52",
      pebbleTop: ["#68628A", "#4A456A"],
      pebbleSide: "#2A2644",
      rim: "rgba(218, 214, 240, 0.34)",
      pebbleRim: "rgba(176, 170, 212, 0.22)",
      border: "rgba(136, 198, 218, 0.24)",
      bracket: "rgba(156, 212, 228, 0.56)"
    },
    lava: {
      sky: ["#1D131C", "#2B1B26", "#1B1522"],
      neb1: ["rgba(196, 114, 88, 0.22)", "rgba(148, 78, 66, 0.08)"],
      neb2: ["rgba(198, 148, 88, 0.16)", "rgba(146, 96, 62, 0.06)"],
      neb3: "rgba(178, 96, 122, 0.08)",
      rockTop: ["#9E7F84", "#7D6168", "#5C454D"],
      rockSide: "#3B2A32",
      pebbleTop: ["#765B62", "#553E46"],
      pebbleSide: "#32232A",
      rim: "rgba(236, 202, 188, 0.32)",
      pebbleRim: "rgba(198, 160, 152, 0.22)",
      border: "rgba(222, 166, 126, 0.25)",
      bracket: "rgba(232, 184, 142, 0.56)"
    },
    moss: {
      sky: ["#111C20", "#18292D", "#131F29"],
      neb1: ["rgba(92, 168, 138, 0.20)", "rgba(62, 122, 102, 0.08)"],
      neb2: ["rgba(84, 156, 178, 0.16)", "rgba(58, 108, 132, 0.06)"],
      neb3: "rgba(148, 184, 122, 0.08)",
      rockTop: ["#799A98", "#5B7C7E", "#415D62"],
      rockSide: "#283D43",
      pebbleTop: ["#587578", "#3D555A"],
      pebbleSide: "#23363C",
      rim: "rgba(192, 226, 216, 0.32)",
      pebbleRim: "rgba(156, 198, 188, 0.22)",
      border: "rgba(132, 206, 180, 0.24)",
      bracket: "rgba(152, 218, 194, 0.56)"
    },
    ocean: {
      sky: ["#10192A", "#172740", "#131E34"],
      neb1: ["rgba(88, 158, 202, 0.22)", "rgba(62, 112, 162, 0.08)"],
      neb2: ["rgba(116, 128, 196, 0.18)", "rgba(76, 92, 152, 0.07)"],
      neb3: "rgba(122, 196, 196, 0.08)",
      rockTop: ["#7E99B8", "#5E7999", "#425978"],
      rockSide: "#2A3B54",
      pebbleTop: ["#5A7492", "#3E536E"],
      pebbleSide: "#25344B",
      rim: "rgba(198, 222, 244, 0.34)",
      pebbleRim: "rgba(162, 194, 222, 0.22)",
      border: "rgba(138, 198, 226, 0.25)",
      bracket: "rgba(160, 214, 238, 0.58)"
    },
    candy: {
      sky: ["#1C142B", "#281C3E", "#1B1834"],
      neb1: ["rgba(198, 122, 166, 0.22)", "rgba(148, 86, 128, 0.08)"],
      neb2: ["rgba(122, 168, 212, 0.18)", "rgba(88, 118, 168, 0.07)"],
      neb3: "rgba(218, 186, 140, 0.08)",
      rockTop: ["#9E84B4", "#7C6494", "#5B4772"],
      rockSide: "#3B2C4E",
      pebbleTop: ["#755F8C", "#54426A"],
      pebbleSide: "#332645",
      rim: "rgba(232, 206, 230, 0.34)",
      pebbleRim: "rgba(196, 166, 198, 0.22)",
      border: "rgba(216, 162, 198, 0.25)",
      bracket: "rgba(228, 180, 212, 0.58)"
    },
    lantern: {
      sky: ["#151728", "#22233B", "#1A182D"],
      neb1: ["rgba(198, 162, 102, 0.20)", "rgba(148, 118, 72, 0.07)"],
      neb2: ["rgba(104, 118, 168, 0.18)", "rgba(74, 86, 132, 0.07)"],
      neb3: "rgba(214, 178, 122, 0.08)",
      rockTop: ["#968B9E", "#756B82", "#554D64"],
      rockSide: "#363044",
      pebbleTop: ["#6E667A", "#4E475C"],
      pebbleSide: "#2C273A",
      rim: "rgba(238, 220, 188, 0.34)",
      pebbleRim: "rgba(198, 184, 162, 0.22)",
      border: "rgba(212, 182, 126, 0.26)",
      bracket: "rgba(228, 198, 144, 0.58)"
    },
    noir: {
      sky: ["#14161F", "#1F2230", "#171A24"],
      neb1: ["rgba(182, 164, 134, 0.17)", "rgba(130, 116, 94, 0.06)"],
      neb2: ["rgba(116, 128, 152, 0.16)", "rgba(82, 92, 114, 0.06)"],
      neb3: "rgba(198, 178, 142, 0.07)",
      rockTop: ["#8D8E9B", "#6D6E7C", "#4E505E"],
      rockSide: "#30323E",
      pebbleTop: ["#686A76", "#4A4C58"],
      pebbleSide: "#282A35",
      rim: "rgba(228, 224, 214, 0.32)",
      pebbleRim: "rgba(188, 184, 176, 0.22)",
      border: "rgba(198, 180, 146, 0.24)",
      bracket: "rgba(216, 196, 158, 0.56)"
    }
  };

  function parseHexRgb(str) {
    if (typeof str !== "string") return null;
    const s = str.trim();
    if (!s.startsWith("#")) return null;
    const hex = s.slice(1);
    if (hex.length === 3 && /^[0-9a-fA-F]{3}$/.test(hex)) {
      return [
        parseInt(hex[0] + hex[0], 16),
        parseInt(hex[1] + hex[1], 16),
        parseInt(hex[2] + hex[2], 16)
      ];
    }
    if (hex.length === 6 && /^[0-9a-fA-F]{6}$/.test(hex)) {
      return [
        parseInt(hex.slice(0, 2), 16),
        parseInt(hex.slice(2, 4), 16),
        parseInt(hex.slice(4, 6), 16)
      ];
    }
    return null;
  }

  function rgbToHex(r, g, b) {
    const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
    return (
      "#" +
      [clamp(r), clamp(g), clamp(b)]
        .map(v => v.toString(16).padStart(2, "0"))
        .join("")
    );
  }

  function mixRgb(a, b, t) {
    const k = Math.max(0, Math.min(1, t));
    return [
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k
    ];
  }

  function rgbaStr(rgb, alpha) {
    return `rgba(${Math.round(rgb[0])}, ${Math.round(rgb[1])}, ${Math.round(rgb[2])}, ${alpha.toFixed(3)})`;
  }

  function buildPaletteFromLevel(pal) {
    const accent = parseHexRgb(pal?.accent);
    const surface = parseHexRgb(pal?.surface);
    const bg = parseHexRgb(pal?.bg);
    if (!accent && !surface && !bg) return null;

    const baseAcc = accent || [134, 114, 186];
    const baseSurf = surface || bg || [146, 152, 184];
    const baseBg = bg || surface || [24, 26, 46];
    const deepNight = [16, 17, 34];

    const sky0 = mixRgb(deepNight, baseBg, 0.22);
    const sky1 = mixRgb([24, 26, 48], baseAcc, 0.26);
    const sky2 = mixRgb([18, 22, 40], baseSurf, 0.22);
    const rockHi = mixRgb(baseAcc, [214, 210, 232], 0.34);
    const rockMid = mixRgb(baseAcc, [92, 86, 126], 0.42);
    const rockLo = mixRgb(baseAcc, [58, 52, 84], 0.62);
    const rockSide = mixRgb(baseAcc, [34, 30, 56], 0.78);
    const pebHi = mixRgb(rockMid, [86, 82, 118], 0.35);
    const pebLo = mixRgb(rockLo, [44, 40, 68], 0.45);
    const pebSide = mixRgb(rockSide, [26, 23, 44], 0.45);
    const rimRgb = mixRgb(rockHi, [242, 238, 252], 0.55);
    const frameRgb = mixRgb(baseAcc, [176, 216, 230], 0.52);

    return {
      sky: [rgbToHex(...sky0), rgbToHex(...sky1), rgbToHex(...sky2)],
      neb1: [rgbaStr(baseAcc, 0.22), rgbaStr(baseAcc, 0.08)],
      neb2: [rgbaStr(mixRgb(baseSurf, [96, 156, 184], 0.5), 0.18), rgbaStr(baseSurf, 0.06)],
      neb3: rgbaStr(mixRgb(baseAcc, [212, 168, 188], 0.45), 0.09),
      rockTop: [rgbToHex(...rockHi), rgbToHex(...rockMid), rgbToHex(...rockLo)],
      rockSide: rgbToHex(...rockSide),
      pebbleTop: [rgbToHex(...pebHi), rgbToHex(...pebLo)],
      pebbleSide: rgbToHex(...pebSide),
      rim: rgbaStr(rimRgb, 0.34),
      pebbleRim: rgbaStr(rimRgb, 0.22),
      border: rgbaStr(frameRgb, 0.25),
      bracket: rgbaStr(frameRgb, 0.58)
    };
  }

  // Muted daytime/storybook palettes for non-space blaster themes (e.g. Treehouse Water-Balloon Splash, Beach, Candy)
  const ARENA_PALETTES = {
    moss: {
      isLight: true,
      sky: ["#D8E8D6", "#CBE0CC", "#C0D7C5"],
      neb1: ["rgba(248, 244, 210, 0.34)", "rgba(220, 238, 214, 0.12)"],
      neb2: ["rgba(154, 198, 166, 0.24)", "rgba(136, 184, 152, 0.08)"],
      neb3: "rgba(246, 236, 198, 0.22)",
      rockTop: ["#7FA67D", "#668D68", "#507455"],
      rockSide: "#3C5A43",
      pebbleTop: ["#8EB28C", "#6E926E"],
      pebbleSide: "#4B684E",
      rim: "rgba(244, 252, 236, 0.48)",
      pebbleRim: "rgba(232, 246, 224, 0.36)",
      border: "rgba(74, 118, 86, 0.34)",
      bracket: "rgba(62, 108, 76, 0.68)"
    },
    ocean: {
      isLight: true,
      sky: ["#D6E9F2", "#C7DFEE", "#BAD5E8"],
      neb1: ["rgba(250, 246, 224, 0.32)", "rgba(218, 238, 248, 0.12)"],
      neb2: ["rgba(134, 184, 214, 0.24)", "rgba(116, 168, 202, 0.08)"],
      neb3: "rgba(232, 248, 252, 0.22)",
      rockTop: ["#7F9DB8", "#6584A0", "#4E6C88"],
      rockSide: "#3A546E",
      pebbleTop: ["#90ADC6", "#708DA8"],
      pebbleSide: "#4A647E",
      rim: "rgba(242, 250, 255, 0.48)",
      pebbleRim: "rgba(228, 242, 252, 0.36)",
      border: "rgba(72, 114, 146, 0.34)",
      bracket: "rgba(58, 102, 136, 0.68)"
    },
    candy: {
      isLight: true,
      sky: ["#F4E4EE", "#ECD8E8", "#E3CFE9"],
      neb1: ["rgba(255, 246, 230, 0.34)", "rgba(246, 224, 238, 0.12)"],
      neb2: ["rgba(214, 166, 202, 0.22)", "rgba(186, 152, 208, 0.08)"],
      neb3: "rgba(254, 238, 224, 0.22)",
      rockTop: ["#B48BB0", "#976E96", "#7B557D"],
      rockSide: "#5C3E60",
      pebbleTop: ["#C29CBE", "#A07AA0"],
      pebbleSide: "#6D4F72",
      rim: "rgba(255, 246, 252, 0.50)",
      pebbleRim: "rgba(248, 234, 246, 0.36)",
      border: "rgba(136, 92, 144, 0.32)",
      bracket: "rgba(116, 76, 128, 0.66)"
    },
    terracotta: {
      isLight: true,
      sky: ["#F0E2D0", "#E7D3BC", "#DEC4AA"],
      neb1: ["rgba(255, 248, 228, 0.34)", "rgba(242, 224, 198, 0.12)"],
      neb2: ["rgba(208, 158, 126, 0.22)", "rgba(188, 138, 108, 0.08)"],
      neb3: "rgba(252, 238, 212, 0.22)",
      rockTop: ["#B28B76", "#966F5D", "#7A5748"],
      rockSide: "#5B3E33",
      pebbleTop: ["#BE9A86", "#9E7A68"],
      pebbleSide: "#6B4C3F",
      rim: "rgba(255, 246, 236, 0.46)",
      pebbleRim: "rgba(246, 232, 218, 0.34)",
      border: "rgba(136, 94, 72, 0.34)",
      bracket: "rgba(118, 78, 58, 0.68)"
    },
    pastel: {
      isLight: true,
      sky: ["#ECE7F7", "#E2DBF2", "#D9D2EC"],
      neb1: ["rgba(255, 250, 238, 0.34)", "rgba(232, 224, 250, 0.12)"],
      neb2: ["rgba(168, 152, 212, 0.20)", "rgba(146, 168, 214, 0.08)"],
      neb3: "rgba(248, 236, 246, 0.22)",
      rockTop: ["#9686B8", "#7B6B9E", "#625385"],
      rockSide: "#493C68",
      pebbleTop: ["#A698C4", "#8678A8"],
      pebbleSide: "#574A78",
      rim: "rgba(248, 244, 255, 0.48)",
      pebbleRim: "rgba(236, 230, 250, 0.36)",
      border: "rgba(104, 88, 152, 0.32)",
      bracket: "rgba(88, 72, 136, 0.66)"
    }
  };

  const SPACE_KEYWORDS_RE =
    /\b(space|star|stars|galaxy|galactic|alien|aliens|ufo|moon|nebula|asteroid|cosmic|planet|orbit|rocket|meteor|laser|cyber|sci-fi|interstellar|mars|saturn)\b/i;
  const SPLASH_KEYWORDS_RE =
    /\b(water|splash|balloon|balloons|bubble|bubbles|squirt|soaker|paint|paintball|slime|snowball|foam|hose)\b/i;

  function isSpaceThemed(S) {
    const level = S?.currentLevelObj;
    const theme = (level?.theme || "").toLowerCase();
    const text = `${level?.title || ""} ${level?.story || ""}`;
    if (SPACE_KEYWORDS_RE.test(text)) return true;
    const hero = (S?.sprites?.hero || "").trim();
    const foe = (S?.sprites?.foe || "").trim();
    const goal = (S?.sprites?.goal || "").trim();
    if (hero === "🚀" || foe === "🛸" || foe === "👽" || goal === "🌀") return true;
    if (!theme || theme === "space" || theme === "noir" || theme === "lantern" || theme === "lava") return true;
    return false;
  }

  function isSplashThemed(S) {
    if (isSpaceThemed(S)) return false;
    const level = S?.currentLevelObj;
    const text = `${level?.title || ""} ${level?.story || ""}`;
    if (SPLASH_KEYWORDS_RE.test(text)) return true;
    const hero = (S?.sprites?.hero || "").trim();
    const coin = (S?.sprites?.coin || "").trim();
    return hero === "💦" || hero === "💧" || hero === "🫧" || coin === "🎈" || coin === "💧";
  }

  function getAnimTs(S, ts) {
    if (!S) return ts;
    if (S.paused && !S.finished) {
      if (typeof S.blasterAnimTs !== "number") S.blasterAnimTs = ts;
      return S.blasterAnimTs;
    }
    S.blasterAnimTs = ts;
    return ts;
  }

  function hasCustomHeroImage(S) {
    const img = S?.heroImage;
    if (!img || img.complete === false) return false;
    const w = img.naturalWidth !== undefined ? img.naturalWidth : img.width;
    const h = img.naturalHeight !== undefined ? img.naturalHeight : img.height;
    return w > 0 && h > 0;
  }

  function prefersReducedMotion() {
    try {
      return Boolean(global.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches);
    } catch {
      return false;
    }
  }

  function lerpAngle(a, b, t) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return a + d * Math.max(0, Math.min(1, t));
  }

  function detachBlasterKeyListener(S) {
    if (S && S._blasterKeyDown) {
      try {
        global.removeEventListener?.("keydown", S._blasterKeyDown);
      } catch {}
      S._blasterKeyDown = null;
    }
  }

  function attachBlasterKeyListener(S) {
    detachBlasterKeyListener(S);
    if (!S || S.canvas?.id === "lensCanvas" || typeof global.addEventListener !== "function") return;
    S._blasterKeyDown = e => {
      if (!e || e.repeat) return;
      if (e.key !== "Shift") return;
      if (!S.ship || S.paused || S.finished || S.mode !== "blaster") return;
      if (typeof document !== "undefined") {
        const active = document.activeElement;
        const tag = active?.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable) return;
        const screen3 = document.getElementById("screen3");
        if (screen3 && (!screen3.classList.contains("active") || screen3.classList.contains("coach-open"))) return;
        for (const id of ["qrModal", "trustModal", "stickersModal"]) {
          if (document.getElementById(id)?.classList?.contains("open")) return;
        }
        if (document.getElementById("winSheet")?.classList?.contains("show")) return;
        const stageStart = document.getElementById("stageStartOverlay");
        if (stageStart && !stageStart.hidden) return;
      }
      S.ship.dashRequested = true;
      S.blasterPlayerActed = true;
    };
    global.addEventListener("keydown", S._blasterKeyDown);
  }

  function buildNonSpacePaletteFromLevel(pal) {
    const accent = parseHexRgb(pal?.accent);
    const surface = parseHexRgb(pal?.surface);
    const bg = parseHexRgb(pal?.bg);
    if (!accent && !surface && !bg) return null;

    const baseBg = bg || surface || [226, 235, 224];
    const baseSurf = surface || bg || [210, 224, 212];
    const baseAcc = accent || [112, 150, 118];
    const bgLuma = 0.299 * baseBg[0] + 0.587 * baseBg[1] + 0.114 * baseBg[2];
    if (bgLuma < 110) return null; // Dark custom palettes look best on the deep-space palette builder

    const sky0 = mixRgb(baseBg, [248, 248, 245], 0.16);
    const sky1 = mixRgb(baseSurf, baseBg, 0.42);
    const sky2 = mixRgb(baseSurf, baseAcc, 0.14);
    const rockHi = mixRgb(baseAcc, [238, 244, 236], 0.22);
    const rockMid = mixRgb(baseAcc, [74, 86, 78], 0.16);
    const rockLo = mixRgb(baseAcc, [52, 62, 58], 0.34);
    const rockSide = mixRgb(baseAcc, [34, 42, 40], 0.54);
    const pebHi = mixRgb(rockHi, baseSurf, 0.18);
    const pebLo = mixRgb(rockMid, [62, 72, 68], 0.18);
    const pebSide = mixRgb(rockSide, [42, 50, 48], 0.22);
    const rimRgb = mixRgb(rockHi, [255, 255, 250], 0.62);
    const frameRgb = mixRgb(baseAcc, [48, 60, 56], 0.42);

    return {
      isLight: true,
      sky: [rgbToHex(...sky0), rgbToHex(...sky1), rgbToHex(...sky2)],
      neb1: [rgbaStr([255, 250, 232], 0.32), rgbaStr(baseBg, 0.1)],
      neb2: [rgbaStr(baseAcc, 0.18), rgbaStr(baseSurf, 0.08)],
      neb3: rgbaStr(mixRgb(baseBg, [255, 250, 235], 0.55), 0.2),
      rockTop: [rgbToHex(...rockHi), rgbToHex(...rockMid), rgbToHex(...rockLo)],
      rockSide: rgbToHex(...rockSide),
      pebbleTop: [rgbToHex(...pebHi), rgbToHex(...pebLo)],
      pebbleSide: rgbToHex(...pebSide),
      rim: rgbaStr(rimRgb, 0.48),
      pebbleRim: rgbaStr(rimRgb, 0.34),
      border: rgbaStr(frameRgb, 0.34),
      bracket: rgbaStr(frameRgb, 0.68)
    };
  }

  function getSpacePalette(S) {
    const swatch = (
      (typeof document !== "undefined" && document.body?.getAttribute?.("data-swatch")) ||
      "pastel"
    ).toLowerCase();
    const levelTheme = (S.currentLevelObj?.theme || "").toLowerCase();
    const userSwitchedSwatch =
      Boolean(swatch) &&
      swatch !== "pastel" &&
      swatch !== "default" &&
      swatch !== "space" &&
      swatch !== levelTheme;

    const spaceMode = isSpaceThemed(S);
    const useLevelPalette = Boolean(S.currentLevelObj?.palette && !userSwitchedSwatch && !S.ignoreStalePalette);
    if (!spaceMode) {
      if (useLevelPalette) {
        const customLight = buildNonSpacePaletteFromLevel(S.currentLevelObj.palette);
        if (customLight) return customLight;
      }
      const rawLight = userSwitchedSwatch ? swatch : levelTheme || swatch;
      if (rawLight === "moss" || rawLight === "jungle") return ARENA_PALETTES.moss;
      if (rawLight === "ocean" || rawLight === "coastal") return ARENA_PALETTES.ocean;
      if (rawLight === "candy") return ARENA_PALETTES.candy;
      if (rawLight === "terracotta") return ARENA_PALETTES.terracotta;
      return ARENA_PALETTES.pastel;
    }

    if (useLevelPalette) {
      const custom = buildPaletteFromLevel(S.currentLevelObj.palette);
      if (custom) return custom;
    }

    const raw = userSwitchedSwatch ? swatch : levelTheme || swatch;
    if (raw === "lava" || raw === "terracotta") return SPACE_PALETTES.lava;
    if (raw === "moss" || raw === "jungle") return SPACE_PALETTES.moss;
    if (raw === "ocean" || raw === "coastal") return SPACE_PALETTES.ocean;
    if (raw === "candy") return SPACE_PALETTES.candy;
    if (raw === "lantern") return SPACE_PALETTES.lantern;
    if (raw === "noir") return SPACE_PALETTES.noir;
    return SPACE_PALETTES.default;
  }

  function hasExternalStageBackdrop(S) {
    if (S?.backdropExternal) return true;
    if (S?.canvas?.id !== "playCanvas") return false;
    if (typeof document === "undefined") return false;
    if (!document.body?.classList?.contains("is-stage-mode")) return false;
    const screen3 = document.getElementById("screen3");
    const stageBg = document.getElementById("stageBackdrop");
    if (!screen3 || !stageBg) return false;
    // Frame-1 3D diorama or loaded external stage backdrop shows through on both light & dark stages
    if (stageBg.classList.contains("has-3d")) return true;
    const bgImg = document.getElementById("stageBackdropImg");
    if (bgImg && !bgImg.hidden && bgImg.classList.contains("loaded")) return true;
    // Dark stage CSS background stays seamless behind dark space arenas even before 3D loads,
    // while sunlit non-space arenas keep their daytime sky until 3D/painted art arrives.
    if (!screen3.classList.contains("stage-light") && !getSpacePalette(S).isLight) return true;
    return false;
  }

  function getBackdropAlpha(S, api) {
    if (hasExternalStageBackdrop(S)) {
      return 1;
    }
    const active = Boolean(S.backdrop || S.backdropImage || S.backdropExternal || S.hasBackdrop || api?.hasBackdrop?.());
    if (!active) return 0;
    if (typeof S.backdropAlpha === "number") {
      return Math.max(0, Math.min(1, S.backdropAlpha));
    }
    return 1;
  }

  function drawAsteroidRock(ctx, cx, cy, baseR, seedX, seedY, isOuterPebble, pal) {
    const palette = pal || SPACE_PALETTES.default;
    const sides = isOuterPebble ? 7 : 9;
    const pts = [];
    for (let i = 0; i < sides; i++) {
      const ang = (Math.PI * 2 * i) / sides + (hash2(seedX, seedY, i + 10) - 0.5) * 0.28;
      const jitter = isOuterPebble ? 0.72 + hash2(seedX, seedY, i + 40) * 0.42 : 0.8 + hash2(seedX, seedY, i + 40) * 0.28;
      const r = baseR * jitter;
      pts.push({ x: cx + Math.cos(ang) * r, y: cy + Math.sin(ang) * r });
    }

    const traceRock = (ox, oy, scale = 1) => {
      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const curr = pts[i];
        const next = pts[(i + 1) % pts.length];
        const mx = cx + ox + ((curr.x + next.x) * 0.5 - cx) * scale;
        const my = cy + oy + ((curr.y + next.y) * 0.5 - cy) * scale;
        const px = cx + ox + (curr.x - cx) * scale;
        const py = cy + oy + (curr.y - cy) * scale;
        if (i === 0) {
          const prev = pts[pts.length - 1];
          const smx = cx + ox + ((prev.x + curr.x) * 0.5 - cx) * scale;
          const smy = cy + oy + ((prev.y + curr.y) * 0.5 - cy) * scale;
          ctx.moveTo(smx, smy);
        }
        ctx.quadraticCurveTo(px, py, mx, my);
      }
      ctx.closePath();
    };

    // 2.5D depth extrusion (lit from top-left: soft shadow bottom-right, darker side face, lighter top face)
    const depth = isOuterPebble ? Math.max(2, baseR * 0.22) : Math.max(4, baseR * 0.24);
    const liftY = -depth * 0.45;

    ctx.save();
    // 1. Soft drop shadow cast to the bottom-right
    ctx.fillStyle = palette.isLight ? "rgba(32, 44, 38, 0.22)" : "rgba(6, 5, 18, 0.44)";
    traceRock(depth * 0.7, depth * 1.15, 1.03);
    ctx.fill();

    // 2. Darker 2.5D side/bottom extruded face
    ctx.fillStyle = isOuterPebble ? palette.pebbleSide : palette.rockSide;
    traceRock(0, depth * 0.55, 1.0);
    ctx.fill();

    // 3. Lighter top-left-lit plateau face
    const grad = ctx.createLinearGradient(cx - baseR, cy + liftY - baseR, cx + baseR, cy + liftY + baseR);
    if (isOuterPebble) {
      grad.addColorStop(0, palette.pebbleTop[0]);
      grad.addColorStop(1, palette.pebbleTop[1]);
    } else {
      grad.addColorStop(0, palette.rockTop[0]);
      grad.addColorStop(0.54, palette.rockTop[1]);
      grad.addColorStop(1, palette.rockTop[2]);
    }
    ctx.fillStyle = grad;
    traceRock(0, liftY, 0.98);
    ctx.fill();

    // Subtle sunlit top-left bevel rim
    ctx.strokeStyle = isOuterPebble ? palette.pebbleRim : palette.rim;
    ctx.lineWidth = isOuterPebble ? 1.1 : 1.5;
    ctx.stroke();

    // Top-left specular ridge + impact craters on interior cover rocks
    if (!isOuterPebble) {
      ctx.save();
      ctx.clip();
      ctx.fillStyle = "rgba(232, 228, 250, 0.16)";
      ctx.beginPath();
      ctx.ellipse(cx - baseR * 0.28, cy + liftY - baseR * 0.3, baseR * 0.52, baseR * 0.3, -0.45, 0, Math.PI * 2);
      ctx.fill();

      // Subtle angled mineral facet + specular glints so adjacent boulders feel individually hand-sculpted
      const facetAng = (hash2(seedX, seedY, 83) - 0.5) * 0.9;
      ctx.fillStyle = "rgba(26, 22, 48, 0.14)";
      ctx.beginPath();
      ctx.ellipse(cx + baseR * 0.24, cy + liftY + baseR * 0.26, baseR * 0.54, baseR * 0.28, facetAng, 0, Math.PI * 2);
      ctx.fill();

      if (!palette.isLight) {
        const craterCount = hash2(seedX, seedY, 99) > 0.35 ? 2 : 1;
        for (let c = 0; c < craterCount; c++) {
          const crx = cx + (hash2(seedX, seedY, 120 + c) - 0.5) * baseR * 0.68;
          const cry = cy + liftY + (hash2(seedX, seedY, 140 + c) - 0.5) * baseR * 0.65;
          const cr = baseR * (c === 0 ? 0.22 : 0.13);
          ctx.fillStyle = "rgba(26, 22, 48, 0.48)";
          ctx.beginPath();
          ctx.ellipse(crx, cry, cr, cr * 0.82, 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(210, 204, 240, 0.26)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(crx + 0.5, cry + 0.8, cr * 0.78, 0.2, Math.PI * 0.95);
          ctx.stroke();
        }
      } else {
        // Organic sunlit leaf/pebble highlights for non-space garden/arena cover boulders (no lunar craters)
        for (let c = 0; c < 2; c++) {
          const hx = cx + (hash2(seedX, seedY, 120 + c) - 0.5) * baseR * 0.6;
          const hy = cy + liftY + (hash2(seedX, seedY, 140 + c) - 0.5) * baseR * 0.52;
          const hr = baseR * (c === 0 ? 0.18 : 0.11);
          ctx.fillStyle = "rgba(255, 255, 244, 0.24)";
          ctx.beginPath();
          ctx.ellipse(hx, hy, hr, hr * 0.68, -0.35, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    ctx.restore();
  }

  function sfx(name, opts) {
    try {
      global.SketchSFX?.play?.(name, opts);
    } catch {}
  }

  function recordRockHit(S, gx, gy, kind) {
    const ix = Math.floor(gx);
    const iy = Math.floor(gy);
    if (S.playGrid?.[iy]?.[ix] !== "#") return;
    S.blasterRockHits = S.blasterRockHits || {};
    S.blasterRockHits[`${ix},${iy}`] = { life: 0.24, maxLife: 0.24, kind };
  }

  const COMBO_DURATION = 3.8;
  const PHASE_DASH_DURATION = 0.17;
  const PHASE_DASH_COOLDOWN = 1.55;

  function drawEnergyCell25D(ctx, cx, cy, tile, x, y, ts, lightArena) {
    const bob = Math.sin(ts / 220 + x * 0.9 + y * 0.5) * 2.4;
    const pulse = 1 + Math.sin(ts / 190 + x) * 0.08;
    const shadowScale = 1 - bob * 0.03;
    const w = tile * 0.36;
    const h = tile * 0.48;
    const capH = Math.max(2.5, tile * 0.08);

    ctx.save();
    // Soft floating drop shadow beneath energy cell
    ctx.fillStyle = lightArena ? "rgba(28, 42, 36, 0.24)" : "rgba(6, 5, 18, 0.40)";
    ctx.beginPath();
    ctx.ellipse(cx + 2, cy + tile * 0.3, tile * 0.22 * shadowScale, tile * 0.09 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.translate(cx, cy + bob);

    // Outer radial plasma aura
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, tile * 0.46 * pulse);
    glow.addColorStop(0, "rgba(244, 196, 78, 0.42)");
    glow.addColorStop(0.55, "rgba(56, 189, 248, 0.16)");
    glow.addColorStop(1, "rgba(244, 196, 78, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, tile * 0.46 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // 2.5D extruded dark back rim
    ctx.fillStyle = "#1E263D";
    ctx.beginPath();
    ctx.roundRect(-w / 2 + 1.2, -h / 2 + 1.6, w, h, Math.max(4, w * 0.34));
    ctx.fill();

    // Dark glass plasma chamber cylinder
    const cylGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    cylGrad.addColorStop(0, "#243454");
    cylGrad.addColorStop(0.45, "#152038");
    cylGrad.addColorStop(1, "#0E1526");
    ctx.fillStyle = cylGrad;
    ctx.strokeStyle = "#94A3B8";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(-w / 2, -h / 2, w, h, Math.max(4, w * 0.34));
    ctx.fill();
    ctx.stroke();

    // 3 pulsing honey-gold / cyan internal plasma bars
    const innerW = w * 0.68;
    const barH = Math.max(2.2, (h - capH * 2.5) / 4.2);
    for (let i = 0; i < 3; i++) {
      const by = h * 0.22 - i * (barH + 2.2);
      const barPulse = 0.78 + 0.22 * Math.sin(ts / 135 - i * 0.8 + x);
      ctx.fillStyle = i === 2 ? `rgba(125, 211, 252, ${barPulse.toFixed(3)})` : `rgba(251, 191, 36, ${barPulse.toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(-innerW / 2, by - barH / 2, innerW, barH, 1.5);
      ctx.fill();
    }

    // Metallic beveled top & bottom caps + battery terminal nub
    const capGrad = ctx.createLinearGradient(-w / 2, 0, w / 2, 0);
    capGrad.addColorStop(0, "#F1F5F9");
    capGrad.addColorStop(0.5, "#94A3B8");
    capGrad.addColorStop(1, "#475569");
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.roundRect(-w * 0.24, -h / 2 - capH * 0.48, w * 0.48, capH * 0.6, 1.5);
    ctx.roundRect(-w * 0.52, -h / 2, w * 1.04, capH, 2.5);
    ctx.roundRect(-w * 0.52, h / 2 - capH, w * 1.04, capH, 2.5);
    ctx.fill();

    // Crisp vector lightning bolt emblem on front glass
    const s = tile * 0.11;
    ctx.fillStyle = "#FFFBEB";
    ctx.strokeStyle = "#B45309";
    ctx.lineWidth = 1.1;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(s * 0.18, -s * 1.18);
    ctx.lineTo(-s * 0.72, s * 0.08);
    ctx.lineTo(-s * 0.06, s * 0.08);
    ctx.lineTo(-s * 0.24, s * 1.18);
    ctx.lineTo(s * 0.72, -s * 0.14);
    ctx.lineTo(s * 0.06, -s * 0.14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Top-left glass specular highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.55)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-w * 0.34, -h * 0.26);
    ctx.lineTo(-w * 0.34, h * 0.24);
    ctx.stroke();

    ctx.restore();
  }

  function drawStargatePortal25D(ctx, S, cx, cy, tile, ts, lightArena) {
    const locked = S.foesRemaining > 0;
    const pulse = 1 + Math.sin(ts / 240) * 0.06;
    const outerR = tile * 0.42;
    const innerR = tile * 0.3;

    ctx.save();
    // Soft 2.5D floating pedestal shadow
    ctx.fillStyle = lightArena ? "rgba(28, 42, 36, 0.24)" : "rgba(6, 5, 18, 0.44)";
    ctx.beginPath();
    ctx.ellipse(cx + 2.5, cy + tile * 0.38, tile * 0.38, tile * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2.5D extruded dark-titanium Stargate ring underside
    ctx.fillStyle = locked ? "#2D1E36" : "#1B333B";
    ctx.beginPath();
    ctx.arc(cx + 1.4, cy + 2.2, outerR, 0, Math.PI * 2);
    ctx.arc(cx + 1.4, cy + 2.2, innerR * 0.92, 0, Math.PI * 2, true);
    ctx.fill();

    if (locked) {
      // Crimson forcefield containment grid inside ring
      ctx.save();
      ctx.beginPath();
      ctx.arc(cx, cy, innerR, 0, Math.PI * 2);
      ctx.fillStyle = "rgba(225, 29, 72, 0.22)";
      ctx.fill();
      ctx.clip();
      ctx.strokeStyle = "rgba(251, 113, 133, 0.42)";
      ctx.lineWidth = 1.1;
      const step = Math.max(5, tile * 0.14);
      for (let d = -outerR; d <= outerR; d += step) {
        ctx.beginPath();
        ctx.moveTo(cx + d - outerR * 0.4, cy - outerR);
        ctx.lineTo(cx + d + outerR * 0.4, cy + outerR);
        ctx.moveTo(cx + d + outerR * 0.4, cy - outerR);
        ctx.lineTo(cx + d - outerR * 0.4, cy + outerR);
        ctx.stroke();
      }
      ctx.restore();
    } else {
      // Expanding hyperspace beacon ripple
      const rip = (ts % 1400) / 1400;
      ctx.strokeStyle = lightArena
        ? `rgba(16, 185, 129, ${((1 - rip) * 0.58).toFixed(3)})`
        : `rgba(56, 189, 248, ${((1 - rip) * 0.58).toFixed(3)})`;
      ctx.lineWidth = 2.0 * (1 - rip * 0.45);
      ctx.beginPath();
      ctx.arc(cx, cy, tile * (0.42 + rip * 0.44), 0, Math.PI * 2);
      ctx.stroke();

      // Swirling dual counter-rotating cyan/emerald vortex core
      const coreGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, innerR * 1.05);
      coreGrad.addColorStop(0, "#FFFFFF");
      coreGrad.addColorStop(0.34, lightArena ? "#6EE7B7" : "#67E8F9");
      coreGrad.addColorStop(0.76, lightArena ? "#10B981" : "#0284C7");
      coreGrad.addColorStop(1, "rgba(16, 185, 129, 0.2)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, innerR * 1.02, 0, Math.PI * 2);
      ctx.fill();

      // Counter-rotating spiral vortex ribbons
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(ts / 340);
      ctx.strokeStyle = "rgba(236, 253, 245, 0.85)";
      ctx.lineWidth = 1.8;
      ctx.lineCap = "round";
      for (let a = 0; a < 3; a++) {
        const sa = (a * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(0, 0, innerR * 0.72, sa, sa + Math.PI * 0.46);
        ctx.stroke();
      }
      ctx.rotate(-ts / 170);
      ctx.strokeStyle = lightArena ? "rgba(167, 243, 208, 0.8)" : "rgba(125, 211, 252, 0.82)";
      ctx.lineWidth = 1.5;
      for (let a = 0; a < 3; a++) {
        const sa = (a * Math.PI * 2) / 3 + 0.5;
        ctx.beginPath();
        ctx.arc(0, 0, innerR * 0.44, sa, sa + Math.PI * 0.42);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Outer sculpted mechanical Stargate ring
    const ringGrad = ctx.createLinearGradient(cx - outerR, cy - outerR, cx + outerR, cy + outerR);
    if (locked) {
      ringGrad.addColorStop(0, "#94A3B8");
      ringGrad.addColorStop(0.5, "#475569");
      ringGrad.addColorStop(1, "#1E293B");
    } else {
      ringGrad.addColorStop(0, lightArena ? "#E2F8EE" : "#E0F2FE");
      ringGrad.addColorStop(0.5, lightArena ? "#34D399" : "#38BDF8");
      ringGrad.addColorStop(1, lightArena ? "#065F46" : "#0369A1");
    }
    ctx.fillStyle = ringGrad;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * pulse, 0, Math.PI * 2);
    ctx.arc(cx, cy, innerR * pulse, 0, Math.PI * 2, true);
    ctx.fill();

    ctx.strokeStyle = locked ? "rgba(251, 113, 133, 0.75)" : "rgba(255, 255, 255, 0.72)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(cx, cy, outerR * pulse, 0, Math.PI * 2);
    ctx.stroke();

    // 4 Cardinal glowing Stargate chevron clamps
    for (let c = 0; c < 4; c++) {
      const cAng = (c * Math.PI) / 2;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(cAng);
      ctx.fillStyle = locked ? "#F43F5E" : "#FBBF24";
      ctx.strokeStyle = "#0F172A";
      ctx.lineWidth = 1.1;
      const rMid = (outerR + innerR) * 0.5 * pulse;
      const cw = Math.max(3, tile * 0.085);
      ctx.beginPath();
      ctx.moveTo(outerR * 1.06 * pulse, -cw * 0.65);
      ctx.lineTo(innerR * 0.92 * pulse, 0);
      ctx.lineTo(outerR * 1.06 * pulse, cw * 0.65);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(rMid + cw * 0.15, 0, Math.max(1.1, cw * 0.22), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (locked) {
      // Sculpted 2.5D vector padlock in center
      ctx.strokeStyle = "#F8FAFC";
      ctx.lineWidth = Math.max(2.2, tile * 0.07);
      ctx.beginPath();
      ctx.arc(cx, cy - tile * 0.07, tile * 0.095, Math.PI, 0);
      ctx.stroke();

      const lockGrad = ctx.createLinearGradient(cx, cy - tile * 0.06, cx, cy + tile * 0.18);
      lockGrad.addColorStop(0, "#FB7185");
      lockGrad.addColorStop(1, "#BE123C");
      ctx.fillStyle = lockGrad;
      ctx.strokeStyle = "#4C0519";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.roundRect(cx - tile * 0.14, cy - tile * 0.05, tile * 0.28, tile * 0.22, 4);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#FFF1F2";
      ctx.beginPath();
      ctx.arc(cx, cy + tile * 0.04, Math.max(1.5, tile * 0.032), 0, Math.PI * 2);
      ctx.fill();

      // Remaining foes badge
      const badgeW = Math.max(16, tile * 0.36);
      const badgeH = Math.max(14, tile * 0.31);
      const badgeX = Math.min(S.canvas.width - badgeW - 3, cx + tile * 0.08);
      const badgeY = Math.max(3, cy - tile * 0.46);
      ctx.fillStyle = "#1E163E";
      ctx.strokeStyle = "#E8BA5A";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, badgeH, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#F4D47C";
      ctx.font = `700 ${Math.max(10, Math.round(tile * 0.21))}px 'Plus Jakarta Sans', 'DM Sans', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(S.foesRemaining), badgeX + badgeW / 2, badgeY + badgeH / 2 + 0.5);
    } else {
      // Orbiting 4-point star motes around open Stargate
      for (let sp = 0; sp < 4; sp++) {
        const ang = (Math.PI * 2 * sp) / 4 - ts / 320;
        const sr = outerR * 1.12 * pulse;
        const sx = cx + Math.cos(ang) * sr;
        const sy = cy + Math.sin(ang) * sr;
        const mr = Math.max(1.8, tile * 0.052);
        ctx.fillStyle = sp % 2 === 0 ? "#FFFFFF" : "#6EE7B7";
        ctx.beginPath();
        ctx.arc(sx, sy, mr, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawAlienSaucer25D(ctx, fx, fy, baseRad, f, ts, idx) {
    const rx = baseRad * 1.06;
    const ry = baseRad * 0.68;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(Math.sin(ts / 340 + idx) * 0.08);

    // 1. Dark 2.5D underside propulsion bell
    ctx.fillStyle = "#2E1A3B";
    ctx.beginPath();
    ctx.ellipse(0, ry * 0.28, rx * 0.72, ry * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Sculpted beveled metallic saucer disc
    const discGrad = ctx.createLinearGradient(-rx, -ry, rx, ry);
    discGrad.addColorStop(0, "#E28BB0");
    discGrad.addColorStop(0.48, "#C86D8C");
    discGrad.addColorStop(1, "#5E3A66");
    ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : discGrad;
    ctx.strokeStyle = "#351E42";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Inner metallic rim groove
    ctx.strokeStyle = "rgba(255, 236, 246, 0.38)";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.06, rx * 0.78, ry * 0.46, 0, 0, Math.PI * 2);
    ctx.stroke();

    // 3. 6 Orbiting neon rim lights around equator
    const spin = ts / 140 + idx;
    for (let i = 0; i < 6; i++) {
      const a = spin + (i * Math.PI * 2) / 6;
      const lx = Math.cos(a) * rx * 0.82;
      const ly = Math.sin(a) * ry * 0.52 + ry * 0.06;
      const front = Math.sin(a) >= -0.2;
      ctx.fillStyle = i % 2 === 0 ? "#5EEAD4" : "#FDE047";
      ctx.globalAlpha = front ? 0.95 : 0.42;
      ctx.beginPath();
      ctx.arc(lx, ly, Math.max(1.5, baseRad * 0.11), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    // 4. Translucent glowing mint-cyan alien cupola dome on top
    const domeGrad = ctx.createRadialGradient(-rx * 0.15, -ry * 0.42, 1, 0, -ry * 0.22, rx * 0.52);
    domeGrad.addColorStop(0, "#ECFEFF");
    domeGrad.addColorStop(0.55, "#5EEAD4");
    domeGrad.addColorStop(1, "#0F766E");
    ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : domeGrad;
    ctx.strokeStyle = "rgba(15, 118, 110, 0.7)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.22, rx * 0.48, ry * 0.48, 0, Math.PI, Math.PI * 2);
    ctx.quadraticCurveTo(0, -ry * 0.02, -rx * 0.48, -ry * 0.22);
    ctx.fill();
    ctx.stroke();

    // Specular glass highlight arc on cupola
    ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
    ctx.lineWidth = 1.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(-rx * 0.06, -ry * 0.26, rx * 0.28, Math.PI * 1.12, Math.PI * 1.62);
    ctx.stroke();

    ctx.restore();
  }

  function drawInterceptorDrone25D(ctx, fx, fy, baseRad, f, ts) {
    const r = baseRad * 1.08;
    const ang = f.renderAng || 0;
    const flicker = 0.82 + 0.22 * Math.sin(ts / 55 + fx);

    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(ang);

    // Twin micro-thruster flares
    ctx.fillStyle = "rgba(251, 113, 133, 0.82)";
    for (const wy of [-r * 0.34, r * 0.34]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, wy - r * 0.11);
      ctx.lineTo(-r * (0.98 * flicker), wy);
      ctx.lineTo(-r * 0.55, wy + r * 0.11);
      ctx.closePath();
      ctx.fill();
    }

    // 2.5D darker undercarriage shadow hull
    ctx.fillStyle = "#1E1636";
    ctx.beginPath();
    ctx.moveTo(r * 0.96, 1.8);
    ctx.lineTo(-r * 0.25, -r * 0.88 + 1.8);
    ctx.lineTo(-r * 0.68, -r * 0.42 + 1.8);
    ctx.lineTo(-r * 0.44, 1.8);
    ctx.lineTo(-r * 0.68, r * 0.42 + 1.8);
    ctx.lineTo(-r * 0.25, r * 0.88 + 1.8);
    ctx.closePath();
    ctx.fill();

    // Forward-swept crescent/talon V-wings in obsidian-violet
    const hullGrad = ctx.createLinearGradient(-r * 0.7, -r * 0.8, r * 0.9, r * 0.8);
    hullGrad.addColorStop(0, "#A78BFA");
    hullGrad.addColorStop(0.5, "#6D28D9");
    hullGrad.addColorStop(1, "#3B2D5E");
    ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : hullGrad;
    ctx.strokeStyle = "#24173D";
    ctx.lineWidth = 1.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(r * 0.98, 0);
    ctx.lineTo(r * 0.16, -r * 0.32);
    ctx.lineTo(r * 0.52, -r * 0.86);
    ctx.lineTo(-r * 0.48, -r * 0.74);
    ctx.lineTo(-r * 0.68, -r * 0.28);
    ctx.lineTo(-r * 0.44, 0);
    ctx.lineTo(-r * 0.68, r * 0.28);
    ctx.lineTo(-r * 0.48, r * 0.74);
    ctx.lineTo(r * 0.52, r * 0.86);
    ctx.lineTo(r * 0.16, r * 0.32);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Razor coral wingtip accents
    ctx.strokeStyle = "#FB7185";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(r * 0.52, -r * 0.86);
    ctx.lineTo(-r * 0.38, -r * 0.72);
    ctx.moveTo(r * 0.52, r * 0.86);
    ctx.lineTo(-r * 0.38, r * 0.72);
    ctx.stroke();

    // Glowing crimson cyclops visor eye
    ctx.fillStyle = "#F43F5E";
    ctx.beginPath();
    ctx.ellipse(r * 0.24, 0, r * 0.28, r * 0.16, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#FFE4E6";
    ctx.beginPath();
    ctx.ellipse(r * 0.3, -r * 0.04, r * 0.12, r * 0.06, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  function drawBossCruiser25D(ctx, fx, fy, baseRad, tile, f, ts) {
    const r = baseRad;
    const ang = f.renderAng || 0;
    const lowHp = f.hp <= 2;

    // 1. Rotating hexagonal/segmented energy shield + radial HP arc
    const shieldPulse = lowHp ? 0.5 + 0.5 * Math.abs(Math.sin(ts / 90)) : 0.92;
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(ts / (lowHp ? 340 : 640));
    ctx.globalAlpha = shieldPulse;
    ctx.strokeStyle = lowHp ? "rgba(244, 114, 182, 0.95)" : "rgba(244, 182, 61, 0.9)";
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    for (let i = 0; i < 6; i++) {
      const a0 = (i * Math.PI) / 3 + 0.08;
      const a1 = ((i + 1) * Math.PI) / 3 - 0.08;
      const sr = r * 1.24;
      ctx.moveTo(Math.cos(a0) * sr, Math.sin(a0) * sr);
      ctx.lineTo(Math.cos(a1) * sr, Math.sin(a1) * sr);
    }
    ctx.stroke();
    ctx.restore();

    // Visible HP Ring around Boss Cruiser
    const hpPct = Math.max(0, Math.min(1, f.hp / Math.max(1, f.maxHp)));
    ctx.save();
    ctx.strokeStyle = "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(fx, fy, r * 1.36, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = lowHp ? "#F472B6" : "#F4C44E";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(fx, fy, r * 1.36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * hpPct);
    ctx.stroke();
    ctx.restore();

    // 2. Sculpted Twin-Prow Command Dreadnought Hull
    ctx.save();
    ctx.translate(fx, fy);
    ctx.rotate(ang);

    // Rear quad thruster glow
    const thFlicker = 0.85 + 0.2 * Math.sin(ts / 50);
    ctx.fillStyle = "rgba(244, 196, 78, 0.85)";
    for (const ty of [-r * 0.42, 0, r * 0.42]) {
      ctx.beginPath();
      ctx.moveTo(-r * 0.72, ty - r * 0.12);
      ctx.lineTo(-r * (1.12 * thFlicker), ty);
      ctx.lineTo(-r * 0.72, ty + r * 0.12);
      ctx.closePath();
      ctx.fill();
    }

    // Extruded dark lower armor deck
    ctx.fillStyle = "#1F1137";
    ctx.beginPath();
    ctx.roundRect(-r * 0.78 + 1.5, -r * 0.76 + 2.0, r * 1.58, r * 1.52, r * 0.28);
    ctx.fill();

    // Twin heavy forward plasma cannons
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = "#F4C44E";
    ctx.lineWidth = 1.2;
    for (const cyOff of [-r * 0.38, r * 0.38]) {
      ctx.beginPath();
      ctx.roundRect(r * 0.42, cyOff - r * 0.13, r * 0.62, r * 0.26, 2.5);
      ctx.fill();
      ctx.stroke();
    }

    // Royal plum-titanium twin-prow armored hull
    const cruiserGrad = ctx.createLinearGradient(-r * 0.8, -r * 0.8, r * 0.9, r * 0.8);
    cruiserGrad.addColorStop(0, "#9F7AEA");
    cruiserGrad.addColorStop(0.5, "#6D28D9");
    cruiserGrad.addColorStop(1, "#311B52");
    ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : cruiserGrad;
    ctx.strokeStyle = "#F4C44E";
    ctx.lineWidth = 1.8;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(r * 0.86, -r * 0.22);
    ctx.lineTo(r * 0.56, -r * 0.74);
    ctx.lineTo(-r * 0.56, -r * 0.82);
    ctx.lineTo(-r * 0.84, -r * 0.46);
    ctx.lineTo(-r * 0.72, 0);
    ctx.lineTo(-r * 0.84, r * 0.46);
    ctx.lineTo(-r * 0.56, r * 0.82);
    ctx.lineTo(r * 0.56, r * 0.74);
    ctx.lineTo(r * 0.86, r * 0.22);
    ctx.lineTo(r * 0.34, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pulsing central reactor core
    const corePulse = 0.82 + 0.18 * Math.sin(ts / 110);
    const coreGrad = ctx.createRadialGradient(0, 0, 1, 0, 0, r * 0.38);
    coreGrad.addColorStop(0, "#FFFFFF");
    coreGrad.addColorStop(0.5, lowHp ? "#F472B6" : "#FDE047");
    coreGrad.addColorStop(1, "rgba(124, 58, 237, 0)");
    ctx.fillStyle = coreGrad;
    ctx.beginPath();
    ctx.arc(-r * 0.06, 0, r * 0.38 * corePulse, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Vector 3-point golden Commander crown crest hovering above Cruiser
    const cw = Math.max(8, tile * 0.2);
    const ch = Math.max(5, tile * 0.12);
    const cyCrest = fy - r * 1.44;
    ctx.save();
    ctx.fillStyle = lowHp ? "#F472B6" : "#F4C44E";
    ctx.strokeStyle = "#311B52";
    ctx.lineWidth = 1.2;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(fx - cw * 0.55, cyCrest);
    ctx.lineTo(fx - cw * 0.72, cyCrest - ch * 0.88);
    ctx.lineTo(fx - cw * 0.22, cyCrest - ch * 0.42);
    ctx.lineTo(fx, cyCrest - ch * 1.18);
    ctx.lineTo(fx + cw * 0.22, cyCrest - ch * 0.42);
    ctx.lineTo(fx + cw * 0.72, cyCrest - ch * 0.88);
    ctx.lineTo(fx + cw * 0.55, cyCrest);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  function drawStarfighter25D(ctx, sx, sy, tile, ship, isLightArena, splashMode, ts, ghostAlpha = 0) {
    const aimAng = Math.atan2(ship.faceY || 0, ship.faceX || 1);
    const isGhost = ghostAlpha > 0;
    const bank = ship.bankVisual || 0;
    const leftWingSpan = tile * 0.34 * (1 - bank * 0.14);
    const rightWingSpan = tile * 0.34 * (1 + bank * 0.14);
    const barrelKick = (ship.recoil || 0) * tile * 0.22;
    const trimCol =
      ship.phaseDashTimer > 0
        ? "#C084FC"
        : ship.spreadTimer > 0
          ? "#2DD4BF"
          : ship.rapidTimer > 0
            ? "#F4B63D"
            : splashMode
              ? "#0EA5E9"
              : "#38BDF8";

    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(aimAng);

    if (isGhost) {
      ctx.globalAlpha = ghostAlpha;
      ctx.fillStyle = "#38BDF8";
      ctx.strokeStyle = "#C084FC";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(tile * 0.38, 0);
      ctx.lineTo(tile * 0.06, -leftWingSpan);
      ctx.lineTo(-tile * 0.26, -leftWingSpan * 0.82);
      ctx.lineTo(-tile * 0.22, 0);
      ctx.lineTo(-tile * 0.26, rightWingSpan * 0.82);
      ctx.lineTo(tile * 0.06, rightWingSpan);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }

    // 1. Twin Glowing Vector Thrusters & Animated Plasma Plumes
    const thrustActive = ship.moving || ship.phaseDashTimer > 0;
    for (const ny of [-tile * 0.11, tile * 0.11]) {
      ctx.fillStyle = "#1E293B";
      ctx.beginPath();
      ctx.roundRect(-tile * 0.3, ny - tile * 0.05, tile * 0.09, tile * 0.1, 2);
      ctx.fill();

      if (thrustActive) {
        const flicker = 0.84 + 0.24 * Math.sin(ts / 42 + ny * 12);
        const plumeLen = tile * (ship.phaseDashTimer > 0 ? 0.44 : 0.28) * flicker;
        const outerPlume =
          ship.phaseDashTimer > 0
            ? "rgba(192, 132, 252, 0.88)"
            : ship.rapidTimer > 0
              ? "rgba(244, 182, 61, 0.88)"
              : "rgba(56, 189, 248, 0.86)";
        ctx.fillStyle = outerPlume;
        ctx.beginPath();
        ctx.moveTo(-tile * 0.28, ny - tile * 0.048);
        ctx.lineTo(-tile * 0.28 - plumeLen, ny);
        ctx.lineTo(-tile * 0.28, ny + tile * 0.048);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.moveTo(-tile * 0.28, ny - tile * 0.024);
        ctx.lineTo(-tile * 0.28 - plumeLen * 0.58, ny);
        ctx.lineTo(-tile * 0.28, ny + tile * 0.024);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 2. Twin Forward Wingtip Laser Cannons (recoil-reactive!)
    ctx.fillStyle = "#334155";
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 1.1;
    for (const [cyOff, span] of [
      [-leftWingSpan * 0.65, -1],
      [rightWingSpan * 0.65, 1]
    ]) {
      const bx = tile * 0.04 - barrelKick;
      ctx.beginPath();
      ctx.roundRect(bx, cyOff - tile * 0.028, tile * 0.2, tile * 0.056, 1.5);
      ctx.fill();
      ctx.stroke();
      void span;
    }

    // 3. Lower 2.5D Shaded Wing Undercarriage (+1.2px, +1.8px depth offset)
    ctx.fillStyle = "#28304D";
    ctx.beginPath();
    ctx.moveTo(tile * 0.36 + 1.2, 1.8);
    ctx.lineTo(tile * 0.08 + 1.2, -leftWingSpan + 1.8);
    ctx.lineTo(-tile * 0.24 + 1.2, -leftWingSpan * 0.78 + 1.8);
    ctx.lineTo(-tile * 0.18 + 1.2, 1.8);
    ctx.lineTo(-tile * 0.24 + 1.2, rightWingSpan * 0.78 + 1.8);
    ctx.lineTo(tile * 0.08 + 1.2, rightWingSpan + 1.8);
    ctx.closePath();
    ctx.fill();

    // 4. Sculpted Swept 2.5D Delta Wings
    const wingGrad = ctx.createLinearGradient(-tile * 0.24, -leftWingSpan, tile * 0.2, rightWingSpan);
    if (splashMode) {
      wingGrad.addColorStop(0, "#E0F7FA");
      wingGrad.addColorStop(0.55, "#80DEEA");
      wingGrad.addColorStop(1, "#26C6DA");
    } else {
      wingGrad.addColorStop(0, "#F8FAFC");
      wingGrad.addColorStop(0.55, "#CBD5E1");
      wingGrad.addColorStop(1, "#94A3B8");
    }
    ctx.fillStyle = ship.hitFlash > 0 ? "#FFFFFF" : wingGrad;
    ctx.strokeStyle = isLightArena ? "#1E293B" : "#334155";
    ctx.lineWidth = 1.4;
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(tile * 0.16, -tile * 0.08);
    ctx.lineTo(tile * 0.06, -leftWingSpan);
    ctx.lineTo(-tile * 0.24, -leftWingSpan * 0.76);
    ctx.lineTo(-tile * 0.18, -tile * 0.1);
    ctx.lineTo(-tile * 0.18, tile * 0.1);
    ctx.lineTo(-tile * 0.24, rightWingSpan * 0.76);
    ctx.lineTo(tile * 0.06, rightWingSpan);
    ctx.lineTo(tile * 0.16, tile * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Leading-edge power-state accent trim stripes on both wings
    ctx.strokeStyle = trimCol;
    ctx.lineWidth = 2.1;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(tile * 0.14, -tile * 0.1);
    ctx.lineTo(tile * 0.05, -leftWingSpan * 0.92);
    ctx.moveTo(tile * 0.14, tile * 0.1);
    ctx.lineTo(tile * 0.05, rightWingSpan * 0.92);
    ctx.stroke();

    // 5. Tapered 2.5D Dart Fuselage & Spine Ridge
    const fuseGrad = ctx.createLinearGradient(-tile * 0.26, -tile * 0.12, tile * 0.38, tile * 0.12);
    fuseGrad.addColorStop(0, "#FFFFFF");
    fuseGrad.addColorStop(0.6, splashMode ? "#B2EBF2" : "#E2E8F0");
    fuseGrad.addColorStop(1, splashMode ? "#00ACC1" : "#94A3B8");
    ctx.fillStyle = ship.hitFlash > 0 ? "#FFFFFF" : fuseGrad;
    ctx.strokeStyle = "#1E293B";
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.moveTo(tile * 0.39, 0);
    ctx.quadraticCurveTo(tile * 0.18, -tile * 0.14, -tile * 0.24, -tile * 0.11);
    ctx.lineTo(-tile * 0.28, 0);
    ctx.lineTo(-tile * 0.24, tile * 0.11);
    ctx.quadraticCurveTo(tile * 0.18, tile * 0.14, tile * 0.39, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Nosecone trim flash & spine ridge highlight
    ctx.fillStyle = trimCol;
    ctx.beginPath();
    ctx.moveTo(tile * 0.39, 0);
    ctx.lineTo(tile * 0.23, -tile * 0.052);
    ctx.lineTo(tile * 0.26, 0);
    ctx.lineTo(tile * 0.23, tile * 0.052);
    ctx.closePath();
    ctx.fill();

    // 6. Deep Sapphire-Cyan Teardrop Cockpit Canopy + Specular Arc
    const canGrad = ctx.createLinearGradient(-tile * 0.08, -tile * 0.07, tile * 0.16, tile * 0.07);
    canGrad.addColorStop(0, "#67E8F9");
    canGrad.addColorStop(0.5, "#0284C7");
    canGrad.addColorStop(1, "#1E3A8A");
    ctx.fillStyle = canGrad;
    ctx.strokeStyle = "#0F172A";
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(tile * 0.18, 0);
    ctx.quadraticCurveTo(tile * 0.06, -tile * 0.082, -tile * 0.08, -tile * 0.062);
    ctx.quadraticCurveTo(-tile * 0.12, 0, -tile * 0.08, tile * 0.062);
    ctx.quadraticCurveTo(tile * 0.06, tile * 0.082, tile * 0.18, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = "rgba(255, 255, 255, 0.9)";
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(tile * 0.11, -tile * 0.028);
    ctx.quadraticCurveTo(tile * 0.02, -tile * 0.052, -tile * 0.05, -tile * 0.032);
    ctx.stroke();

    // Muzzle flash burst at nose & cannons
    if (ship.muzzleFlash > 0) {
      const mfR = Math.max(4, tile * 0.13);
      ctx.fillStyle = "#FEF9C3";
      ctx.beginPath();
      ctx.arc(tile * 0.44, 0, mfR, 0, Math.PI * 2);
      ctx.fill();
      if (ship.spreadTimer > 0) {
        ctx.strokeStyle = "rgba(45, 212, 191, 0.92)";
        ctx.lineWidth = 2;
        ctx.lineCap = "round";
        for (const fa of [-0.26, 0, 0.26]) {
          ctx.beginPath();
          ctx.moveTo(tile * 0.44, 0);
          ctx.lineTo(tile * 0.44 + Math.cos(fa) * mfR * 2.0, Math.sin(fa) * mfR * 2.0);
          ctx.stroke();
        }
      }
    }

    ctx.restore();
  }

  function findSafeSpawnTile(S, preferred, minShipDist, occupied = []) {
    const ship = S.ship || { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
    const isTaken = (x, y) => occupied.some(o => Math.hypot(o.x - x, o.y - y) < 0.9);

    if (
      preferred &&
      S.playGrid[preferred.y]?.[preferred.x] !== "#" &&
      Math.hypot(preferred.x + 0.5 - ship.x, preferred.y + 0.5 - ship.y) >= minShipDist &&
      !isTaken(preferred.x + 0.5, preferred.y + 0.5)
    ) {
      return { x: preferred.x + 0.5, y: preferred.y + 0.5 };
    }

    let best = null;
    let bestScore = -1;
    for (let y = 1; y < S.playGrid.length - 1; y++) {
      for (let x = 1; x < S.playGrid[0].length - 1; x++) {
        if (S.playGrid[y][x] === "#") continue;
        if (x === S.finishPos.x && y === S.finishPos.y) continue;
        const cx = x + 0.5;
        const cy = y + 0.5;
        const shipDist = Math.hypot(cx - ship.x, cy - ship.y);
        const occPenalty = isTaken(cx, cy) ? 4.5 : 0;
        const score = shipDist - occPenalty;
        if (score > bestScore) {
          bestScore = score;
          best = { x: cx, y: cy };
        }
      }
    }
    return best || { x: (preferred?.x ?? S.finishPos.x) + 0.5, y: (preferred?.y ?? S.finishPos.y) + 0.5 };
  }

  function findOpenArenaTile(S) {
    const rows = S.playGrid.length;
    const cols = S.playGrid[0]?.length || 1;
    const cx = cols * 0.5;
    const cy = rows * 0.5;
    let best = null;
    let bestScore = Infinity;
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        const ch = S.playGrid[y][x];
        if (ch === "#" || ch === "F") continue;
        const shipDist = S.ship ? Math.hypot(x + 0.5 - S.ship.x, y + 0.5 - S.ship.y) : 3;
        if (shipDist < 1.8) continue;
        const centerDist = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (centerDist < bestScore) {
          bestScore = centerDist;
          best = { x: x + 0.5, y: y + 0.5 };
        }
      }
    }
    return best;
  }

  function pickOpenDirection(api, f) {
    const open = CARDINAL_DIRS.filter(
      ([dx, dy]) => !api.rectHitsWall(f.x + dx * 0.36, f.y + dy * 0.36, 0.28, 0.28)
    );
    if (open.length === 0) {
      return CARDINAL_DIRS[Math.floor(Math.random() * CARDINAL_DIRS.length)];
    }
    // Prefer turning rather than reversing back and forth in the same corridor
    const nonReverse = open.filter(([dx, dy]) => dx !== -f.dirX || dy !== -f.dirY);
    const pool = nonReverse.length > 0 ? nonReverse : open;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function hasClearLineOfSight(api, x0, y0, x1, y1) {
    const dist = Math.hypot(x1 - x0, y1 - y0);
    // Sample at <= 0.33-tile intervals so a 1-tile cover asteroid can never be stepped over at long range
    const steps = Math.max(6, Math.ceil(dist * 3));
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (api.isWallAt(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t)) return false;
    }
    return true;
  }

  function angleDiff(a, b) {
    let d = b - a;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  }

  function findAimAssistTarget(S, api, baseAngle) {
    let bestAngle = baseAngle;
    let bestTarget = null;
    let bestScore = Infinity;
    for (const f of S.blasterFoes || []) {
      if (!f.alive || f.warpTimer > 0) continue;
      const dx = f.x - S.ship.x;
      const dy = f.y - S.ship.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 0.3 || dist > 9.5) continue;
      const targetAng = Math.atan2(dy, dx);
      const diff = Math.abs(angleDiff(baseAngle, targetAng));
      // Generous ±34deg (0.60 rad) forward lock cone eliminates angular dead zones between 8-way 45deg keyboard/D-pad directions;
      // widen slightly to ±50deg (0.88 rad) at close range (<= 2.4 tiles) for responsive self-defense shots.
      const maxCone = dist <= 2.4 ? 0.88 : 0.6;
      if (diff <= maxCone && hasClearLineOfSight(api, S.ship.x, S.ship.y, f.x, f.y)) {
        const score = diff * 3.6 + dist * 0.16;
        if (score < bestScore) {
          bestScore = score;
          bestAngle = targetAng;
          bestTarget = f;
        }
      }
    }
    return { angle: bestAngle, target: bestTarget };
  }

  function findAimAssistAngle(S, api, baseAngle) {
    return findAimAssistTarget(S, api, baseAngle).angle;
  }

  function spawnSpaceSparks(S, x, y, count, colors, speedRange = [1.4, 4.2]) {
    S.blasterSparks = S.blasterSparks || [];
    for (let i = 0; i < count; i++) {
      if (S.blasterSparks.length >= 90) S.blasterSparks.shift();
      const ang = Math.random() * Math.PI * 2;
      const spd = speedRange[0] + Math.random() * (speedRange[1] - speedRange[0]);
      const maxLife = 0.24 + Math.random() * 0.22;
      S.blasterSparks.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: maxLife,
        maxLife,
        size: 1.8 + Math.random() * 2.4,
        color: colors[i % colors.length]
      });
    }
  }

  function makeFoe(pos, { isCommander = false, archetype = "saucer", warp = 0, curStage = 1, waveIdx = 0 } = {}) {
    const pick = CARDINAL_DIRS[Math.floor(Math.random() * CARDINAL_DIRS.length)];
    const resolvedArch = isCommander ? "cruiser" : archetype || "saucer";
    const maxHp = isCommander ? (curStage >= 3 || waveIdx >= 2 ? 5 : 4) : 2;
    const initAng = Math.atan2(pick[1], pick[0]);
    return {
      x: pos.x,
      y: pos.y,
      hp: maxHp,
      maxHp,
      isCommander,
      archetype: resolvedArch,
      renderAng: initAng,
      bossPattern: 0,
      nextBossPattern: 0,
      spiralPhase: Math.random() * Math.PI * 2,
      burstQueueTimer: 0,
      burstBaseAng: 0,
      flash: 0,
      recoilX: 0,
      recoilY: 0,
      warpTimer: warp,
      chargeTimer: 0,
      chargeMax: isCommander ? 0.46 : 0.42,
      fireTimer: (isCommander ? 1.45 : resolvedArch === "interceptor" ? 1.25 : 1.35) + Math.random() * 0.95,
      turnTimer: (resolvedArch === "interceptor" ? 1.2 : 1.6) + Math.random() * 1.6,
      dirX: pick[0],
      dirY: pick[1],
      alive: true
    };
  }

  function assignEscortArchetypes(waveList, waveIdx) {
    let escortIdx = 0;
    const escortCount = waveList.filter(item => !item.isCommander).length;
    return waveList.map(item => {
      if (item.isCommander) {
        return { ...item, archetype: "cruiser" };
      }
      let archetype = "saucer";
      if (waveIdx === 0) {
        if (escortCount >= 3 && escortIdx === escortCount - 1) {
          archetype = "interceptor";
        }
      } else {
        archetype = escortIdx % 2 === 1 ? "interceptor" : "saucer";
      }
      escortIdx++;
      return { ...item, archetype };
    });
  }

  function buildWavePlan(S, spawnedFoes) {
    const total = spawnedFoes.length;
    if (total === 0) return [];
    const curStage = Math.max(1, Number(S?.currentLevelObj?.currentStage) || 1);
    const pickTile = idx => spawnedFoes[idx % total] || null;

    if (curStage >= 3 || total >= 5) {
      const w1Count = Math.min(4, Math.max(2, Math.ceil(total * 0.6)));
      const w2Escorts = Math.min(4, Math.max(2, Math.floor(total * 0.6)));
      const w3Escorts = Math.min(4, Math.max(2, Math.ceil(total * 0.5)));
      const wave1 = Array.from({ length: w1Count }, (_, i) => ({
        tile: pickTile(i),
        isCommander: false
      }));
      const wave2 = Array.from({ length: w2Escorts }, (_, i) => ({
        tile: pickTile(i + w1Count),
        isCommander: false
      }));
      wave2.push({ tile: pickTile(0), isCommander: true });
      const wave3 = Array.from({ length: w3Escorts }, (_, i) => ({
        tile: pickTile(i + 1),
        isCommander: false
      }));
      wave3.push({ tile: pickTile(total - 1), isCommander: true });
      if (curStage >= 4) {
        wave3.push({ tile: pickTile(Math.floor(total / 2)), isCommander: true });
      }
      return [wave1, wave2, wave3].map((w, idx) => assignEscortArchetypes(w, idx));
    }

    if (total === 1) {
      const p0 = spawnedFoes[0];
      return [
        [{ tile: p0, isCommander: false }],
        [
          { tile: p0, isCommander: false },
          { tile: null, isCommander: true }
        ]
      ].map((w, idx) => assignEscortArchetypes(w, idx));
    }

    if (total <= 3) {
      const wave1 = spawnedFoes.map(tile => ({ tile, isCommander: false }));
      const wave2 = spawnedFoes.map((tile, idx) => ({
        tile,
        isCommander: idx === spawnedFoes.length - 1
      }));
      return [wave1, wave2].map((w, idx) => assignEscortArchetypes(w, idx));
    }

    const w1 = spawnedFoes.slice(0, 3).map(tile => ({ tile, isCommander: false }));
    const w2 = spawnedFoes.slice(1).map(tile => ({ tile, isCommander: false }));
    w2.push({ tile: spawnedFoes[0], isCommander: true });
    return [w1, w2].map((w, idx) => assignEscortArchetypes(w, idx));
  }

  function countRemainingFoes(S) {
    const active = S.blasterFoes.filter(f => f.alive).length;
    const queued = (S.blasterWavePlan || [])
      .slice((S.blasterWaveIndex || 0) + 1)
      .reduce((sum, wave) => sum + wave.length, 0);
    return active + queued;
  }

  function spawnWave(S, waveIdx, withWarp) {
    const plan = S.blasterWavePlan?.[waveIdx] || [];
    const curStage = Math.max(1, Number(S?.currentLevelObj?.currentStage) || 1);
    S.blasterWaveIndex = waveIdx;
    const occupied = [];
    S.blasterFoes = plan.map(spec => {
      const pos = findSafeSpawnTile(S, spec.tile, withWarp ? 2.8 : 1.6, occupied);
      occupied.push(pos);
      return makeFoe(pos, {
        isCommander: spec.isCommander,
        archetype: spec.archetype || (spec.isCommander ? "cruiser" : "saucer"),
        warp: withWarp ? 0.85 : 0,
        curStage,
        waveIdx
      });
    });
    S.foesRemaining = countRemainingFoes(S);
    if (withWarp && plan.length > 0) {
      const spaceMode = isSpaceThemed(S);
      const isFinalWave = waveIdx + 1 === S.blasterWavePlan.length && S.blasterWavePlan.length >= 3;
      S.blasterWaveBanner = {
        text: `WAVE ${waveIdx + 1}/${S.blasterWavePlan.length}!`,
        sub: isFinalWave
          ? spaceMode
            ? "Final Armada inbound!"
            : "Final Boss wave!"
          : spaceMode
            ? "Commander Cruiser inbound!"
            : "Boss Cruiser inbound!",
        timer: 1.65
      };
    }
  }

  function spawnPowerupAt(S, x, y) {
    S.blasterPowerups = S.blasterPowerups || [];
    if (S.blasterPowerups.length >= 2) return;
    S.blasterPowerups.push({
      x,
      y,
      type: "spread",
      age: 0,
      life: 16
    });
  }

  function spawnPlayerLaser(S, api, dirX, dirY, useAssist) {
    const len = Math.hypot(dirX, dirY) || 1;
    let baseAngle = Math.atan2(dirY / len, dirX / len);
    if (useAssist) {
      baseAngle = findAimAssistAngle(S, api, baseAngle);
    }

    const hasSpread = S.ship.spreadTimer > 0;
    const combo = Math.max(1, S.blasterCombo || 1);
    const highCombo = combo >= 4;
    const angles = hasSpread ? [baseAngle - 0.2, baseAngle, baseAngle + 0.2] : [baseAngle];
    const speed = (hasSpread ? 14.6 : 13.9) * (highCombo ? 1.06 : 1);

    for (const ang of angles) {
      const nx = Math.cos(ang);
      const ny = Math.sin(ang);
      // Spawn at 0.24 ahead of center so firing while peeking around cover never hits the corner wall
      S.bullets.push({
        x: S.ship.x + nx * 0.24,
        y: S.ship.y + ny * 0.24,
        vx: nx * speed,
        vy: ny * speed,
        life: 1.45,
        powered: hasSpread || S.ship.rapidTimer > 0,
        comboBoost: highCombo
      });
    }

    S.ship.muzzleFlash = 0.08;
    S.ship.recoil = 0.14;
    const baseCd = S.ship.rapidTimer > 0 ? 0.13 : hasSpread ? 0.22 : 0.25;
    const comboCadenceScale = Math.max(0.8, 1 - (combo - 1) * 0.045);
    S.ship.fireCd = (baseCd * comboCadenceScale) / Math.max(0.6, S.physics.fireRate);
    sfx("laser", { pitch: 1 + (combo - 1) * 0.04 });
  }

  function stepShipAxisSafe(api, ship, dx, dy, hw) {
    if (dx) {
      if (!api.rectHitsWall(ship.x + dx, ship.y, hw, hw)) {
        ship.x += dx;
      }
    }
    if (dy) {
      if (!api.rectHitsWall(ship.x, ship.y + dy, hw, hw)) {
        ship.y += dy;
      }
    }
  }

  global.SketchModes.blaster = {
    init(S, api, spawnedFoes) {
      detachBlasterKeyListener(S);
      S.bullets = [];
      S.foeBullets = [];
      S.blasterPowerups = [];
      S.blasterHitRings = [];
      S.blasterTrails = [];
      S.blasterDashGhosts = [];
      S.blasterSparks = [];
      S.blasterAimPings = [];
      S.blasterRockHits = {};
      S.blasterKillCount = 0;
      S.blasterStreak = 0;
      S.blasterStreakTimer = 0;
      S.blasterScore = 0;
      S.blasterCombo = 1;
      S.blasterComboMeter = 0;
      S.blasterComboTimer = 0;
      S.blasterTrailCd = 0;
      S.blasterDashGhostCd = 0;
      S.blasterPowerupSpawned = false;
      S.blasterElapsed = 0;
      S.blasterPlayerActed = false;
      S.blasterGateHintCd = 0;
      S.blasterWaveBanner = null;

      S.ship = {
        x: S.startPos.x + 0.5,
        y: S.startPos.y + 0.5,
        faceX: 1,
        faceY: 0,
        bankVisual: 0,
        fireCd: 0,
        rapidTimer: 0,
        spreadTimer: 0,
        muzzleFlash: 0,
        recoil: 0,
        moving: false,
        hitFlash: 0,
        invuln: 0,
        dashRequested: false,
        dashTapDir: null,
        phaseDashTimer: 0,
        phaseDashCd: 0,
        dashVx: 0,
        dashVy: 0,
        prevHeld: { left: false, right: false, up: false, down: false },
        lastTapAt: { left: -9, right: -9, up: -9, down: -9 }
      };

      S.blasterWavePlan = buildWavePlan(S, spawnedFoes);
      S.blasterWaveIndex = 0;
      if (S.blasterWavePlan.length > 0) {
        spawnWave(S, 0, false);
        S.blasterWaveBanner = {
          text: S.blasterWavePlan.length > 1 ? `WAVE 1/${S.blasterWavePlan.length}` : "BLAST ALL FOES!",
          sub: null,
          timer: 1.0
        };
      } else {
        S.blasterFoes = [];
        S.foesRemaining = 0;
      }

      // Face toward the nearest Wave 1 foe (or arena center) so levels where P starts on the right/bottom aim into the arena
      const rows = S.playGrid.length || 1;
      const cols = S.playGrid[0]?.length || 1;
      let aimTarget = { x: cols * 0.5, y: rows * 0.5 };
      if (S.blasterFoes.length > 0) {
        let nearest = null;
        let bestD = Infinity;
        for (const f of S.blasterFoes) {
          const d = Math.hypot(f.x - S.ship.x, f.y - S.ship.y);
          if (d < bestD) {
            bestD = d;
            nearest = f;
          }
        }
        if (nearest) aimTarget = nearest;
      }
      const initDx = aimTarget.x - S.ship.x;
      const initDy = aimTarget.y - S.ship.y;
      if (Math.hypot(initDx, initDy) > 0.25) {
        const snapAng = Math.round(Math.atan2(initDy, initDx) / (Math.PI / 4)) * (Math.PI / 4);
        S.ship.faceX = Math.cos(snapAng);
        S.ship.faceY = Math.sin(snapAng);
      }

      attachBlasterKeyListener(S);
    },

    destroy(S) {
      detachBlasterKeyListener(S);
    },

    isGoalLocked(S) {
      return S.foesRemaining > 0;
    },

    getHudExtras(S) {
      return {
        foesRemaining: S.foesRemaining,
        wave: (S.blasterWaveIndex || 0) + 1,
        wavesTotal: (S.blasterWavePlan || []).length,
        score: S.blasterScore || 0,
        combo: S.blasterCombo || 1,
        dashReady: S.ship ? (S.ship.phaseDashCd || 0) <= 0 : true,
        actionReady: S.ship ? S.ship.fireCd <= 0 : true
      };
    },

    getHeroPos(S) {
      return { x: S.ship.x, y: S.ship.y };
    },

    onDeath(S, api, respawn) {
      S.blasterStreak = 0;
      S.blasterStreakTimer = 0;
      S.blasterCombo = 1;
      S.blasterComboMeter = 0;
      S.blasterComboTimer = 0;
      S.actionQueued = false;
      if (S.ship) {
        S.ship.dashRequested = false;
        S.ship.phaseDashTimer = 0;
      }
      if (respawn) {
        S.ship.x = S.startPos.x + 0.5;
        S.ship.y = S.startPos.y + 0.5;
        S.ship.invuln = 1.6;
        S.ship.hitFlash = 0.28;
        // Clear foe shots near spawn and steer nearby UFOs away so player cannot get spawn-trapped
        S.foeBullets = S.foeBullets.filter(
          b => Math.hypot(b.x - S.ship.x, b.y - S.ship.y) > 2.5
        );
        for (const f of S.blasterFoes || []) {
          if (!f.alive) continue;
          const dx = f.x - S.ship.x;
          const dy = f.y - S.ship.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 3.0) {
            f.chargeTimer = 0;
            f.burstQueueTimer = 0;
            f.fireTimer = Math.max(f.fireTimer, 1.4);
          }
          if (dist < 1.9) {
            const awayDir =
              Math.abs(dx) >= Math.abs(dy)
                ? [dx >= 0 ? 1 : -1, 0]
                : [0, dy >= 0 ? 1 : -1];
            if (!api.rectHitsWall(f.x + awayDir[0] * 0.36, f.y + awayDir[1] * 0.36, 0.28, 0.28)) {
              f.dirX = awayDir[0];
              f.dirY = awayDir[1];
            } else {
              const [odx, ody] = pickOpenDirection(api, f);
              f.dirX = odx;
              f.dirY = ody;
            }
          }
        }
      }
    },

    onAction() {},

    onPointerDown(S, api, info) {
      if (S.finished || S.paused) return;
      S.blasterPlayerActed = true;
      const { tile, offX, offY } = info.layout;
      const gx = (info.cx - offX) / tile;
      const gy = (info.cy - offY) / tile;
      const dx = gx - S.ship.x;
      const dy = gy - S.ship.y;
      const rawDist = Math.hypot(dx, dy);
      const hasFace = Math.hypot(S.ship.faceX || 0, S.ship.faceY || 0) > 0.01;
      let aimX = hasFace ? S.ship.faceX : 1;
      let aimY = hasFace ? S.ship.faceY : 0;
      // Preserve current facing when tapping directly on top of the ship so faceX/faceY never zero out
      if (rawDist > 0.08) {
        aimX = dx / rawDist;
        aimY = dy / rawDist;
        S.ship.faceX = aimX;
        S.ship.faceY = aimY;
      }
      S.blasterAimPings = S.blasterAimPings || [];
      S.blasterAimPings.push({ x: gx, y: gy, life: 0.22, maxLife: 0.22 });
      if (S.blasterAimPings.length > 4) S.blasterAimPings.shift();
      if (S.ship.fireCd <= 0) {
        spawnPlayerLaser(S, api, aimX, aimY, false);
      } else if (S.ship.fireCd <= 0.14) {
        S.actionQueued = true;
      }
    },

    update(S, api, dt) {
      const ship = S.ship;
      const held = S.held;
      const physics = S.physics;
      S.blasterElapsed = (S.blasterElapsed || 0) + dt;

      if (ship.invuln > 0) ship.invuln -= dt;
      if (ship.rapidTimer > 0) ship.rapidTimer -= dt;
      if (ship.spreadTimer > 0) ship.spreadTimer -= dt;
      if (ship.fireCd > 0) ship.fireCd -= dt;
      if (ship.muzzleFlash > 0) ship.muzzleFlash -= dt;
      if (ship.recoil > 0) ship.recoil = Math.max(0, ship.recoil - dt * 1.4);
      if (ship.hitFlash > 0) ship.hitFlash -= dt;
      if (ship.phaseDashCd > 0) ship.phaseDashCd = Math.max(0, ship.phaseDashCd - dt);
      if (S.blasterTrailCd > 0) S.blasterTrailCd -= dt;
      if (S.blasterDashGhostCd > 0) S.blasterDashGhostCd -= dt;
      if (S.blasterGateHintCd > 0) S.blasterGateHintCd -= dt;
      if (S.blasterStreakTimer > 0) {
        S.blasterStreakTimer -= dt;
        if (S.blasterStreakTimer <= 0) S.blasterStreak = 0;
      }
      if (S.blasterComboTimer > 0) {
        S.blasterComboTimer -= dt;
        if (S.blasterComboTimer <= 0) {
          S.blasterComboTimer = 0;
          S.blasterCombo = 1;
          S.blasterComboMeter = 0;
        }
      }
      if (S.blasterWaveBanner) {
        S.blasterWaveBanner.timer -= dt;
        if (S.blasterWaveBanner.timer <= 0) S.blasterWaveBanner = null;
      }

      // Guarantee the Triple-Laser / Triple-Splash power-up appears during short play sessions
      if (!S.blasterPowerupSpawned && S.foesRemaining > 0 && S.blasterElapsed >= 4.0) {
        const spot = findOpenArenaTile(S);
        if (spot) {
          spawnPowerupAt(S, spot.x, spot.y);
          S.blasterPowerupSpawned = true;
          const splashMode = isSplashThemed(S);
          api.addPopup(
            spot.x,
            spot.y - 0.35,
            splashMode ? "3x SPLASH!" : isSpaceThemed(S) ? "3x LASER!" : "3x BLAST!",
            "#2D8CB8"
          );
        }
      }

      // Directional double-tap (<= 250ms rising edge) for Phase Dash
      ship.prevHeld = ship.prevHeld || { left: false, right: false, up: false, down: false };
      ship.lastTapAt = ship.lastTapAt || { left: -9, right: -9, up: -9, down: -9 };
      for (const dir of ["left", "right", "up", "down"]) {
        const nowHeld = Boolean(held[dir]);
        if (nowHeld && !ship.prevHeld[dir]) {
          if (S.blasterElapsed - ship.lastTapAt[dir] <= 0.25) {
            ship.dashRequested = true;
            ship.dashTapDir = dir;
          }
          ship.lastTapAt[dir] = S.blasterElapsed;
        }
        ship.prevHeld[dir] = nowHeld;
      }

      // 8-way ship movement + Phase Dash + thruster trail
      const mx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const my = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      const isMoving = mx !== 0 || my !== 0;
      if (isMoving || held.action || S.actionQueued || ship.dashRequested) {
        S.blasterPlayerActed = true;
      }

      const prevFaceX = ship.faceX || 1;
      const prevFaceY = ship.faceY || 0;
      if (isMoving && ship.phaseDashTimer <= 0) {
        const l = Math.hypot(mx, my);
        ship.faceX = mx / l;
        ship.faceY = my / l;
      }

      // Smooth visual banking roll from turning / lateral velocity relative to nose
      const turnCross = prevFaceX * ship.faceY - prevFaceY * ship.faceX;
      const strafeDot = isMoving
        ? (-ship.faceY * mx + ship.faceX * my) / Math.max(1, Math.hypot(mx, my))
        : 0;
      const targetBank = Math.max(-1, Math.min(1, turnCross * 4.5 + strafeDot * 0.65));
      ship.bankVisual = (ship.bankVisual || 0) + (targetBank - (ship.bankVisual || 0)) * Math.min(1, dt * 10);

      // Trigger Invulnerable Phase Dash if requested & ready
      if (ship.dashRequested) {
        ship.dashRequested = false;
        if (ship.phaseDashCd <= 0 && ship.phaseDashTimer <= 0) {
          let dx = mx;
          let dy = my;
          if (dx === 0 && dy === 0 && ship.dashTapDir) {
            if (ship.dashTapDir === "left") dx = -1;
            else if (ship.dashTapDir === "right") dx = 1;
            else if (ship.dashTapDir === "up") dy = -1;
            else if (ship.dashTapDir === "down") dy = 1;
          }
          if (dx === 0 && dy === 0) {
            dx = ship.faceX || 1;
            dy = ship.faceY || 0;
          }
          const dl = Math.hypot(dx, dy) || 1;
          dx /= dl;
          dy /= dl;
          ship.faceX = dx;
          ship.faceY = dy;
          ship.dashTapDir = null;
          const dashSpd = 15.8 * physics.speed;
          ship.phaseDashTimer = PHASE_DASH_DURATION;
          ship.phaseDashCd = PHASE_DASH_COOLDOWN;
          ship.dashVx = dx * dashSpd;
          ship.dashVy = dy * dashSpd;
          ship.invuln = Math.max(ship.invuln, 0.25);
          S.blasterDashGhostCd = 0;
          sfx("dash", { pitch: 1.08 });
          S.blasterHitRings.push({
            x: ship.x,
            y: ship.y,
            r: 0.16,
            maxR: 0.78,
            life: 0.22,
            maxLife: 0.22,
            color: "#38BDF8"
          });
          spawnSpaceSparks(S, ship.x, ship.y, 6, ["#38BDF8", "#C084FC", "#FFFFFF"], [1.6, 4.2]);
        }
      }

      const hw = 0.27;
      const prevX = ship.x;
      const prevY = ship.y;

      if (ship.phaseDashTimer > 0) {
        const dashDt = Math.min(dt, ship.phaseDashTimer);
        ship.phaseDashTimer = Math.max(0, ship.phaseDashTimer - dt);
        const totalMove = Math.hypot(ship.dashVx * dashDt, ship.dashVy * dashDt);
        const dashSteps = Math.max(2, Math.min(6, Math.ceil(totalMove / 0.2)));
        const subDx = (ship.dashVx * dashDt) / dashSteps;
        const subDy = (ship.dashVy * dashDt) / dashSteps;
        for (let st = 0; st < dashSteps; st++) {
          stepShipAxisSafe(api, ship, subDx, subDy, hw);
          // Phase Graze bonus when dashing close past enemy shots!
          for (const b of S.foeBullets) {
            if (!b.grazed && Math.hypot(b.x - ship.x, b.y - ship.y) < 0.62) {
              b.grazed = true;
              const comboNow = Math.max(1, S.blasterCombo || 1);
              const bonusPts = 100 * comboNow;
              S.blasterScore = (S.blasterScore || 0) + bonusPts;
              S.blasterComboTimer = COMBO_DURATION;
              S.blasterComboMeter = Math.min(8, (S.blasterComboMeter || 0) + 1);
              S.blasterCombo = Math.min(5, 1 + Math.floor(S.blasterComboMeter / 2));
              S.blasterHitRings.push({
                x: b.x,
                y: b.y,
                r: 0.12,
                maxR: 0.56,
                life: 0.2,
                maxLife: 0.2,
                color: "#38BDF8"
              });
              api.addPopup(ship.x, ship.y - 0.42, `PHASE GRAZE! +${bonusPts}`, "#38BDF8", 1.08);
              sfx("coin", { pitch: 1.45 });
              api.emitHud();
            }
          }
        }
        if (!prefersReducedMotion() && S.blasterDashGhostCd <= 0) {
          S.blasterDashGhostCd = 0.038;
          S.blasterDashGhosts = S.blasterDashGhosts || [];
          if (S.blasterDashGhosts.length >= 8) S.blasterDashGhosts.shift();
          S.blasterDashGhosts.push({
            x: ship.x,
            y: ship.y,
            ang: Math.atan2(ship.faceY, ship.faceX),
            life: 0.22,
            maxLife: 0.22
          });
        }
        ship.moving = Math.hypot(ship.x - prevX, ship.y - prevY) > 0.002;
      } else {
        const spd = 5.2 * physics.speed;
        const moveLen = isMoving ? Math.hypot(mx, my) : 1;
        const stepX = mx ? (mx / moveLen) * spd * dt : 0;
        const stepY = my ? (my / moveLen) * spd * dt : 0;
        if (stepX) {
          if (!api.rectHitsWall(ship.x + stepX, ship.y, hw, hw)) {
            ship.x += stepX;
          } else if (my === 0) {
            // Smooth arcade corner-sliding around cover asteroids when slightly off-center
            const nudge = Math.min(0.24, Math.abs(stepX) * 1.15);
            for (const dir of [-1, 1]) {
              if (
                !api.rectHitsWall(ship.x, ship.y + dir * nudge, hw, hw) &&
                !api.rectHitsWall(ship.x + stepX, ship.y + dir * 0.24, hw, hw)
              ) {
                ship.y += dir * Math.min(0.24, spd * 0.78 * dt);
                break;
              }
            }
          }
        }
        if (stepY) {
          if (!api.rectHitsWall(ship.x, ship.y + stepY, hw, hw)) {
            ship.y += stepY;
          } else if (mx === 0) {
            const nudge = Math.min(0.24, Math.abs(stepY) * 1.15);
            for (const dir of [-1, 1]) {
              if (
                !api.rectHitsWall(ship.x + dir * nudge, ship.y, hw, hw) &&
                !api.rectHitsWall(ship.x + dir * 0.24, ship.y + stepY, hw, hw)
              ) {
                ship.x += dir * Math.min(0.24, spd * 0.78 * dt);
                break;
              }
            }
          }
        }
        ship.moving = isMoving && Math.hypot(ship.x - prevX, ship.y - prevY) > 0.002;
      }

      if ((ship.moving || ship.phaseDashTimer > 0) && S.blasterTrailCd <= 0) {
        S.blasterTrailCd = ship.phaseDashTimer > 0 ? 0.032 : 0.055;
        S.blasterTrails = S.blasterTrails || [];
        S.blasterTrails.push({
          x: ship.x - ship.faceX * 0.24,
          y: ship.y - ship.faceY * 0.24,
          life: 0.22,
          maxLife: 0.22,
          color:
            ship.phaseDashTimer > 0
              ? "#A855F7"
              : ship.spreadTimer > 0
                ? "#3BA3C7"
                : ship.rapidTimer > 0
                  ? "#F4B63D"
                  : "#7C74BD"
        });
      }

      S.blasterTrails = (S.blasterTrails || []).filter(tr => {
        tr.life -= dt;
        return tr.life > 0;
      });
      S.blasterDashGhosts = (S.blasterDashGhosts || []).filter(g => {
        g.life -= dt;
        return g.life > 0;
      });

      if ((held.action || S.actionQueued) && ship.fireCd <= 0) {
        spawnPlayerLaser(S, api, ship.faceX, ship.faceY, true);
        S.actionQueued = false;
      }

      // Collect Power Cells (o) for Rapid Fire
      const tx = Math.floor(ship.x);
      const ty = Math.floor(ship.y);
      if (S.playGrid[ty]?.[tx] === "o") {
        S.playGrid[ty][tx] = ".";
        S.coinsGot++;
        ship.rapidTimer = 6.0;
        S.blasterScore = (S.blasterScore || 0) + 75 * Math.max(1, S.blasterCombo || 1);
        sfx("coin");
        api.burst(ship.x, ship.y, "#E5A93C");
        api.addPopup(ship.x, ship.y - 0.38, "RAPID FIRE!", "#E5A93C");
        api.emitHud();
      }

      // Update & collect Triple-Laser / Triple-Splash Power-Up orbs
      S.blasterPowerups = (S.blasterPowerups || []).filter(p => {
        p.age += dt;
        p.life -= dt;
        if (p.life <= 0) return false;
        if (Math.hypot(ship.x - p.x, ship.y - p.y) < 0.58) {
          ship.spreadTimer = 8.0;
          S.blasterScore = (S.blasterScore || 0) + 100 * Math.max(1, S.blasterCombo || 1);
          sfx("boost");
          api.burst(p.x, p.y, "#3BA3C7");
          api.burst(p.x, p.y, "#F4B63D");
          const splashMode = isSplashThemed(S);
          api.addPopup(
            p.x,
            p.y - 0.4,
            splashMode ? "TRIPLE SPLASH!" : isSpaceThemed(S) ? "TRIPLE LASER!" : "TRIPLE BLAST!",
            "#2D8CB8"
          );
          S.blasterHitRings.push({ x: p.x, y: p.y, r: 0.2, maxR: 1.05, life: 0.3, maxLife: 0.3, color: "#F4B63D" });
          api.emitHud();
          return false;
        }
        return true;
      });

      // Update hit rings, aim pings, cover rock glints & space debris sparks
      if (S.blasterRockHits) {
        for (const key of Object.keys(S.blasterRockHits)) {
          S.blasterRockHits[key].life -= dt;
          if (S.blasterRockHits[key].life <= 0) delete S.blasterRockHits[key];
        }
      }
      S.blasterHitRings = (S.blasterHitRings || []).filter(r => {
        r.life -= dt;
        return r.life > 0;
      });
      S.blasterAimPings = (S.blasterAimPings || []).filter(p => {
        p.life -= dt;
        return p.life > 0;
      });
      S.blasterSparks = (S.blasterSparks || []).filter(sp => {
        sp.life -= dt;
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= Math.pow(0.18, dt);
        sp.vy *= Math.pow(0.18, dt);
        return sp.life > 0;
      });

      // Player lasers (sub-stepped on large dt frames so fast shots never tunnel through UFOs or asteroids)
      S.bullets = S.bullets.filter(b => {
        b.life -= dt;
        const stepDist = Math.hypot(b.vx * dt, b.vy * dt);
        const subSteps = stepDist > 0.28 ? Math.min(4, Math.ceil(stepDist / 0.25)) : 1;
        const subDt = dt / subSteps;
        for (let st = 0; st < subSteps; st++) {
          b.x += b.vx * subDt;
          b.y += b.vy * subDt;
          if (b.life <= 0 || api.isWallAt(b.x, b.y)) {
            api.burst(b.x, b.y, b.powered || b.comboBoost ? "#EAB95C" : "#76D4E6");
            if (b.life > 0) {
              recordRockHit(S, b.x, b.y, b.powered || b.comboBoost ? "powered" : "player");
              spawnSpaceSparks(
                S,
                b.x,
                b.y,
                4,
                b.powered || b.comboBoost ? ["#F2D188", "#C8C2DC", "#EAB95C"] : ["#9EE4F2", "#B8B2D4", "#76D4E6"],
                [1.2, 3.0]
              );
              S.blasterHitRings.push({
                x: b.x,
                y: b.y,
                r: 0.08,
                maxR: 0.34,
                life: 0.14,
                maxLife: 0.14,
                color: b.powered || b.comboBoost ? "#EED084" : "#8ADCEB"
              });
            }
            return false;
          }
          for (const f of S.blasterFoes) {
            if (!f.alive || f.warpTimer > 0) continue;
            const hitRad = f.isCommander ? 0.54 : 0.46;
            if (Math.hypot(b.x - f.x, b.y - f.y) < hitRad) {
              f.hp--;
              f.flash = 0.16;
              const bLen = Math.hypot(b.vx, b.vy) || 1;
              f.recoilX = (b.vx / bLen) * 0.14;
              f.recoilY = (b.vy / bLen) * 0.14;

              // Update Hit/Kill Combo Multiplier (x1 -> x2..x5) & Score
              const prevCombo = S.blasterCombo || 1;
              S.blasterComboTimer = COMBO_DURATION;
              S.blasterComboMeter = Math.min(8, (S.blasterComboMeter || 0) + (f.hp <= 0 ? 2 : 1));
              S.blasterCombo = Math.min(5, 1 + Math.floor(S.blasterComboMeter / 2));
              const ptsAward = (f.hp <= 0 ? (f.isCommander ? 400 : 150) : 40) * S.blasterCombo;
              S.blasterScore = (S.blasterScore || 0) + ptsAward;

              S.blasterHitRings.push({
                x: f.x,
                y: f.y,
                r: 0.18,
                maxR: f.hp <= 0 ? 0.98 : 0.58,
                life: 0.22,
                maxLife: 0.22,
                color: f.hp <= 0 ? "#EAB95C" : "#FFFFFF"
              });
              api.burst(b.x, b.y, f.hp <= 0 ? "#EAB95C" : "#DF6B7F");
              if (f.hp <= 0) {
                f.alive = false;
                spawnSpaceSparks(
                  S,
                  f.x,
                  f.y,
                  f.isCommander ? 16 : 9,
                  f.isCommander ? ["#EED084", "#B898E8", "#76D4E6", "#FFFFFF"] : ["#EED084", "#E58A9C", "#8ADCEB"],
                  [1.8, 4.8]
                );
                S.blasterKillCount = (S.blasterKillCount || 0) + 1;
                S.blasterStreak = (S.blasterStreak || 0) + 1;
                S.blasterStreakTimer = 3.2;
                api.shake(f.isCommander ? 5.5 : 3.5);
                // Drop the Triple-Laser power-up on first defeated foe (or first Wave 2 foe)
                if (S.blasterKillCount === 1 || (S.blasterWaveIndex > 0 && S.blasterPowerups.length === 0 && !ship.spreadTimer)) {
                  spawnPowerupAt(S, f.x, f.y);
                  S.blasterPowerupSpawned = true;
                }
                S.foesRemaining = countRemainingFoes(S);
                const activeLeft = S.blasterFoes.filter(k => k.alive).length;
                if (f.isCommander) {
                  api.flash("rgba(234, 185, 92, 0.22)");
                  S.blasterHitRings.push({
                    x: f.x,
                    y: f.y,
                    r: 0.32,
                    maxR: 1.45,
                    life: 0.34,
                    maxLife: 0.34,
                    color: "#76D4E6"
                  });
                }
                const comboTag = S.blasterCombo >= 2 ? ` x${S.blasterCombo}` : "";
                if (S.foesRemaining === 0) {
                  const spaceMode = isSpaceThemed(S);
                  sfx("boost", { pitch: 1.28 });
                  api.addPopup(
                    f.x,
                    f.y - 0.35,
                    f.isCommander
                      ? spaceMode
                        ? "COMMANDER DOWN! GATE OPEN!"
                        : "BOSS DOWN! GOAL OPEN!"
                      : spaceMode
                        ? "WARP GATE OPEN!"
                        : "GOAL OPEN!",
                    "#4B9F78",
                    f.isCommander ? 1.12 : 1.05
                  );
                } else if (f.isCommander) {
                  sfx("boost", { pitch: 1.26 });
                  api.addPopup(f.x, f.y - 0.36, `COMMANDER DOWN! +${ptsAward}`, "#EAB95C", 1.15);
                } else if (activeLeft === 0) {
                  sfx("boost", { pitch: 1.12 });
                  api.addPopup(f.x, f.y - 0.35, `WAVE CLEAR! +${ptsAward}`, "#7C74BD");
                } else if (S.blasterCombo >= 3) {
                  sfx("boost", { pitch: 1.18 + S.blasterCombo * 0.04 });
                  api.addPopup(f.x, f.y - 0.34, `x${S.blasterCombo} COMBO! +${ptsAward}`, "#F4B63D", 1.12);
                } else if (S.blasterStreak >= 2 || S.blasterCombo === 2) {
                  sfx("boost", { pitch: 1.12 });
                  api.addPopup(f.x, f.y - 0.34, `DOUBLE BLAST!${comboTag}`, "#3BA3C7");
                } else {
                  sfx("boost", { pitch: 0.96 });
                  api.addPopup(f.x, f.y - 0.32, `BLAST! +${ptsAward}`, "#4B9F78");
                }
                api.emitHud();
              } else {
                sfx("click", { pitch: f.isCommander ? 1.25 : 1.55 });
                api.shake(f.isCommander && f.hp <= 2 ? 2.6 : 1.5);
                if (f.isCommander && f.hp === 2) {
                  spawnSpaceSparks(S, f.x, f.y, 8, ["#F4CC62", "#FFFFFF", "#E88A98"], [1.4, 3.6]);
                  api.addPopup(f.x, f.y - 0.38, "SHIELD CRACKED!", "#F4CC62");
                } else if (S.blasterCombo > prevCombo && S.blasterCombo >= 2) {
                  api.addPopup(f.x, f.y - 0.34, `x${S.blasterCombo} COMBO!`, "#F4B63D");
                }
                api.emitHud();
              }
              return false;
            }
          }
        }
        return true;
      });

      // Trigger next wave when current wave is cleared
      const activeAlive = S.blasterFoes.filter(f => f.alive).length;
      if (activeAlive === 0 && S.blasterWaveIndex + 1 < (S.blasterWavePlan || []).length) {
        spawnWave(S, S.blasterWaveIndex + 1, true);
        sfx("boost");
        api.shake(3);
        api.emitHud();
      }

      // Foe patrol + telegraphed dodgeable plasma & Boss Cruiser patterns
      const hasLiveBoss = S.blasterFoes.some(k => k.alive && k.isCommander);
      const maxFoeBullets = hasLiveBoss ? 16 : (S.blasterWaveIndex || 0) > 0 ? 5 : 4;

      for (const f of S.blasterFoes) {
        if (!f.alive) continue;
        if (f.flash > 0) f.flash -= dt;
        f.recoilX *= Math.pow(0.05, dt);
        f.recoilY *= Math.pow(0.05, dt);

        if (f.warpTimer > 0) {
          f.warpTimer -= dt;
          continue;
        }

        // Subtle battle-damage spark wisps on wounded foes
        if (f.hp < f.maxHp && Math.random() < dt * 4.5) {
          spawnSpaceSparks(
            S,
            f.x + (Math.random() - 0.5) * 0.25,
            f.y + (Math.random() - 0.5) * 0.2,
            1,
            f.isCommander ? ["#EED084", "#D88AB8"] : ["#E88A98", "#F2D188"],
            [0.5, 1.3]
          );
        }

        const foeSpd = f.isCommander ? 1.95 : f.archetype === "interceptor" ? 2.1 : 1.55;
        const fnx = f.x + f.dirX * foeSpd * dt;
        const fny = f.y + f.dirY * foeSpd * dt;
        f.turnTimer = (f.turnTimer || 1.8) - dt;
        const canAggro = S.blasterPlayerActed || S.blasterElapsed >= 3.0;
        const tooClosePreInput =
          !canAggro &&
          Math.hypot(fnx - ship.x, fny - ship.y) < 1.85 &&
          Math.hypot(fnx - ship.x, fny - ship.y) < Math.hypot(f.x - ship.x, f.y - ship.y);
        if (api.rectHitsWall(fnx, fny, 0.3, 0.3) || f.turnTimer <= 0 || tooClosePreInput) {
          const [dx, dy] = pickOpenDirection(api, f);
          f.dirX = dx;
          f.dirY = dy;
          f.turnTimer = (f.archetype === "interceptor" ? 1.1 : 1.4) + Math.random() * 1.6;
        } else {
          f.x = fnx;
          f.y = fny;
        }

        // Smooth visual heading for Interceptors & Cruisers
        const desiredHeading =
          f.chargeTimer > 0 || f.isCommander
            ? Math.atan2(ship.y - f.y, ship.x - f.x)
            : Math.atan2(f.dirY || 0, f.dirX || 1);
        f.renderAng = lerpAngle(f.renderAng ?? desiredHeading, desiredHeading, Math.min(1, dt * (f.isCommander ? 5.5 : 9.0)));

        // Queued second burst for Wave 3 Twin Rapid Lance (Pattern 2)
        if (f.burstQueueTimer > 0) {
          f.burstQueueTimer -= dt;
          if (f.burstQueueTimer <= 0 && S.foeBullets.length < maxFoeBullets) {
            const baseAng = Math.atan2(ship.y - f.y, ship.x - f.x);
            for (const off of [-0.24, 0, 0.24]) {
              const ang = baseAng + off;
              if (S.foeBullets.length >= maxFoeBullets) break;
              S.foeBullets.push({
                x: f.x + Math.cos(ang) * 0.3,
                y: f.y + Math.sin(ang) * 0.3,
                vx: Math.cos(ang) * 3.7,
                vy: Math.sin(ang) * 3.7,
                life: 2.8,
                isCommander: true,
                novaOrb: false
              });
            }
            S.blasterHitRings.push({
              x: f.x,
              y: f.y,
              r: 0.22,
              maxR: 0.65,
              life: 0.16,
              maxLife: 0.16,
              color: "#F472B6"
            });
          }
        }

        // Charge-up telegraph before firing so shots are readable & dodgeable
        if (f.chargeTimer > 0) {
          f.chargeTimer -= dt;
          if (f.chargeTimer <= 0) {
            if (f.isCommander) {
              const pat = f.nextBossPattern || 0;
              const isWave3Plus = (S.blasterWaveIndex || 0) >= 2;
              const dx = ship.x - f.x;
              const dy = ship.y - f.y;
              const baseAng = Math.atan2(dy, dx);
              const clearLos = hasClearLineOfSight(api, f.x, f.y, ship.x, ship.y);

              if (pat === 1 && S.foeBullets.length < maxFoeBullets) {
                // Pattern 1: Rotating Radial Nova Ring (6 orbs Wave 2, 8 orbs Wave 3+)
                const count = isWave3Plus ? 8 : 6;
                const phase = f.spiralPhase || 0;
                f.spiralPhase = phase + 0.42;
                const shotSpd = 2.85;
                for (let k = 0; k < count; k++) {
                  if (S.foeBullets.length >= maxFoeBullets) break;
                  const ang = phase + (k * Math.PI * 2) / count;
                  S.foeBullets.push({
                    x: f.x + Math.cos(ang) * 0.32,
                    y: f.y + Math.sin(ang) * 0.32,
                    vx: Math.cos(ang) * shotSpd,
                    vy: Math.sin(ang) * shotSpd,
                    life: 3.1,
                    isCommander: true,
                    novaOrb: true
                  });
                }
                S.blasterHitRings.push({
                  x: f.x,
                  y: f.y,
                  r: 0.28,
                  maxR: 0.96,
                  life: 0.22,
                  maxLife: 0.22,
                  color: "#F4B63D"
                });
              } else if (clearLos && S.foeBullets.length < maxFoeBullets) {
                if (pat === 2 && isWave3Plus) {
                  // Pattern 2: Wave 3 Twin Rapid Lance + queued 3-orb follow-up
                  const shotSpd = 3.85;
                  for (const off of [-0.12, 0.12]) {
                    const ang = baseAng + off;
                    S.foeBullets.push({
                      x: f.x + Math.cos(ang) * 0.3,
                      y: f.y + Math.sin(ang) * 0.3,
                      vx: Math.cos(ang) * shotSpd,
                      vy: Math.sin(ang) * shotSpd,
                      life: 2.8,
                      isCommander: true,
                      novaOrb: false
                    });
                  }
                  f.burstQueueTimer = 0.24;
                  f.burstBaseAng = baseAng;
                } else {
                  // Pattern 0: Aimed Fan Volley (3-way Wave 2, 5-way Wave 3+)
                  const offsets = isWave3Plus ? [-0.46, -0.23, 0, 0.23, 0.46] : [-0.28, 0, 0.28];
                  const shotSpd = 3.45;
                  for (const off of offsets) {
                    if (S.foeBullets.length >= maxFoeBullets) break;
                    const ang = baseAng + off;
                    S.foeBullets.push({
                      x: f.x + Math.cos(ang) * 0.3,
                      y: f.y + Math.sin(ang) * 0.3,
                      vx: Math.cos(ang) * shotSpd,
                      vy: Math.sin(ang) * shotSpd,
                      life: 2.85,
                      isCommander: true,
                      novaOrb: false
                    });
                  }
                }
                S.blasterHitRings.push({
                  x: f.x,
                  y: f.y,
                  r: 0.26,
                  maxR: 0.72,
                  life: 0.18,
                  maxLife: 0.18,
                  color: "#D88AB8"
                });
              }
              const patMod = isWave3Plus ? 3 : 2;
              f.bossPattern = ((f.nextBossPattern || 0) + 1) % patMod;
            } else if (S.foeBullets.length < maxFoeBullets && hasClearLineOfSight(api, f.x, f.y, ship.x, ship.y)) {
              const dx = ship.x - f.x;
              const dy = ship.y - f.y;
              const baseAng = Math.atan2(dy, dx);
              const shotSpd = f.archetype === "interceptor" ? 4.05 : 3.75;
              S.blasterHitRings.push({
                x: f.x,
                y: f.y,
                r: 0.24,
                maxR: 0.62,
                life: 0.16,
                maxLife: 0.16,
                color: f.archetype === "interceptor" ? "#A78BFA" : "#E88A98"
              });
              S.foeBullets.push({
                x: f.x + Math.cos(baseAng) * 0.26,
                y: f.y + Math.sin(baseAng) * 0.26,
                vx: Math.cos(baseAng) * shotSpd,
                vy: Math.sin(baseAng) * shotSpd,
                life: 2.8,
                isCommander: false,
                novaOrb: false
              });
            }
          }
        } else if (canAggro && ship.invuln <= 0) {
          f.fireTimer -= dt;
          if (f.fireTimer <= 0) {
            f.fireTimer = (f.isCommander ? 1.85 : f.archetype === "interceptor" ? 1.95 : 2.2) + Math.random() * 0.95;
            const d = Math.hypot(ship.x - f.x, ship.y - f.y);
            const isWave3Plus = (S.blasterWaveIndex || 0) >= 2;
            const patMod = isWave3Plus ? 3 : 2;
            const candidatePat = f.isCommander ? (f.bossPattern || 0) % patMod : 0;
            const allowFire =
              d < 9.5 &&
              S.foeBullets.length < maxFoeBullets &&
              ((f.isCommander && candidatePat === 1 && d < 6.8) || hasClearLineOfSight(api, f.x, f.y, ship.x, ship.y));
            if (allowFire) {
              f.nextBossPattern = candidatePat;
              f.chargeMax = f.isCommander ? 0.46 : 0.42;
              f.chargeTimer = f.chargeMax;
            }
          }
        }

        // Body collision with ship (ignored during invuln or Phase Dash)
        const touchRad = f.isCommander ? 0.56 : 0.5;
        if (ship.invuln <= 0 && ship.phaseDashTimer <= 0 && Math.hypot(ship.x - f.x, ship.y - f.y) < touchRad) {
          S.blasterHitRings.push({ x: ship.x, y: ship.y, r: 0.2, maxR: 1.0, life: 0.28, maxLife: 0.28, color: "#DE6B7D" });
          api.triggerDeath(true);
          return;
        }
      }

      // Enemy shots (dodgeable plasma orbs; explicit loop preserves onDeath's near-spawn bullet clear!)
      const nextFoeBullets = [];
      for (let i = 0; i < S.foeBullets.length; i++) {
        const b = S.foeBullets[i];
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || api.isWallAt(b.x, b.y)) {
          api.burst(b.x, b.y, b.novaOrb ? "#F4B63D" : "#DF6B7F");
          if (b.life > 0) {
            recordRockHit(S, b.x, b.y, "foe");
            spawnSpaceSparks(S, b.x, b.y, 4, ["#E58A9C", "#B8B2D4", "#F2D188"], [1.0, 2.8]);
          }
          continue;
        }
        if (ship.invuln <= 0 && ship.phaseDashTimer <= 0 && Math.hypot(b.x - ship.x, b.y - ship.y) < 0.33) {
          S.blasterHitRings.push({ x: ship.x, y: ship.y, r: 0.2, maxR: 1.0, life: 0.28, maxLife: 0.28, color: "#DE6B7D" });
          // Remove the hitting bullet before triggerDeath so onDeath filters all remaining bullets cleanly
          S.foeBullets = nextFoeBullets.concat(S.foeBullets.slice(i + 1));
          api.triggerDeath(true);
          return;
        }
        nextFoeBullets.push(b);
      }
      S.foeBullets = nextFoeBullets;

      // Reach unlocked warp gate to win
      if (Math.hypot(ship.x - (S.finishPos.x + 0.5), ship.y - (S.finishPos.y + 0.5)) < 0.62) {
        if (S.foesRemaining > 0) {
          if ((S.blasterGateHintCd || 0) <= 0) {
            S.blasterGateHintCd = 1.25;
            api.addPopup(S.finishPos.x + 0.5, S.finishPos.y + 0.2, `Blast ${S.foesRemaining} left!`, "#E06448");
          }
        } else {
          api.burst(ship.x, ship.y, "#4B9F78");
          api.burst(ship.x, ship.y, "#F4B63D");
          api.triggerWin();
        }
      }
    },

    drawBackground(S, api, ctx, layout, colors, rawTs) {
      const ts = getAnimTs(S, rawTs);
      const w = S.canvas.width;
      const h = S.canvas.height;
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const pal = getSpacePalette(S);
      const isLightArena = Boolean(pal.isLight);
      const backdropAlpha = getBackdropAlpha(S, api);
      const skyAlpha = Math.max(0, 1 - backdropAlpha);

      ctx.save();
      // Leave background clear when a generated backdrop is set (smoothly crossfading as backdropAlpha -> 1)
      if (skyAlpha > 0.01) {
        ctx.save();
        ctx.globalAlpha = skyAlpha;
        // Muted space OR sunlit daytime arena gradient across the full canvas (no grid/maze floor!)
        const bgGrad = ctx.createLinearGradient(0, 0, w, h);
        bgGrad.addColorStop(0, pal.sky[0]);
        bgGrad.addColorStop(0.5, pal.sky[1]);
        bgGrad.addColorStop(1, pal.sky[2]);
        ctx.fillStyle = bgGrad;
        ctx.fillRect(0, 0, w, h);

        // Soft low-saturation nebula clouds / dappled sunlight washes
        const neb1 = ctx.createRadialGradient(w * 0.18, h * 0.24, 10, w * 0.18, h * 0.24, w * 0.42);
        neb1.addColorStop(0, pal.neb1[0]);
        neb1.addColorStop(0.55, pal.neb1[1]);
        neb1.addColorStop(1, isLightArena ? "rgba(255, 255, 255, 0)" : "rgba(14, 12, 40, 0)");
        ctx.fillStyle = neb1;
        ctx.fillRect(0, 0, w, h);

        const neb2 = ctx.createRadialGradient(w * 0.84, h * 0.76, 10, w * 0.84, h * 0.76, w * 0.4);
        neb2.addColorStop(0, pal.neb2[0]);
        neb2.addColorStop(0.55, pal.neb2[1]);
        neb2.addColorStop(1, isLightArena ? "rgba(255, 255, 255, 0)" : "rgba(14, 12, 40, 0)");
        ctx.fillStyle = neb2;
        ctx.fillRect(0, 0, w, h);

        const neb3 = ctx.createRadialGradient(w * 0.56, h * 0.18, 8, w * 0.56, h * 0.18, w * 0.26);
        neb3.addColorStop(0, pal.neb3);
        neb3.addColorStop(1, "rgba(244, 146, 186, 0)");
        ctx.fillStyle = neb3;
        ctx.fillRect(0, 0, w, h);

        // Soft storybook ringed planet ONLY on space-themed arenas (skip on backyard/garden/beach themes!)
        if (!isLightArena) {
          const pr = Math.max(16, Math.min(38, Math.min(w, h) * 0.074));
          let px = w - pr * 2.15;
          let py = h - pr * 1.5;
          if (h > w * 1.15 && offY > pr * 2.6) {
            // Tall portrait canvas: generous open sky centered above the arena
            px = Math.max(pr * 2.1, Math.min(w - pr * 2.1, w * 0.72));
            py = Math.max(pr * 1.45, offY * 0.5);
          } else {
            // Landscape / compact canvas: choose the outer corner farthest from both startPos and finishPos
            const spx = S.startPos ? offX + (S.startPos.x + 0.5) * tile : w * 0.15;
            const spy = S.startPos ? offY + (S.startPos.y + 0.5) * tile : h * 0.2;
            const fpx = S.finishPos ? offX + (S.finishPos.x + 0.5) * tile : w * 0.85;
            const fpy = S.finishPos ? offY + (S.finishPos.y + 0.5) * tile : h * 0.2;
            const candidates = [
              [w - pr * 2.15, h - pr * 1.55],
              [pr * 2.15, h - pr * 1.55],
              [w - pr * 2.15, pr * 1.55],
              [pr * 2.15, pr * 1.55]
            ];
            let bestDist = -1;
            for (const [cx, cy] of candidates) {
              const d = Math.min(Math.hypot(cx - spx, cy - spy), Math.hypot(cx - fpx, cy - fpy));
              if (d > bestDist) {
                bestDist = d;
                px = cx;
                py = cy;
              }
            }
          }
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(-0.26);
          // Back half of planet ring
          ctx.globalAlpha = skyAlpha * 0.45;
          ctx.strokeStyle = pal.border;
          ctx.lineWidth = Math.max(1.8, pr * 0.1);
          ctx.beginPath();
          ctx.ellipse(0, 0, pr * 1.82, pr * 0.4, 0, Math.PI, Math.PI * 2);
          ctx.stroke();
          // Muted shaded planet sphere
          const pGrad = ctx.createRadialGradient(-pr * 0.32, -pr * 0.34, pr * 0.15, 0, 0, pr);
          pGrad.addColorStop(0, pal.rockTop[0]);
          pGrad.addColorStop(0.6, pal.rockTop[2]);
          pGrad.addColorStop(1, pal.sky[0]);
          ctx.globalAlpha = skyAlpha * 0.46;
          ctx.fillStyle = pGrad;
          ctx.beginPath();
          ctx.arc(0, 0, pr, 0, Math.PI * 2);
          ctx.fill();
          // Delicate sunlit crescent rim
          ctx.strokeStyle = pal.rim;
          ctx.lineWidth = 1.1;
          ctx.beginPath();
          ctx.arc(0, 0, pr, Math.PI * 0.92, Math.PI * 1.72);
          ctx.stroke();
          // Front half of planet ring
          ctx.globalAlpha = skyAlpha * 0.56;
          ctx.strokeStyle = pal.bracket;
          ctx.lineWidth = Math.max(1.8, pr * 0.1);
          ctx.beginPath();
          ctx.ellipse(0, 0, pr * 1.82, pr * 0.4, 0, 0, Math.PI);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      if (isLightArena) {
        // Gentle drifting sunbeams/pollen motes on non-space daytime arenas (no outer-space starfield or meteors!)
        const moteCount = backdropAlpha > 0.5 ? 16 : 28;
        const moteAlphaScale = 1 - backdropAlpha * 0.4;
        for (let i = 0; i < moteCount; i++) {
          const baseX = hash2(i, 1, 7) * w;
          const baseY = hash2(i, 2, 13) * h;
          const driftX = Math.sin(ts / 1800 + i) * 14;
          const driftY = ((ts / 1000) * (3 + (i % 3) * 2.2)) % h;
          const mx = (baseX + driftX + w) % w;
          const my = (baseY - driftY + h) % h;
          const tw = 0.45 + 0.55 * Math.sin(ts / 760 + i * 1.7);
          const r = 1.6 + (i % 3) * 0.9;
          ctx.fillStyle = `rgba(255, 252, 234, ${((0.28 + tw * 0.34) * moteAlphaScale).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(mx, my, r, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // Multi-layer twinkling starfield across the entire viewport (subtle shimmer when backdrop is active)
        const starCount = backdropAlpha > 0.5 ? 54 : 96;
        const starAlphaScale = 1 - backdropAlpha * 0.35;
        for (let i = 0; i < starCount; i++) {
          const layer = i % 3; // 0: distant faint, 1: mid cool-white, 2: bright twinkling
          const baseX = hash2(i, 1, 7) * w;
          const baseY = hash2(i, 2, 13) * h;
          const drift = (ts / 1000) * (layer === 0 ? 2.5 : layer === 1 ? 5.5 : 9.5);
          const sx = (baseX - drift + w * 100) % w;
          const sy = baseY;
          const phase = hash2(i, 3, 29) * Math.PI * 2;
          const tw = 0.45 + 0.55 * Math.sin(ts / (layer === 2 ? 380 : 680) + phase);
          const r = layer === 0 ? 1.0 : layer === 1 ? 1.45 : 2.0;

          ctx.fillStyle =
            layer === 2
              ? `rgba(255, 248, 224, ${((0.55 + tw * 0.45) * starAlphaScale).toFixed(3)})`
              : layer === 1
                ? `rgba(196, 224, 255, ${((0.36 + tw * 0.44) * starAlphaScale).toFixed(3)})`
                : `rgba(180, 174, 232, ${((0.22 + tw * 0.32) * starAlphaScale).toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, r, 0, Math.PI * 2);
          ctx.fill();

          // Delicate 4-point star glint on brightest stars
          if (layer === 2 && i % 9 === 2) {
            const arm = 4.2 + tw * 2.8;
            ctx.strokeStyle = `rgba(255, 248, 224, ${((0.28 + tw * 0.35) * starAlphaScale).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sx - arm, sy);
            ctx.lineTo(sx + arm, sy);
            ctx.moveTo(sx, sy - arm);
            ctx.lineTo(sx, sy + arm);
            ctx.stroke();
          }
        }

        // Occasional gentle shooting star across the deep-space background
        const cycleSec = 5.2;
        const cycleIdx = Math.floor(ts / (cycleSec * 1000));
        const cyclePhase = (ts % (cycleSec * 1000)) / 1000;
        if (cyclePhase < 0.72) {
          const t = cyclePhase / 0.72;
          const startX = w * (0.25 + hash2(cycleIdx, 4, 51) * 0.65);
          const startY = h * (0.08 + hash2(cycleIdx, 5, 67) * 0.38);
          const headX = startX - t * 150;
          const headY = startY + t * 58;
          const tailX = headX + 36;
          const tailY = headY - 14;
          const alpha = Math.sin(t * Math.PI) * 0.52;
          const sg = ctx.createLinearGradient(headX, headY, tailX, tailY);
          sg.addColorStop(0, `rgba(255, 252, 235, ${alpha.toFixed(3)})`);
          sg.addColorStop(1, "rgba(180, 224, 255, 0)");
          ctx.strokeStyle = sg;
          ctx.lineWidth = 1.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(headX, headY);
          ctx.lineTo(tailX, tailY);
          ctx.stroke();
        }
      }

      // Subtle sci-fi holographic arena perimeter around playable space (adapts if outer walls were edited away)
      if (cols >= 2 && rows >= 2) {
        let topWall = true;
        let bottomWall = true;
        let leftWall = true;
        let rightWall = true;
        for (let x = 0; x < cols; x++) {
          if (S.playGrid[0]?.[x] !== "#") topWall = false;
          if (S.playGrid[rows - 1]?.[x] !== "#") bottomWall = false;
        }
        for (let y = 0; y < rows; y++) {
          if (S.playGrid[y]?.[0] !== "#") leftWall = false;
          if (S.playGrid[y]?.[cols - 1] !== "#") rightWall = false;
        }
        const insetL = leftWall && cols > 2 ? 1 : 0;
        const insetR = rightWall && cols > 2 ? 1 : 0;
        const insetT = topWall && rows > 2 ? 1 : 0;
        const insetB = bottomWall && rows > 2 ? 1 : 0;
        const ax = offX + insetL * tile;
        const ay = offY + insetT * tile;
        const aw = Math.max(tile, (cols - insetL - insetR) * tile);
        const ah = Math.max(tile, (rows - insetT - insetB) * tile);

        // Over light-mode painted/3D backdrops on SPACE-themed levels, softly tint the arena box so glowing lasers stay crisp
        if (
          !isLightArena &&
          backdropAlpha > 0.5 &&
          typeof document !== "undefined" &&
          document.getElementById("screen3")?.classList?.contains("stage-light")
        ) {
          ctx.fillStyle = "rgba(16, 15, 36, 0.26)";
          ctx.beginPath();
          ctx.roundRect(ax, ay, aw, ah, 12);
          ctx.fill();
        }

        ctx.strokeStyle = pal.border;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([8, 6]);
        ctx.beginPath();
        ctx.roundRect(ax, ay, aw, ah, 12);
        ctx.stroke();
        ctx.setLineDash([]);

        // Glowing corner scanner brackets
        const br = Math.min(18, tile * 0.48);
        ctx.strokeStyle = pal.bracket;
        ctx.lineWidth = 2.4;
        ctx.lineCap = "round";
        const corners = [
          [ax, ay, 1, 1],
          [ax + aw, ay, -1, 1],
          [ax, ay + ah, 1, -1],
          [ax + aw, ay + ah, -1, -1]
        ];
        for (const [cx, cy, dx, dy] of corners) {
          ctx.beginPath();
          ctx.moveTo(cx + dx * br, cy);
          ctx.lineTo(cx, cy);
          ctx.lineTo(cx, cy + dy * br);
          ctx.stroke();
        }
      }
      ctx.restore();
    },

    drawUnderTiles(S, api, ctx, layout, colors, rawTs) {
      const ts = getAnimTs(S, rawTs);
      const { tile, offX, offY } = layout;
      // Glowing open-portal floor aura once all waves are defeated
      if (S.foesRemaining === 0 && S.finishPos) {
        const fx = offX + (S.finishPos.x + 0.5) * tile;
        const fy = offY + (S.finishPos.y + 0.5) * tile;
        const pulse = 0.64 + Math.sin(ts / 190) * 0.14;
        ctx.save();
        const aura = ctx.createRadialGradient(fx, fy, 4, fx, fy, tile * pulse * 1.4);
        aura.addColorStop(0, "rgba(72, 240, 174, 0.42)");
        aura.addColorStop(1, "rgba(72, 240, 174, 0)");
        ctx.fillStyle = aura;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * pulse * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile, rawTs, colors) {
      const ts = getAnimTs(S, rawTs);
      const cx = px + tile / 2;
      const cy = py + tile / 2;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;

      // Replace ALL square wall blocks with organic space asteroids (no maze border box!)
      if (ch === "#") {
        const pal = getSpacePalette(S);
        const isBorder = x === 0 || y === 0 || x === cols - 1 || y === rows - 1;
        if (isBorder) {
          // Sparse small floating space rocks outside the energy perimeter for an open asteroid-belt feel
          const isCorner = (x === 0 || x === cols - 1) && (y === 0 || y === rows - 1);
          if (isCorner || hash2(x, y, 301) < 0.28) {
            const jx = (hash2(x, y, 307) - 0.5) * tile * 0.24;
            const jy = (hash2(x, y, 313) - 0.5) * tile * 0.24;
            const r = tile * (isCorner ? 0.28 : 0.16 + hash2(x, y, 319) * 0.12);
            drawAsteroidRock(ctx, cx + jx, cy + jy, r, x, y, true, pal);
          }
          return true;
        }

        // Interior cover asteroid rock (sized to match cover collision cleanly)
        const baseR = tile * 0.48;
        drawAsteroidRock(ctx, cx, cy, baseR, x, y, false, pal);
        const rockHit = S.blasterRockHits?.[`${x},${y}`];
        if (rockHit && rockHit.life > 0) {
          const hitT = Math.max(0, Math.min(1, rockHit.life / rockHit.maxLife));
          ctx.save();
          ctx.strokeStyle =
            rockHit.kind === "foe"
              ? `rgba(236, 122, 144, ${(hitT * 0.85).toFixed(3)})`
              : rockHit.kind === "powered"
                ? `rgba(244, 198, 102, ${(hitT * 0.85).toFixed(3)})`
                : `rgba(138, 220, 235, ${(hitT * 0.8).toFixed(3)})`;
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.arc(cx, cy - baseR * 0.08, baseR * 1.02, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        return true;
      }

      // Power Cell: sculpted 2.5D glowing plasma battery capsule (zero raw emojis!)
      if (ch === "o") {
        const lightArena = Boolean(getSpacePalette(S).isLight);
        drawEnergyCell25D(ctx, cx, cy, tile, x, y, ts, lightArena);
        return true;
      }

      // Space Warp Gate / Stargate Portal (F): 2.5D outer mechanical ring + forcefield or vortex (zero raw emojis!)
      if (ch === "F") {
        const lightArena = Boolean(getSpacePalette(S).isLight);
        drawStargatePortal25D(ctx, S, cx, cy, tile, ts, lightArena);
        return true;
      }

      return false;
    },

    drawActors(S, api, ctx, layout, colors, rawTs) {
      const ts = getAnimTs(S, rawTs);
      const { tile, offX, offY } = layout;
      const isLightArena = Boolean(getSpacePalette(S).isLight);
      const splashMode = isSplashThemed(S);

      // Ship thruster exhaust puffs
      (S.blasterTrails || []).forEach(tr => {
        const t = Math.max(0, tr.life / tr.maxLife);
        ctx.save();
        ctx.globalAlpha = t * 0.45;
        ctx.fillStyle = tr.color;
        ctx.beginPath();
        ctx.arc(offX + tr.x * tile, offY + tr.y * tile, Math.max(2, tile * 0.13 * t), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Power-up crystal orbs (Triple Laser 3x) with 2.5D floating drop shadow
      (S.blasterPowerups || []).forEach(p => {
        const bob = Math.sin(ts / 210 + p.x) * 3;
        const px = offX + p.x * tile;
        const baseY = offY + p.y * tile;
        const py = baseY + bob;
        const pulse = 1 + Math.sin(ts / 170) * 0.12;
        const shadowScale = 1 - bob * 0.035;
        ctx.save();
        // Floating 2.5D shadow beneath orb
        ctx.fillStyle = isLightArena ? "rgba(28, 42, 36, 0.22)" : "rgba(6, 5, 18, 0.38)";
        ctx.beginPath();
        ctx.ellipse(px + 2, baseY + tile * 0.37, tile * 0.28 * shadowScale, tile * 0.11 * shadowScale, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(px, py);
        // Outer luminous beacon ring
        ctx.fillStyle = "rgba(92, 168, 198, 0.22)";
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.46 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "rgba(232, 186, 90, 0.72)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.39 * pulse, 0, Math.PI * 2);
        ctx.stroke();

        // Rotating crystal diamond
        ctx.save();
        ctx.rotate(ts / 680);
        ctx.fillStyle = "#4A95B8";
        ctx.strokeStyle = "#E5B454";
        ctx.lineWidth = 2.4;
        const sz = tile * 0.3;
        ctx.beginPath();
        ctx.moveTo(0, -sz);
        ctx.lineTo(sz, 0);
        ctx.lineTo(0, sz);
        ctx.lineTo(-sz, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // High-contrast "3x" badge inside crystal so it pops at every screen size
        ctx.fillStyle = "#FFFFFF";
        ctx.font = `800 ${Math.max(10, Math.round(tile * 0.27))}px 'DM Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("3×", 0, 0.5);
        ctx.restore();
      });

      // Foes (with warp-in portal, hover bob, neon aura, charge telegraph, hit flash, Commander shield, and HP pips)
      S.blasterFoes.forEach((f, idx) => {
        if (!f.alive) return;
        const bob = f.warpTimer > 0 ? 0 : Math.sin(ts / 250 + idx * 1.7) * 2.2;
        const fx = offX + (f.x + (f.recoilX || 0)) * tile;
        const fy = offY + (f.y + (f.recoilY || 0)) * tile + bob;

        if (f.warpTimer > 0) {
          const progress = 1 - f.warpTimer / 0.85;
          const beamHalfW = Math.max(3, tile * 0.24 * (1 - progress * 0.72));
          ctx.save();
          // Vertical hyperspace arrival beam fading out as the UFO materializes
          const beamGrad = ctx.createLinearGradient(fx, fy - tile * 2.2, fx, fy + tile * 0.45);
          beamGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
          beamGrad.addColorStop(0.75, f.isCommander ? "rgba(244, 182, 61, 0.34)" : "rgba(138, 220, 235, 0.30)");
          beamGrad.addColorStop(1, "rgba(255, 255, 255, 0)");
          ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
          ctx.fillStyle = beamGrad;
          ctx.fillRect(fx - beamHalfW, fy - tile * 2.2, beamHalfW * 2, tile * 2.65);

          ctx.strokeStyle = f.isCommander ? "#F4B63D" : "#7C74BD";
          ctx.lineWidth = 3;
          ctx.globalAlpha = 0.4 + progress * 0.6;
          ctx.beginPath();
          ctx.arc(fx, fy, tile * (0.56 - progress * 0.18), 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = f.isCommander ? "rgba(244, 182, 61, 0.24)" : "rgba(124, 116, 189, 0.22)";
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.3 * progress, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
          return;
        }

        const baseRad = tile * (f.isCommander ? 0.43 : f.archetype === "interceptor" ? 0.34 : 0.33);

        // Soft 2.5D floating drop shadow beneath foe
        ctx.save();
        ctx.fillStyle = isLightArena ? "rgba(28, 42, 36, 0.24)" : "rgba(6, 5, 18, 0.44)";
        ctx.beginPath();
        ctx.ellipse(fx + 2.5, fy + baseRad + 4 - bob * 0.5, baseRad * 0.84, baseRad * 0.32, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Luminous muted underglow aura
        ctx.save();
        const foeAura = ctx.createRadialGradient(fx, fy, baseRad * 0.32, fx, fy, baseRad * 1.6);
        foeAura.addColorStop(
          0,
          f.isCommander
            ? "rgba(164, 114, 218, 0.38)"
            : f.archetype === "interceptor"
              ? "rgba(139, 92, 246, 0.34)"
              : "rgba(222, 102, 130, 0.32)"
        );
        foeAura.addColorStop(1, "rgba(222, 102, 130, 0)");
        ctx.fillStyle = foeAura;
        ctx.beginPath();
        ctx.arc(fx, fy, baseRad * 1.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Telegraph ring + pattern-accurate sightlines / Nova Ring aura before firing
        if (f.chargeTimer > 0) {
          const chargeMax = f.chargeMax || (f.isCommander ? 0.46 : 0.42);
          const pct = Math.max(0, Math.min(1, f.chargeTimer / chargeMax));
          const build = 1 - pct;
          const isWave3Plus = (S.blasterWaveIndex || 0) >= 2;
          const pat = f.isCommander ? f.nextBossPattern || 0 : 0;

          ctx.save();
          if (f.isCommander && pat === 1) {
            // Pattern 1 Nova Ring Telegraph: pulsing segmented hex/radial aura + perimeter buildup nodes
            const count = isWave3Plus ? 8 : 6;
            const phase = f.spiralPhase || 0;
            const auraR = baseRad * (1.28 + build * 0.42);
            ctx.strokeStyle = "rgba(244, 182, 61, 0.72)";
            ctx.lineWidth = 2.2;
            ctx.setLineDash([5, 4]);
            ctx.beginPath();
            ctx.arc(fx, fy, auraR, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            for (let k = 0; k < count; k++) {
              const na = phase + (k * Math.PI * 2) / count;
              const nx = fx + Math.cos(na) * auraR;
              const ny = fy + Math.sin(na) * auraR;
              ctx.fillStyle = "#F4B63D";
              ctx.beginPath();
              ctx.arc(nx, ny, 2.2 + build * 2.4, 0, Math.PI * 2);
              ctx.fill();
            }
          } else {
            const aimToShip = Math.atan2(S.ship.y - f.y, S.ship.x - f.x);
            let lineAngles = [aimToShip];
            if (f.isCommander) {
              if (pat === 2 && isWave3Plus) {
                lineAngles = [aimToShip - 0.12, aimToShip + 0.12];
              } else {
                const offs = isWave3Plus ? [-0.46, -0.23, 0, 0.23, 0.46] : [-0.28, 0, 0.28];
                lineAngles = offs.map(o => aimToShip + o);
              }
            }
            ctx.strokeStyle = f.isCommander ? "rgba(244, 182, 61, 0.48)" : "rgba(232, 128, 108, 0.48)";
            ctx.lineWidth = 1.5;
            ctx.setLineDash([4, 4]);
            for (const la of lineAngles) {
              ctx.beginPath();
              ctx.moveTo(fx + Math.cos(la) * baseRad, fy + Math.sin(la) * baseRad);
              ctx.lineTo(fx + Math.cos(la) * tile * 1.65, fy + Math.sin(la) * tile * 1.65);
              ctx.stroke();
            }
            ctx.setLineDash([]);

            ctx.strokeStyle = f.isCommander ? "#F4B63D" : "#E27C6B";
            ctx.lineWidth = 2.5;
            ctx.globalAlpha = 0.9;
            ctx.beginPath();
            ctx.arc(fx, fy, baseRad + tile * 0.28 * pct, 0, Math.PI * 2);
            ctx.stroke();

            const orbX = fx + Math.cos(aimToShip) * (baseRad * 0.95);
            const orbY = fy + Math.sin(aimToShip) * (baseRad * 0.95);
            ctx.fillStyle = f.isCommander ? "#F472B6" : "#F4A498";
            ctx.beginPath();
            ctx.arc(orbX, orbY, 2.5 + build * 3.8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = "#FFF8F6";
            ctx.beginPath();
            ctx.arc(orbX, orbY, 1.2 + build * 1.8, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        // Render 1 of 3 Sculpted 2.5D Enemy Ship Classes (Saucer, Interceptor, Boss Cruiser — zero emojis!)
        if (f.isCommander || f.archetype === "cruiser") {
          drawBossCruiser25D(ctx, fx, fy, baseRad, tile, f, ts);
        } else if (f.archetype === "interceptor") {
          drawInterceptorDrone25D(ctx, fx, fy, baseRad, f, ts);
        } else {
          drawAlienSaucer25D(ctx, fx, fy, baseRad, f, ts, idx);
        }

        // Bright white overlay flash on hit
        if (f.flash > 0) {
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.62)";
          ctx.beginPath();
          ctx.arc(fx, fy, baseRad * 1.14, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Mini HP pips when damaged or Commander Cruiser
        if (f.hp < f.maxHp || f.isCommander) {
          const pipW = f.maxHp >= 5 ? 5.2 : 6;
          const gap = 2.6;
          const totalW = f.maxHp * pipW + (f.maxHp - 1) * gap;
          const startX = fx - totalW / 2;
          const crestH = Math.max(5, tile * 0.12);
          const barY = Math.max(4, fy - baseRad - (f.isCommander ? Math.max(19, Math.round(crestH * 1.65 + 11)) : 10));
          ctx.save();
          ctx.fillStyle = "rgba(22, 18, 48, 0.78)";
          ctx.beginPath();
          ctx.roundRect(startX - 2.5, barY - 2, totalW + 5, 7.8, 3.5);
          ctx.fill();
          for (let i = 0; i < f.maxHp; i++) {
            ctx.fillStyle = i < f.hp ? (f.isCommander ? "#F4CC62" : "#74CF9E") : "rgba(255, 255, 255, 0.24)";
            ctx.fillRect(startX + i * (pipW + gap), barY, pipW, 3.8);
          }
          ctx.restore();
        }
      });

      // Subtle aim-assist lock-on corner reticle around the UFO inside the player's aim cone
      if (!S.paused && !S.finished && S.foesRemaining > 0 && S.ship) {
        const aimAngNow = Math.atan2(S.ship.faceY, S.ship.faceX);
        const locked = findAimAssistTarget(S, api, aimAngNow).target;
        if (locked) {
          const lIdx = S.blasterFoes.indexOf(locked);
          const lBob = Math.sin(ts / 250 + Math.max(0, lIdx) * 1.7) * 2.2;
          const lx = offX + (locked.x + (locked.recoilX || 0)) * tile;
          const ly = offY + (locked.y + (locked.recoilY || 0)) * tile + lBob;
          const pad = tile * (locked.isCommander ? 0.54 : 0.46) + Math.sin(ts / 160) * 1.5;
          const arm = Math.max(5, tile * 0.16);
          ctx.save();
          // Subtle dashed lock-on sightline from ship to locked UFO so keyboard/D-pad players know a shot will connect
          const shipPx = offX + S.ship.x * tile;
          const shipPy = offY + S.ship.y * tile + Math.sin(ts / 260) * 1.8;
          const ldx = lx - shipPx;
          const ldy = ly - shipPy;
          const ldist = Math.hypot(ldx, ldy);
          if (ldist > tile * 0.9) {
            const ux = ldx / ldist;
            const uy = ldy / ldist;
            ctx.save();
            ctx.strokeStyle = isLightArena
              ? S.ship.spreadTimer > 0
                ? "rgba(186, 118, 22, 0.30)"
                : "rgba(32, 118, 152, 0.28)"
              : S.ship.spreadTimer > 0
                ? "rgba(234, 185, 92, 0.28)"
                : "rgba(118, 212, 230, 0.26)";
            ctx.lineWidth = 1.6;
            ctx.setLineDash([5, 6]);
            ctx.lineDashOffset = -(ts / 36);
            ctx.beginPath();
            ctx.moveTo(shipPx + ux * tile * 0.56, shipPy + uy * tile * 0.56);
            ctx.lineTo(lx - ux * (pad + 2), ly - uy * (pad + 2));
            ctx.stroke();
            ctx.restore();
          }

          ctx.strokeStyle = isLightArena
            ? S.ship.spreadTimer > 0
              ? "rgba(186, 118, 22, 0.90)"
              : "rgba(32, 118, 152, 0.88)"
            : S.ship.spreadTimer > 0
              ? "rgba(234, 185, 92, 0.72)"
              : "rgba(118, 212, 230, 0.72)";
          ctx.lineWidth = isLightArena ? 2.4 : 2;
          ctx.lineCap = "round";
          const corners = [
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1]
          ];
          for (const [cx, cy] of corners) {
            ctx.beginPath();
            ctx.moveTo(lx + cx * pad, ly + cy * (pad - arm));
            ctx.lineTo(lx + cx * pad, ly + cy * pad);
            ctx.lineTo(lx + cx * (pad - arm), ly + cy * pad);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Player projectiles: glossy water/splash droplets for splash themes, or luminous energy bolts for space/arcade
      S.bullets.forEach(b => {
        const bx = offX + b.x * tile;
        const by = offY + b.y * tile;
        const ang = Math.atan2(b.vy, b.vx);
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang);
        if (splashMode) {
          const dropCol = b.powered ? "#E5A436" : "#349CD0";
          const glowCol = b.powered ? "rgba(229, 164, 54, 0.34)" : "rgba(52, 156, 208, 0.32)";
          // Soft trailing splash droplets
          ctx.fillStyle = glowCol;
          ctx.beginPath();
          ctx.arc(-12, 0, 3.2, 0, Math.PI * 2);
          ctx.arc(-18, 1.5, 2.0, 0, Math.PI * 2);
          ctx.fill();
          // Glossy aerodynamic water-balloon teardrop
          ctx.fillStyle = dropCol;
          ctx.strokeStyle = "rgba(24, 52, 76, 0.52)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(9, 0);
          ctx.quadraticCurveTo(3, -6.4, -6, -4.4);
          ctx.quadraticCurveTo(-11, 0, -6, 4.4);
          ctx.quadraticCurveTo(3, 6.4, 9, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          // Crisp specular droplet shine
          ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
          ctx.beginPath();
          ctx.ellipse(1.5, -2.0, 3.2, 1.4, -0.25, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const isElectricGold = Boolean(b.comboBoost);
          const boltGlow = isElectricGold
            ? "rgba(250, 204, 21, 0.46)"
            : b.powered
              ? "rgba(234, 185, 92, 0.42)"
              : "rgba(118, 212, 230, 0.40)";
          const tailGrad = ctx.createLinearGradient(-22, 0, -4, 0);
          tailGrad.addColorStop(0, "rgba(255, 255, 255, 0)");
          tailGrad.addColorStop(1, boltGlow);
          ctx.fillStyle = tailGrad;
          ctx.beginPath();
          ctx.moveTo(-22, 0);
          ctx.lineTo(-4, -3.6);
          ctx.lineTo(-4, 3.6);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = boltGlow;
          ctx.beginPath();
          ctx.roundRect(-11, -5.5, 22, 11, 5.5);
          ctx.fill();
          ctx.fillStyle = isElectricGold ? "#FACC15" : b.powered ? "#EAB95C" : isLightArena ? "#2E9AC2" : "#5BC4DB";
          ctx.strokeStyle = isLightArena ? "rgba(22, 32, 56, 0.50)" : "rgba(22, 32, 56, 0.32)";
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(-8, -3, 16, 6, 3);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isElectricGold ? "#FEF9C3" : "#FFFFFF";
          ctx.beginPath();
          ctx.roundRect(-3.5, -1.3, 8, 2.6, 1.3);
          ctx.fill();
        }
        ctx.restore();
      });

      // Dodgeable enemy shots (glossy berry splash blobs, magenta-gold Nova Ring orbs, or glowing plasma orbs)
      S.foeBullets.forEach(b => {
        const bx = offX + b.x * tile;
        const by = offY + b.y * tile;
        const ang = Math.atan2(b.vy, b.vx);
        const pulse = 1 + Math.sin(ts / 90 + b.x) * 0.14;
        ctx.save();
        ctx.translate(bx, by);
        ctx.rotate(ang);
        if (splashMode) {
          ctx.fillStyle = b.isCommander ? "rgba(182, 74, 134, 0.28)" : "rgba(218, 76, 108, 0.28)";
          ctx.beginPath();
          ctx.arc(-10, 0, 3.0, 0, Math.PI * 2);
          ctx.arc(0, 0, 8.2 * pulse, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = b.novaOrb ? "#EAB308" : b.isCommander ? "#B84B86" : "#D9526D";
          ctx.strokeStyle = "rgba(38, 16, 36, 0.56)";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(7.5, 0);
          ctx.quadraticCurveTo(2, -6.2, -5.5, -4.4);
          ctx.quadraticCurveTo(-9.5, 0, -5.5, 4.4);
          ctx.quadraticCurveTo(2, 6.2, 7.5, 0);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = "rgba(255, 246, 250, 0.9)";
          ctx.beginPath();
          ctx.ellipse(1.2, -1.8, 2.7, 1.3, -0.25, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const orbOuter = b.novaOrb
            ? "rgba(244, 182, 61, 0.36)"
            : b.isCommander
              ? "rgba(197, 92, 150, 0.32)"
              : "rgba(223, 107, 127, 0.30)";
          const orbBody = b.novaOrb ? "#EC4899" : b.isCommander ? "#C55C96" : "#DF6B7F";
          const tailGrad = ctx.createLinearGradient(-15, 0, -2, 0);
          tailGrad.addColorStop(0, "rgba(223, 107, 127, 0)");
          tailGrad.addColorStop(1, b.novaOrb ? "rgba(244, 182, 61, 0.55)" : b.isCommander ? "rgba(197, 92, 150, 0.50)" : "rgba(223, 107, 127, 0.48)");
          ctx.fillStyle = tailGrad;
          ctx.beginPath();
          ctx.moveTo(-15, 0);
          ctx.lineTo(-2, -4.2);
          ctx.lineTo(-2, 4.2);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = orbOuter;
          ctx.beginPath();
          ctx.arc(0, 0, 8.6 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = orbBody;
          ctx.strokeStyle = b.novaOrb ? "#FDE047" : "rgba(18, 14, 38, 0.48)";
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, 5.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = b.novaOrb ? "#FEF9C3" : "#FFF4F6";
          ctx.beginPath();
          ctx.arc(0, 0, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      });

      // Space impact sparks & UFO defeat debris shards
      (S.blasterSparks || []).forEach(sp => {
        const t = Math.max(0, sp.life / sp.maxLife);
        ctx.save();
        ctx.globalAlpha = t * 0.9;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(offX + sp.x * tile, offY + sp.y * tile, sp.size * (0.4 + t * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // Tactile tap-to-aim reticle pings
      (S.blasterAimPings || []).forEach(p => {
        const t = 1 - p.life / p.maxLife;
        const px = offX + p.x * tile;
        const py = offY + p.y * tile;
        const rad = tile * (0.14 + t * 0.3);
        ctx.save();
        ctx.strokeStyle = isLightArena ? "#2684AE" : "#8ADCEB";
        ctx.lineWidth = (isLightArena ? 2.2 : 1.8) * (1 - t * 0.5);
        ctx.globalAlpha = (1 - t) * (isLightArena ? 0.82 : 0.72);
        ctx.beginPath();
        ctx.arc(px, py, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Hit shockwave rings
      (S.blasterHitRings || []).forEach(r => {
        const t = 1 - r.life / r.maxLife;
        const rad = (r.r + (r.maxR - r.r) * t) * tile;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.lineWidth = 3 * (1 - t);
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.beginPath();
        ctx.arc(offX + r.x * tile, offY + r.y * tile, rad, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      });

      // Phase Dash fading cyan-violet starfighter afterimage ghosts
      const customHero = hasCustomHeroImage(S);
      (S.blasterDashGhosts || []).forEach(g => {
        const gt = Math.max(0, g.life / g.maxLife);
        const gx = offX + g.x * tile;
        const gy = offY + g.y * tile;
        const ghostShip = {
          faceX: Math.cos(g.ang || 0),
          faceY: Math.sin(g.ang || 0),
          bankVisual: S.ship?.bankVisual || 0,
          phaseDashTimer: 0.1
        };
        drawStarfighter25D(ctx, gx, gy, tile, ghostShip, isLightArena, splashMode, ts, gt * 0.46);
      });

      // Player ship (custom kid doodle via api.drawHero when hasCustomHeroImage(S), else Procedural 2.5D Starfighter!)
      const ship = S.ship;
      const shipBob = Math.sin(ts / 260) * 1.8;
      const recoilOffset = (ship.recoil || 0) * tile * 0.42;
      const sx = offX + ship.x * tile - ship.faceX * recoilOffset;
      const sy = offY + ship.y * tile - ship.faceY * recoilOffset + shipBob;
      const aimAng = Math.atan2(ship.faceY, ship.faceX);

      // Soft 2.5D floating drop shadow beneath ship
      ctx.save();
      ctx.fillStyle = isLightArena ? "rgba(28, 42, 36, 0.24)" : "rgba(6, 5, 18, 0.42)";
      ctx.beginPath();
      ctx.ellipse(sx + 2.5, sy + tile * 0.38 - shipBob * 0.5, tile * 0.3, tile * 0.12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Mint/emerald Warp-Gate guide chevron once all foes are defeated
      if (S.foesRemaining === 0 && S.finishPos) {
        const gdx = S.finishPos.x + 0.5 - ship.x;
        const gdy = S.finishPos.y + 0.5 - ship.y;
        if (Math.hypot(gdx, gdy) > 1.3) {
          const gAng = Math.atan2(gdy, gdx);
          const bob = Math.sin(ts / 150) * 3;
          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(gAng);
          ctx.fillStyle = isLightArena ? "#2E9A6A" : "#6CCBA2";
          ctx.beginPath();
          ctx.moveTo(tile * 0.68 + bob, 0);
          ctx.lineTo(tile * 0.52 + bob, -tile * 0.13);
          ctx.lineTo(tile * 0.52 + bob, tile * 0.13);
          ctx.closePath();
          ctx.fill();
          if (isLightArena) {
            ctx.strokeStyle = "rgba(18, 42, 32, 0.60)";
            ctx.lineWidth = 1.3;
            ctx.lineJoin = "round";
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Soft translucent respawn / Phase-Dash shield bubble
      if (ship.invuln > 0 || ship.phaseDashTimer > 0) {
        const isDash = ship.phaseDashTimer > 0;
        const shieldAlpha = isDash
          ? 0.68
          : Math.min(1, ship.invuln / 0.5) * (0.34 + 0.14 * Math.sin(ts / 85));
        ctx.save();
        ctx.fillStyle = isDash
          ? `rgba(192, 132, 252, ${(shieldAlpha * 0.36).toFixed(3)})`
          : `rgba(138, 220, 235, ${(shieldAlpha * 0.45).toFixed(3)})`;
        ctx.strokeStyle = isDash
          ? `rgba(125, 211, 252, ${shieldAlpha.toFixed(3)})`
          : `rgba(158, 228, 242, ${shieldAlpha.toFixed(3)})`;
        ctx.lineWidth = isDash ? 2.4 : 2;
        ctx.beginPath();
        ctx.arc(sx, sy, tile * (isDash ? 0.52 : 0.54), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Subtle Phase Dash recharge arc around ship when on cooldown
      if (ship.phaseDashCd > 0 && ship.phaseDashTimer <= 0) {
        const cdPct = 1 - ship.phaseDashCd / PHASE_DASH_COOLDOWN;
        ctx.save();
        ctx.strokeStyle = isLightArena ? "rgba(56, 189, 248, 0.55)" : "rgba(168, 85, 247, 0.52)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sx, sy, tile * 0.49, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, cdPct)));
        ctx.stroke();
        ctx.restore();
      }

      if (ship.phaseDashTimer > 0 || ship.invuln <= 0 || Math.floor(ship.invuln * 12) % 2 === 0) {
        // Active power-up duration ring + orbiting energy sparks (pulses gently under 1.8s remaining)
        if (ship.spreadTimer > 0 || ship.rapidTimer > 0) {
          const rem = ship.spreadTimer > 0 ? ship.spreadTimer : ship.rapidTimer;
          const pct = ship.spreadTimer > 0 ? ship.spreadTimer / 8.0 : ship.rapidTimer / 6.0;
          const ringCol = isLightArena
            ? ship.spreadTimer > 0
              ? "#2B8EB8"
              : "#D18A1C"
            : ship.spreadTimer > 0
              ? "#76D4E6"
              : "#EAB95C";
          const lowPulse = rem < 1.8 ? 0.45 + 0.55 * Math.abs(Math.sin(ts / 95)) : 1;
          ctx.save();
          ctx.globalAlpha = lowPulse;
          ctx.strokeStyle = ringCol;
          ctx.lineWidth = 3.2;
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.44, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, pct)));
          ctx.stroke();

          for (let k = 0; k < 2; k++) {
            const oa = ts / 240 + k * Math.PI;
            ctx.fillStyle = isLightArena ? ringCol : "#FFFFFF";
            ctx.beginPath();
            ctx.arc(sx + Math.cos(oa) * tile * 0.48, sy + Math.sin(oa) * tile * 0.48, 2.5, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        }

        if (customHero) {
          // Custom kid hero doodle cutout: preserve thruster plume, accent ring, aim chevron & gentle upright tilt
          if (ship.moving) {
            const flicker = 0.82 + Math.sin(ts / 45) * 0.24;
            ctx.save();
            ctx.translate(sx, sy);
            ctx.rotate(aimAng + Math.PI);
            ctx.fillStyle = ship.spreadTimer > 0 ? "rgba(118, 212, 230, 0.78)" : "rgba(234, 185, 92, 0.82)";
            ctx.beginPath();
            ctx.moveTo(tile * 0.3, -tile * 0.12);
            ctx.lineTo(tile * (0.58 * flicker), 0);
            ctx.lineTo(tile * 0.3, tile * 0.12);
            ctx.closePath();
            ctx.fill();
            ctx.restore();
          }

          const accentCol = isLightArena
            ? ship.spreadTimer > 0
              ? "#2A8BB4"
              : ship.rapidTimer > 0
                ? "#D18A1C"
                : "#2D85AA"
            : ship.spreadTimer > 0
              ? "#76D4E6"
              : ship.rapidTimer > 0
                ? "#EAB95C"
                : "#78CFE0";
          ctx.save();
          ctx.strokeStyle = accentCol;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.39, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();

          ctx.save();
          ctx.translate(sx, sy);
          ctx.rotate(aimAng);
          ctx.fillStyle = isLightArena ? "#2684AE" : "#8ADCEB";
          ctx.beginPath();
          ctx.moveTo(tile * 0.54, 0);
          ctx.lineTo(tile * 0.37, -tile * 0.12);
          ctx.lineTo(tile * 0.37, tile * 0.12);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          const gentleTilt = Math.max(-0.22, Math.min(0.22, ship.faceX * 0.18));
          api.drawHero(sx, sy, tile * 0.54, gentleTilt);
        } else {
          // Procedural 2.5D Vector Starfighter aligned directly to aimAng (zero OS emojis!)
          drawStarfighter25D(ctx, sx, sy, tile, ship, isLightArena, splashMode, ts, 0);
        }

        if (ship.hitFlash > 0) {
          ctx.save();
          ctx.fillStyle = "rgba(255, 255, 255, 0.65)";
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    },

    drawOverlay(S, api, ctx, layout) {
      if (S.canvas?.id === "lensCanvas") return;
      const { tile, offX, offY } = layout;
      const cols = S.playGrid[0]?.length || 12;
      const ship = S.ship;
      if (!ship) return;

      const totalWaves = (S.blasterWavePlan || []).length;
      const waveNum = totalWaves > 0 ? Math.min(totalWaves, (S.blasterWaveIndex || 0) + 1) : 0;
      const spaceMode = isSpaceThemed(S);
      const compact = S.canvas.width < 460;
      const label =
        totalWaves === 0
          ? spaceMode
            ? "SECTOR CLEAR • ENTER GATE"
            : "ALL CLEAR • REACH GOAL"
          : S.foesRemaining > 0
            ? compact
              ? `W${waveNum}/${totalWaves} • ${S.foesRemaining} LEFT`
              : `WAVE ${waveNum}/${totalWaves}  •  ${S.foesRemaining} LEFT`
            : spaceMode
              ? "ALL CLEAR • ENTER GATE"
              : "ALL CLEAR • REACH GOAL";

      ctx.save();
      const hudFont = compact
        ? "700 10.5px 'Plus Jakarta Sans', 'DM Sans', sans-serif"
        : "700 11.5px 'Plus Jakarta Sans', 'DM Sans', sans-serif";
      ctx.font = hudFont;
      const textW = ctx.measureText(label).width;
      const pillW = Math.round(textW + (compact ? 26 : 32));
      const pillH = 24;

      // Score & Hit/Kill Combo Multiplier Pill ("1,450 PTS" + glowing "x3 COMBO" badge with drain bar)
      const scoreVal = Math.max(0, Math.round(S.blasterScore || 0));
      const comboVal = Math.max(1, S.blasterCombo || 1);
      const scoreText = `${scoreVal.toLocaleString("en-US")} PTS`;
      const comboText = comboVal >= 2 ? `x${comboVal}${compact ? "" : " COMBO"}` : "";
      const scoreTextW = ctx.measureText(scoreText).width;
      const comboBadgeW = comboText ? Math.round(ctx.measureText(comboText).width + 14) : 0;
      const scorePillW = Math.round(scoreTextW + 18 + (comboBadgeW ? comboBadgeW + 6 : 0));

      const hasPower = ship.spreadTimer > 0 || ship.rapidTimer > 0;
      let pText = "";
      let pw = 0;
      if (hasPower) {
        const both = ship.spreadTimer > 0 && ship.rapidTimer > 0;
        const spreadLbl = isSplashThemed(S) ? "3x SPLASH" : spaceMode ? "3x LASER" : "3x BLAST";
        pText = both
          ? `3x RAPID ${Math.ceil(Math.max(ship.spreadTimer, ship.rapidTimer))}s`
          : ship.spreadTimer > 0
            ? `${spreadLbl} ${Math.ceil(ship.spreadTimer)}s`
            : `RAPID ${Math.ceil(ship.rapidTimer)}s`;
        pw = Math.round(ctx.measureText(pText).width + 18);
      }

      const gap = 6;
      const rowWithScoreW = pillW + gap + scorePillW;
      const fullRowW = rowWithScoreW + (hasPower ? gap + pw : 0);
      const fitsAllThree = fullRowW <= S.canvas.width - 16;
      const fitsWaveAndScore = rowWithScoreW <= S.canvas.width - 16;
      const topRowW = fitsAllThree ? fullRowW : fitsWaveAndScore ? rowWithScoreW : pillW;

      const arenaCenterX = offX + (cols * tile) / 2;
      const px = Math.max(8, Math.min(S.canvas.width - topRowW - 8, Math.round(arenaCenterX - topRowW / 2)));
      let hasTopWall = true;
      for (let x = 0; x < cols; x++) {
        if (S.playGrid[0]?.[x] !== "#") {
          hasTopWall = false;
          break;
        }
      }
      const arenaTopY = offY + (hasTopWall && S.playGrid.length > 2 ? tile : 0);
      const inStage = typeof document !== "undefined" && Boolean(document.body?.classList?.contains("is-stage-mode"));
      const minTopY = inStage && S.canvas.width < 500 && arenaTopY >= pillH + 56 ? 56 : 8;
      const py = arenaTopY >= pillH + 16 ? Math.max(minTopY, Math.round(arenaTopY - pillH - 8)) : minTopY;

      // 1. Wave Status Pill
      ctx.fillStyle = S.foesRemaining > 0 ? "rgba(22, 18, 48, 0.86)" : "rgba(38, 122, 92, 0.90)";
      ctx.strokeStyle = S.foesRemaining > 0 ? "rgba(154, 140, 218, 0.42)" : "rgba(148, 226, 194, 0.52)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.roundRect(px, py, pillW, pillH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = S.foesRemaining > 0 ? "#E0788A" : "#B8EED4";
      ctx.beginPath();
      ctx.arc(px + (compact ? 11 : 13), py + pillH / 2, 3.8, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = "#FFFFFF";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, px + (compact ? 19 : 22), py + pillH / 2 + 0.5);

      // 2. Score & Combo Multiplier Pill
      const spx = fitsWaveAndScore ? px + pillW + gap : Math.max(8, Math.round(arenaCenterX - scorePillW / 2));
      const spy = fitsWaveAndScore ? py : py + pillH + 4;
      ctx.fillStyle = "rgba(18, 24, 48, 0.88)";
      ctx.strokeStyle = comboVal >= 2 ? "rgba(250, 204, 21, 0.68)" : "rgba(125, 211, 252, 0.38)";
      ctx.lineWidth = 1.35;
      ctx.beginPath();
      ctx.roundRect(spx, spy, scorePillW, pillH, 12);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = "#F8FAFC";
      ctx.font = hudFont;
      ctx.fillText(scoreText, spx + 9, spy + pillH / 2 + 0.5);

      if (comboVal >= 2) {
        const cbx = spx + scorePillW - comboBadgeW - 4;
        const cby = spy + 3;
        const cbh = pillH - 6;
        const comboCol = comboVal >= 4 ? "#F59E0B" : comboVal === 3 ? "#EC4899" : "#0284C7";
        ctx.fillStyle = comboCol;
        ctx.beginPath();
        ctx.roundRect(cbx, cby, comboBadgeW, cbh, 9);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.fillText(comboText, cbx + comboBadgeW / 2, spy + pillH / 2 + 0.5);
        ctx.textAlign = "left";

        // Draining combo timer bar tucked neatly along bottom edge of combo badge
        const timerPct = Math.max(0, Math.min(1, (S.blasterComboTimer || 0) / COMBO_DURATION));
        ctx.fillStyle = "rgba(255, 255, 255, 0.88)";
        ctx.beginPath();
        ctx.roundRect(cbx + 4, cby + cbh - 2.5, Math.max(2, (comboBadgeW - 8) * timerPct), 1.8, 1);
        ctx.fill();
      }

      // 3. Active Power-up Pill
      if (hasPower) {
        const both = ship.spreadTimer > 0 && ship.rapidTimer > 0;
        const ppx = fitsAllThree ? px + pillW + gap + scorePillW + gap : Math.max(8, Math.round(arenaCenterX - pw / 2));
        const ppy = fitsAllThree ? py : py >= pillH + 14 ? py - pillH - 4 : spy + pillH + 4;
        ctx.fillStyle = both
          ? "rgba(110, 74, 178, 0.94)"
          : ship.spreadTimer > 0
            ? "rgba(62, 142, 180, 0.94)"
            : "rgba(204, 148, 48, 0.94)";
        ctx.beginPath();
        ctx.roundRect(ppx, ppy, pw, pillH, 12);
        ctx.fill();
        ctx.fillStyle = "#FFFFFF";
        ctx.fillText(pText, ppx + 9, ppy + pillH / 2 + 0.5);
      }
      ctx.restore();

      // Animated wave-start banner positioned neatly below the arena frame so it never obscures center UFOs
      if (!S.paused && S.blasterWaveBanner && S.blasterWaveBanner.timer > 0) {
        const compact = S.canvas.width < 460;
        const alpha = Math.min(1, S.blasterWaveBanner.timer * 1.45);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.font = compact
          ? "800 14.5px 'Plus Jakarta Sans', 'DM Sans', sans-serif"
          : "800 18px 'Plus Jakarta Sans', 'DM Sans', sans-serif";
        const tw = ctx.measureText(S.blasterWaveBanner.text).width;
        const hasSub = Boolean(S.blasterWaveBanner.sub);
        const bw = Math.min(S.canvas.width - 36, Math.max(tw + (compact ? 28 : 38), hasSub ? (compact ? 162 : 196) : 0));
        const bh = hasSub ? (compact ? 44 : 50) : compact ? 30 : 34;
        const bx = Math.round((S.canvas.width - bw) / 2);
        let hasBottomWall = true;
        const rows = S.playGrid.length || 1;
        for (let x = 0; x < cols; x++) {
          if (S.playGrid[rows - 1]?.[x] !== "#") {
            hasBottomWall = false;
            break;
          }
        }
        const arenaBottomY = offY + (rows - (hasBottomWall && rows > 2 ? 1 : 0)) * tile;
        const spaceBelow = S.canvas.height - arenaBottomY;
        const by =
          spaceBelow >= bh + 18
            ? Math.min(S.canvas.height - bh - 10, Math.round(arenaBottomY + Math.min(16, (spaceBelow - bh) * 0.35)))
            : Math.max(py + pillH + 10, Math.round(arenaBottomY - bh - 10));
        ctx.fillStyle = "rgba(24, 19, 50, 0.88)";
        ctx.beginPath();
        ctx.roundRect(bx, by, bw, bh, bh / 2);
        ctx.fill();
        ctx.strokeStyle = "#EAB95C";
        ctx.lineWidth = 1.8;
        ctx.stroke();
        ctx.fillStyle = "#FFFFFF";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(S.blasterWaveBanner.text, S.canvas.width / 2, by + (hasSub ? (compact ? 16 : 18) : bh / 2 + 0.5));
        if (hasSub) {
          ctx.font = compact ? "700 10.5px 'DM Sans', sans-serif" : "700 11.5px 'DM Sans', sans-serif";
          ctx.fillStyle = "#F4D47C";
          ctx.fillText(S.blasterWaveBanner.sub, S.canvas.width / 2, by + (compact ? 31 : 35));
        }
        ctx.restore();
      }
    }
  };
})(window);
