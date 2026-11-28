/**
 * Lazy-loaded 3D storybook diorama background exposed as window.SketchScene3D.
 * Renders generated backdrop art on a gently curved full-bleed cyclorama with
 * layered paper-doodle cutouts, soft drifting particles, and pointer/tilt parallax.
 * Adapts to light pastel vs. dark nocturnal themes, handles viewport rotation,
 * guards against WebGL context loss, and fails soft to a flat image/gradient.
 */
(function (global) {
  const VENDOR_THREE_URL = "/vendor/three.module.min.js";

  let threePromise = null;
  let sharedRenderer = null;
  let sharedRendererMobile = null;
  let webglChecked = false;
  let webglAvailable = true;
  let active = null;
  let pendingMount = null;
  let mountSeq = 0;

  function loadThree() {
    if (!threePromise) {
      threePromise = import(VENDOR_THREE_URL).catch(() => {
        threePromise = null;
        return null;
      });
    }
    return threePromise;
  }

  function acquireSharedRenderer(THREE, mobile) {
    if (sharedRenderer && sharedRendererMobile === mobile) {
      const gl = sharedRenderer.getContext?.();
      if (gl && !gl.isContextLost?.()) {
        return sharedRenderer;
      }
      try {
        sharedRenderer.dispose();
      } catch {
        // Ignore disposal errors
      }
      sharedRenderer = null;
    } else if (sharedRenderer) {
      try {
        sharedRenderer.dispose();
      } catch {
        // Ignore disposal errors
      }
      sharedRenderer = null;
    }

    const renderer = new THREE.WebGLRenderer({
      antialias: !mobile,
      alpha: true,
      powerPreference: "low-power"
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.cssText =
      "display:block;width:100%;height:100%;pointer-events:none;";
    sharedRenderer = renderer;
    sharedRendererMobile = mobile;
    return renderer;
  }

  function discardSharedRenderer(renderer) {
    if (sharedRenderer === renderer) {
      sharedRenderer = null;
      sharedRendererMobile = null;
    }
    try {
      renderer?.dispose?.();
    } catch {
      // Ignore disposal errors
    }
  }

  function parseHexRgb(hex) {
    if (typeof hex !== "string") return null;
    const s = hex.trim().replace(/^#/, "");
    if (s.length === 3 && /^[0-9a-fA-F]{3}$/.test(s)) {
      return [
        parseInt(s[0] + s[0], 16),
        parseInt(s[1] + s[1], 16),
        parseInt(s[2] + s[2], 16)
      ];
    }
    if (s.length >= 6 && /^[0-9a-fA-F]{6}/.test(s)) {
      return [
        parseInt(s.slice(0, 2), 16),
        parseInt(s.slice(2, 4), 16),
        parseInt(s.slice(4, 6), 16)
      ];
    }
    return null;
  }

  function getLuminance(hex) {
    const rgb = parseHexRgb(hex);
    if (!rgb) return 0.85;
    return (0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2]) / 255;
  }

  function isDarkPalette(palette) {
    return getLuminance(palette?.bg) < 0.36;
  }

  function rgbToHsl(r, g, b) {
    const rn = r / 255;
    const gn = g / 255;
    const bn = b / 255;
    const max = Math.max(rn, gn, bn);
    const min = Math.min(rn, gn, bn);
    const l = (max + min) / 2;
    const d = max - min;
    if (d === 0) return { h: 0, s: 0, l };
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    let h = 0;
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) * 60;
    else if (max === gn) h = ((bn - rn) / d + 2) * 60;
    else h = ((rn - gn) / d + 4) * 60;
    return { h, s, l };
  }

  function inferWorldMood(palette, theme = "", gameMode = "") {
    const t = String(theme || "").toLowerCase().trim();
    const gm = String(gameMode || "").toLowerCase().trim();
    if (t === "space" || t === "galaxy" || t === "nebula" || t === "cosmic" || t === "astro" || gm === "blaster") {
      return "space";
    }
    if (t === "lantern" || t === "noir" || t === "detective" || t === "mystery" || t === "spooky" || t === "haunted" || t === "midnight") {
      return "lantern";
    }
    if (t === "ocean" || t === "coastal" || t === "underwater" || t === "sea" || t === "reef" || t === "coral" || t === "beach" || t === "lagoon") {
      return "ocean";
    }
    if (t === "moss" || t === "jungle" || t === "forest" || t === "meadow" || t === "garden" || t === "orchard" || t === "park" || t === "farm") {
      return "nature";
    }
    if (t === "terracotta" || t === "lava" || t === "desert" || t === "sunset" || t === "volcano" || t === "volcanic" || t === "magma" || t === "canyon" || t === "autumn") {
      return "warm";
    }
    if (t === "snow" || t === "winter" || t === "ice" || t === "icy" || t === "frost" || t === "crystal" || t === "candy" || t === "pastel" || t === "castle" || t === "kingdom" || t === "fairy" || t === "magic") {
      return "dreamy";
    }

    const accentRgb = parseHexRgb(palette?.accent);
    const bgRgb = parseHexRgb(palette?.bg);
    const dark = isDarkPalette(palette);
    if (accentRgb) {
      const aHsl = rgbToHsl(accentRgb[0], accentRgb[1], accentRgb[2]);
      const bHsl = bgRgb ? rgbToHsl(bgRgb[0], bgRgb[1], bgRgb[2]) : null;
      if (aHsl.s > 0.16) {
        // Deep cobalt/indigo-blue palettes map to "space" (214-245 deg), while deep sea-blue
        // palettes (172-213 deg) stay "ocean" and lavender/violet dark stages stay "dreamy".
        if (dark && aHsl.h >= 214 && aHsl.h <= 245 && aHsl.s > 0.22 && (!bHsl || (bHsl.h >= 210 && bHsl.h <= 248))) {
          return "space";
        }
        if (dark && aHsl.h >= 24 && aHsl.h <= 56 && aHsl.s > 0.22) return "lantern";
        if (aHsl.h >= 172 && aHsl.h <= 211) return "ocean";
        if (aHsl.h >= 82 && aHsl.h <= 171) return "nature";
        if ((aHsl.h <= 28 || aHsl.h >= 348) && (!bHsl || bHsl.h <= 42 || bHsl.h >= 340)) {
          return "warm";
        }
      }
    }
    return "dreamy";
  }

  function sameImageSource(a, b) {
    if (a === b) return true;
    const sa = resolveImageSource(a);
    const sb = resolveImageSource(b);
    return Boolean(sa && sb && sa === sb);
  }

  function palettesEqual(a, b) {
    if (!a || !b) return false;
    return a.bg === b.bg && a.surface === b.surface && a.accent === b.accent && a.ink === b.ink;
  }

  function normalizePalette(raw) {
    const p = raw && typeof raw === "object" ? raw : {};
    return {
      bg: typeof p.bg === "string" && p.bg ? p.bg : "#ece6f7",
      surface: typeof p.surface === "string" && p.surface ? p.surface : "#dfd6f0",
      accent: typeof p.accent === "string" && p.accent ? p.accent : "#9a86c8",
      ink: typeof p.ink === "string" && p.ink ? p.ink : "#362757"
    };
  }

  function isMobileViewport() {
    try {
      return (
        global.innerWidth <= 768 ||
        Boolean(global.matchMedia && global.matchMedia("(pointer: coarse)").matches)
      );
    } catch {
      return false;
    }
  }

  function prefersReducedMotion() {
    try {
      return Boolean(
        global.matchMedia && global.matchMedia("(prefers-reduced-motion: reduce)").matches
      );
    } catch {
      return false;
    }
  }

  function hasWebGL() {
    if (webglChecked) return webglAvailable;
    webglChecked = true;
    try {
      webglAvailable = Boolean(
        typeof global.WebGL2RenderingContext === "function" ||
          typeof global.WebGLRenderingContext === "function"
      );
      return webglAvailable;
    } catch {
      webglAvailable = false;
      return false;
    }
  }

  function resolveImageSource(image) {
    if (!image) return null;
    if (typeof image === "string") return image;
    if (typeof HTMLImageElement !== "undefined" && image instanceof HTMLImageElement) {
      return image.currentSrc || image.src || null;
    }
    if (typeof HTMLCanvasElement !== "undefined" && image instanceof HTMLCanvasElement) {
      return image;
    }
    return null;
  }

  function makeGradientCanvas(palette) {
    const dark = isDarkPalette(palette);
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 288;
    const ctx = c.getContext("2d");
    const grad = ctx.createLinearGradient(0, 0, 0, c.height);
    grad.addColorStop(0, palette.bg);
    grad.addColorStop(0.58, palette.surface);
    grad.addColorStop(1, palette.bg);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, c.width, c.height);

    const glow = ctx.createRadialGradient(
      c.width * 0.5,
      c.height * 0.45,
      18,
      c.width * 0.5,
      c.height * 0.45,
      c.width * 0.56
    );
    glow.addColorStop(0, dark ? "rgba(255, 244, 214, 0.14)" : "rgba(255, 255, 255, 0.36)");
    glow.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, c.width, c.height);

    // Subtle soft perimeter vignette for diorama depth
    const vig = ctx.createRadialGradient(
      c.width * 0.5,
      c.height * 0.5,
      c.width * 0.3,
      c.width * 0.5,
      c.height * 0.5,
      c.width * 0.72
    );
    vig.addColorStop(0, "rgba(0, 0, 0, 0)");
    vig.addColorStop(1, dark ? "rgba(8, 10, 20, 0.32)" : "rgba(44, 34, 68, 0.09)");
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, c.width, c.height);

    return c;
  }

  function makeParticleSpriteCanvas() {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 64;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
    g.addColorStop(0, "rgba(255, 255, 255, 0.96)");
    g.addColorStop(0.45, "rgba(255, 255, 255, 0.46)");
    g.addColorStop(1, "rgba(255, 255, 255, 0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
    return c;
  }

  /**
   * Reframe a 16:9 peripheral-framed storybook painting into a portrait canvas so phone
   * screens display the painted top/bottom world scenery (arches, mesas, coral, lanterns,
   * clouds, hills) at natural proportions inside the visible viewport instead of zooming
   * into the empty center or clipping outer corners behind camera-sway overscan.
   */
  function buildPortraitBackdropCanvas(imgObj, palette, targetAspect, { overscanInset = false } = {}) {
    try {
      const srcW = imgObj?.naturalWidth || imgObj?.width || 0;
      const srcH = imgObj?.naturalHeight || imgObj?.height || 0;
      if (!srcW || !srcH || srcW <= srcH * 1.1) return null;

      const safeAspect = Math.max(0.42, Math.min(0.85, targetAspect || 0.5));
      const cw = 480;
      const ch = Math.max(560, Math.min(1160, Math.round(cw / safeAspect)));

      const c = document.createElement("canvas");
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext("2d");
      if (!ctx) return null;

      // 1. Base palette vertical wash
      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0, palette.bg);
      grad.addColorStop(0.55, palette.surface);
      grad.addColorStop(1, palette.bg);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      // 2. Soft low-opacity center-cropped wash to unify paper grain & hue
      const coverScale = Math.max(cw / srcW, ch / srcH);
      const ambW = srcW * coverScale;
      const ambH = srcH * coverScale;
      ctx.save();
      ctx.globalAlpha = 0.28;
      ctx.drawImage(imgObj, (cw - ambW) / 2, (ch - ambH) / 2, ambW, ambH);
      ctx.restore();

      const drawFeatheredBand = ({ srcY, srcBandH, destY, destW, destH, fadeEdge }) => {
        const bandH = Math.max(1, destH || Math.round((srcBandH / srcW) * destW));
        const strip = document.createElement("canvas");
        strip.width = cw;
        strip.height = bandH;
        const sctx = strip.getContext("2d");
        if (!sctx) return bandH;
        const dx = Math.round((cw - destW) / 2);
        sctx.drawImage(imgObj, 0, srcY, srcW, srcBandH, dx, 0, destW, bandH);
        sctx.globalCompositeOperation = "destination-in";
        const mask = sctx.createLinearGradient(0, 0, 0, bandH);
        if (fadeEdge === "bottom") {
          mask.addColorStop(0, "rgba(0,0,0,1)");
          mask.addColorStop(0.62, "rgba(0,0,0,0.95)");
          mask.addColorStop(0.86, "rgba(0,0,0,0.36)");
          mask.addColorStop(1, "rgba(0,0,0,0)");
        } else {
          mask.addColorStop(0, "rgba(0,0,0,0)");
          mask.addColorStop(0.14, "rgba(0,0,0,0.36)");
          mask.addColorStop(0.38, "rgba(0,0,0,0.95)");
          mask.addColorStop(1, "rgba(0,0,0,1)");
        }
        sctx.fillStyle = mask;
        sctx.fillRect(0, 0, cw, bandH);
        ctx.drawImage(strip, 0, destY);
        return bandH;
      };

      // Reserve a seam-free clamped-edge margin for WebGL's 1.065x camera-sway overscan so
      // painted top planets/arches and bottom dunes/hills sit 100% inside the phone viewport.
      const padY = overscanInset ? Math.round(ch * 0.036) : 0;
      const destW = cw;
      const bandPresence = 1.24;

      if (padY > 0) {
        // Clamp-stretch the outermost 1px source rows into the overscan safety margin (no mirror seam)
        ctx.drawImage(imgObj, 0, 0, srcW, 1, 0, 0, cw, padY + 1);
        ctx.drawImage(imgObj, 0, Math.max(0, srcH - 1), srcW, 1, 0, ch - padY - 1, cw, padY + 1);
      }

      // 3. Top scenery crown anchored to visible top edge (planets, arches, lanterns, clouds, mesas, coral)
      const topSrcH = Math.round(srcH * 0.72);
      const topDestH = Math.round((topSrcH / srcW) * destW * bandPresence);
      drawFeatheredBand({
        srcY: 0,
        srcBandH: topSrcH,
        destY: padY,
        destW,
        destH: topDestH,
        fadeEdge: "bottom"
      });

      // 4. Bottom foreground scenery anchored to visible bottom edge (dunes, hills, kelp, rug, flowers)
      const botSrcH = Math.round(srcH * 0.72);
      const botDestH = Math.round((botSrcH / srcW) * destW * bandPresence);
      drawFeatheredBand({
        srcY: Math.max(0, srcH - botSrcH),
        srcBandH: botSrcH,
        destY: ch - padY - botDestH,
        destW,
        destH: botDestH,
        fadeEdge: "top"
      });

      return c;
    } catch {
      return null;
    }
  }

  function createPaperShape(THREE, kind) {
    const shape = new THREE.Shape();
    if (kind === "star") {
      const spikes = 5;
      const outer = 0.42;
      const inner = 0.2;
      for (let i = 0; i < spikes * 2; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i / (spikes * 2)) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
    } else if (kind === "cloud") {
      shape.moveTo(-0.55, -0.15);
      shape.quadraticCurveTo(-0.72, -0.12, -0.68, 0.08);
      shape.quadraticCurveTo(-0.62, 0.3, -0.34, 0.26);
      shape.quadraticCurveTo(-0.18, 0.48, 0.1, 0.4);
      shape.quadraticCurveTo(0.36, 0.46, 0.46, 0.22);
      shape.quadraticCurveTo(0.74, 0.2, 0.68, -0.02);
      shape.quadraticCurveTo(0.65, -0.18, 0.46, -0.18);
      shape.lineTo(-0.55, -0.15);
    } else if (kind === "crescent") {
      shape.absarc(0, 0, 0.42, Math.PI * 0.28, Math.PI * 1.72, false);
      shape.quadraticCurveTo(-0.08, -0.22, -0.08, 0);
      shape.quadraticCurveTo(-0.08, 0.22, Math.cos(Math.PI * 0.28) * 0.42, Math.sin(Math.PI * 0.28) * 0.42);
      shape.closePath();
    } else if (kind === "diamond") {
      shape.moveTo(0, 0.42);
      shape.lineTo(0.28, 0);
      shape.lineTo(0, -0.42);
      shape.lineTo(-0.28, 0);
      shape.closePath();
    } else if (kind === "sparkle") {
      const outer = 0.42;
      const inner = 0.13;
      for (let i = 0; i < 8; i++) {
        const r = i % 2 === 0 ? outer : inner;
        const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
      }
      shape.closePath();
    } else if (kind === "leaf") {
      shape.moveTo(0, -0.46);
      shape.bezierCurveTo(0.36, -0.24, 0.36, 0.22, 0, 0.48);
      shape.bezierCurveTo(-0.36, 0.22, -0.36, -0.24, 0, -0.46);
      shape.closePath();
      const vein = new THREE.Path();
      vein.moveTo(0, -0.22);
      vein.quadraticCurveTo(0.055, 0, 0, 0.22);
      vein.quadraticCurveTo(-0.055, 0, 0, -0.22);
      shape.holes.push(vein);
    } else if (kind === "ring") {
      shape.absarc(0, 0, 0.42, 0, Math.PI * 2, false);
      const hole = new THREE.Path();
      hole.absarc(0, 0, 0.26, 0, Math.PI * 2, true);
      shape.holes.push(hole);
    } else if (kind === "planet") {
      // Iconic ringed storybook planet silhouette: central globe + sweeping tilted Saturn ring wings
      shape.moveTo(-0.26, 0.14);
      shape.bezierCurveTo(-0.18, 0.37, 0.18, 0.37, 0.27, 0.14);
      shape.quadraticCurveTo(0.64, 0.11, 0.66, -0.02);
      shape.quadraticCurveTo(0.64, -0.15, 0.26, -0.14);
      shape.bezierCurveTo(0.18, -0.37, -0.18, -0.37, -0.27, -0.14);
      shape.quadraticCurveTo(-0.64, -0.11, -0.66, 0.02);
      shape.quadraticCurveTo(-0.64, 0.15, -0.26, 0.14);
      shape.closePath();
      // Openwork crescent ring-gap slots on left and right wings so the Saturn ring pops clearly
      const leftGap = new THREE.Path();
      leftGap.moveTo(-0.34, 0.05);
      leftGap.quadraticCurveTo(-0.5, 0.05, -0.52, 0.01);
      leftGap.quadraticCurveTo(-0.5, -0.04, -0.34, -0.04);
      leftGap.closePath();
      shape.holes.push(leftGap);
      const rightGap = new THREE.Path();
      rightGap.moveTo(0.34, 0.04);
      rightGap.quadraticCurveTo(0.5, 0.04, 0.52, -0.01);
      rightGap.quadraticCurveTo(0.5, -0.05, 0.34, -0.05);
      rightGap.closePath();
      shape.holes.push(rightGap);
    } else if (kind === "lantern") {
      // Iconic origami hanging lantern: top finial loop, flared roof eaves, cinched neck,
      // rounded lantern chamber with small arched cutout window, base rim, and bottom tassel tip
      shape.moveTo(-0.07, 0.54);
      shape.quadraticCurveTo(0, 0.62, 0.07, 0.54);
      shape.lineTo(0.11, 0.44);
      shape.lineTo(0.35, 0.31);
      shape.lineTo(0.32, 0.25);
      shape.lineTo(0.21, 0.23);
      shape.bezierCurveTo(0.32, 0.11, 0.3, -0.15, 0.18, -0.27);
      shape.lineTo(0.25, -0.32);
      shape.lineTo(0.22, -0.38);
      shape.lineTo(0.06, -0.39);
      shape.lineTo(0, -0.54);
      shape.lineTo(-0.06, -0.39);
      shape.lineTo(-0.22, -0.38);
      shape.lineTo(-0.25, -0.32);
      shape.lineTo(-0.18, -0.27);
      shape.bezierCurveTo(-0.3, -0.15, -0.32, 0.11, -0.21, 0.23);
      shape.lineTo(-0.32, 0.25);
      shape.lineTo(-0.35, 0.31);
      shape.lineTo(-0.11, 0.44);
      shape.closePath();
      const win = new THREE.Path();
      win.moveTo(-0.1, -0.16);
      win.lineTo(0.1, -0.16);
      win.bezierCurveTo(0.13, -0.04, 0.12, 0.1, 0.06, 0.16);
      win.quadraticCurveTo(0, 0.21, -0.06, 0.16);
      win.bezierCurveTo(-0.12, 0.1, -0.13, -0.04, -0.1, -0.16);
      shape.holes.push(win);
    } else if (kind === "wave") {
      shape.moveTo(-1.65, -1.25);
      shape.quadraticCurveTo(-1.18, 0.28, -0.64, 0.08);
      shape.quadraticCurveTo(-0.22, -0.1, 0.14, 0.28);
      shape.quadraticCurveTo(0.58, 0.52, 1.02, 0.02);
      shape.quadraticCurveTo(1.36, -0.36, 1.65, -1.25);
      shape.closePath();
    } else if (kind === "hill") {
      shape.moveTo(-1.65, -1.25);
      shape.bezierCurveTo(-1.18, 0.24, -0.58, 0.56, 0.04, 0.48);
      shape.bezierCurveTo(0.68, 0.4, 1.24, -0.14, 1.65, -1.25);
      shape.closePath();
    } else {
      shape.absellipse(0, 0, 0.44, 0.28, 0, Math.PI * 2, false, 0);
    }
    const extrudeOpts = {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.018,
      bevelSegments: 3,
      curveSegments: 12
    };
    return new THREE.ExtrudeGeometry(shape, extrudeOpts);
  }

  function createCurvedBackdropGeometry(THREE) {
    // 16:9 base geometry scaled dynamically in updateSize() for full-bleed cover across all aspects
    const geom = new THREE.PlaneGeometry(16, 9, 28, 14);
    const pos = geom.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const nx = x / 8;
      const ny = y / 4.5;
      // Gentle concave storybook cyclorama curve (preserves outer-wing scenery proportions)
      const zCurve = nx * nx * 0.58 + ny * ny * 0.14;
      pos.setZ(i, zCurve);
    }
    geom.computeVertexNormals();
    return geom;
  }

  function ensureLayerContainer(el, palette) {
    const layer = document.createElement("div");
    layer.className = "sketch-scene3d-layer";
    layer.setAttribute("aria-hidden", "true");
    layer.style.cssText = [
      "position:absolute",
      "inset:0",
      "width:100%",
      "height:100%",
      "overflow:hidden",
      "pointer-events:none",
      "z-index:0",
      `background:linear-gradient(180deg, ${palette.bg} 0%, ${palette.surface} 65%, ${palette.bg} 100%)`
    ].join(";");
    el.prepend(layer);
    return layer;
  }

  function mountFlatFallback(el, { image, palette }) {
    const layer = ensureLayerContainer(el, palette);
    const makeImgLayer = zIndex => {
      const node = document.createElement("img");
      node.alt = "";
      node.decoding = "async";
      node.style.cssText = [
        "position:absolute",
        "inset:0",
        "width:100%",
        "height:100%",
        "object-fit:cover",
        "opacity:0",
        "transition:opacity 450ms ease",
        "pointer-events:none",
        `z-index:${zIndex}`
      ].join(";");
      layer.appendChild(node);
      return node;
    };
    let backImgEl = makeImgLayer(1);
    let frontImgEl = makeImgLayer(2);

    let currentPal = palette;
    let currentImg = null;
    let loadedImgObj = null;
    let loadSeq = 0;
    let destroyed = false;
    let lastPortrait = null;
    let fadeCleanupTimer = 0;

    const showSrcSmooth = src => {
      if (destroyed || !src) return;
      if (fadeCleanupTimer) {
        clearTimeout(fadeCleanupTimer);
        fadeCleanupTimer = 0;
      }
      // Cross-fade into the inactive layer when a previous image is already visible
      const hasVisibleFront = parseFloat(frontImgEl.style.opacity || "0") > 0.05 && Boolean(frontImgEl.src);
      if (hasVisibleFront) {
        const outgoing = frontImgEl;
        const incoming = backImgEl;
        outgoing.style.zIndex = "1";
        incoming.style.zIndex = "2";
        incoming.style.transition = "none";
        incoming.style.opacity = "0";
        incoming.src = src;
        void incoming.offsetWidth;
        incoming.style.transition = "opacity 450ms ease";
        incoming.style.opacity = "0.92";
        frontImgEl = incoming;
        backImgEl = outgoing;
        fadeCleanupTimer = setTimeout(() => {
          fadeCleanupTimer = 0;
          if (!destroyed) backImgEl.style.opacity = "0";
        }, 480);
      } else {
        frontImgEl.style.zIndex = "2";
        backImgEl.style.zIndex = "1";
        frontImgEl.src = src;
        frontImgEl.style.opacity = "0.92";
      }
    };

    const renderFramed = imgObj => {
      if (destroyed || !imgObj) return;
      const rect = layer.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || el.clientWidth || global.innerWidth || 640));
      const h = Math.max(1, Math.round(rect.height || el.clientHeight || global.innerHeight || 360));
      const portrait = h > w * 1.05;
      lastPortrait = portrait;
      if (portrait) {
        const framed = buildPortraitBackdropCanvas(imgObj, currentPal, w / h, { overscanInset: false });
        if (framed) {
          try {
            showSrcSmooth(framed.toDataURL("image/jpeg", 0.85));
            layer.dataset.artFraming = "portrait";
            return;
          } catch {
            // Fall through to raw image
          }
        }
      }
      layer.dataset.artFraming = "landscape";
      const src = resolveImageSource(imgObj);
      if (typeof src === "string") {
        showSrcSmooth(src);
      } else if (src && typeof src.toDataURL === "function") {
        try {
          showSrcSmooth(src.toDataURL("image/jpeg", 0.85));
        } catch {
          frontImgEl.style.opacity = "0";
        }
      }
    };

    const applyImage = nextImg => {
      currentImg = nextImg;
      const seq = ++loadSeq;
      const src = resolveImageSource(nextImg);
      if (!src) {
        loadedImgObj = null;
        if (fadeCleanupTimer) {
          clearTimeout(fadeCleanupTimer);
          fadeCleanupTimer = 0;
        }
        frontImgEl.style.opacity = "0";
        backImgEl.style.opacity = "0";
        delete layer.dataset.artFraming;
        return;
      }
      if (typeof HTMLImageElement !== "undefined" && nextImg instanceof HTMLImageElement) {
        if (nextImg.complete && nextImg.naturalWidth > 0) {
          loadedImgObj = nextImg;
          renderFramed(nextImg);
        } else {
          nextImg.addEventListener(
            "load",
            () => {
              if (!destroyed && seq === loadSeq) {
                loadedImgObj = nextImg;
                renderFramed(nextImg);
              }
            },
            { once: true }
          );
        }
        return;
      }
      if (typeof HTMLCanvasElement !== "undefined" && nextImg instanceof HTMLCanvasElement) {
        loadedImgObj = nextImg;
        renderFramed(nextImg);
        return;
      }
      if (typeof src === "string") {
        const probe = new Image();
        probe.decoding = "async";
        probe.onload = () => {
          if (!destroyed && seq === loadSeq && probe.naturalWidth > 0) {
            loadedImgObj = probe;
            renderFramed(probe);
          }
        };
        probe.onerror = () => {
          if (!destroyed && seq === loadSeq) frontImgEl.style.opacity = "0";
        };
        probe.src = src;
      }
    };

    const onResize = () => {
      if (destroyed || !loadedImgObj) return;
      const rect = layer.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || el.clientWidth || global.innerWidth || 640));
      const h = Math.max(1, Math.round(rect.height || el.clientHeight || global.innerHeight || 360));
      const portrait = h > w * 1.05;
      if (portrait !== lastPortrait) {
        renderFramed(loadedImgObj);
      }
    };
    global.addEventListener("resize", onResize, { passive: true });
    let resizeObserver = null;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(onResize);
      resizeObserver.observe(layer);
    }

    applyImage(image);

    return {
      el,
      mode: "flat",
      layer,
      update({ image: nextImage, palette: nextPalette }) {
        if (nextPalette) {
          currentPal = normalizePalette(nextPalette);
          layer.style.background = `linear-gradient(180deg, ${currentPal.bg} 0%, ${currentPal.surface} 65%, ${currentPal.bg} 100%)`;
          if (loadedImgObj && lastPortrait) {
            renderFramed(loadedImgObj);
          }
        }
        if (nextImage !== undefined) {
          if (nextImage && sameImageSource(currentImg, nextImage)) return;
          applyImage(nextImage);
        }
      },
      destroy() {
        destroyed = true;
        if (fadeCleanupTimer) {
          clearTimeout(fadeCleanupTimer);
          fadeCleanupTimer = 0;
        }
        global.removeEventListener("resize", onResize);
        if (resizeObserver) resizeObserver.disconnect();
        layer.remove();
      }
    };
  }

  function computePaletteColors(THREE, palette) {
    const dark = isDarkPalette(palette);
    const baseAccent = new THREE.Color(palette.accent);
    const baseSurface = new THREE.Color(palette.surface);
    if (dark) {
      return {
        dark: true,
        primary: new THREE.Color("#f8e8c4").lerp(baseAccent, 0.28),
        secondary: baseSurface.clone().lerp(new THREE.Color("#ffffff"), 0.22),
        accent: baseAccent.clone().lerp(new THREE.Color("#fff3d4"), 0.34),
        particle: new THREE.Color("#fff6d6").lerp(baseAccent, 0.26),
        ambientIntensity: 0.68,
        hemiIntensity: 0.48,
        dirIntensity: 1.08,
        rimIntensity: 0.46,
        emissiveIntensity: 0.24,
        opacityScale: 0.8
      };
    }
    return {
      dark: false,
      primary: new THREE.Color("#fffcf6"),
      secondary: baseSurface.clone().lerp(new THREE.Color("#ffffff"), 0.48),
      accent: baseAccent.clone().lerp(new THREE.Color("#ffffff"), 0.24),
      particle: new THREE.Color("#fffcf6").lerp(baseAccent, 0.32),
      ambientIntensity: 1.12,
      hemiIntensity: 0.68,
      dirIntensity: 1.18,
      rimIntensity: 0.42,
      emissiveIntensity: 0.18,
      opacityScale: 0.96
    };
  }

  function getCutoutLayout(portrait, dark, mood = "dreamy") {
    if (mood === "space") {
      if (portrait) {
        return [
          { kind: "crescent", x: 1.24, y: 2.55, z: -2.6, s: 0.56, role: "primary", op: 0.84 },
          { kind: "planet", x: -1.16, y: 2.48, z: -2.55, s: 0.56, role: "accent", op: 0.72 },
          { kind: "planet", x: 1.18, y: -2.52, z: -2.7, s: 0.52, role: "secondary", op: 0.64 },
          { kind: "star", x: -0.68, y: 1.56, z: -1.85, s: 0.3, role: "primary", op: 0.82 },
          { kind: "sparkle", x: 1.12, y: 1.54, z: -1.9, s: 0.3, role: "primary", op: 0.78 },
          { kind: "star", x: -1.16, y: -2.18, z: -2.0, s: 0.32, role: "accent", op: 0.74 },
          { kind: "sparkle", x: 0.58, y: -1.6, z: -1.85, s: 0.3, role: "accent", op: 0.76 }
        ];
      }
      return [
        { kind: "crescent", x: 6.18, y: 2.48, z: -3.1, s: 0.84, role: "primary", op: 0.86 },
        { kind: "planet", x: -6.12, y: 2.28, z: -3.0, s: 0.84, role: "accent", op: 0.74 },
        { kind: "planet", x: 6.18, y: -2.1, z: -2.85, s: 0.76, role: "secondary", op: 0.66 },
        { kind: "star", x: -5.62, y: 1.05, z: -1.9, s: 0.4, role: "primary", op: 0.82 },
        { kind: "sparkle", x: 5.58, y: 1.15, z: -2.0, s: 0.4, role: "primary", op: 0.78 },
        { kind: "sparkle", x: -5.72, y: -0.92, z: -1.8, s: 0.38, role: "accent", op: 0.74 },
        { kind: "star", x: 5.65, y: -0.78, z: -1.85, s: 0.36, role: "primary", op: 0.78 },
        { kind: "diamond", x: -5.95, y: -2.35, z: -2.4, s: 0.4, role: "accent", op: 0.62 },
        { kind: "sparkle", x: 5.85, y: 3.15, z: -2.5, s: 0.34, role: "accent", op: 0.7 }
      ];
    }

    if (mood === "lantern") {
      if (portrait) {
        return [
          { kind: "crescent", x: 1.26, y: 2.52, z: -2.6, s: 0.56, role: "primary", op: 0.84 },
          { kind: "lantern", x: -1.24, y: 2.48, z: -2.45, s: 0.5, role: "accent", op: 0.78 },
          { kind: "lantern", x: 1.24, y: -2.46, z: -2.45, s: 0.48, role: "accent", op: 0.74 },
          { kind: "sparkle", x: -0.64, y: 1.56, z: -1.85, s: 0.3, role: "primary", op: 0.82 },
          { kind: "diamond", x: 1.12, y: 1.54, z: -1.9, s: 0.28, role: "accent", op: 0.72 },
          { kind: "sparkle", x: -1.16, y: -2.14, z: -1.95, s: 0.3, role: "primary", op: 0.78 },
          { kind: "star", x: 0.58, y: -1.6, z: -1.85, s: 0.28, role: "primary", op: 0.74 }
        ];
      }
      return [
        { kind: "crescent", x: 6.18, y: 2.48, z: -3.1, s: 0.82, role: "primary", op: 0.86 },
        { kind: "lantern", x: -6.08, y: 2.18, z: -2.75, s: 0.72, role: "accent", op: 0.82 },
        { kind: "lantern", x: 6.15, y: -1.98, z: -2.75, s: 0.68, role: "accent", op: 0.78 },
        { kind: "lantern", x: -6.12, y: -2.14, z: -2.9, s: 0.58, role: "secondary", op: 0.64 },
        { kind: "sparkle", x: -5.58, y: 0.95, z: -1.85, s: 0.4, role: "primary", op: 0.82 },
        { kind: "sparkle", x: 5.58, y: 1.08, z: -1.95, s: 0.4, role: "primary", op: 0.8 },
        { kind: "diamond", x: -5.72, y: -0.92, z: -1.8, s: 0.36, role: "accent", op: 0.72 },
        { kind: "sparkle", x: 5.66, y: -0.78, z: -1.85, s: 0.36, role: "primary", op: 0.78 },
        { kind: "star", x: 5.88, y: 3.12, z: -2.45, s: 0.34, role: "primary", op: 0.7 }
      ];
    }

    if (mood === "ocean") {
      if (portrait) {
        return [
          { kind: "wave", x: -1.36, y: -3.48, z: -3.55, s: 1.2, role: "secondary", op: 0.42, grounded: true },
          { kind: "wave", x: 1.42, y: -3.55, z: -3.45, s: 1.14, role: "accent", op: 0.34, grounded: true },
          { kind: "cloud", x: -1.28, y: 2.68, z: -2.6, s: 0.72, role: "secondary", op: 0.56 },
          { kind: dark ? "crescent" : "cloud", x: 1.32, y: 2.55, z: -2.75, s: 0.76, role: "primary", op: dark ? 0.8 : 0.58 },
          { kind: "ring", x: -1.18, y: 1.76, z: -1.9, s: 0.36, role: "primary", op: 0.68 },
          { kind: "ring", x: 1.22, y: -1.78, z: -1.9, s: 0.34, role: "accent", op: 0.64 },
          { kind: "sparkle", x: 1.22, y: 1.66, z: -2.0, s: 0.32, role: "primary", op: 0.68 },
          { kind: "ring", x: -1.24, y: -2.14, z: -2.05, s: 0.3, role: "accent", op: 0.6 }
        ];
      }
      return [
        { kind: "wave", x: -5.75, y: -3.28, z: -3.65, s: 1.72, role: "secondary", op: 0.42, grounded: true },
        { kind: "wave", x: 5.8, y: -3.36, z: -3.5, s: 1.64, role: "accent", op: 0.36, grounded: true },
        { kind: "cloud", x: -6.12, y: 2.45, z: -3.1, s: 0.96, role: "secondary", op: 0.56 },
        { kind: dark ? "crescent" : "cloud", x: 6.18, y: 2.38, z: -3.15, s: dark ? 0.92 : 1.0, role: "primary", op: dark ? 0.82 : 0.6 },
        { kind: "ring", x: -5.62, y: 1.05, z: -1.9, s: 0.44, role: "primary", op: 0.68 },
        { kind: "ring", x: 5.64, y: 1.15, z: -2.0, s: 0.42, role: "accent", op: 0.64 },
        { kind: "ring", x: -5.74, y: -0.95, z: -1.75, s: 0.36, role: "accent", op: 0.62 },
        { kind: "sparkle", x: 5.66, y: -0.78, z: -1.8, s: 0.4, role: "primary", op: 0.7 },
        { kind: "sparkle", x: -5.85, y: -2.15, z: -2.3, s: 0.38, role: "primary", op: 0.62 },
        { kind: "ring", x: 5.95, y: -2.05, z: -2.35, s: 0.4, role: "secondary", op: 0.58 }
      ];
    }

    if (mood === "nature") {
      if (portrait) {
        return [
          { kind: "hill", x: -1.36, y: -3.48, z: -3.55, s: 1.2, role: "secondary", op: 0.42, grounded: true },
          { kind: "hill", x: 1.42, y: -3.55, z: -3.45, s: 1.14, role: "accent", op: 0.35, grounded: true },
          { kind: "cloud", x: -1.28, y: 2.68, z: -2.6, s: 0.72, role: "secondary", op: 0.52 },
          { kind: dark ? "crescent" : "cloud", x: 1.32, y: 2.55, z: -2.75, s: 0.76, role: "primary", op: dark ? 0.82 : 0.56 },
          { kind: "leaf", x: -1.18, y: 1.76, z: -1.85, s: 0.42, role: "accent", op: 0.72 },
          { kind: "leaf", x: 1.2, y: -1.78, z: -1.85, s: 0.4, role: "accent", op: 0.7 },
          { kind: "sparkle", x: 1.22, y: 1.66, z: -2.0, s: 0.34, role: "primary", op: 0.72 },
          { kind: "sparkle", x: -1.2, y: -2.05, z: -2.05, s: 0.32, role: "primary", op: 0.68 }
        ];
      }
      return [
        { kind: "hill", x: -5.75, y: -3.26, z: -3.65, s: 1.72, role: "secondary", op: 0.42, grounded: true },
        { kind: "hill", x: 5.8, y: -3.34, z: -3.5, s: 1.64, role: "accent", op: 0.35, grounded: true },
        { kind: "cloud", x: -6.12, y: 2.45, z: -3.1, s: 0.96, role: "secondary", op: 0.54 },
        { kind: dark ? "crescent" : "cloud", x: 6.18, y: 2.38, z: -3.15, s: dark ? 0.92 : 1.0, role: "primary", op: dark ? 0.84 : 0.58 },
        { kind: "leaf", x: -5.6, y: 1.08, z: -1.9, s: 0.48, role: "accent", op: 0.74 },
        { kind: "leaf", x: 5.64, y: 1.18, z: -2.0, s: 0.46, role: "accent", op: 0.7 },
        { kind: "leaf", x: -5.74, y: -0.88, z: -1.75, s: 0.42, role: "secondary", op: 0.64 },
        { kind: "sparkle", x: 5.66, y: -0.76, z: -1.8, s: 0.4, role: "primary", op: 0.74 },
        { kind: "sparkle", x: -5.88, y: -2.1, z: -2.25, s: 0.4, role: "primary", op: 0.68 },
        { kind: "leaf", x: 5.95, y: -2.02, z: -2.35, s: 0.44, role: "accent", op: 0.62 }
      ];
    }

    if (mood === "warm") {
      if (portrait) {
        return [
          { kind: "hill", x: -1.36, y: -3.48, z: -3.55, s: 1.2, role: "secondary", op: 0.42, grounded: true },
          { kind: "hill", x: 1.42, y: -3.56, z: -3.45, s: 1.14, role: "accent", op: 0.35, grounded: true },
          { kind: dark ? "sparkle" : "cloud", x: -1.28, y: 2.65, z: -2.6, s: dark ? 0.44 : 0.72, role: dark ? "primary" : "secondary", op: dark ? 0.78 : 0.5 },
          { kind: dark ? "crescent" : "cloud", x: 1.32, y: 2.55, z: -2.75, s: 0.76, role: "primary", op: dark ? 0.82 : 0.54 },
          { kind: "diamond", x: -1.18, y: 1.78, z: -1.85, s: 0.36, role: "accent", op: 0.7 },
          { kind: "sparkle", x: 1.2, y: -1.76, z: -1.85, s: 0.36, role: "primary", op: 0.74 },
          { kind: "diamond", x: 1.24, y: 1.66, z: -2.0, s: 0.32, role: "primary", op: 0.64 },
          { kind: "diamond", x: -1.22, y: -2.05, z: -2.05, s: 0.32, role: "accent", op: 0.62 }
        ];
      }
      return [
        { kind: "hill", x: -5.75, y: -3.28, z: -3.65, s: 1.72, role: "secondary", op: 0.42, grounded: true },
        { kind: "hill", x: 5.8, y: -3.36, z: -3.5, s: 1.64, role: "accent", op: 0.35, grounded: true },
        { kind: dark ? "sparkle" : "cloud", x: -6.12, y: 2.45, z: -3.1, s: dark ? 0.52 : 0.96, role: dark ? "primary" : "secondary", op: dark ? 0.78 : 0.54 },
        { kind: dark ? "crescent" : "cloud", x: 6.18, y: 2.38, z: -3.15, s: dark ? 0.94 : 1.0, role: "primary", op: dark ? 0.84 : 0.58 },
        { kind: "diamond", x: -5.6, y: 1.08, z: -1.9, s: 0.46, role: "accent", op: 0.72 },
        { kind: "sparkle", x: 5.64, y: 1.18, z: -2.0, s: 0.44, role: "primary", op: 0.74 },
        { kind: "sparkle", x: -5.74, y: -0.88, z: -1.75, s: 0.4, role: "primary", op: 0.7 },
        { kind: "diamond", x: 5.66, y: -0.78, z: -1.8, s: 0.42, role: "accent", op: 0.68 },
        { kind: "diamond", x: -5.9, y: -2.18, z: -2.25, s: 0.42, role: "primary", op: 0.6 },
        { kind: "sparkle", x: 5.88, y: 3.1, z: -2.4, s: 0.4, role: "accent", op: 0.64 }
      ];
    }

    const topRightKind = dark ? "crescent" : "cloud";
    if (portrait) {
      return [
        { kind: "hill", x: -1.36, y: -3.5, z: -3.55, s: 1.18, role: "secondary", op: 0.38, grounded: true },
        { kind: "hill", x: 1.42, y: -3.58, z: -3.45, s: 1.12, role: "accent", op: 0.32, grounded: true },
        { kind: "cloud", x: -1.28, y: 2.68, z: -2.6, s: 0.74, role: "secondary", op: 0.56 },
        { kind: topRightKind, x: 1.32, y: 2.55, z: -2.75, s: dark ? 0.76 : 0.78, role: "primary", op: dark ? 0.84 : 0.58 },
        { kind: "cloud", x: -1.36, y: -2.48, z: -2.6, s: 0.66, role: "secondary", op: 0.48 },
        { kind: "cloud", x: 1.34, y: -2.38, z: -2.75, s: 0.7, role: "secondary", op: 0.5 },
        { kind: "sparkle", x: -1.16, y: 1.82, z: -1.8, s: 0.38, role: "primary", op: 0.78 },
        { kind: "star", x: 1.18, y: -1.78, z: -1.8, s: 0.34, role: "accent", op: 0.68 },
        { kind: "diamond", x: 1.24, y: 1.64, z: -2.0, s: 0.3, role: "accent", op: 0.58 },
        { kind: "sparkle", x: -1.2, y: -1.96, z: -2.0, s: 0.32, role: "primary", op: 0.64 }
      ];
    }
    return [
      { kind: "hill", x: -5.75, y: -3.28, z: -3.65, s: 1.7, role: "secondary", op: 0.38, grounded: true },
      { kind: "hill", x: 5.8, y: -3.36, z: -3.5, s: 1.62, role: "accent", op: 0.32, grounded: true },
      { kind: "cloud", x: -6.12, y: 2.45, z: -3.1, s: 0.98, role: "secondary", op: 0.58 },
      { kind: topRightKind, x: 6.18, y: 2.38, z: -3.15, s: dark ? 0.94 : 1.04, role: "primary", op: dark ? 0.84 : 0.6 },
      { kind: "cloud", x: -6.28, y: -1.85, z: -2.6, s: 0.86, role: "secondary", op: 0.5 },
      { kind: "cloud", x: 6.22, y: -1.92, z: -2.7, s: 0.88, role: "secondary", op: 0.5 },
      { kind: "sparkle", x: -5.58, y: 1.08, z: -1.9, s: 0.44, role: "primary", op: 0.76 },
      { kind: "star", x: 5.62, y: 1.18, z: -2.0, s: 0.42, role: "accent", op: 0.68 },
      { kind: "star", x: -5.72, y: -0.82, z: -1.7, s: 0.38, role: "accent", op: 0.62 },
      { kind: "sparkle", x: 5.66, y: -0.72, z: -1.75, s: 0.42, role: "primary", op: 0.72 },
      { kind: "diamond", x: -5.85, y: -2.25, z: -2.25, s: 0.42, role: "accent", op: 0.54 },
      { kind: "diamond", x: 5.88, y: 3.12, z: -2.4, s: 0.4, role: "primary", op: 0.58 }
    ];
  }

  function mountWebGLDiorama(THREE, el, { image, palette, theme, gameMode }, onContextLost) {
    const layer = ensureLayerContainer(el, palette);
    const mobile = isMobileViewport();
    const reducedQuery = global.matchMedia?.("(prefers-reduced-motion: reduce)") || null;
    let reduced = Boolean(reducedQuery ? reducedQuery.matches : prefersReducedMotion());
    let currentPalette = palette;
    let currentImage = image;
    let currentTheme = theme || "";
    let currentGameMode = gameMode || "";

    const renderer = acquireSharedRenderer(THREE, mobile);
    renderer.setPixelRatio(Math.min(global.devicePixelRatio || 1, mobile ? 1.5 : 2));
    layer.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(44, 16 / 9, 0.1, 40);
    camera.position.set(0, 0, 7.6);
    camera.lookAt(0, 0, -2.5);

    const disposables = [];
    let palCols = computePaletteColors(THREE, palette);

    const ambient = new THREE.AmbientLight(0xffffff, palCols.ambientIntensity);
    scene.add(ambient);
    const hemi = new THREE.HemisphereLight(
      0xfffdf8,
      new THREE.Color(palette.surface),
      palCols.hemiIntensity
    );
    scene.add(hemi);
    const dir = new THREE.DirectionalLight(0xfffaf0, palCols.dirIntensity);
    dir.position.set(-4, 5.5, 9.5);
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0xeef2ff, palCols.rimIntensity);
    rim.position.set(4.5, -3.5, 6);
    scene.add(rim);

    // 1. Gently curved painted backdrop cyclorama (full-bleed cover scaled in updateSize)
    const backdropGeo = createCurvedBackdropGeometry(THREE);
    let gradTex = new THREE.CanvasTexture(makeGradientCanvas(palette));
    gradTex.colorSpace = THREE.SRGBColorSpace;
    gradTex.minFilter = THREE.LinearFilter;
    gradTex.generateMipmaps = false;
    const backdropMat = new THREE.MeshBasicMaterial({
      map: gradTex,
      transparent: true,
      opacity: 0.96
    });
    const backdropMesh = new THREE.Mesh(backdropGeo, backdropMat);
    backdropMesh.position.set(0, 0, -5.2);
    scene.add(backdropMesh);
    disposables.push(backdropGeo, backdropMat);

    // Outgoing cross-fade mesh sits right behind artMesh so Coach theme swaps cross-fade with zero flash
    const prevArtMat = new THREE.MeshBasicMaterial({
      color: palCols.dark ? 0xe6e2f2 : 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const prevArtMesh = new THREE.Mesh(backdropGeo, prevArtMat);
    prevArtMesh.position.set(0, 0, -5.14);
    prevArtMesh.visible = false;
    scene.add(prevArtMesh);
    disposables.push(prevArtMat);

    // Overlay art mesh so generated art fades smoothly over the gradient or outgoing world
    const artMat = new THREE.MeshBasicMaterial({
      color: palCols.dark ? 0xe6e2f2 : 0xffffff,
      transparent: true,
      opacity: 0,
      depthWrite: false
    });
    const artMesh = new THREE.Mesh(backdropGeo, artMat);
    artMesh.position.set(0, 0, -5.12);
    scene.add(artMesh);
    disposables.push(artMat);

    let prevArtTex = null;
    let activeArtTex = null;
    let activeArtRawImg = null;
    let activeArtIsPortrait = false;
    let activeArtAspect = 16 / 9;
    let artTargetOpacity = 0;
    let artLoadSeq = 0;

    function disposePrevArt() {
      if (prevArtTex) {
        prevArtTex.dispose();
        prevArtTex = null;
      }
      prevArtMat.map = null;
      prevArtMat.opacity = 0;
      prevArtMat.needsUpdate = true;
      prevArtMesh.visible = false;
      delete layer.dataset.artCrossfading;
    }

    function getArtMaxOpacity() {
      return palCols.dark ? 0.9 : 0.96;
    }

    function applyArtMeshScale(dims) {
      if (!dims || !dims.visWSide || !dims.visHTop) return;
      // Camera sway at z = -5.12 shifts <= ±2.2%; 1.065x overscan guarantees zero exposed seams
      // while keeping ~94% of the peripheral Gemini-painted artwork visible on screen.
      const swayMargin = 1.065;
      const reqW = dims.visWSide * swayMargin;
      const reqH = dims.visHTop * swayMargin;

      if (activeArtIsPortrait && activeArtAspect > 0) {
        const coverH = Math.max(reqH, reqW / activeArtAspect);
        const coverW = coverH * activeArtAspect;
        artMesh.scale.set(coverW / 16, coverH / 9, 1);
      } else {
        // Gentle aspect-harmony fit (capped at 1.12x so watercolor scenery never looks stretched)
        // preserves the outer mesas/leaves/coral/lanterns on 16:10 laptops & 4:3 tablets.
        let sx = reqW / 16;
        let sy = reqH / 9;
        const maxAspectStretch = 1.12;
        if (sy > sx * maxAspectStretch) {
          sx = sy / maxAspectStretch;
        } else if (sx > sy * maxAspectStretch) {
          sy = sx / maxAspectStretch;
        }
        artMesh.scale.set(sx, sy, 1);
      }
    }

    function getCurrentVisibleBackdropDims() {
      const rect = layer.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || width || el.clientWidth || global.innerWidth || 640));
      const h = Math.max(1, Math.round(rect.height || height || el.clientHeight || global.innerHeight || 360));
      const aspect = w / h;
      const vFovRad = (camera.fov * Math.PI) / 180;
      const tanHalf = Math.tan(vFovRad / 2);
      const distCenter = camera.position.z - backdropMesh.position.z;
      const visH = 2 * distCenter * tanHalf;
      const visW = visH * aspect;
      // Exact visible extents at the forward-curved cyclorama side (z+0.58) & top/bottom (z+0.14) edges
      const distSide = Math.max(2, camera.position.z - (artMesh.position.z + 0.58));
      const distTop = Math.max(2, camera.position.z - (artMesh.position.z + 0.14));
      const visWSide = 2 * distSide * tanHalf * aspect;
      const visHTop = 2 * distTop * tanHalf;
      return { w, h, aspect, portrait: h > w * 1.05, visW, visH, visWSide, visHTop };
    }

    function bindArtTextureForViewport(imgObj, { preserveOpacity = false } = {}) {
      if (destroyed || !imgObj) return;
      const dims = getCurrentVisibleBackdropDims();
      let texSource = imgObj;
      let isPortraitTex = false;
      let texAspect = 16 / 9;

      if (dims.portrait) {
        const framed = buildPortraitBackdropCanvas(imgObj, currentPalette, dims.aspect, { overscanInset: true });
        if (framed) {
          texSource = framed;
          isPortraitTex = true;
          texAspect = framed.width / framed.height;
        }
      } else {
        const nw = imgObj.naturalWidth || imgObj.width || 16;
        const nh = imgObj.naturalHeight || imgObj.height || 9;
        texAspect = nw / Math.max(1, nh);
      }

      const tex =
        typeof HTMLCanvasElement !== "undefined" && texSource instanceof HTMLCanvasElement
          ? new THREE.CanvasTexture(texSource)
          : new THREE.Texture(texSource);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;

      // Keep the currently visible painting on prevArtMesh during swaps so worlds cross-fade seamlessly
      const shouldCrossfade = !reduced && !preserveOpacity && Boolean(activeArtTex) && artMat.opacity > 0.05;
      if (shouldCrossfade) {
        disposePrevArt();
        prevArtTex = activeArtTex;
        prevArtMat.map = prevArtTex;
        prevArtMat.color.copy(artMat.color);
        prevArtMat.opacity = artMat.opacity;
        prevArtMat.needsUpdate = true;
        prevArtMesh.scale.copy(artMesh.scale);
        prevArtMesh.visible = true;
        layer.dataset.artCrossfading = "true";
      } else {
        if (activeArtTex) activeArtTex.dispose();
        if (reduced || !preserveOpacity) disposePrevArt();
      }

      activeArtTex = tex;
      activeArtIsPortrait = isPortraitTex;
      activeArtAspect = texAspect;
      layer.dataset.artFraming = isPortraitTex ? "portrait" : "landscape";
      artMat.map = tex;
      artMat.needsUpdate = true;
      artTargetOpacity = getArtMaxOpacity();
      applyArtMeshScale(dims);

      if (reduced) {
        artMat.opacity = artTargetOpacity;
        renderOnce();
      } else if (preserveOpacity) {
        artMat.opacity = Math.max(artMat.opacity, artTargetOpacity);
      } else {
        artMat.opacity = 0;
      }
    }

    function applyArtTexture(nextImage, { force = false } = {}) {
      if (!force && activeArtTex && nextImage && sameImageSource(currentImage, nextImage)) {
        return;
      }
      const seq = ++artLoadSeq;
      currentImage = nextImage;
      if (!nextImage) {
        activeArtRawImg = null;
        activeArtIsPortrait = false;
        activeArtAspect = 16 / 9;
        disposePrevArt();
        if (activeArtTex) {
          activeArtTex.dispose();
          activeArtTex = null;
        }
        artMat.map = null;
        artMat.opacity = 0;
        artTargetOpacity = 0;
        artMat.needsUpdate = true;
        delete layer.dataset.artFraming;
        return;
      }

      const onLoaded = imgObj => {
        if (destroyed || seq !== artLoadSeq || !imgObj) return;
        activeArtRawImg = imgObj;
        bindArtTextureForViewport(imgObj, { preserveOpacity: false });
      };

      if (typeof nextImage === "string") {
        const loader = new THREE.ImageLoader();
        loader.setCrossOrigin("anonymous");
        loader.load(
          nextImage,
          imgObj => onLoaded(imgObj),
          undefined,
          () => {
            // Fail soft if URL fails to decode
          }
        );
      } else if (
        (typeof HTMLImageElement !== "undefined" && nextImage instanceof HTMLImageElement) ||
        (typeof HTMLCanvasElement !== "undefined" && nextImage instanceof HTMLCanvasElement)
      ) {
        if (nextImage instanceof HTMLImageElement && !nextImage.complete) {
          nextImage.addEventListener("load", () => onLoaded(nextImage), { once: true });
        } else {
          onLoaded(nextImage);
        }
      }
    }

    // 2. Layered paper-doodle cutouts around the perimeter wings (world-mood aware)
    const geoCache = {
      cloud: createPaperShape(THREE, "cloud"),
      star: createPaperShape(THREE, "star"),
      sparkle: createPaperShape(THREE, "sparkle"),
      diamond: createPaperShape(THREE, "diamond"),
      crescent: createPaperShape(THREE, "crescent"),
      lantern: createPaperShape(THREE, "lantern"),
      leaf: createPaperShape(THREE, "leaf"),
      ring: createPaperShape(THREE, "ring"),
      planet: createPaperShape(THREE, "planet"),
      wave: createPaperShape(THREE, "wave"),
      hill: createPaperShape(THREE, "hill")
    };
    Object.values(geoCache).forEach(g => disposables.push(g));

    const cutoutGroup = new THREE.Group();
    scene.add(cutoutGroup);
    let cutouts = [];
    let currentLayoutPortrait = null;
    let currentLayoutDark = null;
    let currentLayoutMood = null;

    function clearCutouts() {
      for (const c of cutouts) {
        cutoutGroup.remove(c.mesh);
        c.mesh.material.dispose();
      }
      cutouts = [];
    }

    function applyWingSpread(aspect, portrait) {
      const wingSpreadX = portrait ? 1 : Math.max(0.84, Math.min(1.5, aspect / 1.6));
      for (let i = 0; i < cutouts.length; i++) {
        cutouts[i].mesh.position.x = cutouts[i].baseX * wingSpreadX;
      }
    }

    function buildCutouts(portrait, colors, mood) {
      clearCutouts();
      currentLayoutPortrait = portrait;
      currentLayoutDark = colors.dark;
      currentLayoutMood = mood;
      layer.dataset.mood = mood;
      const configs = getCutoutLayout(portrait, colors.dark, mood);
      configs.forEach((cfg, idx) => {
        const col = colors[cfg.role] || colors.primary;
        const mat = new THREE.MeshStandardMaterial({
          color: col.clone(),
          emissive: col.clone(),
          emissiveIntensity: cfg.grounded ? colors.emissiveIntensity * 0.7 : colors.emissiveIntensity,
          roughness: 0.88,
          metalness: 0.0,
          transparent: true,
          opacity: Math.min(0.85, cfg.op * colors.opacityScale)
        });
        const mesh = new THREE.Mesh(geoCache[cfg.kind] || geoCache.cloud, mat);
        mesh.position.set(cfg.x, cfg.y, cfg.z);
        mesh.scale.setScalar(cfg.s);
        const tilt = cfg.kind === "planet" ? 0.34 : 0.14;
        mesh.rotation.z = cfg.grounded ? 0 : (idx % 2 === 0 ? 1 : -1) * tilt;
        cutoutGroup.add(mesh);
        cutouts.push({
          mesh,
          role: cfg.role,
          grounded: Boolean(cfg.grounded),
          baseOp: cfg.op,
          baseX: cfg.x,
          baseY: cfg.y,
          baseRot: mesh.rotation.z,
          speed: cfg.grounded ? 0.28 + (idx % 2) * 0.08 : 0.45 + (idx % 4) * 0.16,
          phase: idx * 1.17,
          amp: cfg.grounded ? 0.05 : 0.14 + (idx % 3) * 0.05
        });
      });
    }

    function recolorScene(nextPalette, nextTheme, nextGameMode) {
      currentPalette = nextPalette;
      if (nextTheme !== undefined) currentTheme = nextTheme || "";
      if (nextGameMode !== undefined) currentGameMode = nextGameMode || "";
      palCols = computePaletteColors(THREE, nextPalette);
      const nextMood = inferWorldMood(nextPalette, currentTheme, currentGameMode);

      ambient.intensity = palCols.ambientIntensity;
      hemi.intensity = palCols.hemiIntensity;
      hemi.groundColor.set(nextPalette.surface);
      dir.intensity = palCols.dirIntensity;
      rim.intensity = palCols.rimIntensity;

      artMat.color.set(palCols.dark ? 0xe6e2f2 : 0xffffff);
      if (activeArtTex) {
        artTargetOpacity = getArtMaxOpacity();
        if (artMat.opacity > artTargetOpacity) {
          artMat.opacity = artTargetOpacity;
        }
      }

      const aspect = width > 0 && height > 0 ? width / height : 16 / 9;
      const portrait = currentLayoutPortrait ?? height > width * 1.05;

      if (activeArtRawImg && activeArtIsPortrait && portrait) {
        bindArtTextureForViewport(activeArtRawImg, { preserveOpacity: true });
      }

      if (currentLayoutDark !== palCols.dark || currentLayoutMood !== nextMood) {
        buildCutouts(portrait, palCols, nextMood);
        applyWingSpread(aspect, portrait);
      } else {
        for (const c of cutouts) {
          const col = palCols[c.role] || palCols.primary;
          c.mesh.material.color.copy(col);
          c.mesh.material.emissive.copy(col);
          c.mesh.material.emissiveIntensity = c.grounded
            ? palCols.emissiveIntensity * 0.7
            : palCols.emissiveIntensity;
          c.mesh.material.opacity = Math.min(0.85, c.baseOp * palCols.opacityScale);
        }
      }
      baseParticleOpacity = palCols.dark ? 0.74 : 0.6;
      pMat.color.copy(palCols.particle);
      pMat.opacity = baseParticleOpacity;
    }

    // 3. Soft drifting particles across depth layers
    const particleCount = mobile ? 28 : 54;
    const pPositions = new Float32Array(particleCount * 3);
    const pSeeds = new Float32Array(particleCount);
    for (let i = 0; i < particleCount; i++) {
      pPositions[i * 3] = (Math.random() - 0.5) * 13.5;
      pPositions[i * 3 + 1] = (Math.random() - 0.5) * 7.2;
      pPositions[i * 3 + 2] = -0.8 - Math.random() * 3.8;
      pSeeds[i] = Math.random() * Math.PI * 2;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute("position", new THREE.BufferAttribute(pPositions, 3));
    const pTex = new THREE.CanvasTexture(makeParticleSpriteCanvas());
    let baseParticleOpacity = palCols.dark ? 0.74 : 0.6;
    const pMat = new THREE.PointsMaterial({
      size: mobile ? 0.24 : 0.28,
      map: pTex,
      color: palCols.particle.clone(),
      transparent: true,
      opacity: baseParticleOpacity,
      depthWrite: false,
      blending: THREE.AdditiveBlending
    });
    const particles = new THREE.Points(pGeo, pMat);
    scene.add(particles);
    disposables.push(pGeo, pTex, pMat);

    // Sizing with full-bleed cover scaling & automatic portrait/landscape cutout adaptation
    let width = 0;
    let height = 0;
    function updateSize() {
      if (destroyed) return;
      const rect = layer.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width || el.clientWidth || global.innerWidth || 640));
      const h = Math.max(1, Math.round(rect.height || el.clientHeight || global.innerHeight || 360));
      const aspect = w / h;
      const portrait = h > w * 1.05;

      if (portrait !== currentLayoutPortrait) {
        const mood = currentLayoutMood || inferWorldMood(currentPalette, currentTheme, currentGameMode);
        buildCutouts(portrait, palCols, mood);
        applyWingSpread(aspect, portrait);
      }

      if (w === width && h === height) {
        if (!reduced && !paused && !rafId && el.isConnected && layer.offsetWidth > 0) {
          lastFrameMs = performance.now();
          rafId = global.requestAnimationFrame(step);
        }
        return;
      }
      width = w;
      height = h;
      camera.aspect = aspect;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);

      // Compute exact full-bleed cover scale for the 16x9 curved backdrop at z = -5.2 (+ sway margin)
      const dims = getCurrentVisibleBackdropDims();
      const coverScale = Math.max((dims.visH * 1.2) / 9, (dims.visW * 1.2) / 16);
      backdropMesh.scale.set(coverScale, coverScale, 1);

      if (activeArtRawImg && portrait !== activeArtIsPortrait) {
        bindArtTextureForViewport(activeArtRawImg, { preserveOpacity: true });
      } else {
        applyArtMeshScale(dims);
      }

      // Keep landscape perimeter cutouts hugging the outer wings from 4:3 tablets to 21:9 ultrawides
      applyWingSpread(aspect, portrait);

      if (reduced) {
        renderOnce();
      } else if (!paused && !rafId && el.isConnected) {
        lastFrameMs = performance.now();
        rafId = global.requestAnimationFrame(step);
      }
    }

    // Pointer + phone tilt tracking
    let targetX = 0;
    let targetY = 0;
    let curX = 0;
    let curY = 0;

    function onPointerMove(e) {
      if (reduced) return;
      const w = global.innerWidth || 1;
      const h = global.innerHeight || 1;
      targetX = Math.max(-1, Math.min(1, (e.clientX / w) * 2 - 1));
      targetY = Math.max(-1, Math.min(1, -((e.clientY / h) * 2 - 1)));
    }

    function onDeviceOrientation(e) {
      if (reduced) return;
      if (typeof e.gamma === "number" && typeof e.beta === "number") {
        targetX = Math.max(-1, Math.min(1, e.gamma / 30));
        targetY = Math.max(-1, Math.min(1, (e.beta - 45) / 30));
      }
    }

    function onPointerReset() {
      targetX = 0;
      targetY = 0;
    }

    function onReducedMotionChange(e) {
      reduced = Boolean(e?.matches);
      if (reduced) {
        if (rafId) {
          global.cancelAnimationFrame(rafId);
          rafId = 0;
        }
        disposePrevArt();
        if (activeArtTex) artMat.opacity = artTargetOpacity;
        renderOnce();
      } else if (!paused && !destroyed && !rafId && el.isConnected) {
        lastFrameMs = performance.now();
        rafId = global.requestAnimationFrame(step);
      }
    }

    function handleContextLost(e) {
      if (e && typeof e.preventDefault === "function") e.preventDefault();
      if (destroyed) return;
      discardSharedRenderer(renderer);
      if (typeof onContextLost === "function") {
        onContextLost({ el, image: currentImage, palette: currentPalette });
      }
    }

    renderer.domElement.addEventListener("webglcontextlost", handleContextLost, false);
    global.addEventListener("pointermove", onPointerMove, { passive: true });
    global.addEventListener("blur", onPointerReset, { passive: true });
    document.addEventListener("pointerleave", onPointerReset, { passive: true });
    global.addEventListener("deviceorientation", onDeviceOrientation, { passive: true });
    global.addEventListener("resize", updateSize, { passive: true });
    if (reducedQuery?.addEventListener) {
      reducedQuery.addEventListener("change", onReducedMotionChange);
    }

    let resizeObserver = null;
    if (typeof ResizeObserver === "function") {
      resizeObserver = new ResizeObserver(updateSize);
      resizeObserver.observe(layer);
    }

    // Render loop with visibility pause & 30 fps mobile cap
    let rafId = 0;
    let destroyed = false;
    let paused = Boolean(document.hidden);
    let lastFrameMs = 0;
    const minFrameGap = mobile ? 1000 / 30 : 0;
    const startMs = performance.now();

    function renderOnce() {
      if (destroyed) return;
      renderer.render(scene, camera);
    }

    function step(now) {
      if (destroyed || paused || reduced || !el.isConnected) {
        rafId = 0;
        return;
      }
      if (layer.offsetWidth === 0 && layer.offsetHeight === 0) {
        rafId = 0;
        return;
      }
      rafId = global.requestAnimationFrame(step);
      if (minFrameGap && now - lastFrameMs < minFrameGap) return;
      const dt = Math.min(0.08, (now - (lastFrameMs || now)) / 1000);
      lastFrameMs = now;
      const t = (now - startMs) * 0.001;

      // Smooth art fade-in & zero-flash outgoing cross-fade cleanup
      if (artMat.opacity < artTargetOpacity) {
        artMat.opacity = Math.min(artTargetOpacity, artMat.opacity + dt * 1.5);
      }
      if (prevArtTex && prevArtMesh.visible) {
        if (artTargetOpacity > 0 && artMat.opacity >= artTargetOpacity - 0.01) {
          disposePrevArt();
        } else if (artTargetOpacity > 0) {
          const progress = Math.min(1, artMat.opacity / artTargetOpacity);
          prevArtMat.opacity = Math.max(0, artTargetOpacity * (1 - progress * 0.45));
        }
      }

      // Gentle camera sway + pointer/tilt parallax
      curX += (targetX - curX) * Math.min(1, dt * 3.2);
      curY += (targetY - curY) * Math.min(1, dt * 3.2);
      camera.position.x = Math.sin(t * 0.28) * 0.26 + curX * 0.44;
      camera.position.y = Math.cos(t * 0.22) * 0.15 + curY * 0.28;
      camera.lookAt(0, 0, -2.5);

      // Paper-doodle gentle bobbing & subtle 3D bevel flutter
      for (let i = 0; i < cutouts.length; i++) {
        const c = cutouts[i];
        c.mesh.position.y = c.baseY + Math.sin(t * c.speed + c.phase) * c.amp;
        if (!c.grounded) {
          c.mesh.rotation.z = c.baseRot + Math.sin(t * c.speed * 0.7 + c.phase) * 0.08;
          c.mesh.rotation.y = Math.sin(t * c.speed * 0.52 + c.phase) * 0.18;
        }
      }

      // World-matched atmospheric particle drift & gentle shimmer
      const arr = pGeo.attributes.position.array;
      const mood = currentLayoutMood || "dreamy";
      const driftY =
        mood === "space"
          ? 0.02
          : mood === "ocean"
            ? 0.2
            : mood === "lantern" || mood === "warm"
              ? 0.15
              : 0.11;
      const swayX =
        mood === "space"
          ? 0.012
          : mood === "ocean"
            ? 0.075
            : mood === "nature" || mood === "dreamy"
              ? 0.06
              : 0.04;
      const swayFreq = mood === "ocean" ? 0.95 : mood === "space" ? 0.3 : 0.55;
      for (let i = 0; i < particleCount; i++) {
        arr[i * 3 + 1] += dt * driftY;
        arr[i * 3] += Math.sin(t * swayFreq + pSeeds[i]) * dt * swayX;
        if (arr[i * 3 + 1] > 3.8) arr[i * 3 + 1] = -3.8;
      }
      pGeo.attributes.position.needsUpdate = true;
      const shimmerDepth = mood === "space" || mood === "lantern" ? 0.18 : 0.13;
      const shimmerRate = mood === "space" ? 1.85 : 1.35;
      pMat.opacity = baseParticleOpacity * (1 - shimmerDepth + shimmerDepth * Math.sin(t * shimmerRate));

      renderer.render(scene, camera);
    }

    function onVisibilityChange() {
      paused = Boolean(document.hidden);
      if (paused && rafId) {
        global.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!paused && !reduced && !destroyed && !rafId && el.isConnected) {
        lastFrameMs = performance.now();
        rafId = global.requestAnimationFrame(step);
      }
    }

    document.addEventListener("visibilitychange", onVisibilityChange);

    applyArtTexture(image);
    updateSize();
    renderOnce();
    if (!reduced && !paused) {
      rafId = global.requestAnimationFrame(step);
    }

    return {
      el,
      mode: "webgl",
      layer,
      update({ image: nextImage, palette: nextPalette, theme: nextTheme, gameMode: nextGameMode }) {
        const themeChanged = nextTheme !== undefined && String(nextTheme || "") !== currentTheme;
        const modeChanged = nextGameMode !== undefined && String(nextGameMode || "") !== currentGameMode;
        if (nextPalette) {
          const p = normalizePalette(nextPalette);
          const palChanged = !palettesEqual(p, currentPalette);
          if (palChanged) {
            layer.style.background = `linear-gradient(180deg, ${p.bg} 0%, ${p.surface} 65%, ${p.bg} 100%)`;
            const nextGrad = new THREE.CanvasTexture(makeGradientCanvas(p));
            nextGrad.colorSpace = THREE.SRGBColorSpace;
            nextGrad.minFilter = THREE.LinearFilter;
            nextGrad.generateMipmaps = false;
            backdropMat.map = nextGrad;
            backdropMat.needsUpdate = true;
            if (gradTex) gradTex.dispose();
            gradTex = nextGrad;
            recolorScene(p, nextTheme, nextGameMode);
          } else if (themeChanged || modeChanged) {
            recolorScene(currentPalette, nextTheme, nextGameMode);
          }
        } else if (themeChanged || modeChanged) {
          recolorScene(currentPalette, nextTheme, nextGameMode);
        }
        if (nextImage !== undefined) {
          applyArtTexture(nextImage);
        }
        if (reduced) renderOnce();
      },
      destroy() {
        destroyed = true;
        if (rafId) global.cancelAnimationFrame(rafId);
        renderer.domElement.removeEventListener("webglcontextlost", handleContextLost, false);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        global.removeEventListener("pointermove", onPointerMove);
        global.removeEventListener("blur", onPointerReset);
        document.removeEventListener("pointerleave", onPointerReset);
        global.removeEventListener("deviceorientation", onDeviceOrientation);
        global.removeEventListener("resize", updateSize);
        if (reducedQuery?.removeEventListener) {
          reducedQuery.removeEventListener("change", onReducedMotionChange);
        }
        if (resizeObserver) resizeObserver.disconnect();
        clearCutouts();
        if (gradTex) {
          gradTex.dispose();
          gradTex = null;
        }
        disposePrevArt();
        if (activeArtTex) {
          activeArtTex.dispose();
          activeArtTex = null;
        }
        activeArtRawImg = null;
        for (const d of disposables) {
          try {
            d.dispose();
          } catch {
            // Ignore disposal errors
          }
        }
        // Detach shared renderer cleanly without forcing context loss so rapid stage opens
        // never hit Chromium's per-tab WebGL context limit or leak GPU memory.
        try {
          renderer.renderLists?.dispose?.();
          renderer.domElement?.remove?.();
        } catch {
          // Ignore detach errors
        }
        layer.remove();
      }
    };
  }

  function clearPending() {
    if (pendingMount) {
      try {
        pendingMount.placeholder?.destroy();
      } catch {
        // Fail soft
      }
      pendingMount = null;
    }
  }

  function unmount() {
    mountSeq += 1;
    clearPending();
    if (active) {
      try {
        active.destroy();
      } catch {
        // Fail soft
      }
      active = null;
    }
  }

  async function mount(el, opts = {}) {
    try {
      if (!el || typeof el.prepend !== "function") return null;
      const hasPaletteOpt = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "palette"));
      const hasImageOpt = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "image"));
      const hasThemeOpt = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "theme"));
      const hasModeOpt = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "gameMode"));
      const palette = normalizePalette(opts?.palette);
      const image = hasImageOpt ? opts.image : null;
      const theme = hasThemeOpt ? String(opts.theme || "") : "";
      const gameMode = hasModeOpt ? String(opts.gameMode || "") : "";

      // Update in place if already mounted on the same container
      if (active && active.el === el) {
        active.update({
          image: hasImageOpt ? opts.image : undefined,
          palette: hasPaletteOpt ? palette : undefined,
          theme: hasThemeOpt ? theme : undefined,
          gameMode: hasModeOpt ? gameMode : undefined
        });
        return { mode: active.mode };
      }

      // If Three.js is currently lazy-loading for this same container, update pending state in place
      if (pendingMount && pendingMount.el === el) {
        if (hasPaletteOpt) pendingMount.palette = palette;
        if (hasImageOpt) pendingMount.image = opts.image;
        if (hasThemeOpt) pendingMount.theme = theme;
        if (hasModeOpt) pendingMount.gameMode = gameMode;
        pendingMount.placeholder?.update({
          image: hasImageOpt ? pendingMount.image : undefined,
          palette: hasPaletteOpt ? pendingMount.palette : undefined
        });
        return await pendingMount.promise;
      }

      unmount();
      const token = ++mountSeq;

      if (!hasWebGL()) {
        active = mountFlatFallback(el, { image, palette });
        return { mode: "flat" };
      }

      // Mount an instant CSS/image placeholder immediately so there is zero flash while three.js loads
      const placeholder = mountFlatFallback(el, { image, palette });
      const state = { el, image, palette, theme, gameMode, placeholder, promise: null };

      state.promise = (async () => {
        const THREE = await loadThree();
        if (token !== mountSeq) {
          placeholder.destroy();
          return null;
        }

        const finalImage = state.image;
        const finalPalette = state.palette;
        const finalTheme = state.theme;
        const finalGameMode = state.gameMode;

        if (!THREE) {
          pendingMount = null;
          active = placeholder;
          return { mode: "flat" };
        }

        try {
          const diorama = mountWebGLDiorama(
            THREE,
            el,
            { image: finalImage, palette: finalPalette, theme: finalTheme, gameMode: finalGameMode },
            lostState => {
              if (active === diorama) {
                diorama.destroy();
                active = mountFlatFallback(lostState.el, {
                  image: lostState.image,
                  palette: lostState.palette
                });
              }
            }
          );
          placeholder.destroy();
          pendingMount = null;
          active = diorama;
          return { mode: "webgl" };
        } catch {
          pendingMount = null;
          active = placeholder;
          return { mode: "flat" };
        }
      })();

      pendingMount = state;
      return await state.promise;
    } catch {
      return null;
    }
  }

  function setImage(image, palette, opts = {}) {
    try {
      const hasPalette = Boolean(palette && typeof palette === "object");
      const nextPalette = hasPalette ? normalizePalette(palette) : undefined;
      const hasTheme = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "theme"));
      const hasMode = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "gameMode"));
      const nextTheme = hasTheme ? String(opts.theme || "") : undefined;
      const nextGameMode = hasMode ? String(opts.gameMode || "") : undefined;
      if (active) {
        active.update({
          image: image ?? null,
          palette: nextPalette,
          theme: nextTheme,
          gameMode: nextGameMode
        });
        return true;
      }
      if (pendingMount) {
        pendingMount.image = image ?? null;
        if (hasPalette) pendingMount.palette = nextPalette;
        if (hasTheme) pendingMount.theme = nextTheme;
        if (hasMode) pendingMount.gameMode = nextGameMode;
        pendingMount.placeholder?.update({
          image: pendingMount.image,
          palette: nextPalette
        });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  function setPalette(palette, opts = {}) {
    try {
      if (!palette || typeof palette !== "object") return false;
      const nextPalette = normalizePalette(palette);
      const hasTheme = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "theme"));
      const hasMode = Boolean(opts && Object.prototype.hasOwnProperty.call(opts, "gameMode"));
      const nextTheme = hasTheme ? String(opts.theme || "") : undefined;
      const nextGameMode = hasMode ? String(opts.gameMode || "") : undefined;
      if (active) {
        active.update({
          palette: nextPalette,
          theme: nextTheme,
          gameMode: nextGameMode
        });
        return true;
      }
      if (pendingMount) {
        pendingMount.palette = nextPalette;
        if (hasTheme) pendingMount.theme = nextTheme;
        if (hasMode) pendingMount.gameMode = nextGameMode;
        pendingMount.placeholder?.update({ palette: nextPalette });
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  global.SketchScene3D = {
    mount,
    unmount,
    setImage,
    setPalette
  };
})(window);
