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
    let raw = null;
    if (Array.isArray(box) && box.length === 4) {
      raw = box;
    } else if (box && typeof box === "object" && "ymin" in box && "xmin" in box && "ymax" in box && "xmax" in box) {
      raw = [box.ymin, box.xmin, box.ymax, box.xmax];
    }
    if (!raw) return null;
    const nums = raw.map(v => Number(v));
    if (nums.some(n => !Number.isFinite(n))) return null;
    // Gracefully normalize 0..1 fractional boxes to 0..1000 if a model returns unit coordinates
    const isUnitNormalized =
      nums[0] >= 0 &&
      nums[1] >= 0 &&
      nums[2] <= 1 &&
      nums[3] <= 1 &&
      nums[2] - nums[0] >= 0.01 &&
      nums[3] - nums[1] >= 0.01;
    const scale = isUnitNormalized ? 1000 : 1;
    const ymin = Math.max(0, Math.min(1000, nums[0] * scale));
    const xmin = Math.max(0, Math.min(1000, nums[1] * scale));
    const ymax = Math.max(0, Math.min(1000, nums[2] * scale));
    const xmax = Math.max(0, Math.min(1000, nums[3] * scale));
    if (ymax <= ymin || xmax <= xmin) return null;
    return { ymin, xmin, ymax, xmax };
  }

  function averageBrightestFraction(samples, fallback, fraction = 0.5) {
    if (!samples || samples.length === 0) return fallback;
    samples.sort((a, b) => b.luma - a.luma);
    const keepCount = Math.max(1, Math.ceil(samples.length * fraction));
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
    const globalFrac = allSamples.length >= 24 ? 0.35 : 0.5;
    const globalPaper = averageBrightestFraction(allSamples, defaultPaper, globalFrac);

    // If the entire border is very dark (e.g. drawing on a black background), keep existing alpha
    if (globalPaper.luma < 115) {
      return { alreadyTransparent: true };
    }

    const tl = averageBrightestFraction(quadSamples[0], globalPaper, 0.45);
    const tr = averageBrightestFraction(quadSamples[1], globalPaper, 0.45);
    const bl = averageBrightestFraction(quadSamples[2], globalPaper, 0.45);
    const br = averageBrightestFraction(quadSamples[3], globalPaper, 0.45);

    // Guard against a corner quadrant being covered by dark OR brightly-colored doodle ink touching the crop edge,
    // while preserving genuine phone/hand cast shadows even on warm tungsten-lit or yellow legal-pad paper.
    const paperChroma = Math.max(globalPaper.r, globalPaper.g, globalPaper.b) - Math.min(globalPaper.r, globalPaper.g, globalPaper.b);
    const clampCorner = c => {
      const dr = c.r - globalPaper.r;
      const dg = c.g - globalPaper.g;
      const db = c.b - globalPaper.b;
      const cDist = Math.hypot(dr, dg, db);
      const cChroma = Math.max(c.r, c.g, c.b) - Math.min(c.r, c.g, c.b);
      const relCornerChroma = Math.max(dr, dg, db) - Math.min(dr, dg, db);
      const excessCornerChroma = Math.max(0, cChroma - paperChroma);
      if (c.luma < 115 || c.luma < globalPaper.luma - 95) return globalPaper;
      if (c.luma < globalPaper.luma - 50 && (relCornerChroma > 34 || excessCornerChroma > 30)) return globalPaper;
      if (cDist > 58 && (relCornerChroma > 36 || excessCornerChroma > 32)) return globalPaper;
      return c;
    };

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
        const brightLift = Math.max(0, luma - pluma);
        const dr = r - pr;
        const dg = g - pg;
        const db = b - pb;
        // Measure chroma RELATIVE to the local paper tint so warm indoor tungsten lighting
        // or cool fluorescent paper casts strip cleanly to transparent while colorful inks stay crisp.
        const relChroma = Math.max(dr, dg, db) - Math.min(dr, dg, db);
        const rawChroma = Math.max(r, g, b) - Math.min(r, g, b);
        const paperChroma = Math.max(pr, pg, pb) - Math.min(pr, pg, pb);
        const excessChroma = Math.max(0, rawChroma - paperChroma);
        const colorDist = Math.sqrt(dr * dr + dg * dg + db * db);

        // Dampen faint pastel notebook ruled/graph-paper/margin lines (cyan, pink, pale green engineering,
        // pale lavender/violet grid, or neutral grey grids) that are nearly as bright as paper,
        // while keeping vivid bright markers (gold eyes/coins, purple/green fills) & pencil crisp.
        const isPaleGraphOrRuled =
          (luma > 168 &&
            darkness < 46 &&
            relChroma < 62 &&
            excessChroma < 52 &&
            ((b - r > 12 && g - r > 4) ||
              (r - g > 12 && r - b > 6 && darkness < 30) ||
              (g - r > 7 && g - b > 3 && luma > 172 && darkness < 44 && relChroma < 54 && excessChroma < 46) ||
              (b - g > 10 && b - r > 6 && luma > 178 && darkness < 45 && relChroma < 52 && excessChroma < 46))) ||
          (luma > 130 &&
            darkness < 26 &&
            relChroma < 66 &&
            excessChroma < 24 &&
            db - dr > 14 &&
            dg - dr > 4) ||
          (luma > 186 && darkness < 48 && relChroma < 18 && excessChroma < 18);
        const paleLineWeight = isPaleGraphOrRuled
          ? 0.36 + 0.34 * Math.min(1, darkness / 46)
          : darkness < 22 && relChroma < 48 && excessChroma < 42
            ? 0.45 + 0.55 * (darkness / 22)
            : 1;
        const vividBrightBoost = relChroma >= 48 || excessChroma >= 48 ? brightLift * 0.65 : 0;
        const inkScore = Math.max(
          darkness * (isPaleGraphOrRuled ? 0.78 : 1.18),
          relChroma * 1.04 * paleLineWeight + vividBrightBoost,
          excessChroma * 1.05 * paleLineWeight + vividBrightBoost,
          colorDist * 0.72 * paleLineWeight
        );

        if (inkScore <= lowThresh) {
          data[i + 3] = 0;
        } else if (inkScore < highThresh) {
          const t = (inkScore - lowThresh) / span;
          data[i + 3] = Math.round(a * t * t);
        }
      }
    }
  }

  /**
   * Restores tiny enclosed interior pinholes (e.g. 1-2px anti-aliased color-blend seams
   * between bright yellow eyes and a blue body on warm-lit paper) that never connect to
   * the exterior border, while leaving genuine hollow interiors (O coins, P loops, hollow stars) transparent.
   */
  function fillInteriorPinholes(imgData, origData) {
    const { data, width: w, height: h } = imgData;
    const total = w * h;
    if (total < 25) return;

    const visited = new Uint8Array(total); // 1 = exterior transparent, 2 = inspected enclosed pocket
    const queue = new Int32Array(total);
    let head = 0;
    let tail = 0;

    // 1. Seed 4-connected flood-fill from all non-opaque border pixels so exterior anti-aliasing is untouched
    const trySeed = idx => {
      if (visited[idx] === 0 && data[idx * 4 + 3] < 220) {
        visited[idx] = 1;
        queue[tail++] = idx;
      }
    };
    for (let x = 0; x < w; x++) {
      trySeed(x);
      trySeed((h - 1) * w + x);
    }
    for (let y = 1; y < h - 1; y++) {
      trySeed(y * w);
      trySeed(y * w + (w - 1));
    }

    while (head < tail) {
      const idx = queue[head++];
      const cx = idx % w;
      const cy = (idx - cx) / w;
      if (cx > 0) trySeed(idx - 1);
      if (cx < w - 1) trySeed(idx + 1);
      if (cy > 0) trySeed(idx - w);
      if (cy < h - 1) trySeed(idx + w);
    }

    // 2. Inspect enclosed low-alpha pockets; restore 1px anti-aliased interior color-blend seams
    //    (zero open interior core pixels, i.e. every pixel touches opaque ink) without filling real holes (P, O, hollow stars)
    const comp = [];
    for (let start = 0; start < total; start++) {
      if (visited[start] !== 0 || data[start * 4 + 3] >= 220) continue;
      comp.length = 0;
      head = 0;
      tail = 0;
      visited[start] = 2;
      queue[tail++] = start;

      let interiorCore = 0;

      while (head < tail) {
        const idx = queue[head++];
        comp.push(idx);
        const cx = idx % w;
        const cy = (idx - cx) / w;

        let opaqueNeighbors = 0;
        const neighbors = [];
        if (cx > 0) neighbors.push(idx - 1);
        if (cx < w - 1) neighbors.push(idx + 1);
        if (cy > 0) neighbors.push(idx - w);
        if (cy < h - 1) neighbors.push(idx + w);

        for (const nIdx of neighbors) {
          if (data[nIdx * 4 + 3] < 220) {
            if (visited[nIdx] === 0) {
              visited[nIdx] = 2;
              queue[tail++] = nIdx;
            }
          } else {
            opaqueNeighbors++;
          }
        }
        if (opaqueNeighbors === 0 && neighbors.length === 4) {
          interiorCore++;
        }
      }

      // Restore 1px anti-aliased blend seams (0 core pixels) and tiny enclosed 1-2px specks
      if ((interiorCore === 0 && comp.length <= 72) || comp.length <= 4) {
        for (let k = 0; k < comp.length; k++) {
          const p = comp[k] * 4;
          data[p] = origData[p];
          data[p + 1] = origData[p + 1];
          data[p + 2] = origData[p + 2];
          data[p + 3] = origData[p + 3];
        }
      }
    }
  }

  /**
   * Removes bright paper-color halos on anti-aliased edges (especially visible on dark
   * game backgrounds like Space Blaster) by bleeding interior opaque ink color outward
   * into semi-transparent fringe pixels and thinning bright border rim pixels.
   */
  function decontaminateEdges(imgData) {
    const { data, width: w, height: h } = imgData;
    const total = w * h;
    if (total < 16) return;

    const orig = new Uint8ClampedArray(data);
    const hasTransparentNeighbor = (x, y) => {
      const y0 = y > 0 ? y - 1 : 0;
      const y1 = y < h - 1 ? y + 1 : h - 1;
      const x0 = x > 0 ? x - 1 : 0;
      const x1 = x < w - 1 ? x + 1 : w - 1;
      for (let ny = y0; ny <= y1; ny++) {
        const row = ny * w;
        for (let nx = x0; nx <= x1; nx++) {
          if (orig[(row + nx) * 4 + 3] < 24) return true;
        }
      }
      return false;
    };

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const a = orig[idx + 3];
        if (a === 0) continue;

        const r = orig[idx];
        const g = orig[idx + 1];
        const b = orig[idx + 2];
        const luma = 0.299 * r + 0.587 * g + 0.114 * b;
        const chroma = Math.max(r, g, b) - Math.min(r, g, b);

        // Identify anti-aliased fringe OR lighter low-chroma paper-blend rim touching transparent background
        const isFringe = a < 238;
        const isBrightRim = !isFringe && luma > 78 && chroma < 55 && hasTransparentNeighbor(x, y);
        if (!isFringe && !isBrightRim) continue;

        // Collect nearby strong opaque ink neighbors (radius 2) so fringe inherits pure ink color
        let sr = 0;
        let sg = 0;
        let sb = 0;
        let sw = 0;
        let strongestLuma = 255;

        const y0 = Math.max(0, y - 2);
        const y1 = Math.min(h - 1, y + 2);
        const x0 = Math.max(0, x - 2);
        const x1 = Math.min(w - 1, x + 2);
        for (let ny = y0; ny <= y1; ny++) {
          const dy = ny - y;
          const row = ny * w;
          for (let nx = x0; nx <= x1; nx++) {
            const dx = nx - x;
            if (dx === 0 && dy === 0) continue;
            const nIdx = (row + nx) * 4;
            const na = orig[nIdx + 3];
            if (na < 238) continue;
            const nr = orig[nIdx];
            const ng = orig[nIdx + 1];
            const nb = orig[nIdx + 2];
            const nLuma = 0.299 * nr + 0.587 * ng + 0.114 * nb;
            const nChroma = Math.max(nr, ng, nb) - Math.min(nr, ng, nb);
            // Skip other pale rim pixels when sampling true ink color
            if (nLuma > 145 && nChroma < 45) continue;
            const distSq = dx * dx + dy * dy;
            const wgt = (1 / distSq) * (1 + (255 - nLuma) / 140 + nChroma / 120);
            sr += nr * wgt;
            sg += ng * wgt;
            sb += nb * wgt;
            sw += wgt;
            if (nLuma < strongestLuma) strongestLuma = nLuma;
          }
        }

        if (sw > 0) {
          const avgR = Math.round(sr / sw);
          const avgG = Math.round(sg / sw);
          const avgB = Math.round(sb / sw);
          if (isFringe) {
            data[idx] = avgR;
            data[idx + 1] = avgG;
            data[idx + 2] = avgB;
            if (a < 22) data[idx + 3] = 0;
          } else if (isBrightRim && luma - strongestLuma > 36) {
            // Soften anti-aliased paper-blend rim sitting just outside a dark stroke
            data[idx] = avgR;
            data[idx + 1] = avgG;
            data[idx + 2] = avgB;
            data[idx + 3] = Math.round(a * 0.45);
          }
        } else if (a < 32) {
          data[idx + 3] = 0;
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
      let sumLuma = 0;
      let sumChroma = 0;

      while (head < tail) {
        const idx = queue[head++];
        const cx = idx % w;
        const cy = (idx - cx) / w;
        const pi = idx * 4;
        const r = data[pi];
        const g = data[pi + 1];
        const b = data[pi + 2];
        sumLuma += 0.299 * r + 0.587 * g + 0.114 * b;
        sumChroma += Math.max(r, g, b) - Math.min(r, g, b);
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

      comps.push({
        label: nextLabel,
        count,
        minX,
        maxX,
        minY,
        maxY,
        avgLuma: count > 0 ? sumLuma / count : 0,
        avgChroma: count > 0 ? sumChroma / count : 0
      });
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

      const touchesTop = c.minY <= 1;
      const touchesBottom = c.maxY >= h - 2;
      const touchesLeft = c.minX <= 1;
      const touchesRight = c.maxX >= w - 2;
      const touchesBorder = touchesTop || touchesBottom || touchesLeft || touchesRight;

      // Case A: Thin wall/grid sliver hugging an outer border of the crop
      // Require elongation along the border or razor-thin profile so detached compact shapes
      // (like a floating crown, halo, or hat touching the crop edge) are preserved.
      const compW = c.maxX - c.minX + 1;
      const compH = c.maxY - c.minY + 1;
      const thinTop = touchesTop && c.maxY < edgeBandY && (compH <= Math.max(5, h * 0.08) || compW >= compH * 2.2 || c.count <= 16);
      const thinBottom = touchesBottom && c.minY > h - 1 - edgeBandY && (compH <= Math.max(5, h * 0.08) || compW >= compH * 2.2 || c.count <= 16);
      const thinLeft = touchesLeft && c.maxX < edgeBandX && (compW <= Math.max(5, w * 0.08) || compH >= compW * 2.2 || c.count <= 16);
      const thinRight = touchesRight && c.minX > w - 1 - edgeBandX && (compW <= Math.max(5, w * 0.08) || compH >= compW * 2.2 || c.count <= 16);
      const isThinBorderSliver =
        touchesBorder &&
        c.count < mainComp.count * 0.45 &&
        (thinTop || thinBottom || thinLeft || thinRight);

      // Case B: Tiny isolated stray speckle far outside the main doodle's bounding box
      const farFromMain =
        c.maxX < mainComp.minX - padX ||
        c.minX > mainComp.maxX + padX ||
        c.maxY < mainComp.minY - padY ||
        c.minY > mainComp.maxY + padY;
      const isStraySpeckle =
        farFromMain &&
        ((c.count <= 5 && mainComp.count >= 36) || (c.count <= 8 && mainComp.count >= 64));

      // Case C: L-shaped maze wall corner intruding into a crop corner (touches both H & V borders)
      const touchesCorner = (touchesTop || touchesBottom) && (touchesLeft || touchesRight);
      const cornerBandX = Math.max(6, w * 0.28);
      const cornerBandY = Math.max(6, h * 0.28);
      const insideCornerBand =
        (touchesLeft ? c.maxX < cornerBandX : c.minX > w - 1 - cornerBandX) &&
        (touchesTop ? c.maxY < cornerBandY : c.minY > h - 1 - cornerBandY);
      const disjointFromMain =
        c.maxX < mainComp.minX ||
        c.minX > mainComp.maxX ||
        c.maxY < mainComp.minY ||
        c.minY > mainComp.maxY;
      const isCornerWallArtifact =
        touchesCorner &&
        insideCornerBand &&
        disjointFromMain &&
        c.count < mainComp.count * 0.45;

      // Case D: Pale printed bullet-journal dot-grid dots (both outside the main doodle's bounding box
      // and tiny isolated dots tucked in empty rounded-corner pockets; preserves dark/colored/pencil eyes & crowns)
      const clearOfMain =
        c.maxX < mainComp.minX - 4 ||
        c.minX > mainComp.maxX + 4 ||
        c.maxY < mainComp.minY - 4 ||
        c.minY > mainComp.maxY + 4;
      const isBulletDotGrid =
        mainComp.count >= 64 &&
        c.avgChroma < 18 &&
        ((clearOfMain && c.count <= 24 && compW <= 7 && compH <= 7 && c.avgLuma > 145) ||
          (c.count <= 20 && compW <= 6 && compH <= 6 && c.avgLuma > 148));

      if (isThinBorderSliver || isStraySpeckle || isCornerWallArtifact || isBulletDotGrid) {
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

  /**
   * Gently deepens faint low-contrast #2 graphite pencil cutouts so hand-drawn pencil
   * heroes read crisply on colorful and dark game boards, without altering colored markers.
   */
  function enhanceFaintPencil(imgData) {
    const { data, width: w, height: h } = imgData;
    const total = w * h;
    let sumLuma = 0;
    let sumChroma = 0;
    let darkCount = 0;
    let opaqueCount = 0;

    for (let i = 0; i < total * 4; i += 4) {
      if (data[i + 3] < 180) continue;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const luma = 0.299 * r + 0.587 * g + 0.114 * b;
      const chroma = Math.max(r, g, b) - Math.min(r, g, b);
      sumLuma += luma;
      sumChroma += chroma;
      if (luma <= 62) darkCount++;
      opaqueCount++;
    }

    if (opaqueCount < 16) return;
    const avgLuma = sumLuma / opaqueCount;
    const avgChroma = sumChroma / opaqueCount;
    const darkFraction = darkCount / opaqueCount;
    if (avgLuma <= 96 || darkFraction >= 0.08 || avgChroma >= 28) return;

    const scale = Math.max(0.54, Math.min(0.76, 74 / avgLuma));
    for (let i = 0; i < total * 4; i += 4) {
      if (data[i + 3] === 0) continue;
      data[i] = Math.round(data[i] * scale);
      data[i + 1] = Math.round(data[i + 1] * scale);
      data[i + 2] = Math.round(data[i + 2] * scale);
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

      const origSnapshot = new Uint8ClampedArray(imgData.data);
      stripPaperBackground(imgData);
      fillInteriorPinholes(imgData, origSnapshot);
      decontaminateEdges(imgData);
      pruneBorderArtifacts(imgData);
      enhanceFaintPencil(imgData);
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
