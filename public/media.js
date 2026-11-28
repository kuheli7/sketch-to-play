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
    if (!level || typeof level !== "object" || options?.skipStatic) return null;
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

      const key = makeCacheKey(level);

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

      await raceWithAbort(waitForStatusBriefly(), signal);
      if (signal?.aborted) return null;
      if (statusKnown && !available.art) return null;

      if (pendingCache.has(key)) {
        return await raceWithAbort(pendingCache.get(key), signal);
      }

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
          } catch {
            // Ignore dataset errors
          }
        }
        boundedSet(dataUrlCache, key, data.imageDataUrl);
        boundedSet(imageCache, key, img);
        return img;
      })();

      pendingCache.set(key, work);
      work.finally(() => {
        if (pendingCache.get(key) === work) {
          pendingCache.delete(key);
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
    trailer,
    available,
    ready,
    scene3dUrl: "/scene3d.js",
    scene3dModule: false,
    heroVideoUrl: "/media/hero.mp4",
    heroPosterUrl: "/media/hero.jpg",
    mascotPoses: MASCOTS,
    mascots: MASCOTS,
    staticWorlds: STATIC_WORLDS
  };
})(window);
