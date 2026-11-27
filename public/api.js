/**
 * Client-side API & Share helpers exposed as window.SketchAPI
 * Documented in PARALLEL_BUILD.md for parallel UI integration.
 */
(function (global) {
  function downscaleImage(file, maxDim = 1280) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.round(width * scale);
          height = Math.round(height * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        canvas.toBlob(
          blob => {
            if (!blob) return reject(new Error("Could not process image"));
            resolve({
              blob,
              dataUrl: canvas.toDataURL("image/jpeg", 0.85)
            });
          },
          "image/jpeg",
          0.85
        );
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Could not read image file"));
      };
      img.src = url;
    });
  }

  async function buildLevel({ file, imageDataUrl, prompt, audioBlob, preferredMode = "auto" }) {
    const fd = new FormData();
    if (file) {
      fd.append("image", file, "sketch.jpg");
    } else if (imageDataUrl) {
      fd.append("imageDataUrl", imageDataUrl);
    }
    if (prompt && prompt.trim()) {
      fd.append("prompt", prompt.trim());
    }
    if (audioBlob) {
      fd.append("audio", audioBlob, "idea.webm");
    }
    fd.append("preferredMode", preferredMode || "auto");

    const res = await fetch("/api/level", { method: "POST", body: fd });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Could not build level");
    }
    return res.json();
  }

  async function adaptLevel(payload) {
    const res = await fetch("/api/adapt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Could not adapt level");
    }
    return res.json();
  }

  async function validateGrid({ grid, mode = "quest" }) {
    const res = await fetch("/api/validate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ grid, mode })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error || "Could not validate grid");
    }
    return res.json();
  }

  async function transcribeVoice(audioBlob) {
    const fd = new FormData();
    fd.append("audio", audioBlob, "idea.webm");
    const res = await fetch("/api/voice", { method: "POST", body: fd });
    if (!res.ok) return { text: "", source: "fallback" };
    return res.json();
  }

  async function fetchSamples() {
    const res = await fetch("/api/samples");
    if (!res.ok) throw new Error("Failed to fetch samples");
    const data = await res.json();
    return data.samples || [];
  }

  function bytesToBase64Url(bytes) {
    const chunks = [];
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      const slice = bytes.subarray(i, i + CHUNK);
      chunks.push(String.fromCharCode.apply(null, slice));
    }
    return btoa(chunks.join("")).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function base64UrlToBytes(b64url) {
    let b64 = String(b64url || "").replace(/-/g, "+").replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function deflateRawBytes(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new global.CompressionStream("deflate-raw"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function inflateRawBytes(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new global.DecompressionStream("deflate-raw"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  function buildCompactSharePayload(level, { maxUncompressedCustomChars = Infinity } = {}) {
    const hasCustom = Boolean(level.gameMode === "custom" && level.customGame?.code);
    const includeCustom = hasCustom && level.customGame.code.length <= maxUncompressedCustomChars;
    const mode = level.gameMode === "custom" && !includeCustom
      ? level.fallbackGenre || "racer"
      : level.gameMode || "quest";

    const compact = { g: level.grid };
    if (level.title) compact.t = level.title;
    if (level.story) compact.s = level.story;
    if (level.theme && level.theme !== "pastel") compact.th = level.theme;
    if (mode !== "quest") compact.m = mode;
    if (level.fallbackGenre && level.fallbackGenre !== "quest") compact.fg = level.fallbackGenre;
    if (level.physics && Object.values(level.physics).some(v => v !== 1)) compact.ph = level.physics;
    if (level.sprites) compact.sp = level.sprites;
    if (includeCustom) compact.cg = level.customGame;
    if (typeof level.difficultyScale === "number" && level.difficultyScale !== 1) {
      compact.ds = level.difficultyScale;
    }
    return compact;
  }

  function hydrateSharedLevel(obj) {
    if (!obj || !Array.isArray(obj.g) || obj.g.length < 5) return null;
    return {
      title: obj.t || "Shared Sketch Game",
      story: obj.s || "A friend sent you this hand-drawn game!",
      theme: obj.th || "pastel",
      gameMode: obj.m || "quest",
      fallbackGenre: obj.fg || "quest",
      physics: obj.ph || null,
      sprites: obj.sp || { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
      customGame: obj.cg || null,
      difficultyScale: typeof obj.ds === "number" ? obj.ds : 1.0,
      grid: obj.g,
      source: "shared"
    };
  }

  /**
   * Synchronous share hash encoder (legacy compatibility; preserves custom code up to 1400 chars
   * for uncompressed QR safety). Prefer encodeShareHashAsync for deflate-raw compressed links.
   */
  function encodeShareHash(level) {
    const compact = buildCompactSharePayload(level, { maxUncompressedCustomChars: 1400 });
    const bytes = new TextEncoder().encode(JSON.stringify(compact));
    return "#lvl=" + bytesToBase64Url(bytes);
  }

  /**
   * Async share hash encoder using CompressionStream("deflate-raw") + base64url (#lvlz=).
   * Preserves full customGame code without silently dropping it, and falls back cleanly
   * to uncompressed #lvl= if CompressionStream is unavailable.
   */
  async function encodeShareHashAsync(level) {
    const compact = buildCompactSharePayload(level, { maxUncompressedCustomChars: Infinity });
    const rawBytes = new TextEncoder().encode(JSON.stringify(compact));

    if (typeof global.CompressionStream === "function") {
      try {
        const compressed = await deflateRawBytes(rawBytes);
        if (compressed.length > 0 && compressed.length < rawBytes.length) {
          return "#lvlz=" + bytesToBase64Url(compressed);
        }
      } catch {
        // Fall through to clean uncompressed #lvl= fallback
      }
    }

    return "#lvl=" + bytesToBase64Url(rawBytes);
  }

  /**
   * Synchronous share hash decoder (handles legacy #lvl= links).
   */
  function decodeShareHash(hash = window.location.hash) {
    if (!hash || !hash.startsWith("#lvl=")) return null;
    try {
      const bytes = base64UrlToBytes(hash.slice(5));
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      return hydrateSharedLevel(obj);
    } catch {
      return null;
    }
  }

  /**
   * Async share hash decoder handling both compressed #lvlz= (deflate-raw) and legacy #lvl= links.
   */
  async function decodeShareHashAsync(hash = window.location.hash) {
    if (!hash) return null;
    if (hash.startsWith("#lvl=")) {
      return decodeShareHash(hash);
    }
    if (!hash.startsWith("#lvlz=")) return null;
    if (typeof global.DecompressionStream !== "function") return null;
    try {
      const compressed = base64UrlToBytes(hash.slice(6));
      const rawBytes = await inflateRawBytes(compressed);
      const obj = JSON.parse(new TextDecoder().decode(rawBytes));
      return hydrateSharedLevel(obj);
    } catch {
      return null;
    }
  }

  global.SketchAPI = {
    downscaleImage,
    buildLevel,
    adaptLevel,
    validateGrid,
    transcribeVoice,
    fetchSamples,
    encodeShareHash,
    encodeShareHashAsync,
    decodeShareHash,
    decodeShareHashAsync
  };
})(window);
