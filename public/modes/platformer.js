/**
 * Sketch-to-Play Side-View Platformer Mode (60fps)
 * Registered on window.SketchModes.platformer.
 *
 * Guarantees platformer reach >= 3 tiles up and >= 4 tiles across on a single full jump,
 * grounds floating starts/foes safely, provides coyote time, jump buffering, variable jump height,
 * anti-tunneling head-stomp with squash + bounce + block-bump foe flip, bouncing coin pops,
 * theme-aware skies + platform surface trim, smooth following camera for wide/tall levels,
 * 4-directional off-screen goal indicator, and SketchSFX audio hooks.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const HERO_HW = 0.28;
  const HERO_HH = 0.36;
  const FOE_HH = 0.32;

  const COYOTE_TIME = 0.13;
  const JUMP_BUFFER_TIME = 0.15;
  const BASE_GRAVITY = 26.0;
  const BASE_JUMP_SPEED = 13.4; // > 3.35 tiles single-jump height
  const BASE_RUN_SPEED = 5.9;   // > 5.4 tiles single-jump span even from standing start
  const MIN_JUMP_HEIGHT = 3.25; // Strict floor >= 3 tiles up (accounting for discrete dt)
  const MIN_JUMP_SPAN = 4.7;    // Strict floor >= 4 tiles across from standing start
  const DOUBLE_JUMP_FACTOR = 0.9;
  const FALL_GRAV_MULT = 1.22;
  const CUT_GRAV_MULT = 1.68;
  const JUMP_CUT_FACTOR = 0.6;
  const MIN_JUMP_TIME = 0.055; // Minimum rise before jump-cut so ultra-fast taps still clear 1-tile steps
  const APEX_GRAV_MULT = 0.85;
  const MAX_FALL_SPEED = 15.5;
  const CAM_EDGE_PAD = 10;

  const SKY_PALETTES = {
    pastel: {
      top: "#DDD3FF",
      horizon: "#FDF7FF",
      sun: "#FFE79B",
      sunGlow: "rgba(255, 231, 155, 0.36)",
      cloud: "rgba(255, 255, 255, 0.84)",
      stars: false,
      grid: "rgba(124, 116, 189, 0.035)",
      hillBack: "rgba(176, 158, 240, 0.22)",
      hillFront: "rgba(244, 200, 224, 0.28)",
      soil: "#927AE0",
      soilDark: "#715BC0",
      soilSpeck: "rgba(255, 255, 255, 0.16)",
      cap: "#EFE8FF",
      capHighlight: "#FFFFFF",
      capShade: "#C5B6F2",
      ledgeBody: "#8F78DE",
      ledgeShade: "#6E58BD"
    },
    moss: {
      top: "#BAE9FF",
      horizon: "#F2FBFF",
      sun: "#FFE680",
      sunGlow: "rgba(255, 230, 128, 0.42)",
      cloud: "rgba(255, 255, 255, 0.86)",
      stars: false,
      grid: "rgba(75, 159, 120, 0.03)",
      hillBack: "rgba(116, 204, 156, 0.24)",
      hillFront: "rgba(154, 224, 174, 0.34)",
      soil: "#A67449",
      soilDark: "#825634",
      soilSpeck: "rgba(255, 234, 206, 0.2)",
      cap: "#4AB86E",
      capHighlight: "#7AE096",
      capShade: "#339153",
      ledgeBody: "#B27E51",
      ledgeShade: "#885B37"
    },
    jungle: {
      top: "#BAE9FF",
      horizon: "#F2FBFF",
      sun: "#FFE680",
      sunGlow: "rgba(255, 230, 128, 0.42)",
      cloud: "rgba(255, 255, 255, 0.86)",
      stars: false,
      grid: "rgba(75, 159, 120, 0.03)",
      hillBack: "rgba(116, 204, 156, 0.24)",
      hillFront: "rgba(154, 224, 174, 0.34)",
      soil: "#A67449",
      soilDark: "#825634",
      soilSpeck: "rgba(255, 234, 206, 0.2)",
      cap: "#4AB86E",
      capHighlight: "#7AE096",
      capShade: "#339153",
      ledgeBody: "#B27E51",
      ledgeShade: "#885B37"
    },
    terracotta: {
      top: "#FFD8B8",
      horizon: "#FFF6EC",
      sun: "#FFCA6B",
      sunGlow: "rgba(255, 198, 102, 0.42)",
      cloud: "rgba(255, 250, 244, 0.8)",
      stars: false,
      grid: "rgba(214, 122, 86, 0.03)",
      hillBack: "rgba(232, 152, 114, 0.22)",
      hillFront: "rgba(247, 192, 148, 0.3)",
      soil: "#C76D4B",
      soilDark: "#9E4F33",
      soilSpeck: "rgba(255, 224, 196, 0.2)",
      cap: "#F2A65A",
      capHighlight: "#FFD093",
      capShade: "#CE7E3A",
      ledgeBody: "#CF7755",
      ledgeShade: "#A25437"
    },
    lava: {
      top: "#FFD4BA",
      horizon: "#FFF3EA",
      sun: "#FFB45E",
      sunGlow: "rgba(255, 166, 84, 0.4)",
      cloud: "rgba(255, 244, 236, 0.72)",
      stars: false,
      grid: "rgba(214, 102, 76, 0.03)",
      hillBack: "rgba(226, 128, 102, 0.22)",
      hillFront: "rgba(245, 172, 138, 0.28)",
      soil: "#7B4B4A",
      soilDark: "#5A3333",
      soilSpeck: "rgba(255, 178, 120, 0.24)",
      cap: "#E8714A",
      capHighlight: "#FFA076",
      capShade: "#BA4E2E",
      ledgeBody: "#885552",
      ledgeShade: "#623937"
    },
    coastal: {
      top: "#B8ECFC",
      horizon: "#F2FCFF",
      sun: "#FFF099",
      sunGlow: "rgba(255, 240, 153, 0.44)",
      cloud: "rgba(255, 255, 255, 0.86)",
      stars: false,
      grid: "rgba(59, 163, 199, 0.03)",
      hillBack: "rgba(96, 194, 224, 0.22)",
      hillFront: "rgba(154, 226, 242, 0.32)",
      soil: "#D4A36E",
      soilDark: "#AE7E4C",
      soilSpeck: "rgba(255, 244, 220, 0.24)",
      cap: "#3EC4D4",
      capHighlight: "#7FE4EE",
      capShade: "#2699AA",
      ledgeBody: "#DBA974",
      ledgeShade: "#B2814F"
    },
    ocean: {
      top: "#B8ECFC",
      horizon: "#F2FCFF",
      sun: "#FFF099",
      sunGlow: "rgba(255, 240, 153, 0.44)",
      cloud: "rgba(255, 255, 255, 0.86)",
      stars: false,
      grid: "rgba(59, 163, 199, 0.03)",
      hillBack: "rgba(96, 194, 224, 0.22)",
      hillFront: "rgba(154, 226, 242, 0.32)",
      soil: "#D4A36E",
      soilDark: "#AE7E4C",
      soilSpeck: "rgba(255, 244, 220, 0.24)",
      cap: "#3EC4D4",
      capHighlight: "#7FE4EE",
      capShade: "#2699AA",
      ledgeBody: "#DBA974",
      ledgeShade: "#B2814F"
    },
    candy: {
      top: "#FFD9EE",
      horizon: "#FFF8FC",
      sun: "#FFF0A6",
      sunGlow: "rgba(255, 236, 166, 0.44)",
      cloud: "rgba(255, 255, 255, 0.88)",
      stars: false,
      grid: "rgba(217, 101, 146, 0.03)",
      hillBack: "rgba(238, 154, 198, 0.22)",
      hillFront: "rgba(252, 202, 228, 0.32)",
      soil: "#DE86AE",
      soilDark: "#BA648C",
      soilSpeck: "rgba(255, 244, 250, 0.26)",
      cap: "#FFF0F7",
      capHighlight: "#FFFFFF",
      capShade: "#F3BDD8",
      ledgeBody: "#E390B6",
      ledgeShade: "#BD6A92"
    },
    lantern: {
      top: "#C9BFF4",
      horizon: "#EFEBFF",
      sun: "#FFF5C2",
      sunGlow: "rgba(255, 245, 194, 0.38)",
      cloud: "rgba(255, 255, 255, 0.56)",
      stars: true,
      grid: "rgba(124, 116, 189, 0.035)",
      hillBack: "rgba(116, 106, 186, 0.24)",
      hillFront: "rgba(156, 144, 214, 0.28)",
      soil: "#5E548E",
      soilDark: "#453C70",
      soilSpeck: "rgba(220, 212, 255, 0.2)",
      cap: "#9E91DF",
      capHighlight: "#CCC3FF",
      capShade: "#7A6EC2",
      ledgeBody: "#685D9B",
      ledgeShade: "#4B4278"
    },
    space: {
      top: "#C4BAF2",
      horizon: "#ECE8FF",
      sun: "#FFF5C2",
      sunGlow: "rgba(255, 245, 194, 0.38)",
      cloud: "rgba(255, 255, 255, 0.52)",
      stars: true,
      grid: "rgba(124, 116, 189, 0.035)",
      hillBack: "rgba(108, 100, 182, 0.24)",
      hillFront: "rgba(148, 138, 212, 0.28)",
      soil: "#58508A",
      soilDark: "#3F386B",
      soilSpeck: "rgba(216, 210, 255, 0.22)",
      cap: "#8E84DE",
      capHighlight: "#C0B8FF",
      capShade: "#6E64BE",
      ledgeBody: "#645B98",
      ledgeShade: "#463F73"
    },
    castle: {
      top: "#CFC6F2",
      horizon: "#F1EEFF",
      sun: "#FFF2BC",
      sunGlow: "rgba(255, 242, 188, 0.38)",
      cloud: "rgba(255, 255, 255, 0.58)",
      stars: true,
      grid: "rgba(124, 116, 189, 0.035)",
      hillBack: "rgba(126, 116, 188, 0.24)",
      hillFront: "rgba(166, 156, 218, 0.28)",
      soil: "#6B6194",
      soilDark: "#4F4775",
      soilSpeck: "rgba(230, 224, 255, 0.2)",
      cap: "#A69AD9",
      capHighlight: "#D4CCFA",
      capShade: "#8276B8",
      ledgeBody: "#746A9F",
      ledgeShade: "#564E7E"
    }
  };

  function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
  }

  function playSfx(name) {
    if (global.SketchSFX && typeof global.SketchSFX.play === "function") {
      global.SketchSFX.play(name);
    }
  }

  function getActiveSwatch(S) {
    const bodySwatch =
      typeof document !== "undefined" && document.body
        ? document.body.getAttribute("data-swatch")
        : null;
    return (bodySwatch || S.currentLevelObj?.theme || "moss").toLowerCase();
  }

  function getPhysicsParams(physics = {}) {
    const gravScale = clamp(Number(physics.gravity) || 1, 0.7, 1.35);
    const jumpScale = clamp(Number(physics.jumpForce) || 1, 0.85, 1.35);
    const speedScale = clamp(Number(physics.speed) || 1, 0.75, 1.45);

    const gravity = BASE_GRAVITY * gravScale;
    const minJumpForHeight = Math.sqrt(2 * gravity * MIN_JUMP_HEIGHT);
    const jumpVel = Math.max(BASE_JUMP_SPEED * jumpScale, minJumpForHeight);

    // Exact rise + faster-fall airtime
    const airTime = (jumpVel / gravity) * (1 + 1 / Math.sqrt(FALL_GRAV_MULT));
    const minSpeedForSpan = MIN_JUMP_SPAN / Math.max(0.25, airTime);
    const runSpeed = Math.max(BASE_RUN_SPEED * speedScale, minSpeedForSpan);
    const foeSpeed = 1.9 * clamp(Number(physics.speed) || 1, 0.75, 1.35);

    return { gravity, jumpVel, runSpeed, foeSpeed };
  }

  function findGroundedRow(grid, col, startRow) {
    const rows = grid.length;
    if (!rows) return startRow;
    const cols = grid[0].length;
    const cx = clamp(col, 0, cols - 1);
    let r = clamp(startRow, 0, rows - 1);

    // If somehow inside a wall, search upward first for an open cell
    if (grid[r]?.[cx] === "#") {
      for (let up = r - 1; up >= 0; up--) {
        if (grid[up]?.[cx] !== "#") {
          r = up;
          break;
        }
      }
    }

    // Drop down onto the nearest floor tile below
    while (r + 1 < rows && grid[r + 1]?.[cx] !== "#") {
      r++;
    }
    return r;
  }

  function hasSolidFloor(grid, col, row) {
    return row + 1 < grid.length && grid[row]?.[col] !== "#" && grid[row + 1]?.[col] === "#";
  }

  function findGroundedSpawn(grid, col, startRow) {
    const rows = grid.length;
    if (!rows) return { col, row: startRow };
    const cols = (grid[0] && grid[0].length) || 0;
    const cx = clamp(col, 0, Math.max(0, cols - 1));
    const directRow = findGroundedRow(grid, cx, startRow);
    if (hasSolidFloor(grid, cx, directRow)) {
      return { col: cx, row: directRow };
    }

    // If an edited grid opened the bottom border right under P, find the nearest safe grounded tile
    let best = null;
    for (let dist = 1; dist < cols; dist++) {
      for (const dir of [1, -1]) {
        const nx = cx + dir * dist;
        if (nx <= 0 || nx >= cols - 1) continue;
        const candRow = findGroundedRow(grid, nx, startRow);
        if (hasSolidFloor(grid, nx, candRow)) {
          return { col: nx, row: candRow };
        }
        for (let r = rows - 2; r >= 0; r--) {
          if (hasSolidFloor(grid, nx, r)) {
            const score = dist * 3 + Math.abs(r - startRow);
            if (!best || score < best.score) {
              best = { col: nx, row: r, score };
            }
          }
        }
      }
      if (best) return { col: best.col, row: best.row };
    }
    return { col: cx, row: clamp(startRow, 0, rows - 1) };
  }

  function findSafeFoeSpawn(grid, col, row, spawnX, spawnY) {
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;
    const groundedRow = findGroundedRow(grid, col, row);
    const groundedY = groundedRow + 1 - FOE_HH - 0.002;
    const baseX = col + 0.5;

    if (Math.hypot(baseX - spawnX, groundedY - spawnY) >= 1.65) {
      return { x: baseX, y: groundedY };
    }

    // Foe landed too close to the grounded hero spawn; nudge along the same ledge if possible
    for (let dist = 1; dist < cols; dist++) {
      for (const dir of [1, -1]) {
        const nx = col + dir * dist;
        if (nx <= 0 || nx >= cols - 1) continue;
        if (grid[groundedRow]?.[nx] === "#") continue;
        if (groundedRow + 1 < rows && grid[groundedRow + 1]?.[nx] !== "#") continue;
        const candX = nx + 0.5;
        if (Math.hypot(candX - spawnX, groundedY - spawnY) >= 1.8) {
          return { x: candX, y: groundedY };
        }
      }
    }

    // Otherwise try any grounded column further away
    let best = { x: baseX, y: groundedY, d: Math.hypot(baseX - spawnX, groundedY - spawnY) };
    for (let nx = 1; nx < cols - 1; nx++) {
      if (grid[row]?.[nx] === "#") continue;
      const gr = findGroundedRow(grid, nx, row);
      const gy = gr + 1 - FOE_HH - 0.002;
      const d = Math.hypot(nx + 0.5 - spawnX, gy - spawnY);
      if (d > best.d && d >= 1.8) {
        best = { x: nx + 0.5, y: gy, d };
        if (d >= 2.5) break;
      }
    }
    return { x: best.x, y: best.y };
  }

  function computeCameraMetrics(S, layout) {
    const rows = S.playGrid.length || 7;
    const cols = (S.playGrid[0] && S.playGrid[0].length) || 12;
    const cw = S.canvas.width || 640;
    const ch = S.canvas.height || 420;
    const pad = 14;

    // Only zoom/scroll when the level is too wide or tall to render at comfortable tile size (>= 36px)
    const minComfortTile = 36;
    let viewTile = layout.tile;
    if (layout.tile < minComfortTile) {
      const fitYTile = Math.floor((ch - pad * 2) / rows);
      const minReadableTile = Math.min(40, Math.floor((ch - pad * 2) / Math.min(rows, 10)));
      viewTile = Math.max(
        layout.tile,
        Math.min(46, Math.max(fitYTile, minReadableTile))
      );
    }

    const worldW = cols * viewTile;
    const worldH = rows * viewTile;
    const scrollingX = worldW > cw - CAM_EDGE_PAD * 2;
    const scrollingY = worldH > ch - CAM_EDGE_PAD * 2;

    const minCamX = scrollingX ? -CAM_EDGE_PAD : -(cw - worldW) / 2;
    const maxCamX = scrollingX ? worldW - cw + CAM_EDGE_PAD : -(cw - worldW) / 2;
    const minCamY = scrollingY ? -CAM_EDGE_PAD : -(ch - worldH) / 2;
    const maxCamY = scrollingY ? worldH - ch + CAM_EDGE_PAD : -(ch - worldH) / 2;

    return {
      rows,
      cols,
      cw,
      ch,
      viewTile,
      zoom: viewTile / Math.max(1, layout.tile),
      worldW,
      worldH,
      scrollingX,
      scrollingY,
      minCamX,
      maxCamX,
      minCamY,
      maxCamY
    };
  }

  function updateCamera(S, api, dt, snap = false) {
    if (!S.plat || !S.playGrid.length) return;
    const layout = api.getLayout();
    const m = computeCameraMetrics(S, layout);
    if (!S.platCam) {
      S.platCam = { x: m.minCamX, y: m.minCamY, lookAhead: 0, pushed: false };
    }

    const desiredLook = m.scrollingX
      ? S.plat.face * 1.1 + clamp(S.plat.vx * 0.08, -0.45, 0.45)
      : 0;
    if (snap) {
      S.platCam.lookAhead = desiredLook;
    } else {
      S.platCam.lookAhead += (desiredLook - S.platCam.lookAhead) * Math.min(1, 5.5 * dt);
    }

    const targetX = m.scrollingX
      ? clamp((S.plat.x + S.platCam.lookAhead) * m.viewTile - m.cw * 0.5, m.minCamX, m.maxCamX)
      : m.minCamX;
    const targetY = m.scrollingY
      ? clamp(S.plat.y * m.viewTile - m.ch * 0.52, m.minCamY, m.maxCamY)
      : m.minCamY;

    if (snap) {
      S.platCam.x = targetX;
      S.platCam.y = targetY;
    } else {
      const fx = Math.min(1, 7.5 * dt);
      const fy = Math.min(1, 6.5 * dt);
      S.platCam.x += (targetX - S.platCam.x) * fx;
      S.platCam.y += (targetY - S.platCam.y) * fy;
    }

    S.platCam.cw = m.cw;
    S.platCam.ch = m.ch;
    S.platCam.offX = -S.platCam.x;
    S.platCam.offY = -S.platCam.y;
    S.platCam.viewTile = m.viewTile;
    S.platCam.zoom = m.zoom;
    S.platCam.scrollingX = m.scrollingX;
    S.platCam.scrollingY = m.scrollingY;
    S.platCam.layoutTile = layout.tile;
    S.platCam.layoutOffX = layout.offX;
    S.platCam.layoutOffY = layout.offY;
  }

  function toLayoutCoords(S, api, gx, gy) {
    const layout = api.getLayout();
    const cam = S.platCam;
    if (!cam || !cam.viewTile || !layout.tile) return { x: gx, y: gy };
    const screenX = cam.offX + gx * cam.viewTile;
    const screenY = cam.offY + gy * cam.viewTile;
    return {
      x: (screenX - layout.offX) / layout.tile,
      y: (screenY - layout.offY) / layout.tile
    };
  }

  function emitBurst(S, api, gx, gy, color) {
    const pt = toLayoutCoords(S, api, gx, gy);
    api.burst(pt.x, pt.y, color);
  }

  function isPopImplemented(fn) {
    if (typeof fn !== "function") return false;
    const src = fn.toString().replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/[^\n]*/g, "").replace(/\s+/g, "");
    return !src.endsWith("{}");
  }

  function emitPop(S, api, gx, gy, text, color) {
    const pt = toLayoutCoords(S, api, gx, gy);
    if (isPopImplemented(api.pop)) {
      api.pop(pt.x, pt.y, text, color);
    } else if (typeof api.addPopup === "function") {
      api.addPopup(pt.x, pt.y, text, color);
    }
  }

  function spawnCoinBounce(S, gx, gy, vxOverride = null) {
    S.platCoinPops.push({
      x: gx,
      y: gy,
      vx: vxOverride !== null ? vxOverride : (Math.random() - 0.5) * 1.4,
      vy: -6.8,
      spin: 0,
      life: 0.58,
      maxLife: 0.58
    });
  }

  function spawnDust(S, gx, gy, count = 4, spread = 1.6, dirBias = 0) {
    for (let i = 0; i < count; i++) {
      const side = dirBias !== 0 ? dirBias : (i % 2 === 0 ? -1 : 1);
      S.platDust.push({
        x: gx + (Math.random() - 0.5) * 0.25,
        y: gy,
        vx: side * (0.35 + Math.random() * spread),
        vy: -(0.45 + Math.random() * 1.05),
        r: 0.08 + Math.random() * 0.06,
        life: 0.28 + Math.random() * 0.12,
        maxLife: 0.4
      });
    }
  }

  function spawnRing(S, gx, gy, color, maxRx = 0.52, maxRy = 0.22, life = 0.3) {
    S.platRings.push({
      x: gx,
      y: gy,
      color,
      maxRx,
      maxRy,
      life,
      maxLife: life
    });
  }

  function spawnBlockBump(S, col, row) {
    if (!S.platBumps) S.platBumps = [];
    const existing = S.platBumps.find(b => b.x === col && b.y === row);
    if (existing) {
      existing.life = existing.maxLife;
      return;
    }
    S.platBumps.push({ x: col, y: row, life: 0.14, maxLife: 0.14 });
  }

  function spawnTrailDot(S, gx, gy, color) {
    if (!S.platTrail) S.platTrail = [];
    if (S.platTrail.length >= 14) S.platTrail.shift();
    S.platTrail.push({
      x: gx,
      y: gy,
      color,
      life: 0.22,
      maxLife: 0.22
    });
  }

  function collectCoinAt(S, api, tx, ty, fromBump = false) {
    if (S.playGrid[ty]?.[tx] !== "o") return false;
    S.playGrid[ty][tx] = ".";
    S.coinsGot++;
    const cx = tx + 0.5;
    const cy = ty + 0.5;
    spawnCoinBounce(S, cx, cy, fromBump ? 0 : null);
    emitBurst(S, api, cx, cy, "#E5A93C");
    emitPop(S, api, cx, cy - 0.4, fromBump ? "BUMP +1!" : "+1", "#E5A93C");
    playSfx("coin");
    api.emitHud();
    return true;
  }

  function defeatFoe(S, api, f, labelText, fromBump = false) {
    f.alive = false;
    f.squashed = 0.38;
    S.coinsGot++;
    S.coinsTotal++;
    spawnCoinBounce(S, f.x, f.y - 0.18, (Math.random() - 0.5) * 1.6);
    spawnDust(S, f.x, f.y + FOE_HH, 6, 2.2);
    spawnRing(S, f.x, f.y + (fromBump ? 0.1 : 0.22), "#4B9F78", 0.58, 0.24, 0.32);
    emitBurst(S, api, f.x, f.y, "#4B9F78");
    emitPop(S, api, f.x, f.y - 0.42, labelText, "#4B9F78");
    if (typeof api.shake === "function") api.shake(4);
    playSfx("boost");
    api.emitHud();
  }

  function isVisiblePlatformTile(grid, x, y) {
    const rows = grid.length;
    if (!rows || y < 0 || y >= rows) return false;
    const cols = (grid[0] && grid[0].length) || 0;
    if (x < 0 || x >= cols) return false;
    if (grid[y]?.[x] !== "#") return false;
    // Never draw the outer ceiling border (open sky!)
    if (y === 0) return false;
    // Bottom row is continuous earth/ground
    if (y === rows - 1) return true;
    // Left/right outer border walls stay invisible sky unless an interior ledge connects into them
    if (x === 0) return grid[y]?.[1] === "#";
    if (x === cols - 1) return grid[y]?.[cols - 2] === "#";
    return true;
  }

  function drawPlatformTile(S, ctx, x, y, px, py, tile, pal) {
    const grid = S.playGrid;
    const rows = grid.length;
    const cols = (grid[0] && grid[0].length) || 0;

    if (!isVisiblePlatformTile(grid, x, y)) {
      return;
    }

    // Apply snappy Mario block-bump lift if this platform tile was just head-bumped
    let bumpLift = 0;
    if (S.platBumps && S.platBumps.length) {
      const bump = S.platBumps.find(b => b.x === x && b.y === y);
      if (bump) {
        const prog = 1 - clamp(bump.life / bump.maxLife, 0, 1);
        bumpLift = Math.sin(prog * Math.PI) * tile * 0.22;
      }
    }

    const isBottomGround = y === rows - 1;
    const hasTop = isVisiblePlatformTile(grid, x, y - 1);
    const hasBottom = isBottomGround || isVisiblePlatformTile(grid, x, y + 1);
    const hasLeft = x === 0 ? true : isVisiblePlatformTile(grid, x - 1, y);
    const hasRight = x === cols - 1 ? true : isVisiblePlatformTile(grid, x + 1, y);
    const isFloatingLedge = !hasBottom;

    // Seamless full-bleed ground & edge-connected ledges (no floating maze box!)
    const bleedLeft = x === 0 ? 160 : 0;
    const bleedRight = x === cols - 1 ? 160 : 0;
    const bleedBottom = isBottomGround ? 140 : 0;
    const overlapL = hasLeft && x > 0 ? 0.6 : 0;
    const overlapR = hasRight && x < cols - 1 ? 0.6 : 0;
    const overlapB = hasBottom && !isBottomGround ? 0.6 : 0;

    const rx = px - bleedLeft - overlapL;
    const ry = py - bumpLift;
    const rw = tile + bleedLeft + bleedRight + overlapL + overlapR;
    const rh = isFloatingLedge ? tile * 0.74 : tile + bleedBottom + overlapB;

    const rOuter = Math.max(6, Math.round(tile * 0.24));
    const rBottom = isFloatingLedge ? Math.max(7, Math.round(tile * 0.28)) : rOuter;
    const radii = [
      !hasTop && !hasLeft ? rOuter : 0,
      !hasTop && !hasRight ? rOuter : 0,
      !hasBottom && !hasRight ? rBottom : 0,
      !hasBottom && !hasLeft ? rBottom : 0
    ];

    ctx.save();

    // Soft floating drop shadow beneath mid-air ledges
    if (isFloatingLedge) {
      ctx.fillStyle = "rgba(42, 36, 72, 0.13)";
      ctx.beginPath();
      ctx.roundRect(rx + (hasLeft ? 0 : 3), ry + rh - 2, rw - (hasLeft ? 0 : 3) - (hasRight ? 0 : 3), Math.max(6, tile * 0.18), [
        0,
        0,
        hasRight ? 0 : rBottom,
        hasLeft ? 0 : rBottom
      ]);
      ctx.fill();
    }

    // Main earth / platform body
    ctx.fillStyle = isFloatingLedge ? pal.ledgeBody : pal.soil;
    ctx.beginPath();
    ctx.roundRect(rx, ry, rw, rh, radii);
    ctx.fill();

    // Bottom depth shade on floating ledges or underside edges
    if (isFloatingLedge) {
      const shadeH = Math.max(5, tile * 0.18);
      ctx.fillStyle = pal.ledgeShade;
      ctx.beginPath();
      ctx.roundRect(rx, ry + rh - shadeH, rw, shadeH, [
        0,
        0,
        !hasRight ? rBottom : 0,
        !hasLeft ? rBottom : 0
      ]);
      ctx.fill();
    } else if (!isBottomGround) {
      // Subtle deeper soil gradient for raised earth mounds
      ctx.fillStyle = pal.soilDark;
      ctx.globalAlpha = 0.25;
      ctx.fillRect(rx, ry + tile * 0.55, rw, tile * 0.45 + overlapB);
      ctx.globalAlpha = 1;
    } else {
      // Deeper lower earth band on bottom ground
      ctx.fillStyle = pal.soilDark;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(rx, ry + tile * 0.62, rw, rh - tile * 0.62);
      ctx.globalAlpha = 1;
    }

    // Subtle organic pebble / stone specks inside soil/platform body (deterministic per tile)
    const hash = (x * 37 + y * 73) % 11;
    ctx.fillStyle = pal.soilSpeck;
    const speckY = isFloatingLedge ? ry + rh * 0.6 : ry + tile * 0.58;
    const speckX = px + tile * (0.26 + (hash % 5) * 0.12);
    ctx.beginPath();
    ctx.ellipse(speckX, speckY, tile * 0.1, tile * 0.055, 0.2, 0, Math.PI * 2);
    ctx.fill();
    if (hash % 2 === 0 && !isFloatingLedge) {
      ctx.beginPath();
      ctx.ellipse(px + tile * 0.72, ry + tile * 0.78, tile * 0.075, tile * 0.045, -0.15, 0, Math.PI * 2);
      ctx.fill();
    }

    // Exposed walkable top turf / grass / pastel frosting cap!
    if (!hasTop) {
      const capH = Math.max(7, Math.round(tile * 0.27));
      const capOverL = hasLeft ? 0 : 1.5;
      const capOverR = hasRight ? 0 : 1.5;
      const capX = rx - capOverL;
      const capW = rw + capOverL + capOverR;
      const capRadii = [
        !hasLeft ? rOuter : 0,
        !hasRight ? rOuter : 0,
        !hasRight ? Math.max(4, Math.round(capH * 0.45)) : 0,
        !hasLeft ? Math.max(4, Math.round(capH * 0.45)) : 0
      ];

      // Subtle underside shadow right below turf lip
      ctx.fillStyle = pal.capShade;
      ctx.beginPath();
      ctx.roundRect(capX, ry + 2, capW, capH, capRadii);
      ctx.fill();

      // Main vibrant turf / frosting cap
      ctx.fillStyle = pal.cap;
      ctx.beginPath();
      ctx.roundRect(capX, ry, capW, capH - 1.5, capRadii);
      ctx.fill();

      // Crisp sunny top sheen highlight
      ctx.fillStyle = pal.capHighlight;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.roundRect(
        capX + (hasLeft ? 0 : 4),
        ry + 1.5,
        Math.max(4, capW - (hasLeft ? 0 : 4) - (hasRight ? 0 : 4)),
        Math.max(2.2, capH * 0.28),
        3
      );
      ctx.fill();
      ctx.globalAlpha = 1;

      // Cute scalloped grass/icing dips along the bottom of the top cap
      ctx.fillStyle = pal.cap;
      const dipR = Math.max(3, tile * 0.095);
      ctx.beginPath();
      ctx.arc(px + tile * 0.28, ry + capH - 2, dipR, 0, Math.PI);
      ctx.arc(px + tile * 0.72, ry + capH - 2, dipR * 0.85, 0, Math.PI);
      ctx.fill();

      // Occasional tiny decorative grass blade / sparkle sprout on open ledges
      if ((x + y) % 3 === 1 && !hasTop) {
        ctx.fillStyle = pal.cap;
        ctx.beginPath();
        ctx.moveTo(px + tile * 0.34, ry + 1);
        ctx.lineTo(px + tile * 0.39, ry - Math.max(3, tile * 0.1));
        ctx.lineTo(px + tile * 0.44, ry + 1);
        ctx.closePath();
        ctx.fill();
      }
    }

    ctx.restore();
  }

  function drawPlatformCoin(ctx, x, px, py, tile, ts) {
    const spin = Math.max(0.32, Math.abs(Math.cos((ts || 0) / 310 + x * 0.85)));
    const bob = Math.sin((ts || 0) / 240 + x * 0.9) * Math.max(2, tile * 0.065);
    const cx = px + tile / 2;
    const cy = py + tile / 2 + bob;
    const r = tile * 0.25;

    ctx.save();
    ctx.translate(cx, cy);
    // Soft warm glow
    ctx.fillStyle = "rgba(246, 195, 67, 0.24)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.45, 0, Math.PI * 2);
    ctx.fill();

    // Spinning golden coin disc
    ctx.scale(spin, 1);
    ctx.fillStyle = "#E09720";
    ctx.beginPath();
    ctx.arc(0, 1.2, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#FFD152";
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#FFF3BF";
    ctx.lineWidth = Math.max(1.6, tile * 0.05);
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();

    // Center shine slot
    ctx.fillStyle = "#FFF7D6";
    ctx.beginPath();
    ctx.roundRect(-r * 0.16, -r * 0.38, r * 0.32, r * 0.76, r * 0.16);
    ctx.fill();
    ctx.restore();
  }

  function drawGoalFlagpole(S, api, ctx, px, py, tile, ts) {
    const poleX = px + tile * 0.34;
    const baseY = py + tile;
    const topY = py + tile * 0.12;
    const wave = Math.sin((ts || 0) / 220) * tile * 0.06;

    ctx.save();
    // Ground pedestal cap
    ctx.fillStyle = "#6B628A";
    ctx.beginPath();
    ctx.roundRect(poleX - tile * 0.16, baseY - tile * 0.1, tile * 0.32, tile * 0.11, 3);
    ctx.fill();

    // Sleek flagpole shaft
    ctx.strokeStyle = "#FFFFFF";
    ctx.lineWidth = Math.max(3, tile * 0.095);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(poleX, baseY - tile * 0.08);
    ctx.lineTo(poleX, topY);
    ctx.stroke();

    ctx.strokeStyle = "#B8B0D4";
    ctx.lineWidth = Math.max(1.2, tile * 0.035);
    ctx.beginPath();
    ctx.moveTo(poleX + 1, baseY - tile * 0.08);
    ctx.lineTo(poleX + 1, topY);
    ctx.stroke();

    // Waving pennant flag
    const flagW = tile * 0.54;
    const flagH = tile * 0.34;
    ctx.fillStyle = "#E85D75";
    ctx.beginPath();
    ctx.moveTo(poleX + 1, topY + tile * 0.04);
    ctx.quadraticCurveTo(poleX + flagW * 0.5, topY + wave, poleX + flagW, topY + flagH * 0.48 + wave * 0.7);
    ctx.quadraticCurveTo(poleX + flagW * 0.5, topY + flagH + wave * 0.5, poleX + 1, topY + flagH + tile * 0.04);
    ctx.closePath();
    ctx.fill();

    // Crisp cream star dot on pennant
    ctx.fillStyle = "#FFF7D6";
    ctx.beginPath();
    ctx.arc(poleX + flagW * 0.38, topY + flagH * 0.52 + wave * 0.35, Math.max(2.2, tile * 0.065), 0, Math.PI * 2);
    ctx.fill();

    // Golden finial orb on top of pole
    ctx.fillStyle = "#F6C343";
    ctx.strokeStyle = "#D98F1E";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(poleX, topY, Math.max(3.5, tile * 0.1), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // If a custom non-flag goal emoji was specified by Gemini (e.g. 🏰, 🥚), display it gently beside the pole
    const gEmoji = S.sprites?.goal;
    if (gEmoji && gEmoji !== "🚩" && gEmoji !== "🏁") {
      api.drawEmoji(gEmoji, px + tile * 0.62, py + tile * 0.6, tile * 0.42);
    }

    ctx.restore();
  }

  function drawOffscreenGoalPill(S, ctx, cam, colors, ts) {
    if (!cam || (!cam.scrollingX && !cam.scrollingY) || !S.finishPos) return;
    const goalScreenX = cam.offX + (S.finishPos.x + 0.5) * cam.viewTile;
    const goalScreenY = cam.offY + (S.finishPos.y + 0.5) * cam.viewTile;
    const cw = S.canvas.width;
    const ch = S.canvas.height;
    const margin = 14;

    const offRight = goalScreenX > cw + margin;
    const offLeft = goalScreenX < -margin;
    const offBottom = goalScreenY > ch + margin;
    const offTop = goalScreenY < -margin;
    if (!offRight && !offLeft && !offBottom && !offTop) return;

    let arrow = "→";
    if (offRight && offTop) arrow = "↗";
    else if (offRight && offBottom) arrow = "↘";
    else if (offLeft && offTop) arrow = "↖";
    else if (offLeft && offBottom) arrow = "↙";
    else if (offRight) arrow = "→";
    else if (offLeft) arrow = "←";
    else if (offTop) arrow = "↑";
    else if (offBottom) arrow = "↓";

    const ix = offRight ? cw - 34 : offLeft ? 34 : clamp(goalScreenX, 38, cw - 38);
    const iy = offBottom ? ch - 24 : offTop ? 24 : clamp(goalScreenY, 28, ch - 28);
    const pulse = 1 + Math.sin((ts || 0) / 220) * 0.05;
    const goalGlyph = S.sprites.goal || "🚩";
    const label = offLeft ? `${arrow} ${goalGlyph}` : `${goalGlyph} ${arrow}`;

    ctx.save();
    ctx.translate(ix, iy);
    ctx.scale(pulse, pulse);
    ctx.shadowColor = "rgba(35, 34, 43, 0.14)";
    ctx.shadowBlur = 8;
    ctx.shadowOffsetY = 2;
    ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
    ctx.strokeStyle = colors.sageCol;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-25, -14, 50, 28, 14);
    ctx.fill();
    ctx.shadowColor = "transparent";
    ctx.stroke();
    ctx.fillStyle = "#23222B";
    ctx.font = "700 13px 'DM Sans', sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, 0, 1);
    ctx.restore();
  }

  global.SketchModes.platformer = {
    init(S, api, spawnedFoes) {
      const spawnTile = findGroundedSpawn(S.playGrid, S.startPos.x, S.startPos.y);
      const spawnX = spawnTile.col + 0.5;
      const spawnY = spawnTile.row + 1 - HERO_HH - 0.002;
      S.platSpawn = { x: spawnX, y: spawnY, col: spawnTile.col, row: spawnTile.row };

      S.platFoes = spawnedFoes.map((f, idx) => {
        const pos = findSafeFoeSpawn(S.playGrid, f.x, f.y, spawnX, spawnY);
        return {
          x: pos.x,
          y: pos.y,
          dir: idx % 2 === 0 ? 1 : -1,
          alive: true,
          squashed: 0,
          bobPhase: idx * 1.7
        };
      });

      S.platCoinPops = [];
      S.platDust = [];
      S.platRings = [];
      S.platBumps = [];
      S.platTrail = [];
      S.plat = {
        x: spawnX,
        y: spawnY,
        vx: 0,
        vy: 0,
        onGround: true,
        coyote: COYOTE_TIME,
        jumpBuffer: 0,
        jumpHoldTracked: false,
        jumpCutApplied: false,
        minJumpTimer: 0,
        jumpsLeft: 2,
        face: 1,
        invuln: 0,
        spawnGrace: 0.55,
        stompCombo: 0,
        squashX: 1,
        squashY: 1,
        walkPhase: 0,
        runDustTimer: 0,
        trailTimer: 0,
        tapQueued: false,
        bufferedFromTap: false
      };

      S.platCam = null;
      updateCamera(S, api, 0, true);
    },

    getHeroPos(S) {
      if (!S.plat) return { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
      if (S.platCam && S.platCam.viewTile && S.canvas) {
        const tile = S.platCam.layoutTile || 1;
        const offX = S.platCam.layoutOffX || 0;
        const offY = S.platCam.layoutOffY || 0;
        const sx = S.platCam.offX + S.plat.x * S.platCam.viewTile;
        const sy = S.platCam.offY + S.plat.y * S.platCam.viewTile;
        return {
          x: (sx - offX) / Math.max(1, tile),
          y: (sy - offY) / Math.max(1, tile)
        };
      }
      return { x: S.plat.x, y: S.plat.y };
    },

    onDeath(S, api, respawn) {
      // game.js triggerDeath() already triggers shake(8), flash("#DE6B7D"), and SketchSFX.play("hurt")
      if (respawn && S.plat) {
        const sp = S.platSpawn || { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
        S.plat.x = sp.x;
        S.plat.y = sp.y;
        S.plat.vx = 0;
        S.plat.vy = 0;
        S.plat.onGround = true;
        S.plat.coyote = COYOTE_TIME;
        S.plat.jumpBuffer = 0;
        S.plat.bufferedFromTap = false;
        S.plat.jumpsLeft = 2;
        S.plat.stompCombo = 0;
        S.plat.invuln = 1.15;
        S.plat.spawnGrace = 0;
        S.plat.squashX = 1;
        S.plat.squashY = 1;
        S.plat.trailTimer = 0;
        S.platTrail = [];
        updateCamera(S, api, 0, true);
      }
    },

    onAction() {},

    onPointerDown(S) {
      // Tapping anywhere on the canvas triggers a full jump (zero dead tap zones on mobile)
      S.jumpQueued = true;
      if (S.plat) S.plat.tapQueued = true;
    },

    update(S, api, dt) {
      if (S.paused || !S.plat) return;
      const plat = S.plat;
      const held = S.held;
      const { gravity, jumpVel, runSpeed, foeSpeed } = getPhysicsParams(S.physics);

      if (plat.invuln > 0) plat.invuln = Math.max(0, plat.invuln - dt);
      if (plat.spawnGrace > 0) plat.spawnGrace = Math.max(0, plat.spawnGrace - dt);

      // Squash-and-stretch spring recovery
      plat.squashX += (1 - plat.squashX) * Math.min(1, 14 * dt);
      plat.squashY += (1 - plat.squashY) * Math.min(1, 14 * dt);

      // Horizontal movement (snappy on ground, responsive in air, crisp skid dust on quick turns)
      const move = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      if (plat.onGround && move !== 0 && Math.sign(plat.vx) === -move && Math.abs(plat.vx) > 2.2) {
        spawnDust(S, plat.x, plat.y + HERO_HH, 2, 1.3, -move);
      }
      if (move !== 0) plat.face = move;

      const targetVx = move * runSpeed;
      const accelRate = plat.onGround ? (move !== 0 ? 18 : 22) : (move !== 0 ? 12 : 6);
      plat.vx += (targetVx - plat.vx) * Math.min(1, accelRate * dt);
      if (Math.abs(plat.vx) < 0.04 && move === 0) plat.vx = 0;
      if (plat.onGround && Math.abs(plat.vx) > 0.6) {
        plat.walkPhase += Math.abs(plat.vx) * dt * 2.4;
        plat.runDustTimer = (plat.runDustTimer || 0) - dt;
        if (Math.abs(plat.vx) > runSpeed * 0.7 && plat.runDustTimer <= 0) {
          spawnDust(S, plat.x - plat.face * 0.16, plat.y + HERO_HH, 1, 0.7, -plat.face);
          plat.runDustTimer = 0.18;
        }
      }

      // Coyote time & air-jump tracking
      if (plat.onGround) {
        plat.coyote = COYOTE_TIME;
        plat.jumpsLeft = 2;
        plat.stompCombo = 0;
      } else {
        if (plat.coyote > 0) {
          plat.coyote = Math.max(0, plat.coyote - dt);
        }
        // Once coyote window expires after walking off a ledge, only the 1 mid-air double jump remains
        if (plat.coyote <= 0 && plat.jumpsLeft > 1) {
          plat.jumpsLeft = 1;
        }
      }

      // Jump buffering
      const freshJumpPress = Boolean(S.jumpQueued || S.actionQueued);
      const fromTap = Boolean(plat.tapQueued);
      if (freshJumpPress) {
        plat.jumpBuffer = JUMP_BUFFER_TIME;
        plat.bufferedFromTap = fromTap;
      }
      S.jumpQueued = false;
      S.actionQueued = false;
      plat.tapQueued = false;

      const jumpHeld = Boolean(held.up || held.action);

      // Execute jump: ground/coyote jump (supports buffered pre-landing press) or fresh double jump
      if (plat.jumpBuffer > 0) {
        const isTapJump = Boolean(fromTap || plat.bufferedFromTap);
        if (plat.onGround || plat.coyote > 0) {
          plat.vy = -jumpVel;
          plat.onGround = false;
          plat.coyote = 0;
          plat.jumpBuffer = 0;
          plat.bufferedFromTap = false;
          plat.jumpsLeft = 1;
          // Track variable jump hold for keyboard/button presses (even ultra-quick <16ms taps);
          // direct canvas taps perform a full jump since canvas has no hold-release channel
          plat.jumpHoldTracked = !isTapJump;
          plat.jumpCutApplied = false;
          plat.minJumpTimer = MIN_JUMP_TIME;
          plat.squashX = 0.8;
          plat.squashY = 1.24;
          spawnDust(S, plat.x, plat.y + HERO_HH, 5, 1.8);
          emitBurst(S, api, plat.x, plat.y + 0.35, "#3BA3C7");
          playSfx("jump");
        } else if (freshJumpPress && plat.jumpsLeft > 0) {
          plat.vy = -jumpVel * DOUBLE_JUMP_FACTOR;
          plat.onGround = false;
          plat.jumpBuffer = 0;
          plat.bufferedFromTap = false;
          plat.jumpsLeft = Math.max(0, plat.jumpsLeft - 1);
          plat.jumpHoldTracked = !isTapJump;
          plat.jumpCutApplied = false;
          plat.minJumpTimer = MIN_JUMP_TIME * 0.85;
          plat.squashX = 0.78;
          plat.squashY = 1.26;
          spawnDust(S, plat.x, plat.y + HERO_HH, 6, 2.2);
          spawnRing(S, plat.x, plat.y + HERO_HH * 0.9, "#7C74BD", 0.56, 0.18, 0.28);
          emitBurst(S, api, plat.x, plat.y + 0.32, "#7C74BD");
          playSfx("jump");
        }
      }

      if (plat.jumpBuffer > 0) {
        plat.jumpBuffer = Math.max(0, plat.jumpBuffer - dt);
        if (plat.jumpBuffer === 0) plat.bufferedFromTap = false;
      }

      if (plat.minJumpTimer > 0) {
        plat.minJumpTimer = Math.max(0, plat.minJumpTimer - dt);
      }

      // Variable jump height: release early (after minimum hop rise) for a crisp short hop
      const canCutJump = plat.vy < 0 && plat.jumpHoldTracked && !jumpHeld && plat.minJumpTimer <= 0;
      if (canCutJump && !plat.jumpCutApplied) {
        if (plat.vy < -3.2) {
          plat.vy *= JUMP_CUT_FACTOR;
        }
        plat.jumpCutApplied = true;
      }

      // Gravity curve: apex control + crisp jump-cut + snappy fall
      let effGravity = gravity;
      if (canCutJump) {
        effGravity = gravity * CUT_GRAV_MULT;
      } else if (Math.abs(plat.vy) < 1.6 && jumpHeld && !plat.onGround) {
        effGravity = gravity * APEX_GRAV_MULT;
      } else if (plat.vy > 0) {
        effGravity = gravity * FALL_GRAV_MULT;
      }
      plat.vy = Math.min(MAX_FALL_SPEED, plat.vy + effGravity * dt);

      // Subtle rising/stomp sparkle trail
      if (!plat.onGround && plat.vy < -5.2) {
        plat.trailTimer = (plat.trailTimer || 0) - dt;
        if (plat.trailTimer <= 0) {
          spawnTrailDot(S, plat.x, plat.y + 0.14, plat.stompCombo > 0 ? "#4B9F78" : "#7C74BD");
          plat.trailTimer = 0.048;
        }
      } else {
        plat.trailTimer = 0;
      }

      // Horizontal collision with subtle ledge toe-stub step-up forgiveness
      const nx = plat.x + plat.vx * dt;
      let steppedUp = false;
      if (!api.rectHitsWall(nx, plat.y, HERO_HW, HERO_HH)) {
        plat.x = nx;
      } else {
        // If airborne and barely clipping the top sliver of a walkable ledge, step up smoothly
        if (!plat.onGround && plat.vy > -2.5 && Math.abs(plat.vx) > 0.1) {
          const ledgeRow = Math.floor(plat.y + HERO_HH);
          const snapY = ledgeRow - HERO_HH - 0.002;
          const climbDist = plat.y - snapY;
          if (
            climbDist > 0 &&
            climbDist <= 0.2 &&
            !api.rectHitsWall(nx, snapY, HERO_HW, HERO_HH) &&
            !api.rectHitsWall(plat.x, snapY, HERO_HW, HERO_HH)
          ) {
            plat.x = nx;
            plat.y = snapY;
            plat.vy = Math.min(0, plat.vy);
            plat.onGround = true;
            plat.coyote = COYOTE_TIME;
            plat.jumpsLeft = 2;
            plat.squashX = 1.12;
            plat.squashY = 0.88;
            spawnDust(S, plat.x, plat.y + HERO_HH, 3, 1.1);
            steppedUp = true;
          }
        }
        if (!steppedUp) {
          if (plat.vx > 0) {
            plat.x = Math.floor(nx + HERO_HW) - HERO_HW - 0.002;
          } else if (plat.vx < 0) {
            plat.x = Math.ceil(nx - HERO_HW) + HERO_HW + 0.002;
          }
          plat.vx = 0;
        }
      }

      // Vertical collision with provably safe corner-bonk forgiveness & Mario block-bump
      const wasOnGround = plat.onGround;
      const prevY = plat.y;
      const prevVy = plat.vy;
      const ny = plat.y + plat.vy * dt;
      if (steppedUp && plat.vy >= 0) {
        plat.onGround = true;
      } else if (!api.rectHitsWall(plat.x, ny, HERO_HW, HERO_HH)) {
        plat.y = ny;
        plat.onGround = false;
      } else {
        if (plat.vy > 0) {
          plat.y = Math.floor(ny + HERO_HH) - HERO_HH - 0.002;
          plat.onGround = true;
          plat.vy = 0;
          plat.jumpHoldTracked = false;
          plat.jumpCutApplied = false;
          if (!wasOnGround && prevVy > 4.2) {
            plat.squashX = 1.24;
            plat.squashY = 0.78;
            spawnDust(S, plat.x, plat.y + HERO_HH, 4, 1.5);
          }
        } else {
          // Corner forgiveness when barely clipping a ledge edge while ascending (strictly wall-safe)
          let nudged = false;
          const nudgeSteps = [0.06, 0.12, 0.18, 0.24];
          const nudgeDirs = move !== 0 ? [move, -move] : [-1, 1];
          outerNudge: for (const step of nudgeSteps) {
            for (const dir of nudgeDirs) {
              const candX = plat.x + dir * step;
              if (
                !api.rectHitsWall(candX, ny, HERO_HW, HERO_HH) &&
                !api.rectHitsWall(candX, plat.y, HERO_HW, HERO_HH)
              ) {
                plat.x = candX;
                plat.y = ny;
                nudged = true;
                break outerNudge;
              }
            }
          }
          if (!nudged) {
            const ceilRow = Math.floor(ny - HERO_HH);
            const hitCol = Math.floor(plat.x);
            spawnDust(S, plat.x, ceilRow + 1.02, 2, 0.9);
            if (ceilRow >= 0 && S.playGrid[ceilRow]?.[hitCol] === "#") {
              spawnBlockBump(S, hitCol, ceilRow);
            }
            let bumpedReward = false;
            if (ceilRow > 0 && S.playGrid[ceilRow - 1]?.[hitCol] === "o") {
              bumpedReward = collectCoinAt(S, api, hitCol, ceilRow - 1, true) || bumpedReward;
            }
            // Classic Mario bump: knock out any patrol foe standing directly on top of the bumped block!
            if (ceilRow > 0) {
              for (const f of S.platFoes) {
                if (!f.alive) continue;
                const onBumpedCol = Math.abs(f.x - (hitCol + 0.5)) < 0.72;
                const onBumpedRow = Math.abs((f.y + FOE_HH) - ceilRow) < 0.35;
                if (onBumpedCol && onBumpedRow) {
                  defeatFoe(S, api, f, "BUMP KO!", true);
                  bumpedReward = true;
                }
              }
            }
            if (!bumpedReward) playSfx("click");
            plat.y = Math.ceil(ny - HERO_HH) + HERO_HH + 0.002;
            plat.vy = 0;
          }
        }
      }

      // Pit safety net (in case a custom edited grid opens the bottom border)
      if (plat.y > S.playGrid.length + 0.6) {
        api.triggerDeath(true);
        return;
      }

      // Collect coins overlapping hero hitbox (forgiving corner sweep)
      const minTx = Math.floor(plat.x - HERO_HW);
      const maxTx = Math.floor(plat.x + HERO_HW);
      const minTy = Math.floor(plat.y - HERO_HH);
      const maxTy = Math.floor(plat.y + HERO_HH);
      for (let ty = minTy; ty <= maxTy; ty++) {
        for (let tx = minTx; tx <= maxTx; tx++) {
          if (S.playGrid[ty]?.[tx] === "o") {
            collectCoinAt(S, api, tx, ty, false);
          }
        }
      }

      // Update bouncing coin animations, dust particles & expanding rings
      S.platCoinPops = S.platCoinPops.filter(c => {
        c.life -= dt;
        c.vy += 18 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;
        c.spin += 14 * dt;
        return c.life > 0;
      });
      S.platDust = S.platDust.filter(d => {
        d.life -= dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vy += 2.5 * dt;
        return d.life > 0;
      });
      S.platRings = S.platRings.filter(r => {
        r.life -= dt;
        return r.life > 0;
      });
      if (S.platBumps && S.platBumps.length) {
        S.platBumps = S.platBumps.filter(b => {
          b.life -= dt;
          return b.life > 0;
        });
      }
      if (S.platTrail && S.platTrail.length) {
        S.platTrail = S.platTrail.filter(t => {
          t.life -= dt;
          return t.life > 0;
        });
      }

      // Patrol foes & anti-tunneling Mario-style head-stomp
      for (const f of S.platFoes) {
        if (!f.alive) {
          if (f.squashed > 0) f.squashed = Math.max(0, f.squashed - dt);
          continue;
        }
        f.bobPhase += dt * 7;

        const fnx = f.x + f.dir * foeSpeed * dt;
        const aheadWall = api.isWallAt(fnx + f.dir * 0.34, f.y);
        const floorBelow = api.isWallAt(fnx + f.dir * 0.34, f.y + FOE_HH + 0.18);
        if (aheadWall || !floorBelow) {
          const oppWall = api.isWallAt(f.x - f.dir * 0.34, f.y);
          const oppFloor = api.isWallAt(f.x - f.dir * 0.34, f.y + FOE_HH + 0.18);
          if (!oppWall && oppFloor) {
            f.dir *= -1;
          }
        } else {
          f.x = fnx;
        }

        if (Math.abs(plat.x - f.x) < 0.64 && Math.abs(plat.y - f.y) < 0.66) {
          const fallingOntoHead =
            (plat.vy > 0.2 || prevVy > 0.2 || !plat.onGround) &&
            (plat.y < f.y - 0.04 || prevY <= f.y - 0.2);
          if (fallingOntoHead) {
            plat.y = Math.min(plat.y, f.y - 0.26);
            const highBounce = jumpHeld || plat.jumpBuffer > 0;
            plat.vy = -(highBounce ? jumpVel * 1.02 : jumpVel * 0.78);
            plat.onGround = false;
            plat.jumpBuffer = 0;
            plat.jumpHoldTracked = highBounce;
            plat.jumpCutApplied = false;
            plat.jumpsLeft = 1;
            plat.invuln = Math.max(plat.invuln, 0.16);
            plat.stompCombo = (plat.stompCombo || 0) + 1;
            plat.squashX = 1.28;
            plat.squashY = 0.74;
            const label = plat.stompCombo > 1 ? `${plat.stompCombo}x STOMP!` : "STOMP!";
            defeatFoe(S, api, f, label, false);
          } else if (plat.invuln <= 0 && plat.spawnGrace <= 0) {
            api.triggerDeath(true);
            return;
          }
        }
      }

      // Smooth following camera
      updateCamera(S, api, dt, false);

      // Goal check (game.js triggerWin() triggers flash, confetti, win overlay, and SketchSFX.play("win"))
      if (Math.hypot(plat.x - (S.finishPos.x + 0.5), plat.y - (S.finishPos.y + 0.5)) < 0.68) {
        emitBurst(S, api, plat.x, plat.y, "#4B9F78");
        api.triggerWin();
      }
    },

    drawBackground(S, api, ctx, layout, colors, ts) {
      const cw = S.canvas.width;
      const ch = S.canvas.height;
      const swatch = getActiveSwatch(S);
      const pal = SKY_PALETTES[swatch] || SKY_PALETTES.moss;

      // Open storybook sky gradient (no maze floor!)
      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0, pal.top);
      grad.addColorStop(0.76, pal.horizon || colors.floorA);
      grad.addColorStop(1, pal.horizon || colors.floorA);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      const camX = S.platCam ? S.platCam.x : 0;
      const camY = S.platCam ? S.platCam.y : 0;

      ctx.save();

      // Glowing pastel sun (or crescent moon on twilight/space/lantern themes)
      const orbX = cw * 0.84 - clamp(camX * 0.04, -30, 30);
      const orbY = 54 - clamp(camY * 0.04, -14, 14);
      ctx.fillStyle = pal.sunGlow || "rgba(255, 232, 140, 0.36)";
      ctx.beginPath();
      ctx.arc(orbX, orbY, 34, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.sun || "#FFE680";
      ctx.beginPath();
      ctx.arc(orbX, orbY, 20, 0, Math.PI * 2);
      ctx.fill();
      if (pal.stars) {
        // Carve a charming crescent moon
        ctx.fillStyle = pal.top;
        ctx.beginPath();
        ctx.arc(orbX + 8, orbY - 5, 16, 0, Math.PI * 2);
        ctx.fill();
      }

      // Twinkling stars on twilight/space/lantern themes
      if (pal.stars) {
        for (let i = 0; i < 18; i++) {
          const sx = (((i * 97 + 41 - camX * 0.08) % cw) + cw) % cw;
          const sy = 18 + ((i * 53) % Math.max(90, Math.floor(ch * 0.52)));
          const twinkle = 0.35 + 0.55 * Math.abs(Math.sin((ts || 0) / 520 + i * 1.3));
          ctx.fillStyle = `rgba(255, 252, 230, ${twinkle.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 2.4 : 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Fluffy parallax clouds
      ctx.fillStyle = pal.cloud;
      const drift = (ts || 0) * 0.008;
      for (let i = 0; i < 5; i++) {
        const span = cw + 200;
        const cx = (((i * 195 + drift - camX * 0.2) % span) + span) % span - 100;
        const cy = 36 + (i % 3) * 28 - clamp(camY * 0.07, -16, 16);
        const r = 16 + (i % 3) * 5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.9, cy - 5, r * 0.88, 0, Math.PI * 2);
        ctx.arc(cx + r * 1.75, cy + 1, r * 0.74, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant soft mountain / hill silhouettes (two-tone parallax layers)
      ctx.fillStyle = pal.hillBack || "rgba(124, 116, 189, 0.16)";
      const backShift = -(camX * 0.22) % 300;
      ctx.beginPath();
      ctx.moveTo(0, ch);
      for (let hx = backShift - 300; hx <= cw + 300; hx += 300) {
        ctx.quadraticCurveTo(hx + 150, ch - 135, hx + 300, ch - 46);
      }
      ctx.lineTo(cw, ch);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.hillFront || "rgba(248, 212, 228, 0.24)";
      const hillShift = -(camX * 0.36) % 240;
      ctx.beginPath();
      ctx.moveTo(0, ch);
      for (let hx = hillShift - 240; hx <= cw + 240; hx += 240) {
        ctx.quadraticCurveTo(hx + 120, ch - 94, hx + 240, ch - 28);
      }
      ctx.lineTo(cw, ch);
      ctx.closePath();
      ctx.fill();

      // Whisper-faint notebook paper lines (subtle storybook cue without maze grid feel)
      const gridStep = S.platCam?.viewTile || layout.tile || 36;
      if (gridStep >= 18) {
        const ox = (((S.platCam ? S.platCam.offX : layout.offX) % gridStep) + gridStep) % gridStep;
        const oy = (((S.platCam ? S.platCam.offY : layout.offY) % gridStep) + gridStep) % gridStep;
        ctx.strokeStyle = pal.grid || "rgba(124, 116, 189, 0.035)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (let gx = ox; gx < cw; gx += gridStep) {
          ctx.moveTo(gx + 0.5, 0);
          ctx.lineTo(gx + 0.5, ch);
        }
        for (let gy = oy; gy < ch; gy += gridStep) {
          ctx.moveTo(0, gy + 0.5);
          ctx.lineTo(cw, gy + 0.5);
        }
        ctx.stroke();
      }
      ctx.restore();
    },

    drawUnderTiles(S, api, ctx, layout) {
      if (!S.platCam || S.platCam.cw !== S.canvas.width || S.platCam.ch !== S.canvas.height) {
        updateCamera(S, api, 0, true);
      }
      const cam = S.platCam;
      if (!cam) return;

      // Apply camera transform around game.js's tile loop and our drawActors
      ctx.save();
      ctx.translate(cam.offX, cam.offY);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-layout.offX, -layout.offY);
      cam.pushed = true;
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile, ts) {
      const swatch = getActiveSwatch(S);
      const pal = SKY_PALETTES[swatch] || SKY_PALETTES.moss;

      if (ch === "#") {
        drawPlatformTile(S, ctx, x, y, px, py, tile, pal);
        return true;
      }
      if (ch === "o") {
        drawPlatformCoin(ctx, x, px, py, tile, ts);
        return true;
      }
      if (ch === "F") {
        drawGoalFlagpole(S, api, ctx, px, py, tile, ts);
        return true;
      }
      return false;
    },

    drawActors(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;
      const plat = S.plat;
      const rows = S.playGrid.length;

      // Subtle grounded Start pad decal at spawn point
      if (S.platSpawn) {
        const spx = offX + S.platSpawn.x * tile;
        const spy = offY + (S.platSpawn.y + HERO_HH) * tile;
        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.45)";
        ctx.beginPath();
        ctx.roundRect(spx - tile * 0.28, spy - 2, tile * 0.56, 4, 2);
        ctx.fill();
        ctx.restore();
      }

      // Subtle celebration sparkles around the Goal flag
      if (S.finishPos) {
        const gx = offX + (S.finishPos.x + 0.5) * tile;
        const gy = offY + (S.finishPos.y + 0.5) * tile;
        ctx.save();
        for (let i = 0; i < 3; i++) {
          const ang = (ts || 0) / 700 + i * ((Math.PI * 2) / 3);
          const sx = gx + Math.cos(ang) * tile * 0.42;
          const sy = gy + Math.sin(ang) * tile * 0.34 - tile * 0.08;
          const alpha = 0.35 + 0.3 * Math.sin((ts || 0) / 260 + i * 2);
          ctx.fillStyle = `rgba(229, 169, 60, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, Math.max(1.8, tile * 0.055), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Expanding air-jump & stomp impact rings
      S.platRings.forEach(r => {
        const progress = 1 - clamp(r.life / r.maxLife, 0, 1);
        const alpha = (1 - progress) * 0.58;
        ctx.save();
        ctx.strokeStyle = r.color;
        ctx.globalAlpha = alpha;
        ctx.lineWidth = Math.max(1.8, tile * 0.065 * (1 - progress * 0.4));
        ctx.beginPath();
        ctx.ellipse(
          offX + r.x * tile,
          offY + r.y * tile,
          tile * (0.14 + progress * r.maxRx),
          tile * (0.06 + progress * r.maxRy),
          0,
          0,
          Math.PI * 2
        );
        ctx.stroke();
        ctx.restore();
      });

      // Grounded shadow beneath hero (helps judge landings on ledges)
      if (plat) {
        let shadowY = null;
        const col = Math.floor(plat.x);
        const startRow = Math.floor(plat.y + HERO_HH);
        for (let r = startRow; r < rows; r++) {
          if (S.playGrid[r]?.[col] === "#") {
            shadowY = r;
            break;
          }
        }
        if (shadowY !== null) {
          const dist = Math.max(0, shadowY - (plat.y + HERO_HH));
          const alpha = clamp(0.24 - dist * 0.04, 0.04, 0.24);
          const rx = tile * clamp(0.3 - dist * 0.025, 0.14, 0.3);
          ctx.save();
          ctx.fillStyle = `rgba(35, 34, 43, ${alpha.toFixed(3)})`;
          ctx.beginPath();
          ctx.ellipse(offX + plat.x * tile, offY + shadowY * tile + 1, rx, tile * 0.07, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      // Rising jump & stomp sparkle trail
      if (S.platTrail && S.platTrail.length) {
        ctx.save();
        S.platTrail.forEach(tr => {
          const frac = clamp(tr.life / tr.maxLife, 0, 1);
          ctx.globalAlpha = frac * 0.42;
          ctx.fillStyle = tr.color;
          ctx.beginPath();
          ctx.arc(offX + tr.x * tile, offY + tr.y * tile, tile * (0.06 + frac * 0.08), 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();
      }

      // Dust puffs
      S.platDust.forEach(d => {
        const alpha = clamp(d.life / d.maxLife, 0, 1) * 0.55;
        ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(offX + d.x * tile, offY + d.y * tile, d.r * tile, 0, Math.PI * 2);
        ctx.fill();
      });

      // Patrol foes (grounded shadow + live hop + squashed stomp animation)
      S.platFoes.forEach(f => {
        if (!f.alive && f.squashed <= 0) return;
        const fx = offX + f.x * tile;
        const fy = offY + f.y * tile;
        ctx.save();
        if (!f.alive) {
          const t = clamp(f.squashed / 0.38, 0, 1);
          ctx.globalAlpha = t;
          ctx.translate(fx, fy + tile * 0.22);
          ctx.scale(1.4, 0.3);
          ctx.fillStyle = colors.foeCol;
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.3, 0, Math.PI * 2);
          ctx.fill();
          api.drawEmoji(S.sprites.foe || "👾", 0, 0, tile * 0.46);
        } else {
          // Subtle foe ground shadow
          ctx.fillStyle = "rgba(35, 34, 43, 0.16)";
          ctx.beginPath();
          ctx.ellipse(fx, fy + tile * (FOE_HH + 0.01), tile * 0.24, tile * 0.055, 0, 0, Math.PI * 2);
          ctx.fill();

          const hop = Math.abs(Math.sin(f.bobPhase)) * tile * 0.06;
          ctx.translate(fx, fy - hop);
          ctx.scale(f.dir < 0 ? -1 : 1, 1);
          ctx.fillStyle = colors.foeCol;
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.5)";
          ctx.lineWidth = Math.max(1.4, tile * 0.04);
          ctx.stroke();
          api.drawEmoji(S.sprites.foe || "👾", 0, 0, tile * 0.46);
        }
        ctx.restore();
      });

      // Bouncing collected coins
      S.platCoinPops.forEach(c => {
        const t = clamp(c.life / c.maxLife, 0, 1);
        const cx = offX + c.x * tile;
        const cy = offY + c.y * tile;
        const spinScale = Math.max(0.28, Math.abs(Math.cos(c.spin)));
        ctx.save();
        ctx.globalAlpha = Math.min(1, t * 1.6);
        ctx.translate(cx, cy);
        ctx.scale(spinScale, 1);
        ctx.fillStyle = "rgba(229, 169, 60, 0.38)";
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.3, 0, Math.PI * 2);
        ctx.fill();
        api.drawEmoji(S.sprites.coin || "⭐", 0, 0, tile * 0.46);
        ctx.restore();
      });

      // Hero (drawn via api.drawHero so custom kid doodle sprites work seamlessly)
      if (plat) {
        const px = offX + plat.x * tile;
        const py = offY + plat.y * tile;
        const blinkDim = plat.invuln > 0 && Math.floor(plat.invuln * 12) % 2 === 1;
        const walkBob = plat.onGround && Math.abs(plat.vx) > 0.6 ? Math.abs(Math.sin(plat.walkPhase)) * tile * 0.06 : 0;
        const airStretchY = !plat.onGround ? clamp(-plat.vy * 0.012, -0.07, 0.09) : 0;
        const sx = plat.squashX * (1 - airStretchY * 0.65);
        const sy = plat.squashY * (1 + airStretchY);
        const tilt = clamp(plat.vx * 0.025, -0.14, 0.14);
        ctx.save();
        if (blinkDim) ctx.globalAlpha = 0.42;
        ctx.translate(px, py - walkBob);
        ctx.scale(plat.face * sx, sy);
        if (!S.heroImage) {
          ctx.fillStyle = colors.heroCol;
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.32, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
          ctx.lineWidth = Math.max(1.8, tile * 0.05);
          ctx.stroke();
        }
        if (typeof api.drawHero === "function") {
          api.drawHero(0, 0, S.heroImage ? tile * 0.72 : tile * 0.54, tilt * plat.face);
        } else {
          api.drawEmoji(S.sprites.hero || "🐸", 0, 0, tile * 0.5);
        }
        ctx.restore();
      }

      // Restore camera transform before game.js draws screen-space particles, popups & overlays
      const cam = S.platCam;
      if (cam && cam.pushed) {
        ctx.restore();
        cam.pushed = false;
      }

      // 4-directional off-screen goal indicator pill for wide/tall scrolling levels (screen space)
      drawOffscreenGoalPill(S, ctx, cam, colors, ts);
    }
  };
})(window);
