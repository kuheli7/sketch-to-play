/**
 * Sketch-to-Play Doodle Sprite Cutout (window.SketchDoodle)
 * Crops a kid's drawn character or goal from a sketch photo using Gemini's
 * normalized [ymin, xmin, ymax, xmax] (0..1000) bounding box, strips white/light
 * paper background (even under uneven phone-camera shadows), cleans stray
 * border wall slices, decontaminates edges, trims empty space, and returns
 * a centered square transparent canvas <= 128px (or null).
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

  function averageBrightestHalf(samples, fallback) {
    if (!samples || samples.length === 0) return fallback;
    samples.sort((a, b) => b.luma - a.luma);
    const keepCount = Math.max(1, Math.ceil(samples.length * 0.5));
    let sr = 0;
    let sg = 0;
    let sb = 0;
    let sl = 0;
    for (let i = 0; i < keepCount; i++) {
      sr += samples[i].r;
      sg += samples[i].g;
      sb += samples[i].b;
      sl += samples[i].luma;
    }
    return {
      r: sr / keepCount,
      g: sg / keepCount,
      b: sb / keepCount,
      luma: sl / keepCount
    };
  }

  /**
   * Estimates a 2x2 corner illumination field (TL, TR, BL, BR) from border pixels.
   * Handles both uniform bright scans and shadowed phone-camera photos cleanly.
   */
  function estimatePaperField(data, w, h) {
    const allSamples = [];
    const quadSamples = [[], [], [], []]; // 0:TL, 1:TR, 2:BL, 3:BR
    let transparentBorder = 0;
    let totalBorder = 0;
    const midX = w * 0.5;
    const midY = h * 0.5;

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
      const sample = { r, g, b, luma };
      allSamples.push(sample);
      const qi = (y >= midY ? 2 : 0) + (x >= midX ? 1 : 0);
      quadSamples[qi].push(sample);
    }

    const ring = w >= 20 && h >= 20 ? 3 : w >= 12 && h >= 12 ? 2 : 1;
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
      return { alreadyTransparent: true };
    }

    const defaultPaper = { r: 250, g: 250, b: 250, luma: 250 };
    const globalPaper = averageBrightestHalf(allSamples, defaultPaper);

    // If the entire border is very dark (e.g. drawing on a black background), keep existing alpha
    if (globalPaper.luma < 115) {
      return { alreadyTransparent: true };
    }

    const tl = averageBrightestHalf(quadSamples[0], globalPaper);
    const tr = averageBrightestHalf(quadSamples[1], globalPaper);
    const bl = averageBrightestHalf(quadSamples[2], globalPaper);
    const br = averageBrightestHalf(quadSamples[3], globalPaper);

    // Guard against a single quadrant being heavily covered in dark ink touching the edge
    const clampCorner = c => (c.luma < globalPaper.luma - 70 ? globalPaper : c);

    return {
      alreadyTransparent: false,
      tl: clampCorner(tl),
      tr: clampCorner(tr),
      bl: clampCorner(bl),
      br: clampCorner(br),
      avgLuma: globalPaper.luma
    };
  }

  function stripPaperBackground(imgData) {
    const { data, width: w, height: h } = imgData;
    const field = estimatePaperField(data, w, h);

    if (field.alreadyTransparent) {
      return;
    }

    const { tl, tr, bl, br } = field;
    const invW = w > 1 ? 1 / (w - 1) : 0;
    const invH = h > 1 ? 1 / (h - 1) : 0;

    for (let y = 0; y < h; y++) {
      const v = y * invH;
      const rowOff = y * w * 4;

      for (let x = 0; x < w; x++) {
        const i = rowOff + x * 4;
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
        if (luma < 82) continue;

        const u = x * invW;
        // Bilinear local paper color at (x, y)
        const pr = (tl.r * (1 - u) + tr.r * u) * (1 - v) + (bl.r * (1 - u) + br.r * u) * v;
        const pg = (tl.g * (1 - u) + tr.g * u) * (1 - v) + (bl.g * (1 - u) + br.g * u) * v;
        const pb = (tl.b * (1 - u) + tr.b * u) * (1 - v) + (bl.b * (1 - u) + br.b * u) * v;
        const pluma = 0.299 * pr + 0.587 * pg + 0.114 * pb;

        const lowThresh = pluma > 225 ? 44 : 36;
        const highThresh = pluma > 225 ? 76 : 64;
        const span = highThresh - lowThresh;

        const darkness = Math.max(0, pluma - luma);
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);
        const dr = r - pr;
        const dg = g - pg;
        const db = b - pb;
        const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

        // High inkScore for dark strokes OR vivid marker/crayon colors; low for paper & faint ruled/grid lines
        const inkScore = Math.max(darkness * 1.15, chroma * 0.92, colorDist * 0.68);

        if (inkScore <= lowThresh) {
          data[i + 3] = 0;
        } else if (inkScore < highThresh) {
          const t = (inkScore - lowThresh) / span;
          data[i + 3] = Math.round(a * t * t);
          // Decontaminate paper color from anti-aliased edge pixels so dark backgrounds have no white halo
          const invT = Math.max(0.32, t);
          data[i] = Math.max(0, Math.min(255, Math.round((r - (1 - t) * pr) / invT)));
          data[i + 1] = Math.max(0, Math.min(255, Math.round((g - (1 - t) * pg) / invT)));
          data[i + 2] = Math.max(0, Math.min(255, Math.round((b - (1 - t) * pb) / invT)));
        }
      }
    }
  }

  /**
   * Removes disconnected stray wall/grid slices hugging the outer crop border
   * (common when Gemini's bounding box slightly overlaps a neighboring maze wall)
   * without touching genuine multi-stroke interior doodle features (eyes, dots, hats).
   */
  function pruneBorderArtifacts(imgData) {
    const { data, width: w, height: h } = imgData;
    const total = w * h;
    if (total < 64) return;

    const labels = new Int32Array(total);
    const queue = new Int32Array(total);
    const comps = [];
    let nextLabel = 0;

    for (let start = 0; start < total; start++) {
      if (labels[start] !== 0 || data[start * 4 + 3] <= 28) continue;
      nextLabel++;
      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      labels[start] = nextLabel;

      let count = 0;
      let minX = w;
      let maxX = -1;
      let minY = h;
      let maxY = -1;

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % w;
        const cy = (idx - cx) / w;
        count++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        // 8-connected neighbors
        const y0 = cy > 0 ? cy - 1 : 0;
        const y1 = cy < h - 1 ? cy + 1 : h - 1;
        const x0 = cx > 0 ? cx - 1 : 0;
        const x1 = cx < w - 1 ? cx + 1 : w - 1;
        for (let ny = y0; ny <= y1; ny++) {
          const row = ny * w;
          for (let nx = x0; nx <= x1; nx++) {
            const nIdx = row + nx;
            if (labels[nIdx] === 0 && data[nIdx * 4 + 3] > 28) {
              labels[nIdx] = nextLabel;
              queue[tail++] = nIdx;
            }
          }
        }
      }

      comps.push({ label: nextLabel, count, minX, maxX, minY, maxY });
    }

    if (comps.length <= 1) return;

    let mainComp = comps[0];
    for (let i = 1; i < comps.length; i++) {
      if (comps[i].count > mainComp.count) mainComp = comps[i];
    }

    const dropLabels = new Set();
    const edgeBandX = Math.max(3, w * 0.22);
    const edgeBandY = Math.max(3, h * 0.22);
    const padX = Math.max(4, w * 0.16);
    const padY = Math.max(4, h * 0.16);

    for (const c of comps) {
      if (c.label === mainComp.label) continue;

      const touchesTop = c.minY === 0;
      const touchesBottom = c.maxY === h - 1;
      const touchesLeft = c.minX === 0;
      const touchesRight = c.maxX === w - 1;
      const touchesBorder = touchesTop || touchesBottom || touchesLeft || touchesRight;

      // Case A: Thin wall sliver hugging an outer border of the crop
      const isThinBorderSliver =
        touchesBorder &&
        c.count < mainComp.count * 0.45 &&
        ((touchesTop && c.maxY < edgeBandY) ||
          (touchesBottom && c.minY > h - 1 - edgeBandY) ||
          (touchesLeft && c.maxX < edgeBandX) ||
          (touchesRight && c.minX > w - 1 - edgeBandX));

      // Case B: Tiny isolated stray speckle far outside the main doodle's bounding box
      const farFromMain =
        c.maxX < mainComp.minX - padX ||
        c.minX > mainComp.maxX + padX ||
        c.maxY < mainComp.minY - padY ||
        c.minY > mainComp.maxY + padY;
      const isStraySpeckle = c.count <= 5 && mainComp.count >= 36 && farFromMain;

      if (isThinBorderSliver || isStraySpeckle) {
        dropLabels.add(c.label);
      }
    }

    if (dropLabels.size === 0) return;

    for (let i = 0; i < total; i++) {
      if (dropLabels.has(labels[i])) {
        data[i * 4 + 3] = 0;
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
        if (a > 56) {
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
      pruneBorderArtifacts(imgData);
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
