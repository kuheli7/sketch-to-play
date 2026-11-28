/**
 * Client-side API & Share helpers exposed as window.SketchAPI
 * Documented in PARALLEL_BUILD.md for parallel UI integration.
 */
(function (global) {
  async function fetchWithTimeout(url, options = {}, timeoutMs = 45000) {
    if (typeof AbortController !== "function") {
      return fetch(url, options);
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      return await fetch(url, { ...options, signal: controller.signal });
    } catch (err) {
      if (err?.name === "AbortError") {
        throw new Error("That took too long — please try again!");
      }
      if (
        err instanceof TypeError ||
        /failed to fetch|networkerror|load failed/i.test(String(err?.message || ""))
      ) {
        throw new Error("Looks like the internet hiccuped — check your connection and try again!");
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  }

  async function friendlyHttpError(res, fallbackMsg) {
    const err = await res.json().catch(() => ({}));
    if (err && typeof err.error === "string" && err.error.trim()) {
      return err.error.trim();
    }
    if (res.status === 429) {
      return "Whoa, slow down a sec! Try again in a few seconds.";
    }
    if (res.status === 502 || res.status === 503 || res.status === 504) {
      return "The game studio is waking up — please tap try again!";
    }
    return fallbackMsg;
  }

  function audioFilename(blob) {
    const t = String(blob?.type || "").toLowerCase();
    if (t.includes("mp4") || t.includes("m4a")) return "idea.mp4";
    if (t.includes("ogg")) return "idea.ogg";
    if (t.includes("wav")) return "idea.wav";
    return "idea.webm";
  }

  async function parseJsonSafe(res, fallbackMsg) {
    try {
      return await res.json();
    } catch {
      throw new Error(fallbackMsg || "The game studio returned an unexpected response — please try again!");
    }
  }

  function downscaleImage(file, maxDim = 1280) {
    if (!file) return Promise.reject(new Error("No image selected"));
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        let { width, height } = img;
        if (!width || !height) {
          return reject(new Error("Image appears to be empty"));
        }
        if (width > maxDim || height > maxDim) {
          const scale = maxDim / Math.max(width, height);
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }
        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        if (!ctx) return reject(new Error("Could not process image"));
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
      const imgName = file.type === "image/png"
        ? "sketch.png"
        : file.type === "image/webp"
          ? "sketch.webp"
          : "sketch.jpg";
      fd.append("image", file, imgName);
    } else if (imageDataUrl) {
      fd.append("imageDataUrl", imageDataUrl);
    }
    if (prompt && prompt.trim()) {
      fd.append("prompt", prompt.trim());
    }
    if (audioBlob) {
      fd.append("audio", audioBlob, audioFilename(audioBlob));
    }
    fd.append("preferredMode", preferredMode || "auto");

    const res = await fetchWithTimeout("/api/level", { method: "POST", body: fd }, 75000);
    if (!res.ok) {
      throw new Error(await friendlyHttpError(res, "Could not build level"));
    }
    return parseJsonSafe(res, "Could not read the generated level — please try again!");
  }

  async function buildNextStages(payload) {
    try {
      const res = await fetchWithTimeout(
        "/api/levels/next",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload || {})
        },
        24000
      );
      if (!res.ok) return { ok: false, stages: [] };
      return await parseJsonSafe(res, "Could not expand stages");
    } catch {
      return { ok: false, stages: [] };
    }
  }

  async function adaptLevel(payload) {
    const res = await fetchWithTimeout(
      "/api/adapt",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      },
      50000
    );
    if (!res.ok) {
      throw new Error(await friendlyHttpError(res, "Could not adapt level"));
    }
    return parseJsonSafe(res, "Coach sent an unreadable update — please try again!");
  }

  async function validateGrid({ grid, mode = "quest" }) {
    const res = await fetchWithTimeout(
      "/api/validate",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ grid, mode })
      },
      12000
    );
    if (!res.ok) {
      throw new Error(await friendlyHttpError(res, "Could not validate grid"));
    }
    return parseJsonSafe(res, "Could not validate grid — please try again!");
  }

  async function transcribeVoice(audioBlob) {
    const fd = new FormData();
    fd.append("audio", audioBlob, audioFilename(audioBlob));
    try {
      const res = await fetchWithTimeout("/api/voice", { method: "POST", body: fd }, 22000);
      if (!res.ok) return { text: "", source: "fallback" };
      return res.json();
    } catch {
      return { text: "", source: "fallback" };
    }
  }

  async function synthesizeSpeech({ text, style, voice } = {}) {
    const cleanText = String(text || "").trim();
    if (!cleanText) throw new Error("Nothing to read aloud yet!");
    const res = await fetchWithTimeout(
      "/api/tts",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: cleanText, style, voice })
      },
      18000
    );
    if (!res.ok) {
      throw new Error(await friendlyHttpError(res, "Voice narration is busy right now"));
    }
    const blob = await res.blob();
    return {
      blob,
      model: res.headers.get("X-TTS-Model") || null,
      keySlot: res.headers.get("X-Key-Slot") || null
    };
  }

  async function fetchSamples() {
    for (let attempt = 0; attempt < 2; attempt++) {
      try {
        const res = await fetchWithTimeout("/api/samples", {}, 12000);
        if (res.ok) {
          const data = await parseJsonSafe(res, "Failed to read samples");
          return data.samples || [];
        }
        if (attempt === 1 || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
          throw new Error(await friendlyHttpError(res, "Failed to fetch samples"));
        }
      } catch (err) {
        if (attempt === 1) throw err;
      }
      await new Promise(r => setTimeout(r, 450));
    }
    return [];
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
    let b64 = String(b64url || "")
      .replace(/[\s\u200B-\u200D\uFEFF\u00AD]+/g, "")
      .replace(/-/g, "+")
      .replace(/_/g, "/");
    while (b64.length % 4) b64 += "=";
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  const MAX_SHARE_DECOMPRESSED_BYTES = 65536;
  const MAX_SHARE_CODE_CHARS = 24000;
  const ALLOWED_SHARED_MODES = new Set([
    "quest", "treasure", "chase", "rush", "racer", "platformer", "blaster", "custom"
  ]);

  async function deflateRawBytes(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new global.CompressionStream("deflate-raw"));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }

  async function inflateRawBytes(bytes) {
    const stream = new Blob([bytes]).stream().pipeThrough(new global.DecompressionStream("deflate-raw"));
    const reader = stream.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value || !value.byteLength) continue;
        total += value.byteLength;
        if (total > MAX_SHARE_DECOMPRESSED_BYTES) {
          try { await reader.cancel(); } catch {}
          throw new Error("Shared game payload is too large");
        }
        chunks.push(value);
      }
    } finally {
      try { reader.releaseLock(); } catch {}
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.byteLength;
    }
    return out;
  }

  function normalizeShareHash(input) {
    let raw = String(input == null ? "" : input)
      .replace(/[\u200B-\u200D\uFEFF\u00AD]+/g, "")
      .trim();
    if (!raw) return "";
    const hashPos = raw.indexOf("#");
    if (hashPos > 0) raw = raw.slice(hashPos);
    if (/^(lvlz|lvl)(=|%3d)/i.test(raw)) raw = "#" + raw;
    if (raw.startsWith("#lvlz%3D") || raw.startsWith("#lvlz%3d")) {
      raw = "#lvlz=" + raw.slice(8);
    } else if (raw.startsWith("#lvl%3D") || raw.startsWith("#lvl%3d")) {
      raw = "#lvl=" + raw.slice(7);
    }
    return raw.replace(/[.,;!?)\]>"']+$/, "");
  }

  const DEFAULT_HERO_EMOJI = "\uD83E\uDD8A";
  const DEFAULT_COIN_EMOJI = "\uD83E\uDE99";
  const DEFAULT_FOE_EMOJI = "\uD83D\uDC7E";
  const DEFAULT_GOAL_EMOJI = "\uD83C\uDFC1";

  const BUILTIN_SAMPLE_IDS = new Set([
    "turbo-drift",
    "sky-jumper",
    "star-blaster",
    "crystal-brick-breaker",
    "four-in-a-row-ai",
    "othello-tactics-ai",
    "flappy-dragon",
    "fruit-catcher",
    "manor-detective",
    "sunstone-runner",
    "sunlit-courtyard",
    "pearl-reef",
    "space-tag",
    "dino-dash"
  ]);

  function compactSprites(sprites) {
    if (!sprites || typeof sprites !== "object") return null;
    const out = {};
    if (sprites.hero && sprites.hero !== DEFAULT_HERO_EMOJI) out.hero = sprites.hero;
    if (sprites.coin && sprites.coin !== DEFAULT_COIN_EMOJI) out.coin = sprites.coin;
    if (sprites.foe && sprites.foe !== DEFAULT_FOE_EMOJI) out.foe = sprites.foe;
    if (sprites.goal && sprites.goal !== DEFAULT_GOAL_EMOJI) out.goal = sprites.goal;
    if (sprites.coinLabel && sprites.coinLabel !== "Coins") out.coinLabel = sprites.coinLabel;
    if (sprites.foeLabel && sprites.foeLabel !== "Foes") out.foeLabel = sprites.foeLabel;
    return Object.keys(out).length ? out : null;
  }

  function compactPhysics(physics) {
    if (!physics || typeof physics !== "object") return null;
    const keys = ["speed", "drift", "gravity", "jumpForce", "fireRate", "laps"];
    const out = {};
    for (const k of keys) {
      const n = Number(physics[k]);
      if (Number.isFinite(n) && n !== 1) out[k] = n;
    }
    return Object.keys(out).length ? out : null;
  }

  function sanitizeSharedPhysics(ph) {
    if (!ph || typeof ph !== "object") return null;
    const clamp = (v, lo, hi) => {
      const n = Number(v);
      return Number.isFinite(n) ? Number(Math.max(lo, Math.min(hi, n)).toFixed(2)) : 1;
    };
    const lapsRaw = Number(ph.laps);
    const laps = Number.isFinite(lapsRaw) ? Math.max(1, Math.min(3, Math.round(lapsRaw))) : 1;
    return {
      speed: clamp(ph.speed, 0.5, 2.0),
      drift: clamp(ph.drift, 0.5, 2.0),
      gravity: clamp(ph.gravity, 0.5, 2.0),
      jumpForce: clamp(ph.jumpForce, 0.5, 2.0),
      fireRate: clamp(ph.fireRate, 0.5, 2.0),
      laps
    };
  }

  function sanitizeSharedSprites(sp) {
    const base = {
      hero: DEFAULT_HERO_EMOJI,
      coin: DEFAULT_COIN_EMOJI,
      foe: DEFAULT_FOE_EMOJI,
      goal: DEFAULT_GOAL_EMOJI
    };
    if (!sp || typeof sp !== "object") return base;
    for (const k of ["hero", "coin", "foe", "goal", "coinLabel", "foeLabel"]) {
      if (typeof sp[k] === "string" && sp[k].trim()) {
        base[k] = sp[k].trim().slice(0, 24);
      }
    }
    return base;
  }

  function isUnmodifiedBuiltinSample(level) {
    if (!level || typeof level !== "object") return false;
    const id = typeof level.id === "string" ? level.id.trim().toLowerCase() : "";
    if (!id || !BUILTIN_SAMPLE_IDS.has(id)) return false;
    if (level.isModifiedByUser || level._modified || level.coachTag) return false;
    if (level.source === "gemini" || level.source === "shared") return false;
    return true;
  }

  function buildCompactSharePayload(level, { maxUncompressedCustomChars = Infinity } = {}) {
    if (!level || typeof level !== "object") return { g: [] };
    const rawCode = level.gameMode === "custom" && typeof level.customGame?.code === "string"
      ? level.customGame.code.replace(/\r\n?/g, "\n").trim()
      : "";
    const hasCustom = Boolean(rawCode);
    const includeCustom = hasCustom && rawCode.length <= maxUncompressedCustomChars;
    const mode = level.gameMode === "custom" && !includeCustom
      ? level.fallbackGenre || "racer"
      : level.gameMode || "quest";

    const stgNum = Math.max(1, Math.min(5, Math.round(Number(level.currentStage) || 1)));
    const hasStagePack = Array.isArray(level.levels) && level.levels.length >= 1;
    const stageHandEdited = Boolean(level._editedStages && level._editedStages[stgNum]);
    const baseGrid =
      hasStagePack && stgNum > 1 && !stageHandEdited && Array.isArray(level.levels[0]?.grid) && level.levels[0].grid.length >= 5
        ? level.levels[0].grid
        : level.grid;
    const basePhysics =
      hasStagePack && stgNum > 1 && level.levels[0]?.physics
        ? level.levels[0].physics
        : level.physics;

    const compact = { g: baseGrid };
    if (typeof level.id === "string" && /^[a-z0-9-]{1,48}$/i.test(level.id.trim())) {
      compact.id = level.id.trim().toLowerCase();
    }
    if (level.title) compact.t = level.title;
    if (level.story) compact.s = level.story;
    if (level.theme && level.theme !== "pastel") compact.th = level.theme;
    if (level.twist) compact.tw = String(level.twist).slice(0, 140);
    if (level.palette && typeof level.palette === "object") {
      const cleanPa = sanitizeSharedPalette(level.palette);
      if (cleanPa) compact.pa = cleanPa;
    }
    if (mode !== "quest") compact.m = mode;
    if (mode === "custom" && level.fallbackGenre && level.fallbackGenre !== "quest") compact.fg = level.fallbackGenre;
    const ph = compactPhysics(basePhysics);
    if (ph) compact.ph = ph;
    const sp = compactSprites(level.sprites);
    if (sp) compact.sp = sp;
    if (includeCustom) {
      const cg = { c: rawCode };
      const gl = String(level.customGame.genreLabel || "").trim().slice(0, 40);
      const ch = String(level.customGame.controlsHint || "").trim().slice(0, 120);
      if (gl && gl !== "Custom Arcade") cg.l = gl;
      if (ch && ch !== "Arrow keys / WASD + Action / Tap") cg.h = ch;
      compact.cg = cg;
    }
    if (typeof level.coachScale === "number" && Number.isFinite(level.coachScale) && level.coachScale !== 1) {
      compact.cs = Number(Math.max(0.5, Math.min(2.0, level.coachScale)).toFixed(3));
    }
    if (stgNum > 1) {
      compact.st = stgNum;
    }
    if (typeof level.difficultyScale === "number" && level.difficultyScale !== 1) {
      compact.ds = level.difficultyScale;
    }
    return compact;
  }

  function sanitizeSharedPalette(pa) {
    if (!pa || typeof pa !== "object") return null;
    const keys = ["bg", "surface", "accent", "ink", "accent2", "hazard", "good"];
    const out = {};
    for (const k of keys) {
      const v = pa[k];
      if (typeof v === "string" && /^(#[0-9a-f]{3,8}|rgba?\([\d.,\s]+\))$/i.test(v.trim())) {
        out[k] = v.trim();
      }
    }
    return Object.keys(out).length ? out : null;
  }

  function hydrateSharedLevel(obj) {
    if (!obj || typeof obj !== "object" || !Array.isArray(obj.g)) return null;
    if (obj.g.length < 5 || obj.g.length > 30) return null;
    const width = typeof obj.g[0] === "string" ? obj.g[0].length : 0;
    if (width < 5 || width > 30) return null;
    if (!obj.g.every(row => typeof row === "string" && row.length >= 5 && row.length <= 30)) {
      return null;
    }
    const cleanGrid = obj.g.map(row => {
      const safe = row.replace(/[^#.oxPF]/g, ".");
      if (safe.length === width) return safe;
      if (safe.length > width) return safe.slice(0, width);
      return safe + ".".repeat(width - safe.length);
    });
    const rows = cleanGrid.length;
    const mat = cleanGrid.map(r => [...r]);
    let seenP = false;
    let seenF = false;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        if (mat[y][x] === "P") {
          if (seenP) mat[y][x] = ".";
          else seenP = true;
        } else if (mat[y][x] === "F") {
          if (seenF) mat[y][x] = ".";
          else seenF = true;
        }
      }
    }
    if (!seenP) {
      const px = width > 2 ? 1 : 0;
      const py = rows > 2 ? 1 : 0;
      if (mat[py][px] === "F") {
        mat[Math.min(rows - 1, py + 1)][px] = "P";
      } else {
        mat[py][px] = "P";
      }
    }
    if (!seenF) {
      const fx = width > 2 ? width - 2 : width - 1;
      const fy = rows > 2 ? rows - 2 : rows - 1;
      if (mat[fy][fx] === "P") {
        mat[Math.max(0, fy - 1)][fx] = "F";
      } else {
        mat[fy][fx] = "F";
      }
    }
    for (let i = 0; i < rows; i++) cleanGrid[i] = mat[i].join("");

    const mode = ALLOWED_SHARED_MODES.has(obj.m) ? obj.m : "quest";
    const fallbackGenre = ALLOWED_SHARED_MODES.has(obj.fg) && obj.fg !== "custom" ? obj.fg : "quest";
    const cleanText = (v, fallback, maxLen) => {
      const s = typeof v === "string" ? v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim() : "";
      return (s || fallback).slice(0, maxLen);
    };
    let customGame = null;
    const rawCgCode = typeof obj.cg?.code === "string" ? obj.cg.code : (typeof obj.cg?.c === "string" ? obj.cg.c : null);
    if (
      obj.cg &&
      typeof obj.cg === "object" &&
      rawCgCode !== null &&
      rawCgCode.trim().length > 0 &&
      rawCgCode.length <= MAX_SHARE_CODE_CHARS
    ) {
      customGame = {
        genreLabel: cleanText(obj.cg.genreLabel || obj.cg.l, "Custom Arcade", 40),
        controlsHint: cleanText(obj.cg.controlsHint || obj.cg.h, "Arrow keys / WASD + Action / Tap", 120),
        code: rawCgCode
      };
    }
    const cleanPalette = sanitizeSharedPalette(obj.pa || obj.pal);
    const rawTheme = typeof obj.th === "string" ? obj.th.trim().toLowerCase() : "";
    const cleanTheme = /^[a-z0-9-]{1,24}$/.test(rawTheme) ? rawTheme : "pastel";

    const cleanTwist = typeof obj.tw === "string" ? cleanText(obj.tw, "", 140) : "";
    const rawId = typeof obj.id === "string" ? obj.id.trim().toLowerCase() : "";
    const cleanId = /^[a-z0-9-]{1,48}$/.test(rawId) ? rawId : undefined;
    const currentStage =
      typeof obj.st === "number" && Number.isFinite(obj.st)
        ? Math.max(1, Math.min(5, Math.round(obj.st)))
        : 1;
    const difficultyScale =
      typeof obj.ds === "number" && isFinite(obj.ds)
        ? Math.max(0.5, Math.min(2.0, obj.ds))
        : 1.0;
    const coachScale =
      typeof obj.cs === "number" && isFinite(obj.cs)
        ? Math.max(0.5, Math.min(2.0, obj.cs))
        : currentStage === 1 && difficultyScale !== 1.0
          ? difficultyScale
          : undefined;
    const droppedCustomCode = mode === "custom" && !customGame;

    return {
      ...(cleanId ? { id: cleanId } : {}),
      title: cleanText(obj.t, "Shared Sketch Game", 60),
      story: cleanText(obj.s, "A friend sent you this hand-drawn game!", 360),
      theme: cleanTheme,
      ...(cleanTwist ? { twist: cleanTwist } : {}),
      ...(cleanPalette ? { palette: cleanPalette } : {}),
      gameMode: droppedCustomCode ? fallbackGenre : mode,
      fallbackGenre,
      physics: sanitizeSharedPhysics(obj.ph),
      sprites: sanitizeSharedSprites(obj.sp),
      customGame,
      difficultyScale,
      ...(coachScale !== undefined ? { coachScale } : {}),
      currentStage,
      grid: cleanGrid,
      isModifiedByUser: true,
      ...(droppedCustomCode
        ? { note: "Custom code exceeded share link limit — loaded built-in mode instead." }
        : {}),
      source: "shared"
    };
  }

  /**
   * Synchronous share hash encoder (legacy compatibility; preserves custom code up to 1400 chars).
   */
  function encodeShareHashSync(level) {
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
   * Primary share hash encoder (async deflate-raw compressed #lvlz=, awaited by app.js).
   */
  function encodeShareHash(level) {
    return encodeShareHashAsync(level);
  }

  /**
   * Async helper returning the encoded share URL/hash plus recommended QR error-correction level.
   * Unmodified built-in showcase worlds use crisp ?sample=<id>[&stage=N] URLs (<100 bytes, QR v4-v5).
   * QR version 40 byte capacity: ~2331 bytes at level M, ~2953 bytes at level L.
   */
  async function getShareInfo(level, baseUrl = `${global.location?.origin || ""}${global.location?.pathname || ""}`) {
    const cleanBase = String(baseUrl || "").split("#")[0].split("?")[0];
    if (isUnmodifiedBuiltinSample(level)) {
      const sampleId = String(level.id).trim().toLowerCase();
      const stg = Math.max(1, Math.min(5, Math.round(Number(level.currentStage) || 1)));
      const query = `?sample=${encodeURIComponent(sampleId)}${stg > 1 ? `&stage=${stg}` : ""}`;
      const url = `${cleanBase}${query}`;
      const totalLen = new TextEncoder().encode(url).length;
      return {
        hash: "",
        query,
        isSampleLink: true,
        url,
        compressed: false,
        length: totalLen,
        qrLevel: "M",
        qrSafe: true
      };
    }
    const hash = await encodeShareHashAsync(level);
    const url = `${cleanBase}${hash}`;
    const totalLen = new TextEncoder().encode(url).length;
    const qrLevel = totalLen <= 2325 ? "M" : totalLen <= 2948 ? "L" : null;
    return {
      hash,
      url,
      compressed: hash.startsWith("#lvlz="),
      length: totalLen,
      qrLevel,
      qrSafe: Boolean(qrLevel)
    };
  }

  /**
   * Synchronous share hash decoder (handles legacy #lvl= links).
   */
  function decodeShareHashSync(hash = window.location.hash) {
    const norm = normalizeShareHash(hash);
    if (!norm || !norm.startsWith("#lvl=")) return null;
    try {
      const bytes = base64UrlToBytes(norm.slice(5));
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
    const norm = normalizeShareHash(hash);
    if (!norm) return null;
    if (norm.startsWith("#lvl=")) {
      return decodeShareHashSync(norm);
    }
    if (!norm.startsWith("#lvlz=")) return null;
    if (typeof global.DecompressionStream !== "function") return null;
    try {
      const compressed = base64UrlToBytes(norm.slice(6));
      const rawBytes = await inflateRawBytes(compressed);
      const obj = JSON.parse(new TextDecoder().decode(rawBytes));
      return hydrateSharedLevel(obj);
    } catch {
      return null;
    }
  }

  /**
   * Primary share hash decoder (async, supports both #lvlz= and legacy #lvl=, awaited by app.js).
   */
  function decodeShareHash(hash = window.location.hash) {
    return decodeShareHashAsync(hash);
  }

  global.SketchAPI = {
    downscaleImage,
    buildLevel,
    buildNextStages,
    adaptLevel,
    validateGrid,
    transcribeVoice,
    synthesizeSpeech,
    fetchSamples,
    encodeShareHash,
    encodeShareHashSync,
    encodeShareHashAsync,
    getShareInfo,
    decodeShareHash,
    decodeShareHashSync,
    decodeShareHashAsync
  };
})(window);
