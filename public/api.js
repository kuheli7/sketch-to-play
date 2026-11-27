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

  function encodeShareHash(level) {
    const includeCustom =
      level.gameMode === "custom" &&
      level.customGame?.code &&
      level.customGame.code.length <= 1400;

    const compact = {
      t: level.title,
      s: level.story,
      th: level.theme || "pastel",
      m: level.gameMode === "custom" && !includeCustom ? level.fallbackGenre || "racer" : level.gameMode || "quest",
      fg: level.fallbackGenre || "quest",
      ph: level.physics || null,
      sp: level.sprites || null,
      cg: includeCustom ? level.customGame : null,
      g: level.grid
    };
    const json = JSON.stringify(compact);
    const bytes = new TextEncoder().encode(json);
    let bin = "";
    for (const b of bytes) bin += String.fromCharCode(b);
    return "#lvl=" + btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }

  function decodeShareHash(hash = window.location.hash) {
    if (!hash || !hash.startsWith("#lvl=")) return null;
    try {
      let b64 = hash.slice(5).replace(/-/g, "+").replace(/_/g, "/");
      while (b64.length % 4) b64 += "=";
      const bin = atob(b64);
      const bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
      const obj = JSON.parse(new TextDecoder().decode(bytes));
      if (!Array.isArray(obj.g) || obj.g.length < 5) return null;
      return {
        title: obj.t || "Shared Sketch Game",
        story: obj.s || "A friend sent you this hand-drawn game!",
        theme: obj.th || "pastel",
        gameMode: obj.m || "quest",
        fallbackGenre: obj.fg || "quest",
        physics: obj.ph || null,
        sprites: obj.sp || { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
        customGame: obj.cg || null,
        grid: obj.g,
        source: "shared"
      };
    } catch {
      return null;
    }
  }

  global.SketchAPI = {
    downscaleImage,
    buildLevel,
    adaptLevel,
    transcribeVoice,
    fetchSamples,
    encodeShareHash,
    decodeShareHash
  };
})(window);
