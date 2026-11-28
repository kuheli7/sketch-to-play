/**
 * Sketch-to-Play Drift Racer Mode (60fps)
 * Registered on window.SketchModes.racer.
 * Renders tracks as a full-bleed top-down racing circuit (mowed grass stadium,
 * smooth rounded dark asphalt roadway, F1 red-and-white kerbs, dashed centerlines,
 * neon directional boost pads, checkered finish gantry — zero square maze blocks).
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const CARDINAL_DIRS = [
    [1, 0, 0],
    [0, 1, Math.PI / 2],
    [-1, 0, Math.PI],
    [0, -1, -Math.PI / 2]
  ];

  // Unicode vehicle emojis that face LEFT by default in standard emoji fonts
  const LEFT_FACING_VEHICLES = new Set([
    "🏎️", "🏎", "🚗", "🚕", "🚙", "🚌", "🚎", "🚓", "🚑", "🚒",
    "🚐", "🛻", "🚚", "🚛", "🚜", "🛺", "🚲", "🛴", "🛵", "🏍️",
    "🏍", "🛷", "🚂", "🚃", "🚋", "🚊", "🚝", "🚞", "🚄", "🚅",
    "🚆", "🚤", "🛥️", "🛥", "🚢"
  ]);

  const COUNTDOWN_BEAT_SEC = 0.52;
  const COUNTDOWN_TOTAL_SEC = COUNTDOWN_BEAT_SEC * 3;
  const GO_BANNER_SEC = 0.72;
  const DRIFT_CHARGE_SEC = 0.55;
  const SUPER_DRIFT_EXTRA_SEC = 0.65;
  const GHOST_SAMPLE_SEC = 0.12;
  const MAX_GHOST_SAMPLES = 1000;
  // In-memory per-track session best-lap ghosts (zero servers/storage; survives Play Again & Restart)
  const sessionGhosts = new Map();

  function getTrackKey(sourceGrid) {
    return Array.isArray(sourceGrid) ? sourceGrid.join("\n") : "";
  }

  function saveSessionGhost(trackKey, lapSec, samples, cpSec = null, originKind = "start") {
    if (!trackKey || !Array.isArray(samples) || samples.length < 2) return null;
    const existing = sessionGhosts.get(trackKey) || {
      bestLapSec: null,
      startGhost: null,
      lapGhost: null
    };
    const slotKey = originKind === "lap" ? "lapGhost" : "startGhost";
    const prevSlot = existing[slotKey];
    if (!prevSlot || lapSec < prevSlot.lapSec) {
      existing[slotKey] = {
        lapSec,
        cpSec: typeof cpSec === "number" && Number.isFinite(cpSec) && cpSec > 0 ? cpSec : null,
        samples: samples.slice()
      };
    }
    if (existing.bestLapSec === null || lapSec < existing.bestLapSec) {
      existing.bestLapSec = lapSec;
    }
    if (sessionGhosts.size >= 12 && !sessionGhosts.has(trackKey)) {
      const oldestKey = sessionGhosts.keys().next().value;
      sessionGhosts.delete(oldestKey);
    }
    sessionGhosts.set(trackKey, existing);
    return existing;
  }

  function getActiveGhost(car) {
    const store = car?.ghostStore;
    if (!store) return car?.bestGhost || null;
    if (car.lap > 1 && car.separateLapOrigin) {
      return store.lapGhost || store.startGhost || null;
    }
    return store.startGhost || store.lapGhost || null;
  }

  function sampleGhostPose(ghost, lapTimeSec) {
    if (!ghost || !Array.isArray(ghost.samples) || ghost.samples.length < 2) return null;
    const pts = ghost.samples;
    const last = pts[pts.length - 1];
    if (lapTimeSec <= pts[0].t) {
      return { x: pts[0].x, y: pts[0].y, a: pts[0].a, fade: 1 };
    }
    if (lapTimeSec >= last.t) {
      const over = lapTimeSec - last.t;
      if (over > 0.75) return null;
      return { x: last.x, y: last.y, a: last.a, fade: Math.max(0, 1 - over / 0.75) };
    }
    // Binary search for bracketing samples
    let lo = 0;
    let hi = pts.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (pts[mid].t <= lapTimeSec) lo = mid;
      else hi = mid;
    }
    const p0 = pts[lo];
    const p1 = pts[hi];
    const span = Math.max(0.0001, p1.t - p0.t);
    const k = Math.max(0, Math.min(1, (lapTimeSec - p0.t) / span));
    return {
      x: p0.x + (p1.x - p0.x) * k,
      y: p0.y + (p1.y - p0.y) * k,
      a: lerpAngle(p0.a, p1.a, k),
      fade: 1
    };
  }

  function hash2(x, y, salt = 0) {
    let n = (Math.imul(x + 37, 374761393) ^ Math.imul(y + 91, 668265263) ^ Math.imul(salt + 13, 2147483647)) >>> 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  }

  const NITRO_CHAIN_PITCH = [1.0, 1.12, 1.26, 1.41, 1.59];

  function playSfx(name, opts) {
    try {
      if (opts !== undefined) {
        global.SketchSFX?.play?.(name, opts);
      } else {
        global.SketchSFX?.play?.(name);
      }
    } catch {
      // Audio is optional
    }
  }

  function formatLapTime(sec) {
    const clamped = Math.max(0, Number(sec) || 0);
    const mins = Math.floor(clamped / 60);
    const rem = clamped - mins * 60;
    const whole = Math.floor(rem);
    const tenths = Math.floor((rem - whole) * 10);
    return `${mins}:${String(whole).padStart(2, "0")}.${tenths}`;
  }

  function isLeftFacingVehicle(emoji) {
    if (!emoji || typeof emoji !== "string") return false;
    return LEFT_FACING_VEHICLES.has(emoji) || LEFT_FACING_VEHICLES.has(emoji.replace(/\uFE0F/g, ""));
  }

  function smartPopup(S, api, gx, gy, text, color) {
    // Avoid floating into top HUD pills or pale sky above row 1, AND vertically stack simultaneous popups
    const nearTop = gy < 2.2;
    let yOff = nearTop ? 0.74 : -0.38;
    const layout = typeof api.getLayout === "function" ? api.getLayout() : null;
    if (layout && Array.isArray(S?.popups) && S.popups.length) {
      const { tile, offX, offY } = layout;
      const stepDir = nearTop ? 0.56 : -0.56;
      const baseX = offX + gx * tile;
      for (let tries = 0; tries < 4; tries++) {
        const candY = offY + (gy + yOff) * tile;
        const collides = S.popups.some(
          p => p.life > 12 && Math.abs(p.x - baseX) < tile * 2.1 && Math.abs(p.y - candY) < tile * 0.52
        );
        if (!collides) break;
        yOff += stepDir;
      }
    }
    if (typeof api.addPopup === "function") {
      api.addPopup(gx, gy + yOff, text, color);
    } else {
      api.pop?.(gx, gy + yOff, text);
    }
  }

  function normalizeAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function lerpAngle(cur, target, t) {
    const diff = normalizeAngle(target - cur);
    return cur + diff * Math.min(1, Math.max(0, t));
  }

  function spawnRing(car, gx, gy, color, maxRadius = 0.95, duration = 0.42) {
    if (!car || !car.effects) return;
    car.effects.push({
      x: gx,
      y: gy,
      color,
      life: duration,
      maxLife: duration,
      maxRadius
    });
    if (car.effects.length > 24) car.effects.splice(0, car.effects.length - 24);
  }

  function hasActiveBackdrop(S, colors, api) {
    if (isExternalStageBackdrop(S)) {
      return true;
    }
    if (api && typeof api.hasBackdrop === "function" && api.hasBackdrop()) {
      return true;
    }
    const img =
      S?.backdrop || S?.backdropImage || S?.backdropImg || S?.bgImage || S?.bgImg || null;
    if (img) {
      const w = img.naturalWidth !== undefined ? img.naturalWidth : img.width;
      const h = img.naturalHeight !== undefined ? img.naturalHeight : img.height;
      if (w > 0 && h > 0) return true;
    }
    return Boolean(S?.hasBackdrop || colors?.hasBackdrop);
  }

  function isExternalStageBackdrop(S) {
    if (S?.backdropExternal) return true;
    if (S?.canvas?.id === "lensCanvas") return false;
    if (!document.body?.classList?.contains("is-stage-mode")) return false;
    const stageBg = document.getElementById("stageBackdrop");
    return Boolean(stageBg);
  }

  function resolveBackdropAlpha(S, colors, api, ts, advanceFade = false) {
    if (!hasActiveBackdrop(S, colors, api)) {
      if (advanceFade && S?.car) {
        S.car.extBackdropAlpha = 0;
        S.car.extBackdropLastTs = null;
      }
      return 0;
    }

    // In Full-Screen Stage mode (#stageBackdrop gradient, ambient motes, SketchScene3D, or painted art),
    // game.js keeps S.backdropAlpha at 0 to avoid double-painting a 2D backdrop.
    // Snap cleanly on entry so zero boxed grass rectangle flashes before Three.js or /api/art finishes loading!
    if (isExternalStageBackdrop(S)) {
      const externalDirect =
        typeof S?.backdropAlpha === "number" ? Math.max(0, Math.min(1, S.backdropAlpha)) : 0;
      if (externalDirect >= 0.99 || !S?.car) return 1;
      const car = S.car;
      if (advanceFade) {
        const now = typeof ts === "number" && Number.isFinite(ts) ? ts : performance.now();
        if (car.extBackdropLastTs === null) {
          car.extBackdropAlpha = 1;
          car.extBackdropLastTs = now;
        } else {
          const dtSec = Math.max(0.016, Math.min(0.08, (now - car.extBackdropLastTs) / 1000));
          car.extBackdropLastTs = now;
          car.extBackdropAlpha = Math.min(1, (car.extBackdropAlpha || 0) + dtSec * 2.1);
        }
      }
      return Math.max(externalDirect, Math.min(1, car.extBackdropAlpha || 0));
    }

    return typeof S?.backdropAlpha === "number" ? Math.max(0, Math.min(1, S.backdropAlpha)) : 1;
  }

  function isSafeHexAccent(val) {
    return typeof val === "string" && /^#[0-9a-fA-F]{6}$/.test(val.trim());
  }

  function mixHexColor(hexA, hexB, t) {
    if (!isSafeHexAccent(hexA) || !isSafeHexAccent(hexB)) return hexA;
    const a = hexA.trim().slice(1);
    const b = hexB.trim().slice(1);
    const k = Math.max(0, Math.min(1, t));
    const ch = idx => {
      const va = parseInt(a.slice(idx, idx + 2), 16);
      const vb = parseInt(b.slice(idx, idx + 2), 16);
      return Math.round(va + (vb - va) * k)
        .toString(16)
        .padStart(2, "0");
    };
    return `#${ch(0)}${ch(2)}${ch(4)}`;
  }

  function resolveCircuitPalette(S) {
    // Prefer live swatch attribute (app.js syncs it to level.theme on load & updates it on swatch click)
    const swatch = (document.body?.getAttribute("data-swatch") || "").toLowerCase();
    const levelTheme = (S.currentLevelObj?.theme || "").toLowerCase();
    const theme = swatch || levelTheme || "pastel";
    const levelPalette = S.currentLevelObj?.palette;
    // Apply level.palette only while user hasn't manually switched swatch and Coach hasn't invalidated stale palette
    const allowLevelPalette = Boolean(
      !S.ignoreStalePalette &&
        levelPalette &&
        typeof levelPalette === "object" &&
        (!swatch || swatch === (levelTheme || "pastel"))
    );
    const rawAccent = allowLevelPalette ? levelPalette.accent : null;
    const levelAccent = isSafeHexAccent(rawAccent) ? rawAccent.trim() : null;
    const rawBg = allowLevelPalette ? levelPalette.bg || levelPalette.surface : null;
    const levelBgTint = isSafeHexAccent(rawBg) ? rawBg.trim() : null;

    let base;
    if (theme === "space" || theme === "lantern" || theme === "castle") {
      base = {
        isNight: true,
        grassA: "#3E555E",
        grassB: "#465F69",
        grassShadow: "rgba(14, 20, 26, 0.34)",
        verge: "#607780",
        asphalt: "#313647",
        asphaltSpeckLight: "rgba(220, 230, 248, 0.05)",
        asphaltSpeckDark: "rgba(12, 14, 22, 0.14)",
        kerbA: levelAccent || "#7EA6C6",
        kerbB: "#EAEFF5",
        treeDark: "#2E4650",
        treeMid: "#3E5D68",
        treeLight: "#5B7E8A",
        tireA: levelAccent || "#7EA6C6",
        tireB: "#EAEFF5"
      };
    } else if (theme === "ice" || theme === "snow" || theme === "winter") {
      base = {
        grassA: "#8DA8BA",
        grassB: "#98B2C4",
        grassShadow: "rgba(24, 40, 56, 0.24)",
        verge: "#DCE6EE",
        asphalt: "#3D4759",
        asphaltSpeckLight: "rgba(240, 250, 255, 0.08)",
        asphaltSpeckDark: "rgba(18, 26, 40, 0.12)",
        kerbA: levelAccent || "#6AA9CC",
        kerbB: "#F4F9FC",
        treeDark: "#537388",
        treeMid: "#6B8CA2",
        treeLight: "#98B8CC",
        tireA: levelAccent || "#6AA9CC",
        tireB: "#F4F9FC"
      };
    } else if (theme === "coastal" || theme === "ocean") {
      base = {
        grassA: "#648E88",
        grassB: "#6F9993",
        grassShadow: "rgba(22, 42, 42, 0.26)",
        verge: "#C8C1AA",
        asphalt: "#38414F",
        asphaltSpeckLight: "rgba(235, 246, 255, 0.05)",
        asphaltSpeckDark: "rgba(14, 20, 28, 0.13)",
        kerbA: levelAccent || "#689EB8",
        kerbB: "#EFF3F6",
        treeDark: "#456F6A",
        treeMid: "#56837D",
        treeLight: "#78A49E",
        tireA: levelAccent || "#689EB8",
        tireB: "#EFF3F6"
      };
    } else if (theme === "lava") {
      base = {
        grassA: "#7D635B",
        grassB: "#886D64",
        grassShadow: "rgba(32, 20, 18, 0.3)",
        verge: "#B89B84",
        asphalt: "#35323D",
        asphaltSpeckLight: "rgba(255, 236, 220, 0.045)",
        asphaltSpeckDark: "rgba(16, 12, 18, 0.15)",
        kerbA: levelAccent || "#D27A56",
        kerbB: "#F0E9DE",
        treeDark: "#5A443E",
        treeMid: "#6D544C",
        treeLight: "#8F7268",
        tireA: levelAccent || "#D27A56",
        tireB: "#F0E9DE"
      };
    } else if (theme === "moss" || theme === "jungle") {
      base = {
        grassA: "#5D8566",
        grassB: "#679070",
        grassShadow: "rgba(22, 40, 26, 0.28)",
        verge: "#B8B093",
        asphalt: "#383E49",
        asphaltSpeckLight: "rgba(242, 252, 244, 0.048)",
        asphaltSpeckDark: "rgba(14, 18, 22, 0.13)",
        kerbA: levelAccent || "#C49A54",
        kerbB: "#EEF2EB",
        treeDark: "#3F6347",
        treeMid: "#4F7858",
        treeLight: "#729B79",
        tireA: levelAccent || "#C49A54",
        tireB: "#EEF2EB"
      };
    } else if (theme === "candy") {
      base = {
        grassA: "#7BA093",
        grassB: "#86ABA0",
        grassShadow: "rgba(38, 48, 52, 0.24)",
        verge: "#DFCFCB",
        asphalt: "#3E3D4F",
        asphaltSpeckLight: "rgba(255, 240, 248, 0.055)",
        asphaltSpeckDark: "rgba(18, 16, 28, 0.12)",
        kerbA: levelAccent || "#CF7A9B",
        kerbB: "#F7F1F4",
        treeDark: "#5A7F75",
        treeMid: "#6D9489",
        treeLight: "#92B6AC",
        tireA: levelAccent || "#CF7A9B",
        tireB: "#F7F1F4"
      };
    } else if (theme === "terracotta") {
      base = {
        grassA: "#73926B",
        grassB: "#7D9D75",
        grassShadow: "rgba(28, 44, 28, 0.25)",
        verge: "#CBB99B",
        asphalt: "#3B3F4D",
        asphaltSpeckLight: "rgba(255, 255, 255, 0.048)",
        asphaltSpeckDark: "rgba(16, 18, 26, 0.12)",
        kerbA: levelAccent || "#C96A5B",
        kerbB: "#F2EFE8",
        treeDark: "#4E6E4A",
        treeMid: "#60835B",
        treeLight: "#82A47C",
        tireA: levelAccent || "#C96A5B",
        tireB: "#F2EFE8"
      };
    } else {
      base = {
        grassA: "#6E9270",
        grassB: "#789B7A",
        grassShadow: "rgba(28, 44, 30, 0.24)",
        verge: "#C2B69C",
        asphalt: "#3B3F4D",
        asphaltSpeckLight: "rgba(255, 255, 255, 0.048)",
        asphaltSpeckDark: "rgba(16, 18, 26, 0.12)",
        kerbA: levelAccent || "#C96B70",
        kerbB: "#F1EFE9",
        treeDark: "#4B6E4F",
        treeMid: "#5D8260",
        treeLight: "#80A381",
        tireA: levelAccent || "#C96B70",
        tireB: "#F1EFE9"
      };
    }

    if (levelBgTint) {
      base.grassA = mixHexColor(base.grassA, levelBgTint, 0.22);
      base.grassB = mixHexColor(base.grassB, levelBgTint, 0.22);
      base.verge = mixHexColor(base.verge, levelBgTint, 0.18);
    }
    return base;
  }

  /**
   * Trace a short sequence of tile centers down a BFS distance field for the
   * subtle start/checkpoint racing-line wave preview.
   */
  function traceBfsPath(grid, distMap, startX, startY, maxSteps = 22) {
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    let tx = Math.max(0, Math.min(cols - 1, Math.floor(startX)));
    let ty = Math.max(0, Math.min(rows - 1, Math.floor(startY)));
    let td = distMap?.[ty]?.[tx] ?? -1;
    if (td <= 0) return [];

    const pts = [{ x: tx + 0.5, y: ty + 0.5 }];
    for (let step = 0; step < maxSteps && td > 0; step++) {
      let bestNext = null;
      let bestScore = -1e9;
      for (const [dx, dy] of CARDINAL_DIRS) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const nd = distMap[ny][nx];
        if (nd >= 0 && nd < td) {
          const safeBonus = grid[ny][nx] !== "x" ? 10 : 0;
          const s = safeBonus + countOpenNeighbors(grid, nx, ny);
          if (!bestNext || s > bestScore) {
            bestNext = { x: nx, y: ny, d: nd };
            bestScore = s;
          }
        }
      }
      if (!bestNext) break;
      tx = bestNext.x;
      ty = bestNext.y;
      td = bestNext.d;
      pts.push({ x: tx + 0.5, y: ty + 0.5 });
    }
    return pts;
  }

  /**
   * Trace 2-3 steps down a precomputed BFS distance field from (gx, gy)
   * so the waypoint indicator guides the player around walls rather than through them.
   */
  function computeBfsTargetAngle(grid, distMap, gx, gy, fallbackTarget) {
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    let cx = Math.max(0, Math.min(cols - 1, Math.floor(gx)));
    let cy = Math.max(0, Math.min(rows - 1, Math.floor(gy)));
    let curD = distMap?.[cy]?.[cx] ?? -1;

    if (curD <= 0) {
      return Math.atan2(fallbackTarget.y + 0.5 - gy, fallbackTarget.x + 0.5 - gx);
    }

    let tx = cx;
    let ty = cy;
    let td = curD;
    for (let step = 0; step < 3; step++) {
      let bestNext = null;
      let bestOpen = -1;
      for (const [dx, dy] of CARDINAL_DIRS) {
        const nx = tx + dx;
        const ny = ty + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        const nd = distMap[ny][nx];
        if (nd >= 0 && nd < td) {
          const safeBonus = grid[ny][nx] !== "x" ? 10 : 0;
          const openScore = safeBonus + countOpenNeighbors(grid, nx, ny);
          if (!bestNext || openScore > bestOpen) {
            bestNext = { x: nx, y: ny, d: nd };
            bestOpen = openScore;
          }
        }
      }
      if (!bestNext) break;
      tx = bestNext.x;
      ty = bestNext.y;
      td = bestNext.d;
      if (td === 0) break;
    }

    const dx = tx + 0.5 - gx;
    const dy = ty + 0.5 - gy;
    if (Math.hypot(dx, dy) < 0.05) {
      return Math.atan2(fallbackTarget.y + 0.5 - gy, fallbackTarget.x + 0.5 - gx);
    }
    return Math.atan2(dy, dx);
  }

  function bfsDistances(grid, origin, blockedSet = null) {
    const rows = grid.length;
    const cols = grid[0].length;
    const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
    if (
      !origin ||
      origin.y < 0 ||
      origin.y >= rows ||
      origin.x < 0 ||
      origin.x >= cols ||
      grid[origin.y][origin.x] === "#"
    ) {
      return dist;
    }
    const q = [[origin.x, origin.y]];
    dist[origin.y][origin.x] = 0;
    let head = 0;
    while (head < q.length) {
      const [cx, cy] = q[head++];
      const nextD = dist[cy][cx] + 1;
      for (const [dx, dy] of CARDINAL_DIRS) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (grid[ny][nx] === "#" || dist[ny][nx] !== -1) continue;
        if (blockedSet && blockedSet.has(`${nx},${ny}`)) continue;
        dist[ny][nx] = nextD;
        q.push([nx, ny]);
      }
    }
    return dist;
  }

  function countOpenNeighbors(grid, x, y) {
    const rows = grid.length;
    const cols = grid[0].length;
    let open = 0;
    for (const [dx, dy] of CARDINAL_DIRS) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < cols && ny < rows && grid[ny][nx] !== "#") {
        open++;
      }
    }
    return open;
  }

  /**
   * Place the lap checkpoint halfway along the actual BFS driving path
   * between start and goal (never in a dead end or behind walls).
   * On multi-route circuits where the car naturally launches along a main
   * straightaway (launchAngle), align the checkpoint with the forward circuit
   * loop so the car nose, nitro pads, BFS racing line, and CP all flow together.
   * If start and goal are adjacent (a closed loop track), place the
   * checkpoint on the far side of the reachable loop instead.
   */
  function findCheckpointTile(grid, start, goal, distStartIn, distGoalIn, launchAngle = null) {
    const rows = grid.length;
    const cols = grid[0].length;
    const distStart = distStartIn || bfsDistances(grid, start);
    const distGoal = distGoalIn || bfsDistances(grid, goal);
    const shortestLen = distStart[goal.y]?.[goal.x] ?? -1;

    // Helper: score a standard shortest-path midpoint candidate
    function pickShortestMidpoint() {
      if (shortestLen < 4) return null;
      const targetHalf = shortestLen / 2;
      let best = null;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (grid[y][x] === "#") continue;
          if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
          const ds = distStart[y][x];
          const dg = distGoal[y][x];
          if (ds < 0 || dg < 0 || ds + dg !== shortestLen) continue;

          const err = Math.abs(ds - targetHalf);
          const safeTile = grid[y][x] !== "x" ? 1 : 0;
          const openNeighbors = countOpenNeighbors(grid, x, y);
          const score = -err * 100 + safeTile * 12 + openNeighbors * 2;
          if (!best || score > best.score) {
            best = { x, y, score };
          }
        }
      }
      return best ? { x: best.x, y: best.y } : null;
    }

    const shortMid = pickShortestMidpoint();

    // Forward-circuit alignment for multi-exit circuits (e.g. Turbo Paper Speedway):
    // If start has >=2 exits and the naive shortest midpoint lies down a side/reverse branch
    // instead of ahead along the natural launch straightaway, place CP along the forward circuit
    // so the true shortest BFS from P to CP also flows forward along launchAngle!
    if (shortMid && launchAngle !== null && countOpenNeighbors(grid, start.x, start.y) >= 2) {
      const ldx = Math.round(Math.cos(launchAngle));
      const ldy = Math.round(Math.sin(launchAngle));
      let launchRun = 0;
      for (let step = 1; step <= 4; step++) {
        const lx = start.x + ldx * step;
        const ly = start.y + ldy * step;
        if (ly < 0 || ly >= rows || lx < 0 || lx >= cols || grid[ly][lx] === "#") break;
        launchRun = step;
      }
      if (launchRun >= 2) {
        const probePos = { x: start.x + ldx * launchRun, y: start.y + ldy * launchRun };
        const distFromProbe = bfsDistances(grid, probePos);
        const shortDs = distStart[shortMid.y][shortMid.x];
        const shortFromProbe = distFromProbe[shortMid.y]?.[shortMid.x] ?? 9999;

        if (shortFromProbe >= shortDs) {
          // Trace forward circuit from probePos (blocking P so wave flows forward around the track)
          const startBlock = new Set([`${start.x},${start.y}`]);
          const distFwd = bfsDistances(grid, probePos, startBlock);
          const fwdLen = distFwd[goal.y]?.[goal.x] ?? -1;
          if (fwdLen >= 5) {
            const targetFwd = fwdLen * 0.52;
            let bestFwd = null;
            for (let y = 0; y < rows; y++) {
              for (let x = 0; x < cols; x++) {
                if (grid[y][x] === "#") continue;
                if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
                const ds = distStart[y][x];
                const df = distFwd[y][x];
                const dg = distGoal[y][x];
                const dProbe = distFromProbe[y][x];
                if (ds <= launchRun || df <= 2 || dg <= 2) continue;
                // Strictly closer from probePos down the launch straightaway -> real BFS from P goes forward!
                if (dProbe < 0 || dProbe + launchRun > ds) continue;
                const openNeighbors = countOpenNeighbors(grid, x, y);
                if (openNeighbors < 2) continue;
                const safeTile = grid[y][x] !== "x" ? 1 : 0;
                const nonPadBonus = grid[y][x] !== "o" ? 8 : 0;
                const onFwdRoute = df + dg <= fwdLen + 4 ? 45 : 0;
                const balanceErr = Math.abs(df - targetFwd);
                const farFromGoalBonus = Math.min(dg, 8) * 4;
                const score =
                  onFwdRoute -
                  balanceErr * 14 +
                  farFromGoalBonus +
                  safeTile * 24 +
                  nonPadBonus +
                  openNeighbors * 3;
                if (!bestFwd || score > bestFwd.score) {
                  bestFwd = { x, y, score };
                }
              }
            }
            if (bestFwd) return { x: bestFwd.x, y: bestFwd.y };
          }
        }
      }
    }

    // Case 1: Normal route between P and F — use midpoint on true shortest path
    if (shortMid) return shortMid;

    // Case 2: Loop track where P and F are very close (< 4 steps) — pick farthest non-dead-end tile
    let bestLoop = null;
    let bestAny = null;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y][x] === "#") continue;
        if ((x === start.x && y === start.y) || (x === goal.x && y === goal.y)) continue;
        const ds = distStart[y][x];
        if (ds <= 0) continue;
        const dg = distGoal[y][x];
        const openNeighbors = countOpenNeighbors(grid, x, y);
        const safeTile = grid[y][x] !== "x" ? 1 : 0;
        const distScore = dg > 0 ? Math.min(ds, dg) * 100 + (ds + dg) : ds * 50;
        const score = distScore + safeTile * 15 + openNeighbors * 3;
        if (openNeighbors >= 2 && (!bestLoop || score > bestLoop.score)) {
          bestLoop = { x, y, score };
        }
        if (!bestAny || score > bestAny.score) {
          bestAny = { x, y, score };
        }
      }
    }
    if (bestLoop) return { x: bestLoop.x, y: bestLoop.y };
    if (bestAny) return { x: bestAny.x, y: bestAny.y };
    return { x: start.x, y: start.y };
  }

  function chooseInitialHeading(S, api, targetDist) {
    let bestAng = 0;
    let bestScore = -1e9;
    const rows = S.playGrid.length;
    const cols = S.playGrid[0]?.length || 0;
    const d0 = targetDist?.[S.startPos.y]?.[S.startPos.x] ?? -1;

    for (const [dx, dy, ang] of CARDINAL_DIRS) {
      let run = 0;
      let seesBoost = false;
      for (let step = 1; step <= 5; step++) {
        const tx = S.startPos.x + dx * step;
        const ty = S.startPos.y + dy * step;
        if (api.isWallAt(tx, ty)) break;
        run++;
        if (ty >= 0 && ty < rows && tx >= 0 && tx < cols && S.playGrid[ty][tx] === "o") {
          seesBoost = true;
        }
      }
      if (run === 0) continue;
      const nx = S.startPos.x + dx;
      const ny = S.startPos.y + dy;
      const dn = targetDist?.[ny]?.[nx] ?? -1;
      let score = run * 10 + (seesBoost ? 6 : 0);
      if (run === 1 && countOpenNeighbors(S.playGrid, nx, ny) <= 1) score -= 25;
      if (d0 > 0 && dn >= 0 && dn < d0) score += 4;
      if (score > bestScore) {
        bestScore = score;
        bestAng = ang;
      }
    }
    return bestAng;
  }

  /**
   * Precompute static track visual metadata once per level load:
   * - Smooth rounded road tiles & inner grass corner fillets
   * - F1 racing kerbs (straight edges + outer rounded arcs + inner apex arcs)
   * - Straight and curved road centerlines
   * - Deterministic asphalt specks & scenic grass props (trees, bushes, tire barriers)
   * - Optimal directional flow angle for each nitro boost pad & finish line axis
   */
  function buildTrackMeta(grid, distGoal, distCp, lapsTotal, finishPos, startPos, initAngle, distStart = null, cpPos = null) {
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    const isWall = (x, y) => y < 0 || y >= rows || x < 0 || x >= cols || grid[y][x] === "#";

    const roadTiles = [];
    const kerbs = [];
    const outerCurves = [];
    const innerFillets = [];
    const centerlines = [];
    const curvedCenterlines = [];
    const asphaltSpecks = [];
    const grassProps = Object.create(null);
    const padDirs = Object.create(null);

    const flowDist = lapsTotal > 1 && distCp ? distCp : distGoal;

    // Compute road bounding-box center & launch loop chirality so multi-lap return-leg boost pads
    // flow continuously around the circuit (clockwise or counter-clockwise) instead of pointing backwards toward CP
    let minRx = cols;
    let maxRx = -1;
    let minRy = rows;
    let maxRy = -1;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y][x] !== "#") {
          if (x < minRx) minRx = x;
          if (x > maxRx) maxRx = x;
          if (y < minRy) minRy = y;
          if (y > maxRy) maxRy = y;
        }
      }
    }
    const cx = maxRx >= minRx ? (minRx + maxRx + 1) * 0.5 : cols * 0.5;
    const cy = maxRy >= minRy ? (minRy + maxRy + 1) * 0.5 : rows * 0.5;
    let loopSign = 0;
    if (lapsTotal > 1 && startPos && initAngle !== undefined) {
      const startCross =
        (startPos.x + 0.5 - cx) * Math.sin(initAngle) -
        (startPos.y + 0.5 - cy) * Math.cos(initAngle);
      if (Math.abs(startCross) >= 0.75) {
        loopSign = Math.sign(startCross);
      }
    }

    const lenStartToCp =
      lapsTotal > 1 && distStart && cpPos && cpPos.y >= 0 && cpPos.x >= 0
        ? distStart[cpPos.y]?.[cpPos.x] ?? -1
        : -1;

    // Collect tiles directly along the starting straightaway so launch boost pads always point forward
    const launchStraight = new Set();
    if (startPos && initAngle !== undefined) {
      const ldx = Math.round(Math.cos(initAngle));
      const ldy = Math.round(Math.sin(initAngle));
      if (ldx !== 0 || ldy !== 0) {
        for (let step = 1; step < Math.max(rows, cols); step++) {
          const lx = startPos.x + ldx * step;
          const ly = startPos.y + ldy * step;
          if (isWall(lx, ly)) break;
          launchStraight.add(`${lx},${ly}`);
        }
      }
    }

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const wTop = isWall(x, y - 1);
        const wBot = isWall(x, y + 1);
        const wLeft = isWall(x - 1, y);
        const wRight = isWall(x + 1, y);

        if (grid[y][x] === "#") {
          // Concave inner-corner grass rounding where road wraps around two adjacent sides of a grass island
          if (!wTop && !wLeft) innerFillets.push({ x, y, corner: 0 });
          if (!wTop && !wRight) innerFillets.push({ x, y, corner: 1 });
          if (!wBot && !wRight) innerFillets.push({ x, y, corner: 2 });
          if (!wBot && !wLeft) innerFillets.push({ x, y, corner: 3 });

          // Scenic off-track props (never square blocks!): trees, bushes, and sleek F1 foam barriers
          const roadAdj = (!wTop ? 1 : 0) + (!wBot ? 1 : 0) + (!wLeft ? 1 : 0) + (!wRight ? 1 : 0);
          const diagRoad =
            !isWall(x - 1, y - 1) ||
            !isWall(x + 1, y - 1) ||
            !isWall(x - 1, y + 1) ||
            !isWall(x + 1, y + 1);
          const h = hash2(x, y, 11);
          const ox = (hash2(x, y, 23) - 0.5) * 0.2;
          const oy = (hash2(x, y, 37) - 0.5) * 0.2;

          // Keep HUD corners clean (row 0 corners & bottom row corners)
          const isHudEdge =
            (y === 0 && (x <= 3 || x >= cols - 4)) ||
            (y === rows - 1 && (x <= 3 || x >= cols - 4));

          if (!isHudEdge) {
            if (roadAdj >= 2 && h < 0.34) {
              // Sleek F1 red-and-white safety barrier bar along hairpin island bends (with occasional marshal flag)
              grassProps[`${x},${y}`] = {
                kind: "barrier",
                horiz: !wTop || !wBot,
                hasFlag: hash2(x, y, 41) < 0.45,
                ox: ox * 0.3,
                oy: oy * 0.3
              };
            } else if (roadAdj === 1 && h < 0.16) {
              grassProps[`${x},${y}`] = {
                kind: "barrier",
                horiz: !wTop || !wBot,
                ox: ox * 0.25,
                oy: oy * 0.25
              };
            } else if (roadAdj === 0 && !diagRoad && h < 0.62) {
              grassProps[`${x},${y}`] = {
                kind: "tree",
                scale: 0.84 + hash2(x, y, 53) * 0.32,
                ox,
                oy
              };
            } else if (roadAdj <= 1 && h > 0.42 && h < 0.84) {
              grassProps[`${x},${y}`] = {
                kind: h > 0.62 ? "tree" : "bush",
                scale: 0.72 + hash2(x, y, 67) * 0.28,
                ox: ox * 0.7,
                oy: oy * 0.7
              };
            } else if (roadAdj >= 2 && h > 0.58) {
              grassProps[`${x},${y}`] = {
                kind: "bush",
                scale: 0.66 + hash2(x, y, 71) * 0.22,
                ox: ox * 0.35,
                oy: oy * 0.35
              };
            }
          }
          continue;
        }

        // Road tile metadata
        const rTL = wTop && wLeft;
        const rTR = wTop && wRight;
        const rBR = wBot && wRight;
        const rBL = wBot && wLeft;
        roadTiles.push({ x, y, wTop, wRight, wBot, wLeft, rTL, rTR, rBR, rBL });

        // Clockwise-oriented straight kerbs (side 0: L->R, 1: T->B, 2: R->L, 3: B->T)
        // Guarantees seamless red-white-red-white alternation across all straightaways and corners!
        if (wTop) {
          kerbs.push({
            x,
            y,
            side: 0,
            trimStartOut: rTL,
            trimEndOut: rTR,
            trimStartIn: !wLeft && !isWall(x - 1, y - 1),
            trimEndIn: !wRight && !isWall(x + 1, y - 1)
          });
        }
        if (wRight) {
          kerbs.push({
            x,
            y,
            side: 1,
            trimStartOut: rTR,
            trimEndOut: rBR,
            trimStartIn: !wTop && !isWall(x + 1, y - 1),
            trimEndIn: !wBot && !isWall(x + 1, y + 1)
          });
        }
        if (wBot) {
          kerbs.push({
            x,
            y,
            side: 2,
            trimStartOut: rBR,
            trimEndOut: rBL,
            trimStartIn: !wRight && !isWall(x + 1, y + 1),
            trimEndIn: !wLeft && !isWall(x - 1, y + 1)
          });
        }
        if (wLeft) {
          kerbs.push({
            x,
            y,
            side: 3,
            trimStartOut: rBL,
            trimEndOut: rTL,
            trimStartIn: !wBot && !isWall(x - 1, y + 1),
            trimEndIn: !wTop && !isWall(x - 1, y - 1)
          });
        }

        if (rTL) outerCurves.push({ x, y, corner: 0 });
        if (rTR) outerCurves.push({ x, y, corner: 1 });
        if (rBR) outerCurves.push({ x, y, corner: 2 });
        if (rBL) outerCurves.push({ x, y, corner: 3 });

        // Deterministic subtle asphalt mineral specks (breaks flat look without grid lines)
        for (let s = 0; s < 3; s++) {
          asphaltSpecks.push({
            x: x + 0.14 + hash2(x, y, 100 + s * 7) * 0.72,
            y: y + 0.14 + hash2(x, y, 200 + s * 11) * 0.72,
            light: hash2(x, y, 300 + s * 5) > 0.48
          });
        }

        // Painted road centerlines on straight corridors AND curved 90-degree bends (skip P & F so grid/finish stay spotless)
        const cellCh = grid[y][x];
        if (cellCh !== "P" && cellCh !== "F") {
          if (wTop && wBot && !wLeft && !wRight) {
            centerlines.push({ x, y, horiz: true });
          } else if (wLeft && wRight && !wTop && !wBot) {
            centerlines.push({ x, y, horiz: false });
          } else if (wTop && wLeft && !wBot && !wRight) {
            curvedCenterlines.push({ x, y, corner: 2 }); // connects right & bottom
          } else if (wTop && wRight && !wBot && !wLeft) {
            curvedCenterlines.push({ x, y, corner: 3 }); // connects left & bottom
          } else if (wBot && wRight && !wTop && !wLeft) {
            curvedCenterlines.push({ x, y, corner: 0 }); // connects left & top
          } else if (wBot && wLeft && !wTop && !wRight) {
            curvedCenterlines.push({ x, y, corner: 1 }); // connects right & top
          }
        }

        if (grid[y][x] === "o") {
          if (launchStraight.has(`${x},${y}`)) {
            padDirs[`${x},${y}`] = initAngle;
          } else {
            let chosenAng = 0;
            const curD = flowDist?.[y]?.[x] ?? -1;
            const dFromStart = distStart?.[y]?.[x] ?? -1;
            const dToCp = distCp?.[y]?.[x] ?? -1;
            const onOutboundLeg =
              lenStartToCp > 0 &&
              dFromStart >= 0 &&
              dToCp >= 0 &&
              dFromStart + dToCp <= lenStartToCp + 2;
            const isCornerTile = (wTop || wBot) && (wLeft || wRight);
            let bestStepScore = -1e9;
            for (const [dx, dy, ang] of CARDINAL_DIRS) {
              if (isWall(x + dx, y + dy)) continue;
              let s = 0;
              const isStraightThrough =
                (dx !== 0 && !isWall(x - dx, y)) || (dy !== 0 && !isWall(x, y - dy));
              if (isStraightThrough) s += 14;
              const nd = flowDist?.[y + dy]?.[x + dx] ?? -1;
              if (curD >= 0 && nd >= 0) {
                if (nd < curD) s += 12;
                else if (nd > curD) s -= 4;
              }
              if (loopSign !== 0 && !onOutboundLeg && (isStraightThrough || isCornerTile)) {
                const padCross = (x + 0.5 - cx) * dy - (y + 0.5 - cy) * dx;
                if (Math.abs(padCross) >= 0.75 && Math.sign(padCross) === loopSign) {
                  s += 20 + Math.min(3, Math.abs(padCross) * 0.25);
                }
              }
              if (s > bestStepScore) {
                bestStepScore = s;
                chosenAng = ang;
              }
            }
            padDirs[`${x},${y}`] = chosenAng;
          }
        }
      }
    }

    // Finish line orientation & kerb-mounted gantry pylons (never place a pylon inside an open road intersection!)
    let finishVerticalRoad = true;
    const finishPylonEdges = [];
    if (finishPos) {
      const fx = finishPos.x;
      const fy = finishPos.y;
      const fwLeft = isWall(fx - 1, fy);
      const fwRight = isWall(fx + 1, fy);
      const fwTop = isWall(fx, fy - 1);
      const fwBot = isWall(fx, fy + 1);
      const openH = (!fwLeft ? 1 : 0) + (!fwRight ? 1 : 0);
      const openV = (!fwTop ? 1 : 0) + (!fwBot ? 1 : 0);
      if (openV !== openH) {
        finishVerticalRoad = openV > openH;
      } else {
        // Corner/intersection tie: orient checkered strip perpendicular to the closest BFS approach edge
        const approachField = lapsTotal > 1 && distCp ? distCp : distGoal;
        const dH = Math.min(
          !fwLeft && approachField?.[fy]?.[fx - 1] >= 0 ? approachField[fy][fx - 1] : 9999,
          !fwRight && approachField?.[fy]?.[fx + 1] >= 0 ? approachField[fy][fx + 1] : 9999
        );
        const dV = Math.min(
          !fwTop && approachField?.[fy - 1]?.[fx] >= 0 ? approachField[fy - 1][fx] : 9999,
          !fwBot && approachField?.[fy + 1]?.[fx] >= 0 ? approachField[fy + 1][fx] : 9999
        );
        finishVerticalRoad = dV <= dH;
      }
      if (finishVerticalRoad) {
        if (fwLeft) finishPylonEdges.push([-0.455, 0]);
        if (fwRight) finishPylonEdges.push([0.455, 0]);
      } else {
        if (fwTop) finishPylonEdges.push([0, -0.455]);
        if (fwBot) finishPylonEdges.push([0, 0.455]);
      }
    }

    return {
      roadTiles,
      kerbs,
      outerCurves,
      innerFillets,
      centerlines,
      curvedCenterlines,
      asphaltSpecks,
      grassProps,
      padDirs,
      distGoal,
      distCp,
      finishVerticalRoad,
      finishPylonEdges
    };
  }

  function getRearTirePositions(car) {
    const fx = Math.cos(car.angle);
    const fy = Math.sin(car.angle);
    const rx = -fy;
    const ry = fx;
    const backX = car.x - fx * 0.17;
    const backY = car.y - fy * 0.17;
    const halfTrack = 0.13;
    return {
      lx: backX - rx * halfTrack,
      ly: backY - ry * halfTrack,
      rx: backX + rx * halfTrack,
      ry: backY + ry * halfTrack
    };
  }

  global.SketchModes.racer = {
    keepFoeTiles: true,

    init(S, api) {
      const lapsTotal = Math.max(1, Math.min(3, Number(S.physics.laps) || 1));
      const distStart = bfsDistances(S.playGrid, S.startPos);
      const distGoal = bfsDistances(S.playGrid, S.finishPos);
      const naturalLaunchAngle = chooseInitialHeading(S, api, null);
      const cp = findCheckpointTile(
        S.playGrid,
        S.startPos,
        S.finishPos,
        distStart,
        distGoal,
        lapsTotal > 1 ? naturalLaunchAngle : null
      );
      const distCp = bfsDistances(S.playGrid, cp);
      const initField = lapsTotal > 1 ? distCp : distGoal;
      const initAngle = chooseInitialHeading(S, api, initField);

      const cpDistToFinish = Math.hypot(cp.x - S.finishPos.x, cp.y - S.finishPos.y);
      const cpDistToStart = Math.hypot(cp.x - S.startPos.x, cp.y - S.startPos.y);
      const maxSafeFromStart = cpDistToStart > 0.8 ? cpDistToStart * 0.72 : 0.65;
      const checkpointRadius = Math.min(
        1.28,
        maxSafeFromStart,
        Math.max(0.62, cpDistToFinish * 0.55)
      );

      const trackMeta = buildTrackMeta(
        S.playGrid,
        distGoal,
        distCp,
        lapsTotal,
        S.finishPos,
        S.startPos,
        initAngle,
        distStart,
        cp
      );
      const initTarget = lapsTotal > 1 ? cp : S.finishPos;
      const initWaypointAngle = computeBfsTargetAngle(
        S.playGrid,
        initField,
        S.startPos.x + 0.5,
        S.startPos.y + 0.5,
        initTarget
      );

      const trackKey = getTrackKey(S.sourceGrid);
      const savedStore = sessionGhosts.get(trackKey) || null;
      const separateLapOrigin =
        Math.hypot(S.startPos.x - S.finishPos.x, S.startPos.y - S.finishPos.y) > 1.8;
      const initialGhost = savedStore
        ? savedStore.startGhost || savedStore.lapGhost || null
        : null;

      S.skids = [];
      S.car = {
        x: S.startPos.x + 0.5,
        y: S.startPos.y + 0.5,
        vx: 0,
        vy: 0,
        angle: initAngle,
        initAngle,
        waypointAngle: initWaypointAngle,
        spinTimer: 0,
        boostTimer: 0,
        boostCooldown: 0,
        boostStyle: null,
        turboBufferTimer: 0,
        turboReadyFlash: 0,
        invuln: 0,
        bumpTimer: 0,
        crashSoundCd: 0,
        scrapeSparkCd: 0,
        cpHintCd: 0,
        wrongWayTimer: 0,
        smokeCd: 0,
        revSmokeCd: 0,
        brakeSmokeCd: 0,
        revving: false,
        braking: false,
        reversing: false,
        lap: 1,
        lapsTotal,
        hitCheckpoint: false,
        cpCrossedSec: null,
        checkpoint: cp,
        checkpointRadius,
        nitroHits: 0,
        nitroChain: 0,
        collectedPads: new Set(),
        // Countdown & lap timing state
        countdown: COUNTDOWN_TOTAL_SEC,
        lastBeat: 4,
        goTimer: 0,
        raceTime: 0,
        lapStartTime: 0,
        lapTimes: [],
        bestLap: savedStore ? savedStore.bestLapSec : null,
        lastLapFlash: 0,
        cpUnlockFlash: 0,
        sectorDelta: null,
        sectorDeltaTimer: 0,
        // Non-blocking top-center race milestone banner (CHECKPOINT / FINAL LAP / NEW BEST)
        milestoneText: "",
        milestoneAccent: "#5DF29B",
        milestoneTimer: 0,
        milestoneMaxTimer: 1.45,
        // External stage backdrop cross-fade (for SketchScene3D / stageBackdropImg)
        extBackdropAlpha: 0,
        extBackdropLastTs: null,
        // Session best-lap ghost recorder & origin-matched playback
        trackKey,
        separateLapOrigin,
        ghostStore: savedStore,
        bestGhost: initialGhost,
        currentGhostSamples: [],
        ghostSampleAccum: 0,
        // Brief racing-line guide pulse at start / checkpoint unlock
        guidePath: [],
        guideTimer: 0,
        guideMaxTimer: 1.5,
        guideColor: "#6CE0FF",
        // Continuous drift tire tracking & Mario-Kart mini-turbo charge
        drifting: false,
        driftCharge: 0,
        driftAudioTier: 0,
        driftVisualSlip: 0,
        slipstreaming: false,
        slipstreamSfxCd: 0,
        prevTires: null,
        // Transient expanding shockwave rings
        effects: [],
        // Precomputed static track visual data & BFS fields
        trackMeta
      };
    },

    isGoalLocked(S) {
      return Boolean(S.car && S.car.lapsTotal > 1 && !S.car.hitCheckpoint);
    },

    getHudExtras(S) {
      const car = S.car;
      return {
        lap: car ? car.lap : null,
        lapsTotal: car ? car.lapsTotal : null,
        lapTimes: car ? car.lapTimes.slice() : null,
        bestLap: car ? car.bestLap : null,
        currentLapSec: car ? Math.max(0, car.raceTime - car.lapStartTime) : null,
        actionReady: car
          ? car.countdown <= 0 && car.boostCooldown <= 0 && car.spinTimer <= 0
          : false,
        actionCooldown: car ? Math.ceil(Math.max(0, car.boostCooldown)) : 0
      };
    },

    getHeroPos(S) {
      if (!S.car) return { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
      return { x: S.car.x, y: S.car.y };
    },

    onAction() {},

    onPointerDown(S) {
      if (!S.car || S.car.countdown > 0 || S.finished) return;
      S.actionQueued = true;
    },

    update(S, api, dt) {
      const car = S.car;
      if (!car) return;
      const held = S.held;
      const physics = S.physics;

      // Decay drift skid marks & transient shockwave rings in real time (respects pause)
      if (S.skids.length) {
        for (let i = S.skids.length - 1; i >= 0; i--) {
          S.skids[i].life -= dt;
          if (S.skids[i].life <= 0) S.skids.splice(i, 1);
        }
      }
      if (car.effects && car.effects.length) {
        for (let i = car.effects.length - 1; i >= 0; i--) {
          car.effects[i].life -= dt;
          if (car.effects[i].life <= 0) car.effects.splice(i, 1);
        }
      }

      if (car.goTimer > 0) car.goTimer = Math.max(0, car.goTimer - dt);
      if (car.lastLapFlash > 0) car.lastLapFlash = Math.max(0, car.lastLapFlash - dt);
      if (car.cpUnlockFlash > 0) car.cpUnlockFlash = Math.max(0, car.cpUnlockFlash - dt);
      if (car.turboReadyFlash > 0) car.turboReadyFlash = Math.max(0, car.turboReadyFlash - dt);
      if (car.turboBufferTimer > 0) car.turboBufferTimer = Math.max(0, car.turboBufferTimer - dt);
      if (car.sectorDeltaTimer > 0) car.sectorDeltaTimer = Math.max(0, car.sectorDeltaTimer - dt);
      if (car.milestoneTimer > 0) car.milestoneTimer = Math.max(0, car.milestoneTimer - dt);
      if (car.guideTimer > 0) car.guideTimer = Math.max(0, car.guideTimer - dt);
      if (car.bumpTimer > 0) car.bumpTimer = Math.max(0, car.bumpTimer - dt);
      if (car.crashSoundCd > 0) car.crashSoundCd = Math.max(0, car.crashSoundCd - dt);
      if (car.scrapeSparkCd > 0) car.scrapeSparkCd = Math.max(0, car.scrapeSparkCd - dt);
      if (car.slipstreamSfxCd > 0) car.slipstreamSfxCd = Math.max(0, car.slipstreamSfxCd - dt);
      if (car.cpHintCd > 0) car.cpHintCd = Math.max(0, car.cpHintCd - dt);
      if (car.smokeCd > 0) car.smokeCd = Math.max(0, car.smokeCd - dt);
      if (car.revSmokeCd > 0) car.revSmokeCd = Math.max(0, car.revSmokeCd - dt);
      if (car.brakeSmokeCd > 0) car.brakeSmokeCd = Math.max(0, car.brakeSmokeCd - dt);

      const speedScale = Math.max(0.55, Math.min(1.85, Number(physics.speed) || 1));
      const driftScale = Math.max(0.4, Math.min(2.0, Number(physics.drift) || 1));

      // 3-2-1 Countdown before green light (ascending musical countdown tones)
      if (car.countdown > 0) {
        const beat = Math.ceil(car.countdown / COUNTDOWN_BEAT_SEC);
        if (beat < car.lastBeat && beat >= 1 && beat <= 3) {
          car.lastBeat = beat;
          const beatPitch = beat === 3 ? 0.85 : beat === 2 ? 1.0 : 1.18;
          playSfx("click", { pitch: beatPitch });
        }
        car.countdown -= dt;
        // Keep race clock at 0:00 while waiting on the starting grid
        S.startTs = Date.now();
        S.elapsed = 0;
        S.actionQueued = false;
        car.turboBufferTimer = 0;
        car.wrongWayTimer = 0;

        // Tactile engine rev feedback when player holds throttle on the starting grid
        car.revving = Boolean(held.up && !held.down);
        car.braking = Boolean(held.down);
        car.reversing = false;
        if (car.revving && car.revSmokeCd <= 0) {
          car.revSmokeCd = 0.09;
          const layout = api.getLayout();
          const pScale = Math.max(0.65, layout.tile / 38);
          const rfx = Math.cos(car.angle);
          const rfy = Math.sin(car.angle);
          S.particles.push({
            x: layout.offX + (car.x - rfx * 0.34) * layout.tile,
            y: layout.offY + (car.y - rfy * 0.34) * layout.tile,
            vx: (-rfx * (0.9 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.6) * pScale,
            vy: (-rfy * (0.9 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.6) * pScale,
            life: 11,
            color: car.countdown < COUNTDOWN_BEAT_SEC ? "#FFD166" : "rgba(235, 238, 248, 0.72)"
          });
        }

        if (car.countdown <= 0) {
          car.countdown = 0;
          car.revving = false;
          car.goTimer = GO_BANNER_SEC;

          // Trigger a brief glowing racing-line pulse toward first objective (CP or F)
          if (car.trackMeta) {
            const firstField = car.lapsTotal > 1 ? car.trackMeta.distCp : car.trackMeta.distGoal;
            car.guidePath = traceBfsPath(S.playGrid, firstField, car.x, car.y, 20);
            car.guideTimer = 1.65;
            car.guideMaxTimer = 1.65;
            car.guideColor = car.lapsTotal > 1 ? "#6CE0FF" : "#5DF29B";
          }

          // Reward holding throttle at green light with a Rocket Start!
          if (held.up && !held.down) {
            const fx0 = Math.cos(car.angle);
            const fy0 = Math.sin(car.angle);
            car.boostTimer = 0.65;
            car.boostStyle = "rocket";
            car.vx = fx0 * (1.8 * speedScale);
            car.vy = fy0 * (1.8 * speedScale);
            playSfx("boost", { pitch: 1.28 });
            spawnRing(car, car.x, car.y, "#5DF29B", 1.05, 0.42);
            api.burst(car.x - fx0 * 0.28, car.y - fy0 * 0.28, "#5DF29B");
            smartPopup(S, api, car.x, car.y, "ROCKET START!", "#059669");
          } else {
            playSfx("boost", { pitch: 1.15 });
          }
          api.emitHud();
        }
        return;
      }

      car.revving = false;

      // Active race timing — keep S.startTs / S.elapsed synced with dt-based raceTime (pause-safe)
      car.raceTime += dt;
      S.startTs = Date.now() - Math.round(car.raceTime * 1000);
      S.elapsed = Math.floor(car.raceTime);

      if (car.invuln > 0) car.invuln = Math.max(0, car.invuln - dt);
      const prevCooldown = car.boostCooldown;
      if (car.boostCooldown > 0) {
        car.boostCooldown = Math.max(0, car.boostCooldown - dt);
        if (prevCooldown > 0 && car.boostCooldown === 0) {
          car.turboReadyFlash = 0.55;
          api.emitHud();
        }
      }
      if (car.boostTimer > 0) {
        car.boostTimer = Math.max(0, car.boostTimer - dt);
        if (car.boostTimer === 0) {
          car.nitroChain = 0;
          car.boostStyle = null;
        }
      }

      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      const rx = -fy;
      const ry = fx;
      const boostMax = 7.8 * speedScale;

      // Crisp 0.18s Turbo input buffer so early taps right before cooldown/spinout ends always fire cleanly
      if (S.actionQueued && !S.finished) {
        if (car.boostCooldown > 0 || car.spinTimer > 0) {
          car.turboBufferTimer = 0.18;
        }
      }
      const wantsTurbo = Boolean((S.actionQueued || car.turboBufferTimer > 0) && !S.finished);
      if (wantsTurbo && car.boostCooldown <= 0 && car.spinTimer <= 0) {
        car.turboBufferTimer = 0;
        car.boostTimer = 0.9;
        car.boostStyle = car.nitroChain >= 2 ? "chain" : "turbo";
        car.boostCooldown = 2.6;
        playSfx("boost");
        spawnRing(car, car.x, car.y, "#FFD166", 0.92, 0.36);
        smartPopup(S, api, car.x, car.y, "TURBO!", "#B45309");
        api.burst(car.x - fx * 0.25, car.y - fy * 0.25, "#E5A93C");
        // Give a crisp speed surge only if already throttling/moving forward (never forces throttle on)
        const curFwd = car.vx * fx + car.vy * fy;
        if ((held.up || curFwd > 1.0) && !held.down) {
          const boostedFwd = Math.min(boostMax, curFwd + 1.5);
          const curSide = car.vx * rx + car.vy * ry;
          car.vx = fx * boostedFwd + rx * curSide;
          car.vy = fy * boostedFwd + ry * curSide;
        }
        api.emitHud();
      }
      S.actionQueued = false;

      let isDrifting = false;
      let targetVisualSlip = 0;
      let isSlipstreaming = false;

      if (car.spinTimer > 0) {
        const prevSpin = car.spinTimer;
        car.spinTimer = Math.max(0, car.spinTimer - dt);
        if (prevSpin > 0 && car.spinTimer === 0) api.emitHud();
        car.driftCharge = 0;
        car.driftAudioTier = 0;
        car.braking = false;
        car.reversing = false;
        // Exact 360-degree spin over the 0.45s spinout so player recovers facing down the road
        car.angle += ((Math.PI * 2) / 0.45) * dt;
        car.vx *= Math.pow(0.15, dt);
        car.vy *= Math.pow(0.15, dt);
        if (Math.hypot(car.vx, car.vy) > 0.7) {
          isDrifting = true;
        }
      } else {
        const steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
        const curSpd = Math.hypot(car.vx, car.vy);
        const steerRate = (3.4 + Math.min(1.5, curSpd * 0.4)) * (0.85 + 0.15 * driftScale);
        car.angle += steer * steerRate * dt;

        // Strict throttle: only Up/Down control gas/brake — held.action NEVER forces gas on
        const gas = (held.up ? 1 : 0) - (held.down ? 0.65 : 0);
        const nfx = Math.cos(car.angle);
        const nfy = Math.sin(car.angle);
        const nrx = -nfy;
        const nry = nfx;

        // Ghost Slipstream Drafting: tailing closely in the wake of your ★ BEST ghost while throttling gives a subtle aerodynamic draft!
        const curFwdPre = car.vx * nfx + car.vy * nfy;
        const draftGhost = getActiveGhost(car);
        if (draftGhost && gas > 0 && curFwdPre > 2.2) {
          const gPose = sampleGhostPose(draftGhost, Math.max(0, car.raceTime - car.lapStartTime));
          if (gPose && gPose.fade > 0.4) {
            const dxG = gPose.x - car.x;
            const dyG = gPose.y - car.y;
            const distG = Math.hypot(dxG, dyG);
            if (distG > 0.42 && distG < 1.85) {
              const angToGhost = Math.atan2(dyG, dxG);
              const inFront = Math.abs(normalizeAngle(angToGhost - car.angle)) < 0.66;
              const aligned = Math.abs(normalizeAngle(gPose.a - car.angle)) < 0.74;
              if (inFront && aligned) {
                isSlipstreaming = true;
                if (!car.slipstreaming && car.slipstreamSfxCd <= 0) {
                  car.slipstreamSfxCd = 1.6;
                  playSfx("click", { pitch: 1.45, volume: 0.35 });
                }
              }
            }
          }
        }

        const accel = (car.boostTimer > 0 ? 18 : isSlipstreaming ? 12.6 : 11.5) * speedScale;
        car.vx += nfx * gas * accel * dt;
        car.vy += nfy * gas * accel * dt;

        // Lateral drift damping: higher driftScale retains more lateral slide; lower = sharper grip
        const forwardVel = car.vx * nfx + car.vy * nfy;
        const sideVel = car.vx * nrx + car.vy * nry;
        const gripBase = Math.min(0.55, Math.max(0.015, 0.06 * Math.pow(driftScale, 1.65)));
        const grip = Math.pow(gripBase, dt);
        const dampedSide = sideVel * grip;

        car.braking = Boolean(held.down && !held.up);
        car.reversing = Boolean(car.braking && forwardVel < -0.25);

        // Tactile hard-braking tire puff when slowing into hairpins
        if (car.braking && !car.reversing && curSpd > 2.2 && car.brakeSmokeCd <= 0) {
          car.brakeSmokeCd = 0.11;
          const layout = api.getLayout();
          const pScale = Math.max(0.65, layout.tile / 38);
          const tires = getRearTirePositions(car);
          S.particles.push({
            x: layout.offX + ((tires.lx + tires.rx) * 0.5) * layout.tile,
            y: layout.offY + ((tires.ly + tires.ry) * 0.5) * layout.tile,
            vx: (-nfx * 0.45 + (Math.random() - 0.5) * 0.5) * pScale,
            vy: (-nfy * 0.45 + (Math.random() - 0.5) * 0.5) * pScale,
            life: 10,
            color: "rgba(215, 220, 232, 0.56)"
          });
        }

        let nextFwd = forwardVel;
        if (Math.abs(sideVel) > 0.8 && curSpd > 1.65) {
          isDrifting = true;
          targetVisualSlip = Math.max(-0.18, Math.min(0.18, -sideVel * 0.065));
          if (car.driftCharge < 1) {
            car.driftCharge = Math.min(1, car.driftCharge + dt / DRIFT_CHARGE_SEC);
          } else {
            car.driftCharge = Math.min(2, car.driftCharge + dt / SUPER_DRIFT_EXTRA_SEC);
          }
          // Tactile audio chime when crossing Tier 1 / Tier 2 drift boost thresholds
          if (car.driftCharge >= 2 && car.driftAudioTier < 2) {
            car.driftAudioTier = 2;
            playSfx("click", { pitch: 1.65 });
          } else if (car.driftCharge >= 1 && car.driftAudioTier < 1) {
            car.driftAudioTier = 1;
            playSfx("click", { pitch: 1.35 });
          }
        } else {
          // Release a charged Drift Mini-Turbo (Tier 1) or Super Drift (Tier 2) when straightening out!
          if (car.driftCharge >= 2 && forwardVel > 1.2 && !held.down) {
            car.boostTimer = Math.max(car.boostTimer, 0.88);
            car.boostStyle = "super";
            nextFwd = Math.min(boostMax, forwardVel + 1.75);
            playSfx("boost", { pitch: 1.32 });
            playSfx("coin", { pitch: 1.5 });
            spawnRing(car, car.x, car.y, "#E07BE0", 1.26, 0.46);
            spawnRing(car, car.x, car.y, "#FFE57F", 0.9, 0.34);
            api.burst(car.x - nfx * 0.25, car.y - nfy * 0.25, "#E07BE0");
            smartPopup(S, api, car.x, car.y, "SUPER DRIFT!", "#9333EA");
            car.driftCharge = 0;
            car.driftAudioTier = 0;
          } else if (car.driftCharge >= 1 && forwardVel > 1.2 && !held.down) {
            car.boostTimer = Math.max(car.boostTimer, 0.58);
            if (car.boostStyle !== "super" && car.boostStyle !== "chain") {
              car.boostStyle = "turbo";
            }
            nextFwd = Math.min(boostMax, forwardVel + 1.25);
            playSfx("boost", { pitch: 1.08 });
            spawnRing(car, car.x, car.y, "#6CE0FF", 1.0, 0.38);
            api.burst(car.x - nfx * 0.25, car.y - nfy * 0.25, "#6CE0FF");
            smartPopup(S, api, car.x, car.y, "DRIFT BOOST!", "#0284C7");
            car.driftCharge = 0;
            car.driftAudioTier = 0;
          } else {
            car.driftCharge = Math.max(0, car.driftCharge - dt * 2.4);
            if (car.driftCharge < 1) car.driftAudioTier = 0;
          }
        }

        // Single-thumb phone cornering assist: carve cleanly through turns at speed without scrubbing all momentum
        // (strictly never accelerates from rest or while braking!)
        const cornerCruise = gas === 0 && steer !== 0 && forwardVel > 0.85;
        if (cornerCruise) {
          const lateralScrub = Math.abs(sideVel - dampedSide);
          nextFwd += lateralScrub * 0.68;
        }

        car.vx = nfx * nextFwd + nrx * dampedSide;
        car.vy = nfy * nextFwd + nry * dampedSide;

        const maxSpd = (car.boostTimer > 0 ? 7.8 : isSlipstreaming ? 5.45 : 5.1) * speedScale;
        const spd = Math.hypot(car.vx, car.vy);
        if (spd > maxSpd) {
          car.vx = (car.vx / spd) * maxSpd;
          car.vy = (car.vy / spd) * maxSpd;
        }
        const drag = Math.pow(
          gas !== 0 ? 0.68 : cornerCruise ? 0.78 : steer !== 0 ? 0.44 : 0.24,
          dt
        );
        car.vx *= drag;
        car.vy *= drag;
      }
      car.slipstreaming = isSlipstreaming;

      // Smoothly kick car tail out visually when drifting for tactile Mario-Kart feel
      car.driftVisualSlip =
        (car.driftVisualSlip || 0) + (targetVisualSlip - (car.driftVisualSlip || 0)) * Math.min(1, dt * 11);

      // Record dual rear-tire skid ribbons while drifting
      if (isDrifting) {
        const tires = getRearTirePositions(car);
        if (car.prevTires) {
          const dLeft = Math.hypot(tires.lx - car.prevTires.lx, tires.ly - car.prevTires.ly);
          if (dLeft > 0.02 && dLeft < 0.8) {
            const maxLife = 2.4;
            const superHot = car.driftCharge >= 2;
            const hot = car.boostTimer > 0 || car.driftCharge >= 1;
            const charged = car.driftCharge >= 0.4 && car.boostTimer <= 0;
            S.skids.push(
              {
                x1: car.prevTires.lx,
                y1: car.prevTires.ly,
                x2: tires.lx,
                y2: tires.ly,
                life: maxLife,
                maxLife,
                superHot,
                hot,
                charged
              },
              {
                x1: car.prevTires.rx,
                y1: car.prevTires.ry,
                x2: tires.rx,
                y2: tires.ry,
                life: maxLife,
                maxLife,
                superHot,
                hot,
                charged
              }
            );
            if (S.skids.length > 220) S.skids.splice(0, S.skids.length - 220);
          }
        }
        car.prevTires = tires;
        car.drifting = true;
        if (car.smokeCd <= 0) {
          car.smokeCd = 0.08;
          const layout = api.getLayout();
          const pScale = Math.max(0.65, layout.tile / 38);
          const sparkCol =
            car.driftCharge >= 2
              ? "#E07BE0"
              : car.driftCharge >= 1
                ? "#FFD166"
                : car.driftCharge >= 0.45
                  ? "#6CE0FF"
                  : car.boostTimer > 0
                    ? "#F4A261"
                    : "rgba(225, 228, 240, 0.75)";
          S.particles.push({
            x: layout.offX + ((tires.lx + tires.rx) * 0.5) * layout.tile,
            y: layout.offY + ((tires.ly + tires.ry) * 0.5) * layout.tile,
            vx: (Math.random() - 0.5) * 0.9 * pScale,
            vy: (Math.random() - 0.5) * 0.9 * pScale,
            life: 14,
            color: sparkCol
          });
        }
      } else {
        car.drifting = false;
        car.prevTires = null;
      }

      if (car.boostTimer > 0) {
        const layout = api.getLayout();
        const pScale = Math.max(0.65, layout.tile / 38);
        const bfx = Math.cos(car.angle);
        const bfy = Math.sin(car.angle);
        const brx = -bfy;
        const bry = bfx;
        const exX = layout.offX + (car.x - bfx * 0.34) * layout.tile;
        const exY = layout.offY + (car.y - bfy * 0.34) * layout.tile;
        const isChain = car.boostStyle === "chain" || car.nitroChain >= 2;
        const isSuper = car.boostStyle === "super";
        const isRocket = car.boostStyle === "rocket";
        const pColA = isChain ? "#B8F4FF" : isSuper ? "#F5C2FF" : isRocket ? "#9CF3C8" : "#FFD166";
        const pColB = isChain ? "#5CE0FF" : isSuper ? "#E07BE0" : isRocket ? "#5DF29B" : "#F48C42";
        for (let i = 0; i < 2; i++) {
          const spread = (Math.random() - 0.5) * 0.9;
          const speed = (1.1 + Math.random() * 1.4) * pScale;
          S.particles.push({
            x: exX + brx * spread * 6 * pScale,
            y: exY + bry * spread * 6 * pScale,
            vx: -bfx * speed + brx * spread * pScale,
            vy: -bfy * speed + bry * spread * pScale,
            life: 11 + Math.floor(Math.random() * 5),
            color: i === 0 ? pColA : pColB
          });
        }
      }

      // Movement, smart two-stage corner funneling for 1-tile tracks (strictly wall-guarded), & crash detection
      const r = 0.27;
      let crashImpact = 0;

      const nx = car.x + car.vx * dt;
      if (!api.rectHitsWall(nx, car.y, r, r)) {
        car.x = nx;
      } else {
        let slidX = false;
        if (car.spinTimer <= 0) {
          for (const probe of [0.13, 0.235]) {
            const canUp = !api.rectHitsWall(nx, car.y - probe, r, r);
            const canDown = !api.rectHitsWall(nx, car.y + probe, r, r);
            if (canUp !== canDown) {
              const step = Math.min(probe, Math.abs(car.vx * dt) + 0.055);
              const slideY = car.y + (canUp ? -1 : 1) * step;
              if (!api.rectHitsWall(car.x, slideY, r, r)) {
                car.y = slideY;
                if (!api.rectHitsWall(nx, car.y, r, r)) car.x = nx;
                car.vx *= 0.92;
                slidX = true;
              }
              break;
            }
          }
        }
        if (!slidX) {
          const perpX = Math.abs(car.vx);
          const parY = Math.abs(car.vy);
          const glancingX = car.spinTimer <= 0 && parY > 1.8 && perpX < parY * 0.65;
          crashImpact = Math.max(crashImpact, perpX);
          car.vx = -car.vx * (glancingX ? 0.24 : 0.38);
          if (glancingX) {
            const tangentAng = car.vy >= 0 ? Math.PI / 2 : -Math.PI / 2;
            const diffAng = normalizeAngle(tangentAng - car.angle);
            const steerDir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
            if (Math.abs(diffAng) < 0.56 && (steerDir === 0 || Math.sign(steerDir) === Math.sign(diffAng))) {
              car.angle = lerpAngle(car.angle, tangentAng, Math.min(0.28, dt * 6.5));
            }
          }
        }
      }

      const ny = car.y + car.vy * dt;
      if (!api.rectHitsWall(car.x, ny, r, r)) {
        car.y = ny;
      } else {
        let slidY = false;
        if (car.spinTimer <= 0) {
          for (const probe of [0.13, 0.235]) {
            const canLeft = !api.rectHitsWall(car.x - probe, ny, r, r);
            const canRight = !api.rectHitsWall(car.x + probe, ny, r, r);
            if (canLeft !== canRight) {
              const step = Math.min(probe, Math.abs(car.vy * dt) + 0.055);
              const slideX = car.x + (canLeft ? -1 : 1) * step;
              if (!api.rectHitsWall(slideX, car.y, r, r)) {
                car.x = slideX;
                if (!api.rectHitsWall(car.x, ny, r, r)) car.y = ny;
                car.vy *= 0.92;
                slidY = true;
              }
              break;
            }
          }
        }
        if (!slidY) {
          const perpY = Math.abs(car.vy);
          const parX = Math.abs(car.vx);
          const glancingY = car.spinTimer <= 0 && parX > 1.8 && perpY < parX * 0.65;
          crashImpact = Math.max(crashImpact, perpY);
          car.vy = -car.vy * (glancingY ? 0.24 : 0.38);
          if (glancingY) {
            const tangentAng = car.vx >= 0 ? 0 : Math.PI;
            const diffAng = normalizeAngle(tangentAng - car.angle);
            const steerDir = (held.right ? 1 : 0) - (held.left ? 1 : 0);
            if (Math.abs(diffAng) < 0.56 && (steerDir === 0 || Math.sign(steerDir) === Math.sign(diffAng))) {
              car.angle = lerpAngle(car.angle, tangentAng, Math.min(0.28, dt * 6.5));
            }
          }
        }
      }

      if (crashImpact > 1.4 && car.crashSoundCd <= 0) {
        const shakeAmt = Math.min(10, Math.max(3, Math.round(crashImpact * 1.45)));
        api.shake?.(shakeAmt);
        car.bumpTimer = 0.14;
        car.crashSoundCd = 0.28;
        car.driftCharge = 0;
        car.driftAudioTier = 0;
        spawnRing(car, car.x, car.y, "#F4A261", 0.78, 0.3);
        api.burst(car.x, car.y, "#F4A261");
        if (crashImpact > 2.3) {
          playSfx("hurt");
          api.flash?.("#DE6B7D");
        }
        if (crashImpact > 3.5) {
          smartPopup(S, api, car.x, car.y, "BONK!", "#EA580C");
        }
      } else if (crashImpact > 0.45 && car.scrapeSparkCd <= 0) {
        // Tactile metallic guardrail sparks + subtle soft tick on light wall rubs (no shake or hurt SFX)
        car.scrapeSparkCd = 0.18;
        playSfx("click", { pitch: 1.55, volume: 0.28 });
        const layout = api.getLayout();
        const pScale = Math.max(0.65, layout.tile / 38);
        const sx = layout.offX + car.x * layout.tile;
        const sy = layout.offY + car.y * layout.tile;
        for (let i = 0; i < 3; i++) {
          const ang = Math.random() * Math.PI * 2;
          const spdSpark = (0.9 + Math.random() * 1.1) * pScale;
          S.particles.push({
            x: sx,
            y: sy,
            vx: Math.cos(ang) * spdSpark,
            vy: Math.sin(ang) * spdSpark,
            r: Math.max(2, layout.tile * 0.055),
            life: 10,
            color: i === 0 ? "#FFE6A8" : "#F4A261"
          });
        }
      }

      // Smooth BFS-guided waypoint angle toward CP (if locked) or Finish (if unlocked) + debounced wrong-way tracker
      if (car.trackMeta) {
        const target = car.lapsTotal > 1 && !car.hitCheckpoint ? car.checkpoint : S.finishPos;
        const distField =
          car.lapsTotal > 1 && !car.hitCheckpoint ? car.trackMeta.distCp : car.trackMeta.distGoal;
        const desiredWp = computeBfsTargetAngle(S.playGrid, distField, car.x, car.y, target);
        car.waypointAngle = lerpAngle(car.waypointAngle, desiredWp, Math.min(1, dt * 11));
        const curSpdWp = Math.hypot(car.vx, car.vy);
        const distTarget = Math.hypot(target.x + 0.5 - car.x, target.y + 0.5 - car.y);
        const headingGap = Math.abs(normalizeAngle(desiredWp - car.angle));
        if (car.spinTimer <= 0 && !S.finished && distTarget > 1.8 && curSpdWp > 1.8 && headingGap > 2.15) {
          car.wrongWayTimer = Math.min(2.0, (car.wrongWayTimer || 0) + dt);
        } else {
          car.wrongWayTimer = Math.max(0, (car.wrongWayTimer || 0) - dt * 3.2);
        }
      }

      // Tile interactions: Nitro pads & Oil slicks
      const tx = Math.floor(car.x);
      const ty = Math.floor(car.y);
      const tileCh = S.playGrid[ty]?.[tx];
      if (tileCh === "o") {
        S.playGrid[ty][tx] = ".";
        car.nitroHits++;
        car.nitroChain = car.boostTimer > 0 ? Math.min(5, (car.nitroChain || 0) + 1) : 1;
        const padKey = `${tx},${ty}`;
        if (!car.collectedPads.has(padKey)) {
          car.collectedPads.add(padKey);
          if (S.coinsGot < S.coinsTotal) S.coinsGot++;
        }
        car.boostTimer = 1.5;
        car.boostStyle = car.nitroChain >= 2 ? "chain" : "nitro";
        const nitroPitch = NITRO_CHAIN_PITCH[Math.min(NITRO_CHAIN_PITCH.length - 1, Math.max(0, car.nitroChain - 1))];
        playSfx("boost", { pitch: nitroPitch });
        spawnRing(car, tx + 0.5, ty + 0.5, "#FFD166", 1.15, 0.42);
        if (car.nitroChain >= 2) {
          spawnRing(car, tx + 0.5, ty + 0.5, "#F4A261", 1.42, 0.5);
        }
        api.burst(car.x, car.y, car.nitroChain >= 2 ? "#F59E0B" : "#E5A93C");
        smartPopup(
          S,
          api,
          car.x,
          car.y,
          car.nitroChain >= 2 ? `NITRO x${car.nitroChain}!` : "NITRO!",
          car.nitroChain >= 2 ? "#9A3412" : "#B45309"
        );
        const nfx = Math.cos(car.angle);
        const nfy = Math.sin(car.angle);
        const curFwd = car.vx * nfx + car.vy * nfy;
        if (curFwd > 0.6 && !held.down) {
          const boosted = Math.min(boostMax, curFwd + 1.4);
          car.vx += nfx * (boosted - curFwd);
          car.vy += nfy * (boosted - curFwd);
        }
        api.emitHud();
      } else if (tileCh === "x" && car.invuln <= 0) {
        car.spinTimer = 0.45;
        car.invuln = 1.4;
        car.bumpTimer = 0.22;
        car.boostTimer = 0;
        car.boostStyle = null;
        car.nitroChain = 0;
        car.driftCharge = 0;
        car.driftAudioTier = 0;
        playSfx("hurt");
        api.shake?.(9);
        api.flash?.("#DE6B7D");
        spawnRing(car, tx + 0.5, ty + 0.5, "#DE6B7D", 1.0, 0.4);
        smartPopup(S, api, car.x, car.y, "SPINOUT!", "#E11D48");
        api.triggerDeath(false);
      }

      // Lap checkpoint check (BFS halfway tile + F1 sector split vs best-lap ghost on multi-lap AND 1-lap replays)
      if (
        !car.hitCheckpoint &&
        Math.hypot(car.x - (car.checkpoint.x + 0.5), car.y - (car.checkpoint.y + 0.5)) <
          car.checkpointRadius
      ) {
        car.hitCheckpoint = true;
        const cpElapsed = Math.max(0.05, car.raceTime - car.lapStartTime);
        car.cpCrossedSec = cpElapsed;
        const activeGhost = getActiveGhost(car);
        const refCp = activeGhost?.cpSec;
        let hasSplit = false;
        let splitDelta = 0;
        if (typeof refCp === "number" && refCp > 0) {
          hasSplit = true;
          splitDelta = cpElapsed - refCp;
          car.sectorDelta = splitDelta;
          car.sectorDeltaTimer = 2.6;
        }
        if (car.lapsTotal > 1) {
          car.cpUnlockFlash = 1.6;
          car.milestoneText =
            hasSplit && splitDelta <= 0
              ? `✓ CHECKPOINT · ★ -${Math.abs(splitDelta).toFixed(1)}s`
              : "✓ CHECKPOINT · FINISH OPEN!";
          car.milestoneAccent = "#5DF29B";
          car.milestoneMaxTimer = 1.45;
          car.milestoneTimer = 1.45;
          if (car.trackMeta) {
            car.guidePath = traceBfsPath(S.playGrid, car.trackMeta.distGoal, car.x, car.y, 18);
            car.guideTimer = 1.25;
            car.guideMaxTimer = 1.25;
            car.guideColor = "#5DF29B";
          }
          let cpText = "CHECKPOINT!";
          let cpColor = "#059669";
          let cpPitch = 1.12;
          if (hasSplit) {
            if (splitDelta <= 0) {
              cpText = `CP ★ -${Math.abs(splitDelta).toFixed(1)}s`;
              cpColor = "#059669";
              cpPitch = 1.26;
            } else {
              cpText = `CP +${splitDelta.toFixed(1)}s`;
              cpColor = "#D97706";
              cpPitch = 1.0;
            }
          }
          playSfx("coin", { pitch: cpPitch });
          spawnRing(car, car.checkpoint.x + 0.5, car.checkpoint.y + 0.5, "#5DF29B", 1.3, 0.52);
          spawnRing(car, S.finishPos.x + 0.5, S.finishPos.y + 0.5, "#5DF29B", 1.1, 0.52);
          api.burst(car.checkpoint.x + 0.5, car.checkpoint.y + 0.5, "#4B9F78");
          smartPopup(S, api, car.x, car.y, cpText, cpColor);
          api.emitHud();
        } else if (hasSplit) {
          // 1-lap track replay against session ghost: fire crisp F1 sector split telemetry!
          playSfx("click", { pitch: splitDelta <= 0 ? 1.26 : 1.0 });
          smartPopup(
            S,
            api,
            car.x,
            car.y,
            splitDelta <= 0 ? `★ -${Math.abs(splitDelta).toFixed(1)}s` : `+${splitDelta.toFixed(1)}s`,
            splitDelta <= 0 ? "#059669" : "#D97706"
          );
        }
      }

      // Record lap ghost sample every ~120ms (in memory; zero servers/accounts)
      const curLapElapsed = Math.max(0, car.raceTime - car.lapStartTime);
      car.ghostSampleAccum += dt;
      if (
        car.currentGhostSamples &&
        car.currentGhostSamples.length < MAX_GHOST_SAMPLES &&
        (car.currentGhostSamples.length === 0 || car.ghostSampleAccum >= GHOST_SAMPLE_SEC)
      ) {
        car.ghostSampleAccum = 0;
        car.currentGhostSamples.push({
          t: curLapElapsed,
          x: car.x,
          y: car.y,
          a: car.angle
        });
      }

      // Finish line / Lap completion
      if (Math.hypot(car.x - (S.finishPos.x + 0.5), car.y - (S.finishPos.y + 0.5)) < 0.62) {
        if (car.lapsTotal <= 1 || car.hitCheckpoint) {
          const lapSec = Math.max(0.1, car.raceTime - car.lapStartTime);
          const prevBest = car.bestLap;
          const isNewBest = prevBest === null || lapSec < prevBest;
          car.lapTimes.push(lapSec);
          if (isNewBest) car.bestLap = lapSec;
          car.lastLapFlash = 2.0;

          // Finalize origin-matched lap ghost recording (startGhost for Lap 1 from P, lapGhost for Lap 2+ from F)
          const completedOrigin = car.lap > 1 && car.separateLapOrigin ? "lap" : "start";
          if (car.currentGhostSamples) {
            car.currentGhostSamples.push({ t: lapSec, x: car.x, y: car.y, a: car.angle });
            const updatedStore = saveSessionGhost(
              car.trackKey,
              lapSec,
              car.currentGhostSamples,
              car.cpCrossedSec,
              completedOrigin
            );
            if (updatedStore) {
              car.ghostStore = updatedStore;
            }
          }

          if (car.lap < car.lapsTotal) {
            car.lapStartTime = car.raceTime;
            car.cpCrossedSec = null;
            car.currentGhostSamples = [{ t: 0, x: car.x, y: car.y, a: car.angle }];
            car.ghostSampleAccum = 0;
            car.lap++;
            car.hitCheckpoint = false;
            car.bestGhost = getActiveGhost(car);
            // Restore nitro pads for next lap with recharge sparkle rings
            for (let y = 0; y < S.sourceGrid.length; y++) {
              for (let x = 0; x < S.sourceGrid[0].length; x++) {
                if (S.sourceGrid[y][x] === "o") {
                  if (S.playGrid[y][x] !== "o") {
                    spawnRing(car, x + 0.5, y + 0.5, "#FFD166", 0.8, 0.45);
                  }
                  S.playGrid[y][x] = "o";
                }
              }
            }
            const isFinalLap = car.lap === car.lapsTotal && car.lapsTotal > 1;
            if (isFinalLap) {
              playSfx("boost", { pitch: 1.22 });
            } else {
              playSfx("coin", { pitch: 1.26 });
            }
            spawnRing(car, car.x, car.y, isFinalLap ? "#FFD166" : "#5DF29B", 1.35, 0.5);
            api.burst(car.x, car.y, isFinalLap ? "#F59E0B" : "#4B9F78");
            const deltaSuffix =
              prevBest !== null
                ? isNewBest
                  ? ` ★ -${(prevBest - lapSec).toFixed(1)}s`
                  : ` +${(lapSec - prevBest).toFixed(1)}s`
                : "";
            if (prevBest !== null) {
              car.sectorDelta = lapSec - prevBest;
              car.sectorDeltaTimer = 2.6;
            }
            const lapBanner = isFinalLap
              ? `FINAL LAP! · ${formatLapTime(lapSec)}${deltaSuffix}`
              : `LAP ${car.lap}/${car.lapsTotal} · ${formatLapTime(lapSec)}${deltaSuffix}`;
            car.milestoneText = isFinalLap
              ? `🔥 FINAL LAP! · ${formatLapTime(lapSec)}`
              : `LAP ${car.lap}/${car.lapsTotal} · ${formatLapTime(lapSec)}`;
            car.milestoneAccent = isFinalLap ? "#FFD166" : "#5DF29B";
            car.milestoneMaxTimer = 1.65;
            car.milestoneTimer = 1.65;
            smartPopup(S, api, car.x, car.y, lapBanner, isFinalLap ? "#D97706" : "#059669");
            api.emitHud();
          } else {
            car.bestGhost = getActiveGhost(car);
            playSfx("win");
            spawnRing(car, car.x, car.y, "#5DF29B", 1.6, 0.6);
            if (prevBest !== null && isNewBest) {
              spawnRing(car, car.x, car.y, "#FFD166", 1.25, 0.48);
            }
            api.burst(car.x, car.y, "#4B9F78");
            // Checkered victory spark burst at the finish gate
            const layout = api.getLayout();
            const pScale = Math.max(0.7, layout.tile / 38);
            for (let i = 0; i < 10; i++) {
              const ang = (Math.PI * 2 * i) / 10;
              S.particles.push({
                x: layout.offX + car.x * layout.tile,
                y: layout.offY + car.y * layout.tile,
                vx: Math.cos(ang) * (1.8 + (i % 2) * 0.7) * pScale,
                vy: Math.sin(ang) * (1.8 + (i % 2) * 0.7) * pScale,
                r: Math.max(3, layout.tile * 0.08),
                life: 24,
                color: i % 3 === 0 ? "#FFD166" : i % 2 === 0 ? "#FFFFFF" : "#1E2232"
              });
            }
            const finishMsg =
              prevBest !== null && isNewBest
                ? `NEW BEST! ${formatLapTime(car.raceTime)}`
                : `FINISH ${formatLapTime(car.raceTime)}`;
            car.milestoneText =
              prevBest !== null && isNewBest
                ? `🏆 NEW BEST! · ${formatLapTime(car.raceTime)}`
                : `🏁 FINISH! · ${formatLapTime(car.raceTime)}`;
            car.milestoneAccent = prevBest !== null && isNewBest ? "#FFD166" : "#5DF29B";
            car.milestoneMaxTimer = 1.8;
            car.milestoneTimer = 1.8;
            smartPopup(S, api, car.x, car.y, finishMsg, "#059669");
            const raceStars = S.deaths === 0 ? 3 : S.deaths <= 2 ? 2 : 1;
            api.triggerWin(raceStars);
          }
        } else if (car.cpHintCd <= 0) {
          car.cpHintCd = 1.6;
          smartPopup(S, api, S.finishPos.x + 0.5, S.finishPos.y + 0.5, "HIT CHECKPOINT!", "#D97706");
        }
      }
    },

    drawBackground(S, api, ctx, layout, colors, ts = performance.now()) {
      if (!S.playGrid.length || !S.playGrid[0]) return;
      const { tile, offX, offY } = layout;
      const cw = S.canvas.width;
      const ch = S.canvas.height;
      const pal = resolveCircuitPalette(S);
      const backdropActive = hasActiveBackdrop(S, colors, api);

      ctx.save();
      // 1. Cross-fade outer stadium grass out smoothly as a painted Gemini backdrop or 3D stage diorama fades in
      // (handles both standalone 2D game.setBackdrop AND Full-Screen Stage SketchScene3D / stageBackdropImg!)
      const backdropAlpha = resolveBackdropAlpha(S, colors, api, ts, true);
      const grassAlpha = 1 - backdropAlpha;

      if (grassAlpha > 0.01) {
        ctx.save();
        if (grassAlpha < 0.999) ctx.globalAlpha = grassAlpha;
        ctx.fillStyle = pal.grassA;
        ctx.fillRect(0, 0, cw, ch);

        const stripeW = Math.max(24, Math.round(tile * 1.15));
        ctx.fillStyle = pal.grassB;
        for (let sx = -ch; sx < cw + ch; sx += stripeW * 2) {
          ctx.beginPath();
          ctx.moveTo(sx, 0);
          ctx.lineTo(sx + stripeW, 0);
          ctx.lineTo(sx + stripeW - ch * 0.28, ch);
          ctx.lineTo(sx - ch * 0.28, ch);
          ctx.closePath();
          ctx.fill();
        }

        // Soft grass-blade speckles across the stadium lawn
        ctx.fillStyle = "rgba(255, 255, 255, 0.055)";
        const tuftStep = Math.max(26, Math.round(tile * 0.95));
        const bladeScale = Math.max(1, tile / 38);
        for (let gy = 10; gy < ch; gy += tuftStep) {
          for (let gx = 10; gx < cw; gx += tuftStep) {
            const h = hash2(gx, gy, 5);
            if (h > 0.55) {
              const tx = gx + (hash2(gx, gy, 7) - 0.5) * 14 * bladeScale;
              const ty = gy + (hash2(gx, gy, 9) - 0.5) * 14 * bladeScale;
              ctx.fillRect(tx, ty, 3 * bladeScale, 1.5 * bladeScale);
              ctx.fillRect(tx + 2 * bladeScale, ty - 2 * bladeScale, 1.5 * bladeScale, 2.5 * bladeScale);
            }
          }
        }

        // Gentle 2.5D top-left sunlit stadium warmth + soft bottom-right vignette
        const sunWash = ctx.createLinearGradient(0, 0, cw, ch);
        sunWash.addColorStop(0, pal.isNight ? "rgba(182, 212, 255, 0.08)" : "rgba(255, 250, 232, 0.11)");
        sunWash.addColorStop(0.5, "rgba(255, 255, 255, 0)");
        sunWash.addColorStop(1, pal.isNight ? "rgba(8, 12, 22, 0.22)" : "rgba(14, 22, 18, 0.14)");
        ctx.fillStyle = sunWash;
        ctx.fillRect(0, 0, cw, ch);

        // Warm F1 night-race stadium corner floodlight halos on twilight biomes (fades smoothly with grassAlpha)
        if (pal.isNight) {
          const floodR = Math.min(cw, ch) * 0.46;
          const corners = [
            [0, 0],
            [cw, 0],
            [0, ch],
            [cw, ch]
          ];
          for (const [fx, fy] of corners) {
            const fg = ctx.createRadialGradient(fx, fy, floodR * 0.04, fx, fy, floodR);
            fg.addColorStop(0, "rgba(255, 240, 200, 0.14)");
            fg.addColorStop(0.5, "rgba(170, 206, 244, 0.06)");
            fg.addColorStop(1, "rgba(170, 206, 244, 0)");
            ctx.fillStyle = fg;
            ctx.fillRect(0, 0, cw, ch);
          }
        }
        ctx.restore();
      }

      const meta = S.car?.trackMeta;
      if (!meta) {
        ctx.restore();
        return;
      }

      const rOut = tile * 0.34;
      const rIn = tile * 0.23;
      const vergePad = Math.max(3, tile * 0.11);

      function addConcaveFilletPath(px, py, corner, centerInset, arcRad, yShift = 0) {
        const y0 = py + yShift;
        if (corner === 0) {
          ctx.moveTo(px - 0.5, y0 - 0.5);
          ctx.lineTo(px + centerInset, y0 - 0.5);
          ctx.lineTo(px + centerInset, y0 + centerInset - arcRad);
          ctx.arc(px + centerInset, y0 + centerInset, arcRad, -Math.PI / 2, Math.PI, true);
          ctx.lineTo(px - 0.5, y0 + centerInset);
          ctx.closePath();
        } else if (corner === 1) {
          ctx.moveTo(px + tile + 0.5, y0 - 0.5);
          ctx.lineTo(px + tile + 0.5, y0 + centerInset);
          ctx.lineTo(px + tile - centerInset + arcRad, y0 + centerInset);
          ctx.arc(px + tile - centerInset, y0 + centerInset, arcRad, 0, -Math.PI / 2, true);
          ctx.lineTo(px + tile - centerInset, y0 - 0.5);
          ctx.closePath();
        } else if (corner === 2) {
          ctx.moveTo(px + tile + 0.5, y0 + tile + 0.5);
          ctx.lineTo(px + tile - centerInset, y0 + tile + 0.5);
          ctx.lineTo(px + tile - centerInset, y0 + tile - centerInset + arcRad);
          ctx.arc(px + tile - centerInset, y0 + tile - centerInset, arcRad, Math.PI / 2, 0, true);
          ctx.lineTo(px + tile + 0.5, y0 + tile - centerInset);
          ctx.closePath();
        } else {
          ctx.moveTo(px - 0.5, y0 + tile + 0.5);
          ctx.lineTo(px - 0.5, y0 + tile - centerInset);
          ctx.lineTo(px + centerInset - arcRad, y0 + tile - centerInset);
          ctx.arc(px + centerInset, y0 + tile - centerInset, arcRad, Math.PI, Math.PI / 2, true);
          ctx.lineTo(px + centerInset, y0 + tile + 0.5);
          ctx.closePath();
        }
      }

      // 2. 2.5D top-left-lit outer embankment drop shadow (single-pass union -> zero tile-seam lines!)
      const shadowShiftX = Math.max(2, tile * 0.065);
      const shadowShiftY = Math.max(3, tile * 0.095);
      ctx.fillStyle = backdropActive ? "rgba(12, 16, 26, 0.34)" : pal.grassShadow;
      ctx.beginPath();
      for (const rt of meta.roadTiles) {
        const px = offX + rt.x * tile;
        const py = offY + rt.y * tile;
        const x0 = px - (rt.wLeft ? vergePad : 0.8);
        const y0 = py - (rt.wTop ? vergePad : 0.8);
        const w = tile + (rt.wLeft ? vergePad : 0.8) + (rt.wRight ? vergePad : 0.8);
        const h = tile + (rt.wTop ? vergePad : 0.8) + (rt.wBot ? vergePad : 0.8);
        const rV = rOut + vergePad * 0.65;
        ctx.roundRect(x0 + shadowShiftX, y0 + shadowShiftY, w, h, [
          rt.rTL ? rV : 0,
          rt.rTR ? rV : 0,
          rt.rBR ? rV : 0,
          rt.rBL ? rV : 0
        ]);
      }
      const shadowFilletR = Math.max(1.5, rIn - vergePad);
      for (const f of meta.innerFillets) {
        addConcaveFilletPath(offX + f.x * tile + shadowShiftX * 0.6, offY + f.y * tile, f.corner, rIn, shadowFilletR, shadowShiftY);
      }
      ctx.fill();

      // 2.5D Darker south/east extruded road apron lip (single-pass union + concave elbows -> spotless raised slab edge!)
      const apronDepth = Math.max(2.8, tile * (backdropAlpha > 0.5 ? 0.095 : 0.075));
      ctx.fillStyle = backdropAlpha > 0.5 ? "rgba(18, 22, 34, 0.72)" : "rgba(18, 22, 32, 0.56)";
      ctx.beginPath();
      for (const rt of meta.roadTiles) {
        if (!rt.wBot && !rt.wRight) continue;
        const px = offX + rt.x * tile;
        const py = offY + rt.y * tile;
        const x0 = px - (rt.wLeft ? 0 : 0.75);
        const y0 = py - (rt.wTop ? 0 : 0.75);
        const w = tile + (rt.wLeft ? 0 : 0.75) + (rt.wRight ? apronDepth * 0.48 : 0.75);
        const h = tile + (rt.wTop ? 0 : 0.75) + (rt.wBot ? apronDepth : 0.75);
        ctx.roundRect(x0, y0, w, h, [
          rt.rTL ? rOut : 0,
          rt.rTR ? rOut : 0,
          rt.rBR ? rOut + apronDepth * 0.4 : 0,
          rt.rBL ? rOut + apronDepth * 0.4 : 0
        ]);
      }
      for (const f of meta.innerFillets) {
        if (f.corner === 0 || f.corner === 1) {
          addConcaveFilletPath(
            offX + f.x * tile + (f.corner === 0 ? apronDepth * 0.42 : 0),
            offY + f.y * tile,
            f.corner,
            rIn,
            rIn,
            apronDepth * 0.85
          );
        }
      }
      ctx.fill();

      // Crisp 2.5D sunlit top-left floating-slab rim when hovering over a painted 3D backdrop (single-pass union)
      if (backdropAlpha > 0.4) {
        const rimPad = Math.max(1.5, tile * 0.042);
        ctx.fillStyle = `rgba(255, 255, 255, ${(0.3 * backdropAlpha).toFixed(3)})`;
        ctx.beginPath();
        for (const rt of meta.roadTiles) {
          if (!rt.wTop && !rt.wLeft) continue;
          const px = offX + rt.x * tile;
          const py = offY + rt.y * tile;
          const x0 = px - (rt.wLeft ? rimPad : 0.5);
          const y0 = py - (rt.wTop ? rimPad : 0.5);
          const w = tile + (rt.wLeft ? rimPad : 0.5) + (rt.wRight ? 0 : 0.5);
          const h = tile + (rt.wTop ? rimPad : 0.5) + (rt.wBot ? 0 : 0.5);
          ctx.roundRect(x0, y0, w, h, [
            rt.rTL ? rOut + rimPad * 0.6 : 0,
            rt.rTR ? rOut : 0,
            rt.rBR ? rOut : 0,
            rt.rBL ? rOut : 0
          ]);
        }
        for (const f of meta.innerFillets) {
          if (f.corner === 2 || f.corner === 3) {
            addConcaveFilletPath(
              offX + f.x * tile - (f.corner === 2 ? rimPad * 0.85 : 0),
              offY + f.y * tile,
              f.corner,
              rIn,
              rIn,
              -rimPad * 0.85
            );
          }
        }
        ctx.fill();
      }

      const vp = vergePad * 0.72;
      ctx.fillStyle = pal.verge;
      ctx.globalAlpha = backdropActive ? 0.56 : 0.46;
      ctx.beginPath();
      for (const rt of meta.roadTiles) {
        const px = offX + rt.x * tile;
        const py = offY + rt.y * tile;
        const x0 = px - (rt.wLeft ? vp : 0.8);
        const y0 = py - (rt.wTop ? vp : 0.8);
        const w = tile + (rt.wLeft ? vp : 0.8) + (rt.wRight ? vp : 0.8);
        const h = tile + (rt.wTop ? vp : 0.8) + (rt.wBot ? vp : 0.8);
        const rV = rOut + vp * 0.65;
        ctx.roundRect(x0, y0, w, h, [
          rt.rTL ? rV : 0,
          rt.rTR ? rV : 0,
          rt.rBR ? rV : 0,
          rt.rBL ? rV : 0
        ]);
      }
      const vergeFilletR = Math.max(2, rIn - vp);
      for (const f of meta.innerFillets) {
        addConcaveFilletPath(offX + f.x * tile, offY + f.y * tile, f.corner, rIn, vergeFilletR, 0);
      }
      ctx.fill();
      ctx.globalAlpha = 1;

      // 3. Continuous smooth dark asphalt roadway (rounded outer corners + inner fillets, zero grid lines!)
      ctx.fillStyle = pal.asphalt;
      ctx.beginPath();
      for (const rt of meta.roadTiles) {
        const px = offX + rt.x * tile;
        const py = offY + rt.y * tile;
        const x0 = px - (rt.wLeft ? 0 : 0.75);
        const y0 = py - (rt.wTop ? 0 : 0.75);
        const w = tile + (rt.wLeft ? 0 : 0.75) + (rt.wRight ? 0 : 0.75);
        const h = tile + (rt.wTop ? 0 : 0.75) + (rt.wBot ? 0 : 0.75);
        ctx.roundRect(x0, y0, w, h, [
          rt.rTL ? rOut : 0,
          rt.rTR ? rOut : 0,
          rt.rBR ? rOut : 0,
          rt.rBL ? rOut : 0
        ]);
      }
      for (const f of meta.innerFillets) {
        addConcaveFilletPath(offX + f.x * tile, offY + f.y * tile, f.corner, rIn, rIn, 0);
      }
      ctx.fill();

      // 5. Subtle tactile asphalt mineral speckles + faint worn-rubber corner racing grooves
      const speckSz = Math.max(1.8, tile * 0.052);
      for (const sp of meta.asphaltSpecks) {
        ctx.fillStyle = sp.light ? pal.asphaltSpeckLight : pal.asphaltSpeckDark;
        ctx.fillRect(offX + sp.x * tile, offY + sp.y * tile, speckSz, speckSz);
      }

      if (meta.curvedCenterlines.length) {
        ctx.save();
        ctx.strokeStyle = "rgba(12, 14, 22, 0.2)";
        ctx.lineWidth = Math.max(5, tile * 0.24);
        ctx.lineCap = "round";
        for (const cc of meta.curvedCenterlines) {
          const px = offX + cc.x * tile;
          const py = offY + cc.y * tile;
          const grooveR = tile * 0.44;
          ctx.beginPath();
          if (cc.corner === 2) {
            ctx.arc(px + tile, py + tile, grooveR, Math.PI + 0.14, Math.PI * 1.5 - 0.14);
          } else if (cc.corner === 3) {
            ctx.arc(px, py + tile, grooveR, -Math.PI / 2 + 0.14, -0.14);
          } else if (cc.corner === 0) {
            ctx.arc(px, py, grooveR, 0.14, Math.PI / 2 - 0.14);
          } else {
            ctx.arc(px + tile, py, grooveR, Math.PI / 2 + 0.14, Math.PI - 0.14);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // 6. Crisp painted road centerlines (both straightaways AND smooth curved bends!)
      if (meta.centerlines.length || meta.curvedCenterlines.length) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 245, 204, 0.28)";
        ctx.lineWidth = Math.max(1.8, tile * 0.055);
        ctx.lineCap = "round";

        for (const c of meta.centerlines) {
          const px = offX + c.x * tile;
          const py = offY + c.y * tile;
          ctx.beginPath();
          if (c.horiz) {
            ctx.moveTo(px + tile * 0.22, py + tile * 0.5);
            ctx.lineTo(px + tile * 0.78, py + tile * 0.5);
          } else {
            ctx.moveTo(px + tile * 0.5, py + tile * 0.22);
            ctx.lineTo(px + tile * 0.5, py + tile * 0.78);
          }
          ctx.stroke();
        }

        ctx.setLineDash([Math.max(4, tile * 0.16), Math.max(4, tile * 0.16)]);
        for (const cc of meta.curvedCenterlines) {
          const px = offX + cc.x * tile;
          const py = offY + cc.y * tile;
          const half = tile * 0.5;
          ctx.beginPath();
          if (cc.corner === 2) {
            ctx.arc(px + tile, py + tile, half, Math.PI, Math.PI * 1.5);
          } else if (cc.corner === 3) {
            ctx.arc(px, py + tile, half, -Math.PI / 2, 0);
          } else if (cc.corner === 0) {
            ctx.arc(px, py, half, 0, Math.PI / 2);
          } else {
            ctx.arc(px + tile, py, half, Math.PI / 2, Math.PI);
          }
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.restore();
      }

      // 7. Seamless clockwise alternating 2.5D beveled F1 kerbs (lit from top-left: light top face, darker side face, soft road-edge shadow)
      const kw = Math.max(3, tile * 0.105);
      const kerbBevel = Math.max(1.2, kw * 0.28);
      const kerbShadow = Math.max(2.2, tile * 0.065);
      const limitW = Math.max(1.2, tile * 0.032);
      for (const k of meta.kerbs) {
        const px = offX + k.x * tile;
        const py = offY + k.y * tile;
        const hasStart = k.trimStartOut || k.trimStartIn;
        const hasEnd = k.trimEndOut || k.trimEndIn;
        const s0 = k.trimStartOut ? rOut : k.trimStartIn ? rIn : 0;
        const s1 = k.trimEndOut ? tile - rOut : k.trimEndIn ? tile - rIn : tile;
        const span = Math.max(0, s1 - s0);
        if (span < 1.5) continue;

        // Soft 2.5D top-left cast shadow onto asphalt along north/west track edges
        if (k.side === 0) {
          ctx.fillStyle = "rgba(12, 14, 24, 0.24)";
          ctx.fillRect(px + s0, py + kw, span, kerbShadow);
        } else if (k.side === 3) {
          ctx.fillStyle = "rgba(12, 14, 24, 0.2)";
          ctx.fillRect(px + kw, py + tile - s1, kerbShadow, span);
        }

        // Topological parity invariant: untrimmed = A B A B; start-trimmed = B A B; end-trimmed = A B A; both = B A
        const segs = hasStart && hasEnd ? 2 : hasStart || hasEnd ? 3 : 4;
        const startParity = hasStart ? 1 : 0;
        const segLen = span / segs;

        for (let i = 0; i < segs; i++) {
          ctx.fillStyle = (i + startParity) % 2 === 0 ? pal.kerbA : pal.kerbB;
          const d = s0 + i * segLen;
          if (k.side === 0) {
            ctx.fillRect(px + d, py, segLen + 0.5, kw);
          } else if (k.side === 1) {
            ctx.fillRect(px + tile - kw, py + d, kw, segLen + 0.5);
          } else if (k.side === 2) {
            ctx.fillRect(px + tile - d - segLen - 0.5, py + tile - kw, segLen + 0.5, kw);
          } else {
            ctx.fillRect(px, py + tile - d - segLen - 0.5, kw, segLen + 0.5);
          }
        }

        // 2.5D Bevel lighting: lighter top-left face + darker bottom-right side face on every raised kerb!
        if (k.side === 0) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.28)";
          ctx.fillRect(px + s0, py, span, kerbBevel);
          ctx.fillStyle = "rgba(16, 18, 28, 0.34)";
          ctx.fillRect(px + s0, py + kw - kerbBevel, span, kerbBevel);
        } else if (k.side === 1) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
          ctx.fillRect(px + tile - kw, py + s0, kerbBevel, span);
          ctx.fillStyle = "rgba(16, 18, 28, 0.36)";
          ctx.fillRect(px + tile - kerbBevel, py + s0, kerbBevel, span);
        } else if (k.side === 2) {
          ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
          ctx.fillRect(px + tile - s1, py + tile - kw, span, kerbBevel);
          ctx.fillStyle = "rgba(16, 18, 28, 0.38)";
          ctx.fillRect(px + tile - s1, py + tile - kerbBevel, span, kerbBevel);
        } else {
          ctx.fillStyle = "rgba(255, 255, 255, 0.26)";
          ctx.fillRect(px, py + tile - s1, kerbBevel, span);
          ctx.fillStyle = "rgba(16, 18, 28, 0.32)";
          ctx.fillRect(px + kw - kerbBevel, py + tile - s1, kerbBevel, span);
        }

        // Subtle crisp white track-limit line just inside each straight kerb
        ctx.fillStyle = "rgba(255, 255, 255, 0.24)";
        if (k.side === 0) ctx.fillRect(px + s0, py + kw, span, limitW);
        else if (k.side === 1) ctx.fillRect(px + tile - kw - limitW, py + s0, limitW, span);
        else if (k.side === 2) ctx.fillRect(px + tile - s1, py + tile - kw - limitW, span, limitW);
        else ctx.fillRect(px + kw, py + tile - s1, limitW, span);
      }

      // Rounded outer corner kerb arcs (clockwise B -> A meets incoming A and outgoing B seamlessly)
      // Plus matching 2.5D bevel highlight/shadow & continuous inner track-limit line!
      const arcR = Math.max(2, rOut - kw * 0.5);
      const outerLimitR = Math.max(1.5, rOut - kw - limitW * 0.5);
      ctx.lineCap = "butt";
      for (const oc of meta.outerCurves) {
        const px = offX + oc.x * tile;
        const py = offY + oc.y * tile;
        let cx, cy, startAng;
        if (oc.corner === 0) {
          cx = px + rOut;
          cy = py + rOut;
          startAng = Math.PI;
        } else if (oc.corner === 1) {
          cx = px + tile - rOut;
          cy = py + rOut;
          startAng = -Math.PI / 2;
        } else if (oc.corner === 2) {
          cx = px + tile - rOut;
          cy = py + tile - rOut;
          startAng = 0;
        } else {
          cx = px + rOut;
          cy = py + tile - rOut;
          startAng = Math.PI / 2;
        }
        const endAng = startAng + Math.PI / 2;
        ctx.lineWidth = kw;
        for (let seg = 0; seg < 2; seg++) {
          ctx.strokeStyle = seg === 0 ? pal.kerbB : pal.kerbA;
          ctx.beginPath();
          ctx.arc(cx, cy, arcR, startAng + seg * (Math.PI / 4) - 0.03, startAng + (seg + 1) * (Math.PI / 4) + 0.03);
          ctx.stroke();
        }
        // 2.5D top-left sunlit outer rim + darker inner lip
        ctx.lineWidth = kerbBevel;
        ctx.strokeStyle = oc.corner === 2 ? "rgba(16, 18, 28, 0.34)" : "rgba(255, 255, 255, 0.24)";
        ctx.beginPath();
        ctx.arc(cx, cy, arcR + kw * 0.34, startAng - 0.02, endAng + 0.02);
        ctx.stroke();

        ctx.strokeStyle = oc.corner === 0 ? "rgba(16, 18, 28, 0.28)" : "rgba(255, 255, 255, 0.16)";
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.5, arcR - kw * 0.34), startAng - 0.02, endAng + 0.02);
        ctx.stroke();

        // Continuous subtle white track-limit line around bend
        ctx.lineWidth = limitW;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
        ctx.beginPath();
        ctx.arc(cx, cy, outerLimitR, startAng - 0.02, endAng + 0.02);
        ctx.stroke();

        // Matching 2.5D top-left cast shadow inside north-west outer bends
        if (oc.corner === 0) {
          ctx.lineWidth = kerbShadow;
          ctx.strokeStyle = "rgba(12, 14, 24, 0.22)";
          ctx.beginPath();
          ctx.arc(cx, cy, Math.max(1.5, outerLimitR - kerbShadow * 0.5), startAng, endAng);
          ctx.stroke();
        }
      }

      // Tangent-matched curved inner apex kerb arcs (clockwise A -> B meets touching B and A seamlessly)
      // Plus matching 2.5D bevel & continuous outer track-limit arc!
      const apexR = rIn + kw * 0.5;
      const apexLimitR = rIn + kw + limitW * 0.5;
      for (const f of meta.innerFillets) {
        const px = offX + f.x * tile;
        const py = offY + f.y * tile;
        let cx, cy, startAng;
        if (f.corner === 0) {
          cx = px + rIn;
          cy = py + rIn;
          startAng = Math.PI;
        } else if (f.corner === 1) {
          cx = px + tile - rIn;
          cy = py + rIn;
          startAng = -Math.PI / 2;
        } else if (f.corner === 2) {
          cx = px + tile - rIn;
          cy = py + tile - rIn;
          startAng = 0;
        } else {
          cx = px + rIn;
          cy = py + tile - rIn;
          startAng = Math.PI / 2;
        }
        const endAng = startAng + Math.PI / 2;
        ctx.lineWidth = kw;
        for (let seg = 0; seg < 2; seg++) {
          ctx.strokeStyle = seg === 0 ? pal.kerbA : pal.kerbB;
          ctx.beginPath();
          ctx.arc(cx, cy, apexR, startAng + seg * (Math.PI / 4) - 0.04, startAng + (seg + 1) * (Math.PI / 4) + 0.04);
          ctx.stroke();
        }
        // 2.5D bevel rim around inner apex kerb
        ctx.lineWidth = kerbBevel;
        ctx.strokeStyle = f.corner === 0 ? "rgba(255, 255, 255, 0.26)" : "rgba(16, 18, 28, 0.26)";
        ctx.beginPath();
        ctx.arc(cx, cy, apexR + kw * 0.34, startAng - 0.02, endAng + 0.02);
        ctx.stroke();

        ctx.strokeStyle = f.corner === 2 ? "rgba(255, 255, 255, 0.22)" : "rgba(16, 18, 28, 0.24)";
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.5, apexR - kw * 0.34), startAng - 0.02, endAng + 0.02);
        ctx.stroke();

        // Continuous white track-limit line around inner apex
        ctx.lineWidth = limitW;
        ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
        ctx.beginPath();
        ctx.arc(cx, cy, apexLimitR, startAng - 0.02, endAng + 0.02);
        ctx.stroke();
      }

      ctx.restore();
    },

    drawUnderTiles(S, api, ctx, layout, colors, ts = performance.now()) {
      if (!S.playGrid.length || !S.playGrid[0]) return;
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const car = S.car;

      // 1. Oriented F1 starting grid bracket + twin staggered tarmac hash marks under P (cleanly inset from kerbs)
      if (S.startPos) {
        const scx = offX + (S.startPos.x + 0.5) * tile;
        const scy = offY + (S.startPos.y + 0.5) * tile;
        const initAng = car ? car.initAngle : 0;
        const half = tile * 0.295;
        ctx.save();
        ctx.translate(scx, scy);
        ctx.rotate(initAng);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.52)";
        ctx.lineWidth = Math.max(2, tile * 0.06);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(-half * 0.45, -half);
        ctx.lineTo(half, -half);
        ctx.lineTo(half, half);
        ctx.lineTo(-half * 0.45, half);
        ctx.stroke();

        // Subtle twin starting-box tarmac ticks + painted P1 pole-position stencil behind nose line
        ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
        ctx.lineWidth = Math.max(1.5, tile * 0.042);
        ctx.beginPath();
        ctx.moveTo(-half * 0.72, -half * 0.48);
        ctx.lineTo(-half * 0.32, -half * 0.48);
        ctx.moveTo(-half * 0.72, half * 0.48);
        ctx.lineTo(-half * 0.32, half * 0.48);
        ctx.stroke();

        ctx.fillStyle = "rgba(255, 255, 255, 0.22)";
        ctx.font = `800 ${Math.max(7, Math.round(tile * 0.19))}px 'DM Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("P1", -half * 0.56, 0.5);

        // Subtle F1 start-box corner lights synced with countdown / GO!
        if (car && (car.countdown > 0 || car.goTimer > 0)) {
          const beat = car.countdown <= 0 ? 0 : Math.ceil(car.countdown / COUNTDOWN_BEAT_SEC);
          const ledCol =
            beat === 0 ? "#4CE08A" : beat === 1 ? "#FFD166" : "#FF5C72";
          const ledR = Math.max(2, tile * 0.052);
          for (const side of [-1, 1]) {
            ctx.fillStyle = ledCol;
            ctx.beginPath();
            ctx.arc(half, side * half, ledR, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // 2. Brief animated BFS racing-line pulse right after GO! or CP unlock
      if (car && car.guideTimer > 0 && car.guidePath && car.guidePath.length > 2) {
        const fade = Math.min(1, car.guideTimer / Math.max(0.2, car.guideMaxTimer * 0.45));
        const wavePos = (1 - car.guideTimer / Math.max(0.2, car.guideMaxTimer)) * (car.guidePath.length + 4);
        ctx.save();
        ctx.strokeStyle = car.guideColor || "#6CE0FF";
        ctx.lineWidth = Math.max(2, tile * 0.065);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        for (let i = 1; i < car.guidePath.length - 1; i++) {
          const p0 = car.guidePath[i];
          const p1 = car.guidePath[i + 1];
          const distWave = Math.abs(i - wavePos);
          const localGlow = Math.max(0.18, 1 - distWave * 0.22);
          const ang = Math.atan2(p1.y - p0.y, p1.x - p0.x);
          const gx = offX + p0.x * tile;
          const gy = offY + p0.y * tile;
          ctx.save();
          ctx.globalAlpha = fade * localGlow * 0.55;
          ctx.translate(gx, gy);
          ctx.rotate(ang);
          ctx.beginPath();
          ctx.moveTo(-tile * 0.08, -tile * 0.14);
          ctx.lineTo(tile * 0.09, 0);
          ctx.lineTo(-tile * 0.08, tile * 0.14);
          ctx.stroke();
          ctx.restore();
        }
        ctx.restore();
      }

      // 3. Dim recharge outlines for spent nitro pads (active pads render cleanly in drawTile)
      const padDirs = car?.trackMeta?.padDirs || {};
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (S.playGrid[y][x] === "o" || S.sourceGrid[y]?.[x] !== "o") continue;
          const cx = offX + (x + 0.5) * tile;
          const cy = offY + (y + 0.5) * tile;
          const padAngle = padDirs[`${x},${y}`] || 0;
          ctx.save();
          ctx.translate(cx, cy);
          ctx.rotate(padAngle);
          ctx.strokeStyle = "rgba(255, 209, 102, 0.3)";
          ctx.setLineDash([3, 3]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(-tile * 0.36, -tile * 0.28, tile * 0.72, tile * 0.56, 5);
          ctx.stroke();
          ctx.setLineDash([]);
          ctx.fillStyle = "rgba(255, 214, 112, 0.34)";
          ctx.font = `700 ${Math.max(8, Math.round(tile * 0.28))}px 'DM Sans', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("⚡", 0, 0.5);
          ctx.restore();
        }
      }

      // 4. Dual rear-tire drift skid marks
      if (S.skids.length) {
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineWidth = Math.max(2, tile * 0.085);
        for (const s of S.skids) {
          const frac = Math.max(0, Math.min(1, s.life / (s.maxLife || 2.4)));
          ctx.strokeStyle = s.superHot
            ? `rgba(216, 118, 224, ${frac * 0.72})`
            : s.hot
              ? `rgba(244, 140, 65, ${frac * 0.65})`
              : s.charged
                ? `rgba(108, 224, 255, ${frac * 0.5})`
                : `rgba(14, 14, 20, ${frac * 0.58})`;
          ctx.beginPath();
          ctx.moveTo(offX + s.x1 * tile, offY + s.y1 * tile);
          ctx.lineTo(offX + s.x2 * tile, offY + s.y2 * tile);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Lap checkpoint ring (BFS halfway marker) with rotating halo & high-contrast badge
      if (car && car.lapsTotal > 1) {
        const cpx = offX + (car.checkpoint.x + 0.5) * tile;
        const cpy = offY + (car.checkpoint.y + 0.5) * tile;
        const pulse = 1 + Math.sin(ts / 260) * 0.07;
        ctx.save();

        // Soft glowing energy pool
        const cpGlow = ctx.createRadialGradient(cpx, cpy, tile * 0.08, cpx, cpy, tile * 0.52);
        cpGlow.addColorStop(
          0,
          car.hitCheckpoint ? "rgba(93, 242, 155, 0.32)" : "rgba(108, 224, 255, 0.34)"
        );
        cpGlow.addColorStop(1, "rgba(108, 224, 255, 0)");
        ctx.fillStyle = cpGlow;
        ctx.beginPath();
        ctx.arc(cpx, cpy, tile * 0.52, 0, Math.PI * 2);
        ctx.fill();

        // Rotating dashed ring (locks solid emerald once passed)
        ctx.save();
        ctx.translate(cpx, cpy);
        if (!car.hitCheckpoint) ctx.rotate(ts * 0.0014);
        ctx.strokeStyle = car.hitCheckpoint ? "#5DF29B" : "#6CE0FF";
        ctx.lineWidth = Math.max(2.2, tile * 0.07);
        ctx.setLineDash(car.hitCheckpoint ? [] : [5, 4]);
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.41 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // High-contrast 2.5D hovering badge pill in center for phone legibility
        const cpBob = Math.sin(ts / 320) * Math.max(0.8, tile * 0.028);
        const badgeW = tile * 0.66;
        const badgeH = tile * 0.36;
        // Soft ground shadow beneath floating badge
        ctx.fillStyle = "rgba(10, 14, 22, 0.36)";
        ctx.beginPath();
        ctx.roundRect(cpx - badgeW / 2 + 1.5, cpy - badgeH / 2 + 3, badgeW, badgeH, badgeH / 2);
        ctx.fill();

        ctx.fillStyle = car.hitCheckpoint ? "rgba(18, 68, 46, 0.9)" : "rgba(16, 36, 56, 0.9)";
        ctx.beginPath();
        ctx.roundRect(cpx - badgeW / 2, cpy - badgeH / 2 + cpBob, badgeW, badgeH, badgeH / 2);
        ctx.fill();

        ctx.fillStyle = car.hitCheckpoint ? "#9CF3C8" : "#D6F5FF";
        ctx.font = `800 ${Math.max(9, Math.round(tile * 0.24))}px 'DM Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(car.hitCheckpoint ? "✓ CP" : "CP", cpx, cpy + cpBob + 0.5);
        ctx.restore();
      }

      // 6. Transient expanding shockwave rings (nitro, checkpoint, lap recharge, crash)
      if (car && car.effects && car.effects.length) {
        ctx.save();
        for (const ef of car.effects) {
          const frac = 1 - Math.max(0, Math.min(1, ef.life / (ef.maxLife || 0.4)));
          const rad = tile * (0.18 + frac * (ef.maxRadius || 0.95));
          ctx.globalAlpha = (1 - frac) * 0.78;
          ctx.strokeStyle = ef.color || "#FFD166";
          ctx.lineWidth = Math.max(1.5, tile * 0.09 * (1 - frac * 0.65));
          ctx.beginPath();
          ctx.arc(offX + ef.x * tile, offY + ef.y * tile, rad, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile, ts = performance.now(), colors) {
      const car = S.car;
      const pal = resolveCircuitPalette(S);

      // 1. Grass terrain tiles (#) — NEVER draw square maze blocks!
      // Smoothly cross-fade off-track props out in lockstep with outer stadium grass as a painted backdrop fades in.
      if (ch === "#") {
        const backdropAlpha = resolveBackdropAlpha(S, colors, api, ts, false);
        const propAlpha = 1 - backdropAlpha;
        if (propAlpha <= 0.02) return true;
        const prop = car?.trackMeta?.grassProps?.[`${x},${y}`];
        if (!prop) return true;

        const cx = px + (0.5 + prop.ox) * tile;
        const cy = py + (0.5 + prop.oy) * tile;
        const swayX = Math.sin(ts / 920 + x * 1.3 + y * 0.9) * Math.max(0.45, tile * 0.018);
        const swayY = Math.cos(ts / 1180 + x * 0.7 + y * 1.1) * Math.max(0.3, tile * 0.011);

        ctx.save();
        if (propAlpha < 0.999) ctx.globalAlpha = propAlpha;
        if (prop.kind === "tree") {
          const rad = tile * 0.28 * prop.scale;
          // Soft 2.5D top-left-lit ground shadow (cast bottom-right)
          ctx.fillStyle = "rgba(18, 42, 22, 0.3)";
          ctx.beginPath();
          ctx.ellipse(cx + rad * 0.24, cy + rad * 0.3, rad * 1.06, rad * 0.86, 0, 0, Math.PI * 2);
          ctx.fill();

          // Dark outer foliage ring
          ctx.fillStyle = pal.treeDark;
          ctx.beginPath();
          ctx.arc(cx + swayX * 0.4, cy + swayY * 0.4, rad, 0, Math.PI * 2);
          ctx.fill();

          // Mid foliage crown (shifts subtly with breeze)
          ctx.fillStyle = pal.treeMid;
          ctx.beginPath();
          ctx.arc(cx - rad * 0.09 + swayX * 0.8, cy - rad * 0.1 + swayY * 0.8, rad * 0.76, 0, Math.PI * 2);
          ctx.fill();

          // Sunlit top-left treetop highlight
          ctx.fillStyle = pal.treeLight;
          ctx.beginPath();
          ctx.arc(cx - rad * 0.24 + swayX, cy - rad * 0.24 + swayY, rad * 0.38, 0, Math.PI * 2);
          ctx.fill();
        } else if (prop.kind === "bush") {
          const rad = tile * 0.19 * prop.scale;
          ctx.fillStyle = "rgba(18, 42, 22, 0.24)";
          ctx.beginPath();
          ctx.ellipse(cx + 2, cy + 2.5, rad * 1.16, rad * 0.85, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = pal.treeDark;
          ctx.beginPath();
          ctx.arc(cx - rad * 0.4 + swayX * 0.4, cy + rad * 0.12, rad * 0.72, 0, Math.PI * 2);
          ctx.arc(cx + rad * 0.4 + swayX * 0.4, cy + rad * 0.12, rad * 0.72, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = pal.treeMid;
          ctx.beginPath();
          ctx.arc(cx - rad * 0.42 + swayX * 0.6, cy + rad * 0.04, rad * 0.7, 0, Math.PI * 2);
          ctx.arc(cx + rad * 0.42 + swayX * 0.6, cy + rad * 0.04, rad * 0.7, 0, Math.PI * 2);
          ctx.arc(cx + swayX * 0.7, cy - rad * 0.24 + swayY * 0.5, rad * 0.76, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = pal.treeLight;
          ctx.beginPath();
          ctx.arc(cx - rad * 0.14 + swayX * 0.8, cy - rad * 0.34 + swayY * 0.6, rad * 0.36, 0, Math.PI * 2);
          ctx.fill();
        } else if (prop.kind === "barrier") {
          // 2.5D extruded F1 safety foam barrier block (lit top-left: light top face, darker front side face, soft shadow)
          const bw = tile * 0.58;
          const bh = Math.max(6, tile * 0.21);
          const depth = Math.max(2.5, tile * 0.08);
          const br = bh * 0.44;
          ctx.translate(cx, cy);
          if (!prop.horiz) ctx.rotate(Math.PI / 2);

          // Soft drop shadow cast bottom-right
          ctx.fillStyle = "rgba(14, 28, 18, 0.36)";
          ctx.beginPath();
          ctx.roundRect(-bw / 2 + 2.5, -bh / 2 + depth + 2.2, bw, bh, br);
          ctx.fill();

          // Darker extruded side/front face
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(-bw / 2, -bh / 2 + depth, bw, bh, br);
          ctx.clip();
          const segs = 3;
          const sw = bw / segs;
          for (let i = 0; i < segs; i++) {
            ctx.fillStyle = i % 2 === 0 ? pal.tireA : pal.tireB;
            ctx.fillRect(-bw / 2 + i * sw, -bh / 2 + depth, sw + 0.5, bh);
          }
          ctx.fillStyle = "rgba(16, 18, 28, 0.34)";
          ctx.fillRect(-bw / 2, -bh / 2 + depth, bw, bh);
          ctx.restore();

          // Lighter raised top face
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(-bw / 2, -bh / 2, bw, bh, br);
          ctx.clip();
          for (let i = 0; i < segs; i++) {
            ctx.fillStyle = i % 2 === 0 ? pal.tireA : pal.tireB;
            ctx.fillRect(-bw / 2 + i * sw, -bh / 2, sw + 0.5, bh);
          }
          // Top-left sunlit highlight strip
          ctx.fillStyle = "rgba(255, 255, 255, 0.34)";
          ctx.fillRect(-bw / 2, -bh / 2, bw, bh * 0.38);
          ctx.restore();

          ctx.strokeStyle = "rgba(22, 26, 36, 0.4)";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.roundRect(-bw / 2, -bh / 2, bw, bh, br);
          ctx.stroke();

          // Tiny gently waving marshal pennant on select hairpin barriers (fades cleanly with propAlpha)
          if (prop.hasFlag) {
            const wave = Math.sin(ts / 220 + x * 1.7 + y) * Math.max(1.2, tile * 0.04);
            const poleX = bw * 0.34;
            const poleH = Math.max(7, tile * 0.24);
            ctx.strokeStyle = "#ECEFF6";
            ctx.lineWidth = Math.max(1.2, tile * 0.036);
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(poleX, 0);
            ctx.lineTo(poleX, -poleH);
            ctx.stroke();

            const flagW = Math.max(5.5, tile * 0.17);
            const flagH = Math.max(3.6, tile * 0.11);
            ctx.fillStyle = pal.kerbA;
            ctx.beginPath();
            ctx.moveTo(poleX, -poleH);
            ctx.quadraticCurveTo(poleX + flagW * 0.55, -poleH + wave * 0.5, poleX + flagW, -poleH + flagH * 0.45 + wave * 0.4);
            ctx.lineTo(poleX, -poleH + flagH);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
        return true;
      }

      // 2. Pure Neon Directional Nitro Boost Pads (o) — replaces generic spinning coin!
      if (ch === "o") {
        const cx = px + tile * 0.5;
        const cy = py + tile * 0.5;
        const padAngle = car?.trackMeta?.padDirs?.[`${x},${y}`] || 0;
        const pulse = 0.5 + 0.5 * Math.sin(ts / 210 + x * 0.9 + y * 0.6);

        ctx.save();
        // Asphalt amber neon underglow
        const glow = ctx.createRadialGradient(cx, cy, tile * 0.08, cx, cy, tile * 0.64);
        glow.addColorStop(0, `rgba(255, 204, 77, ${0.42 + pulse * 0.18})`);
        glow.addColorStop(0.58, `rgba(244, 158, 66, ${0.18 + pulse * 0.1})`);
        glow.addColorStop(1, "rgba(244, 158, 66, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(cx, cy, tile * 0.64, 0, Math.PI * 2);
        ctx.fill();

        ctx.translate(cx, cy);
        ctx.rotate(padAngle);

        // Recessed metallic pad plate
        const padW = tile * 0.82;
        const padH = tile * 0.64;
        ctx.fillStyle = "rgba(22, 24, 34, 0.92)";
        ctx.strokeStyle = `rgba(255, 214, 92, ${0.78 + pulse * 0.22})`;
        ctx.lineWidth = Math.max(1.8, tile * 0.058);
        ctx.beginPath();
        ctx.roundRect(-padW / 2, -padH / 2, padW, padH, Math.max(4, tile * 0.14));
        ctx.fill();
        ctx.stroke();

        // Luminous amber side rails
        ctx.strokeStyle = `rgba(255, 232, 138, ${0.38 + pulse * 0.25})`;
        ctx.lineWidth = Math.max(1.2, tile * 0.04);
        ctx.beginPath();
        ctx.moveTo(-padW * 0.38, -padH * 0.34);
        ctx.lineTo(padW * 0.38, -padH * 0.34);
        ctx.moveTo(-padW * 0.38, padH * 0.34);
        ctx.lineTo(padW * 0.38, padH * 0.34);
        ctx.stroke();

        // 3 animated Mario-Kart / F-Zero neon chevrons sweeping forward (>>>)
        const wave = (ts / 340 + x * 0.35 + y * 0.25) % 3;
        ctx.lineWidth = Math.max(2.1, tile * 0.075);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        const slots = [-0.24, 0.0, 0.24];
        for (let i = 0; i < 3; i++) {
          const distToWave = Math.min(Math.abs(wave - i), 3 - Math.abs(wave - i));
          const lit = Math.max(0, 1 - distToWave * 0.85);
          const chX = slots[i] * tile;
          ctx.strokeStyle =
            lit > 0.55
              ? `rgba(255, 250, 186, ${0.82 + lit * 0.18})`
              : `rgba(255, 198, 72, ${0.42 + lit * 0.4})`;
          ctx.beginPath();
          ctx.moveTo(chX - tile * 0.075, -tile * 0.17);
          ctx.lineTo(chX + tile * 0.075, 0);
          ctx.lineTo(chX - tile * 0.075, tile * 0.17);
          ctx.stroke();
        }
        ctx.restore();
        return true;
      }

      // 3. Animated Iridescent Oil Slick Hazard (x) with proximity caution shimmer
      if (ch === "x") {
        const shimmer = 0.5 + 0.5 * Math.sin(ts / 380 + x * 1.3 + y * 0.9);
        const nearCar =
          car &&
          car.countdown <= 0 &&
          car.invuln <= 0 &&
          !S.finished &&
          Math.hypot(car.x - (x + 0.5), car.y - (y + 0.5)) < 2.35;
        ctx.save();
        if (nearCar) {
          const warnPulse = 0.5 + 0.5 * Math.sin(ts / 120);
          ctx.strokeStyle = `rgba(244, 114, 134, ${(0.35 + warnPulse * 0.42).toFixed(3)})`;
          ctx.lineWidth = Math.max(1.6, tile * 0.052);
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(px + tile / 2, py + tile / 2, tile * (0.4 + warnPulse * 0.04), 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        ctx.fillStyle = "rgba(14, 15, 22, 0.9)";
        ctx.beginPath();
        ctx.ellipse(px + tile / 2, py + tile / 2, tile * 0.36, tile * 0.25, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(${Math.round(135 + shimmer * 55)}, ${Math.round(115 + (1 - shimmer) * 60)}, 225, ${0.45 + shimmer * 0.25})`;
        ctx.lineWidth = Math.max(1.3, tile * 0.048);
        ctx.beginPath();
        ctx.ellipse(
          px + tile * 0.48,
          py + tile * 0.48,
          tile * (0.22 + shimmer * 0.04),
          tile * (0.13 + shimmer * 0.025),
          0.25,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        // 2.5D directional drop shadow + gentle bob for oil hazard sprite
        const oilBob = Math.sin(ts / 320 + x * 1.1 + y * 0.7) * Math.max(0.8, tile * 0.032);
        const foeSprite = S.sprites?.foe || "🛢️";
        ctx.fillStyle = "rgba(8, 10, 16, 0.42)";
        ctx.beginPath();
        ctx.ellipse(px + tile * 0.54, py + tile * 0.62, tile * 0.21, tile * 0.11, 0, 0, Math.PI * 2);
        ctx.fill();
        if (foeSprite !== "🛢️" && foeSprite !== "🛢") {
          // Crisp frosted lavender-white disc + coral caution rim so remixed dark foes (👾 / 👻) pop off dark asphalt!
          ctx.fillStyle = "rgba(244, 240, 255, 0.78)";
          ctx.strokeStyle = "rgba(232, 116, 146, 0.84)";
          ctx.lineWidth = Math.max(1.5, tile * 0.048);
          ctx.beginPath();
          ctx.arc(px + tile / 2, py + tile / 2 + oilBob, tile * 0.29, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
        api.drawEmoji(foeSprite, px + tile / 2, py + tile / 2 + oilBob, tile * 0.46);
        return true;
      }

      // 4. High-Contrast Checkered Finish Gate (F) — crisp padlock when locked, glowing 🏁 when open!
      if (ch === "F") {
        const cx = px + tile * 0.5;
        const cy = py + tile * 0.5;
        const locked = Boolean(car && car.lapsTotal > 1 && !car.hitCheckpoint);
        const pulse = 0.5 + 0.5 * Math.sin(ts / 220);
        const vertRoad = car?.trackMeta?.finishVerticalRoad ?? true;

        ctx.save();
        // Checkered finish strip clipped cleanly inside straight AND rounded outer corner kerbs (zero kerb bleed!)
        const kerbInset = Math.max(3, tile * 0.105) + Math.max(1.2, tile * 0.032) + 0.5;
        const fwL = api.isWallAt(x - 1, y);
        const fwR = api.isWallAt(x + 1, y);
        const fwT = api.isWallAt(x, y - 1);
        const fwB = api.isWallAt(x, y + 1);
        const inL = fwL ? kerbInset : 0;
        const inR = fwR ? kerbInset : 0;
        const inT = fwT ? kerbInset : 0;
        const inB = fwB ? kerbInset : 0;
        const innerCornerR = Math.max(0, tile * 0.34 - kerbInset);
        const cells = 4;
        const sq = tile / cells;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(
          px + inL,
          py + inT,
          Math.max(2, tile - inL - inR),
          Math.max(2, tile - inT - inB),
          [
            fwT && fwL ? innerCornerR : 0,
            fwT && fwR ? innerCornerR : 0,
            fwB && fwR ? innerCornerR : 0,
            fwB && fwL ? innerCornerR : 0
          ]
        );
        ctx.clip();
        ctx.globalAlpha = locked ? 0.42 : 0.82;
        for (let r = 0; r < cells; r++) {
          for (let c = 0; c < cells; c++) {
            const onStrip = vertRoad ? r === 1 || r === 2 : c === 1 || c === 2;
            if (!onStrip) continue;
            ctx.fillStyle = (r + c) % 2 === 0 ? "#FFFFFF" : "#151722";
            ctx.fillRect(px + c * sq, py + r * sq, sq + 0.3, sq + 0.3);
          }
        }
        ctx.restore();

        // 2.5D top-left-lit Finish Gantry Pylons centered strictly on kerb shoulders (clears lock/finish halo cleanly)
        const pylonR = Math.max(2.4, tile * 0.072);
        const pylonEdges = car?.trackMeta?.finishPylonEdges || [];
        for (const [ex, ey] of pylonEdges) {
          const gx = cx + ex * tile;
          const gy = cy + ey * tile;
          ctx.fillStyle = "rgba(10, 12, 20, 0.44)";
          ctx.beginPath();
          ctx.arc(gx + 1.8, gy + 2.4, pylonR * 1.05, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#484E64";
          ctx.beginPath();
          ctx.arc(gx, gy + 1.2, pylonR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "#D9DFEC";
          ctx.beginPath();
          ctx.arc(gx, gy, pylonR, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = locked ? "#F07052" : "#5DF29B";
          ctx.beginPath();
          ctx.arc(gx, gy, pylonR * 0.54, 0, Math.PI * 2);
          ctx.fill();
        }

        if (locked) {
          const lockBob = Math.sin(ts / 290) * Math.max(0.8, tile * 0.03);
          // Subtle warm-amber dashed lock ring (cleanly clear of kerb-mounted pylons)
          ctx.strokeStyle = "rgba(255, 168, 92, 0.72)";
          ctx.lineWidth = Math.max(1.8, tile * 0.052);
          ctx.setLineDash([4, 3]);
          ctx.beginPath();
          ctx.arc(cx, cy, tile * 0.34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);

          // 2.5D ground shadow cast bottom-right
          ctx.fillStyle = "rgba(10, 12, 20, 0.44)";
          ctx.beginPath();
          ctx.ellipse(cx + 2, cy + tile * 0.14, tile * 0.24, tile * 0.17, 0, 0, Math.PI * 2);
          ctx.fill();

          // Dark backing circle so padlock reads crisply against checkered squares
          ctx.fillStyle = "rgba(20, 22, 32, 0.9)";
          ctx.beginPath();
          ctx.arc(cx, cy + lockBob, tile * 0.26, 0, Math.PI * 2);
          ctx.fill();

          // Bright silver-white shackle (high contrast on dark asphalt!)
          ctx.strokeStyle = "#F5F7FF";
          ctx.lineWidth = Math.max(2.3, tile * 0.072);
          ctx.beginPath();
          ctx.arc(cx, cy - tile * 0.055 + lockBob, tile * 0.095, Math.PI, 0);
          ctx.stroke();

          // 2.5D lock body: darker lower side face + lighter top face + dark keyhole
          ctx.fillStyle = "#B84930";
          ctx.beginPath();
          ctx.roundRect(cx - tile * 0.14, cy - tile * 0.01 + lockBob, tile * 0.28, tile * 0.22, 4);
          ctx.fill();

          ctx.fillStyle = "#F07052";
          ctx.beginPath();
          ctx.roundRect(cx - tile * 0.14, cy - tile * 0.038 + lockBob, tile * 0.28, tile * 0.2, 4);
          ctx.fill();

          ctx.fillStyle = "#1E1F2A";
          ctx.beginPath();
          ctx.arc(cx, cy + tile * 0.062 + lockBob, Math.max(1.5, tile * 0.036), 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Unlocked Finish: vibrant pulsing emerald aura + waving 🏁 with ground shadow
          const fg = ctx.createRadialGradient(cx, cy, tile * 0.08, cx, cy, tile * 0.6);
          fg.addColorStop(0, `rgba(93, 242, 155, ${0.38 + pulse * 0.2})`);
          fg.addColorStop(1, "rgba(93, 242, 155, 0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(cx, cy, tile * 0.6, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(93, 242, 155, ${0.65 + pulse * 0.3})`;
          ctx.lineWidth = Math.max(2, tile * 0.062);
          ctx.beginPath();
          ctx.arc(cx, cy, tile * (0.35 + pulse * 0.035), 0, Math.PI * 2);
          ctx.stroke();

          // Orbiting emerald-gold sparkles draw the player's eye straight to the unlocked finish!
          const sparkOrbit = tile * 0.43;
          for (let sp = 0; sp < 3; sp++) {
            const sa = ts * 0.0026 + (sp * Math.PI * 2) / 3;
            const sx = cx + Math.cos(sa) * sparkOrbit;
            const sy = cy + Math.sin(sa) * sparkOrbit;
            ctx.fillStyle = sp % 2 === 0 ? "rgba(156, 243, 200, 0.9)" : "rgba(255, 229, 127, 0.9)";
            ctx.beginPath();
            ctx.arc(sx, sy, Math.max(2, tile * 0.052), 0, Math.PI * 2);
            ctx.fill();
          }

          // High-contrast 2.5D emerald-rimmed medal disc so 🏁 pops unmistakably over the checkered strip
          const bob = Math.sin(ts / 210) * Math.max(1.2, tile * 0.035);
          ctx.fillStyle = "rgba(10, 14, 22, 0.42)";
          ctx.beginPath();
          ctx.ellipse(cx + 2, cy + tile * 0.2, tile * 0.26, tile * 0.15, 0, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = "rgba(16, 48, 38, 0.92)";
          ctx.strokeStyle = "rgba(122, 245, 180, 0.92)";
          ctx.lineWidth = Math.max(1.8, tile * 0.052);
          ctx.beginPath();
          ctx.arc(cx, cy + bob, tile * 0.27, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          // Subtle top-left 2.5D glass specular rim on the medal
          ctx.strokeStyle = "rgba(255, 255, 255, 0.34)";
          ctx.lineWidth = Math.max(1.1, tile * 0.03);
          ctx.beginPath();
          ctx.arc(cx, cy + bob, tile * 0.225, -Math.PI * 0.85, -Math.PI * 0.22);
          ctx.stroke();

          api.drawEmoji(S.sprites.goal || "🏁", cx, cy + bob, tile * 0.43);
        }
        ctx.restore();
        return true;
      }

      return false;
    },

    drawActors(S, api, ctx, layout, colors, ts = performance.now()) {
      const car = S.car;
      if (!car) return;
      const { tile, offX, offY } = layout;

      // Session Best-Lap Ghost Marker (replays origin-matched fastest lap on Lap 2+ and replays!)
      const activeGhost = getActiveGhost(car);
      if (activeGhost && car.countdown <= 0 && !S.finished) {
        const curLapSec = Math.max(0, car.raceTime - car.lapStartTime);
        const pose = sampleGhostPose(activeGhost, curLapSec);
        if (pose && pose.fade > 0.02) {
          // Subtle holographic slipstream trail behind the ghost
          ctx.save();
          for (let step = 3; step >= 1; step--) {
            const tp = sampleGhostPose(activeGhost, Math.max(0, curLapSec - step * 0.11));
            if (!tp) continue;
            const tAlpha = (0.28 - step * 0.065) * pose.fade;
            ctx.fillStyle = `rgba(148, 232, 255, ${tAlpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(offX + tp.x * tile, offY + tp.y * tile, tile * (0.19 - step * 0.032), 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();

          const gx = offX + pose.x * tile;
          const gy = offY + pose.y * tile;
          const pulse = 0.88 + 0.12 * Math.sin(ts / 190);
          const neckAndNeck = Math.hypot(car.x - pose.x, car.y - pose.y) < 1.85;
          ctx.save();
          ctx.globalAlpha = (neckAndNeck ? 0.8 : 0.68) * pose.fade;
          ctx.translate(gx, gy);

          // Soft cyan-pearl holographic aura (with warm rivalry shimmer when racing neck-and-neck!)
          const gGrad = ctx.createRadialGradient(0, 0, tile * 0.05, 0, 0, tile * 0.44);
          gGrad.addColorStop(0, neckAndNeck ? "rgba(255, 236, 168, 0.58)" : "rgba(186, 240, 255, 0.55)");
          gGrad.addColorStop(1, "rgba(126, 214, 255, 0)");
          ctx.fillStyle = gGrad;
          ctx.beginPath();
          ctx.arc(0, 0, tile * (neckAndNeck ? 0.5 : 0.44) * pulse, 0, Math.PI * 2);
          ctx.fill();

          if (neckAndNeck) {
            ctx.strokeStyle = "rgba(255, 224, 128, 0.72)";
            ctx.lineWidth = Math.max(1.4, tile * 0.044);
            ctx.beginPath();
            ctx.arc(0, 0, tile * (0.39 + 0.06 * Math.sin(ts / 110)), 0, Math.PI * 2);
            ctx.stroke();
          }

          // Rotated translucent ghost chassis & sleek nose chevron
          ctx.save();
          ctx.rotate(pose.a);
          ctx.fillStyle = "rgba(218, 246, 255, 0.34)";
          ctx.strokeStyle = neckAndNeck ? "rgba(255, 232, 152, 0.95)" : "rgba(154, 232, 255, 0.9)";
          ctx.lineWidth = Math.max(1.5, tile * 0.05);
          ctx.setLineDash([3, 2.5]);
          ctx.beginPath();
          ctx.ellipse(0, 0, tile * 0.31, tile * 0.21, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.fillStyle = "rgba(242, 252, 255, 0.94)";
          ctx.beginPath();
          ctx.moveTo(tile * 0.25, 0);
          ctx.lineTo(-tile * 0.11, -tile * 0.12);
          ctx.lineTo(-tile * 0.04, 0);
          ctx.lineTo(-tile * 0.11, tile * 0.12);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Tiny crisp "BEST" micro-pill above ghost (clamped cleanly inside top edge)
          ctx.fillStyle = "rgba(16, 34, 52, 0.8)";
          const tagW = Math.max(28, tile * 0.82);
          const tagH = Math.max(11, tile * 0.3);
          const desiredTagY = -tile * 0.48;
          const tagCenterY = gy + desiredTagY - tagH * 0.5 < 4 ? tile * 0.48 : desiredTagY;
          ctx.beginPath();
          ctx.roundRect(-tagW / 2, tagCenterY - tagH * 0.5, tagW, tagH, tagH / 2);
          ctx.fill();
          ctx.fillStyle = neckAndNeck ? "#FFE99E" : "#CCF4FF";
          ctx.font = `800 ${Math.max(8, Math.round(tile * 0.2))}px 'DM Sans', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("★ BEST", 0, tagCenterY + 0.5);

          ctx.restore();
        }
      }

      // Subtle local jolt on wall crash or tactile engine rev vibration on the starting grid
      let joltX = 0;
      let joltY = 0;
      if (car.bumpTimer > 0) {
        const mag = (car.bumpTimer / 0.14) * Math.max(2, tile * 0.08);
        joltX = Math.sin(ts * 0.09) * mag;
        joltY = Math.cos(ts * 0.11) * mag;
      } else if (car.revving && car.countdown > 0) {
        const revMag = Math.max(0.8, tile * 0.032);
        joltX = Math.sin(ts * 0.14) * revMag;
        joltY = Math.cos(ts * 0.17) * revMag;
      }

      const cx = offX + car.x * tile + joltX;
      const cy = offY + car.y * tile + joltY;
      const spd = Math.hypot(car.vx, car.vy);

      // BFS path-following next-objective waypoint chevron (steers around walls toward CP or F; pulses if heading wrong way!)
      if (car.countdown <= 0 && !S.finished) {
        const target =
          car.lapsTotal > 1 && !car.hitCheckpoint ? car.checkpoint : S.finishPos;
        const distT = Math.hypot(target.x + 0.5 - car.x, target.y + 0.5 - car.y);
        if (distT > 1.8) {
          const angT = car.waypointAngle ?? Math.atan2(target.y + 0.5 - car.y, target.x + 0.5 - car.x);
          const headingDiff = Math.abs(normalizeAngle(angT - car.angle));
          const wrongWay = spd > 1.8 && headingDiff > 2.1;
          const wpScale = wrongWay ? 1.12 + 0.16 * Math.sin(ts / 95) : 1;
          const orbit = tile * (wrongWay ? 0.6 : 0.56);
          const isCpTarget = car.lapsTotal > 1 && !car.hitCheckpoint;
          ctx.save();
          ctx.translate(cx + Math.cos(angT) * orbit, cy + Math.sin(angT) * orbit);
          ctx.rotate(angT);
          ctx.scale(wpScale, wpScale);
          ctx.fillStyle = wrongWay
            ? "rgba(255, 209, 102, 0.98)"
            : isCpTarget
              ? "rgba(108, 224, 255, 0.94)"
              : "rgba(93, 242, 155, 0.94)";
          ctx.strokeStyle = "rgba(16, 18, 28, 0.78)";
          ctx.lineWidth = Math.max(1.2, tile * 0.04);
          ctx.beginPath();
          ctx.moveTo(tile * 0.14, 0);
          ctx.lineTo(-tile * 0.06, -tile * 0.095);
          ctx.lineTo(-tile * 0.02, 0);
          ctx.lineTo(-tile * 0.06, tile * 0.095);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Tactile pulsing rev ring around car on the starting box when priming a Rocket Start!
      if (car.revving && car.countdown > 0 && !S.paused) {
        const revPulse = 0.5 + 0.5 * Math.sin(ts / 70);
        const lastBeat = car.countdown < COUNTDOWN_BEAT_SEC;
        ctx.save();
        ctx.strokeStyle = lastBeat
          ? `rgba(93, 242, 155, ${(0.55 + revPulse * 0.35).toFixed(3)})`
          : `rgba(255, 209, 102, ${(0.42 + revPulse * 0.32).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.8, tile * 0.055);
        ctx.beginPath();
        ctx.arc(cx, cy, tile * (0.43 + revPulse * 0.06), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Spinout dizzy swirl arcs while slipping on oil
      if (car.spinTimer > 0) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ts * 0.015);
        ctx.strokeStyle = "rgba(255, 152, 172, 0.85)";
        ctx.lineWidth = Math.max(2, tile * 0.065);
        ctx.lineCap = "round";
        for (let k = 0; k < 2; k++) {
          const base = k * Math.PI;
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.48, base, base + Math.PI * 0.55);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 2.5D top-left-lit directional ground shadow (cast consistently bottom-right in world space)
      ctx.save();
      ctx.translate(cx + tile * 0.06, cy + tile * 0.1);
      ctx.rotate(car.angle);
      ctx.fillStyle = "rgba(8, 10, 18, 0.44)";
      ctx.beginPath();
      ctx.ellipse(0, 0, tile * 0.39, tile * 0.27, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Headlight cone, boost exhaust/speed lines, drift arc/sparks & dynamic underglow
      const pal = resolveCircuitPalette(S);
      const carBob = Math.sin(ts / (spd > 1.2 || car.revving ? 150 : 280)) * Math.max(0.7, tile * 0.024);
      ctx.save();
      ctx.translate(cx, cy + carBob);
      ctx.rotate(car.angle);

      // Forward headlight beam so heading is unmistakable for any emoji or doodle (brighter in night biomes!)
      const beamLen = pal.isNight ? tile * 1.18 : tile * 0.98;
      const beamAlpha = pal.isNight ? 0.58 : 0.44;
      const beamGrad = ctx.createLinearGradient(tile * 0.22, 0, beamLen, 0);
      beamGrad.addColorStop(0, `rgba(255, 246, 196, ${beamAlpha})`);
      beamGrad.addColorStop(1, "rgba(255, 246, 196, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(tile * 0.2, -tile * 0.13);
      ctx.lineTo(beamLen, -tile * (pal.isNight ? 0.42 : 0.36));
      ctx.lineTo(beamLen, tile * (pal.isNight ? 0.42 : 0.36));
      ctx.lineTo(tile * 0.2, tile * 0.13);
      ctx.closePath();
      ctx.fill();

      // Drift mini-turbo (Tier 1) & Super Drift (Tier 2) charge arc + twin rear-wheel spark rays!
      if (car.driftCharge > 0.15 && car.spinTimer <= 0) {
        const superReady = car.driftCharge >= 2;
        const charged = car.driftCharge >= 1;
        const span = superReady
          ? Math.PI * 0.74
          : Math.PI * 0.58 * Math.min(1, car.driftCharge);
        const sparkStroke = superReady
          ? Math.floor(ts / 75) % 2 === 0
            ? "#E88CE8"
            : "#FFE57F"
          : charged
            ? Math.floor(ts / 90) % 2 === 0
              ? "#FFE57F"
              : "#FF9F43"
            : "#6CE0FF";
        ctx.strokeStyle = sparkStroke;
        ctx.lineWidth = Math.max(superReady ? 3 : 2.4, tile * (superReady ? 0.095 : 0.08));
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.45, Math.PI - span / 2, Math.PI + span / 2);
        ctx.stroke();

        // Mario-Kart-style rear tire spark rays while actively drifting
        if (car.drifting && car.driftCharge > 0.25) {
          const rayCount = superReady ? 3 : 2;
          const baseLen = tile * (superReady ? 0.34 : charged ? 0.27 : 0.2);
          ctx.lineWidth = Math.max(1.4, tile * 0.048);
          for (const side of [-1, 1]) {
            const wy = side * tile * 0.17;
            const wx = -tile * 0.22;
            for (let k = 0; k < rayCount; k++) {
              const phase = (ts * 0.02 + k * 2.1 + (side > 0 ? 0.9 : 0)) % 1;
              const rayLen = baseLen * (0.55 + phase * 0.65);
              const spread = side * (0.28 + k * 0.24 + Math.sin(ts * 0.04 + k) * 0.1);
              ctx.globalAlpha = 0.92 - phase * 0.4;
              ctx.strokeStyle = k === 1 && superReady ? "#FFE57F" : sparkStroke;
              ctx.beginPath();
              ctx.moveTo(wx, wy);
              ctx.lineTo(wx - Math.cos(spread) * rayLen, wy + Math.sin(spread) * rayLen);
              ctx.stroke();
            }
          }
          ctx.globalAlpha = 1;
        }
      }

      // Turbo flame plume & sleek flank speed lines (shifts color for Nitro Chains, Super Drift & Rocket Start!)
      if (car.boostTimer > 0) {
        const flicker = 0.85 + Math.sin(ts * 0.06) * 0.25;
        const isChain = car.boostStyle === "chain" || car.nitroChain >= 2;
        const isSuper = car.boostStyle === "super";
        const isRocket = car.boostStyle === "rocket";
        const outerFlame = isChain
          ? "rgba(92, 224, 255, 0.94)"
          : isSuper
            ? "rgba(224, 123, 224, 0.94)"
            : isRocket
              ? "rgba(93, 242, 155, 0.94)"
              : "rgba(255, 168, 52, 0.92)";
        const innerFlame = isChain
          ? "rgba(232, 252, 255, 0.97)"
          : isSuper
            ? "rgba(255, 244, 186, 0.97)"
            : isRocket
              ? "rgba(232, 255, 210, 0.97)"
              : "rgba(255, 246, 178, 0.96)";
        const plumeScale = isChain || isSuper ? 0.88 : 0.76;

        ctx.fillStyle = outerFlame;
        ctx.beginPath();
        ctx.moveTo(-tile * 0.26, -tile * (isChain ? 0.17 : 0.15));
        ctx.lineTo(-tile * (plumeScale * flicker), 0);
        ctx.lineTo(-tile * 0.26, tile * (isChain ? 0.17 : 0.15));
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = innerFlame;
        ctx.beginPath();
        ctx.moveTo(-tile * 0.26, -tile * 0.075);
        ctx.lineTo(-tile * ((plumeScale * 0.68) * flicker), 0);
        ctx.lineTo(-tile * 0.26, tile * 0.075);
        ctx.closePath();
        ctx.fill();

        if (spd > 3.0) {
          ctx.strokeStyle = isChain
            ? "rgba(176, 242, 255, 0.64)"
            : isSuper
              ? "rgba(245, 194, 255, 0.62)"
              : "rgba(255, 244, 190, 0.56)";
          ctx.lineWidth = Math.max(1.4, tile * 0.048);
          ctx.lineCap = "round";
          const streak = tile * (0.36 + 0.14 * flicker);
          ctx.beginPath();
          ctx.moveTo(-tile * 0.16, -tile * 0.31);
          ctx.lineTo(-tile * 0.16 - streak, -tile * 0.31);
          ctx.moveTo(-tile * 0.16, tile * 0.31);
          ctx.lineTo(-tile * 0.16 - streak, tile * 0.31);
          ctx.stroke();
        }
      }

      // Sleek cyan aerodynamic slipstream ribbons when drafting behind the ★ BEST ghost!
      if (car.slipstreaming && car.spinTimer <= 0) {
        const flow = (ts * 0.015) % 1;
        ctx.strokeStyle = `rgba(142, 236, 255, ${(0.58 + 0.22 * Math.sin(ts / 90)).toFixed(3)})`;
        ctx.lineWidth = Math.max(1.4, tile * 0.045);
        ctx.lineCap = "round";
        for (const side of [-1, 1]) {
          const yOut = side * tile * 0.27;
          ctx.beginPath();
          ctx.moveTo(tile * (0.44 - flow * 0.14), side * tile * 0.08);
          ctx.quadraticCurveTo(tile * 0.14, yOut, -tile * (0.28 + flow * 0.18), yOut * 1.12);
          ctx.stroke();
        }
      }

      // Dynamic neon chassis underglow ring (sleek fit around vehicle footprint; matches boostStyle!)
      const isChainGlow = car.boostTimer > 0 && (car.boostStyle === "chain" || car.nitroChain >= 2);
      const isSuperGlow = car.boostTimer > 0 && car.boostStyle === "super";
      const isRocketGlow = car.boostTimer > 0 && car.boostStyle === "rocket";
      const underGlow =
        isChainGlow
          ? "rgba(92, 224, 255, 0.44)"
          : isSuperGlow
            ? "rgba(224, 123, 224, 0.44)"
            : isRocketGlow
              ? "rgba(93, 242, 155, 0.44)"
              : car.boostTimer > 0
                ? "rgba(255, 176, 66, 0.42)"
                : car.driftCharge >= 2
                  ? "rgba(224, 123, 224, 0.42)"
                  : car.driftCharge >= 1
                    ? "rgba(255, 214, 102, 0.38)"
                    : car.driftCharge > 0.2 || car.slipstreaming
                      ? "rgba(108, 224, 255, 0.36)"
                      : "rgba(92, 198, 242, 0.26)";
      const underStroke =
        isChainGlow
          ? "#6CE0FF"
          : isSuperGlow
            ? "#E88CE8"
            : isRocketGlow
              ? "#5DF29B"
              : car.boostTimer > 0
                ? "#FFC857"
                : car.driftCharge >= 2
                  ? "#E88CE8"
                  : car.driftCharge >= 1
                    ? "#FFE57F"
                    : car.driftCharge > 0.2 || car.slipstreaming
                      ? "#6CE0FF"
                      : colors.heroCol;
      const hasCustomDoodle = Boolean(S.heroImage);
      const glowRx = hasCustomDoodle ? tile * 0.43 : tile * 0.35;
      const glowRy = hasCustomDoodle ? tile * 0.35 : tile * 0.185;
      ctx.fillStyle = underGlow;
      ctx.strokeStyle = underStroke;
      ctx.lineWidth = Math.max(1.6, tile * 0.055);
      ctx.beginPath();
      ctx.ellipse(0, 0, glowRx, glowRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny forward nose chevron at front of chassis (clears custom doodle sticker cleanly)
      const noseTip = hasCustomDoodle ? tile * 0.5 : tile * 0.39;
      const noseBase = hasCustomDoodle ? tile * 0.39 : tile * 0.28;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(noseTip, 0);
      ctx.lineTo(noseBase, -tile * 0.08);
      ctx.lineTo(noseBase, tile * 0.08);
      ctx.closePath();
      ctx.fill();

      // Rear brake lights (crimson) and reverse lamps (white)
      if (car.braking && car.spinTimer <= 0) {
        const tailColor = car.reversing ? "rgba(245, 248, 255, 0.94)" : "rgba(255, 72, 92, 0.96)";
        const glowColor = car.reversing ? "rgba(220, 236, 255, 0.36)" : "rgba(255, 64, 86, 0.45)";
        const rLight = Math.max(2.2, tile * 0.075);
        for (const side of [-1, 1]) {
          const ly = side * tile * 0.14;
          const lx = -tile * 0.29;
          ctx.fillStyle = glowColor;
          ctx.beginPath();
          ctx.arc(lx, ly, rLight * 2.1, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = tailColor;
          ctx.beginPath();
          ctx.arc(lx, ly, rLight, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.restore();

      // Draw Gemini's chosen sprite or kid's cutout doodle via api.drawHero rotated to heading (+ subtle drift slip kick).
      // Emoji scaled generously (0.78*tile) so 🏎️ pops cleanly on both desktop and phone;
      // left-facing vehicle emojis are shifted slightly along their upright roof axis to sit dead-center inside the oval.
      const blinkAlpha =
        car.invuln > 0 && Math.floor(car.invuln * 12) % 2 === 0 ? 0.58 : 1;
      const heroSize = S.heroImage ? tile * 0.68 : tile * 0.78;
      const heroY = cy + carBob;
      const drawAngle = car.angle + (car.spinTimer > 0 ? 0 : car.driftVisualSlip || 0);
      ctx.save();
      ctx.globalAlpha = blinkAlpha;
      if (!S.heroImage && isLeftFacingVehicle(S.sprites?.hero)) {
        const roofShift = heroSize * 0.08;
        if (Math.cos(drawAngle) >= 0) {
          ctx.translate(cx, heroY);
          ctx.scale(-1, 1);
          api.drawHero(
            -Math.sin(drawAngle) * roofShift,
            -Math.cos(drawAngle) * roofShift,
            heroSize,
            -drawAngle
          );
        } else {
          const leftAng = drawAngle - Math.PI;
          api.drawHero(
            cx + Math.sin(leftAng) * roofShift,
            heroY - Math.cos(leftAng) * roofShift,
            heroSize,
            leftAng
          );
        }
      } else {
        api.drawHero(cx, heroY, heroSize, drawAngle);
      }
      ctx.restore();
    },

    drawOverlay(S, api, ctx, layout, colors, ts = performance.now()) {
      const car = S.car;
      if (!car) return;
      // Never clutter Screen 2 live thumbnail previews with HUD pills or countdown gantries
      if (S.canvas?.id === "lensCanvas") return;
      // Hide canvas HUD pills behind Full-Screen Stage's initial frosted Start overlay so zero dark blobs blur underneath
      if (S.paused && S.silentPause && !S.hasActivePlay) return;

      // Subtle arcade edge speed-streaks during high-speed Turbo/Nitro boost (tinted to boostStyle!)
      const curSpd = Math.hypot(car.vx, car.vy);
      if (car.boostTimer > 0 && curSpd > 3.8 && !S.finished) {
        const streakStyle = car.nitroChain >= 2 ? "chain" : car.boostStyle || "turbo";
        drawSpeedLines(ctx, S.canvas, ts, Math.min(1, car.boostTimer / 0.6), streakStyle);
      }

      // On-canvas Race Telemetry HUD (drawn above particles & popups)
      const hudMetrics = drawRacerHud(S, ctx, layout, ts);

      // Non-blocking top-center milestone broadcast pill (CHECKPOINT / FINAL LAP!)
      if (!S.paused && !S.finished && car.countdown <= 0 && car.milestoneTimer > 0 && car.milestoneText) {
        drawMilestoneBanner(car, ctx, S.canvas, hudMetrics);
      }

      // 3-2-1-GO! Countdown overlay (hidden while S.paused so Full-Screen Stage shows one clean start screen)
      if (!S.paused && (car.countdown > 0 || car.goTimer > 0)) {
        drawCountdownOverlay(car, ctx, S.canvas);
      }
    }
  };

  function drawMilestoneBanner(car, ctx, canvas, hudMetrics) {
    const cw = canvas.width;
    const ch = canvas.height;
    const narrow = cw < 460;
    const scale = Math.max(0.82, Math.min(1.32, Math.min(cw / 640, ch / 420)));
    const maxT = Math.max(0.3, car.milestoneMaxTimer || 1.45);
    const elapsed = maxT - car.milestoneTimer;
    const enterT = Math.min(1, elapsed / 0.16);
    const exitT = Math.min(1, car.milestoneTimer / 0.28);
    const alpha = Math.min(enterT, exitT);
    if (alpha <= 0.02) return;

    const popScale = 0.88 + 0.12 * (1 - Math.pow(1 - enterT, 3));
    const fontPx = Math.round((narrow ? 11 : 13) * scale * 10) / 10;
    const pillH = Math.round((narrow ? 23 : 28) * scale);

    ctx.save();
    ctx.font = `800 ${fontPx}px 'DM Sans', sans-serif`;
    const textW = Math.ceil(ctx.measureText(car.milestoneText).width);
    const pillW = Math.min(cw - 24, textW + Math.round(26 * scale));

    const halfW = pillW / 2;
    const gapPad = Math.round(10 * scale);
    const fitsTopCenter =
      hudMetrics &&
      cw / 2 - halfW > hudMetrics.leftOccupiedEnd + gapPad &&
      cw / 2 + halfW < hudMetrics.rightOccupiedStart - gapPad;
    const bannerY = fitsTopCenter
      ? hudMetrics.topY + hudMetrics.pillH / 2
      : (hudMetrics ? hudMetrics.topY + hudMetrics.pillH : 36) + pillH / 2 + Math.round(6 * scale);

    ctx.globalAlpha = alpha;
    ctx.translate(cw / 2, bannerY);
    ctx.scale(popScale, popScale);

    ctx.fillStyle = "rgba(18, 22, 34, 0.9)";
    ctx.strokeStyle = car.milestoneAccent || "#5DF29B";
    ctx.lineWidth = Math.max(1.5, 1.8 * scale);
    ctx.beginPath();
    ctx.roundRect(-halfW, -pillH / 2, pillW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = car.milestoneAccent === "#FFD166" ? "#FFE99E" : "#C4FFE0";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(car.milestoneText, 0, 0.5);
    ctx.restore();
  }

  function drawSpeedLines(ctx, canvas, ts, intensity, boostStyle = "turbo") {
    const cw = canvas.width;
    const ch = canvas.height;
    const scale = Math.max(0.85, Math.min(1.5, Math.min(cw / 640, ch / 420)));
    ctx.save();
    const rgb =
      boostStyle === "chain"
        ? "142, 238, 255"
        : boostStyle === "super"
          ? "240, 178, 255"
          : boostStyle === "rocket"
            ? "142, 248, 192"
            : "255, 240, 178";
    ctx.strokeStyle = `rgba(${rgb}, ${(0.22 * intensity).toFixed(3)})`;
    ctx.lineWidth = 2 * scale;
    ctx.lineCap = "round";
    for (let i = 0; i < 6; i++) {
      const phase = ((ts * 0.008 + i * 0.41) % 1);
      const y = (0.16 + (i / 5) * 0.68) * ch;
      const len = (18 + phase * 28) * scale;
      const edgeOff = (6 + (1 - phase) * 14) * scale;
      // Left edge streak
      ctx.beginPath();
      ctx.moveTo(edgeOff, y);
      ctx.lineTo(edgeOff + len, y);
      ctx.stroke();
      // Right edge streak
      ctx.beginPath();
      ctx.moveTo(cw - edgeOff, y);
      ctx.lineTo(cw - edgeOff - len, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawRacerHud(S, ctx, layout, ts) {
    const car = S.car;
    const cw = S.canvas.width;
    const ch = S.canvas.height;
    const cssW = S.canvas?.clientWidth || cw;
    const narrowCanvas = cw < 460;
    const phoneScaled = !narrowCanvas && cssW > 0 && cssW < 420 && cw / cssW > 1.18;
    // Cap scale at 1.38 so full-screen desktop canvases (1280x800+) keep sleek pills clear of track kerbs
    const scale = Math.max(0.85, Math.min(1.38, Math.min(cw / 640, ch / 420)));
    const pad = Math.round(8 * scale);
    const strokeW = Math.max(1.2, 1.25 * scale);
    const curLapSec = Math.max(0, car.raceTime - car.lapStartTime);
    const isFinalLap = !S.finished && car.lapsTotal > 1 && car.lap === car.lapsTotal;

    const rows = S.playGrid.length || 9;
    const cols = S.playGrid[0]?.length || 16;
    const { tile, offX, offY } = layout;

    ctx.save();

    let baseFont = narrowCanvas ? 11.5 : phoneScaled ? 14.5 : 13;
    let fontSize = Math.round(baseFont * scale * 10) / 10;
    ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
    let leftText;
    if (S.finished) {
      const bestSuffix =
        car.lapsTotal > 1 && car.bestLap !== null ? `  ★ ${formatLapTime(car.bestLap)}` : "";
      leftText = `🏁 FINISH  ·  ${formatLapTime(car.raceTime)}${bestSuffix}`;
    } else {
      const lapLabel = isFinalLap ? "FINAL LAP" : `LAP ${car.lap}/${car.lapsTotal}`;
      const timeLabel = formatLapTime(curLapSec);
      const ghostPrefix = getActiveGhost(car) ? "👻" : "★";
      const bestLabel = car.bestLap !== null ? `  ${ghostPrefix} ${formatLapTime(car.bestLap)}` : "";
      leftText = `${lapLabel}  ·  ${timeLabel}${bestLabel}`;
    }

    // Top-right: Turbo readiness & live Nitro Chain pill
    let turboText = "⚡ TURBO READY";
    let turboColor = "#FFD166";
    let fillFrac = 1;
    const isChainBoost = car.boostTimer > 0 && car.nitroChain >= 2;
    if (isChainBoost) {
      turboText = narrowCanvas ? `⚡ x${car.nitroChain}!` : `⚡ NITRO x${car.nitroChain}!`;
      turboColor = "#B8F4FF";
      fillFrac = Math.min(1, car.boostTimer / 1.5);
    } else if (car.boostTimer > 0) {
      turboText = "⚡ BOOST!";
      turboColor = "#FF9F43";
      fillFrac = Math.min(1, car.boostTimer / 1.5);
    } else if (car.boostCooldown > 0) {
      turboText = `⚡ ${car.boostCooldown.toFixed(1)}s`;
      turboColor = "#B8BED4";
      fillFrac = Math.max(0, 1 - car.boostCooldown / 2.6);
    }
    if ((narrowCanvas || phoneScaled) && turboText === "⚡ TURBO READY") turboText = "⚡ READY";

    let pillH = Math.round((narrowCanvas ? 24 : phoneScaled ? 30 : 28) * scale);
    let spPillH = Math.round((narrowCanvas ? 21 : phoneScaled ? 26 : 24) * scale);

    // Anchor HUD pills cleanly into track margins without ever colliding with the top/bottom kerbs
    const trackBot = offY + rows * tile;
    const topSpace = Math.floor(offY);
    const botSpace = Math.floor(ch - trackBot);
    if (topSpace >= 28 && topSpace < pillH + pad * 1.5) {
      pillH = Math.max(22, topSpace - 8);
      fontSize = Math.min(fontSize, Math.round(pillH * 0.48 * 10) / 10);
      ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
    }
    if (botSpace >= 26 && botSpace < spPillH + pad * 1.5) {
      spPillH = Math.max(20, botSpace - 8);
    }

    const wideSideMargins = topSpace < pillH + pad && offX >= Math.max(115 * scale, pad * 6);
    const hudLeftX = wideSideMargins
      ? pad
      : offX > pad * 4
        ? Math.max(pad, Math.round(offX - tile * 0.1))
        : pad;
    const hudRightEdge = wideSideMargins
      ? cw - pad
      : offX > pad * 4
        ? Math.min(cw - pad, Math.round(offX + cols * tile + tile * 0.1))
        : cw - pad;
    const availW = Math.max(200, hudRightEdge - hudLeftX);

    const topY =
      offY - pillH - pad > pad * 2.2
        ? Math.round(offY - pillH - pad)
        : topSpace >= pillH + 6
          ? Math.max(4, Math.round((topSpace - pillH) * 0.5))
          : pad;
    const spY =
      botSpace - spPillH - pad > pad * 2.2
        ? Math.min(ch - pad - spPillH, Math.round(trackBot + pad))
        : botSpace >= spPillH + 6
          ? Math.min(ch - spPillH - 4, Math.round(trackBot + (botSpace - spPillH) * 0.5))
          : ch - pad - spPillH;

    let padX = Math.round(20 * scale);
    let leftW = Math.ceil(ctx.measureText(leftText).width) + padX;
    let rightW = Math.ceil(ctx.measureText(turboText).width) + padX;
    if (leftW + rightW + pad > availW) {
      fontSize = Math.round(11 * scale * 10) / 10;
      ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
      if (turboText === "⚡ TURBO READY") turboText = "⚡ READY";
      padX = Math.round(16 * scale);
      leftW = Math.ceil(ctx.measureText(leftText).width) + padX;
      rightW = Math.ceil(ctx.measureText(turboText).width) + padX;
    }

    // Top-left pill
    ctx.fillStyle =
      S.finished || (car.lastLapFlash > 0 && Math.floor(ts / 160) % 2 === 0)
        ? "rgba(32, 112, 76, 0.92)"
        : "rgba(18, 22, 32, 0.86)";
    ctx.strokeStyle =
      S.finished || car.lastLapFlash > 0
        ? "rgba(122, 234, 178, 0.88)"
        : isFinalLap
          ? "rgba(255, 209, 102, 0.78)"
          : "rgba(255, 255, 255, 0.22)";
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.roundRect(hudLeftX, topY, leftW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = isFinalLap ? "#FFE89E" : "#F7F8FC";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(leftText, hudLeftX + padX * 0.5, topY + pillH / 2 + 0.5);

    // Transient F1 live sector split pill pinned beside top-left lap pill after crossing CP against ghost
    let leftOccupiedEnd = hudLeftX + leftW;
    if (!S.finished && car.sectorDeltaTimer > 0 && typeof car.sectorDelta === "number") {
      const ahead = car.sectorDelta <= 0;
      const splitText = ahead
        ? `★ -${Math.abs(car.sectorDelta).toFixed(1)}s`
        : `+${car.sectorDelta.toFixed(1)}s`;
      const splitFont = Math.round(fontSize * 0.9 * 10) / 10;
      ctx.font = `800 ${splitFont}px 'DM Sans', sans-serif`;
      const splitW = Math.ceil(ctx.measureText(splitText).width) + Math.round(14 * scale);
      const splitX = hudLeftX + leftW + Math.round(6 * scale);
      const rxCheck = hudRightEdge - rightW;
      if (splitX + splitW + Math.round(8 * scale) < rxCheck) {
        leftOccupiedEnd = splitX + splitW;
        ctx.save();
        ctx.globalAlpha = Math.min(1, car.sectorDeltaTimer / 0.45);
        ctx.fillStyle = ahead ? "rgba(20, 96, 66, 0.92)" : "rgba(128, 72, 18, 0.92)";
        ctx.strokeStyle = ahead ? "rgba(122, 245, 180, 0.88)" : "rgba(255, 209, 102, 0.82)";
        ctx.lineWidth = strokeW;
        ctx.beginPath();
        ctx.roundRect(splitX, topY, splitW, pillH, pillH / 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = ahead ? "#C6FFE2" : "#FFE6A8";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(splitText, splitX + splitW / 2, topY + pillH / 2 + 0.5);
        ctx.restore();
      }
      ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
    }

    // Top-right pill
    const rx = hudRightEdge - rightW;
    const turboPulse = car.turboReadyFlash > 0 ? Math.min(1, car.turboReadyFlash / 0.55) : 0;
    ctx.fillStyle =
      turboPulse > 0.05
        ? `rgba(74, 58, 22, ${(0.86 + turboPulse * 0.08).toFixed(3)})`
        : "rgba(18, 22, 32, 0.86)";
    ctx.strokeStyle =
      isChainBoost
        ? "rgba(108, 224, 255, 0.92)"
        : turboPulse > 0.05
          ? "rgba(255, 232, 138, 0.96)"
          : car.boostCooldown <= 0 || car.boostTimer > 0
            ? "rgba(255, 209, 102, 0.72)"
            : "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.roundRect(rx, topY, rightW, pillH, pillH / 2);
    ctx.fill();

    if (fillFrac > 0 && fillFrac < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rx, topY, rightW, pillH, pillH / 2);
      ctx.clip();
      ctx.fillStyle =
        isChainBoost
          ? "rgba(108, 224, 255, 0.4)"
          : car.boostTimer > 0
            ? "rgba(255, 159, 67, 0.38)"
            : "rgba(255, 209, 102, 0.22)";
      ctx.fillRect(rx, topY, rightW * fillFrac, pillH);
      ctx.restore();
    }
    ctx.stroke();

    ctx.fillStyle = turboColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(turboText, rx + rightW / 2, topY + pillH / 2 + 0.5);

    // Bottom-right compact speedometer / countdown rev tachometer pill (sits cleanly over the outer margin)
    const speedScale = Math.max(0.55, Math.min(1.85, Number(S.physics?.speed) || 1));
    const maxDisplaySpd = 7.8 * speedScale;
    const curSpd = Math.hypot(car.vx, car.vy);
    const isCountdownRev = car.countdown > 0 && car.revving && !S.finished;
    const revFinalBeat = isCountdownRev && car.countdown < COUNTDOWN_BEAT_SEC;
    const spdFrac = isCountdownRev
      ? 0.62 + 0.32 * (0.5 + 0.5 * Math.sin(ts / 65))
      : Math.min(1, curSpd / Math.max(0.1, maxDisplaySpd));
    const kmh = Math.round(curSpd * 30);

    const spPillW = Math.round((narrowCanvas ? 96 : phoneScaled ? 124 : 114) * scale);
    const spX = hudRightEdge - spPillW;

    ctx.fillStyle = "rgba(18, 22, 32, 0.86)";
    ctx.strokeStyle =
      revFinalBeat
        ? "rgba(93, 242, 155, 0.88)"
        : isCountdownRev
          ? "rgba(255, 209, 102, 0.84)"
          : car.boostTimer > 0
            ? "rgba(255, 159, 67, 0.78)"
            : car.driftCharge >= 1
              ? "rgba(255, 214, 102, 0.78)"
              : "rgba(255, 255, 255, 0.2)";
    ctx.lineWidth = strokeW;
    ctx.beginPath();
    ctx.roundRect(spX, spY, spPillW, spPillH, spPillH / 2);
    ctx.fill();

    if (spdFrac > 0.02) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(spX, spY, spPillW, spPillH, spPillH / 2);
      ctx.clip();
      ctx.fillStyle =
        revFinalBeat
          ? "rgba(93, 242, 155, 0.42)"
          : isCountdownRev
            ? "rgba(255, 209, 102, 0.4)"
            : car.boostTimer > 0
              ? "rgba(255, 148, 56, 0.44)"
              : spdFrac > 0.58
                ? "rgba(255, 209, 102, 0.3)"
                : "rgba(108, 224, 255, 0.28)";
      ctx.fillRect(spX, spY, spPillW * spdFrac, spPillH);
      ctx.restore();
    }
    ctx.stroke();

    const spFont = Math.round((narrowCanvas ? 10.5 : phoneScaled ? 13 : 11.5) * scale * 10) / 10;
    ctx.font = `700 ${spFont}px 'DM Sans', sans-serif`;
    ctx.fillStyle = revFinalBeat
      ? "#9CF3C8"
      : isCountdownRev || car.boostTimer > 0
        ? "#FFE57F"
        : "#EEF2FA";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const spLabel = isCountdownRev
      ? revFinalBeat
        ? "🔥 LAUNCH!"
        : "🔥 REV!"
      : car.reversing
        ? `R ${kmh} KM/H`
        : `${kmh} KM/H`;
    ctx.fillText(spLabel, spX + spPillW / 2, spY + spPillH / 2 + 0.5);

    // Bottom-left Objective / Live Drift Mini-Turbo micro-pill (never collides with speedometer)
    if (!S.finished) {
      let objText = "";
      let objTextCol = "#D6F5FF";
      let objStroke = "rgba(108, 224, 255, 0.45)";
      let objBg = "rgba(18, 22, 32, 0.86)";
      let objBarFrac = 0;
      let objBarCol = "rgba(108, 224, 255, 0.34)";

      if (car.driftCharge > 0.14 && car.spinTimer <= 0) {
        const superReady = car.driftCharge >= 2;
        const charged = car.driftCharge >= 1;
        objText = superReady
          ? "⚡ SUPER DRIFT!"
          : charged
            ? "🔥 DRIFT READY!"
            : "💨 DRIFT CHARGE";
        objTextCol = superReady ? "#F5C2FF" : charged ? "#FFE57F" : "#B8EEFF";
        objStroke = superReady
          ? "rgba(224, 123, 224, 0.9)"
          : charged
            ? "rgba(255, 214, 102, 0.85)"
            : "rgba(108, 224, 255, 0.72)";
        objBarFrac = superReady
          ? 1
          : charged
            ? Math.min(1, car.driftCharge - 1)
            : Math.min(1, car.driftCharge);
        objBarCol = superReady
          ? "rgba(216, 118, 224, 0.5)"
          : charged
            ? "rgba(255, 180, 62, 0.46)"
            : "rgba(108, 224, 255, 0.34)";
      } else if (car.wrongWayTimer > 0.65 && car.spinTimer <= 0) {
        objText = narrowCanvas ? "↺ TURN!" : "↺ TURN AROUND";
        objTextCol = "#FFE6A8";
        objStroke = "rgba(255, 198, 72, 0.9)";
        objBg = Math.floor(ts / 220) % 2 === 0 ? "rgba(124, 68, 16, 0.92)" : "rgba(74, 42, 16, 0.9)";
      } else if (car.slipstreaming && car.spinTimer <= 0) {
        objText = narrowCanvas ? "💨 DRAFT!" : "💨 SLIPSTREAM!";
        objTextCol = "#CCF4FF";
        objStroke = "rgba(108, 224, 255, 0.85)";
        objBg = "rgba(18, 48, 70, 0.9)";
      } else if (car.lapsTotal > 1) {
        if (!car.hitCheckpoint) {
          objText = narrowCanvas ? "◎ HIT CP" : "◎ NEXT: CHECKPOINT";
          objTextCol = "#A6EAFF";
          objStroke = "rgba(108, 224, 255, 0.62)";
        } else {
          objText = "🏁 FINISH OPEN!";
          objTextCol = "#9CF3C8";
          objStroke = "rgba(93, 242, 155, 0.8)";
          if (car.cpUnlockFlash > 0 && Math.floor(ts / 150) % 2 === 0) {
            objBg = "rgba(28, 106, 70, 0.92)";
          }
        }
      } else {
        objText = "🏁 REACH FINISH";
        objTextCol = "#B8F6D8";
        objStroke = "rgba(93, 242, 155, 0.52)";
      }

      ctx.font = `700 ${spFont}px 'DM Sans', sans-serif`;
      const objW = Math.ceil(ctx.measureText(objText).width) + Math.round(20 * scale);
      if (hudLeftX + objW + Math.round(10 * scale) < spX) {
        ctx.fillStyle = objBg;
        ctx.strokeStyle = objStroke;
        ctx.lineWidth = strokeW;
        ctx.beginPath();
        ctx.roundRect(hudLeftX, spY, objW, spPillH, spPillH / 2);
        ctx.fill();

        if (objBarFrac > 0) {
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(hudLeftX, spY, objW, spPillH, spPillH / 2);
          ctx.clip();
          ctx.fillStyle = objBarCol;
          ctx.fillRect(hudLeftX, spY, objW * objBarFrac, spPillH);
          ctx.restore();
        }
        ctx.stroke();

        ctx.fillStyle = objTextCol;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(objText, hudLeftX + objW / 2, spY + spPillH / 2 + 0.5);
      }
    }

    ctx.restore();
    return {
      topY,
      pillH,
      leftOccupiedEnd,
      rightOccupiedStart: rx
    };
  }

  function drawCountdownOverlay(car, ctx, canvas) {
    const cx = canvas.width / 2;
    const cy = canvas.height * 0.415;
    const refDim = Math.min(canvas.width, canvas.height * 1.52);
    const isGo = car.countdown <= 0;
    const beat = isGo ? 0 : Math.ceil(car.countdown / COUNTDOWN_BEAT_SEC);
    const beatFrac = isGo
      ? 1 - car.goTimer / GO_BANNER_SEC
      : 1 - (car.countdown % COUNTDOWN_BEAT_SEC) / COUNTDOWN_BEAT_SEC;

    const scale = isGo
      ? 1 + Math.sin(Math.min(1, beatFrac * 2) * Math.PI) * 0.18
      : 1.32 - Math.min(1, beatFrac * 2.2) * 0.32;
    const alpha = isGo ? Math.max(0, 1 - Math.max(0, beatFrac - 0.45) / 0.55) : 1;

    ctx.save();
    ctx.globalAlpha = alpha;

    // Starting gantry traffic lights above number
    const lightR = Math.max(7, Math.min(20, refDim * 0.02));
    const spacing = lightR * 2.8;
    const barW = spacing * 3 + lightR * 1.4;
    const barH = lightR * 3.1;
    const barY = cy - lightR * 4.55;

    ctx.fillStyle = "rgba(18, 20, 30, 0.9)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.26)";
    ctx.lineWidth = Math.max(1.8, lightR * 0.16);
    ctx.beginPath();
    ctx.roundRect(cx - barW / 2, barY - barH / 2, barW, barH, barH / 2);
    ctx.fill();
    ctx.stroke();

    for (let i = 0; i < 3; i++) {
      const lx = cx + (i - 1) * spacing;
      let litColor = "rgba(255, 255, 255, 0.14)";
      if (isGo) {
        litColor = "#4CE08A";
      } else if (beat === 3 && i === 0) {
        litColor = "#FF5C72";
      } else if (beat === 2 && i <= 1) {
        litColor = "#FF5C72";
      } else if (beat === 1) {
        litColor = "#FFD166";
      }
      ctx.fillStyle = litColor;
      ctx.beginPath();
      ctx.arc(lx, barY, lightR, 0, Math.PI * 2);
      ctx.fill();
    }

    // Subtle Rocket Start hint pill below the countdown number
    if (!isGo) {
      const tipText = car.revving ? "🔥 REV READY!" : "HOLD ▲ FOR ROCKET START";
      const tipFont = Math.max(10, Math.min(22, Math.round(refDim * 0.0195)));
      ctx.font = `700 ${tipFont}px 'DM Sans', sans-serif`;
      const tipW = Math.ceil(ctx.measureText(tipText).width) + Math.round(tipFont * 1.8);
      const tipH = Math.round(tipFont * 1.9);
      const tipY = cy + Math.max(28, refDim * 0.064);

      ctx.fillStyle = car.revving ? "rgba(32, 114, 78, 0.92)" : "rgba(18, 22, 32, 0.86)";
      ctx.strokeStyle = car.revving ? "rgba(123, 247, 178, 0.88)" : "rgba(255, 255, 255, 0.22)";
      ctx.lineWidth = Math.max(1.4, tipFont * 0.11);
      ctx.beginPath();
      ctx.roundRect(cx - tipW / 2, tipY - tipH / 2, tipW, tipH, tipH / 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = car.revving ? "#9CF3C8" : "#ECEFF9";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(tipText, cx, tipY + 0.5);
    }

    // Big animated countdown text
    const label = isGo ? "GO!" : String(beat);
    const baseFont = Math.max(36, Math.min(112, Math.round(refDim * 0.11)));
    ctx.translate(cx, cy + 4);
    ctx.scale(scale, scale);
    ctx.font = `900 ${baseFont}px 'DM Sans', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(5, baseFont * 0.13);
    ctx.strokeStyle = "rgba(18, 20, 30, 0.94)";
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = isGo ? "#5DF29B" : beat === 1 ? "#FFD166" : "#FFFFFF";
    ctx.fillText(label, 0, 0);

    ctx.restore();
  }
})(window);
