/**
 * Sketch-to-Play Maze 2.0 Modes (quest, treasure, chase, rush)
 * Registered on window.SketchModes.
 *
 * Features:
 * - Synchronous deterministic grid coordinates (S.player.x / S.player.y) paired with
 *   silky ~95ms corridor-continuous visual glide & 220ms Pac-Man pre-turn input buffering
 * - Zero raw OS emojis on canvas across all 4 modes: bespoke 2.5D Hooded Explorer,
 *   Hovering Patrol Sentinels with wall-clamped Sight Cones, Gold Coins, Ornate Brass Keys,
 *   Vault Gate, Chrono Hourglasses, Finish Beacons, and crisp Canvas 2D vector HUD pills
 * - Linked Warp Portals (A <-> B) on larger mazes (cols >= 15, Stage 2+)
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const DASH_COOLDOWN_SEC = 3.0;
  const CHASE_GRACE_SEC = 2.0;
  const COIN_COMBO_WINDOW_SEC = 2.5;
  const COIN_COMBO_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];
  const RESPAWN_SHIELD_SEC = 1.0;
  const FOE_RESPAWN_GRACE_SEC = 0.65;

  // Tuned Maze 2.0 hold-walk & smooth visual glide timings (~10.5 tiles/sec continuous corridor glide)
  const REPEAT_STEP_MIN_MS = 92;
  const HOLD_WALK_INITIAL_SEC = 0.115;
  const HOLD_WALK_INTERVAL_SEC = 0.095;
  const HERO_GLIDE_SEC = 0.095;
  const DASH_GLIDE_SEC = 0.11;
  const FOE_GLIDE_SEC = 0.24;
  const TURN_BUFFER_TTL_SEC = 0.22;

  function getHeroSpeedScale(S) {
    const raw = Number(S?.physics?.speed);
    if (!Number.isFinite(raw) || raw <= 0) return 1;
    return Math.max(0.72, Math.min(1.45, raw));
  }

  function getFoeSpeedScale(S) {
    const raw = Number(S?.foeTickScale);
    if (!Number.isFinite(raw) || raw <= 0) return 1;
    return Math.max(0.76, Math.min(1.36, raw));
  }

  const UI_FONT = "'Plus Jakarta Sans', 'DM Sans', system-ui, sans-serif";

  const DIR_VECTORS = {
    left: [-1, 0],
    right: [1, 0],
    up: [0, -1],
    down: [0, 1]
  };

  const reducedMotionQuery =
    typeof global.matchMedia === "function"
      ? global.matchMedia("(prefers-reduced-motion: reduce)")
      : null;

  function prefersReducedMotion() {
    return Boolean(reducedMotionQuery?.matches);
  }

  function hasCustomHeroImage(S) {
    const img = S?.heroImage;
    if (!img || img.complete === false) return false;
    const w = img.naturalWidth !== undefined ? img.naturalWidth : img.width;
    const h = img.naturalHeight !== undefined ? img.naturalHeight : img.height;
    return w > 0 && h > 0;
  }

  function syncAnimTs(S, rawTs) {
    const now = typeof rawTs === "number" && Number.isFinite(rawTs) ? rawTs : performance.now();
    if (S._mazeSyncedRawTs === now && typeof S._mazeAnimTs === "number") {
      return S._mazeAnimTs;
    }
    const prev = typeof S._mazeLastRawTs === "number" ? S._mazeLastRawTs : now;
    const delta = Math.max(0, Math.min(100, now - prev));
    S._mazeLastRawTs = now;
    S._mazeSyncedRawTs = now;
    if (typeof S._mazeAnimTs !== "number") {
      S._mazeAnimTs = 0;
    } else if (!(S.paused && !S.finished) && !prefersReducedMotion()) {
      S._mazeAnimTs += delta;
    }
    return S._mazeAnimTs;
  }

  function lerpAngle(a, b, t) {
    let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }

  function parseHexColor(str) {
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

  function mixColorHex(hexA, hexB, t, fallback) {
    const a = parseHexColor(hexA);
    const b = parseHexColor(hexB);
    if (!a || !b) return fallback || hexA || hexB;
    const k = Math.max(0, Math.min(1, t));
    const ch = i =>
      Math.max(0, Math.min(255, Math.round(a[i] + (b[i] - a[i]) * k)))
        .toString(16)
        .padStart(2, "0");
    return `#${ch(0)}${ch(1)}${ch(2)}`;
  }

  function roundRectPath(ctx, x, y, w, h, r) {
    const rad = Math.max(0, Math.min(r, Math.min(w, h) / 2));
    ctx.beginPath();
    if (typeof ctx.roundRect === "function") {
      ctx.roundRect(x, y, w, h, rad);
      return;
    }
    ctx.moveTo(x + rad, y);
    ctx.lineTo(x + w - rad, y);
    ctx.arcTo(x + w, y, x + w, y + rad, rad);
    ctx.lineTo(x + w, y + h - rad);
    ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
    ctx.lineTo(x + rad, y + h);
    ctx.arcTo(x, y + h, x, y + h - rad, rad);
    ctx.lineTo(x, y + rad);
    ctx.arcTo(x, y, x + rad, y, rad);
    ctx.closePath();
  }

  function traceStarPath(ctx, cx, cy, points, outerR, innerR, rot = -Math.PI / 2) {
    ctx.beginPath();
    const total = points * 2;
    for (let i = 0; i < total; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = rot + (i * Math.PI) / points;
      const px = cx + Math.cos(a) * r;
      const py = cy + Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function hasClearLineOfSight(grid, ax, ay, bx, by) {
    if (ax !== bx && ay !== by) return false;
    if (ax === bx) {
      const step = by > ay ? 1 : -1;
      for (let y = ay + step; y !== by; y += step) {
        if (grid[y]?.[ax] === "#") return false;
      }
      return true;
    }
    const step = bx > ax ? 1 : -1;
    for (let x = ax + step; x !== bx; x += step) {
      if (grid[ay]?.[x] === "#") return false;
    }
    return true;
  }

  function isFoeTooCloseToStart(grid, fx, fy, startPos) {
    const man = Math.abs(fx - startPos.x) + Math.abs(fy - startPos.y);
    if (man <= 2) return true;
    if (man <= 3 && hasClearLineOfSight(grid, startPos.x, startPos.y, fx, fy)) return true;
    return false;
  }

  function isStageActionBtnVisible() {
    if (typeof document === "undefined") return false;
    if (!document.body?.classList?.contains("is-stage-mode")) return false;
    const btn = document.getElementById("actionBtn");
    if (!btn) return false;
    const rect = btn.getBoundingClientRect();
    return rect.width >= 1 && rect.height >= 1;
  }

  function computeBfsDistances(grid, targetX, targetY) {
    const rows = grid.length;
    const cols = grid[0].length;
    const dist = Array.from({ length: rows }, () => Array(cols).fill(999));
    if (targetY < 0 || targetY >= rows || targetX < 0 || targetX >= cols) return dist;
    dist[targetY][targetX] = 0;
    const q = [[targetX, targetY]];
    let head = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];
    while (head < q.length) {
      const [cx, cy] = q[head++];
      const nd = dist[cy][cx] + 1;
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (grid[ny][nx] === "#" || dist[ny][nx] <= nd) continue;
        dist[ny][nx] = nd;
        q.push([nx, ny]);
      }
    }
    return dist;
  }

  function pickChaseStep(S, f, distMap, occupiedSet) {
    const rows = S.playGrid.length;
    const cols = S.playGrid[0].length;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];
    const candidates = dirs
      .map(([dx, dy]) => ({ x: f.x + dx, y: f.y + dy }))
      .filter(c => {
        if (c.y <= 0 || c.y >= rows - 1 || c.x <= 0 || c.x >= cols - 1) return false;
        if (S.playGrid[c.y][c.x] === "#") return false;
        if (c.x === S.finishPos.x && c.y === S.finishPos.y) return false;
        if (occupiedSet.has(`${c.x},${c.y}`)) return false;
        return true;
      });

    if (!candidates.length) return null;

    candidates.sort((a, b) => {
      const da = distMap[a.y][a.x];
      const db = distMap[b.y][b.x];
      if (da !== db) return da - db;
      const ea = Math.hypot(a.x - S.player.x, a.y - S.player.y);
      const eb = Math.hypot(b.x - S.player.x, b.y - S.player.y);
      return ea - eb;
    });

    return candidates[0];
  }

  function refreshChaseRadar(S) {
    if (S.mode !== "chase" || !S.playGrid.length || !S.foes.length) return;
    const distMap = computeBfsDistances(S.playGrid, S.player.x, S.player.y);
    let minDist = 99;
    S.foes.forEach(f => {
      const d = distMap[f.y]?.[f.x];
      if (typeof d === "number" && d < minDist) minDist = d;
      const preview = pickChaseStep(S, f, distMap, new Set());
      f.nextX = preview ? preview.x : f.x;
      f.nextY = preview ? preview.y : f.y;
    });
    S.chaseMinDist = minDist;
  }

  function wakeFromFirstMove(S) {
    if (!S.awaitingFirstMove) return;
    S.awaitingFirstMove = false;
    S.startTs = Date.now();
    S.elapsed = 0;
  }

  function buildLinkedPortals(S) {
    const rows = S.playGrid.length;
    const cols = S.playGrid[0]?.length || 0;
    if (cols < 15 || rows < 7) return null;

    const distFromP = computeBfsDistances(S.playGrid, S.startPos.x, S.startPos.y);
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];

    const isOnFoePatrolTrack = (x, y) =>
      S.mode !== "chase" &&
      S.foes.some(f => {
        if (f.max <= f.min) return false;
        if (f.axis === "x") return f.y === y && x >= f.min && x <= f.max;
        return f.x === x && y >= f.min && y <= f.max;
      });

    const isValidPortalSpot = (x, y) => {
      if (x < 1 || x > cols - 2 || y < 1 || y > rows - 2) return false;
      if (S.playGrid[y]?.[x] !== ".") return false;
      if ((distFromP[y]?.[x] ?? 999) >= 900) return false;
      if (Math.abs(x - S.startPos.x) + Math.abs(y - S.startPos.y) < 3) return false;
      if (Math.abs(x - S.finishPos.x) + Math.abs(y - S.finishPos.y) < 3) return false;
      if (S.foes.some(f => Math.abs(f.x - x) + Math.abs(f.y - y) <= 1)) return false;
      return true;
    };

    const scoreSpot = (x, y, qcx, qcy) => {
      let openNeighbors = 0;
      for (const [dx, dy] of dirs) {
        if (S.playGrid[y + dy]?.[x + dx] !== "#") openNeighbors++;
      }
      const centerBonus = Math.max(0, 14 - Math.hypot(x - qcx, y - qcy) * 1.45);
      const trackPenalty = isOnFoePatrolTrack(x, y) ? 32 : 0;
      return (openNeighbors >= 2 ? 20 : -8) + (openNeighbors >= 3 ? 3 : 0) + centerBonus - trackPenalty;
    };

    // Choose off-axis opposite quadrants relative to Start -> Finish diagonal
    const tlToBr = (S.finishPos.x - S.startPos.x) * (S.finishPos.y - S.startPos.y) >= 0;

    const collectQuadrant = (strictMode, isQuadA) => {
      const xMinFrac = strictMode ? 0.55 : 0.5;
      const xMaxFrac = strictMode ? 0.45 : 0.5;
      const yMinFrac = strictMode ? 0.55 : 0.5;
      const yMaxFrac = strictMode ? 0.45 : 0.5;

      let x0, x1, y0, y1, qcx, qcy;
      if (tlToBr) {
        if (isQuadA) {
          // Top-Right
          x0 = Math.floor(cols * xMinFrac);
          x1 = cols - 2;
          y0 = 1;
          y1 = Math.ceil(rows * yMaxFrac);
          qcx = cols * 0.76;
          qcy = rows * 0.24;
        } else {
          // Bottom-Left
          x0 = 1;
          x1 = Math.ceil(cols * xMaxFrac);
          y0 = Math.floor(rows * yMinFrac);
          y1 = rows - 2;
          qcx = cols * 0.24;
          qcy = rows * 0.76;
        }
      } else if (isQuadA) {
        // Top-Left
        x0 = 1;
        x1 = Math.ceil(cols * xMaxFrac);
        y0 = 1;
        y1 = Math.ceil(rows * yMaxFrac);
        qcx = cols * 0.24;
        qcy = rows * 0.24;
      } else {
        // Bottom-Right
        x0 = Math.floor(cols * xMinFrac);
        x1 = cols - 2;
        y0 = Math.floor(rows * yMinFrac);
        y1 = rows - 2;
        qcx = cols * 0.76;
        qcy = rows * 0.76;
      }

      const list = [];
      for (let y = Math.max(1, y0); y <= Math.min(rows - 2, y1); y++) {
        for (let x = Math.max(1, x0); x <= Math.min(cols - 2, x1); x++) {
          if (!isValidPortalSpot(x, y)) continue;
          if (strictMode && isOnFoePatrolTrack(x, y)) continue;
          list.push({ x, y, score: scoreSpot(x, y, qcx, qcy) });
        }
      }
      list.sort((a, b) => b.score - a.score || a.y - b.y || a.x - b.x);
      return list;
    };

    let candsA = collectQuadrant(true, true);
    let candsB = collectQuadrant(true, false);
    if (!candsA.length) candsA = collectQuadrant(false, true);
    if (!candsB.length) candsB = collectQuadrant(false, false);
    if (!candsA.length || !candsB.length) return null;

    const topA = candsA.slice(0, 8);
    const topB = candsB.slice(0, 8);
    let bestPair = null;

    for (const ca of topA) {
      const distFromA = computeBfsDistances(S.playGrid, ca.x, ca.y);
      for (const cb of topB) {
        if (ca.x === cb.x && ca.y === cb.y) continue;
        const walkDist = distFromA[cb.y]?.[cb.x] ?? 999;
        if (walkDist < 8 || walkDist >= 900) continue;
        const pairScore = ca.score + cb.score + Math.min(10, (walkDist - 8) * 0.5);
        if (!bestPair || pairScore > bestPair.score) {
          bestPair = { a: ca, b: cb, score: pairScore };
        }
      }
    }

    if (!bestPair) return null;
    return {
      a: { x: bestPair.a.x, y: bestPair.a.y, id: "A" },
      b: { x: bestPair.b.x, y: bestPair.b.y, id: "B" },
      flash: 0,
      beam: null
    };
  }

  function checkPortalWarp(S, api) {
    const portals = S.mazePortals;
    if (!portals || !portals.a || !portals.b) return false;
    const curKey = `${S.player.x},${S.player.y}`;
    if (S.player.warpedOntoKey === curKey) return false;

    const entry =
      S.player.x === portals.a.x && S.player.y === portals.a.y
        ? portals.a
        : S.player.x === portals.b.x && S.player.y === portals.b.y
          ? portals.b
          : null;
    if (!entry) return false;

    const dest = entry === portals.a ? portals.b : portals.a;
    const jukedMonster = S.foes.some(
      f => Math.abs(f.x - entry.x) + Math.abs(f.y - entry.y) <= 3
    );

    S.player.x = dest.x;
    S.player.y = dest.y;
    S.player.vx = dest.x;
    S.player.vy = dest.y;
    S.player.glideFromX = dest.x;
    S.player.glideFromY = dest.y;
    S.player.glideT = 1;
    S.player.glideDur = HERO_GLIDE_SEC;
    S.player.hop = 1;
    S.player.turnBuffer = null;
    S.player.warpedOntoKey = `${dest.x},${dest.y}`;
    S.player.invulnTimer = Math.max(S.player.invulnTimer || 0, jukedMonster ? 0.75 : 0.45);
    S.player.holdWalkTimer = Math.max(S.player.holdWalkTimer || 0, 0.13);

    portals.flash = 1.0;
    portals.beam = {
      x1: entry.x + 0.5,
      y1: entry.y + 0.5,
      x2: dest.x + 0.5,
      y2: dest.y + 0.5,
      alpha: 0.85
    };

    api.burst(entry.x + 0.5, entry.y + 0.5, "#38BDF8");
    api.burst(dest.x + 0.5, dest.y + 0.5, "#C084FC");
    api.pop(
      dest.x + 0.5,
      dest.y + 0.15,
      jukedMonster ? "WARP JUKE!" : "WARP!",
      "#7C5CBF",
      jukedMonster ? 1.18 : 1.06
    );
    global.SketchSFX?.play("boost", { pitch: jukedMonster ? 1.34 : 1.22 });

    if (S.mode === "chase" && (S.chaseGrace || 0) <= 0) {
      refreshChaseRadar(S);
    }
    return true;
  }

  function collectTileCoin(S, api, nx, ny, soundDelayMs = 0) {
    if (S.playGrid[ny]?.[nx] !== "o") return false;
    S.playGrid[ny][nx] = ".";
    S.coinsGot++;

    // Rising-pitch coin combo streak (2.5s pause-aware window)
    S.coinStreak = (S.coinStreakTimer || 0) > 0 ? (S.coinStreak || 0) + 1 : 1;
    S.coinStreakTimer = COIN_COMBO_WINDOW_SEC;
    const streak = S.coinStreak;
    const semi = COIN_COMBO_SEMITONES[Math.min(COIN_COMBO_SEMITONES.length - 1, streak - 1)];
    const pitch = Math.pow(2, semi / 12);
    const comboColor =
      streak >= 4 ? "#7A5FA8" : streak === 3 ? "#C7644E" : streak === 2 ? "#D98A1C" : "#C68D2C";

    api.burst(nx + 0.5, ny + 0.5, streak >= 2 ? comboColor : "#DFAA44");
    if (soundDelayMs > 0) {
      S.coinSfxTimers = S.coinSfxTimers || [];
      const tid = setTimeout(() => {
        S.coinSfxTimers = (S.coinSfxTimers || []).filter(id => id !== tid);
        if (
          !S.paused &&
          !S.finished &&
          S.canvas?.id !== "lensCanvas" &&
          global.SketchModes?.[S.mode]?.isDiscreteMaze
        ) {
          global.SketchSFX?.play("coin", { pitch });
        }
      }, soundDelayMs);
      S.coinSfxTimers.push(tid);
    } else {
      global.SketchSFX?.play("coin", { pitch });
    }

    const allCoinsJustGot = S.coinsTotal >= 2 && S.coinsGot === S.coinsTotal;
    const comboSuffix = streak >= 2 ? ` · ${streak}x!` : "";
    const popScale = streak >= 3 ? 1.18 : streak === 2 ? 1.1 : 1;

    if (S.mode === "rush") {
      S.rushBonusSec += 3;
      S.rushRemaining = Math.max(
        0,
        S.rushLimitSec + S.rushBonusSec - (Date.now() - S.startTs) / 1000
      );
      S.rushFlash = { text: "+3s!", color: "#5B9B7E", life: 0.9 };
      api.pop(
        nx + 0.5,
        ny + 0.2,
        allCoinsJustGot ? "+3s ALL!" : `+3s${comboSuffix}`,
        streak >= 2 && !allCoinsJustGot ? comboColor : "#5B9B7E",
        allCoinsJustGot ? 1.15 : popScale
      );
      if (allCoinsJustGot) {
        api.burst(nx + 0.5, ny + 0.5, "#5B9B7E");
      }
    } else if (S.mode === "treasure") {
      S.treasureBadgePulse = 1.0;
      api.pop(nx + 0.5, ny + 0.2, `KEY +1${comboSuffix}`, comboColor, popScale);
    } else if (allCoinsJustGot) {
      api.burst(nx + 0.5, ny + 0.5, "#5B9B7E");
      api.pop(
        nx + 0.5,
        ny + 0.15,
        streak >= 2 ? `ALL COINS! ${streak}x!` : "ALL COINS!",
        "#5B9B7E",
        1.16
      );
    } else {
      api.pop(nx + 0.5, ny + 0.2, streak >= 2 ? `+1 · ${streak}x!` : "+1", comboColor, popScale);
    }

    if (S.mode === "treasure" && S.coinsGot === S.coinsTotal) {
      S.unlockWave = 1.0;
      S.unlockOrb = {
        fromX: nx + 0.5,
        fromY: ny + 0.5,
        toX: S.finishPos.x + 0.5,
        toY: S.finishPos.y + 0.5,
        t: 0,
        dur: 0.48
      };
      api.burst(S.finishPos.x + 0.5, S.finishPos.y + 0.5, "#5B9B7E");
      api.pop(S.finishPos.x + 0.5, S.finishPos.y + 0.15, "GATE UNLOCKED!", "#5B9B7E", 1.15);
      if (S.unlockSfxTimer) clearTimeout(S.unlockSfxTimer);
      const unlockDelay = soundDelayMs + 95;
      S.unlockSfxTimer = setTimeout(() => {
        S.unlockSfxTimer = null;
        if (!S.finished && !S.paused && S.canvas?.id !== "lensCanvas" && S.mode === "treasure") {
          global.SketchSFX?.play("boost", { pitch: 1.18 });
        }
      }, unlockDelay);
    }
    return true;
  }

  function checkFinishTile(S, api) {
    if (S.player.x !== S.finishPos.x || S.player.y !== S.finishPos.y) return false;
    if (api.isGoalLocked()) {
      S.lockShake = 0.36;
      const rem = Math.max(1, S.coinsTotal - S.coinsGot);
      const itemLabel = rem === 1 ? "key" : "keys";
      api.pop(
        S.finishPos.x + 0.5,
        S.finishPos.y + 0.15,
        `Need ${rem} ${itemLabel}!`,
        "#CE6B58"
      );
      global.SketchSFX?.play("click", { volume: 0.65 });
      return false;
    }
    api.burst(S.player.x + 0.5, S.player.y + 0.5, "#5B9B7E");
    api.triggerWin();
    return true;
  }

  function getEffectiveDashDir(S, api) {
    let aimedFromHeld = false;
    let dx = S.player.faceX || 0;
    let dy = S.player.faceY || 0;
    const heldOrder = Array.isArray(S.heldOrder) ? S.heldOrder : [];
    for (let i = heldOrder.length - 1; i >= 0; i--) {
      const dirName = heldOrder[i];
      const vec = S.held?.[dirName] && DIR_VECTORS[dirName];
      if (vec && !api.isWallAt(S.player.x + vec[0], S.player.y + vec[1])) {
        dx = vec[0];
        dy = vec[1];
        aimedFromHeld = true;
        break;
      }
    }
    if (!aimedFromHeld) {
      const heldDirs = [
        [S.held?.right, 1, 0],
        [S.held?.left, -1, 0],
        [S.held?.down, 0, 1],
        [S.held?.up, 0, -1]
      ];
      for (const [isDown, hdx, hdy] of heldDirs) {
        if (isDown && !api.isWallAt(S.player.x + hdx, S.player.y + hdy)) {
          dx = hdx;
          dy = hdy;
          aimedFromHeld = true;
          break;
        }
      }
    }
    if (dx === 0 && dy === 0) {
      dx = 1;
      dy = 0;
    }
    let cornerAssisted = false;
    if (!aimedFromHeld && api.isWallAt(S.player.x + dx, S.player.y + dy)) {
      const perps = [
        [-dy, dx],
        [dy, -dx]
      ].filter(([px, py]) => !api.isWallAt(S.player.x + px, S.player.y + py));
      if (perps.length === 1) {
        dx = perps[0][0];
        dy = perps[0][1];
        cornerAssisted = true;
      } else if (perps.length === 0 && !api.isWallAt(S.player.x - dx, S.player.y - dy)) {
        dx = -dx;
        dy = -dy;
        cornerAssisted = true;
      }
    }
    return { dx, dy, aimedFromHeld, cornerAssisted };
  }

  function performDash(S, api) {
    if (S.finished || S.paused || !S.playGrid.length) return;
    if (S.player.dashCooldown > 0) {
      const now = performance.now();
      if (now - (S.player.lastDashCdPopTs || 0) >= 420) {
        S.player.lastDashCdPopTs = now;
        api.pop(
          S.player.x + 0.5,
          S.player.y + 0.08,
          `DASH ${Math.ceil(S.player.dashCooldown)}s`,
          "#5B3EB8"
        );
        global.SketchSFX?.play("click", { volume: 0.5 });
      }
      return;
    }

    const { dx, dy, aimedFromHeld, cornerAssisted } = getEffectiveDashDir(S, api);
    if (aimedFromHeld || cornerAssisted) {
      S.player.faceX = dx;
      S.player.faceY = dy;
    }

    const rows = S.playGrid.length;
    const cols = S.playGrid[0].length;
    const startX = S.player.x;
    const startY = S.player.y;
    const trail = [{ x: startX, y: startY, alpha: 0.78, faceX: dx, faceY: dy }];
    let moved = 0;
    let coinsThisDash = 0;
    let leapedFoePos = null;

    for (let stepIdx = 0; stepIdx < 2; stepIdx++) {
      const nx = S.player.x + dx;
      const ny = S.player.y + dy;
      if (ny < 0 || ny >= rows || nx < 0 || nx >= cols) break;
      if (S.playGrid[ny][nx] === "#") break;

      if (stepIdx === 0) {
        wakeFromFirstMove(S);
      }

      if (stepIdx === 0 && S.foes.some(f => f.x === nx && f.y === ny)) {
        leapedFoePos = { x: nx, y: ny };
      }

      S.player.x = nx;
      S.player.y = ny;
      if (S.player.warpedOntoKey && `${nx},${ny}` !== S.player.warpedOntoKey) {
        S.player.warpedOntoKey = null;
      }
      moved++;
      trail.push({ x: nx, y: ny, alpha: stepIdx === 0 ? 0.58 : 0.36, faceX: dx, faceY: dy });
      if (collectTileCoin(S, api, nx, ny, coinsThisDash * 75)) {
        coinsThisDash++;
      }

      // Stop right on unlocked goal so player doesn't overshoot it
      if (nx === S.finishPos.x && ny === S.finishPos.y && !api.isGoalLocked()) {
        break;
      }
    }

    if (moved === 0) {
      S.player.bumpX = dx * 0.14;
      S.player.bumpY = dy * 0.14;
      api.pop(S.player.x + 0.5, S.player.y + 0.15, "Blocked!", "#8A82A6");
      global.SketchSFX?.play("click", { volume: 0.5 });
      return;
    }

    S.player.glideFromX = startX;
    S.player.glideFromY = startY;
    S.player.glideT = 0;
    S.player.glideDur = DASH_GLIDE_SEC;
    S.player.hop = 1;
    S.player.turnBuffer = null;
    S.player.walkCycle = (S.player.walkCycle || 0) + moved;
    S.player.dashCooldown = DASH_COOLDOWN_SEC;
    S.player.lastActionReady = false;
    S.player.dashTrail.push(...trail);
    S.player.dashRibbon = {
      fromX: startX + 0.5,
      fromY: startY + 0.5,
      toX: S.player.x + 0.5,
      toY: S.player.y + 0.5,
      alpha: 0.76
    };

    const landedOnFoeBeforeWarp =
      (S.player.invulnTimer || 0) <= 0 &&
      S.foes.some(f => f.x === S.player.x && f.y === S.player.y);
    const cleanLeap = moved === 2 && Boolean(leapedFoePos) && !landedOnFoeBeforeWarp;
    api.burst(S.player.x + 0.5, S.player.y + 0.5, cleanLeap ? "#DFAA44" : "#8368AE");
    if (cleanLeap) {
      S.player.invulnTimer = Math.max(S.player.invulnTimer || 0, 0.55);
      api.burst(leapedFoePos.x + 0.5, leapedFoePos.y + 0.5, "#DFAA44");
      api.pop(
        S.player.x + 0.5,
        coinsThisDash > 0 ? S.player.y + 0.65 : S.player.y + 0.15,
        "LEAP!",
        "#D98A1C",
        1.15
      );
      global.SketchSFX?.play("dash", { pitch: 1.18 });
    } else {
      api.pop(
        S.player.x + 0.5,
        coinsThisDash > 0 ? S.player.y + 0.65 : S.player.y + 0.15,
        "DASH!",
        "#7A5FA8"
      );
      global.SketchSFX?.play("dash");
    }

    const warped = checkPortalWarp(S, api);

    // Check win first if we landed on unlocked goal
    if (checkFinishTile(S, api)) return;

    const landedOnFoe =
      (S.player.invulnTimer || 0) <= 0 &&
      S.foes.some(f => f.x === S.player.x && f.y === S.player.y);
    if (landedOnFoe) {
      api.triggerDeath(true);
      return;
    }

    if (!warped && S.mode === "chase" && (S.chaseGrace || 0) <= 0) {
      refreshChaseRadar(S);
    }

    api.emitHud();
  }

  // ============================================================================
  // Procedural 2.5D Pickups, Gates, Portals, Actors & Crisp Vector HUD Icons
  // ============================================================================

  function drawGoldCoin25D(ctx, api, cx, cy, py, tile, x, y, animTs, colors) {
    const bobPhase = Math.sin(animTs / 240 + x * 0.85 + y * 0.4);
    const bob = bobPhase * 2.2;
    const shadowScale = 1 - bobPhase * 0.12;
    api.drawGroundShadow?.(
      cx + 1,
      py + tile * 0.8,
      tile * 0.22 * shadowScale,
      tile * 0.08 * shadowScale,
      colors.isDarkFloor ? 0.35 : 0.18
    );

    const drawY = cy - 1.5 + bob;
    const r = tile * 0.27;
    const rawCos = Math.cos(animTs / 300 + x * 0.78 + y * 0.34);
    const faceScale = Math.max(0.2, Math.abs(rawCos));
    const edgeDir = rawCos >= 0 ? 1 : -1;
    const edgeShift = (1 - faceScale) * r * 0.4 * edgeDir;

    ctx.save();
    ctx.translate(cx, drawY);

    // Soft golden ambient glow
    ctx.fillStyle = colors.isDarkFloor
      ? "rgba(245, 190, 66, 0.22)"
      : "rgba(235, 176, 56, 0.17)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.24, 0, Math.PI * 2);
    ctx.fill();

    // 3D extruded metallic bronze rim band behind coin face
    if (Math.abs(edgeShift) > 0.35) {
      ctx.save();
      ctx.translate(edgeShift, 0.6);
      ctx.scale(faceScale, 1);
      ctx.fillStyle = "#9E6B18";
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Scaled front 2.5D gold coin face
    ctx.save();
    ctx.scale(faceScale, 1);

    const faceGrad = ctx.createLinearGradient(-r, -r, r, r);
    faceGrad.addColorStop(0, "#FFF7C7");
    faceGrad.addColorStop(0.48, "#F5BE42");
    faceGrad.addColorStop(1, "#D6901C");
    ctx.fillStyle = faceGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#A46B12";
    ctx.lineWidth = Math.max(1.2, tile * 0.035);
    ctx.stroke();

    // Recessed inner bevel ring
    ctx.strokeStyle = "rgba(255, 250, 224, 0.78)";
    ctx.lineWidth = Math.max(1, tile * 0.026);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.74, 0, Math.PI * 2);
    ctx.stroke();

    // Embossed 4-point diamond star emblem
    traceStarPath(ctx, 0.4, 0.7, 4, r * 0.48, r * 0.19, -Math.PI / 2);
    ctx.fillStyle = "#B87714";
    ctx.fill();

    traceStarPath(ctx, 0, 0, 4, r * 0.46, r * 0.18, -Math.PI / 2);
    ctx.fillStyle = "#FFFDF0";
    ctx.fill();

    // Diagonal glossy specular slash
    ctx.fillStyle = "rgba(255, 255, 255, 0.46)";
    ctx.beginPath();
    ctx.ellipse(-r * 0.28, -r * 0.3, r * 0.32, r * 0.14, -0.65, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();

    // Twinkling specular spark outside horizontal squash
    const sparkAlpha = Math.max(0, Math.sin(animTs / 220 + x * 1.4 + y) * 0.85);
    if (sparkAlpha > 0.15 && faceScale > 0.5) {
      ctx.globalAlpha = sparkAlpha;
      ctx.fillStyle = "#FFFFFF";
      traceStarPath(ctx, -r * 0.56, -r * 0.52, 4, Math.max(2.2, tile * 0.085), Math.max(0.9, tile * 0.03), 0);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawOrnateBrassKey25D(ctx, api, cx, cy, py, tile, x, y, animTs, colors, isFinalKey) {
    const bobPhase = Math.sin(animTs / 240 + x * 0.9);
    const bob = bobPhase * 2.4;
    const sScale = 1 - bobPhase * 0.12;
    api.drawGroundShadow?.(
      cx + 1,
      py + tile * 0.8,
      tile * 0.24 * sScale,
      tile * 0.085 * sScale,
      colors.isDarkFloor ? 0.35 : 0.19
    );

    const drawY = cy - 1.5 + bob;
    if (isFinalKey) {
      const beacon = 1 + Math.sin(animTs / 170) * 0.14;
      ctx.save();
      ctx.strokeStyle = "rgba(229, 174, 58, 0.68)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, drawY, tile * 0.39 * beacon, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const r = tile * 0.31;
    const tilt = -0.49 + Math.sin(animTs / 390 + x) * 0.06;

    ctx.save();
    ctx.translate(cx, drawY);

    // Warm golden aura
    ctx.fillStyle = "rgba(246, 185, 42, 0.22)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.16, 0, Math.PI * 2);
    ctx.fill();

    ctx.rotate(tilt);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    const drawKeySilhouette = (ox, oy, isShadow) => {
      // Ornate royal trefoil bow
      const bowX = -r * 0.38 + ox;
      const bowY = oy;
      ctx.beginPath();
      ctx.arc(bowX, bowY, r * 0.35, 0, Math.PI * 2);
      ctx.arc(bowX - r * 0.18, bowY, r * 0.19, 0, Math.PI * 2);
      ctx.arc(bowX, bowY - r * 0.19, r * 0.17, 0, Math.PI * 2);
      ctx.arc(bowX, bowY + r * 0.19, r * 0.17, 0, Math.PI * 2);
      ctx.fill();
      if (!isShadow) ctx.stroke();

      // Collar + fluted shaft
      const shaftH = Math.max(2.6, r * 0.24);
      roundRectPath(ctx, -r * 0.06 + ox, -shaftH / 2 + oy, r * 0.88, shaftH, shaftH * 0.45);
      ctx.fill();
      if (!isShadow) ctx.stroke();

      // Decorative collar ring
      roundRectPath(ctx, -r * 0.05 + ox, -r * 0.22 + oy, r * 0.14, r * 0.44, r * 0.06);
      ctx.fill();
      if (!isShadow) ctx.stroke();

      // Stepped double-bit ward teeth
      roundRectPath(ctx, r * 0.34 + ox, oy, r * 0.15, r * 0.36, r * 0.04);
      ctx.fill();
      if (!isShadow) ctx.stroke();

      roundRectPath(ctx, r * 0.58 + ox, oy, r * 0.17, r * 0.28, r * 0.04);
      ctx.fill();
      if (!isShadow) ctx.stroke();
    };

    // 1. Extruded 2.5D dark-bronze shadow layer
    ctx.fillStyle = "#82520D";
    drawKeySilhouette(1.2, 1.8, true);

    // 2. Sunlit sculpted brass layer
    const brassGrad = ctx.createLinearGradient(-r * 0.7, -r * 0.4, r * 0.8, r * 0.4);
    brassGrad.addColorStop(0, "#FFF5BD");
    brassGrad.addColorStop(0.5, "#F4B830");
    brassGrad.addColorStop(1, "#C98214");
    ctx.fillStyle = brassGrad;
    ctx.strokeStyle = "#8C580E";
    ctx.lineWidth = Math.max(1.1, tile * 0.032);
    drawKeySilhouette(0, 0, false);

    // Bow center cutout
    ctx.fillStyle = colors.isDarkFloor ? "#2A2340" : "#FFF8E6";
    ctx.strokeStyle = "#A36A14";
    ctx.lineWidth = Math.max(1, tile * 0.025);
    ctx.beginPath();
    ctx.arc(-r * 0.38, 0, r * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Crisp metallic white specular glint along top shaft & bow
    ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
    ctx.lineWidth = Math.max(1.1, tile * 0.028);
    ctx.beginPath();
    ctx.moveTo(r * 0.1, -r * 0.05);
    ctx.lineTo(r * 0.72, -r * 0.05);
    ctx.stroke();

    ctx.restore();
  }

  function drawVaultGate25D(ctx, api, cx, cy, px, py, tile, remaining, animTs, colors, locked, shakeAmt) {
    api.drawGroundShadow?.(
      cx + 1,
      py + tile * 0.82,
      tile * 0.31,
      tile * 0.095,
      colors.isDarkFloor ? 0.36 : 0.21
    );

    if (locked) {
      const pulse = 1 + Math.sin(animTs / 250) * 0.05;
      const rattle = shakeAmt > 0 ? Math.sin(performance.now() / 22) * tile * 0.09 * shakeAmt : 0;

      ctx.save();
      if (rattle) ctx.translate(rattle, 0);

      // Locked warning aura
      ctx.fillStyle = "rgba(224, 100, 72, 0.13)";
      ctx.beginPath();
      ctx.arc(cx, cy, tile * 0.42 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(224, 100, 72, 0.58)";
      ctx.lineWidth = 1.9;
      ctx.setLineDash([4, 3]);
      ctx.stroke();
      ctx.setLineDash([]);

      // 2.5D Stone/Iron Vault Arch Pillars & Keystone Lintel
      const archW = tile * 0.68;
      const archH = tile * 0.66;
      const ax = cx - archW / 2;
      const ay = cy - archH * 0.48;
      const pillarW = tile * 0.14;

      // Extruded dark stone base
      ctx.fillStyle = "#3B3054";
      roundRectPath(ctx, ax + 1.2, ay + 1.8, pillarW, archH, 3);
      ctx.fill();
      roundRectPath(ctx, ax + archW - pillarW + 1.2, ay + 1.8, pillarW, archH, 3);
      ctx.fill();
      roundRectPath(ctx, ax - 1 + 1.2, ay - tile * 0.04 + 1.8, archW + 2, tile * 0.15, 4);
      ctx.fill();

      // Sunlit stone pillars & top lintel
      const stoneGrad = ctx.createLinearGradient(ax, ay, ax + archW, ay + archH);
      stoneGrad.addColorStop(0, "#7E6FA3");
      stoneGrad.addColorStop(1, "#524473");
      ctx.fillStyle = stoneGrad;
      roundRectPath(ctx, ax, ay, pillarW, archH, 3);
      ctx.fill();
      roundRectPath(ctx, ax + archW - pillarW, ay, pillarW, archH, 3);
      ctx.fill();
      roundRectPath(ctx, ax - 1, ay - tile * 0.04, archW + 2, tile * 0.15, 4);
      ctx.fill();

      // Twin horizontal iron security bars
      ctx.fillStyle = "#362C4D";
      ctx.fillRect(ax + pillarW - 1, cy - tile * 0.08, archW - pillarW * 2 + 2, Math.max(2.5, tile * 0.065));
      ctx.fillRect(ax + pillarW - 1, cy + tile * 0.09, archW - pillarW * 2 + 2, Math.max(2.5, tile * 0.065));
      ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
      ctx.fillRect(ax + pillarW, cy - tile * 0.08, archW - pillarW * 2, 1.2);
      ctx.fillRect(ax + pillarW, cy + tile * 0.09, archW - pillarW * 2, 1.2);

      // Heavy 2.5D Padlock Shackle
      ctx.strokeStyle = "#3D3157";
      ctx.lineWidth = Math.max(2.8, tile * 0.082);
      ctx.beginPath();
      ctx.arc(cx, cy - tile * 0.07, tile * 0.125, Math.PI, 0);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
      ctx.lineWidth = Math.max(1, tile * 0.025);
      ctx.beginPath();
      ctx.arc(cx, cy - tile * 0.07, tile * 0.125, Math.PI * 1.12, Math.PI * 1.65);
      ctx.stroke();

      // Beveled 2.5D Coral-Brass Padlock Body
      const bw = tile * 0.38;
      const bh = tile * 0.29;
      ctx.fillStyle = "#8F382A";
      roundRectPath(ctx, cx - bw / 2 + 1, cy - tile * 0.06 + 1.8, bw, bh, 5);
      ctx.fill();

      const lockGrad = ctx.createLinearGradient(cx - bw / 2, cy - tile * 0.06, cx + bw / 2, cy + bh);
      lockGrad.addColorStop(0, "#EE7E68");
      lockGrad.addColorStop(0.55, "#D6634F");
      lockGrad.addColorStop(1, "#B24635");
      ctx.fillStyle = lockGrad;
      roundRectPath(ctx, cx - bw / 2, cy - tile * 0.06, bw, bh, 5);
      ctx.fill();
      ctx.strokeStyle = "#8F382A";
      ctx.lineWidth = 1.3;
      ctx.stroke();

      // Glowing cream keyhole
      ctx.fillStyle = "#FFF7E8";
      ctx.beginPath();
      ctx.arc(cx, cy + tile * 0.05, tile * 0.044, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(cx - tile * 0.019, cy + tile * 0.06, tile * 0.038, tile * 0.085);

      // Remaining keys count badge
      if (remaining > 0) {
        const label = `${remaining}`;
        const fontSize = Math.max(9.5, Math.round(tile * 0.23));
        const badgeW = Math.max(label.length > 1 ? 18 : 14, tile * (label.length > 1 ? 0.42 : 0.34));
        const badgeH = Math.max(13.5, tile * 0.32);
        const bx = Math.min(cx + tile * 0.46 - badgeW, cx + tile * 0.12);
        const by = Math.max(cy - tile * 0.46, cy - tile * 0.42);
        ctx.fillStyle = "#2E1A5E";
        roundRectPath(ctx, bx, by, badgeW, badgeH, Math.min(6, badgeH * 0.45));
        ctx.fill();
        ctx.fillStyle = "#FFD56B";
        ctx.font = `800 ${fontSize}px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, bx + badgeW / 2, by + badgeH / 2 + 0.5);
      }

      ctx.restore();
      return;
    }

    // Unlocked Vault Gate: swung-open doors framing a radiant emerald-gold treasure portal arch
    const pulse = 1 + Math.sin(animTs / 210) * 0.08;
    ctx.save();

    ctx.fillStyle = colors.isDarkFloor ? "rgba(75, 175, 132, 0.26)" : "rgba(91, 155, 126, 0.2)";
    ctx.beginPath();
    ctx.arc(cx, cy, tile * 0.43 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(75, 175, 132, 0.72)";
    ctx.lineWidth = 2;
    ctx.stroke();

    const archW = tile * 0.58;
    const archH = tile * 0.62;
    const ax = cx - archW / 2;
    const ay = cy - archH * 0.48;

    // Swung-open vault door wings on left & right
    ctx.fillStyle = "#3E6B58";
    ctx.beginPath();
    ctx.moveTo(ax, ay + tile * 0.08);
    ctx.lineTo(ax - tile * 0.12, ay + tile * 0.15);
    ctx.lineTo(ax - tile * 0.12, ay + archH - tile * 0.04);
    ctx.lineTo(ax, ay + archH);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(ax + archW, ay + tile * 0.08);
    ctx.lineTo(ax + archW + tile * 0.12, ay + tile * 0.15);
    ctx.lineTo(ax + archW + tile * 0.12, ay + archH - tile * 0.04);
    ctx.lineTo(ax + archW, ay + archH);
    ctx.closePath();
    ctx.fill();

    // Glowing emerald-gold portal interior
    const portalGrad = ctx.createLinearGradient(cx, ay, cx, ay + archH);
    portalGrad.addColorStop(0, "#FEF3C7");
    portalGrad.addColorStop(0.45, "#6EE7B7");
    portalGrad.addColorStop(1, "#10B981");
    ctx.fillStyle = portalGrad;
    roundRectPath(ctx, ax + tile * 0.07, ay + tile * 0.06, archW - tile * 0.14, archH - tile * 0.06, tile * 0.2);
    ctx.fill();

    // Sunlit stone arch frame
    ctx.strokeStyle = "#2E6F54";
    ctx.lineWidth = Math.max(2.6, tile * 0.08);
    roundRectPath(ctx, ax + tile * 0.05, ay + tile * 0.04, archW - tile * 0.1, archH - tile * 0.04, tile * 0.22);
    ctx.stroke();

    // Floating 2.5D golden star emblem inside open vault + orbiting sparkles
    const starBob = Math.sin(animTs / 240) * (tile * 0.03);
    traceStarPath(ctx, cx, cy + starBob, 5, tile * 0.16, tile * 0.07, -Math.PI / 2);
    ctx.fillStyle = "#FFE074";
    ctx.fill();
    ctx.strokeStyle = "#B87714";
    ctx.lineWidth = 1.1;
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const ang = animTs / 420 + (i * Math.PI * 2) / 3;
      const sx = cx + Math.cos(ang) * tile * 0.34;
      const sy = cy + Math.sin(ang) * tile * 0.26;
      ctx.fillStyle = i % 2 === 0 ? "#FFFBEB" : "#FCD34D";
      traceStarPath(ctx, sx, sy, 4, Math.max(2, tile * 0.065), Math.max(0.8, tile * 0.025), 0);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawChronoHourglass25D(ctx, api, cx, cy, py, tile, x, y, animTs, colors, urgentRush, coveredByFoe) {
    const bobPhase = Math.sin(animTs / 220 + x);
    const bob = bobPhase * 2.0;
    const sScale = 1 - bobPhase * 0.12;
    api.drawGroundShadow?.(
      cx + 1,
      py + tile * 0.8,
      tile * 0.21 * sScale,
      tile * 0.075 * sScale,
      colors.isDarkFloor ? 0.33 : 0.18
    );

    const compactTile = tile < 34;
    const hgY = cy + bob + (compactTile ? 2.8 : 0.5);

    if (urgentRush) {
      const beacon = 1 + Math.sin(animTs / 150 + x) * 0.15;
      ctx.save();
      ctx.strokeStyle = "rgba(52, 180, 132, 0.65)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, hgY, tile * 0.36 * beacon, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    const hw = tile * (compactTile ? 0.2 : 0.23);
    const hh = tile * (compactTile ? 0.23 : 0.27);

    ctx.save();
    ctx.translate(cx, hgY);

    // Chrono emerald-mint aura
    ctx.fillStyle = "rgba(75, 185, 142, 0.19)";
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(hw, hh) * 1.32, 0, Math.PI * 2);
    ctx.fill();

    // Twin brass side struts
    ctx.strokeStyle = "#B87B1B";
    ctx.lineWidth = Math.max(1.2, tile * 0.032);
    ctx.beginPath();
    ctx.moveTo(-hw * 0.86, -hh);
    ctx.lineTo(-hw * 0.86, hh);
    ctx.moveTo(hw * 0.86, -hh);
    ctx.lineTo(hw * 0.86, hh);
    ctx.stroke();

    // Curved twin glass bulbs
    ctx.fillStyle = "rgba(230, 253, 246, 0.85)";
    ctx.strokeStyle = "#3A8873";
    ctx.lineWidth = Math.max(1.2, tile * 0.034);
    ctx.beginPath();
    ctx.moveTo(-hw * 0.72, -hh * 0.86);
    ctx.bezierCurveTo(-hw * 0.75, -hh * 0.2, -hw * 0.14, -hh * 0.08, -hw * 0.1, 0);
    ctx.bezierCurveTo(-hw * 0.14, hh * 0.08, -hw * 0.75, hh * 0.2, -hw * 0.72, hh * 0.86);
    ctx.lineTo(hw * 0.72, hh * 0.86);
    ctx.bezierCurveTo(hw * 0.75, hh * 0.2, hw * 0.14, hh * 0.08, hw * 0.1, 0);
    ctx.bezierCurveTo(hw * 0.14, -hh * 0.08, hw * 0.75, -hh * 0.2, hw * 0.72, -hh * 0.86);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing chrono sand (upper chamber + trickling stream + lower mound)
    const sandGrad = ctx.createLinearGradient(0, -hh * 0.6, 0, hh * 0.8);
    sandGrad.addColorStop(0, "#FCD34D");
    sandGrad.addColorStop(0.5, "#34D399");
    sandGrad.addColorStop(1, "#10B981");
    ctx.fillStyle = sandGrad;

    // Upper sand pool
    ctx.beginPath();
    ctx.moveTo(-hw * 0.5, -hh * 0.45);
    ctx.lineTo(hw * 0.5, -hh * 0.45);
    ctx.lineTo(0, -hh * 0.04);
    ctx.closePath();
    ctx.fill();

    // Lower sand mound
    ctx.beginPath();
    ctx.moveTo(-hw * 0.56, hh * 0.8);
    ctx.quadraticCurveTo(0, hh * 0.3, hw * 0.56, hh * 0.8);
    ctx.closePath();
    ctx.fill();

    // Trickling center stream
    const streamPulse = 0.55 + 0.45 * Math.sin(animTs / 110 + x);
    ctx.strokeStyle = `rgba(52, 211, 153, ${streamPulse.toFixed(2)})`;
    ctx.lineWidth = Math.max(1.2, tile * 0.03);
    ctx.beginPath();
    ctx.moveTo(0, -hh * 0.05);
    ctx.lineTo(0, hh * 0.52);
    ctx.stroke();

    // 2.5D Extruded Brass End-Caps
    const capH = Math.max(2.6, tile * 0.075);
    ctx.fillStyle = "#8C580E";
    roundRectPath(ctx, -hw + 0.8, -hh - capH * 0.4 + 1.2, hw * 2, capH, capH * 0.45);
    ctx.fill();
    roundRectPath(ctx, -hw + 0.8, hh - capH * 0.6 + 1.2, hw * 2, capH, capH * 0.45);
    ctx.fill();

    const capGrad = ctx.createLinearGradient(-hw, 0, hw, 0);
    capGrad.addColorStop(0, "#FFF2B2");
    capGrad.addColorStop(0.5, "#F2B632");
    capGrad.addColorStop(1, "#C47E14");
    ctx.fillStyle = capGrad;
    roundRectPath(ctx, -hw, -hh - capH * 0.4, hw * 2, capH, capH * 0.45);
    ctx.fill();
    roundRectPath(ctx, -hw, hh - capH * 0.6, hw * 2, capH, capH * 0.45);
    ctx.fill();

    // Glass highlight arc
    ctx.strokeStyle = "rgba(255, 255, 255, 0.78)";
    ctx.lineWidth = Math.max(1, tile * 0.025);
    ctx.beginPath();
    ctx.moveTo(-hw * 0.48, -hh * 0.68);
    ctx.quadraticCurveTo(-hw * 0.5, -hh * 0.3, -hw * 0.18, -hh * 0.14);
    ctx.stroke();

    ctx.restore();

    // Crisp +3s hint tag
    if (!coveredByFoe) {
      const tagY = py + Math.max(5.5, tile * (compactTile ? 0.18 : 0.15));
      ctx.save();
      ctx.font = `800 ${Math.max(8, Math.round(tile * 0.2))}px ${UI_FONT}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineWidth = 2.8;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.95)";
      ctx.strokeText("+3s", cx, tagY);
      ctx.fillStyle = "#1F7A54";
      ctx.fillText("+3s", cx, tagY);
      ctx.restore();
    }
  }

  function drawMazeFinishBeacon25D(ctx, api, cx, cy, px, py, tile, animTs, colors, showThreeStarCrown) {
    const wallRadius = Math.max(5, Math.round(tile * 0.2));
    const pulse = 1 + Math.sin(animTs / 260) * 0.07;

    ctx.save();

    // Soft sage finish pad
    ctx.fillStyle = colors.isDarkFloor
      ? "rgba(91, 155, 126, 0.28)"
      : "rgba(218, 240, 231, 0.84)";
    roundRectPath(ctx, px + 3, py + 3, tile - 6, tile - 6, Math.max(5, wallRadius - 1));
    ctx.fill();

    ctx.strokeStyle = colors.isDarkFloor
      ? "rgba(130, 204, 170, 0.52)"
      : "rgba(91, 155, 126, 0.52)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, tile * 0.35 * pulse, 0, Math.PI * 2);
    ctx.stroke();

    api.drawGroundShadow?.(
      cx + 1,
      py + tile * 0.79,
      tile * 0.23,
      tile * 0.08,
      colors.isDarkFloor ? 0.34 : 0.17
    );

    const bob = Math.sin(animTs / 340) * 1.4;
    const wave = Math.sin(animTs / 210) * (tile * 0.042);
    const poleX = cx - tile * 0.14;
    const baseY = cy + tile * 0.24;
    const topY = cy - tile * 0.28 + bob;
    const flagW = tile * 0.36;
    const flagH = tile * 0.23;

    // 2.5D glowing emerald-stone pedestal
    ctx.fillStyle = colors.isDarkFloor ? "#356B56" : "#447D66";
    ctx.beginPath();
    ctx.ellipse(cx, baseY + 2.2, tile * 0.22, tile * 0.082, 0, 0, Math.PI * 2);
    ctx.fill();

    const pedGrad = ctx.createLinearGradient(cx - tile * 0.2, baseY - 2, cx + tile * 0.2, baseY + 2);
    pedGrad.addColorStop(0, "#86DFB9");
    pedGrad.addColorStop(1, "#529E80");
    ctx.fillStyle = pedGrad;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, tile * 0.2, tile * 0.072, 0, 0, Math.PI * 2);
    ctx.fill();

    // Waving 2x3 checkered vector pennant
    const fCols = 3;
    const fRows = 2;
    const cw = flagW / fCols;
    const ch = flagH / fRows;
    for (let r = 0; r < fRows; r++) {
      for (let c = 0; c < fCols; c++) {
        const x0 = poleX + c * cw;
        const x1 = x0 + cw;
        const yOff0 = (c / fCols) * wave;
        const yOff1 = ((c + 1) / fCols) * wave;
        const y0 = topY + 2 + r * ch;
        ctx.fillStyle = (r + c) % 2 === 0 ? "#2B2240" : "#FFFFFF";
        ctx.beginPath();
        ctx.moveTo(x0, y0 + yOff0);
        ctx.lineTo(x1, y0 + yOff1);
        ctx.lineTo(x1, y0 + ch + yOff1);
        ctx.lineTo(x0, y0 + ch + yOff0);
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.strokeStyle = "rgba(43, 34, 64, 0.58)";
    ctx.lineWidth = Math.max(1, tile * 0.028);
    ctx.beginPath();
    ctx.moveTo(poleX, topY + 2);
    ctx.lineTo(poleX + flagW, topY + 2 + wave);
    ctx.lineTo(poleX + flagW, topY + 2 + flagH + wave);
    ctx.lineTo(poleX, topY + 2 + flagH);
    ctx.closePath();
    ctx.stroke();

    // Gleaming flagpole mast + golden finial orb
    ctx.lineCap = "round";
    ctx.strokeStyle = colors.isDarkFloor ? "#F4EFE6" : "#433660";
    ctx.lineWidth = Math.max(2, tile * 0.056);
    ctx.beginPath();
    ctx.moveTo(poleX, baseY - 1);
    ctx.lineTo(poleX, topY);
    ctx.stroke();

    ctx.fillStyle = "#FFE074";
    ctx.strokeStyle = "#9C650E";
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(poleX, topY - 1, Math.max(2.3, tile * 0.068), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Quest all-coins golden 3-star vector crown over Finish F
    if (showThreeStarCrown) {
      const crownPulse = 1 + Math.sin(animTs / 220) * 0.08;
      ctx.strokeStyle = "rgba(229, 174, 58, 0.85)";
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(cx, cy, tile * 0.44 * crownPulse, 0, Math.PI * 2);
      ctx.stroke();

      const sx = cx + tile * 0.28;
      const sy = cy - tile * 0.28 + Math.sin(animTs / 250) * 1.5;
      const sr = Math.max(5.5, tile * 0.16);
      traceStarPath(ctx, sx, sy + 1, 5, sr, sr * 0.45, -Math.PI / 2);
      ctx.fillStyle = "#9E6810";
      ctx.fill();

      const starGrad = ctx.createLinearGradient(sx, sy - sr, sx, sy + sr);
      starGrad.addColorStop(0, "#FFF7C2");
      starGrad.addColorStop(0.55, "#F6BD38");
      starGrad.addColorStop(1, "#D68A14");
      traceStarPath(ctx, sx, sy, 5, sr, sr * 0.45, -Math.PI / 2);
      ctx.fillStyle = starGrad;
      ctx.fill();
      ctx.strokeStyle = "#A36910";
      ctx.lineWidth = 1.1;
      ctx.stroke();
    }

    ctx.restore();
  }

  function drawPortalPad25D(ctx, cx, cy, tile, portalId, animTs, flashAmt, colors) {
    const r = tile * 0.37;
    const isA = portalId === "A";
    const primary = isA ? "#38BDF8" : "#C084FC";
    const secondary = isA ? "#818CF8" : "#38BDF8";
    const rot = (animTs / 320) * (isA ? 1 : -1);
    const pulse = 1 + Math.sin(animTs / 230 + (isA ? 0 : 1.6)) * 0.06 + flashAmt * 0.16;

    ctx.save();
    ctx.translate(cx, cy);

    // Recessed floor glow pad
    const glow = ctx.createRadialGradient(0, 0, r * 0.12, 0, 0, r * 1.25 * pulse);
    glow.addColorStop(0, isA ? "rgba(56, 189, 248, 0.42)" : "rgba(192, 132, 252, 0.42)");
    glow.addColorStop(0.6, "rgba(124, 92, 191, 0.18)");
    glow.addColorStop(1, "rgba(124, 92, 191, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.25 * pulse, 0, Math.PI * 2);
    ctx.fill();

    // 2.5D extruded dark rune ring base
    ctx.fillStyle = colors.isDarkFloor ? "#18142C" : "#2D224A";
    ctx.beginPath();
    ctx.ellipse(0, 1.4, r * 0.96, r * 0.82, 0, 0, Math.PI * 2);
    ctx.fill();

    // Outer metallic cyan-violet ring
    const ringGrad = ctx.createLinearGradient(-r, -r, r, r);
    ringGrad.addColorStop(0, primary);
    ringGrad.addColorStop(1, secondary);
    ctx.strokeStyle = ringGrad;
    ctx.lineWidth = Math.max(2.2, tile * 0.075);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.9, r * 0.76, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Counter-rotating inner vortex arcs
    ctx.save();
    ctx.scale(1, 0.84);
    ctx.lineCap = "round";
    ctx.strokeStyle = "#E0F2FE";
    ctx.lineWidth = Math.max(1.5, tile * 0.048);
    for (let i = 0; i < 2; i++) {
      const a0 = rot + i * Math.PI;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.6, a0, a0 + 1.85);
      ctx.stroke();
    }
    ctx.strokeStyle = isA ? "#DDD6FE" : "#BAE6FD";
    ctx.lineWidth = Math.max(1.2, tile * 0.038);
    for (let i = 0; i < 2; i++) {
      const a1 = -rot * 1.3 + i * Math.PI + 0.7;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.38, a1, a1 + 1.5);
      ctx.stroke();
    }
    ctx.restore();

    // Luminous white-lavender core
    ctx.fillStyle = "#F8FAFC";
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 0.22 * pulse, r * 0.18 * pulse, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp "A" / "B" vector rim badge
    const badgeR = Math.max(5.5, tile * 0.145);
    const bx = r * 0.72;
    const by = -r * 0.62;
    ctx.fillStyle = "#241942";
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(bx, by, badgeR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#FFFFFF";
    ctx.font = `800 ${Math.max(8, Math.round(badgeR * 1.25))}px ${UI_FONT}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(portalId, bx, by + 0.5);

    ctx.restore();
  }

  function drawChaseSightCone(ctx, S, api, f, layout, animTs) {
    const { tile, offX, offY } = layout;
    const fx = offX + (f.vx + 0.5) * tile;
    const fy = offY + (f.vy + 0.5) * tile;
    const sang =
      typeof f.sightAng === "number"
        ? f.sightAng
        : Math.atan2((f.nextY ?? f.y) - f.y, (f.nextX ?? f.x) - f.x);

    const halfSpread = 0.44;
    const rayCount = 9;
    const maxDistTiles = 2.8;
    const stepTiles = 0.12;
    const originGx = f.vx + 0.5;
    const originGy = f.vy + 0.5;

    const points = [];
    let maxReached = 0.4;
    for (let i = 0; i < rayCount; i++) {
      const frac = i / (rayCount - 1) - 0.5;
      const ang = sang + frac * halfSpread * 2;
      const dx = Math.cos(ang);
      const dy = Math.sin(ang);
      let d = 0.2;
      while (d < maxDistTiles) {
        const nextD = Math.min(maxDistTiles, d + stepTiles);
        if (api.isWallAt(originGx + dx * nextD, originGy + dy * nextD)) {
          break;
        }
        d = nextD;
      }
      if (d > maxReached) maxReached = d;
      points.push({
        x: fx + dx * d * tile,
        y: fy + dy * d * tile
      });
    }

    if (maxReached <= 0.32) return;

    const inDanger =
      (S.chaseMinDist ?? 99) <= 2 ||
      hasClearLineOfSight(S.playGrid, f.x, f.y, S.player.x, S.player.y);
    const pulse = 0.92 + Math.sin(animTs / 180) * 0.08;
    const conePx = Math.max(8, maxReached * tile);

    ctx.save();
    const grad = ctx.createRadialGradient(fx, fy, tile * 0.1, fx, fy, conePx);
    if (inDanger) {
      grad.addColorStop(0, `rgba(239, 68, 68, ${(0.38 * pulse).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(239, 68, 68, ${(0.16 * pulse).toFixed(3)})`);
      grad.addColorStop(1, "rgba(239, 68, 68, 0)");
    } else {
      grad.addColorStop(0, `rgba(229, 98, 116, ${(0.26 * pulse).toFixed(3)})`);
      grad.addColorStop(0.65, `rgba(229, 98, 116, ${(0.1 * pulse).toFixed(3)})`);
      grad.addColorStop(1, "rgba(229, 98, 116, 0)");
    }

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    for (const pt of points) {
      ctx.lineTo(pt.x, pt.y);
    }
    ctx.closePath();
    ctx.fill();

    // Subtle crisp outer scan-beam edges
    ctx.strokeStyle = inDanger ? "rgba(239, 68, 68, 0.34)" : "rgba(229, 98, 116, 0.22)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(points[0].x, points[0].y);
    ctx.lineTo(fx, fy);
    ctx.lineTo(points[points.length - 1].x, points[points.length - 1].y);
    ctx.stroke();

    ctx.restore();
  }

  function drawMazeSentinel25D(ctx, fx, fy, tile, f, idx, S, colors, animTs) {
    const r = tile * 0.3;
    const accent = parseHexColor(colors.foeCol) ? colors.foeCol : "#CF6D7E";
    const accentLight = mixColorHex(accent, "#FFFFFF", 0.28, "#E896A4");
    const accentDark = mixColorHex(accent, "#1F0D29", 0.42, "#8C3849");
    const lookAng = typeof f.sightAng === "number" ? f.sightAng : 0;
    const lookX = Math.cos(lookAng) * r * 0.34;
    const lookY = Math.sin(lookAng) * r * 0.24;

    ctx.save();
    ctx.translate(fx, fy);

    // Pulsing anti-gravity hover ring beneath sentinel
    const hoverPulse = 0.88 + Math.sin(animTs / 170 + idx) * 0.12;
    ctx.strokeStyle =
      S.mode === "chase" ? "rgba(239, 68, 68, 0.52)" : "rgba(207, 109, 126, 0.45)";
    ctx.lineWidth = Math.max(1.3, tile * 0.036);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.72, r * 0.72 * hoverPulse, r * 0.24 * hoverPulse, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Side armored winglet fins
    ctx.fillStyle = accentDark;
    ctx.beginPath();
    ctx.ellipse(-r * 0.88, r * 0.06, r * 0.28, r * 0.42, -0.25, 0, Math.PI * 2);
    ctx.ellipse(r * 0.88, r * 0.06, r * 0.28, r * 0.42, 0.25, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.ellipse(-r * 0.85, 0, r * 0.24, r * 0.38, -0.25, 0, Math.PI * 2);
    ctx.ellipse(r * 0.85, 0, r * 0.24, r * 0.38, 0.25, 0, Math.PI * 2);
    ctx.fill();

    // Sculpted 2.5D dark-amethyst armored orb hull
    const hullGrad = ctx.createRadialGradient(-r * 0.32, -r * 0.36, r * 0.1, 0, 0, r * 1.05);
    hullGrad.addColorStop(0, "#684285");
    hullGrad.addColorStop(0.55, "#3A204E");
    hullGrad.addColorStop(1, "#1D0E2B");
    ctx.fillStyle = hullGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#160922";
    ctx.lineWidth = Math.max(1.2, tile * 0.035);
    ctx.stroke();

    // Top sensor crest horns / crown trim
    ctx.fillStyle = accentLight;
    ctx.beginPath();
    ctx.moveTo(-r * 0.48, -r * 0.72);
    ctx.lineTo(-r * 0.22, -r * 1.08);
    ctx.lineTo(-r * 0.08, -r * 0.82);
    ctx.closePath();
    ctx.moveTo(r * 0.48, -r * 0.72);
    ctx.lineTo(r * 0.22, -r * 1.08);
    ctx.lineTo(r * 0.08, -r * 0.82);
    ctx.closePath();
    ctx.fill();

    // Recessed dark visor trench
    ctx.fillStyle = "#12071C";
    roundRectPath(ctx, -r * 0.74, -r * 0.22 + lookY * 0.35, r * 1.48, r * 0.48, r * 0.22);
    ctx.fill();

    // Glowing cyclops visor lens tracking patrol/chase vector
    ctx.fillStyle = S.mode === "chase" ? "#FF3B5C" : "#F45B78";
    ctx.beginPath();
    ctx.arc(lookX, lookY * 0.55, r * 0.26, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFE89E";
    ctx.beginPath();
    ctx.arc(lookX + r * 0.04, lookY * 0.55 - r * 0.04, r * 0.12, 0, Math.PI * 2);
    ctx.fill();

    // Top-left metallic dome sheen
    ctx.strokeStyle = "rgba(255, 255, 255, 0.42)";
    ctx.lineWidth = Math.max(1.2, tile * 0.034);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, Math.PI * 1.05, Math.PI * 1.58);
    ctx.stroke();

    ctx.restore();
  }

  function drawMazeExplorer25D(ctx, tile, S, colors, animTs) {
    const baseHero = parseHexColor(colors.heroCol) ? colors.heroCol : "#3B9AB8";
    const cloakLight = mixColorHex(baseHero, "#FFFFFF", 0.26, "#69C1DC");
    const cloakDark = mixColorHex(baseHero, "#13293D", 0.38, "#226078");
    const cloakDeep = mixColorHex(baseHero, "#0D1B2A", 0.55, "#174559");

    const fx = S.player.faceX || 0;
    const fy = S.player.faceY || 0;
    const gliding = (S.player.glideT ?? 1) < 0.99;
    const stridePhase = ((S.player.walkCycle || 0) + (S.player.glideT ?? 1)) * Math.PI;
    const stride = gliding ? Math.sin(stridePhase) : 0;
    const walkTilt = fx * 0.05 + stride * 0.045;

    const r = tile * 0.33;

    ctx.save();
    ctx.rotate(walkTilt);

    // 1. Animated adventurer boots peeking beneath cloak
    const bootY = r * 0.84;
    const leftBootOff = stride * r * 0.16;
    const rightBootOff = -stride * r * 0.16;
    ctx.fillStyle = "#5C3A24";
    ctx.beginPath();
    ctx.ellipse(-r * 0.32, bootY + leftBootOff * 0.5, r * 0.22, r * 0.15, 0, 0, Math.PI * 2);
    ctx.ellipse(r * 0.32, bootY + rightBootOff * 0.5, r * 0.22, r * 0.15, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Sculpted 2.5D rounded cloak silhouette
    const cloakGrad = ctx.createLinearGradient(-r, -r, r, r);
    cloakGrad.addColorStop(0, cloakLight);
    cloakGrad.addColorStop(0.52, baseHero);
    cloakGrad.addColorStop(1, cloakDark);

    ctx.fillStyle = cloakGrad;
    ctx.strokeStyle = cloakDeep;
    ctx.lineWidth = Math.max(1.2, tile * 0.036);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.05);
    ctx.bezierCurveTo(r * 0.92, -r * 0.9, r * 1.06, r * 0.25, r * 0.86, r * 0.78);
    ctx.quadraticCurveTo(0, r * 0.96, -r * 0.86, r * 0.78);
    ctx.bezierCurveTo(-r * 1.06, r * 0.25, -r * 0.92, -r * 0.9, 0, -r * 1.05);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Warm cream-gold cloak hem trim
    ctx.strokeStyle = "#F6D57A";
    ctx.lineWidth = Math.max(1.4, tile * 0.044);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-r * 0.76, r * 0.72);
    ctx.quadraticCurveTo(0, r * 0.88, r * 0.76, r * 0.72);
    ctx.stroke();

    // Diagonal russet leather satchel strap + brass buckle
    ctx.strokeStyle = "#7D4928";
    ctx.lineWidth = Math.max(1.6, tile * 0.052);
    ctx.beginPath();
    ctx.moveTo(-r * 0.52, r * 0.22);
    ctx.lineTo(r * 0.48, r * 0.7);
    ctx.stroke();

    ctx.fillStyle = "#FFD166";
    roundRectPath(ctx, -r * 0.08, r * 0.38, r * 0.2, r * 0.16, 1.5);
    ctx.fill();

    // 3. Peaked 2.5D adventurer hood crest & sunlit top-left bevel
    const hoodTipX = -fx * r * 0.22;
    ctx.fillStyle = cloakLight;
    ctx.beginPath();
    ctx.moveTo(hoodTipX, -r * 1.18);
    ctx.quadraticCurveTo(-r * 0.55, -r * 0.96, -r * 0.68, -r * 0.42);
    ctx.quadraticCurveTo(0, -r * 0.78, r * 0.68, -r * 0.42);
    ctx.quadraticCurveTo(r * 0.55, -r * 0.96, hoodTipX, -r * 1.18);
    ctx.closePath();
    ctx.fill();

    // Sunlit top-left hood highlight
    ctx.strokeStyle = "rgba(255, 255, 255, 0.56)";
    ctx.lineWidth = Math.max(1.2, tile * 0.034);
    ctx.beginPath();
    ctx.arc(-r * 0.08, -r * 0.12, r * 0.78, Math.PI * 1.06, Math.PI * 1.56);
    ctx.stroke();

    // Golden explorer diamond crest on hood brow
    const crestX = fx * tile * 0.04;
    const crestY = -r * 0.68 + fy * tile * 0.02;
    traceStarPath(ctx, crestX, crestY, 4, Math.max(2.4, r * 0.22), Math.max(1.1, r * 0.1), 0);
    ctx.fillStyle = "#FFE074";
    ctx.fill();

    // 4. Cozy shadowed face cutout + two bright expressive eyes tracking (faceX, faceY)
    const faceShiftX = fx * tile * 0.055;
    const faceShiftY = fy * tile * 0.04;
    ctx.fillStyle = "#211936";
    ctx.beginPath();
    ctx.ellipse(faceShiftX, -r * 0.12 + faceShiftY * 0.6, r * 0.58, r * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();

    const blinking = !prefersReducedMotion() && animTs % 3800 > 3685;
    const eyeSpan = r * 0.25;
    const eyeY = -r * 0.13 + faceShiftY;
    const leftEyeX = faceShiftX - eyeSpan;
    const rightEyeX = faceShiftX + eyeSpan;

    if (blinking) {
      ctx.strokeStyle = "#FFFDF5";
      ctx.lineWidth = Math.max(1.3, tile * 0.038);
      ctx.beginPath();
      ctx.moveTo(leftEyeX - r * 0.1, eyeY);
      ctx.lineTo(leftEyeX + r * 0.1, eyeY);
      ctx.moveTo(rightEyeX - r * 0.1, eyeY);
      ctx.lineTo(rightEyeX + r * 0.1, eyeY);
      ctx.stroke();
    } else {
      const eyeRx = Math.max(1.6, r * 0.14);
      const eyeRy = Math.max(1.9, r * 0.18);
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.ellipse(leftEyeX, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.ellipse(rightEyeX, eyeY, eyeRx, eyeRy, 0, 0, Math.PI * 2);
      ctx.fill();

      // Warm cyan-gold catchlights
      ctx.fillStyle = "#7CE8FF";
      ctx.beginPath();
      ctx.arc(leftEyeX + fx * 0.8, eyeY + fy * 0.6 + 0.5, eyeRx * 0.52, 0, Math.PI * 2);
      ctx.arc(rightEyeX + fx * 0.8, eyeY + fy * 0.6 + 0.5, eyeRx * 0.52, 0, Math.PI * 2);
      ctx.fill();
    }

    // 5. Bobbing warm explorer lantern charm held on leading side
    const lanternSide = fx !== 0 ? fx : 1;
    const lanternBob = Math.sin(animTs / 190) * (tile * 0.025) - Math.abs(stride) * (tile * 0.02);
    const lx = lanternSide * r * 0.88;
    const ly = r * 0.24 + lanternBob;
    const lr = Math.max(2.4, r * 0.22);

    ctx.fillStyle = "rgba(255, 214, 92, 0.34)";
    ctx.beginPath();
    ctx.arc(lx, ly, lr * 1.9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFF3B0";
    ctx.strokeStyle = "#B87A14";
    ctx.lineWidth = Math.max(1, tile * 0.028);
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // Crisp inline Canvas 2D vector mini-icons for HUD pills (zero OS font emojis)
  function drawMiniClock(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx, cy + 0.5, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.35, cy - r - 1.2);
    ctx.lineTo(cx + r * 0.35, cy - r - 1.2);
    ctx.moveTo(cx, cy + 0.5);
    ctx.lineTo(cx, cy + 0.5 - r * 0.58);
    ctx.moveTo(cx, cy + 0.5);
    ctx.lineTo(cx + r * 0.48, cy + 0.5 + r * 0.18);
    ctx.stroke();
    ctx.restore();
  }

  function drawMiniKey(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.arc(cx - r * 0.42, cy, r * 0.44, 0, Math.PI * 2);
    ctx.moveTo(cx + r * 0.02, cy);
    ctx.lineTo(cx + r * 0.95, cy);
    ctx.moveTo(cx + r * 0.52, cy);
    ctx.lineTo(cx + r * 0.52, cy + r * 0.42);
    ctx.moveTo(cx + r * 0.86, cy);
    ctx.lineTo(cx + r * 0.86, cy + r * 0.35);
    ctx.stroke();
    ctx.restore();
  }

  function drawMiniLock(ctx, cx, cy, r, color, unlocked) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    if (unlocked) {
      ctx.arc(cx + r * 0.25, cy - r * 0.25, r * 0.44, Math.PI * 1.1, Math.PI * 2);
    } else {
      ctx.arc(cx, cy - r * 0.2, r * 0.44, Math.PI, 0);
    }
    ctx.stroke();
    roundRectPath(ctx, cx - r * 0.65, cy - r * 0.15, r * 1.3, r * 0.98, 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMiniBolt(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx + r * 0.18, cy - r);
    ctx.lineTo(cx - r * 0.68, cy + r * 0.08);
    ctx.lineTo(cx - r * 0.06, cy + r * 0.08);
    ctx.lineTo(cx - r * 0.24, cy + r);
    ctx.lineTo(cx + r * 0.68, cy - r * 0.1);
    ctx.lineTo(cx + r * 0.06, cy - r * 0.1);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawMiniAlertDiamond(ctx, cx, cy, r, color) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r, cy);
    ctx.closePath();
    ctx.fill();

    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.42);
    ctx.lineTo(cx, cy + r * 0.08);
    ctx.stroke();
    ctx.fillStyle = "#FFFFFF";
    ctx.beginPath();
    ctx.arc(cx, cy + r * 0.44, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawMiniRadarIcon(ctx, cx, cy, r, color, variant) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 1.5;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    if (variant === "sprint") {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.65, cy - r * 0.55);
      ctx.lineTo(cx - r * 0.05, cy);
      ctx.lineTo(cx - r * 0.65, cy + r * 0.55);
      ctx.moveTo(cx + r * 0.05, cy - r * 0.55);
      ctx.lineTo(cx + r * 0.65, cy);
      ctx.lineTo(cx + r * 0.05, cy + r * 0.55);
      ctx.stroke();
    } else if (variant === "spark") {
      traceStarPath(ctx, cx, cy, 4, r, r * 0.38, 0);
      ctx.fill();
    } else {
      // Radar eye icon
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.95, r * 0.6, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.32, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function clearMazeAudioTimers(S) {
    if (!S) return;
    if (S.unlockSfxTimer) {
      clearTimeout(S.unlockSfxTimer);
      S.unlockSfxTimer = null;
    }
    if (Array.isArray(S.coinSfxTimers)) {
      S.coinSfxTimers.forEach(id => clearTimeout(id));
      S.coinSfxTimers = [];
    }
  }

  const mazeMode = {
    isDiscreteMaze: true,

    destroy(S) {
      clearMazeAudioTimers(S);
    },

    init(S, api, spawnedFoes) {
      S.foes = spawnedFoes.map(f => ({
        x: f.x,
        y: f.y,
        spawnX: f.x,
        spawnY: f.y,
        vx: f.x,
        vy: f.y,
        glideFromX: f.x,
        glideFromY: f.y,
        glideT: 1,
        sightAng: 0,
        nextX: f.x,
        nextY: f.y,
        axis: "x",
        min: f.x,
        max: f.x,
        dir: 1
      }));

      clearMazeAudioTimers(S);
      S._mazeAnimTs = 0;
      S._mazeLastRawTs = null;
      S._mazeSyncedRawTs = null;

      // Maze patrol lane computation (never overlap Start P or Finish F so goals stay visible & spawn stays fair)
      const isPatrolBlocker = (x, y, foe) => {
        if (S.playGrid[y][x] === "#") return true;
        if (x === S.finishPos.x && y === S.finishPos.y && !(foe.x === x && foe.y === y)) return true;
        if (x === S.startPos.x && y === S.startPos.y && !(foe.x === x && foe.y === y)) return true;
        return false;
      };
      const computePatrolLane = f => {
        let lx = f.x;
        while (lx > 0 && !isPatrolBlocker(lx - 1, f.y, f)) lx--;
        let rx = f.x;
        while (rx < S.playGrid[0].length - 1 && !isPatrolBlocker(rx + 1, f.y, f)) rx++;
        let ty = f.y;
        while (ty > 0 && !isPatrolBlocker(f.x, ty - 1, f)) ty--;
        let by = f.y;
        while (by < S.playGrid.length - 1 && !isPatrolBlocker(f.x, by + 1, f)) by++;

        if (by - ty > rx - lx) {
          f.axis = "y";
          f.min = ty;
          f.max = by;
        } else {
          f.axis = "x";
          f.min = lx;
          f.max = rx;
        }

        if (f.axis === "x" && f.y === S.startPos.y) {
          if (f.min === S.startPos.x + 1 && f.max > f.min) f.min++;
          if (f.max === S.startPos.x - 1 && f.max > f.min) f.max--;
        } else if (f.axis === "y" && f.x === S.startPos.x) {
          if (f.min === S.startPos.y + 1 && f.max > f.min) f.min++;
          if (f.max === S.startPos.y - 1 && f.max > f.min) f.max--;
        }
      };
      S.foes.forEach(computePatrolLane);

      // Relocate any foe dangerously close to P so kids never get spawn-camped
      const usedSpawns = new Set(S.foes.map(f => `${f.x},${f.y}`));
      S.foes.forEach(f => {
        if (f.axis === "x") {
          f.x = Math.max(f.min, Math.min(f.max, f.x));
        } else {
          f.y = Math.max(f.min, Math.min(f.max, f.y));
        }
        if (isFoeTooCloseToStart(S.playGrid, f.x, f.y, S.startPos)) {
          usedSpawns.delete(`${f.x},${f.y}`);
          let best = {
            x: f.x,
            y: f.y,
            dist: Math.abs(f.x - S.startPos.x) + Math.abs(f.y - S.startPos.y)
          };
          let relocatedOffLane = false;
          if (f.axis === "x") {
            for (let cx = f.min; cx <= f.max; cx++) {
              if (usedSpawns.has(`${cx},${f.y}`)) continue;
              if (cx === S.finishPos.x && f.y === S.finishPos.y) continue;
              const d = Math.abs(cx - S.startPos.x) + Math.abs(f.y - S.startPos.y);
              if (d > best.dist) best = { x: cx, y: f.y, dist: d };
            }
          } else {
            for (let cy = f.min; cy <= f.max; cy++) {
              if (usedSpawns.has(`${f.x},${cy}`)) continue;
              if (f.x === S.finishPos.x && cy === S.finishPos.y) continue;
              const d = Math.abs(f.x - S.startPos.x) + Math.abs(cy - S.startPos.y);
              if (d > best.dist) best = { x: f.x, y: cy, dist: d };
            }
          }
          if (best.dist <= 2) {
            const distFromP = computeBfsDistances(S.playGrid, S.startPos.x, S.startPos.y);
            for (let ry = 1; ry < S.playGrid.length - 1; ry++) {
              for (let rx = 1; rx < S.playGrid[0].length - 1; rx++) {
                if (S.playGrid[ry][rx] === "#") continue;
                if (rx === S.finishPos.x && ry === S.finishPos.y) continue;
                if (rx === S.startPos.x && ry === S.startPos.y) continue;
                if (usedSpawns.has(`${rx},${ry}`)) continue;
                const d = distFromP[ry][rx];
                if (d < 900 && d >= 4 && d <= 8 && d > best.dist) {
                  best = { x: rx, y: ry, dist: d };
                  relocatedOffLane = true;
                }
              }
            }
          }
          f.x = best.x;
          f.y = best.y;
          if (relocatedOffLane) {
            computePatrolLane(f);
            if (f.axis === "x") f.x = Math.max(f.min, Math.min(f.max, f.x));
            else f.y = Math.max(f.min, Math.min(f.max, f.y));
          }
          usedSpawns.add(`${f.x},${f.y}`);
        }
        if (f.axis === "x" && f.y === S.startPos.y) {
          f.dir = f.x >= S.startPos.x ? 1 : -1;
        } else if (f.axis === "y" && f.x === S.startPos.x) {
          f.dir = f.y >= S.startPos.y ? 1 : -1;
        }
        if (f.max > f.min) {
          if (f.axis === "x") {
            if (f.x <= f.min) f.dir = 1;
            else if (f.x >= f.max) f.dir = -1;
          } else {
            if (f.y <= f.min) f.dir = 1;
            else if (f.y >= f.max) f.dir = -1;
          }
        }
        f.spawnX = f.x;
        f.spawnY = f.y;
        f.vx = f.x;
        f.vy = f.y;
        f.glideFromX = f.x;
        f.glideFromY = f.y;
        f.glideT = 1;
        f.nextX = f.x;
        f.nextY = f.y;
        f.spawnDir = f.dir;
        if (S.mode === "chase") {
          f.sightAng = Math.atan2(S.startPos.y - f.y, S.startPos.x - f.x);
        } else {
          f.sightAng = Math.atan2(f.axis === "y" ? f.dir : 0, f.axis === "x" ? f.dir : 0);
        }
      });

      const spLen = api.bfsShortestLen(S.playGrid, S.startPos, S.finishPos);
      S.rushLimitSec = Math.max(18, Math.round(spLen * 1.45 + 8));
      S.rushRemaining = S.rushLimitSec;
      S.rushLastHudSec = S.rushLimitSec;
      S.rushLastTickSec = 6;
      S.rushFlash = null;
      S.chaseGrace = S.mode === "chase" ? CHASE_GRACE_SEC : 0;
      S.foeRespawnGrace = 0;
      S.chaseBeat = 0;
      S.chaseMinDist = 99;
      S.lockShake = 0;
      S.unlockWave = 0;
      S.unlockOrb = null;
      S.treasureBadgePulse = 0;
      S.coinStreak = 0;
      S.coinStreakTimer = 0;
      S.stepDust = [];
      S.dashPillRect = null;
      S.awaitingFirstMove = S.canvas?.id !== "lensCanvas";

      let initFaceX = 1;
      let initFaceY = 0;
      const openDirs = [
        [1, 0],
        [0, 1],
        [-1, 0],
        [0, -1]
      ];
      for (const [dx, dy] of openDirs) {
        if (!api.isWallAt(S.startPos.x + dx, S.startPos.y + dy)) {
          initFaceX = dx;
          initFaceY = dy;
          break;
        }
      }

      S.player = {
        x: S.startPos.x,
        y: S.startPos.y,
        vx: S.startPos.x,
        vy: S.startPos.y,
        glideFromX: S.startPos.x,
        glideFromY: S.startPos.y,
        glideT: 1,
        glideDur: HERO_GLIDE_SEC,
        faceX: initFaceX,
        faceY: initFaceY,
        bumpX: 0,
        bumpY: 0,
        hop: 0,
        walkCycle: 0,
        turnBuffer: null,
        warpedOntoKey: null,
        dashCooldown: 0,
        dashReadyPulse: 0,
        dashTrail: [],
        dashRibbon: null,
        lastActionReady: true,
        invulnTimer: 0,
        lastStepTs: 0,
        lastBumpSfxTs: 0,
        holdWalkTimer: 0,
        fromHoldWalk: false,
        lastDashCdPopTs: 0
      };

      // Auto-place 1 pair of Linked Warp Portals (A <-> B) on larger grids (cols >= 15, Stage 2+)
      const stage = Math.max(
        1,
        Math.min(5, Number(S.currentLevelObj?.currentStage ?? S.currentLevelObj?.stage) || 1)
      );
      const rows = S.playGrid.length;
      const cols = S.playGrid[0]?.length || 0;
      S.mazePortals = cols >= 15 && rows >= 7 && stage >= 2 ? buildLinkedPortals(S) : null;
      S.portals = S.mazePortals;
    },

    isGoalLocked(S) {
      return S.mode === "treasure" ? S.coinsGot < S.coinsTotal : false;
    },

    getHudExtras(S) {
      const cd = Math.max(0, Number(S?.player?.dashCooldown ?? S?.dashCooldown) || 0);
      const coinStreak =
        (S?.coinStreakTimer || 0) > 0 && (S?.coinStreak || 0) >= 2 ? S.coinStreak : 0;
      return {
        timeLeftSec:
          S?.mode === "rush"
            ? Math.ceil(
                Math.max(
                  0,
                  S.rushRemaining ??
                    S.rushTimeLeft ??
                    (S.rushLimitSec || 0) + (S.rushBonusSec || 0) - (S.elapsed || 0)
                )
              )
            : null,
        actionReady: cd <= 0,
        actionCooldown: Math.ceil(cd),
        coinStreak,
        hasPortals: Boolean(S?.mazePortals || S?.portals)
      };
    },

    getHeroPos(S) {
      return { x: S.player.x + 0.5, y: S.player.y + 0.5 };
    },

    onDeath(S, api, respawn) {
      S.coinStreak = 0;
      S.coinStreakTimer = 0;
      if (S.player) {
        S.player.turnBuffer = null;
        S.player.warpedOntoKey = null;
      }
      clearMazeAudioTimers(S);
      if (S.mode === "rush") {
        S.rushBonusSec -= 2;
        S.rushRemaining = Math.max(0, (S.rushRemaining ?? S.rushLimitSec) - 2);
        S.rushFlash = { text: "-2s!", color: "#DE6B7D", life: 0.9 };
        api.pop(S.player.x + 0.5, S.player.y + 0.5, "-2s!", "#DE6B7D");
      }
      if (S.mode === "chase") {
        S.chaseGrace = CHASE_GRACE_SEC;
        S.chaseMinDist = 99;
      }
      if (respawn) {
        S.foeRespawnGrace = FOE_RESPAWN_GRACE_SEC;
        S.foes.forEach(f => {
          if (f.spawnX !== undefined && f.spawnY !== undefined) {
            const moved = f.x !== f.spawnX || f.y !== f.spawnY;
            f.x = f.spawnX;
            f.y = f.spawnY;
            f.vx = f.spawnX;
            f.vy = f.spawnY;
            f.glideFromX = f.spawnX;
            f.glideFromY = f.spawnY;
            f.glideT = 1;
            f.nextX = f.spawnX;
            f.nextY = f.spawnY;
            if (f.spawnDir !== undefined) f.dir = f.spawnDir;
            if (moved) {
              api.burst(f.x + 0.5, f.y + 0.5, "#CF6D7E");
            }
          }
        });
        S.player.x = S.startPos.x;
        S.player.y = S.startPos.y;
        S.player.vx = S.startPos.x;
        S.player.vy = S.startPos.y;
        S.player.glideFromX = S.startPos.x;
        S.player.glideFromY = S.startPos.y;
        S.player.glideT = 1;
        S.player.glideDur = HERO_GLIDE_SEC;
        S.player.hop = 0;
        S.player.bumpX = 0;
        S.player.bumpY = 0;
        S.player.invulnTimer = RESPAWN_SHIELD_SEC;
        S.player.holdWalkTimer = 0;
      }
    },

    step(S, api, dx, dy) {
      const now = performance.now();
      // Pace rapid OS key-repeat events (~30Hz) into smooth controllable walking;
      // direct programmatic game.step(dx, dy) calls have S.isRepeatInput === false and are never throttled.
      const heroSpeed = getHeroSpeedScale(S);
      const minRepeatMs = Math.round(REPEAT_STEP_MIN_MS / heroSpeed);
      if (S.isRepeatInput && now - (S.player.lastStepTs || 0) < minRepeatMs) {
        return;
      }

      const nx = S.player.x + dx;
      const ny = S.player.y + dy;
      if (ny < 0 || ny >= S.playGrid.length || nx < 0 || nx >= S.playGrid[0].length) return;

      if (S.playGrid[ny][nx] === "#") {
        const hasOtherOpenHeld = Boolean(
          S.heldOrder?.some(d => {
            const v = S.held?.[d] && DIR_VECTORS[d];
            return (
              v &&
              (v[0] !== dx || v[1] !== dy) &&
              !api.isWallAt(S.player.x + v[0], S.player.y + v[1])
            );
          })
        );

        // 220ms Pac-Man pre-turn input buffering when pressing/holding a turn before an intersection
        const isTurnAttempt = dx !== S.player.faceX || dy !== S.player.faceY;
        if (isTurnAttempt && (!S.isRepeatInput || hasOtherOpenHeld || S.player.fromHoldWalk)) {
          S.player.turnBuffer = { dx, dy, ttl: TURN_BUFFER_TTL_SEC };
          if ((S.player.glideT ?? 1) < 0.95 || hasOtherOpenHeld) {
            return;
          }
        }

        if (S.isRepeatInput && hasOtherOpenHeld) {
          return;
        }

        S.player.bumpX = dx * 0.14;
        S.player.bumpY = dy * 0.14;
        if (
          !S.isRepeatInput &&
          !S.player.fromHoldWalk &&
          now - (S.player.lastBumpSfxTs || 0) >= 280
        ) {
          S.player.lastBumpSfxTs = now;
          global.SketchSFX?.play("click", { volume: 0.45 });
        }
        return;
      }

      wakeFromFirstMove(S);
      S.player.lastStepTs = now;
      S.player.holdWalkTimer =
        (S.isRepeatInput || S.player.fromHoldWalk ? HOLD_WALK_INTERVAL_SEC : HOLD_WALK_INITIAL_SEC) /
        heroSpeed;

      const prevX = S.player.x;
      const prevY = S.player.y;

      // Snapshot current visual position for C0-continuous ~95ms glide (clamped for instant multi-step bursts)
      const curVx = typeof S.player.vx === "number" ? S.player.vx : prevX;
      const curVy = typeof S.player.vy === "number" ? S.player.vy : prevY;
      const lagDist = Math.hypot(nx - curVx, ny - curVy);
      S.player.glideFromX = lagDist <= 1.75 ? curVx : prevX;
      S.player.glideFromY = lagDist <= 1.75 ? curVy : prevY;
      S.player.glideT = 0;
      S.player.glideDur = HERO_GLIDE_SEC / heroSpeed;

      // Preserve perpendicular turnBuffer across straight steps so early pre-turns fire at the junction!
      if (
        S.player.turnBuffer &&
        ((S.player.turnBuffer.dx === dx && S.player.turnBuffer.dy === dy) ||
          (S.player.turnBuffer.dx === -dx && S.player.turnBuffer.dy === -dy))
      ) {
        S.player.turnBuffer = null;
      }

      S.player.faceX = dx;
      S.player.faceY = dy;
      S.player.bumpX = 0;
      S.player.bumpY = 0;
      S.player.x = nx;
      S.player.y = ny;
      S.player.hop = 1;
      S.player.walkCycle = (S.player.walkCycle || 0) + 1;

      if (S.player.warpedOntoKey && `${nx},${ny}` !== S.player.warpedOntoKey) {
        S.player.warpedOntoKey = null;
      }

      if (S.stepDust) {
        S.stepDust.push(
          {
            x: prevX + 0.42 + Math.random() * 0.16,
            y: prevY + 0.54 + Math.random() * 0.12,
            life: 0.28,
            r: 3.2
          },
          {
            x: prevX + 0.42 + Math.random() * 0.16,
            y: prevY + 0.54 + Math.random() * 0.12,
            life: 0.22,
            r: 2.2
          }
        );
        if (S.stepDust.length > 18) S.stepDust.splice(0, S.stepDust.length - 18);
      }

      collectTileCoin(S, api, nx, ny);

      const warped = checkPortalWarp(S, api);

      if (
        (S.player.invulnTimer || 0) <= 0 &&
        S.foes.some(f => f.x === S.player.x && f.y === S.player.y)
      ) {
        api.triggerDeath(true);
        return;
      }

      if (checkFinishTile(S, api)) return;

      if (!warped && S.mode === "chase" && (S.chaseGrace || 0) <= 0) {
        refreshChaseRadar(S);
      }

      api.emitHud();
    },

    onCanvasTap(S, api, { gx, gy, cx, cy }) {
      if (S.finished || S.paused || !S.playGrid.length) return;
      const pill = S.dashPillRect;
      if (
        pill &&
        typeof cx === "number" &&
        typeof cy === "number" &&
        cx >= pill.x - 6 &&
        cx <= pill.x + pill.w + 6 &&
        cy >= pill.y - 6 &&
        cy <= pill.y + pill.h + 6
      ) {
        performDash(S, api);
        return;
      }

      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      if (gx < 0 || gx >= cols || gy < 0 || gy >= rows) return;

      const vx = gx - (S.player.x + 0.5);
      const vy = gy - (S.player.y + 0.5);
      if (Math.hypot(vx, vy) < 0.55) {
        performDash(S, api);
        return;
      }
      const horizFirst = Math.abs(vx) >= Math.abs(vy);
      const primary = horizFirst ? [vx > 0 ? 1 : -1, 0] : [0, vy > 0 ? 1 : -1];
      const secondary = horizFirst
        ? Math.abs(vy) > 0.25
          ? [0, vy > 0 ? 1 : -1]
          : null
        : Math.abs(vx) > 0.25
          ? [vx > 0 ? 1 : -1, 0]
          : null;

      if (!api.isWallAt(S.player.x + primary[0], S.player.y + primary[1])) {
        mazeMode.step(S, api, primary[0], primary[1]);
      } else if (
        secondary &&
        !api.isWallAt(S.player.x + secondary[0], S.player.y + secondary[1])
      ) {
        mazeMode.step(S, api, secondary[0], secondary[1]);
      } else {
        mazeMode.step(S, api, primary[0], primary[1]);
      }
    },

    tickFoes(S, api) {
      if (S.awaitingFirstMove) return;
      if (S.mode === "rush") {
        const rem = S.rushRemaining ?? S.rushLimitSec + S.rushBonusSec - S.elapsed;
        if (rem <= 0) {
          api.triggerLoss("Time's up!");
          return;
        }
      }

      if (S.mode === "chase") {
        if ((S.chaseGrace || 0) > 0) return;
        S.chaseBeat = (S.chaseBeat || 0) + 1;
        const distMap = computeBfsDistances(S.playGrid, S.player.x, S.player.y);
        const occupied = new Set(S.foes.map(f => `${f.x},${f.y}`));

        let diedThisTick = false;
        for (let idx = 0; idx < S.foes.length; idx++) {
          const f = S.foes[idx];
          if ((S.chaseBeat + idx) % 3 === 0) {
            const preview = pickChaseStep(S, f, distMap, new Set());
            if (preview) {
              f.nextX = preview.x;
              f.nextY = preview.y;
            }
            continue;
          }
          const prevX = f.x;
          const prevY = f.y;
          const prevVx = typeof f.vx === "number" ? f.vx : prevX;
          const prevVy = typeof f.vy === "number" ? f.vy : prevY;
          occupied.delete(`${f.x},${f.y}`);
          const next = pickChaseStep(S, f, distMap, occupied);
          if (next) {
            f.x = next.x;
            f.y = next.y;
          }
          if (f.x !== prevX || f.y !== prevY) {
            f.glideFromX = prevVx;
            f.glideFromY = prevVy;
            f.glideT = 0;
          }
          occupied.add(`${f.x},${f.y}`);

          const preview = pickChaseStep(S, f, distMap, new Set());
          f.nextX = preview ? preview.x : f.x;
          f.nextY = preview ? preview.y : f.y;

          if ((S.player.invulnTimer || 0) <= 0 && f.x === S.player.x && f.y === S.player.y) {
            api.triggerDeath(true);
            diedThisTick = true;
            break;
          }
        }
        if (diedThisTick) return;
        let minDist = 99;
        S.foes.forEach(f => {
          const d = distMap[f.y]?.[f.x];
          if (typeof d === "number" && d < minDist) minDist = d;
        });
        S.chaseMinDist = minDist;
        return;
      }

      if ((S.foeRespawnGrace || 0) > 0) return;

      for (let idx = 0; idx < S.foes.length; idx++) {
        const f = S.foes[idx];
        const prevX = f.x;
        const prevY = f.y;
        const prevVx = typeof f.vx === "number" ? f.vx : prevX;
        const prevVy = typeof f.vy === "number" ? f.vy : prevY;
        if (f.max > f.min) {
          if (f.axis === "x") {
            const nx = f.x + f.dir;
            if (nx < f.min || nx > f.max) f.dir *= -1;
            else f.x = nx;
          } else {
            const ny = f.y + f.dir;
            if (ny < f.min || ny > f.max) f.dir *= -1;
            else f.y = ny;
          }
        }
        if (f.x !== prevX || f.y !== prevY) {
          f.glideFromX = prevVx;
          f.glideFromY = prevVy;
          f.glideT = 0;
        }
        if ((S.player.invulnTimer || 0) <= 0 && f.x === S.player.x && f.y === S.player.y) {
          api.triggerDeath(true);
          break;
        }
      }
    },

    update(S, api, dt) {
      // 1. True ~95ms tile-to-tile hero interpolation (linear when continuing down a corridor, smooth ease-out on stop)
      const glideDur = S.player.glideDur || HERO_GLIDE_SEC;
      S.player.glideT = Math.min(1, (S.player.glideT ?? 1) + dt / glideDur);
      const continuingCorridor =
        Boolean(S.heldOrder?.length) &&
        (S.player.faceX !== 0 || S.player.faceY !== 0) &&
        S.heldOrder.some(d => {
          const v = S.held?.[d] && DIR_VECTORS[d];
          return v && v[0] === S.player.faceX && v[1] === S.player.faceY;
        }) &&
        !api.isWallAt(S.player.x + S.player.faceX, S.player.y + S.player.faceY);

      const rawT = S.player.glideT;
      const heroEase = continuingCorridor ? rawT : 1 - Math.pow(1 - rawT, 2.1);
      const fromX = S.player.glideFromX ?? S.player.x;
      const fromY = S.player.glideFromY ?? S.player.y;
      S.player.vx = fromX + (S.player.x - fromX) * heroEase;
      S.player.vy = fromY + (S.player.y - fromY) * heroEase;
      S.player.hop = Math.max(0, S.player.hop - dt * 7.2);

      // Smoothstep foe interpolation (scaled with foeTickScale) + smooth sentinel sight-cone heading
      const effFoeGlideSec = FOE_GLIDE_SEC / getFoeSpeedScale(S);
      S.foes.forEach(f => {
        f.glideT = Math.min(1, (f.glideT ?? 1) + dt / effFoeGlideSec);
        const ft = f.glideT;
        const fEase = ft * ft * (3 - 2 * ft);
        const fFromX = f.glideFromX ?? f.x;
        const fFromY = f.glideFromY ?? f.y;
        f.vx = fFromX + (f.x - fFromX) * fEase;
        f.vy = fFromY + (f.y - fFromY) * fEase;

        let targetAng = f.sightAng ?? 0;
        if (S.mode === "chase") {
          const ddx = (f.nextX ?? f.x) - f.x;
          const ddy = (f.nextY ?? f.y) - f.y;
          const mdx = f.x - fFromX;
          const mdy = f.y - fFromY;
          if (ddx !== 0 || ddy !== 0) {
            targetAng = Math.atan2(ddy, ddx);
          } else if (Math.hypot(mdx, mdy) > 0.05) {
            targetAng = Math.atan2(mdy, mdx);
          } else {
            const pdx = S.player.x - f.x;
            const pdy = S.player.y - f.y;
            if (pdx !== 0 || pdy !== 0) targetAng = Math.atan2(pdy, pdx);
          }
        } else if (f.max > f.min) {
          const nextDir =
            f.axis === "x"
              ? f.x + f.dir < f.min || f.x + f.dir > f.max
                ? -f.dir
                : f.dir
              : f.y + f.dir < f.min || f.y + f.dir > f.max
                ? -f.dir
                : f.dir;
          targetAng = Math.atan2(f.axis === "y" ? nextDir : 0, f.axis === "x" ? nextDir : 0);
        }
        f.sightAng = lerpAngle(f.sightAng ?? targetAng, targetAng, Math.min(1, dt * 10));
      });

      if (S.awaitingFirstMove) {
        S.startTs = Date.now();
        S.elapsed = 0;
        if (S.mode === "rush") S.rushRemaining = S.rushLimitSec;
        if (S.mode === "chase") S.chaseGrace = CHASE_GRACE_SEC;
        if (S.actionQueued) {
          S.actionQueued = false;
          performDash(S, api);
        }
        return;
      }

      // Coin combo streak timer
      if ((S.coinStreakTimer || 0) > 0) {
        S.coinStreakTimer = Math.max(0, S.coinStreakTimer - dt);
        if (S.coinStreakTimer <= 0) {
          const hadStreak = (S.coinStreak || 0) >= 2;
          S.coinStreak = 0;
          if (hadStreak) api.emitHud();
        }
      }

      if ((S.player.invulnTimer || 0) > 0) {
        S.player.invulnTimer = Math.max(0, S.player.invulnTimer - dt);
      }
      if ((S.foeRespawnGrace || 0) > 0) {
        S.foeRespawnGrace = Math.max(0, S.foeRespawnGrace - dt);
      }
      if ((S.treasureBadgePulse || 0) > 0) {
        S.treasureBadgePulse = Math.max(0, S.treasureBadgePulse - dt * 3.0);
      }

      // 2. 220ms Pre-Turn Input Buffer execution (fires even if keys were just released!)
      if (S.player.turnBuffer) {
        S.player.turnBuffer.ttl -= dt;
        if (S.player.turnBuffer.ttl <= 0) {
          S.player.turnBuffer = null;
        } else if (
          !S.finished &&
          (S.player.glideT ?? 1) >= 0.72 &&
          !api.isWallAt(S.player.x + S.player.turnBuffer.dx, S.player.y + S.player.turnBuffer.dy)
        ) {
          const { dx, dy } = S.player.turnBuffer;
          S.player.turnBuffer = null;
          const prevRepeat = S.isRepeatInput;
          S.isRepeatInput = false;
          S.player.fromHoldWalk = true;
          try {
            mazeMode.step(S, api, dx, dy);
          } finally {
            S.isRepeatInput = prevRepeat;
            S.player.fromHoldWalk = false;
          }
        }
      }

      // 3. Smooth held-key continuous walking on desktop with Pac-Man corner-turn assist
      if (!S.finished && S.heldOrder?.length) {
        let activeDir = null;
        let fallbackDir = null;
        for (let i = S.heldOrder.length - 1; i >= 0; i--) {
          const d = S.heldOrder[i];
          const vec = S.held[d] && DIR_VECTORS[d];
          if (!vec) continue;
          if (!fallbackDir) fallbackDir = d;
          if (!api.isWallAt(S.player.x + vec[0], S.player.y + vec[1])) {
            activeDir = d;
            break;
          }
        }
        activeDir = activeDir || fallbackDir;
        if (activeDir) {
          S.player.holdWalkTimer = Math.max(0, (S.player.holdWalkTimer || 0) - dt);
          if (
            S.player.holdWalkTimer <= 0 &&
            performance.now() - (S.player.lastStepTs || 0) >= Math.round(REPEAT_STEP_MIN_MS / getHeroSpeedScale(S))
          ) {
            const [hdx, hdy] = DIR_VECTORS[activeDir];
            S.player.fromHoldWalk = true;
            try {
              mazeMode.step(S, api, hdx, hdy);
            } finally {
              S.player.fromHoldWalk = false;
            }
          }
        }
      }

      // Dash cooldown + HUD readiness notification
      if (S.player.dashCooldown > 0) {
        const prevSec = Math.ceil(S.player.dashCooldown);
        S.player.dashCooldown = Math.max(0, S.player.dashCooldown - dt);
        const nextSec = Math.ceil(S.player.dashCooldown);
        const nowReady = S.player.dashCooldown <= 0;
        if (nowReady && !S.player.lastActionReady) {
          S.player.dashReadyPulse = 1.0;
        }
        if (nowReady !== S.player.lastActionReady || prevSec !== nextSec) {
          S.player.lastActionReady = nowReady;
          api.emitHud();
        }
      }
      if (S.player.dashReadyPulse > 0) {
        S.player.dashReadyPulse = Math.max(0, S.player.dashReadyPulse - dt * 2.2);
      }

      // Decay wall-bump spring, lock rattle, unlock wave, portals, and step dust
      if (S.player.bumpX) S.player.bumpX *= Math.pow(0.001, dt);
      if (S.player.bumpY) S.player.bumpY *= Math.pow(0.001, dt);
      if (Math.abs(S.player.bumpX) < 0.004) S.player.bumpX = 0;
      if (Math.abs(S.player.bumpY) < 0.004) S.player.bumpY = 0;
      if (S.lockShake > 0) S.lockShake = Math.max(0, S.lockShake - dt);
      if (S.unlockWave > 0) S.unlockWave = Math.max(0, S.unlockWave - dt * 1.4);
      if (S.unlockOrb) {
        S.unlockOrb.t += dt / (S.unlockOrb.dur || 0.48);
        if (S.unlockOrb.t >= 1) {
          api.burst(S.unlockOrb.toX, S.unlockOrb.toY, "#DFAA44");
          S.unlockOrb = null;
        }
      }
      if (S.mazePortals) {
        if (S.mazePortals.flash > 0) {
          S.mazePortals.flash = Math.max(0, S.mazePortals.flash - dt * 2.4);
        }
        if (S.mazePortals.beam) {
          S.mazePortals.beam.alpha -= dt * 2.8;
          if (S.mazePortals.beam.alpha <= 0) S.mazePortals.beam = null;
        }
      }
      if (S.stepDust?.length) {
        S.stepDust.forEach(d => {
          d.life -= dt;
        });
        S.stepDust = S.stepDust.filter(d => d.life > 0);
      }

      // Decay dash ghost trail & speed ribbon
      if (S.player.dashTrail?.length) {
        S.player.dashTrail.forEach(t => {
          t.alpha -= dt * 2.8;
        });
        S.player.dashTrail = S.player.dashTrail.filter(t => t.alpha > 0);
      }
      if (S.player.dashRibbon) {
        S.player.dashRibbon.alpha -= dt * 2.8;
        if (S.player.dashRibbon.alpha <= 0) S.player.dashRibbon = null;
      }

      // Handle queued Dash action (Space / #actionBtn)
      if (S.actionQueued) {
        S.actionQueued = false;
        performDash(S, api);
      }

      // Chase grace timer
      if (S.mode === "chase" && S.chaseGrace > 0) {
        S.chaseGrace = Math.max(0, S.chaseGrace - dt);
        if (S.chaseGrace === 0) {
          refreshChaseRadar(S);
        }
      }

      // Smooth Rush countdown timer
      if (S.mode === "rush" && !S.finished) {
        S.rushRemaining = Math.max(
          0,
          S.rushLimitSec + S.rushBonusSec - (Date.now() - S.startTs) / 1000
        );
        const secCeil = Math.ceil(S.rushRemaining);
        if (secCeil !== S.rushLastHudSec) {
          S.rushLastHudSec = secCeil;
          api.emitHud();
        }
        if (secCeil > 0 && secCeil <= 5 && secCeil < (S.rushLastTickSec ?? 6)) {
          S.rushLastTickSec = secCeil;
          global.SketchSFX?.play("click", {
            pitch: 0.92 + (6 - secCeil) * 0.08,
            volume: 0.55
          });
        } else if (secCeil > 5) {
          S.rushLastTickSec = 6;
        }
        if (S.rushFlash) {
          S.rushFlash.life -= dt;
          if (S.rushFlash.life <= 0) S.rushFlash = null;
        }
        if (S.rushRemaining <= 0) {
          api.triggerLoss("Time's up!");
        }
      }
    },

    onAction(S, api) {
      if (S.actionQueued) {
        S.actionQueued = false;
        performDash(S, api);
      }
    },

    drawUnderTiles(S, api, ctx, layout, colors, ts = performance.now()) {
      const animTs = syncAnimTs(S, ts);
      const { tile, offX, offY } = layout;

      // 1. Subtle start-pad ring + faint P watermark
      if (S.canvas?.id !== "lensCanvas") {
        const scx = offX + (S.startPos.x + 0.5) * tile;
        const scy = offY + (S.startPos.y + 0.5) * tile;
        const dark = Boolean(colors.isDarkFloor);
        ctx.save();
        ctx.fillStyle = dark ? "rgba(110, 198, 236, 0.14)" : "rgba(46, 164, 224, 0.08)";
        ctx.beginPath();
        ctx.arc(scx, scy, tile * 0.34, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = dark ? "rgba(130, 212, 246, 0.55)" : "rgba(46, 164, 224, 0.34)";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([3, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
        if (S.player.x !== S.startPos.x || S.player.y !== S.startPos.y) {
          ctx.fillStyle = dark ? "rgba(170, 226, 250, 0.72)" : "rgba(46, 164, 224, 0.45)";
          ctx.font = `800 ${Math.max(9, Math.round(tile * 0.28))}px ${UI_FONT}`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("P", scx, scy + 0.5);
        }
        ctx.restore();
      }

      // 2. Linked 2.5D Warp Portals (A <-> B) + quantum link thread
      if (S.mazePortals?.a && S.mazePortals?.b) {
        const pa = S.mazePortals.a;
        const pb = S.mazePortals.b;
        const ax = offX + (pa.x + 0.5) * tile;
        const ay = offY + (pa.y + 0.5) * tile;
        const bx = offX + (pb.x + 0.5) * tile;
        const by = offY + (pb.y + 0.5) * tile;

        ctx.save();
        ctx.strokeStyle = colors.isDarkFloor
          ? "rgba(167, 139, 250, 0.16)"
          : "rgba(139, 92, 246, 0.12)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        const flashAmt = S.mazePortals.flash || 0;
        drawPortalPad25D(ctx, ax, ay, tile, "A", animTs, flashAmt, colors);
        drawPortalPad25D(ctx, bx, by, tile, "B", animTs, flashAmt, colors);
      }

      // 3. Soft step dust puffs
      if (S.stepDust?.length) {
        ctx.save();
        S.stepDust.forEach(d => {
          ctx.globalAlpha = Math.max(0, (d.life / 0.28) * (colors.isDarkFloor ? 0.4 : 0.32));
          ctx.fillStyle = colors.isDarkFloor
            ? colors.wallTopLight || "#B4C2E2"
            : colors.isDefaultTheme
              ? "#9B6ED6"
              : colors.wallTop || "#7C74BD";
          ctx.beginPath();
          ctx.arc(offX + d.x * tile, offY + d.y * tile, d.r, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      // 4. Expanding unlock celebration ring on Treasure Lock gate
      if (S.mode === "treasure" && S.unlockWave > 0) {
        const prog = 1 - S.unlockWave;
        ctx.save();
        ctx.globalAlpha = S.unlockWave * 0.75;
        ctx.strokeStyle = "#4B9F78";
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(
          offX + (S.finishPos.x + 0.5) * tile,
          offY + (S.finishPos.y + 0.5) * tile,
          tile * (0.35 + prog * 1.4),
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      }

      // 5. Ray-clamped translucent Sight Cones in Chase mode (or dashed patrol tracks in other modes)
      if (S.mode === "chase") {
        if ((S.chaseGrace || 0) <= 0) {
          S.foes.forEach(f => {
            drawChaseSightCone(ctx, S, api, f, layout, animTs);
          });
        }
        return;
      }

      S.foes.forEach(f => {
        if (f.max > f.min) {
          ctx.save();
          ctx.strokeStyle = colors.isDarkFloor
            ? "rgba(216, 224, 248, 0.22)"
            : "rgba(110, 74, 168, 0.16)";
          ctx.setLineDash([4, 5]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          if (f.axis === "x") {
            ctx.moveTo(offX + (f.min + 0.5) * tile, offY + (f.y + 0.54) * tile);
            ctx.lineTo(offX + (f.max + 0.5) * tile, offY + (f.y + 0.54) * tile);
          } else {
            ctx.moveTo(offX + (f.x + 0.5) * tile, offY + (f.min + 0.5) * tile);
            ctx.lineTo(offX + (f.x + 0.5) * tile, offY + (f.max + 0.5) * tile);
          }
          ctx.stroke();
          ctx.restore();
        }
      });
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile, ts, colors) {
      // Keep '#' returning false so game.js renders its cached 2.5D wall stamps
      if (ch === "#") return false;
      if (ch !== "o" && ch !== "F") return false;

      const animTs = syncAnimTs(S, ts);
      const cx = px + tile / 2;
      const cy = py + tile / 2;

      if (ch === "o") {
        if (S.mode === "treasure") {
          const isFinalKey = S.coinsTotal >= 2 && S.coinsTotal - S.coinsGot === 1;
          drawOrnateBrassKey25D(ctx, api, cx, cy, py, tile, x, y, animTs, colors, isFinalKey);
          return true;
        }
        if (S.mode === "rush") {
          const urgentRush = (S.rushRemaining ?? S.rushLimitSec) <= 6 && !S.awaitingFirstMove;
          const coveredByFoe = S.foes.some(f => Math.round(f.vx) === x && Math.round(f.vy) === y);
          drawChronoHourglass25D(
            ctx,
            api,
            cx,
            cy,
            py,
            tile,
            x,
            y,
            animTs,
            colors,
            urgentRush,
            coveredByFoe
          );
          return true;
        }
        // quest & chase: 2.5D spinning faceted gold coin
        drawGoldCoin25D(ctx, api, cx, cy, py, tile, x, y, animTs, colors);
        return true;
      }

      // ch === "F" across ALL 4 maze modes
      if (S.mode === "treasure") {
        const locked = api.isGoalLocked();
        const rem = Math.max(0, S.coinsTotal - S.coinsGot);
        drawVaultGate25D(
          ctx,
          api,
          cx,
          cy,
          px,
          py,
          tile,
          rem,
          animTs,
          colors,
          locked,
          S.lockShake || 0
        );
        return true;
      }

      const showThreeStarCrown =
        S.mode === "quest" && !S.finished && S.coinsTotal >= 2 && S.coinsGot >= S.coinsTotal;
      drawMazeFinishBeacon25D(ctx, api, cx, cy, px, py, tile, animTs, colors, showThreeStarCrown);
      return true;
    },

    drawActors(S, api, ctx, layout, colors, ts = performance.now()) {
      const animTs = syncAnimTs(S, ts);
      const { tile, offX, offY } = layout;

      // 1. Active Warp Portal Lightning Beam (A <-> B)
      if (S.mazePortals?.beam && S.mazePortals.beam.alpha > 0) {
        const bm = S.mazePortals.beam;
        const x1 = offX + bm.x1 * tile;
        const y1 = offY + bm.y1 * tile;
        const x2 = offX + bm.x2 * tile;
        const y2 = offY + bm.y2 * tile;
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2 - Math.max(16, tile * 0.65);

        ctx.save();
        ctx.lineCap = "round";
        const beamGrad = ctx.createLinearGradient(x1, y1, x2, y2);
        beamGrad.addColorStop(0, "#38BDF8");
        beamGrad.addColorStop(0.5, "#F8FAFC");
        beamGrad.addColorStop(1, "#C084FC");

        ctx.globalAlpha = Math.max(0, bm.alpha * 0.45);
        ctx.strokeStyle = "#8B5CF6";
        ctx.lineWidth = Math.max(6, tile * 0.22);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(mx, my, x2, y2);
        ctx.stroke();

        ctx.globalAlpha = Math.max(0, bm.alpha * 0.92);
        ctx.strokeStyle = beamGrad;
        ctx.lineWidth = Math.max(2.5, tile * 0.085);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.quadraticCurveTo(mx, my, x2, y2);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Dash speed ribbon + sculpted hooded afterimage trail
      if (S.player.dashRibbon) {
        const rb = S.player.dashRibbon;
        const ribbonCol = colors.isDefaultTheme
          ? "#8D75BF"
          : colors.wallTopLight || colors.wallTop || "#8D75BF";
        ctx.save();
        ctx.globalAlpha = Math.max(0, rb.alpha * 0.4);
        ctx.strokeStyle = ribbonCol;
        ctx.lineWidth = Math.max(8, tile * 0.34);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(offX + rb.fromX * tile, offY + rb.fromY * tile);
        ctx.lineTo(offX + rb.toX * tile, offY + rb.toY * tile);
        ctx.stroke();
        ctx.restore();
      }
      if (S.player.dashTrail?.length) {
        S.player.dashTrail.forEach(t => {
          const tx = offX + (t.x + 0.5) * tile;
          const ty = offY + (t.y + 0.5) * tile;
          const tr = tile * 0.27;
          ctx.save();
          ctx.translate(tx, ty);
          ctx.globalAlpha = Math.max(0, t.alpha * 0.46);
          const echoGrad = ctx.createLinearGradient(-tr, -tr, tr, tr);
          echoGrad.addColorStop(0, "#7DD3FC");
          echoGrad.addColorStop(1, "#8D75BF");
          ctx.fillStyle = echoGrad;
          ctx.beginPath();
          ctx.moveTo(0, -tr * 1.05);
          ctx.bezierCurveTo(tr * 0.9, -tr * 0.85, tr, tr * 0.3, tr * 0.82, tr * 0.78);
          ctx.quadraticCurveTo(0, tr * 0.94, -tr * 0.82, tr * 0.78);
          ctx.bezierCurveTo(-tr, tr * 0.3, -tr * 0.9, -tr * 0.85, 0, -tr * 1.05);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        });
      }

      // 3. Hovering 2.5D Patrol Sentinels
      S.foes.forEach((f, idx) => {
        const bobMag = Math.abs(Math.sin(animTs / 210 + idx));
        const fx = offX + (f.vx + 0.5) * tile;
        const baseFy = offY + (f.vy + 0.5) * tile;
        const fy = baseFy - bobMag * (tile * 0.08);

        const fShadowScale = 1 - bobMag * 0.14;
        api.drawGroundShadow?.(
          fx + 1.5,
          offY + (f.vy + 0.8) * tile,
          tile * 0.26 * fShadowScale,
          tile * 0.095 * fShadowScale,
          S.hasBackdrop || colors.isDarkFloor ? 0.34 : 0.22
        );

        if (S.mode === "chase") {
          const inGrace = (S.chaseGrace || 0) > 0;
          const pulse = 1 + Math.sin(animTs / 200 + idx) * 0.11;
          ctx.save();
          if (inGrace) {
            const frac = Math.max(0, Math.min(1, S.chaseGrace / CHASE_GRACE_SEC));
            ctx.strokeStyle = "rgba(223, 170, 68, 0.26)";
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(fx, fy, tile * 0.38, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = "rgba(223, 170, 68, 0.88)";
            ctx.lineWidth = 2.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(fx, fy, tile * 0.38, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
            ctx.stroke();
          } else {
            ctx.strokeStyle = "rgba(207, 109, 126, 0.56)";
            ctx.lineWidth = 1.9;
            ctx.beginPath();
            ctx.arc(fx, fy, tile * 0.37 * pulse, 0, Math.PI * 2);
            ctx.stroke();

            const ddx = (f.nextX ?? f.x) - f.x;
            const ddy = (f.nextY ?? f.y) - f.y;
            if (ddx !== 0 || ddy !== 0) {
              const cang = Math.atan2(ddy, ddx);
              const cOrbit = tile * 0.36;
              const csz = Math.max(3.2, tile * 0.09);
              ctx.save();
              ctx.translate(fx + Math.cos(cang) * cOrbit, fy + Math.sin(cang) * cOrbit);
              ctx.rotate(cang);
              ctx.fillStyle = "rgba(207, 109, 126, 0.96)";
              ctx.strokeStyle = "rgba(255, 255, 255, 0.94)";
              ctx.lineWidth = 1.5;
              ctx.lineJoin = "round";
              ctx.beginPath();
              ctx.moveTo(csz, 0);
              ctx.lineTo(-csz * 0.65, -csz * 0.74);
              ctx.lineTo(-csz * 0.65, csz * 0.74);
              ctx.closePath();
              ctx.stroke();
              ctx.fill();
              ctx.restore();
            }
          }
          ctx.restore();
        } else if ((S.foeRespawnGrace || 0) > 0) {
          const frac = Math.max(0, Math.min(1, S.foeRespawnGrace / FOE_RESPAWN_GRACE_SEC));
          ctx.save();
          ctx.strokeStyle = "rgba(223, 170, 68, 0.72)";
          ctx.lineWidth = 2.1;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.36, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
          ctx.stroke();
          ctx.restore();
        } else if (S.canvas?.id !== "lensCanvas" && f.max > f.min) {
          const nextDir =
            f.axis === "x"
              ? f.x + f.dir < f.min || f.x + f.dir > f.max
                ? -f.dir
                : f.dir
              : f.y + f.dir < f.min || f.y + f.dir > f.max
                ? -f.dir
                : f.dir;
          const pdx = f.axis === "x" ? nextDir : 0;
          const pdy = f.axis === "y" ? nextDir : 0;
          const pang = Math.atan2(pdy, pdx);
          const pOrbit = tile * 0.35;
          const psz = Math.max(3, tile * 0.085);
          ctx.save();
          ctx.translate(fx + Math.cos(pang) * pOrbit, fy + Math.sin(pang) * pOrbit);
          ctx.rotate(pang);
          ctx.fillStyle = "rgba(207, 109, 126, 0.92)";
          ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
          ctx.lineWidth = 1.4;
          ctx.lineJoin = "round";
          ctx.beginPath();
          ctx.moveTo(psz, 0);
          ctx.lineTo(-psz * 0.65, -psz * 0.72);
          ctx.lineTo(-psz * 0.65, psz * 0.72);
          ctx.closePath();
          ctx.stroke();
          ctx.fill();
          ctx.restore();
        }

        drawMazeSentinel25D(ctx, fx, fy, tile, f, idx, S, colors, animTs);
      });

      // 4. Player Hero (custom kid sticker if present, else Procedural 2.5D Hooded Explorer)
      const hopSine = Math.sin(S.player.hop * Math.PI);
      const idleBob = Math.sin(animTs / 340) * (tile * 0.032);
      const hopAmp = S.heldOrder?.length ? tile * 0.065 : tile * 0.12;
      const hopOffset = hopSine * hopAmp - idleBob;
      const basePx = offX + (S.player.vx + (S.player.bumpX || 0) + 0.5) * tile;
      const basePy = offY + (S.player.vy + (S.player.bumpY || 0) + 0.5) * tile;
      const px = basePx;
      const py = basePy - hopOffset;

      const hShadowScale = Math.max(
        0.72,
        1 - hopSine * (S.heldOrder?.length ? 0.14 : 0.22) + (idleBob / Math.max(1, tile)) * 0.8
      );
      api.drawGroundShadow?.(
        basePx + 1.5,
        offY + (S.player.vy + (S.player.bumpY || 0) + 0.81) * tile,
        tile * 0.29 * hShadowScale,
        tile * 0.105 * hShadowScale,
        S.hasBackdrop || colors.isDarkFloor ? 0.36 : 0.22
      );

      // Danger pulse halo in Chase when a sentinel is <= 2 steps away
      if (
        S.mode === "chase" &&
        (S.chaseGrace || 0) <= 0 &&
        (S.chaseMinDist ?? 99) <= 2 &&
        !S.finished
      ) {
        const alertPulse = 1 + Math.sin(animTs / 140) * 0.14;
        ctx.save();
        ctx.strokeStyle = "rgba(229, 72, 91, 0.55)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(px, py, tile * 0.44 * alertPulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Dash-ready recharge ring pulse & live in-world Dash radial cooldown arc
      if ((S.player.dashReadyPulse || 0) > 0) {
        const prog = 1 - S.player.dashReadyPulse;
        ctx.save();
        ctx.globalAlpha = S.player.dashReadyPulse * 0.68;
        ctx.strokeStyle = colors.isDefaultTheme ? "#8D75BF" : colors.wallTop || "#8D75BF";
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(px, py, tile * (0.36 + prog * 0.36), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      } else if (S.canvas?.id !== "lensCanvas" && (S.player.dashCooldown || 0) > 0) {
        const pct = Math.max(0, Math.min(1, 1 - S.player.dashCooldown / DASH_COOLDOWN_SEC));
        const arcR = tile * 0.38;
        ctx.save();
        ctx.strokeStyle = colors.isDarkFloor
          ? "rgba(255, 255, 255, 0.2)"
          : "rgba(131, 104, 174, 0.2)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(px, py, arcR, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = colors.isDefaultTheme
          ? "#8D75BF"
          : colors.wallTopLight || colors.wallTop || "#8D75BF";
        ctx.lineWidth = 2.6;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(px, py, arcR, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * pct);
        ctx.stroke();
        ctx.restore();
      }

      // Respawn / warp invulnerability shield ring
      if ((S.player.invulnTimer || 0) > 0) {
        const shieldAlpha =
          Math.min(1, S.player.invulnTimer / 0.3) * (0.55 + Math.sin(animTs / 65) * 0.25);
        ctx.save();
        ctx.globalAlpha = Math.max(0.15, shieldAlpha);
        ctx.strokeStyle = "#5B9B7E";
        ctx.fillStyle = "rgba(91, 155, 126, 0.16)";
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(px, py, tile * 0.43, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(px, py);
      const squashAmt = S.heldOrder?.length ? 0.045 : 0.08;
      if (hopSine > 0.01) {
        ctx.scale(1 - hopSine * squashAmt, 1 + hopSine * (squashAmt * 1.1));
      }

      if (hasCustomHeroImage(S)) {
        ctx.strokeStyle = colors.heroCol;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.36, 0, Math.PI * 2);
        ctx.stroke();
        api.drawHero(0, 0, tile * 0.48, 0);
      } else {
        drawMazeExplorer25D(ctx, tile, S, colors, animTs);
      }
      ctx.restore();

      // Directional mini-arrow chevron previewing the exact Dash launch direction
      if (S.canvas?.id !== "lensCanvas" && (S.player.faceX || S.player.faceY)) {
        const effDash = getEffectiveDashDir(S, api);
        const ang = Math.atan2(effDash.dy, effDash.dx);
        const orbit = tile * 0.42;
        const dashCol = colors.isDarkFloor
          ? colors.wallTopLight || "#B5C5F0"
          : colors.isDefaultTheme
            ? "#7A5FA8"
            : colors.wallTop || "#7A5FA8";
        const ready = (S.player.dashCooldown || 0) <= 0;
        const sz = Math.max(4, tile * 0.105);
        ctx.save();
        ctx.translate(px + Math.cos(ang) * orbit, py + Math.sin(ang) * orbit);
        ctx.rotate(ang);
        ctx.globalAlpha = ready ? 0.96 : 0.46;
        ctx.fillStyle = dashCol;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.96)";
        ctx.lineWidth = 1.9;
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(sz, 0);
        ctx.lineTo(-sz * 0.65, -sz * 0.78);
        ctx.lineTo(-sz * 0.65, sz * 0.78);
        ctx.closePath();
        ctx.stroke();
        ctx.fill();
        ctx.restore();
      }

      // 5. Treasure Lock flying magic unlock orb arcing from final key to Gate F
      if (S.mode === "treasure" && S.unlockOrb) {
        const orb = S.unlockOrb;
        const t = Math.max(0, Math.min(1, orb.t));
        const ease = 1 - Math.pow(1 - t, 3);
        const arcLift = Math.sin(t * Math.PI) * Math.max(18, tile * 0.9);
        const ox = offX + (orb.fromX + (orb.toX - orb.fromX) * ease) * tile;
        const oy = offY + (orb.fromY + (orb.toY - orb.fromY) * ease) * tile - arcLift;
        ctx.save();
        for (let k = 1; k <= 4; k++) {
          const tt = Math.max(0, t - k * 0.065);
          const te = 1 - Math.pow(1 - tt, 3);
          const tl = Math.sin(tt * Math.PI) * Math.max(18, tile * 0.9);
          const tx = offX + (orb.fromX + (orb.toX - orb.fromX) * te) * tile;
          const ty = offY + (orb.fromY + (orb.toY - orb.fromY) * te) * tile - tl;
          ctx.globalAlpha = Math.max(0, (1 - k * 0.22) * 0.65);
          ctx.fillStyle = k % 2 === 0 ? "#DFAA44" : "#5B9B7E";
          ctx.beginPath();
          ctx.arc(tx, ty, Math.max(2.5, tile * (0.14 - k * 0.02)), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "rgba(91, 155, 126, 0.3)";
        ctx.beginPath();
        ctx.arc(ox, oy, tile * 0.24, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#FFF7D6";
        ctx.strokeStyle = "#DFAA44";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ox, oy, Math.max(5, tile * 0.13), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    },

    drawOverlay(S, api, ctx, layout, colors, ts = performance.now()) {
      if (S.canvas?.id === "lensCanvas") return;
      const animTs = syncAnimTs(S, ts);
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const boardW = cols * tile;
      const boardH = rows * tile;
      const topBarY =
        offY >= 34
          ? Math.max(8, Math.round(offY - 30))
          : offY >= 26
            ? Math.max(4, Math.round((offY - 24) / 2))
            : Math.max(6, offY + 4);
      const bottomMargin = S.canvas.height - (offY + boardH);
      const bottomBarY =
        bottomMargin >= 34
          ? Math.min(S.canvas.height - 28, Math.round(offY + boardH + 8))
          : bottomMargin >= 26
            ? Math.min(S.canvas.height - 26, Math.round(offY + boardH + (bottomMargin - 22) / 2))
            : Math.min(S.canvas.height - 26, offY + boardH - 26);

      // 1. Rush visible countdown bar & urgency vignette
      if (S.mode === "rush" && !S.finished) {
        const rem = Math.max(0, S.rushRemaining ?? S.rushLimitSec);
        const maxT = Math.max(S.rushLimitSec || 20, rem);
        const pct = Math.max(0, Math.min(1, rem / maxT));
        const urgent = rem <= 6;
        const barColor = urgent ? "#D45B6C" : pct < 0.45 ? "#DAA646" : "#5B9B7E";

        if (urgent) {
          const pulse = 0.08 + Math.abs(Math.sin(animTs / 190)) * 0.12;
          ctx.save();
          ctx.strokeStyle = `rgba(212, 91, 108, ${pulse.toFixed(3)})`;
          ctx.lineWidth = 10;
          ctx.strokeRect(5, 5, S.canvas.width - 10, S.canvas.height - 10);
          ctx.restore();
        }

        const barW = Math.max(124, Math.min(240, Math.max(boardW - 24, S.canvas.width * 0.46)));
        const barH = 25;
        const bx = S.canvas.width / 2 - barW / 2;
        const by = topBarY;

        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
        ctx.shadowColor = "rgba(35, 34, 43, 0.14)";
        ctx.shadowBlur = 8;
        roundRectPath(ctx, bx, by, barW, barH, 12.5);
        ctx.fill();
        ctx.shadowColor = "transparent";

        ctx.fillStyle = "rgba(35, 34, 43, 0.08)";
        roundRectPath(ctx, bx + 3, by + 3, barW - 6, barH - 6, 9.5);
        ctx.fill();

        ctx.fillStyle = barColor;
        roundRectPath(ctx, bx + 3, by + 3, Math.max(10, (barW - 6) * pct), barH - 6, 9.5);
        ctx.fill();

        const timeText = `${rem.toFixed(1)}s`;
        const chipW = 74;
        const chipCx = bx + barW / 2;
        const chipCy = by + barH / 2;
        ctx.fillStyle = "rgba(255, 255, 255, 0.95)";
        roundRectPath(ctx, chipCx - chipW / 2, by + 3, chipW, barH - 6, 9);
        ctx.fill();
        if (urgent) {
          ctx.strokeStyle = `rgba(229, 72, 91, ${(0.45 + Math.abs(Math.sin(animTs / 160)) * 0.5).toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        const timeColor = urgent ? "#B91C2C" : "#23222B";
        drawMiniClock(ctx, chipCx - 22, chipCy, 5.2, timeColor);
        ctx.font = `700 12px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = timeColor;
        ctx.fillText(timeText, chipCx + 7, chipCy + 0.5);

        if (S.rushFlash) {
          const fitsRight = bx + barW + 58 < S.canvas.width;
          const fx = fitsRight ? bx + barW + 8 : S.canvas.width / 2 - 23;
          const fy = fitsRight ? by + 2 : by + barH + 4;
          ctx.fillStyle = S.rushFlash.color;
          roundRectPath(ctx, fx, fy, 46, barH - 4, 10);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = `700 11.5px ${UI_FONT}`;
          ctx.fillText(S.rushFlash.text, fx + 23, fy + (barH - 4) / 2 + 0.5);
        }
        ctx.restore();
      }

      // 2. Treasure key progress badge (vector key / lock icon + crisp DM Sans typography)
      let centerTopBadgeRight = 0;
      if (S.mode === "treasure" && !S.finished) {
        const unlocked = !api.isGoalLocked();
        const label = unlocked ? "Gate Unlocked!" : `Keys ${S.coinsGot} / ${S.coinsTotal}`;
        const pillW = unlocked ? 138 : 118;
        const px = S.canvas.width / 2 - pillW / 2;
        const py = topBarY;
        const popScale = 1 + Math.sin((S.treasureBadgePulse || 0) * Math.PI) * 0.08;
        centerTopBadgeRight = px + pillW;

        const fgCol = unlocked ? "#266D4D" : "#7A4F07";
        ctx.save();
        ctx.translate(px + pillW / 2, py + 12);
        if (popScale > 1.005) ctx.scale(popScale, popScale);
        ctx.fillStyle = unlocked ? "rgba(234, 247, 238, 0.96)" : "rgba(253, 246, 228, 0.96)";
        ctx.strokeStyle = unlocked ? "rgba(75, 159, 120, 0.45)" : "rgba(229, 169, 60, 0.5)";
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, -pillW / 2, -12, pillW, 24, 12);
        ctx.fill();
        ctx.stroke();

        if (unlocked) {
          drawMiniLock(ctx, -pillW / 2 + 17, 0.5, 5.2, fgCol, true);
        } else {
          drawMiniKey(ctx, -pillW / 2 + 18, 0, 5.5, fgCol);
        }

        ctx.fillStyle = fgCol;
        ctx.font = `700 11.5px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 7, 0.5);
        ctx.restore();
      }

      // 3. Chase live radar status badge
      if (S.mode === "chase" && !S.finished) {
        const noFoes = S.foes.length === 0;
        const inGrace = !noFoes && (S.chaseGrace || 0) > 0;
        const inDanger = !noFoes && !inGrace && (S.chaseMinDist ?? 99) <= 2;
        const label = noFoes
          ? "Clear Path!"
          : inGrace
            ? `Head start ${Math.ceil(S.chaseGrace)}s`
            : inDanger
              ? "Monster close!"
              : "Monsters hunting";
        const pillW = noFoes ? 116 : inGrace ? 148 : 148;
        const px = S.canvas.width / 2 - pillW / 2;
        const py = topBarY;
        centerTopBadgeRight = px + pillW;

        const fgCol = noFoes ? "#266D4D" : inGrace ? "#8A5B0B" : inDanger ? "#B91C2C" : "#9F3249";
        ctx.save();
        ctx.fillStyle = noFoes
          ? "rgba(234, 247, 238, 0.96)"
          : inGrace
            ? "rgba(253, 246, 228, 0.96)"
            : inDanger
              ? "rgba(253, 232, 236, 0.98)"
              : "rgba(255, 255, 255, 0.95)";
        ctx.strokeStyle = noFoes
          ? "rgba(75, 159, 120, 0.5)"
          : inGrace
            ? "rgba(229, 169, 60, 0.55)"
            : inDanger
              ? "rgba(229, 72, 91, 0.72)"
              : "rgba(222, 107, 125, 0.4)";
        ctx.lineWidth = 1.5;
        roundRectPath(ctx, px, py, pillW, 24, 12);
        ctx.fill();
        ctx.stroke();

        const iconX = px + 17;
        const iconY = py + 12;
        if (inDanger) {
          drawMiniAlertDiamond(ctx, iconX, iconY, 5.8, fgCol);
        } else if (inGrace) {
          drawMiniRadarIcon(ctx, iconX, iconY, 5.4, fgCol, "sprint");
        } else if (noFoes) {
          drawMiniRadarIcon(ctx, iconX, iconY, 5.2, fgCol, "spark");
        } else {
          drawMiniRadarIcon(ctx, iconX, iconY, 5.4, fgCol, "eye");
        }

        ctx.fillStyle = fgCol;
        ctx.font = `700 11.5px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, px + pillW / 2 + 7, py + 12.5);
        ctx.restore();
      }

      // 3b. Live Coin Combo meter pill
      if (!S.finished && (S.coinStreak || 0) >= 2 && (S.coinStreakTimer || 0) > 0) {
        const pct = Math.max(0, Math.min(1, S.coinStreakTimer / COIN_COMBO_WINDOW_SEC));
        const streak = S.coinStreak;
        const comboTint = streak >= 4 ? "#7A5FA8" : streak === 3 ? "#C7644E" : "#D98A1C";
        const pillW = 86;
        const pillH = 22;
        const desiredTopX = Math.min(S.canvas.width - pillW - 10, offX + boardW - pillW - 4);
        const rushBarRight =
          S.mode === "rush"
            ? S.canvas.width / 2 +
              Math.max(124, Math.min(240, Math.max(boardW - 24, S.canvas.width * 0.46))) / 2 +
              56
            : centerTopBadgeRight;
        const fitsTopRight = offY >= 28 && desiredTopX > rushBarRight + 8;
        const cxPill = fitsTopRight
          ? desiredTopX
          : isStageActionBtnVisible()
            ? desiredTopX
            : Math.max(10, offX + 4);
        const cyPill = fitsTopRight ? topBarY + 1 : bottomBarY;

        ctx.save();
        ctx.fillStyle = "rgba(255, 252, 242, 0.96)";
        ctx.strokeStyle = comboTint;
        ctx.lineWidth = 1.4;
        roundRectPath(ctx, cxPill, cyPill, pillW, pillH, 11);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = comboTint;
        ctx.globalAlpha = 0.22;
        roundRectPath(ctx, cxPill + 2, cyPill + 2, Math.max(6, (pillW - 4) * pct), pillH - 4, 9);
        ctx.fill();
        ctx.globalAlpha = 1;

        drawMiniBolt(ctx, cxPill + 18, cyPill + pillH / 2, 5.2, comboTint);
        ctx.fillStyle = comboTint;
        ctx.font = `800 11.5px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${streak}x!`, cxPill + pillW / 2 + 6, cyPill + pillH / 2 + 0.5);
        ctx.restore();
      }

      // 4. Ready-to-start prompt OR compact tappable Dash badge
      S.dashPillRect = null;
      if (!S.finished && S.awaitingFirstMove && !S.paused) {
        const isRush = S.mode === "rush";
        const promptText = isRush
          ? S.canvas.width < 420
            ? "Tap to start clock!"
            : "Move to start the clock!"
          : S.canvas.width < 420
            ? "Tap or swipe to start"
            : "Move, swipe, or tap to start";
        const pillW = S.canvas.width < 420 ? 178 : isRush ? 198 : 216;
        const pillH = 24;
        const px = S.canvas.width / 2 - pillW / 2;
        const py = bottomBarY;
        const pulse = 0.92 + Math.sin(animTs / 340) * 0.08;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
        ctx.strokeStyle = colors.isDefaultTheme
          ? "rgba(131, 104, 174, 0.42)"
          : "rgba(35, 34, 43, 0.22)";
        ctx.lineWidth = 1.4;
        ctx.shadowColor = "rgba(86, 52, 145, 0.14)";
        ctx.shadowBlur = 8;
        roundRectPath(ctx, px, py, pillW, pillH, 12);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.stroke();

        drawMiniRadarIcon(ctx, px + 16, py + pillH / 2, 4.8, "#7A5FA8", "spark");
        ctx.fillStyle = "#342852";
        ctx.font = `700 11.5px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(promptText, px + pillW / 2 + 6, py + pillH / 2 + 0.5);
        ctx.restore();
      } else if (
        !S.finished &&
        !S.awaitingFirstMove &&
        boardW >= 220 &&
        !isStageActionBtnVisible()
      ) {
        const cd = Math.max(0, S.player.dashCooldown || 0);
        const ready = cd <= 0;
        const accent = colors.isDefaultTheme ? "#7A5FA8" : colors.wallTop || "#7A5FA8";
        const pillW = 98;
        const pillH = 22;
        const dx = Math.min(S.canvas.width - pillW - 10, offX + boardW - pillW - 4);
        const dy = bottomBarY;
        S.dashPillRect = { x: dx, y: dy, w: pillW, h: pillH };
        const fgCol = ready ? colors.accentInk || "#FFFFFF" : "#3E3068";

        ctx.save();
        ctx.fillStyle = ready ? accent : "rgba(255, 255, 255, 0.94)";
        ctx.strokeStyle = ready ? "rgba(35, 34, 43, 0.18)" : "rgba(131, 104, 174, 0.36)";
        ctx.lineWidth = 1.25;
        roundRectPath(ctx, dx, dy, pillW, pillH, 11);
        ctx.fill();
        ctx.stroke();

        if (!ready) {
          const fillPct = 1 - cd / DASH_COOLDOWN_SEC;
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = accent;
          roundRectPath(ctx, dx + 2, dy + 2, Math.max(4, (pillW - 4) * fillPct), pillH - 4, 9);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        drawMiniBolt(ctx, dx + 15, dy + pillH / 2, 5.2, fgCol);
        ctx.fillStyle = fgCol;
        ctx.font = `700 11px ${UI_FONT}`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(
          ready ? "Dash Ready" : `Dash ${Math.ceil(cd)}s`,
          dx + pillW / 2 + 6,
          dy + pillH / 2 + 0.5
        );
        ctx.restore();
      }
    }
  };

  global.SketchModes.quest = mazeMode;
  global.SketchModes.treasure = mazeMode;
  global.SketchModes.chase = mazeMode;
  global.SketchModes.rush = mazeMode;
})(window);
