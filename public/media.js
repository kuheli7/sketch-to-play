/**
 * Client-side generated art & trailer helper exposed as window.SketchMedia.
 * Fails soft on every error and never blocks gameplay.
 */
(function (global) {
  const ART_TIMEOUT_MS = 22000;
  const STATUS_WAIT_CAP_MS = 700;
  const TRAILER_POLL_MS = 3500;
  const TRAILER_MAX_WAIT_MS = 120000;
  const TRAILER_CACHE_TTL_MS = 4 * 60 * 1000;
  const TRAILER_CACHE_MAX = 8;
  const CACHE_MAX = 24;
  const SKETCH_DOWNSCALE_THRESHOLD = 100000; // ~75 KB binary
  const SKETCH_MAX_DIM = 384;

  const available = {
    art: true,
    character: true,
    trailer: false,
    scene3d: true,
    heroVideo: true
  };

  const MASCOTS = Object.freeze({
    laptop: "/img/mascot-laptop.png",
    waving: "/img/mascot-waving.png",
    pencil: "/img/mascot-pencil.png",
    thinking: "/img/mascot-thinking.png",
    cheering: "/img/mascot-cheering.png",
    sad: "/img/mascot-sad.png"
  });

  // Pre-rendered kawaii 2.5D storybook hero sprites on #FFFFFF white backgrounds
  const STATIC_HEROES = Object.freeze(
    Object.defineProperties(
      {
        "cat-explorer": "/img/heroes/cat-explorer.png",
        "cat-jumper": "/img/heroes/cat-jumper.png",
        "cat-rocket": "/img/heroes/cat-rocket.png",
        "cat-racer": "/img/heroes/cat-racer.png",
        "candy-dragon": "/img/heroes/candy-dragon.png",
        "lantern-detective": "/img/heroes/lantern-detective.png"
      },
      {
        explorer: { value: "/img/heroes/cat-explorer.png", enumerable: false },
        jumper: { value: "/img/heroes/cat-jumper.png", enumerable: false },
        rocket: { value: "/img/heroes/cat-rocket.png", enumerable: false },
        racer: { value: "/img/heroes/cat-racer.png", enumerable: false },
        dragon: { value: "/img/heroes/candy-dragon.png", enumerable: false },
        detective: { value: "/img/heroes/lantern-detective.png", enumerable: false }
      }
    )
  );

  // Pre-rendered Gemini-painted storybook backdrops for unmodified built-in sample worlds
  // (instant ~15ms load, zero API wait, and still work if the lab API key is later disabled).
  const STATIC_WORLDS = Object.freeze({
    "turbo-drift": {
      url: "/media/worlds/turbo-drift.jpg",
      title: "turbo paper speedway",
      theme: "terracotta",
      gameMode: "racer",
      bg: "#f5ece6"
    },
    "sunstone-runner": {
      url: "/media/worlds/turbo-drift.jpg",
      title: "sunstone jump runner",
      theme: "terracotta",
      gameMode: "custom",
      bg: "#f5ece6"
    },
    "dino-dash": {
      url: "/media/worlds/turbo-drift.jpg",
      title: "volcano dino dash",
      theme: "terracotta",
      gameMode: "rush",
      bg: "#f5ece6"
    },
    "sky-jumper": {
      url: "/media/worlds/sky-jumper.jpg",
      title: "cloud hop ledges",
      theme: "moss",
      gameMode: "platformer",
      bg: "#edf2ec"
    },
    "fruit-catcher": {
      url: "/media/worlds/sky-jumper.jpg",
      title: "starfruit orchard catch",
      theme: "moss",
      gameMode: "custom",
      bg: "#edf2ec"
    },
    "star-blaster": {
      url: "/media/worlds/star-blaster.jpg",
      title: "nebula laser arena",
      theme: "space",
      gameMode: "blaster",
      bg: "#1d2436"
    },
    "space-tag": {
      url: "/media/worlds/star-blaster.jpg",
      title: "starlight monster tag",
      theme: "space",
      gameMode: "chase",
      bg: "#1d2436"
    },
    "flappy-dragon": {
      url: "/media/worlds/flappy-dragon.jpg",
      title: "flappy candy dragon",
      theme: "candy",
      gameMode: "custom",
      bg: "#f7eff3"
    },
    "manor-detective": {
      url: "/media/worlds/manor-detective.jpg",
      title: "lantern manor clues",
      theme: "lantern",
      gameMode: "custom",
      bg: "#26232e"
    },
    "sunlit-courtyard": {
      url: "/media/worlds/sunlit-courtyard.jpg",
      title: "sunny notebook quest",
      theme: "pastel",
      gameMode: "quest",
      bg: "#f4f0fa"
    },
    "pearl-reef": {
      url: "/media/worlds/pearl-reef.jpg",
      title: "coral pearl lock",
      theme: "coastal",
      gameMode: "treasure",
      bg: "#eaf1f5"
    }
  });

  const STATIC_WORLDS_BY_SIG = Object.freeze(
    Object.values(STATIC_WORLDS).reduce((acc, entry) => {
      acc[`${entry.title}::${entry.theme}::${entry.gameMode}`] = entry;
      return acc;
    }, {})
  );

  const imageCache = new Map();
  const pendingCache = new Map();
  const dataUrlCache = new Map();
  const characterCache = new Map();
  const characterPendingCache = new Map();
  const staticHeroCache = new Map();
  const staticHeroPendingCache = new Map();
  const STATIC_HERO_FALLBACK_TTL_MS = 15000;
  const trailerCache = new Map();

  let statusResolved = false;
  let statusKnown = false;
  let trailerActive = false;
  let activeTrailerKey = null;
  let activeTrailerPromise = null;
  let activeTrailerStage = "starting";
  const activeTrailerListeners = new Set();

  function boundedGet(map, key) {
    if (!map.has(key)) return undefined;
    const val = map.get(key);
    map.delete(key);
    map.set(key, val);
    return val;
  }

  function boundedSet(map, key, val) {
    if (map.has(key)) {
      map.delete(key);
    } else if (map.size >= CACHE_MAX) {
      const oldest = map.keys().next().value;
      if (oldest !== undefined) map.delete(oldest);
    }
    map.set(key, val);
  }

  function quickHash(str) {
    if (!str || typeof str !== "string") return "";
    let h = 2166136261;
    const step = Math.max(1, Math.floor(str.length / 256));
    for (let i = 0; i < str.length; i += step) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return `${str.length}:${(h >>> 0).toString(16)}`;
  }

  const ready = (async function syncStatus() {
    try {
      if (typeof global.fetch !== "function") return available;
      const res = await fetch("/api/media/status", { method: "GET", cache: "no-store" });
      if (!res.ok) return available;
      const data = await res.json().catch(() => null);
      if (data && typeof data === "object") {
        available.art = Boolean(data.art);
        available.trailer = Boolean(data.trailer);
        if ("character" in data) available.character = Boolean(data.character);
        if ("scene3d" in data) available.scene3d = Boolean(data.scene3d);
        if ("heroVideo" in data) available.heroVideo = Boolean(data.heroVideo);
        statusKnown = true;
      }
    } catch {
      // Fail soft; keep defaults
    } finally {
      statusResolved = true;
      try {
        if (typeof global.dispatchEvent === "function" && typeof CustomEvent === "function") {
          global.dispatchEvent(new CustomEvent("sketchmedia:ready", { detail: { ...available } }));
        }
      } catch {
        // Ignore event dispatch errors
      }
    }
    return available;
  })();

  async function waitForStatusBriefly() {
    if (statusResolved) return;
    await Promise.race([
      ready,
      new Promise(resolve => setTimeout(resolve, STATUS_WAIT_CAP_MS))
    ]);
  }

  function resolveSketchUrl(level) {
    const raw =
      level?.sketchDataUrl || level?.sourcePhotoDataUrl || level?.photoDataUrl || null;
    if (typeof raw === "string" && raw.startsWith("data:image/")) return raw;
    // Recover the active uploaded/drawn sketch from Screen 2's preview DOM for non-sample levels
    // if the caller didn't attach sketchDataUrl directly onto the level object.
    const id = typeof level?.id === "string" ? level.id.trim().toLowerCase() : "";
    if (!id || !STATIC_WORLDS[id]) {
      try {
        const previewImg =
          typeof document !== "undefined" &&
          document.querySelector('#sketchPreviewCard:not(.no-photo) #stampPhotoBox img[src^="data:image/"]');
        const domSrc = previewImg?.getAttribute?.("src") || "";
        if (domSrc.startsWith("data:image/")) return domSrc;
      } catch {
        // Ignore DOM read errors
      }
    }
    return null;
  }

  function makeCacheKey(level) {
    if (!level || typeof level !== "object") return "default";
    const pal = level.palette
      ? [level.palette.bg, level.palette.surface, level.palette.accent]
          .map(v => String(v || "").trim().toLowerCase())
          .join("|")
      : "";
    const sketchUrl = resolveSketchUrl(level);
    return [
      String(level.title || "").trim().toLowerCase().slice(0, 60),
      String(level.theme || "pastel").trim().toLowerCase(),
      String(level.gameMode || "quest").trim().toLowerCase(),
      String(level.story || "").trim().slice(0, 100),
      String(level.twist || "").trim().slice(0, 80),
      pal,
      sketchUrl ? quickHash(sketchUrl) : ""
    ].join("::");
  }

  function loadImageFromDataUrl(dataUrl) {
    return new Promise(resolve => {
      if (!dataUrl || typeof dataUrl !== "string") return resolve(null);
      let settled = false;
      const done = val => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(val);
      };
      const timer = setTimeout(() => done(null), 8000);
      try {
        const img = new Image();
        img.decoding = "async";
        img.onload = () => done(img.naturalWidth > 0 ? img : null);
        img.onerror = () => done(null);
        img.src = dataUrl;
      } catch {
        done(null);
      }
    });
  }

  async function downscaleSketchDataUrl(dataUrl) {
    if (!dataUrl || typeof dataUrl !== "string") return null;
    if (dataUrl.length <= SKETCH_DOWNSCALE_THRESHOLD) return dataUrl;
    try {
      const img = await loadImageFromDataUrl(dataUrl);
      if (!img) return dataUrl.length < 1500000 ? dataUrl : null;
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return null;
      const scale = Math.min(1, SKETCH_MAX_DIM / Math.max(w, h));
      const tw = Math.max(32, Math.round(w * scale));
      const th = Math.max(32, Math.round(h * scale));
      const canvas = document.createElement("canvas");
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext("2d");
      if (!ctx) return dataUrl.length < 1500000 ? dataUrl : null;
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, tw, th);
      ctx.drawImage(img, 0, 0, tw, th);
      const compact = canvas.toDataURL("image/jpeg", 0.72);
      return compact && compact.startsWith("data:image/") ? compact : null;
    } catch {
      return dataUrl.length < 1500000 ? dataUrl : null;
    }
  }

  async function fetchJsonSoft(url, options, timeoutMs, externalSignal) {
    if (externalSignal?.aborted) return null;
    const hasAbort = typeof AbortController === "function";
    const controller = hasAbort ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    const onExternalAbort = () => controller?.abort();
    if (externalSignal && controller) {
      externalSignal.addEventListener("abort", onExternalAbort, { once: true });
    }
    try {
      const res = await fetch(url, {
        ...options,
        ...(controller ? { signal: controller.signal } : {})
      });
      if (!res.ok) return null;
      return await res.json().catch(() => null);
    } catch {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
      if (externalSignal && controller) {
        externalSignal.removeEventListener("abort", onExternalAbort);
      }
    }
  }

  function sleepSoft(ms, signal) {
    return new Promise(resolve => {
      if (signal?.aborted) return resolve();
      const timer = setTimeout(() => {
        if (signal) signal.removeEventListener("abort", onAbort);
        resolve();
      }, ms);
      const onAbort = () => {
        clearTimeout(timer);
        resolve();
      };
      if (signal) signal.addEventListener("abort", onAbort, { once: true });
    });
  }

  function raceWithAbort(promise, signal) {
    if (!signal) return promise;
    if (signal.aborted) return Promise.resolve(null);
    return new Promise(resolve => {
      let done = false;
      const finish = val => {
        if (done) return;
        done = true;
        signal.removeEventListener("abort", onAbort);
        resolve(val);
      };
      const onAbort = () => finish(null);
      signal.addEventListener("abort", onAbort, { once: true });
      promise.then(
        val => finish(val),
        () => finish(null)
      );
    });
  }

  function hexToRgbTuple(hex) {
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

  function paletteMatchesStaticEntry(level, entry) {
    if (!entry?.bg || !level?.palette?.bg) return true;
    const a = hexToRgbTuple(level.palette.bg);
    const b = hexToRgbTuple(entry.bg);
    if (!a || !b) return true;
    // Allow minor shade jitter, but bypass static world if Coach shifted the world palette
    const dist = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    return dist <= 58;
  }

  function resolveStaticWorldUrl(level, options = {}) {
    if (!level || typeof level !== "object" || options?.skipStatic || options?.refresh) return null;
    if (resolveSketchUrl(level)) return null;
    const id = typeof level.id === "string" ? level.id.trim().toLowerCase() : "";
    if (id) {
      const entry = STATIC_WORLDS[id];
      if (!entry) return null;
      const title = String(level.title || entry.title).trim().toLowerCase();
      const theme = String(level.theme || entry.theme).trim().toLowerCase();
      const gameMode = String(level.gameMode || entry.gameMode).trim().toLowerCase();
      if (title !== entry.title || theme !== entry.theme || gameMode !== entry.gameMode) return null;
      if (!paletteMatchesStaticEntry(level, entry)) return null;
      return entry.url;
    }
    // Also match unmodified built-in samples opened via shared QR links or server fallback (where id is omitted)
    const title = String(level.title || "").trim().toLowerCase();
    const theme = String(level.theme || "").trim().toLowerCase();
    const gameMode = String(level.gameMode || "").trim().toLowerCase();
    if (!title || !theme || !gameMode) return null;
    const entry = STATIC_WORLDS_BY_SIG[`${title}::${theme}::${gameMode}`];
    if (!entry || !paletteMatchesStaticEntry(level, entry)) return null;
    return entry.url;
  }

  function imageToCompactDataUrl(img, maxDim = 512) {
    try {
      if (!img || !img.naturalWidth || !img.naturalHeight) return null;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
      const tw = Math.max(64, Math.round(img.naturalWidth * scale));
      const th = Math.max(36, Math.round(img.naturalHeight * scale));
      const canvas = document.createElement("canvas");
      canvas.width = tw;
      canvas.height = th;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, tw, th);
      const out = canvas.toDataURL("image/jpeg", 0.8);
      return out && out.startsWith("data:image/") ? out : null;
    } catch {
      return null;
    }
  }

  async function backdrop(level, options = {}) {
    try {
      if (!level || typeof level !== "object") return null;
      const signal = options?.signal || null;
      if (signal?.aborted) return null;

      const isRefresh = Boolean(options?.refresh);
      const key = makeCacheKey(level);

      if (!isRefresh) {
        const cached = boundedGet(imageCache, key);
        if (cached) {
          return cached;
        }

        // Fast path for unmodified showcase sample worlds: instant static Gemini-painted art
        const staticUrl = resolveStaticWorldUrl(level, options);
        if (staticUrl) {
          const staticKey = `static::${staticUrl}`;
          const staticPending = pendingCache.get(staticKey);
          const staticWork =
            staticPending ||
            (async () => {
              const img = await loadImageFromDataUrl(staticUrl);
              if (!img) return null;
              try {
                img.dataset.model = "gemini-3.1-flash-lite-image";
                img.dataset.source = "static-world";
              } catch {
                // Ignore dataset errors
              }
              return img;
            })();
          if (!staticPending) {
            pendingCache.set(staticKey, staticWork);
            staticWork.finally(() => {
              if (pendingCache.get(staticKey) === staticWork) pendingCache.delete(staticKey);
            });
          }
          const staticImg = await raceWithAbort(staticWork, signal);
          if (signal?.aborted) return null;
          if (staticImg) {
            boundedSet(imageCache, key, staticImg);
            return staticImg;
          }
        }
      }

      await raceWithAbort(waitForStatusBriefly(), signal);
      if (signal?.aborted) return null;
      if (statusKnown && !available.art) return null;

      if (!isRefresh && pendingCache.has(key)) {
        return await raceWithAbort(pendingCache.get(key), signal);
      }

      const variant =
        options?.variant !== undefined && options?.variant !== null
          ? options.variant
          : isRefresh
            ? Date.now() % 10000
            : undefined;

      const pendingKey = isRefresh ? `${key}::refresh::${variant}::${Math.random()}` : key;

      const work = (async () => {
        const payload = {
          title: level.title || "",
          story: level.story || "",
          theme: level.theme || "pastel",
          gameMode: level.gameMode || "quest",
          palette: level.palette || null
        };
        if (level.twist) {
          payload.twist = level.twist;
        }
        if (isRefresh) {
          payload.refresh = true;
          payload.variant = variant;
        } else if (variant !== undefined) {
          payload.variant = variant;
        }
        const sketchUrl = resolveSketchUrl(level);
        if (sketchUrl) {
          const compactSketch = await downscaleSketchDataUrl(sketchUrl);
          if (compactSketch) {
            payload.sketchDataUrl = compactSketch;
          }
        }

        const data = await fetchJsonSoft(
          "/api/art",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          },
          ART_TIMEOUT_MS,
          null
        );

        if (!data || !data.imageDataUrl) {
          return null;
        }

        const img = await loadImageFromDataUrl(data.imageDataUrl);
        if (!img) return null;
        if (data.model) {
          try {
            img.dataset.model = String(data.model);
            img.dataset.source = isRefresh ? "gemini-refresh" : "gemini";
          } catch {
            // Ignore dataset errors
          }
        }
        boundedSet(dataUrlCache, key, data.imageDataUrl);
        boundedSet(imageCache, key, img);
        return img;
      })();

      pendingCache.set(pendingKey, work);
      work.finally(() => {
        if (pendingCache.get(pendingKey) === work) {
          pendingCache.delete(pendingKey);
        }
      });

      return await raceWithAbort(work, signal);
    } catch {
      return null;
    }
  }

  function makeCharacterCacheKey(level, prompt) {
    const lvl = level && typeof level === "object" ? level : {};
    return [
      String(lvl.title || "").trim().toLowerCase().slice(0, 60),
      String(lvl.theme || "pastel").trim().toLowerCase(),
      String(lvl.story || "").trim().toLowerCase().slice(0, 100),
      String(lvl.sprites?.hero || lvl.heroEmoji || "").trim(),
      String(prompt || "").trim().toLowerCase().slice(0, 160)
    ].join("::");
  }

  function cloneSpriteCanvas(srcCanvas) {
    if (!srcCanvas || !srcCanvas.width || !srcCanvas.height) return null;
    const copy = document.createElement("canvas");
    copy.width = srcCanvas.width;
    copy.height = srcCanvas.height;
    const ctx = copy.getContext("2d");
    if (!ctx) return srcCanvas;
    ctx.drawImage(srcCanvas, 0, 0);
    try {
      if (srcCanvas.dataset?.model) copy.dataset.model = srcCanvas.dataset.model;
      if (srcCanvas.dataset?.source) copy.dataset.source = srcCanvas.dataset.source;
    } catch {
      // Ignore dataset errors
    }
    return copy;
  }

  /**
   * Resolves the pre-baked kawaii hero sprite URL for a level, or null for racer (unless
   * opts.includeRacer === true) and pure board/paddle custom games (unless explicitly requested).
   */
  function resolveStaticHeroUrl(level, opts = {}) {
    if (opts?.preset && STATIC_HEROES[opts.preset]) {
      return STATIC_HEROES[opts.preset];
    }
    if (!level || typeof level !== "object") return null;

    const id = String(level.id || level.templateId || level.customType || "").trim().toLowerCase();
    const gameMode = String(level.gameMode || "quest").trim().toLowerCase();
    const theme = String(level.theme || "").trim().toLowerCase();
    const title = String(level.title || "").trim();
    const story = String(level.story || "").trim();
    const heroEmoji = String(level.sprites?.hero || level.heroEmoji || "").trim();
    const titleAndStory = `${id} ${title} ${story}`;

    // Skip racer by default unless opts.includeRacer === true (racer.js renders an animated 2.5D coupe)
    if (gameMode === "racer" || id === "turbo-drift") {
      return opts?.includeRacer === true ? STATIC_HEROES["cat-racer"] : null;
    }

    // Skip pure board/paddle custom games where there is no character avatar unless explicitly requested
    const allowBoard = opts?.includeBoard === true || opts?.force === true;
    if (!allowBoard && (gameMode === "custom" || !level.gameMode)) {
      if (
        /\b(four[-\s]?in[-\s]?a[-\s]?row|othello|reversi|brick[-\s]?breaker|breakout|pong)\b/i.test(
          titleAndStory
        ) ||
        /\bconnect\b/i.test(`${id} ${title}`) ||
        /\bconnect[-\s]?(?:four|4|discs|tokens)\b/i.test(story)
      ) {
        return null;
      }
    }

    // Dragon / flappy levels
    if (
      id === "flappy-dragon" ||
      heroEmoji.startsWith("🐉") ||
      /\b(dragon|flappy|wyvern|wings)\b/i.test(titleAndStory)
    ) {
      return STATIC_HEROES["candy-dragon"];
    }

    // Detective / mystery / manor levels
    if (
      id === "manor-detective" ||
      theme === "detective" ||
      theme === "noir" ||
      theme === "lantern" ||
      heroEmoji.startsWith("🕵") ||
      /\b(detective|mystery|clue|sleuth|manor|lantern)\b/i.test(titleAndStory)
    ) {
      return STATIC_HEROES["lantern-detective"];
    }

    // Blaster mode or space/cosmic games
    if (
      gameMode === "blaster" ||
      id === "star-blaster" ||
      id === "space-tag" ||
      theme === "space" ||
      theme === "galaxy" ||
      /^(🚀|🛸|👾|👽)/.test(heroEmoji) ||
      /\b(space|cosmic|rocket|galaxy|nebula|astro|starship|blaster|asteroid|alien)\b/i.test(
        titleAndStory
      )
    ) {
      return STATIC_HEROES["cat-rocket"];
    }

    // Platformer mode or runner/jump custom games like sunstone-runner
    if (
      gameMode === "platformer" ||
      id === "sky-jumper" ||
      id === "sunstone-runner" ||
      /\b(platformer|jumper|jump|runner|parkour|hop|ledge|ledges|trampoline|bounce)\b/i.test(
        titleAndStory
      )
    ) {
      return STATIC_HEROES["cat-jumper"];
    }

    // Optional racer-themed custom games when explicitly requested
    if (
      opts?.includeRacer === true &&
      /\b(racer|racecar|kart|speedway|drift|rally)\b/i.test(titleAndStory)
    ) {
      return STATIC_HEROES["cat-racer"];
    }

    // Default / maze modes (quest, treasure, chase, rush) and general custom games
    return STATIC_HEROES["cat-explorer"];
  }

  /**
   * Strips solid white / neutral near-white exterior background
   * (min(r,g,b) >= 236 && max(r,g,b) - min(r,g,b) <= 16) via 4-connected flood-fill
   * seeded from the 4 corners & outer edges so interior cream/white details inside
   * the #361A6D contour stay opaque, softens 1px edge halos, trims empty margins,
   * and scales onto a crisp offscreen canvas <= 160x160.
   */
  function cutoutCharacterSprite(img, modelName, sourceTag = "ai-character") {
    if (!img || typeof document === "undefined") return null;
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    if (!srcW || !srcH) return null;

    const MAX_SPRITE_DIM = 160;
    const WORK_MAX_DIM = 320;
    const TRIM_PAD = 2;

    const workScale = Math.min(1, WORK_MAX_DIM / Math.max(srcW, srcH));
    const w = Math.max(2, Math.round(srcW * workScale));
    const h = Math.max(2, Math.round(srcH * workScale));

    const workCanvas = document.createElement("canvas");
    workCanvas.width = w;
    workCanvas.height = h;
    const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
    if (!wctx) return null;
    wctx.imageSmoothingEnabled = true;
    wctx.imageSmoothingQuality = "high";
    wctx.drawImage(img, 0, 0, w, h);

    let imgData;
    try {
      imgData = wctx.getImageData(0, 0, w, h);
    } catch {
      return null;
    }

    const d = imgData.data;
    const total = w * h;
    const visited = new Uint8Array(total);
    const bgMask = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    const isExteriorWhite = idx => {
      const a = d[idx + 3];
      if (a < 16) return true;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      const minC = Math.min(r, g, b);
      const maxC = Math.max(r, g, b);
      return minC >= 236 && maxC - minC <= 16;
    };

    const seedIfBg = (x, y) => {
      const pos = y * w + x;
      if (visited[pos]) return;
      visited[pos] = 1;
      if (isExteriorWhite(pos * 4)) {
        bgMask[pos] = 1;
        queue[tail++] = pos;
      }
    };

    // Seed flood-fill from the 4 corners and all 4 outer edges
    seedIfBg(0, 0);
    seedIfBg(w - 1, 0);
    seedIfBg(0, h - 1);
    seedIfBg(w - 1, h - 1);
    for (let x = 0; x < w; x++) {
      seedIfBg(x, 0);
      seedIfBg(x, h - 1);
    }
    for (let y = 1; y < h - 1; y++) {
      seedIfBg(0, y);
      seedIfBg(w - 1, y);
    }

    while (head < tail) {
      const pos = queue[head++];
      const x = pos % w;
      const y = (pos - x) / w;
      if (x > 0) seedIfBg(x - 1, y);
      if (x + 1 < w) seedIfBg(x + 1, y);
      if (y > 0) seedIfBg(x, y - 1);
      if (y + 1 < h) seedIfBg(x, y + 1);
    }

    for (let pos = 0; pos < total; pos++) {
      if (bgMask[pos]) {
        d[pos * 4 + 3] = 0;
      }
    }

    // Soften 1px anti-aliased pale white fringe directly bordering the flood-filled exterior
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const pos = y * w + x;
        if (bgMask[pos]) continue;
        const touchesBg =
          (x > 0 && bgMask[pos - 1]) ||
          (x + 1 < w && bgMask[pos + 1]) ||
          (y > 0 && bgMask[pos - w]) ||
          (y + 1 < h && bgMask[pos + w]);
        if (!touchesBg) continue;
        const idx = pos * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const sat = Math.max(r, g, b) - Math.min(r, g, b);
        if (lum > 205 && sat < 32) {
          const factor = Math.max(0, Math.min(1, (242 - lum) / 42));
          d[idx + 3] = Math.round(d[idx + 3] * factor);
        }
      }
    }

    wctx.putImageData(imgData, 0, 0);

    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let visibleCount = 0;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (d[(y * w + x) * 4 + 3] > 20) {
          visibleCount++;
          if (x < minX) minX = x;
          if (y < minY) minY = y;
          if (x > maxX) maxX = x;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (visibleCount < 8 || maxX < minX || maxY < minY) {
      return null;
    }

    const trimW = maxX - minX + 1;
    const trimH = maxY - minY + 1;
    const maxInner = MAX_SPRITE_DIM - TRIM_PAD * 2;
    const outScale = Math.min(1, maxInner / Math.max(trimW, trimH));
    const drawW = Math.max(1, Math.round(trimW * outScale));
    const drawH = Math.max(1, Math.round(trimH * outScale));
    const outW = Math.min(MAX_SPRITE_DIM, drawW + TRIM_PAD * 2);
    const outH = Math.min(MAX_SPRITE_DIM, drawH + TRIM_PAD * 2);

    const canvas = document.createElement("canvas");
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.clearRect(0, 0, outW, outH);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(
      workCanvas,
      minX,
      minY,
      trimW,
      trimH,
      Math.floor((outW - drawW) / 2),
      Math.floor((outH - drawH) / 2),
      drawW,
      drawH
    );

    try {
      if (modelName) {
        canvas.dataset.model = String(modelName);
      }
      if (sourceTag) {
        canvas.dataset.source = String(sourceTag);
      }
    } catch {
      // Ignore dataset errors
    }

    const outDataUrl = canvas.toDataURL("image/png");
    if (!outDataUrl || !outDataUrl.startsWith("data:image/png")) return null;
    return { canvas, dataUrl: outDataUrl, model: modelName || null };
  }

  async function defaultHero(level, opts = {}) {
    try {
      const signal = opts?.signal || null;
      if (signal?.aborted) return null;

      const heroUrl = resolveStaticHeroUrl(level, opts);
      if (!heroUrl) return null;

      const clonePresetResult = entry => {
        if (!entry?.canvas || !entry?.dataUrl) return null;
        const cloned = cloneSpriteCanvas(entry.canvas);
        if (!cloned) return null;
        try {
          cloned.dataset.model = "kawaii-preset";
          cloned.dataset.source = "kawaii-hero";
        } catch {
          // Ignore dataset errors
        }
        return {
          canvas: cloned,
          dataUrl: entry.dataUrl,
          model: "kawaii-preset"
        };
      };

      const cached = staticHeroCache.get(heroUrl);
      if (cached) {
        const expiredFallback =
          cached.isFallback && Date.now() - (cached.ts || 0) > STATIC_HERO_FALLBACK_TTL_MS;
        if (!expiredFallback) {
          const clonedResult = clonePresetResult(cached);
          if (clonedResult) return clonedResult;
        } else {
          staticHeroCache.delete(heroUrl);
        }
      }

      if (staticHeroPendingCache.has(heroUrl)) {
        const shared = await raceWithAbort(staticHeroPendingCache.get(heroUrl), signal);
        return clonePresetResult(shared);
      }

      const work = (async () => {
        let sprite = null;
        let usedFallback = false;

        const primaryImg = await loadImageFromDataUrl(heroUrl);
        if (primaryImg) {
          sprite = cutoutCharacterSprite(primaryImg, "kawaii-preset", "kawaii-hero");
        }

        if (!sprite && heroUrl !== MASCOTS.waving) {
          usedFallback = true;
          const cachedMascot = staticHeroCache.get(MASCOTS.waving);
          if (cachedMascot?.canvas && cachedMascot?.dataUrl) {
            sprite = {
              canvas: cloneSpriteCanvas(cachedMascot.canvas) || cachedMascot.canvas,
              dataUrl: cachedMascot.dataUrl,
              model: "kawaii-preset"
            };
          } else {
            const fallbackImg = await loadImageFromDataUrl(MASCOTS.waving);
            if (fallbackImg) {
              sprite = cutoutCharacterSprite(fallbackImg, "kawaii-preset", "kawaii-hero");
              if (sprite?.canvas && sprite?.dataUrl) {
                staticHeroCache.set(MASCOTS.waving, {
                  canvas: cloneSpriteCanvas(sprite.canvas) || sprite.canvas,
                  dataUrl: sprite.dataUrl,
                  model: "kawaii-preset",
                  isFallback: false,
                  ts: Date.now()
                });
              }
            }
          }
        }

        if (!sprite?.canvas || !sprite?.dataUrl) return null;

        const masterEntry = {
          canvas: cloneSpriteCanvas(sprite.canvas) || sprite.canvas,
          dataUrl: sprite.dataUrl,
          model: "kawaii-preset",
          isFallback: usedFallback,
          ts: Date.now()
        };
        try {
          masterEntry.canvas.dataset.model = "kawaii-preset";
          masterEntry.canvas.dataset.source = "kawaii-hero";
        } catch {
          // Ignore dataset errors
        }
        staticHeroCache.set(heroUrl, masterEntry);
        return masterEntry;
      })();

      staticHeroPendingCache.set(heroUrl, work);
      work.finally(() => {
        if (staticHeroPendingCache.get(heroUrl) === work) {
          staticHeroPendingCache.delete(heroUrl);
        }
      });

      const resolved = await raceWithAbort(work, signal);
      return clonePresetResult(resolved);
    } catch {
      return null;
    }
  }

  async function character(level, opts = {}) {
    try {
      const signal = opts?.signal || null;
      if (signal?.aborted) return null;

      const lvl = level && typeof level === "object" ? level : {};
      const promptText = typeof opts?.prompt === "string" ? opts.prompt.trim() : "";
      const isRefresh = Boolean(opts?.refresh);
      const cacheKey = makeCharacterCacheKey(lvl, promptText);

      if (!isRefresh) {
        const cached = boundedGet(characterCache, cacheKey);
        if (cached?.canvas && cached?.dataUrl) {
          const cloned = cloneSpriteCanvas(cached.canvas);
          if (cloned) {
            return { canvas: cloned, dataUrl: cached.dataUrl, model: cached.model || null };
          }
        }
        if (characterPendingCache.has(cacheKey)) {
          const shared = await raceWithAbort(characterPendingCache.get(cacheKey), signal);
          if (!shared?.canvas) return null;
          const cloned = cloneSpriteCanvas(shared.canvas);
          return cloned ? { canvas: cloned, dataUrl: shared.dataUrl, model: shared.model || null } : null;
        }
      }

      const pendingKey = isRefresh ? `${cacheKey}::refresh::${Date.now()}::${Math.random()}` : cacheKey;

      const work = (async () => {
        const payload = {
          title: lvl?.title || "",
          story: lvl?.story || "",
          theme: lvl?.theme || "pastel",
          heroEmoji: lvl?.sprites?.hero || lvl?.heroEmoji || "",
          prompt: promptText,
          refresh: isRefresh
        };
        if (opts?.variant !== undefined && opts?.variant !== null) {
          payload.variant = opts.variant;
        }

        const data = await fetchJsonSoft(
          "/api/art/character",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          },
          ART_TIMEOUT_MS,
          signal
        );

        if (!data || !data.ok || typeof data.dataUrl !== "string" || !data.dataUrl.startsWith("data:image/")) {
          return null;
        }

        const img = await loadImageFromDataUrl(data.dataUrl);
        if (!img) return null;

        const sprite = cutoutCharacterSprite(img, data.model || null, "ai-character");
        if (!sprite) return null;

        boundedSet(characterCache, cacheKey, {
          canvas: cloneSpriteCanvas(sprite.canvas) || sprite.canvas,
          dataUrl: sprite.dataUrl,
          model: sprite.model || null
        });
        return sprite;
      })();

      characterPendingCache.set(pendingKey, work);
      work.finally(() => {
        if (characterPendingCache.get(pendingKey) === work) {
          characterPendingCache.delete(pendingKey);
        }
      });

      return await raceWithAbort(work, signal);
    } catch {
      return null;
    }
  }

  function getCachedTrailer(key) {
    const hit = trailerCache.get(key);
    if (!hit) return null;
    if (Date.now() - hit.ts > TRAILER_CACHE_TTL_MS) {
      trailerCache.delete(key);
      return null;
    }
    trailerCache.delete(key);
    trailerCache.set(key, hit);
    return { url: hit.url, model: hit.model };
  }

  function setCachedTrailer(key, result) {
    if (!result?.url) return;
    if (trailerCache.has(key)) {
      trailerCache.delete(key);
    } else if (trailerCache.size >= TRAILER_CACHE_MAX) {
      const oldest = trailerCache.keys().next().value;
      if (oldest !== undefined) trailerCache.delete(oldest);
    }
    trailerCache.set(key, {
      url: result.url,
      model: result.model || "gemini-omni-1.2-flash",
      ts: Date.now()
    });
  }

  function getCachedBackdrop(level) {
    try {
      if (!level || typeof level !== "object") return null;
      return boundedGet(imageCache, makeCacheKey(level)) || null;
    } catch {
      return null;
    }
  }

  async function trailer(level, options = {}) {
    const onProgress = typeof options?.onProgress === "function" ? options.onProgress : null;
    const signal = options?.signal || null;
    if (!level || typeof level !== "object" || signal?.aborted) return null;

    const key = makeCacheKey(level);
    const cachedTrailer = getCachedTrailer(key);
    if (cachedTrailer) {
      if (onProgress) onProgress("completed");
      return cachedTrailer;
    }

    // Deduplicate concurrent requests for the exact same level instead of failing with null
    if (trailerActive) {
      if (activeTrailerKey === key && activeTrailerPromise) {
        if (onProgress) {
          onProgress(activeTrailerStage);
          activeTrailerListeners.add(onProgress);
        }
        try {
          return await raceWithAbort(activeTrailerPromise, signal);
        } finally {
          if (onProgress) activeTrailerListeners.delete(onProgress);
        }
      }
      return null;
    }

    const emitStage = stage => {
      activeTrailerStage = stage;
      for (const fn of activeTrailerListeners) {
        try {
          fn(stage);
        } catch {
          // Ignore listener errors
        }
      }
    };

    trailerActive = true;
    activeTrailerKey = key;
    activeTrailerStage = "starting";
    if (onProgress) activeTrailerListeners.add(onProgress);

    const runPromise = (async () => {
      try {
        await raceWithAbort(waitForStatusBriefly(), signal);
        if (signal?.aborted) return null;
        if (statusKnown && !available.trailer) return null;

        let artDataUrl =
          (typeof level.artDataUrl === "string" && level.artDataUrl.startsWith("data:image/")
            ? level.artDataUrl
            : null) ||
          boundedGet(dataUrlCache, key) ||
          null;
        if (!artDataUrl && pendingCache.has(key)) {
          await raceWithAbort(
            Promise.race([pendingCache.get(key).catch(() => null), sleepSoft(4000, signal)]),
            signal
          );
          if (signal?.aborted) return null;
          artDataUrl = boundedGet(dataUrlCache, key) || null;
        }
        if (!artDataUrl) {
          const cachedImg = boundedGet(imageCache, key);
          if (cachedImg) {
            artDataUrl = imageToCompactDataUrl(cachedImg);
            if (artDataUrl) boundedSet(dataUrlCache, key, artDataUrl);
          }
        }

        emitStage("starting");

        const body = {
          title: level.title || "",
          story: level.story || "",
          theme: level.theme || "pastel",
          gameMode: level.gameMode || "quest",
          palette: level.palette || null,
          artDataUrl
        };
        if (level.twist) {
          body.twist = level.twist;
        }

        const start = await fetchJsonSoft(
          "/api/trailer",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
          },
          20000,
          signal
        );

        if (!start || start.status === "unavailable") {
          return null;
        }
        if (start.status === "completed" && start.url) {
          const done = { url: start.url, model: start.model || "gemini-omni-1.2-flash" };
          setCachedTrailer(key, done);
          emitStage("completed");
          return done;
        }
        if (!start.id) {
          return null;
        }

        const deadline = Date.now() + TRAILER_MAX_WAIT_MS;
        while (Date.now() < deadline) {
          if (signal?.aborted) return null;
          emitStage("in_progress");
          await sleepSoft(TRAILER_POLL_MS, signal);
          if (signal?.aborted) return null;
          const poll = await fetchJsonSoft(
            `/api/trailer/${encodeURIComponent(start.id)}`,
            { method: "GET", cache: "no-store" },
            14000,
            signal
          );
          if (!poll || poll.status === "unavailable") {
            return null;
          }
          if (poll.status === "completed" && poll.url) {
            const done = { url: poll.url, model: start.model || "gemini-omni-1.2-flash" };
            setCachedTrailer(key, done);
            emitStage("completed");
            return done;
          }
        }
        return null;
      } catch {
        return null;
      } finally {
        trailerActive = false;
        activeTrailerKey = null;
        activeTrailerPromise = null;
        activeTrailerListeners.clear();
      }
    })();

    activeTrailerPromise = runPromise;
    return await runPromise;
  }

  global.SketchMedia = {
    backdrop,
    getCachedBackdrop,
    character,
    defaultHero,
    resolveStaticHeroUrl,
    trailer,
    available,
    ready,
    scene3dUrl: "/scene3d.js",
    scene3dModule: false,
    heroVideoUrl: "/media/hero.mp4",
    heroPosterUrl: "/media/hero.jpg",
    mascotPoses: MASCOTS,
    mascots: MASCOTS,
    staticHeroes: STATIC_HEROES,
    staticWorlds: STATIC_WORLDS
  };
})(window);
