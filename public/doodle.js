/**
 * Sketch-to-Play Doodle Sprite Cutout (window.SketchDoodle)
 * Crops a kid's drawn character or goal from a sketch photo using Gemini's
 * normalized [ymin, xmin, ymax, xmax] (0..1000) bounding box, strips white/light
 * paper background, trims empty edges, and returns a transparent canvas <= 128px.
 */
(function (global) {
  const MAX_OUTPUT_PX = 128;
  const MAX_WORK_PX = 384;
  const OUTPUT_PAD = 2;

  function loadImageFromUrl(url, allowCrossOrigin) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      if (allowCrossOrigin) img.crossOrigin = "anonymous";
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) resolve(img);
        else reject(new Error("Empty image"));
      };
      img.onerror = () => reject(new Error("Image load failed"));
      img.src = url;
    });
  }

  async function resolveSource(source) {
    if (!source) return null;

    if (typeof HTMLCanvasElement !== "undefined" && source instanceof HTMLCanvasElement) {
      if (source.width <= 0 || source.height <= 0) return null;
      return { drawable: source, width: source.width, height: source.height, revoke: null };
    }

    if (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap) {
      if (source.width <= 0 || source.height <= 0) return null;
      return { drawable: source, width: source.width, height: source.height, revoke: null };
    }

    if (typeof HTMLImageElement !== "undefined" && source instanceof HTMLImageElement) {
      if (!source.complete) {
        await new Promise((resolve, reject) => {
          source.addEventListener("load", resolve, { once: true });
          source.addEventListener("error", reject, { once: true });
        });
      }
      const w = source.naturalWidth || source.width;
      const h = source.naturalHeight || source.height;
      if (w <= 0 || h <= 0) return null;
      return { drawable: source, width: w, height: h, revoke: null };
    }

    if (typeof Blob !== "undefined" && source instanceof Blob) {
      const objUrl = URL.createObjectURL(source);
      try {
        const img = await loadImageFromUrl(objUrl, false);
        return {
          drawable: img,
          width: img.naturalWidth,
          height: img.naturalHeight,
          revoke: () => URL.revokeObjectURL(objUrl)
        };
      } catch {
        URL.revokeObjectURL(objUrl);
        return null;
      }
    }

    if (typeof source === "string" && source.trim()) {
      const trimmed = source.trim();
      const isRemote = /^https?:\/\//i.test(trimmed);
      try {
        const img = await loadImageFromUrl(trimmed, isRemote);
        return { drawable: img, width: img.naturalWidth, height: img.naturalHeight, revoke: null };
      } catch {
        return null;
      }
    }

    return null;
  }

  function parseBox(box) {
    if (!Array.isArray(box) || box.length !== 4) return null;
    const nums = box.map(v => Number(v));
    if (nums.some(n => !Number.isFinite(n))) return null;
    const ymin = Math.max(0, Math.min(1000, nums[0]));
    const xmin = Math.max(0, Math.min(1000, nums[1]));
    const ymax = Math.max(0, Math.min(1000, nums[2]));
    const xmax = Math.max(0, Math.min(1000, nums[3]));
    if (ymax <= ymin || xmax <= xmin) return null;
    return { ymin, xmin, ymax, xmax };
  }

  function estimatePaperColor(data, w, h) {
    const borderSamples = [];
    let transparentBorder = 0;
    let totalBorder = 0;

    function pushPixel(x, y) {
      const idx = (y * w + x) * 4;
      const a = data[idx + 3];
      totalBorder++;
      if (a < 128) {
        transparentBorder++;
        return;
      }
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      borderSamples.push({ r, g, b, luma });
    }

    const ring = w >= 16 && h >= 16 ? 2 : 1;
    for (let t = 0; t < ring; t++) {
      for (let x = t; x < w - t; x++) {
        pushPixel(x, t);
        if (h - 1 - t !== t) pushPixel(x, h - 1 - t);
      }
      for (let y = t + 1; y < h - 1 - t; y++) {
        pushPixel(t, y);
        if (w - 1 - t !== t) pushPixel(w - 1 - t, y);
      }
    }

    if (totalBorder > 0 && transparentBorder / totalBorder > 0.55) {
      return { alreadyTransparent: true, r: 255, g: 255, b: 255, luma: 255 };
    }

    if (borderSamples.length === 0) {
      return { alreadyTransparent: false, r: 250, g: 250, b: 250, luma: 250 };
    }

    // Use the brightest 50% of border pixels to ignore ink strokes that touch the box edge
    borderSamples.sort((a, b) => b.luma - a.luma);
    const keepCount = Math.max(1, Math.ceil(borderSamples.length * 0.5));
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sl = 0;
    for (let i = 0; i < keepCount; i++) {
      sr += borderSamples[i].r;
      sg += borderSamples[i].g;
      sb += borderSamples[i].b;
      sl += borderSamples[i].luma;
    }

    return {
      alreadyTransparent: false,
      r: sr / keepCount,
      g: sg / keepCount,
      b: sb / keepCount,
      luma: sl / keepCount
    };
  }

  function stripPaperBackground(imgData) {
    const { data, width: w, height: h } = imgData;
    const paper = estimatePaperColor(data, w, h);

    // If image already has transparent background or very dark backdrop, keep existing alpha
    if (paper.alreadyTransparent || paper.luma < 130) {
      return;
    }

    // Adaptive thresholds: slightly gentler on dimmer phone photos, crisp on bright scans
    const lowThresh = paper.luma > 230 ? 34 : 28;
    const highThresh = paper.luma > 230 ? 64 : 56;
    const span = highThresh - lowThresh;

    for (let i = 0; i < data.length; i += 4) {
      const a = data[i + 3];
      if (a < 16) {
        data[i + 3] = 0;
        continue;
      }

      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;

      // Always keep genuinely dark ink
      if (luma < 88) continue;

      const darkness = Math.max(0, paper.luma - luma);
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      const dr = r - paper.r;
      const dg = g - paper.g;
      const db = b - paper.b;
      const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

      // High inkScore for dark strokes OR vivid marker/crayon colors; low for paper & faint ruled lines
      const inkScore = Math.max(darkness * 1.15, chroma * 0.92, colorDist * 0.72);

      if (inkScore <= lowThresh) {
        data[i + 3] = 0;
      } else if (inkScore < highThresh) {
        const t = (inkScore - lowThresh) / span;
        data[i + 3] = Math.round(a * t);
      }
    }
  }

  function findOpaqueBounds(imgData) {
    const { data, width: w, height: h } = imgData;
    let minX = w;
    let minY = h;
    let maxX = -1;
    let maxY = -1;
    let visibleCount = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const a = data[(y * w + x) * 4 + 3];
        if (a > 28) {
          visibleCount++;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (visibleCount < 10 || maxX < minX || maxY < minY) return null;
    return { minX, minY, maxX, maxY, visibleCount };
  }

  async function cutout(source, box) {
    const parsed = parseBox(box);
    if (!parsed) return null;

    let resolved = null;
    try {
      resolved = await resolveSource(source);
      if (!resolved) return null;

      const { drawable, width: srcW, height: srcH } = resolved;
      const sx = Math.max(0, Math.floor((parsed.xmin / 1000) * srcW));
      const sy = Math.max(0, Math.floor((parsed.ymin / 1000) * srcH));
      const ex = Math.min(srcW, Math.ceil((parsed.xmax / 1000) * srcW));
      const ey = Math.min(srcH, Math.ceil((parsed.ymax / 1000) * srcH));
      const sw = ex - sx;
      const sh = ey - sy;
      if (sw < 2 || sh < 2) return null;

      const workScale = Math.min(1, MAX_WORK_PX / Math.max(sw, sh));
      const workW = Math.max(2, Math.round(sw * workScale));
      const workH = Math.max(2, Math.round(sh * workScale));

      const workCanvas = document.createElement("canvas");
      workCanvas.width = workW;
      workCanvas.height = workH;
      const wctx = workCanvas.getContext("2d", { willReadFrequently: true });
      wctx.imageSmoothingEnabled = true;
      wctx.imageSmoothingQuality = "high";
      wctx.drawImage(drawable, sx, sy, sw, sh, 0, 0, workW, workH);

      let imgData;
      try {
        imgData = wctx.getImageData(0, 0, workW, workH);
      } catch {
        // Cross-origin tainted canvas
        return null;
      }

      stripPaperBackground(imgData);
      const bounds = findOpaqueBounds(imgData);
      if (!bounds) return null;

      wctx.putImageData(imgData, 0, 0);

      const trimW = bounds.maxX - bounds.minX + 1;
      const trimH = bounds.maxY - bounds.minY + 1;
      const maxInner = MAX_OUTPUT_PX - OUTPUT_PAD * 2;
      const outScale = Math.min(1, maxInner / Math.max(trimW, trimH));
      const drawW = Math.max(1, Math.round(trimW * outScale));
      const drawH = Math.max(1, Math.round(trimH * outScale));
      // Use a square canvas so game renderers drawing hero sprites into a square box never stretch the doodle
      const side = Math.min(MAX_OUTPUT_PX, Math.max(drawW, drawH) + OUTPUT_PAD * 2);

      const outCanvas = document.createElement("canvas");
      outCanvas.width = side;
      outCanvas.height = side;
      const octx = outCanvas.getContext("2d");
      octx.clearRect(0, 0, side, side);
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(
        workCanvas,
        bounds.minX,
        bounds.minY,
        trimW,
        trimH,
        Math.floor((side - drawW) / 2),
        Math.floor((side - drawH) / 2),
        drawW,
        drawH
      );

      return outCanvas;
    } catch {
      return null;
    } finally {
      if (resolved?.revoke) {
        try {
          resolved.revoke();
        } catch {}
      }
    }
  }

  global.SketchDoodle = { cutout };
})(window);
