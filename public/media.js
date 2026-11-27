/**
 * Client-side generated art & trailer helper exposed as window.SketchMedia.
 * Fails soft on every error and never blocks gameplay.
 */
(function (global) {
  const ART_TIMEOUT_MS = 22000;
  const TRAILER_POLL_MS = 3500;
  const TRAILER_MAX_WAIT_MS = 120000;

  const available = {
    art: true,
    trailer: false
  };

  const imageCache = new Map();
  const pendingCache = new Map();
  const dataUrlCache = new Map();

  let statusSynced = false;
  let trailerActive = false;

  async function syncStatus() {
    if (statusSynced) return available;
    statusSynced = true;
    try {
      const res = await fetch("/api/media/status", { method: "GET" });
      if (!res.ok) return available;
      const data = await res.json().catch(() => null);
      if (data && typeof data === "object") {
        available.art = Boolean(data.art);
        available.trailer = Boolean(data.trailer);
      }
    } catch {
      // Fail soft; keep defaults
    }
    return available;
  }

  function makeCacheKey(level) {
    if (!level || typeof level !== "object") return "default";
    const pal = level.palette
      ? `${level.palette.bg || ""}|${level.palette.surface || ""}|${level.palette.accent || ""}`
      : "";
    return [
      String(level.title || "").trim().slice(0, 60),
      String(level.theme || "pastel").trim().toLowerCase(),
      String(level.gameMode || "quest").trim().toLowerCase(),
      String(level.story || "").trim().slice(0, 100),
      pal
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

  async function fetchJsonSoft(url, options, timeoutMs) {
    const hasAbort = typeof AbortController === "function";
    const controller = hasAbort ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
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
    }
  }

  async function backdrop(level) {
    try {
      if (!level || typeof level !== "object") return null;
      const key = makeCacheKey(level);

      if (imageCache.has(key)) {
        return imageCache.get(key);
      }
      if (pendingCache.has(key)) {
        return await pendingCache.get(key);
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
        const sketchUrl =
          level.sketchDataUrl || level.sourcePhotoDataUrl || level.photoDataUrl || null;
        if (typeof sketchUrl === "string" && sketchUrl.startsWith("data:image/")) {
          payload.sketchDataUrl = sketchUrl;
        }

        const data = await fetchJsonSoft(
          "/api/art",
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(payload)
          },
          ART_TIMEOUT_MS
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
        dataUrlCache.set(key, data.imageDataUrl);
        imageCache.set(key, img);
        return img;
      })();

      pendingCache.set(key, work);
      try {
        return await work;
      } finally {
        pendingCache.delete(key);
      }
    } catch {
      return null;
    }
  }

  async function trailer(level, options = {}) {
    if (trailerActive) return null;
    trailerActive = true;
    const onProgress = typeof options?.onProgress === "function" ? options.onProgress : null;
    try {
      if (!level || typeof level !== "object") return null;
      const key = makeCacheKey(level);
      const artDataUrl =
        (typeof level.artDataUrl === "string" && level.artDataUrl.startsWith("data:image/")
          ? level.artDataUrl
          : null) ||
        dataUrlCache.get(key) ||
        null;

      if (onProgress) onProgress("starting");

      const start = await fetchJsonSoft(
        "/api/trailer",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            title: level.title || "",
            story: level.story || "",
            theme: level.theme || "pastel",
            gameMode: level.gameMode || "quest",
            palette: level.palette || null,
            artDataUrl
          })
        },
        20000
      );

      if (!start || start.status === "unavailable") {
        return null;
      }
      if (start.status === "completed" && start.url) {
        return { url: start.url, model: start.model || "gemini-omni-1.2-flash" };
      }
      if (!start.id) {
        return null;
      }

      const deadline = Date.now() + TRAILER_MAX_WAIT_MS;
      while (Date.now() < deadline) {
        if (onProgress) onProgress("in_progress");
        await new Promise(r => setTimeout(r, TRAILER_POLL_MS));
        const poll = await fetchJsonSoft(
          `/api/trailer/${encodeURIComponent(start.id)}`,
          { method: "GET" },
          14000
        );
        if (!poll || poll.status === "unavailable") {
          return null;
        }
        if (poll.status === "completed" && poll.url) {
          return { url: poll.url, model: start.model || "gemini-omni-1.2-flash" };
        }
      }
      return null;
    } catch {
      return null;
    } finally {
      trailerActive = false;
    }
  }

  // Kick off lightweight non-blocking status sync so available.art / available.trailer reflect server config
  if (typeof global.fetch === "function") {
    syncStatus();
  }

  global.SketchMedia = {
    backdrop,
    trailer,
    available
  };
})(window);
