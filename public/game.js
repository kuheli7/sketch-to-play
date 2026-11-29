/**
 * Sketch-to-Play Multi-Genre 2.5D & 60fps Canvas Game Engine Core (window.SketchGame)
 * Mode implementations register on window.SketchModes from public/modes/*.js:
 *   - maze.js: quest, treasure, chase, rush
 *   - racer.js: racer (Drift Racer)
 *   - platformer.js: platformer (Side-View Mario-style)
 *   - blaster.js: blaster (Laser Arena)
 *   - Custom Any-Game Sandbox: custom (delegated to window.SketchArcade with automatic fallback)
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  // Soft muted Screen 5 default palette (gentle wisteria-purple blocks on warm lavender paper)
  const DEFAULT_SCREEN5_COLORS = {
    isDefaultTheme: true,
    isDarkFloor: false,
    wallTop: "#967BBF",
    wallTopLight: "#A78FCE",
    wallTopDark: "#8368AE",
    wallSideRight: "#7B62A4",
    wallFront: "#6B5494",
    floorA: "#F7F4FB",
    floorB: "#F1ECF8",
    gridLine: "rgba(131, 104, 174, 0.16)",
    heroCol: "#539EB8",
    foeCol: "#CF6D7E",
    goldCol: "#DFAA44",
    sageCol: "#5B9B7E",
    inkCol: "#342852",
    accentInk: "#FFFFFF"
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

  function mixHex(hexA, hexB, t = 0.5) {
    const a = parseHexRgb(hexA);
    const b = parseHexRgb(hexB);
    if (!a || !b) return hexA || hexB || "#967BBF";
    const k = Math.max(0, Math.min(1, t));
    return rgbToHex(
      a[0] + (b[0] - a[0]) * k,
      a[1] + (b[1] - a[1]) * k,
      a[2] + (b[2] - a[2]) * k
    );
  }

  function colorToRgba(color, alpha = 1) {
    const a = Math.max(0, Math.min(1, alpha));
    const rgb = parseHexRgb(color);
    if (rgb) return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a.toFixed(3)})`;
    if (typeof color === "string") {
      const m = color.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
      if (m) return `rgba(${m[1]}, ${m[2]}, ${m[3]}, ${a.toFixed(3)})`;
    }
    return `rgba(247, 244, 251, ${a.toFixed(3)})`;
  }

  function relativeLuminance(color) {
    const rgb = parseHexRgb(color);
    if (!rgb) return 0.85;
    const toLin = v => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2]);
  }

  function isDarkColor(color) {
    return relativeLuminance(color) < 0.24;
  }

  function isCustomCoinSprite(sprite) {
    if (typeof sprite !== "string") return false;
    const s = sprite.trim();
    return Boolean(s && s !== "🪙" && s !== "o");
  }

  function bfsShortestLen(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;
    const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
    const q = [[start.x, start.y]];
    dist[start.y][start.x] = 0;
    let head = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];
    while (head < q.length) {
      const [cx, cy] = q[head++];
      if (cx === goal.x && cy === goal.y) return dist[cy][cx];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (grid[ny][nx] === "#" || dist[ny][nx] !== -1) continue;
        dist[ny][nx] = dist[cy][cx] + 1;
        q.push([nx, ny]);
      }
    }
    return 18;
  }

  function mount(canvas, callbacks = {}) {
    const ctx = canvas.getContext("2d");

    let viewW = Math.max(160, canvas.width || 640);
    let viewH = Math.max(120, canvas.height || 420);
    let dpr = 1;
    let inRender = false;
    let backdropToken = 0;

    // Logical-pixel facade for modes (racer, platformer, blaster, maze) so S.canvas.width/height
    // stay in CSS logical pixels while the real DOM canvas backing store scales cleanly with DPR.
    const logicalCanvas =
      typeof Proxy === "function"
        ? new Proxy(canvas, {
            get(target, prop) {
              if (prop === "width") return viewW;
              if (prop === "height") return viewH;
              const val = Reflect.get(target, prop, target);
              return typeof val === "function" ? val.bind(target) : val;
            }
          })
        : canvas;

    const S = {
      canvas: logicalCanvas,
      rawCanvas: canvas,
      ctx,
      viewW,
      viewH,
      dpr,
      sourceGrid: [],
      playGrid: [],
      currentLevelObj: null,
      mode: "quest",
      physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
      sprites: { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },

      // Shared HUD / lifecycle state
      startPos: { x: 1, y: 1 },
      finishPos: { x: 2, y: 1 },
      coinsGot: 0,
      coinsTotal: 0,
      deaths: 0,
      startTs: Date.now(),
      elapsed: 0,
      rushLimitSec: 30,
      rushBonusSec: 0,
      finished: false,
      paused: false,
      silentPause: false,
      hasActivePlay: false,
      activePlayTime: 0,
      heroImage: null,
      backdrop: null,
      backdropAlpha: 0,
      backdropExternal: false,
      hasBackdrop: false,
      paletteOriginTheme: null,
      lastPaletteRef: null,
      ignoreStalePalette: false,
      particles: [],
      confetti: [],
      popups: [],

      // Juice / effects state
      shakeTime: 0,
      shakeDuration: 0.25,
      shakeMag: 0,
      flashTime: 0,
      flashDuration: 0.25,
      flashColor: "#CF6D7E",
      winData: null,
      lossData: null,

      // 60fps Continuous Input State
      held: { left: false, right: false, up: false, down: false, action: false },
      heldOrder: [],
      isRepeatInput: false,
      actionQueued: false,
      jumpQueued: false,

      // Mode-specific state containers (initialized by each mode's init())
      player: { x: 1, y: 1, vx: 1, vy: 1, faceX: 1, faceY: 0, hop: 0 },
      foes: [],
      car: null,
      skids: [],
      plat: null,
      platFoes: [],
      ship: null,
      bullets: [],
      foeBullets: [],
      blasterFoes: [],
      foesRemaining: 0
    };

    let rafId = null;
    let tickId = null;
    let lastFrameTs = performance.now();
    let pauseStartTs = null;
    let hiddenStartTs = null;
    let arcadeHost = null;
    let activeModeHandler = null;
    let stageActiveOverride = null;
    let touchOrigin = null;
    const tapPulseTimers = Object.create(null);
    let customStepReleaseTimer = null;
    const reducedMotionQuery =
      typeof global.matchMedia === "function"
        ? global.matchMedia("(prefers-reduced-motion: reduce)")
        : null;

    let wallStampCache = null;

    function clearTapPulseTimers() {
      for (const k of Object.keys(tapPulseTimers)) {
        clearTimeout(tapPulseTimers[k]);
        delete tapPulseTimers[k];
      }
      if (customStepReleaseTimer) {
        clearTimeout(customStepReleaseTimer);
        customStepReleaseTimer = null;
      }
    }

    function hasExternalStageBackdrop() {
      if (S.backdropExternal) return true;
      if (canvas.id === "lensCanvas") return false;
      if (!document.body?.classList?.contains("is-stage-mode")) return false;
      const stageBg = document.getElementById("stageBackdrop");
      if (!stageBg) return false;
      if (stageBg.classList.contains("has-3d")) return true;
      const bgImg = document.getElementById("stageBackdropImg");
      return Boolean(bgImg && !bgImg.hidden && bgImg.classList.contains("loaded"));
    }

    function isCanvasHidden() {
      if (document.hidden) return true;
      if (!canvas.isConnected) return true;
      if (canvas.offsetParent !== null) return false;
      // position: fixed elements have offsetParent === null even while visible in a full-screen stage
      const rect = canvas.getBoundingClientRect();
      return rect.width < 1 || rect.height < 1;
    }

    function clearHeldInputs() {
      clearTapPulseTimers();
      S.held = { left: false, right: false, up: false, down: false, action: false };
      S.heldOrder = [];
      S.isRepeatInput = false;
    }

    function onVisibilityChange() {
      if (document.hidden) {
        if (hiddenStartTs === null) hiddenStartTs = Date.now();
        clearHeldInputs();
      } else if (hiddenStartTs !== null) {
        if (!S.paused && !S.finished) {
          S.startTs += Math.max(0, Date.now() - hiddenStartTs);
        }
        hiddenStartTs = null;
        lastFrameTs = performance.now();
      }
    }

    function onWindowBlur() {
      clearHeldInputs();
    }

    document.addEventListener("visibilitychange", onVisibilityChange);
    global.addEventListener("blur", onWindowBlur);

    function getFoeIntervalMs() {
      const diffScale = Number(S.currentLevelObj?.difficultyScale);
      const stageNum = Math.max(1, Math.min(5, Math.round(Number(S.currentLevelObj?.currentStage) || 1)));
      const stagePace = 1 + (stageNum - 1) * 0.04;
      const rawScale =
        Number.isFinite(diffScale) && diffScale > 0
          ? diffScale
          : stagePace;
      const clamped = Math.max(0.76, Math.min(1.36, rawScale));
      S.foeTickScale = clamped;
      return Math.round(440 / clamped);
    }

    function startFoeTicker() {
      if (tickId || S.paused || S.finished || S.mode === "custom") return;
      tickId = setInterval(moveFoes, getFoeIntervalMs());
    }

    function stopFoeTicker() {
      if (tickId) {
        clearInterval(tickId);
        tickId = null;
      }
    }

    function getModeHandler(m = S.mode) {
      return global.SketchModes?.[m] || global.SketchModes?.quest || null;
    }

    function isMazeMode(m = S.mode) {
      return Boolean(getModeHandler(m)?.isDiscreteMaze);
    }

    function getLayout() {
      const rows = S.playGrid.length || 7;
      const cols = (S.playGrid[0] && S.playGrid[0].length) || 12;
      const pad = Math.min(18, Math.max(10, Math.round(Math.min(viewW, viewH) * 0.032)));
      const reserveMazeHud = isMazeMode() && canvas.id !== "lensCanvas" && viewH >= 190;
      const hasTopModeBadge =
        reserveMazeHud && (S.mode === "rush" || S.mode === "treasure" || S.mode === "chase");
      const topPad = hasTopModeBadge ? Math.max(pad, 34) : pad;
      const botPad = reserveMazeHud ? Math.max(pad, 32) : pad;
      const availW = Math.max(40, viewW - pad * 2);
      const availH = Math.max(40, viewH - topPad - botPad);
      const tile = Math.max(8, Math.floor(Math.min(availW / cols, availH / rows)));
      const offX = (viewW - cols * tile) / 2;
      const offY = topPad + (availH - rows * tile) / 2;
      return { tile, offX, offY };
    }

    function burst(gx, gy, color) {
      const { tile, offX, offY } = getLayout();
      const speedScale = Math.max(0.75, Math.min(1.6, tile / 44));
      for (let i = 0; i < 14; i++) {
        const ang = (Math.PI * 2 * i) / 14;
        S.particles.push({
          x: offX + gx * tile,
          y: offY + gy * tile,
          vx: Math.cos(ang) * (1.3 + Math.random() * 2.2) * speedScale,
          vy: Math.sin(ang) * (1.3 + Math.random() * 2.2) * speedScale,
          r: Math.max(3, Math.min(6, tile * 0.09)),
          life: 24,
          color
        });
      }
    }

    function spawnWinConfetti() {
      const palette = ["#967BBF", "#DFAA44", "#5B9B7E", "#539EB8", "#D488A8", "#DF9668"];
      S.confetti = [];
      for (let i = 0; i < 42; i++) {
        S.confetti.push({
          x: Math.random() * viewW,
          y: -10 - Math.random() * viewH * 0.45,
          vx: (Math.random() - 0.5) * 90,
          vy: 55 + Math.random() * 95,
          size: 5 + Math.random() * 5,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 7,
          color: palette[i % palette.length]
        });
      }
    }

    function addPopup(gx, gy, text, color = "#DFAA44", scale = 1) {
      const { tile, offX, offY } = getLayout();
      const rawX = offX + gx * tile;
      const rawY = offY + gy * tile;
      const safeScale = Math.max(0.85, Math.min(1.4, Number(scale) || 1));
      const px = Math.max(48, Math.min(viewW - 48, rawX));
      let py = Math.max(22, Math.min(viewH - 16, rawY));
      // Prevent simultaneous popups on the same tile (e.g. Dash + 3x! Combo) from colliding
      for (let attempt = 0; attempt < 3; attempt++) {
        const collides = S.popups.some(
          p => p.life > 18 && Math.abs(p.x - px) < 88 && Math.abs(p.y - py) < 19
        );
        if (!collides) break;
        py = py >= 42 ? py - 21 : py + 21;
      }
      S.popups.push({
        x: px,
        y: Math.max(18, Math.min(viewH - 14, py)),
        text: String(text ?? ""),
        color: color || "#DFAA44",
        scale: safeScale,
        life: 38,
        maxLife: 38
      });
    }

    function shake(strength = 6) {
      if (reducedMotionQuery?.matches) return;
      const raw = strength === undefined ? 6 : Number(strength) || 0;
      if (raw <= 0) return;
      const mag = Math.max(1.5, Math.min(20, raw));
      S.shakeMag = Math.max(S.shakeMag, mag);
      S.shakeDuration = Math.min(0.45, 0.2 + mag * 0.015);
      S.shakeTime = Math.max(S.shakeTime, S.shakeDuration);
    }

    function flash(color = "#CF6D7E") {
      S.flashColor = color || "#CF6D7E";
      S.flashDuration = 0.26;
      S.flashTime = S.flashDuration;
    }

    function pop(gx, gy, text, color, scale) {
      addPopup(gx, gy, text, color || "#DFAA44", scale);
    }

    function hasBackdrop() {
      return hasExternalStageBackdrop() || isDrawableImage(S.backdrop);
    }

    function getViewSize() {
      return { width: viewW, height: viewH, dpr };
    }

    function isGoalLocked() {
      return Boolean(getModeHandler()?.isGoalLocked?.(S));
    }

    function emitHud() {
      const handler = getModeHandler();
      const extras = handler?.getHudExtras?.(S) || {};
      callbacks.onHudUpdate?.({
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        deaths: S.deaths,
        timeSec: S.elapsed,
        timeLeftSec: null,
        mode: S.mode,
        locked: isGoalLocked(),
        actionReady: true,
        lap: null,
        lapsTotal: null,
        foesRemaining: null,
        ...extras
      });
    }

    function isWallAt(gx, gy) {
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      if (iy < 0 || iy >= S.playGrid.length || ix < 0 || ix >= S.playGrid[0].length) return true;
      return S.playGrid[iy][ix] === "#";
    }

    function rectHitsWall(cx, cy, halfW, halfH) {
      const xs = [cx - halfW, cx + halfW];
      const ys = [cy - halfH, cy + halfH];
      for (const x of xs) {
        for (const y of ys) {
          if (isWallAt(x, y)) return true;
        }
      }
      return false;
    }

    function drawEmoji(emoji, x, y, pxSize) {
      ctx.save();
      ctx.fillStyle = "#000000";
      ctx.font = `${Math.round(pxSize)}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(emoji, x, y);
      ctx.restore();
    }

    function isDrawableImage(img) {
      if (!img) return false;
      if (img.complete === false) return false;
      const w = img.naturalWidth !== undefined ? img.naturalWidth : img.width;
      const h = img.naturalHeight !== undefined ? img.naturalHeight : img.height;
      return w > 0 && h > 0;
    }

    function drawFallbackHero25D(drawSize) {
      const r = Math.max(7.5, drawSize * 0.48);
      const rx = r * 1.05;
      const ry = r * 0.9;
      const headY = r * 0.08;
      const lw = Math.max(1.25, r * 0.135);

      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // Soft grounded drop shadow
      ctx.fillStyle = "rgba(38, 24, 68, 0.24)";
      ctx.beginPath();
      ctx.ellipse(0, headY + ry * 0.92, rx * 0.8, ry * 0.26, 0, 0, Math.PI * 2);
      ctx.fill();

      // Pointed kitty ears with pastel-pink inner triangles
      for (const side of [-1, 1]) {
        ctx.fillStyle = "#FFFDF9";
        ctx.strokeStyle = "#312E81";
        ctx.lineWidth = lw;
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.82, headY - ry * 0.24);
        ctx.quadraticCurveTo(side * rx * 0.9, headY - ry * 0.82, side * rx * 0.72, headY - ry * 1.14);
        ctx.quadraticCurveTo(side * rx * 0.46, headY - ry * 1.0, side * rx * 0.2, headY - ry * 0.74);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#F9A8D4";
        ctx.beginPath();
        ctx.moveTo(side * rx * 0.7, headY - ry * 0.38);
        ctx.lineTo(side * rx * 0.66, headY - ry * 0.9);
        ctx.lineTo(side * rx * 0.36, headY - ry * 0.68);
        ctx.closePath();
        ctx.fill();
      }

      // Cream-white (#FFFDF9) plump 2.5D head with subtle lavender chin bevel & #312E81 stroke
      ctx.fillStyle = "#FFFDF9";
      ctx.beginPath();
      ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.beginPath();
      ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
      ctx.clip();
      ctx.fillStyle = "rgba(221, 214, 254, 0.42)";
      ctx.beginPath();
      ctx.ellipse(0, headY + ry * 0.32, rx * 1.02, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#FFFDF9";
      ctx.beginPath();
      ctx.ellipse(0, headY - ry * 0.06, rx * 0.98, ry * 0.86, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = "#312E81";
      ctx.lineWidth = lw;
      ctx.beginPath();
      ctx.ellipse(0, headY, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Cute lavender aviator goggles perched on the forehead
      const goggleY = headY - ry * 0.48;
      ctx.strokeStyle = "#312E81";
      ctx.lineWidth = Math.max(1.2, lw * 0.95);
      ctx.beginPath();
      ctx.moveTo(-rx * 0.86, headY - ry * 0.32);
      ctx.quadraticCurveTo(0, goggleY - ry * 0.14, rx * 0.86, headY - ry * 0.32);
      ctx.stroke();

      ctx.fillStyle = "#A78BFA";
      ctx.strokeStyle = "#312E81";
      ctx.lineWidth = Math.max(1, lw * 0.78);
      ctx.beginPath();
      ctx.roundRect(-rx * 0.12, goggleY - ry * 0.09, rx * 0.24, ry * 0.18, ry * 0.08);
      ctx.fill();
      ctx.stroke();

      for (const side of [-1, 1]) {
        const grx = r * 0.34;
        const gry = r * 0.24;
        ctx.save();
        ctx.translate(side * rx * 0.37, goggleY);
        ctx.rotate(side * 0.13);

        ctx.fillStyle = "#A78BFA";
        ctx.strokeStyle = "#312E81";
        ctx.lineWidth = Math.max(1.05, lw * 0.82);
        ctx.beginPath();
        ctx.ellipse(0, 0, grx, gry, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = "#DDD6FE";
        ctx.beginPath();
        ctx.ellipse(0, 0, grx * 0.7, gry * 0.66, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(-grx * 0.22, -gry * 0.2, Math.max(0.85, r * 0.072), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Rosy pink cheek ovals (#F9A8D4)
      ctx.fillStyle = "#F9A8D4";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * rx * 0.56, headY + ry * 0.24, r * 0.18, r * 0.105, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy #312E81 oval eyes with white sparkle catchlights
      for (const side of [-1, 1]) {
        const ex = side * rx * 0.34;
        const ey = headY + ry * 0.09;
        ctx.fillStyle = "#312E81";
        ctx.beginPath();
        ctx.ellipse(ex, ey, Math.max(1.2, r * 0.125), Math.max(1.45, r * 0.16), 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(ex - r * 0.038, ey - r * 0.052, Math.max(0.75, r * 0.055), 0, Math.PI * 2);
        ctx.fill();
      }

      // Tiny :3 cat mouth
      const mw = Math.max(1.1, r * 0.125);
      const my = headY + ry * 0.19;
      ctx.strokeStyle = "#312E81";
      ctx.lineWidth = Math.max(1.05, r * 0.095);
      ctx.beginPath();
      ctx.arc(-mw, my, mw, Math.PI * 0.88, 0, true);
      ctx.arc(mw, my, mw, Math.PI, Math.PI * 0.12, true);
      ctx.stroke();

      ctx.restore();
    }

    function drawHero(x, y, size = 24, angle = 0) {
      const drawSize = Math.max(12, Number(size) || 24);
      ctx.save();
      ctx.translate(x, y);
      if (angle) ctx.rotate(angle);
      if (isDrawableImage(S.heroImage)) {
        try {
          const iw = S.heroImage.naturalWidth || S.heroImage.width;
          const ih = S.heroImage.naturalHeight || S.heroImage.height;
          const imgSource = S.heroImage?.dataset?.source || "";
          const isCleanSprite = imgSource === "kawaii-hero" || imgSource === "ai-character";
          if (isCleanSprite) {
            const maxDim = Math.max(16, drawSize * 1.48);
            const scale = maxDim / Math.max(iw, ih);
            const dw = iw * scale;
            const dh = ih * scale;

            // Soft grounded ambient shadow
            ctx.fillStyle = "rgba(38, 24, 68, 0.24)";
            ctx.beginPath();
            ctx.ellipse(0, dh * 0.3, Math.max(4, dw * 0.33), Math.max(2, dh * 0.12), 0, 0, Math.PI * 2);
            ctx.fill();

            // Subtle warm halo glow so crisp #312E81 linework pops on every board
            const haloR = maxDim * 0.45;
            const halo = ctx.createRadialGradient(0, 0, haloR * 0.16, 0, 0, haloR);
            halo.addColorStop(0, "rgba(255, 250, 245, 0.3)");
            halo.addColorStop(0.65, "rgba(221, 214, 254, 0.14)");
            halo.addColorStop(1, "rgba(221, 214, 254, 0)");
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(0, 0, haloR, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.imageSmoothingEnabled = true;
            if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
            ctx.shadowColor = "rgba(49, 46, 129, 0.26)";
            ctx.shadowBlur = 6;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 2;
            ctx.drawImage(S.heroImage, -dw / 2, -dh / 2, dw, dh);
            ctx.restore();
          } else {
            const maxDim = Math.max(12, drawSize * 1.2);
            const scale = maxDim / Math.max(iw, ih);
            const dw = iw * scale;
            const dh = ih * scale;
            // Soft die-cut vinyl sticker backing hugging the kid's drawing aspect ratio
            const minAxis = Math.max(dw, dh) * 0.42;
            const stickerRx = Math.max(minAxis, dw * 0.56);
            const stickerRy = Math.max(minAxis, dh * 0.56);
            ctx.save();
            ctx.shadowColor = "rgba(35, 34, 43, 0.24)";
            ctx.shadowBlur = 5;
            ctx.shadowOffsetY = 2;
            ctx.fillStyle = "rgba(255, 255, 255, 0.92)";
            ctx.beginPath();
            ctx.ellipse(0, 0, stickerRx, stickerRy, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.shadowColor = "transparent";
            ctx.strokeStyle = "rgba(131, 104, 174, 0.28)";
            ctx.lineWidth = 1.2;
            ctx.stroke();
            ctx.restore();
            ctx.imageSmoothingEnabled = true;
            if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
            ctx.drawImage(S.heroImage, -dw / 2, -dh / 2, dw, dh);
          }
        } catch {
          drawFallbackHero25D(drawSize);
        }
      } else {
        drawFallbackHero25D(drawSize);
      }
      ctx.restore();
    }

    function triggerWin(starsOverride) {
      if (S.finished) return;
      S.finished = true;
      stopFoeTicker();
      S.elapsed = Math.max(0, Math.floor((Date.now() - S.startTs) / 1000));
      const stars =
        starsOverride ??
        (S.deaths === 0 && (S.coinsTotal === 0 || S.coinsGot >= S.coinsTotal)
          ? 3
          : S.deaths <= 2
            ? 2
            : 1);
      S.winData = {
        stars,
        timeSec: S.elapsed,
        deaths: S.deaths,
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        t: 0
      };
      spawnWinConfetti();
      flash("#5B9B7E");
      if (canvas.id !== "lensCanvas") {
        global.SketchSFX?.play("win");
      }
      emitHud();
      callbacks.onWin?.({
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        deaths: S.deaths,
        timeSec: S.elapsed,
        stars,
        mode: S.mode
      });
    }

    function triggerLoss(reason = "Time's up!") {
      if (S.finished) return;
      S.finished = true;
      stopFoeTicker();
      S.elapsed = Math.max(0, Math.floor((Date.now() - S.startTs) / 1000));
      S.lossData = {
        reason: String(reason || "Time's up!"),
        timeSec: S.elapsed,
        deaths: S.deaths,
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        t: 0
      };
      shake(6);
      flash("#CF6D7E");
      if (canvas.id !== "lensCanvas") {
        global.SketchSFX?.play("hurt");
      }
      emitHud();
      callbacks.onLoss?.({
        reason,
        deaths: S.deaths,
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        timeSec: S.elapsed,
        mode: S.mode
      });
    }

    function triggerDeath(respawn = true) {
      if (S.finished) return;
      S.deaths++;
      global.SketchSFX?.resetCoinStreak?.();
      if (isMazeMode()) {
        clearHeldInputs();
      }
      const handler = getModeHandler();
      const pos = handler?.getHeroPos?.(S) || { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
      burst(pos.x, pos.y, "#CF6D7E");
      shake(8);
      flash("#CF6D7E");
      if (canvas.id !== "lensCanvas") {
        global.SketchSFX?.play("hurt");
      }
      handler?.onDeath?.(S, api, respawn);
      callbacks.onDeath?.({ deaths: S.deaths });
      emitHud();
    }

    function drawGroundShadow(cx, cy, rx, ry, alpha = 0.2) {
      ctx.save();
      ctx.fillStyle = `rgba(26, 20, 42, ${Math.max(0, Math.min(0.5, alpha)).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(2, rx), Math.max(1.5, ry), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    const api = {
      getLayout,
      getViewSize,
      hasBackdrop,
      drawGroundShadow,
      isWallAt,
      rectHitsWall,
      bfsShortestLen,
      burst,
      addPopup,
      emitHud,
      triggerWin,
      triggerLoss,
      triggerDeath,
      drawEmoji,
      isGoalLocked,
      shake,
      flash,
      pop,
      drawHero
    };

    function cleanupPreviousHandler() {
      if (activeModeHandler) {
        activeModeHandler.destroy?.(S);
        activeModeHandler = null;
      } else if (S.mode && S.mode !== "custom") {
        getModeHandler(S.mode)?.destroy?.(S);
      }
    }

    function buildPlayState() {
      stopFoeTicker();
      cleanupPreviousHandler();
      touchOrigin = null;
      global.SketchSFX?.resetCoinStreak?.();
      S.finished = false;
      S.paused = false;
      S.silentPause = false;
      S.hasActivePlay = false;
      S.activePlayTime = 0;
      pauseStartTs = null;
      hiddenStartTs = isCanvasHidden() ? Date.now() : null;

      if (S.mode === "custom" && S.currentLevelObj?.customGame?.code && global.SketchArcade) {
        if (!arcadeHost) {
          arcadeHost = global.SketchArcade.createHost(canvas, {
            onHud: h => callbacks.onHudUpdate?.({ ...h, mode: "custom", locked: false }),
            onHurt: d => callbacks.onDeath?.(d),
            onResume: () => {
              if (S.mode === "custom" && S.paused) {
                S.paused = false;
                S.silentPause = false;
                pauseStartTs = null;
              }
            },
            onWin: w => {
              S.finished = true;
              callbacks.onWin?.(w);
            },
            onLoss: l => {
              S.finished = true;
              callbacks.onLoss?.(l);
            },
            onError: errMsg => {
              console.warn("[SketchArcade] runtime fallback:", errMsg);
              const rawFb = S.currentLevelObj?.fallbackGenre;
              const fb = rawFb && rawFb !== "custom" ? rawFb : "blaster";
              arcadeHost?.hide();
              S.mode = fb;
              buildPlayState();
            }
          });
        }
        if (stageActiveOverride !== null) {
          arcadeHost.setStageActive?.(stageActiveOverride);
        }
        if (S.heroImage) {
          arcadeHost.setHeroImage?.(S.heroImage);
        } else {
          arcadeHost.setHeroImage?.(null);
        }
        arcadeHost.setBackdrop?.(S.backdrop || null);
        arcadeHost.mount(S.currentLevelObj);
        return;
      }

      arcadeHost?.hide();
      resize();
      if (!S.sourceGrid.length) return;
      S.playGrid = S.sourceGrid.map(r => [...r]);
      S.foes = [];
      S.platFoes = [];
      S.blasterFoes = [];
      S.bullets = [];
      S.foeBullets = [];
      S.skids = [];
      S.particles = [];
      S.confetti = [];
      S.popups = [];
      S.coinsGot = 0;
      S.coinsTotal = 0;
      S.deaths = 0;
      S.elapsed = 0;
      S.rushBonusSec = 0;
      S.awaitingFirstMove = false;
      S.winData = null;
      S.lossData = null;
      S.shakeTime = 0;
      S.shakeMag = 0;
      S.flashTime = 0;
      clearHeldInputs();
      S.actionQueued = false;
      S.jumpQueued = false;
      S.startTs = Date.now();

      const handler = getModeHandler();
      activeModeHandler = handler;
      const spawnedFoes = [];
      for (let y = 0; y < S.playGrid.length; y++) {
        for (let x = 0; x < S.playGrid[0].length; x++) {
          const ch = S.playGrid[y][x];
          if (ch === "P") S.startPos = { x, y };
          if (ch === "F") S.finishPos = { x, y };
          if (ch === "o") S.coinsTotal++;
          if (ch === "x") {
            spawnedFoes.push({ x, y });
            if (!handler?.keepFoeTiles) {
              S.playGrid[y][x] = ".";
            }
          }
        }
      }

      handler?.init?.(S, api, spawnedFoes);
      startFoeTicker();
      emitHud();
    }

    function loadLevel(levelObj) {
      const isNewLevel = levelObj !== S.currentLevelObj;
      const nextTheme = (levelObj?.theme || "pastel").toLowerCase();
      const nextPal = levelObj?.palette || null;
      if (nextPal && nextPal === S.lastPaletteRef && nextTheme !== S.paletteOriginTheme) {
        // Coach changed level.theme (e.g. pastel -> lava) without issuing a new level.palette
        // (covers both in-place mutation and shallow-cloned level objects)
        S.ignoreStalePalette = true;
      } else if (nextPal && nextPal === S.lastPaletteRef && nextTheme === S.paletteOriginTheme) {
        // Reverted back to the palette's original theme
        S.ignoreStalePalette = false;
      } else if (isNewLevel || nextPal !== S.lastPaletteRef) {
        S.paletteOriginTheme = nextTheme;
        S.lastPaletteRef = nextPal;
        S.ignoreStalePalette = false;
      }
      S.currentLevelObj = levelObj;
      if (isNewLevel) {
        backdropToken++;
        S.backdrop = null;
        S.backdropExternal = false;
        const keepExternal = hasExternalStageBackdrop();
        S.backdropAlpha = keepExternal ? Math.max(S.backdropAlpha, 1) : 0;
        S.hasBackdrop = keepExternal;
        arcadeHost?.setBackdrop?.(null);
      }
      S.sourceGrid = Array.isArray(levelObj.grid) ? levelObj.grid.slice() : [];
      const prevHandler = S.mode === "custom" ? null : getModeHandler(S.mode);
      prevHandler?.destroy?.(S);
      activeModeHandler = null;
      S.mode = levelObj.gameMode || "quest";
      if (S.mode === "custom" && (!levelObj.customGame?.code || !global.SketchArcade)) {
        const rawFb = levelObj.fallbackGenre;
        S.mode = rawFb && rawFb !== "custom" ? rawFb : "blaster";
      }
      S.physics = Object.assign(
        { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
        levelObj.physics || {}
      );
      S.sprites = Object.assign(
        { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
        levelObj.sprites || {}
      );
      buildPlayState();
      if (levelObj?.backdropImage) {
        setBackdrop(levelObj.backdropImage);
      }
    }

    function setMode(newMode) {
      const prevHandler = S.mode === "custom" ? null : getModeHandler(S.mode);
      prevHandler?.destroy?.(S);
      activeModeHandler = null;
      S.mode = newMode || "quest";
      if (S.mode === "custom" && (!S.currentLevelObj?.customGame?.code || !global.SketchArcade)) {
        const rawFb = S.currentLevelObj?.fallbackGenre;
        S.mode = rawFb && rawFb !== "custom" ? rawFb : "blaster";
      }
      buildPlayState();
    }

    function pause(opts = null) {
      if (opts && typeof opts.silent === "boolean") {
        S.silentPause = opts.silent;
      } else if (!(S.paused && S.silentPause && hasBlockingUiOverlay())) {
        S.silentPause = false;
      }
      if (S.paused) return;
      if (hiddenStartTs !== null) {
        if (!S.finished) {
          S.startTs += Math.max(0, Date.now() - hiddenStartTs);
        }
        hiddenStartTs = null;
      }
      if (!S.finished && !S.awaitingFirstMove && S.mode !== "custom") {
        S.elapsed = Math.max(0, Math.floor((Date.now() - S.startTs) / 1000));
      }
      S.paused = true;
      touchOrigin = null;
      pauseStartTs = Date.now();
      stopFoeTicker();
      clearHeldInputs();
      S.actionQueued = false;
      S.jumpQueued = false;
      if (S.mode === "custom" && arcadeHost?.pause) {
        arcadeHost.pause();
      }
    }

    function resume() {
      S.silentPause = false;
      if (!S.paused) return;
      S.paused = false;
      if (pauseStartTs !== null) {
        S.startTs += Math.max(0, Date.now() - pauseStartTs);
        pauseStartTs = null;
      }
      hiddenStartTs = isCanvasHidden() ? Date.now() : null;
      lastFrameTs = performance.now();
      resize();
      if (!S.finished && S.mode !== "custom") {
        startFoeTicker();
      }
      if (S.mode === "custom" && arcadeHost?.resume) {
        arcadeHost.resume();
      }
    }

    function start() {
      S.silentPause = false;
      if (S.mode === "custom") {
        S.paused = false;
        pauseStartTs = null;
        arcadeHost?.start?.();
        return;
      }
      resume();
    }

    function setStageActive(on) {
      stageActiveOverride = on == null ? null : Boolean(on);
      arcadeHost?.setStageActive?.(stageActiveOverride);
    }

    function setHeroImage(img) {
      S.heroImage = img || null;
      arcadeHost?.setHeroImage?.(S.heroImage);
    }

    function setBackdrop(imageOrNull, opts = null) {
      const token = ++backdropToken;
      if (!imageOrNull) {
        S.backdrop = null;
        S.backdropExternal = false;
        const keepExternal = hasExternalStageBackdrop();
        S.backdropAlpha = keepExternal ? Math.max(S.backdropAlpha, 1) : 0;
        S.hasBackdrop = keepExternal;
        arcadeHost?.setBackdrop?.(null);
        return;
      }

      // External backdrop mode (e.g. Chat 9's SketchScene3D mounted behind the canvas):
      // signals transparent canvas background & frosted maze corridors without double-painting a 2D image.
      if (imageOrNull === "external" || (opts && opts.external)) {
        S.backdrop = imageOrNull === "external" ? null : imageOrNull;
        S.backdropAlpha = 1;
        S.backdropExternal = true;
        S.hasBackdrop = true;
        arcadeHost?.setBackdrop?.(S.backdrop);
        return;
      }

      S.backdropExternal = false;
      const externalActive = hasExternalStageBackdrop();

      if (typeof imageOrNull === "string") {
        const src = imageOrNull.trim();
        if (!src) {
          setBackdrop(null);
          return;
        }
        const img = new Image();
        if (!src.startsWith("data:") && !src.startsWith("blob:")) {
          img.crossOrigin = "anonymous";
        }
        img.onload = () => {
          if (token !== backdropToken) return;
          S.backdrop = img;
          const stillExternal = hasExternalStageBackdrop();
          S.backdropAlpha = stillExternal ? Math.max(S.backdropAlpha, 1) : 0;
          S.hasBackdrop = stillExternal || isDrawableImage(img);
          arcadeHost?.setBackdrop?.(img);
        };
        img.onerror = () => {
          if (token !== backdropToken) return;
          S.backdrop = null;
          const stillExternal = hasExternalStageBackdrop();
          S.backdropAlpha = stillExternal ? Math.max(S.backdropAlpha, 1) : 0;
          S.hasBackdrop = stillExternal;
          arcadeHost?.setBackdrop?.(null);
        };
        img.src = src;
        return;
      }

      const prev = S.backdrop;
      S.backdrop = imageOrNull;
      if (imageOrNull !== prev) {
        // When an external 3D/stage backdrop is already visible behind the canvas, keep backdropAlpha continuous
        // so modes like Blaster/Racer/Platformer never flash opaque sky when /api/art arrives.
        S.backdropAlpha = externalActive ? Math.max(S.backdropAlpha, 1) : 0;
      }
      S.hasBackdrop = externalActive || isDrawableImage(imageOrNull);
      if (!isDrawableImage(imageOrNull) && typeof imageOrNull.addEventListener === "function") {
        imageOrNull.addEventListener(
          "load",
          () => {
            if (token !== backdropToken) return;
            const stillExternal = hasExternalStageBackdrop();
            S.hasBackdrop = stillExternal || isDrawableImage(S.backdrop);
            if (S.hasBackdrop) {
              S.backdropAlpha = stillExternal ? Math.max(S.backdropAlpha, 1) : 0;
              arcadeHost?.setBackdrop?.(S.backdrop);
            }
          },
          { once: true }
        );
      }
      arcadeHost?.setBackdrop?.(S.backdrop);
    }

    function resize(explicitW, explicitH) {
      if (S.mode === "custom") {
        arcadeHost?.resize?.();
        return;
      }
      let nextW = Number(explicitW);
      let nextH = Number(explicitH);
      if (!(nextW >= 16 && nextH >= 16)) {
        const rect = canvas.getBoundingClientRect();
        nextW = rect.width;
        nextH = rect.height;
      }
      if (!(nextW >= 16 && nextH >= 16)) return;

      const roundedW = Math.max(160, Math.round(nextW));
      const roundedH = Math.max(120, Math.round(nextH));
      const nextDpr = Math.min(3, Math.max(1, global.devicePixelRatio || 1));
      const targetPixelW = Math.round(roundedW * nextDpr);
      const targetPixelH = Math.round(roundedH * nextDpr);

      // Guard against 1px height:auto ResizeObserver oscillation while still upgrading DPR on first sync
      if (
        Math.abs(roundedW - viewW) <= 1 &&
        Math.abs(roundedH - viewH) <= 1 &&
        nextDpr === dpr &&
        Math.abs(canvas.width - targetPixelW) <= Math.ceil(nextDpr) &&
        Math.abs(canvas.height - targetPixelH) <= Math.ceil(nextDpr)
      ) {
        return;
      }

      viewW = roundedW;
      viewH = roundedH;
      dpr = nextDpr;
      S.viewW = viewW;
      S.viewH = viewH;
      S.dpr = dpr;

      if (canvas.width !== targetPixelW || canvas.height !== targetPixelH) {
        canvas.width = targetPixelW;
        canvas.height = targetPixelH;
      }
      ctx.imageSmoothingEnabled = true;
      if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";

      if (!inRender && S.playGrid.length && !isCanvasHidden()) {
        renderScene(0, performance.now());
      }
    }

    function setInput(name, down) {
      if (S.paused) {
        if (down && canResumeFromDirectInput()) {
          resume();
        } else {
          return;
        }
      }
      if (down) S.hasActivePlay = true;
      if (S.mode === "custom" && arcadeHost) {
        arcadeHost.sendInput(name, down);
        return;
      }
      const isDir = name === "left" || name === "right" || name === "up" || name === "down";
      const wasDown = Boolean(S.held[name]);
      if (isDir) {
        if (down) {
          S.isRepeatInput = wasDown;
          if (!wasDown) {
            S.heldOrder = (S.heldOrder || []).filter(d => d !== name);
            S.heldOrder.push(name);
          }
        } else {
          S.isRepeatInput = false;
          S.heldOrder = (S.heldOrder || []).filter(d => d !== name);
        }
      }
      const risingAction = name === "action" && down && !wasDown;
      if (risingAction) S.actionQueued = true;
      if ((name === "up" || name === "action") && down && !wasDown) S.jumpQueued = true;
      if (name in S.held) S.held[name] = Boolean(down);
      if (risingAction && !S.finished) {
        getModeHandler()?.onAction?.(S, api);
      }
    }

    function triggerAction() {
      if (S.finished) return;
      if (S.paused) {
        if (canResumeFromDirectInput()) resume();
        else return;
      }
      S.hasActivePlay = true;
      if (S.mode === "custom" && arcadeHost) {
        arcadeHost.triggerAction();
        return;
      }
      S.actionQueued = true;
      S.jumpQueued = true;
      getModeHandler()?.onAction?.(S, api);
    }

    function step(dx, dy) {
      if (S.paused) {
        if (canResumeFromDirectInput()) resume();
        else return;
      }
      S.hasActivePlay = true;
      if (S.mode === "custom") {
        if (dx < 0) arcadeHost?.sendInput("left", true);
        if (dx > 0) arcadeHost?.sendInput("right", true);
        if (dy < 0) arcadeHost?.sendInput("up", true);
        if (dy > 0) arcadeHost?.sendInput("down", true);
        if (customStepReleaseTimer) clearTimeout(customStepReleaseTimer);
        customStepReleaseTimer = setTimeout(() => {
          customStepReleaseTimer = null;
          arcadeHost?.sendInput("left", false);
          arcadeHost?.sendInput("right", false);
          arcadeHost?.sendInput("up", false);
          arcadeHost?.sendInput("down", false);
        }, 120);
        return;
      }
      if (S.finished || !S.playGrid.length) return;

      const handler = getModeHandler();
      if (handler?.step) {
        handler.step(S, api, dx, dy);
        S.isRepeatInput = false;
        return;
      }

      // Quick tap pulse for touch buttons in 60fps modes (cancellable per direction so rapid taps extend cleanly)
      const pulseDir = dirName => {
        S.held[dirName] = true;
        if (tapPulseTimers[dirName]) clearTimeout(tapPulseTimers[dirName]);
        tapPulseTimers[dirName] = setTimeout(() => {
          delete tapPulseTimers[dirName];
          S.held[dirName] = false;
        }, 130);
      };
      if (dy < 0) S.jumpQueued = true;
      if (dx < 0) pulseDir("left");
      if (dx > 0) pulseDir("right");
      if (dy < 0) pulseDir("up");
      if (dy > 0) pulseDir("down");
    }

    function moveFoes() {
      if (S.paused || S.finished || !S.playGrid.length || S.mode === "custom" || isCanvasHidden()) return;
      if (S.awaitingFirstMove) {
        S.startTs = Date.now();
        S.elapsed = 0;
        return;
      }
      S.elapsed = Math.floor((Date.now() - S.startTs) / 1000);
      getModeHandler()?.tickFoes?.(S, api);
      if (!S.finished) emitHud();
    }

    function resolveThemeColors() {
      const swatch = (document.body?.getAttribute("data-swatch") || "pastel").toLowerCase();
      const levelSwatch = (S.currentLevelObj?.theme || "pastel").toLowerCase();
      const pal = S.currentLevelObj?.palette;

      // Honor Gemini's optional muted level.palette ({ bg, surface, accent, ink }) unless user switched swatch
      // or Coach updated level.theme without replacing the old level.palette
      if (
        !S.ignoreStalePalette &&
        pal &&
        typeof pal === "object" &&
        swatch === levelSwatch &&
        (parseHexRgb(pal.accent) || parseHexRgb(pal.surface) || parseHexRgb(pal.bg))
      ) {
        const accent = parseHexRgb(pal.accent) ? pal.accent.trim() : DEFAULT_SCREEN5_COLORS.wallTop;
        const rawBg = parseHexRgb(pal.bg) ? pal.bg.trim() : DEFAULT_SCREEN5_COLORS.floorA;
        const rawSurface = parseHexRgb(pal.surface)
          ? pal.surface.trim()
          : parseHexRgb(pal.bg)
            ? mixHex(rawBg, "#FFFFFF", 0.35)
            : DEFAULT_SCREEN5_COLORS.floorA;
        // Gently tint pure-white palette surfaces toward pal.bg so the 2.5D diorama board reads cleanly on white cards
        const surface =
          relativeLuminance(rawSurface) > 0.96 && relativeLuminance(rawBg) < 0.96
            ? mixHex(rawSurface, rawBg, 0.55)
            : rawSurface;
        const bg = rawBg;
        const ink = parseHexRgb(pal.ink) ? pal.ink.trim() : DEFAULT_SCREEN5_COLORS.inkCol;
        const darkFloor = isDarkColor(surface);
        const wallTopLight = mixHex(accent, "#FFFFFF", darkFloor ? 0.18 : 0.14);
        const wallTopDark = mixHex(accent, "#1D1829", 0.12);
        const wallSideRight = mixHex(accent, "#191326", 0.22);
        const wallFront = mixHex(accent, "#181324", 0.3);
        const floorB = mixHex(surface, bg, 0.35);

        return {
          isDefaultTheme: false,
          isCustomPalette: true,
          isDarkFloor: darkFloor,
          wallTop: accent,
          wallTopLight,
          wallTopDark,
          wallSideRight,
          wallFront,
          floorA: surface,
          floorB,
          gridLine: darkFloor ? colorToRgba(accent, 0.22) : colorToRgba(accent, 0.16),
          heroCol: DEFAULT_SCREEN5_COLORS.heroCol,
          foeCol: DEFAULT_SCREEN5_COLORS.foeCol,
          goldCol: DEFAULT_SCREEN5_COLORS.goldCol,
          sageCol: DEFAULT_SCREEN5_COLORS.sageCol,
          inkCol: ink,
          accentInk: relativeLuminance(accent) > 0.5 ? "#2C2246" : "#FFFFFF"
        };
      }

      const isDefault = !swatch || swatch === "pastel" || swatch === "default";
      if (isDefault) {
        return DEFAULT_SCREEN5_COLORS;
      }

      const st = getComputedStyle(document.body);
      const wallTop = st.getPropertyValue("--wall-top").trim() || "#847BB8";
      const wallFront = st.getPropertyValue("--wall-front").trim() || "#625A94";
      const floorA = st.getPropertyValue("--floor-a").trim() || "#F7F5FB";
      const darkFloor = isDarkColor(floorA);
      return {
        isDefaultTheme: false,
        isCustomPalette: false,
        isDarkFloor: darkFloor,
        wallTop,
        wallTopLight: parseHexRgb(wallTop) ? mixHex(wallTop, "#FFFFFF", 0.14) : null,
        wallTopDark: parseHexRgb(wallTop) ? mixHex(wallTop, "#1D1829", 0.1) : null,
        wallFront,
        wallSideRight: parseHexRgb(wallTop) ? mixHex(wallTop, "#191326", 0.2) : wallFront,
        floorA,
        floorB: st.getPropertyValue("--floor-b").trim() || "#EEEBF6",
        gridLine: darkFloor ? "rgba(220, 228, 250, 0.12)" : "rgba(35, 34, 43, 0.06)",
        heroCol: st.getPropertyValue("--hero").trim() || "#539EB8",
        foeCol: st.getPropertyValue("--foe").trim() || "#CF6D7E",
        goldCol: st.getPropertyValue("--gold").trim() || "#DFAA44",
        sageCol: st.getPropertyValue("--sage").trim() || "#5B9B7E",
        inkCol: st.getPropertyValue("--ink").trim() || "#342852",
        accentInk: relativeLuminance(wallTop) > 0.5 ? "#2C2246" : "#FFFFFF"
      };
    }

    function drawWallBlockDirect(targetCtx, px, py, tile, colors, backdropVisible) {
      const bevel = Math.max(4, Math.round(tile * 0.14));
      const wallRadius = Math.max(5, Math.round(tile * 0.2));
      const inset = colors.isDefaultTheme || colors.isCustomPalette ? 1.5 : 2;
      const w = tile - inset * 2;
      const h = tile - inset * 2;
      const sideDepthX = Math.max(2, Math.round(tile * 0.065));
      const shadowOffX = Math.max(2, Math.round(tile * 0.06));
      const shadowOffY = Math.max(3, Math.round(tile * 0.095));

      // 1. Soft 2.5D drop shadow cast down-right (lit from top-left)
      targetCtx.fillStyle = backdropVisible
        ? "rgba(20, 14, 34, 0.30)"
        : colors.isDarkFloor
          ? "rgba(6, 8, 18, 0.44)"
          : colors.isDefaultTheme
            ? "rgba(70, 52, 108, 0.17)"
            : "rgba(30, 24, 42, 0.16)";
      targetCtx.beginPath();
      targetCtx.roundRect(px + inset + shadowOffX, py + inset + shadowOffY, w, h, wallRadius);
      targetCtx.fill();

      // 2. Darker extruded bottom + right side body
      targetCtx.fillStyle = colors.wallFront;
      targetCtx.beginPath();
      targetCtx.roundRect(px + inset, py + inset, w, h, wallRadius);
      targetCtx.fill();

      // Subtle right-side vertical bevel shading (lighter than bottom face, darker than top)
      const rightShade = colors.wallSideRight || colors.wallFront;
      targetCtx.fillStyle = rightShade;
      targetCtx.beginPath();
      targetCtx.roundRect(
        px + inset + Math.max(2, w - sideDepthX - wallRadius * 0.6),
        py + inset,
        Math.min(w, sideDepthX + wallRadius * 0.6),
        Math.max(4, h - Math.max(2, bevel * 0.55)),
        wallRadius
      );
      targetCtx.fill();

      // 3. Lighter top face shifted slightly up-left, lit diagonally from top-left to bottom-right
      const topW = Math.max(4, w - sideDepthX * 0.65);
      const topH = Math.max(4, h - bevel + 1);
      if (colors.wallTopLight && colors.wallTopDark) {
        const grad = targetCtx.createLinearGradient(
          px + inset,
          py + inset,
          px + inset + topW,
          py + inset + topH
        );
        grad.addColorStop(0, colors.wallTopLight);
        grad.addColorStop(0.55, colors.wallTop);
        grad.addColorStop(1, colors.wallTopDark);
        targetCtx.fillStyle = grad;
      } else {
        targetCtx.fillStyle = colors.wallTop;
      }
      targetCtx.beginPath();
      targetCtx.roundRect(px + inset - 0.3, py + inset - 0.6, topW, topH, wallRadius);
      targetCtx.fill();

      // 4. Crisp top-left sunlit highlight rim + subtle bottom-right bevel crease
      targetCtx.save();
      const rimGrad = targetCtx.createLinearGradient(
        px + inset,
        py + inset,
        px + inset + topW,
        py + inset + topH
      );
      rimGrad.addColorStop(0, "rgba(255, 255, 255, 0.44)");
      rimGrad.addColorStop(0.52, "rgba(255, 255, 255, 0.12)");
      rimGrad.addColorStop(1, "rgba(24, 16, 40, 0.12)");
      targetCtx.strokeStyle = rimGrad;
      targetCtx.lineWidth = colors.isDefaultTheme ? 1.3 : 1.1;
      targetCtx.beginPath();
      targetCtx.roundRect(
        px + inset + 0.6,
        py + inset + 0.3,
        Math.max(3, topW - 1.8),
        Math.max(3, topH - 1.8),
        Math.max(3, wallRadius - 1)
      );
      targetCtx.stroke();
      targetCtx.restore();
    }

    function getWallBlockStamp(tile, colors, backdropVisible) {
      const stampScale = Math.min(3, Math.max(dpr, 2));
      const key = `${tile}|${stampScale}|${colors.wallTop}|${colors.wallFront}|${colors.wallTopLight || ""}|${colors.wallTopDark || ""}|${colors.wallSideRight || ""}|${colors.isDefaultTheme ? 1 : 0}|${colors.isCustomPalette ? 1 : 0}|${colors.isDarkFloor ? 1 : 0}|${backdropVisible ? 1 : 0}`;
      if (wallStampCache && wallStampCache.key === key) {
        return wallStampCache;
      }
      try {
        const pad = Math.max(4, Math.ceil(tile * 0.14));
        const logicalW = tile + pad * 2;
        const logicalH = tile + pad * 2;
        const off = document.createElement("canvas");
        off.width = Math.max(1, Math.round(logicalW * stampScale));
        off.height = Math.max(1, Math.round(logicalH * stampScale));
        const octx = off.getContext("2d");
        if (!octx) return null;
        octx.imageSmoothingEnabled = true;
        if ("imageSmoothingQuality" in octx) octx.imageSmoothingQuality = "high";
        octx.setTransform(stampScale, 0, 0, stampScale, 0, 0);
        drawWallBlockDirect(octx, pad, pad, tile, colors, backdropVisible);
        wallStampCache = { key, canvas: off, pad, logicalW, logicalH };
        return wallStampCache;
      } catch {
        return null;
      }
    }

    function drawBackdropImage() {
      if (hasExternalStageBackdrop()) return false;
      const img = S.backdrop;
      if (!isDrawableImage(img)) return false;
      const rawAlpha = Math.max(0, Math.min(1, S.backdropAlpha));
      if (rawAlpha <= 0.005) return false;
      const alpha = 1 - Math.pow(1 - rawAlpha, 3);
      try {
        const iw = img.naturalWidth || img.width;
        const ih = img.naturalHeight || img.height;
        const scale = Math.max(viewW / iw, viewH / ih);
        const dw = iw * scale;
        const dh = ih * scale;
        const dx = (viewW - dw) / 2;
        const dy = (viewH - dh) / 2;

        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.drawImage(img, dx, dy, dw, dh);

        // Soft dim veil + gentle edge vignette so tiles, hero, coins, and HUD stay effortless to read
        ctx.fillStyle = "rgba(22, 19, 34, 0.25)";
        ctx.fillRect(0, 0, viewW, viewH);

        const vig = ctx.createRadialGradient(
          viewW * 0.5,
          viewH * 0.5,
          Math.min(viewW, viewH) * 0.25,
          viewW * 0.5,
          viewH * 0.5,
          Math.max(viewW, viewH) * 0.72
        );
        vig.addColorStop(0, "rgba(22, 19, 34, 0)");
        vig.addColorStop(1, "rgba(18, 15, 28, 0.24)");
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, viewW, viewH);
        ctx.restore();
        return true;
      } catch {
        return false;
      }
    }

    function isHtmlWinSheetVisible() {
      if (canvas.id === "lensCanvas") return false;
      const ws = document.getElementById("winSheet");
      if (!ws || !ws.classList.contains("show")) return false;
      const r = ws.getBoundingClientRect();
      return r.width >= 1 && r.height >= 1;
    }

    function hasBlockingUiOverlay() {
      if (canvas.id === "lensCanvas") return true;
      const screen3 = document.getElementById("screen3");
      if (screen3 && screen3.classList.contains("coach-open")) return true;
      const blockingModalIds = ["qrModal", "stickersModal", "trustModal"];
      for (const id of blockingModalIds) {
        const el = document.getElementById(id);
        if (el && el.classList.contains("open")) return true;
      }
      if (isHtmlWinSheetVisible()) return true;
      const stageStart = document.getElementById("stageStartOverlay");
      if (stageStart && !stageStart.hidden) {
        const sr = stageStart.getBoundingClientRect();
        if (sr.width >= 1 && sr.height >= 1) return true;
      }
      return false;
    }

    function canResumeFromCanvasTap() {
      if (!S.paused || S.finished || S.silentPause) return false;
      if (hasBlockingUiOverlay()) return false;
      const inStage = Boolean(document.body?.classList?.contains("is-stage-mode"));
      if (inStage && !S.hasActivePlay) return false;
      return true;
    }

    function canResumeFromDirectInput() {
      if (!canResumeFromCanvasTap()) return false;
      if (document.body?.classList?.contains("is-stage-mode")) return false;
      const screen3 = document.getElementById("screen3");
      if (!screen3 || !screen3.classList.contains("active")) return false;
      if (S.mode !== "custom" && isCanvasHidden()) return false;
      return true;
    }

    function drawVectorStar(targetCtx, cx, cy, outerR, innerR, earned) {
      targetCtx.save();
      targetCtx.translate(cx, cy);
      targetCtx.lineJoin = "round";
      targetCtx.beginPath();
      for (let i = 0; i < 10; i++) {
        const r = i % 2 === 0 ? outerR : innerR;
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const px = Math.cos(a) * r;
        const py = Math.sin(a) * r;
        if (i === 0) targetCtx.moveTo(px, py);
        else targetCtx.lineTo(px, py);
      }
      targetCtx.closePath();
      if (earned) {
        const g = targetCtx.createLinearGradient(0, -outerR, 0, outerR);
        g.addColorStop(0, "#FFE074");
        g.addColorStop(0.55, "#F5B52E");
        g.addColorStop(1, "#DC8E14");
        targetCtx.shadowColor = "rgba(245, 181, 46, 0.35)";
        targetCtx.shadowBlur = 8;
        targetCtx.shadowOffsetY = 2;
        targetCtx.fillStyle = g;
        targetCtx.fill();
        targetCtx.shadowColor = "transparent";
        targetCtx.strokeStyle = "#B8720C";
        targetCtx.lineWidth = 1.5;
        targetCtx.stroke();
        targetCtx.fillStyle = "rgba(255, 255, 255, 0.55)";
        targetCtx.beginPath();
        targetCtx.arc(-outerR * 0.2, -outerR * 0.24, Math.max(1.4, outerR * 0.16), 0, Math.PI * 2);
        targetCtx.fill();
      } else {
        targetCtx.fillStyle = "rgba(150, 123, 191, 0.16)";
        targetCtx.fill();
        targetCtx.strokeStyle = "rgba(150, 123, 191, 0.36)";
        targetCtx.lineWidth = 1.5;
        targetCtx.stroke();
      }
      targetCtx.restore();
    }

    function drawStatPill(targetCtx, px, py, w, h, bg, label, value) {
      targetCtx.fillStyle = bg;
      targetCtx.beginPath();
      targetCtx.roundRect(px, py, w, h, 12);
      targetCtx.fill();
      targetCtx.strokeStyle = "rgba(52, 40, 82, 0.08)";
      targetCtx.lineWidth = 1;
      targetCtx.stroke();
      targetCtx.textAlign = "center";
      targetCtx.textBaseline = "middle";
      targetCtx.fillStyle = "#6E6288";
      targetCtx.font = '700 9px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
      targetCtx.fillText(label, px + w / 2, py + 10.5);
      targetCtx.fillStyle = "#2C2244";
      targetCtx.font = '800 13px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
      targetCtx.fillText(value, px + w / 2, py + 24.5);
    }

    function drawGoalBeacon25D(targetCtx, cx, cy, tile, ts, colors, paused) {
      const bob = paused ? 0 : Math.sin(ts / 340) * 1.5;
      const wave = paused ? 0 : Math.sin(ts / 210) * (tile * 0.04);
      const poleX = cx - tile * 0.14;
      const baseY = cy + tile * 0.24;
      const topY = cy - tile * 0.28 + bob;
      const flagW = tile * 0.36;
      const flagH = tile * 0.23;

      targetCtx.save();
      targetCtx.lineJoin = "round";
      targetCtx.lineCap = "round";

      // 2.5D glowing beacon pedestal
      targetCtx.fillStyle = colors.isDarkFloor ? "#3E7B64" : "#4E8D73";
      targetCtx.beginPath();
      targetCtx.ellipse(cx, baseY + 2, tile * 0.22, tile * 0.08, 0, 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.fillStyle = colors.isDarkFloor ? "#74C6A3" : "#68B594";
      targetCtx.beginPath();
      targetCtx.ellipse(cx, baseY, tile * 0.2, tile * 0.07, 0, 0, Math.PI * 2);
      targetCtx.fill();

      // Checkered flag pennant (2x3 vector grid with subtle wave)
      const cols = 3, rows = 2;
      const cw = flagW / cols, ch = flagH / rows;
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const x0 = poleX + c * cw;
          const x1 = x0 + cw;
          const yOff0 = (c / cols) * wave;
          const yOff1 = ((c + 1) / cols) * wave;
          const y0 = topY + 2 + r * ch;
          targetCtx.fillStyle = (r + c) % 2 === 0 ? "#2B2240" : "#FFFFFF";
          targetCtx.beginPath();
          targetCtx.moveTo(x0, y0 + yOff0);
          targetCtx.lineTo(x1, y0 + yOff1);
          targetCtx.lineTo(x1, y0 + ch + yOff1);
          targetCtx.lineTo(x0, y0 + ch + yOff0);
          targetCtx.closePath();
          targetCtx.fill();
        }
      }
      targetCtx.strokeStyle = "rgba(43, 34, 64, 0.55)";
      targetCtx.lineWidth = Math.max(1, tile * 0.028);
      targetCtx.beginPath();
      targetCtx.moveTo(poleX, topY + 2);
      targetCtx.lineTo(poleX + flagW, topY + 2 + wave);
      targetCtx.lineTo(poleX + flagW, topY + 2 + flagH + wave);
      targetCtx.lineTo(poleX, topY + 2 + flagH);
      targetCtx.closePath();
      targetCtx.stroke();

      // Gleaming mast + golden finial orb
      targetCtx.strokeStyle = colors.isDarkFloor ? "#F4EFE6" : "#473A63";
      targetCtx.lineWidth = Math.max(2, tile * 0.055);
      targetCtx.beginPath();
      targetCtx.moveTo(poleX, baseY - 1);
      targetCtx.lineTo(poleX, topY);
      targetCtx.stroke();

      targetCtx.fillStyle = "#F5B52E";
      targetCtx.strokeStyle = "#9C650E";
      targetCtx.lineWidth = 1.1;
      targetCtx.beginPath();
      targetCtx.arc(poleX, topY - 1, Math.max(2.2, tile * 0.065), 0, Math.PI * 2);
      targetCtx.fill();
      targetCtx.stroke();
      targetCtx.restore();
    }

    function drawWinOverlay(dt) {
      const w = S.winData;
      if (!w) return;
      w.t = Math.min(1, w.t + dt * 2.8);
      w.elapsed = (w.elapsed || 0) + dt;
      const ease = 1 - Math.pow(1 - w.t, 3);
      const htmlSheetActive = isHtmlWinSheetVisible();

      // Soft celebration veil
      ctx.save();
      ctx.fillStyle = htmlSheetActive
        ? `rgba(247, 244, 251, ${(0.24 * ease).toFixed(3)})`
        : `rgba(247, 244, 251, ${(0.58 * ease).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);

      // Update & draw confetti (gentle low-motion scatter under reduced motion; settles cleanly after 3.5s)
      const reducedMotion = Boolean(reducedMotionQuery?.matches);
      const motionScale = reducedMotion ? 0.14 : 1;
      const allowRespawn = w.elapsed <= 3.5;
      S.confetti.forEach(c => {
        if (c.done) return;
        c.x += c.vx * dt * motionScale;
        c.y += c.vy * dt * motionScale;
        c.rot += c.vrot * dt * motionScale;
        if (c.y > viewH + 16) {
          if (allowRespawn) {
            c.y = -12;
            c.x = Math.random() * viewW;
          } else {
            c.done = true;
            return;
          }
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.size / 2, -c.size * 0.35, c.size, c.size * 0.7);
        ctx.restore();
      });

      // If Chat 7's HTML #winSheet is already displayed over the canvas, keep the confetti alive
      // without drawing a duplicate white card behind it.
      if (htmlSheetActive) {
        ctx.restore();
        return;
      }

      // Centered celebration card (scales cleanly on compact phone canvases too)
      const showReplayHint = canvas.id !== "lensCanvas";
      const cardW = Math.min(348, Math.max(248, viewW - 32));
      const cardH = showReplayHint ? 184 : 162;
      const fitScale = Math.min(1, (viewW - 20) / cardW, (viewH - 20) / cardH);
      const cx = viewW / 2;
      const cy = viewH / 2;
      ctx.translate(cx, cy);
      ctx.scale(fitScale * (0.86 + 0.14 * ease), fitScale * (0.86 + 0.14 * ease));

      ctx.shadowColor = "rgba(86, 52, 145, 0.2)";
      ctx.shadowBlur = 24;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.beginPath();
      ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
      ctx.fill();
      ctx.shadowColor = "transparent";

      ctx.strokeStyle = "rgba(150, 123, 191, 0.32)";
      ctx.lineWidth = 2;
      ctx.stroke();

      // Crisp 5-point vector stars row with staggered pop-in
      const starY = showReplayHint ? -50 : -40;
      for (let i = 0; i < 3; i++) {
        const sx = (i - 1) * 42;
        const earned = i < (w.stars || 1);
        const popT = Math.max(0, Math.min(1, (w.t - i * 0.14) / 0.35));
        const starScale = earned ? 0.55 + 0.45 * (1 - Math.pow(1 - popT, 3)) : 0.9;
        ctx.save();
        ctx.translate(sx, starY);
        ctx.scale(starScale, starScale);
        drawVectorStar(ctx, 0, 0, 14.5, 6.6, earned);
        ctx.restore();
      }

      // Heading
      const heading =
        (w.stars || 1) >= 3 ? "Perfect Clear!" : (w.stars || 1) === 2 ? "Great Run!" : "Level Cleared!";
      ctx.fillStyle = "#2C2244";
      ctx.font = '800 21px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(heading, 0, showReplayHint ? -10 : 2);

      // Clean typographic stat pills (Time, Retries, Score)
      const mins = Math.floor(w.timeSec / 60);
      const secs = String(w.timeSec % 60).padStart(2, "0");
      const pills = [
        { label: "TIME", value: `${mins}:${secs}`, bg: "#EAF5EE" },
        { label: "RETRIES", value: `${w.deaths}`, bg: "#FBF0F2" },
        { label: "SCORE", value: `${w.coinsGot}/${w.coinsTotal}`, bg: "#FBF4E4" }
      ];
      const gap = Math.min(10, Math.max(6, Math.floor((cardW - 32) * 0.03)));
      const pillW = Math.min(92, Math.floor((cardW - 34 - gap * (pills.length - 1)) / pills.length));
      const startX = -((pills.length * pillW + (pills.length - 1) * gap) / 2);
      const pillY = showReplayHint ? 16 : 28;
      pills.forEach((p, idx) => {
        drawStatPill(ctx, startX + idx * (pillW + gap), pillY, pillW, 35, p.bg, p.label, p.value);
      });

      if (showReplayHint) {
        ctx.fillStyle = "#6F569C";
        ctx.font = '700 11.5px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
        ctx.fillText("Click or press R to play again", 0, 70);
      }

      ctx.restore();
    }

    function drawLossOverlay(dt) {
      const l = S.lossData;
      if (!l) return;
      l.t = Math.min(1, l.t + dt * 3.0);
      l.elapsed = (l.elapsed || 0) + dt;
      const ease = 1 - Math.pow(1 - l.t, 3);
      const htmlSheetActive = isHtmlWinSheetVisible();

      ctx.save();
      ctx.fillStyle = htmlSheetActive
        ? `rgba(251, 240, 242, ${(0.22 * ease).toFixed(3)})`
        : `rgba(251, 240, 242, ${(0.54 * ease).toFixed(3)})`;
      ctx.fillRect(0, 0, viewW, viewH);
      if (htmlSheetActive) {
        ctx.restore();
        return;
      }

      const showReplayHint = canvas.id !== "lensCanvas";
      const cardW = Math.min(324, Math.max(236, viewW - 32));
      const cardH = showReplayHint ? 162 : 142;
      const fitScale = Math.min(1, (viewW - 20) / cardW, (viewH - 20) / cardH);
      ctx.translate(viewW / 2, viewH / 2);
      ctx.scale(fitScale * (0.88 + 0.12 * ease), fitScale * (0.88 + 0.12 * ease));

      ctx.shadowColor = "rgba(166, 74, 92, 0.18)";
      ctx.shadowBlur = 22;
      ctx.shadowOffsetY = 8;
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.beginPath();
      ctx.roundRect(-cardW / 2, -cardH / 2, cardW, cardH, 22);
      ctx.fill();
      ctx.shadowColor = "transparent";

      ctx.strokeStyle = "rgba(207, 109, 126, 0.36)";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = "#8C3245";
      ctx.font = '800 20px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(l.reason || "Time's Up!", 0, showReplayHint ? -36 : -24);

      const pills = [
        { label: "SCORE", value: `${l.coinsGot}/${l.coinsTotal}`, bg: "#FBF4E4" },
        { label: "RETRIES", value: `${l.deaths}`, bg: "#FBF0F2" }
      ];
      const pillW = 98;
      const gap = 12;
      const startX = -((pills.length * pillW + (pills.length - 1) * gap) / 2);
      const pillY = showReplayHint ? -2 : 10;
      pills.forEach((p, idx) => {
        drawStatPill(ctx, startX + idx * (pillW + gap), pillY, pillW, 35, p.bg, p.label, p.value);
      });

      if (showReplayHint) {
        ctx.fillStyle = "#8C3245";
        ctx.font = '700 11.5px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
        ctx.fillText("Click or press R to try again", 0, 54);
      }

      ctx.restore();
    }

    function drawPausedOverlay() {
      const tappable = canResumeFromCanvasTap();
      const keyResume = canResumeFromDirectInput() && viewW >= 340;
      const freshExit = tappable && !S.hasActivePlay;
      ctx.save();
      ctx.fillStyle = freshExit ? "rgba(247, 244, 251, 0.22)" : "rgba(247, 244, 251, 0.34)";
      ctx.fillRect(0, 0, viewW, viewH);

      const pillW = freshExit ? (keyResume ? 212 : 164) : tappable ? (keyResume ? 212 : 172) : 128;
      const pillH = freshExit ? 44 : tappable ? 50 : 38;
      const cx = viewW / 2;
      const cy = viewH / 2;

      ctx.shadowColor = "rgba(86, 52, 145, 0.16)";
      ctx.shadowBlur = 16;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
      ctx.beginPath();
      ctx.roundRect(cx - pillW / 2, cy - pillH / 2, pillW, pillH, 22);
      ctx.fill();
      ctx.shadowColor = "transparent";

      ctx.strokeStyle = freshExit ? "rgba(122, 95, 168, 0.52)" : "rgba(150, 123, 191, 0.36)";
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      if (freshExit) {
        ctx.fillStyle = "#4A367A";
        ctx.font = '700 13px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
        ctx.fillText(keyResume ? "Click or press any key" : "Tap to play", cx, cy + 0.5);
      } else if (tappable) {
        ctx.fillStyle = "#342852";
        ctx.font = '800 13.5px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
        ctx.fillText("Paused", cx, cy - 8);
        ctx.fillStyle = "#7A5FA8";
        ctx.font = '700 11px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
        ctx.fillText(keyResume ? "Click or press any key" : "Tap to resume", cx, cy + 10);
      } else {
        ctx.fillStyle = "#342852";
        ctx.font = '800 13.5px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
        ctx.fillText("Paused", cx, cy + 0.5);
      }
      ctx.restore();
    }

    function renderScene(dt, ts) {
      inRender = true;
      try {
        const handler = getModeHandler();
        const rows = S.playGrid.length;
        const cols = S.playGrid[0].length;
        const layout = getLayout();
        const { tile, offX, offY } = layout;
        const colors = resolveThemeColors();

        // Advance backdrop fade-in even while paused (and during external 3D/Stage backdrops so
        // modes like Blaster, Racer, Platformer, and Maze immediately reveal Chat 9's live 3D diorama
        // and cross-fade cleanly as /api/art painted worlds arrive)
        const hasDrawableBackdrop = isDrawableImage(S.backdrop);
        const externalBackdrop = hasExternalStageBackdrop();
        const backdropReady = externalBackdrop || hasDrawableBackdrop;
        S.hasBackdrop = backdropReady;
        if (backdropReady && S.backdropAlpha < 1) {
          S.backdropAlpha = Math.min(1, S.backdropAlpha + Math.max(0.016, dt) * 2.1);
        } else if (!backdropReady && S.backdropAlpha > 0) {
          S.backdropAlpha = 0;
        }

        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = true;
        if ("imageSmoothingQuality" in ctx) ctx.imageSmoothingQuality = "high";
        ctx.clearRect(0, 0, viewW, viewH);

        // Draw generated world backdrop (if set & not already painted behind canvas by SketchScene3D/stage)
        const painted2dBackdrop = externalBackdrop ? false : drawBackdropImage();
        const backdropVisible = externalBackdrop || painted2dBackdrop;

        // Apply screen shake transform (never jitter in place during a mid-run pause)
        ctx.save();
        if (S.shakeTime > 0 && S.shakeDuration > 0 && (!S.paused || S.finished)) {
          const ratio = S.shakeTime / S.shakeDuration;
          const mag = S.shakeMag * ratio;
          const sx = (Math.random() * 2 - 1) * mag;
          const sy = (Math.random() * 2 - 1) * mag;
          ctx.translate(sx, sy);
        }

        // Background / floor by genre (with subtle 2.5D tabletop diorama elevation on maze/default boards)
        const boardW = cols * tile;
        const boardH = rows * tile;
        const boardR = Math.max(8, Math.min(14, Math.round(tile * 0.24)));
        if (handler?.drawBackground) {
          handler.drawBackground(S, api, ctx, layout, colors, ts);
        } else {
          // Soft 2.5D board shadow + subtle bottom thickness lip so the maze reads as a tactile tabletop diorama.
          // When backdropVisible is true, clip out the interior board silhouette using evenodd so the shadow/lip
          // stays strictly outside the translucent frosted glass instead of muddying light corridors grey.
          const lipH = Math.max(3, Math.min(5, Math.round(tile * 0.1)));
          ctx.save();
          if (backdropVisible) {
            ctx.beginPath();
            ctx.rect(0, 0, viewW, viewH);
            ctx.roundRect(offX, offY, boardW, boardH, boardR);
            ctx.clip("evenodd");
          }
          ctx.shadowColor = backdropVisible
            ? colors.isDarkFloor
              ? "rgba(8, 10, 22, 0.42)"
              : "rgba(44, 32, 74, 0.22)"
            : "rgba(48, 34, 82, 0.12)";
          ctx.shadowBlur = backdropVisible ? 18 : 12;
          ctx.shadowOffsetX = 2;
          ctx.shadowOffsetY = 6;
          ctx.fillStyle = backdropVisible
            ? colors.isDarkFloor
              ? "rgba(16, 18, 34, 0.58)"
              : colorToRgba(colors.wallFront || "#6B5494", 0.34)
            : colorToRgba(colors.wallFront || "#6B5494", colors.isDefaultTheme ? 0.18 : 0.2);
          ctx.beginPath();
          ctx.roundRect(offX, offY + lipH, boardW, boardH, boardR);
          ctx.fill();
          ctx.restore();

          if (backdropVisible) {
            // Luminous frosted glass board veil so the painted world shines gently through without dulling colors
            const boardAlpha = colors.isDarkFloor ? 0.72 : colors.isDefaultTheme ? 0.64 : 0.6;
            ctx.fillStyle = colorToRgba(colors.floorA, boardAlpha);
            ctx.beginPath();
            ctx.roundRect(offX, offY, boardW, boardH, boardR);
            ctx.fill();

            ctx.strokeStyle = colors.isDarkFloor
              ? "rgba(210, 224, 255, 0.14)"
              : colorToRgba(colors.wallTop || "#8368AE", 0.15);
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = 1; x < cols; x++) {
              const lx = Math.round(offX + x * tile) + 0.5;
              ctx.moveTo(lx, offY);
              ctx.lineTo(lx, offY + boardH);
            }
            for (let y = 1; y < rows; y++) {
              const ly = Math.round(offY + y * tile) + 0.5;
              ctx.moveTo(offX, ly);
              ctx.lineTo(offX + boardW, ly);
            }
            ctx.stroke();

            ctx.strokeStyle = colors.isDarkFloor
              ? "rgba(216, 228, 255, 0.26)"
              : "rgba(255, 255, 255, 0.58)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(offX + 0.5, offY + 0.5, boardW - 1, boardH - 1, boardR);
            ctx.stroke();
          } else if (colors.isDefaultTheme || colors.isCustomPalette) {
            // Soft muted lavender-paper floor with whisper-fine grid lines
            ctx.fillStyle = colors.floorA;
            ctx.beginPath();
            ctx.roundRect(offX, offY, boardW, boardH, boardR);
            ctx.fill();

            ctx.strokeStyle = colors.gridLine;
            ctx.lineWidth = 1;
            ctx.beginPath();
            for (let x = 1; x < cols; x++) {
              const lx = Math.round(offX + x * tile) + 0.5;
              ctx.moveTo(lx, offY);
              ctx.lineTo(lx, offY + boardH);
            }
            for (let y = 1; y < rows; y++) {
              const ly = Math.round(offY + y * tile) + 0.5;
              ctx.moveTo(offX, ly);
              ctx.lineTo(offX + boardW, ly);
            }
            ctx.stroke();

            ctx.strokeStyle = colors.gridLine;
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.roundRect(offX + 0.5, offY + 0.5, boardW - 1, boardH - 1, boardR);
            ctx.stroke();
          } else {
            // Themed checkerboard floor cleanly clipped to the rounded 2.5D board frame
            ctx.save();
            ctx.beginPath();
            ctx.roundRect(offX, offY, boardW, boardH, boardR);
            ctx.clip();
            for (let y = 0; y < rows; y++) {
              for (let x = 0; x < cols; x++) {
                ctx.fillStyle = (x + y) % 2 === 0 ? colors.floorA : colors.floorB;
                ctx.fillRect(offX + x * tile, offY + y * tile, tile, tile);
              }
            }
            ctx.restore();

            ctx.strokeStyle = colorToRgba(colors.wallFront || "#6B5494", 0.16);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.roundRect(offX + 0.5, offY + 0.5, boardW - 1, boardH - 1, boardR);
            ctx.stroke();
          }

          // Subtle 2.5D top-left wall-to-floor ambient occlusion strips inside open corridors
          const aoH = Math.max(3, Math.round(tile * 0.12));
          const aoW = Math.max(2, Math.round(tile * 0.085));
          const aoAlpha = colors.isDarkFloor ? 0.24 : backdropVisible ? 0.1 : 0.085;
          ctx.save();
          ctx.fillStyle = `rgba(26, 18, 48, ${aoAlpha})`;
          for (let y = 0; y < rows; y++) {
            for (let x = 0; x < cols; x++) {
              if (S.playGrid[y][x] === "#") continue;
              const px = offX + x * tile;
              const py = offY + y * tile;
              if (y > 0 && S.playGrid[y - 1][x] === "#") {
                ctx.fillRect(px, py, tile, aoH);
              }
              if (x > 0 && S.playGrid[y][x - 1] === "#") {
                ctx.fillRect(px, py, aoW, tile);
              }
            }
          }
          ctx.restore();
        }

        // Under-tile overlays (skid marks, checkpoint, patrol tracks)
        handler?.drawUnderTiles?.(S, api, ctx, layout, colors, ts);

        // 2.5D Walls, Pickups, Custom Tile Overlays, Goal
        const wallRadius = Math.max(5, Math.round(tile * 0.2));
        const wallStamp = getWallBlockStamp(tile, colors, backdropVisible);
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const px = offX + x * tile;
            const py = offY + y * tile;
            const ch = S.playGrid[y][x];

            // Allow mode-specific tile rendering (returns true if handled)
            if (handler?.drawTile && handler.drawTile(S, api, ctx, ch, x, y, px, py, tile, ts, colors)) {
              continue;
            }

            if (ch === "#") {
              if (wallStamp) {
                ctx.drawImage(
                  wallStamp.canvas,
                  px - wallStamp.pad,
                  py - wallStamp.pad,
                  wallStamp.logicalW,
                  wallStamp.logicalH
                );
              } else {
                drawWallBlockDirect(ctx, px, py, tile, colors, backdropVisible);
              }
            } else if (ch === "o") {
              const bobPhase = Math.sin(ts / 240 + x + y * 0.4);
              const bob = bobPhase * 2.4;
              const shadowScale = 1 - bobPhase * 0.12;
              const shadowAlpha = backdropVisible ? 0.28 : colors.isDarkFloor ? 0.34 : 0.17;
              drawGroundShadow(
                px + tile / 2 + 1,
                py + tile * 0.79,
                tile * 0.21 * shadowScale,
                tile * 0.08 * shadowScale,
                shadowAlpha
              );
              const spin = Math.max(0.32, Math.abs(Math.cos(ts / 340 + x * 0.7)));
              ctx.save();
              ctx.translate(px + tile / 2, py + tile / 2 + bob - 1.5);
              ctx.scale(spin, 1);
              ctx.fillStyle = "rgba(223, 170, 68, 0.24)";
              ctx.beginPath();
              ctx.arc(0, 0, tile * 0.29, 0, Math.PI * 2);
              ctx.fill();
              ctx.strokeStyle = colors.goldCol;
              ctx.lineWidth = Math.max(3.2, tile * 0.11);
              ctx.beginPath();
              ctx.arc(0, 0, tile * 0.2, 0, Math.PI * 2);
              ctx.stroke();
              // Subtle specular glint on warm gold ring
              ctx.fillStyle = "rgba(255, 255, 255, 0.86)";
              ctx.beginPath();
              ctx.arc(-tile * 0.07, -tile * 0.11, Math.max(1.4, tile * 0.04), 0, Math.PI * 2);
              ctx.fill();
              ctx.restore();
            } else if (ch === "F") {
              const cx = px + tile / 2;
              const cy = py + tile / 2;
              const locked = isGoalLocked();
              const pulse = 1 + Math.sin(ts / 260) * 0.08;
              ctx.strokeStyle = locked ? "rgba(206, 107, 88, 0.52)" : "rgba(91, 155, 126, 0.52)";
              ctx.lineWidth = 2.5;
              ctx.beginPath();
              ctx.arc(cx, cy, tile * 0.34 * pulse, 0, Math.PI * 2);
              ctx.stroke();

              if (locked) {
                drawGroundShadow(cx + 1, py + tile * 0.79, tile * 0.22, tile * 0.08, colors.isDarkFloor ? 0.34 : 0.2);
                ctx.fillStyle = "#CE6B58";
                ctx.beginPath();
                ctx.roundRect(cx - tile * 0.16, cy - tile * 0.04, tile * 0.32, tile * 0.25, 4);
                ctx.fill();
                ctx.strokeStyle = colors.isDarkFloor ? "#EAEFF7" : "#342852";
                ctx.lineWidth = 2.2;
                ctx.beginPath();
                ctx.arc(cx, cy - tile * 0.06, tile * 0.11, Math.PI, 0);
                ctx.stroke();
              } else {
                ctx.fillStyle = colors.isDarkFloor
                  ? "rgba(91, 155, 126, 0.28)"
                  : colors.isDefaultTheme || backdropVisible
                    ? "rgba(218, 240, 231, 0.88)"
                    : "rgba(218, 240, 231, 0.66)";
                ctx.beginPath();
                ctx.roundRect(px + 3, py + 3, tile - 6, tile - 6, Math.max(5, wallRadius - 1));
                ctx.fill();
                if (colors.isDarkFloor) {
                  ctx.strokeStyle = "rgba(130, 204, 170, 0.45)";
                  ctx.lineWidth = 1.4;
                  ctx.stroke();
                }
                drawGroundShadow(cx + 1, py + tile * 0.78, tile * 0.22, tile * 0.075, colors.isDarkFloor ? 0.32 : 0.16);
                drawGoalBeacon25D(ctx, cx, cy, tile, ts, colors, S.paused);
              }
            }
          }
        }

        // Genre Entities
        handler?.drawActors?.(S, api, ctx, layout, colors, ts);

        // Particles & Popups (dt-normalized so 120Hz matches 60Hz; finish bursts complete even when paused on win/loss)
        if ((!S.paused || S.finished) && dt > 0) {
          const stepScale = Math.max(0.25, Math.min(2.5, dt * 60));
          S.particles = S.particles.filter(p => p.life > 0);
          S.particles.forEach(p => {
            p.x += p.vx * stepScale;
            p.y += p.vy * stepScale;
            p.life -= stepScale;
          });
          S.popups = S.popups.filter(p => p.life > 0);
          S.popups.forEach(p => {
            p.y -= 0.72 * stepScale;
            p.life -= stepScale;
          });
        }

        S.particles.forEach(p => {
          ctx.globalAlpha = Math.max(0, p.life / 24);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r || 4, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        });

        S.popups.forEach(p => {
          const age = Math.max(0, (p.maxLife || 38) - p.life);
          const popT = Math.min(1, age / 7);
          const popBounce = popT < 1 ? 0.68 + 0.44 * Math.sin(popT * Math.PI * 0.72) : 1;
          const totalScale = (p.scale || 1) * popBounce;
          ctx.save();
          ctx.globalAlpha = Math.min(1, p.life / 10);
          ctx.translate(p.x, p.y);
          if (Math.abs(totalScale - 1) > 0.01) {
            ctx.scale(totalScale, totalScale);
          }
          ctx.font = '800 13.5px "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif';
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineJoin = "round";
          ctx.lineWidth = 4.5;
          ctx.shadowColor = "rgba(22, 16, 40, 0.28)";
          ctx.shadowBlur = 4;
          ctx.shadowOffsetY = 1.5;
          ctx.strokeStyle = "rgba(255, 255, 255, 0.98)";
          ctx.strokeText(p.text, 0, 0);
          ctx.shadowColor = "transparent";
          ctx.fillStyle = p.color;
          ctx.fillText(p.text, 0, 0);
          ctx.restore();
        });

        // Mode HUD / UI canvas overlays (e.g. Rush countdown bar, Treasure keys, Dash pill)
        handler?.drawOverlay?.(S, api, ctx, layout, colors, ts);

        ctx.restore(); // end shake transform

        // Full-canvas color flash overlay (respects pre-alpha'd rgba() colors passed by modes)
        if (S.flashTime > 0 && S.flashDuration > 0) {
          const isRgba =
            typeof S.flashColor === "string" && S.flashColor.trim().toLowerCase().startsWith("rgba(");
          ctx.save();
          ctx.globalAlpha = (S.flashTime / S.flashDuration) * (isRgba ? 1 : 0.34);
          ctx.fillStyle = S.flashColor;
          ctx.fillRect(0, 0, viewW, viewH);
          ctx.restore();
        }

        // Canvas Win / Loss / Pause overlays
        const inStageMode = Boolean(document.body?.classList?.contains("is-stage-mode"));
        if (S.finished && S.winData) {
          drawWinOverlay(dt);
        } else if (S.finished && S.lossData) {
          drawLossOverlay(dt);
        } else if (
          S.paused &&
          !S.silentPause &&
          canvas.id !== "lensCanvas" &&
          !hasBlockingUiOverlay() &&
          (!inStageMode || S.hasActivePlay)
        ) {
          drawPausedOverlay();
        }
      } finally {
        inRender = false;
      }
    }

    function draw(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
      lastFrameTs = ts;

      if (S.mode === "custom" || !S.playGrid.length) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const hidden = isCanvasHidden();
      if (hidden) {
        if (hiddenStartTs === null) hiddenStartTs = Date.now();
        rafId = requestAnimationFrame(draw);
        return;
      } else if (hiddenStartTs !== null) {
        if (!S.paused && !S.finished) {
          S.startTs += Math.max(0, Date.now() - hiddenStartTs);
        }
        hiddenStartTs = null;
        resize();
      }

      const handler = getModeHandler();
      if (!S.finished && !S.paused) {
        if (!S.awaitingFirstMove) {
          S.activePlayTime += dt;
          if (S.activePlayTime >= 0.25) S.hasActivePlay = true;
        }
        handler?.update?.(S, api, dt);
      }

      // Decay shake/flash during active play AND after win/loss (so pausing inside onWin/onLoss never traps flash/shake)
      if (!S.paused || S.finished) {
        if (S.shakeTime > 0) S.shakeTime = Math.max(0, S.shakeTime - dt);
        if (S.flashTime > 0) S.flashTime = Math.max(0, S.flashTime - dt);
      }

      renderScene(dt, ts);

      rafId = requestAnimationFrame(draw);
    }

    // Touch swipe, continuous drag-to-trace, tap-to-step (maze) & canvas tap/aim (60fps modes)
    function onPointerDown(e) {
      if (S.finished) {
        const settledElapsed = S.winData?.elapsed ?? S.lossData?.elapsed ?? 0;
        if (canvas.id !== "lensCanvas" && !hasBlockingUiOverlay() && settledElapsed >= 0.4) {
          const screen3 = document.getElementById("screen3");
          const winReplayBtn = document.getElementById("winReplayBtn");
          if (screen3?.classList?.contains("active") && winReplayBtn) {
            winReplayBtn.click();
          } else {
            global.SketchSFX?.play("click");
            restart();
            callbacks.onRestart?.({ mode: S.mode });
          }
        }
        return;
      }
      if (S.paused) {
        if (canResumeFromCanvasTap()) {
          global.SketchSFX?.play("click");
          resume();
        }
        return;
      }
      // Keep multi-touch drags clean: ignore stray secondary pointers while a primary drag is active
      if (touchOrigin && e.pointerId !== undefined && touchOrigin.pointerId !== e.pointerId) {
        return;
      }
      const r = canvas.getBoundingClientRect();
      const cx = ((e.clientX - r.left) / Math.max(1, r.width)) * viewW;
      const cy = ((e.clientY - r.top) / Math.max(1, r.height)) * viewH;
      touchOrigin = {
        pointerId: e.pointerId,
        x: e.clientX,
        y: e.clientY,
        dragX: e.clientX,
        dragY: e.clientY,
        cx,
        cy,
        dragStepped: false
      };

      getModeHandler()?.onPointerDown?.(S, api, { cx, cy, layout: getLayout(), event: e });
    }
    function onPointerMove(e) {
      if (!touchOrigin || S.paused || S.finished || !isMazeMode()) return;
      if (e.pointerId !== undefined && touchOrigin.pointerId !== e.pointerId) return;
      if (canvas.id === "lensCanvas" || !S.playGrid.length) return;
      const r = canvas.getBoundingClientRect();
      const { tile } = getLayout();
      const tileScreenPx = (tile * Math.max(1, r.width)) / Math.max(1, viewW);
      const stepThresh = Math.max(26, tileScreenPx * 0.85);
      const dx = e.clientX - touchOrigin.dragX;
      const dy = e.clientY - touchOrigin.dragY;
      if (Math.hypot(dx, dy) >= stepThresh) {
        const horizFirst = Math.abs(dx) >= Math.abs(dy);
        const primary = horizFirst ? [dx > 0 ? 1 : -1, 0] : [0, dy > 0 ? 1 : -1];
        const secondaryMag = horizFirst ? Math.abs(dy) : Math.abs(dx);
        const secondary =
          secondaryMag >= stepThresh * 0.45
            ? horizFirst
              ? [0, dy > 0 ? 1 : -1]
              : [dx > 0 ? 1 : -1, 0]
            : null;
        if (!isWallAt(S.player.x + primary[0], S.player.y + primary[1])) {
          step(primary[0], primary[1]);
        } else if (secondary && !isWallAt(S.player.x + secondary[0], S.player.y + secondary[1])) {
          step(secondary[0], secondary[1]);
        } else {
          step(primary[0], primary[1]);
        }
        touchOrigin.dragX = e.clientX;
        touchOrigin.dragY = e.clientY;
        touchOrigin.dragStepped = true;
      }
    }
    function onPointerUp(e) {
      if (!touchOrigin) return;
      if (e.pointerId !== undefined && touchOrigin.pointerId !== e.pointerId) return;
      const dx = e.clientX - touchOrigin.x;
      const dy = e.clientY - touchOrigin.y;
      const origin = touchOrigin;
      touchOrigin = null;
      if (S.paused || S.finished || !isMazeMode() || origin.dragStepped) return;
      if (Math.hypot(dx, dy) < 18) {
        if (canvas.id === "lensCanvas" || !S.playGrid.length) return;
        const { tile, offX, offY } = getLayout();
        const gx = (origin.cx - offX) / tile;
        const gy = (origin.cy - offY) / tile;
        getModeHandler()?.onCanvasTap?.(S, api, { gx, gy, cx: origin.cx, cy: origin.cy });
        return;
      }
      if (Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? 1 : -1, 0);
      else step(0, dy > 0 ? 1 : -1);
    }
    function onPointerCancel(e) {
      if (!touchOrigin) return;
      if (e && e.pointerId !== undefined && touchOrigin.pointerId !== e.pointerId) return;
      touchOrigin = null;
    }
    function restart() {
      global.SketchSFX?.resetCoinStreak?.();
      if (S.mode === "custom" && arcadeHost) {
        S.paused = false;
        S.silentPause = false;
        S.finished = false;
        pauseStartTs = null;
        arcadeHost.restart();
      } else {
        buildPlayState();
      }
    }

    function isInstantRetryContextReady() {
      if (canvas.id === "lensCanvas") return false;
      if (!S.currentLevelObj) return false;
      if (S.mode !== "custom" && !S.playGrid.length) return false;
      const screen3 = document.getElementById("screen3");
      if (screen3 && !screen3.classList.contains("active")) return false;
      if (screen3 && screen3.classList.contains("coach-open")) return false;
      const blockingModalIds = ["qrModal", "stickersModal", "trustModal"];
      for (const id of blockingModalIds) {
        const el = document.getElementById(id);
        if (el && el.classList.contains("open")) return false;
      }
      const stageStart = document.getElementById("stageStartOverlay");
      if (stageStart && !stageStart.hidden) {
        const sr = stageStart.getBoundingClientRect();
        if (sr.width >= 1 && sr.height >= 1) return false;
      }
      if (S.mode === "custom") {
        const hostBox = canvas.parentElement;
        if (!hostBox) return false;
        const rect = hostBox.getBoundingClientRect();
        return rect.width >= 1 && rect.height >= 1;
      }
      return !isCanvasHidden();
    }

    // Instant R-key retry (outside text inputs & blocking modals)
    function onKeyDown(e) {
      if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key !== "r" && e.key !== "R") return;
      const active = document.activeElement;
      const tag = active?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || active?.isContentEditable) return;
      if (!isInstantRetryContextReady()) return;

      e.preventDefault();
      const winSheet = document.getElementById("winSheet");
      const winReplayBtn = document.getElementById("winReplayBtn");
      if (winSheet && winSheet.classList.contains("show") && winReplayBtn) {
        winReplayBtn.click();
        return;
      }
      global.SketchSFX?.play("click");
      restart();
      if (S.mode === "custom") {
        arcadeHost?.start?.();
      } else {
        const heroPos = getModeHandler()?.getHeroPos?.(S) || {
          x: S.startPos.x + 0.5,
          y: S.startPos.y + 0.5
        };
        pop(heroPos.x, Math.max(0.35, heroPos.y - 0.35), "Retry", "#7A5FA8");
      }
      callbacks.onRestart?.({ mode: S.mode });
    }

    function onWindowResize() {
      resize();
    }

    let resizeObserver = null;
    if (typeof global.ResizeObserver === "function") {
      try {
        resizeObserver = new global.ResizeObserver(() => {
          resize();
        });
        resizeObserver.observe(canvas);
      } catch {
        resizeObserver = null;
      }
    }

    global.addEventListener("resize", onWindowResize);
    document.addEventListener("fullscreenchange", onWindowResize);
    if (canvas.id !== "lensCanvas") {
      global.addEventListener("keydown", onKeyDown);
    }
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerCancel);

    resize();
    rafId = requestAnimationFrame(draw);

    return {
      loadLevel,
      step,
      setInput,
      triggerAction,
      setMode,
      start,
      setStageActive,
      pause,
      resume,
      isPaused: () => S.paused,
      setHeroImage,
      setBackdrop,
      resize,
      restart,
      getStats: () => {
        if (S.mode === "custom" && arcadeHost) return arcadeHost.getStats();
        return {
          coinsGot: S.coinsGot,
          coinsTotal: S.coinsTotal,
          deaths: S.deaths,
          timeSec: S.elapsed,
          mode: S.mode,
          finished: S.finished
        };
      },
      destroy: () => {
        if (rafId) cancelAnimationFrame(rafId);
        stopFoeTicker();
        clearTapPulseTimers();
        cleanupPreviousHandler();
        wallStampCache = null;
        arcadeHost?.destroy();
        resizeObserver?.disconnect();
        global.removeEventListener("resize", onWindowResize);
        document.removeEventListener("fullscreenchange", onWindowResize);
        if (canvas.id !== "lensCanvas") {
          global.removeEventListener("keydown", onKeyDown);
        }
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointermove", onPointerMove);
        canvas.removeEventListener("pointerup", onPointerUp);
        canvas.removeEventListener("pointercancel", onPointerCancel);
        document.removeEventListener("visibilitychange", onVisibilityChange);
        global.removeEventListener("blur", onWindowBlur);
      }
    };
  }

  global.SketchGame = { mount };
})(window);
