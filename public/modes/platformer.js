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
      top: "#E8E2FF",
      cloud: "rgba(255, 255, 255, 0.76)",
      stars: false,
      trim: "rgba(255, 255, 255, 0.48)",
      grid: "rgba(124, 116, 189, 0.06)",
      hillBack: "rgba(167, 152, 232, 0.16)",
      hillFront: "rgba(248, 212, 228, 0.24)"
    },
    moss: {
      top: "#DDF3FF",
      cloud: "rgba(255, 255, 255, 0.72)",
      stars: false,
      trim: "rgba(216, 252, 222, 0.62)",
      grid: "rgba(75, 159, 120, 0.055)",
      hillBack: "rgba(116, 198, 157, 0.16)",
      hillFront: "rgba(168, 224, 192, 0.2)"
    },
    jungle: {
      top: "#DDF3FF",
      cloud: "rgba(255, 255, 255, 0.72)",
      stars: false,
      trim: "rgba(216, 252, 222, 0.62)",
      grid: "rgba(75, 159, 120, 0.055)",
      hillBack: "rgba(116, 198, 157, 0.16)",
      hillFront: "rgba(168, 224, 192, 0.2)"
    },
    terracotta: {
      top: "#FFEBD9",
      cloud: "rgba(255, 250, 244, 0.68)",
      stars: false,
      trim: "rgba(255, 234, 206, 0.54)",
      grid: "rgba(214, 122, 86, 0.055)",
      hillBack: "rgba(224, 140, 104, 0.15)",
      hillFront: "rgba(247, 198, 162, 0.2)"
    },
    lava: {
      top: "#FFE5D4",
      cloud: "rgba(255, 244, 236, 0.58)",
      stars: false,
      trim: "rgba(255, 224, 194, 0.5)",
      grid: "rgba(214, 102, 76, 0.055)",
      hillBack: "rgba(224, 122, 95, 0.15)",
      hillFront: "rgba(244, 172, 140, 0.2)"
    },
    coastal: {
      top: "#D8F4FC",
      cloud: "rgba(255, 255, 255, 0.74)",
      stars: false,
      trim: "rgba(220, 248, 255, 0.58)",
      grid: "rgba(59, 163, 199, 0.055)",
      hillBack: "rgba(96, 188, 218, 0.16)",
      hillFront: "rgba(164, 224, 242, 0.22)"
    },
    ocean: {
      top: "#D8F4FC",
      cloud: "rgba(255, 255, 255, 0.74)",
      stars: false,
      trim: "rgba(220, 248, 255, 0.58)",
      grid: "rgba(59, 163, 199, 0.055)",
      hillBack: "rgba(96, 188, 218, 0.16)",
      hillFront: "rgba(164, 224, 242, 0.22)"
    },
    candy: {
      top: "#FFEBF6",
      cloud: "rgba(255, 255, 255, 0.78)",
      stars: false,
      trim: "rgba(255, 238, 249, 0.62)",
      grid: "rgba(217, 101, 146, 0.055)",
      hillBack: "rgba(232, 148, 192, 0.16)",
      hillFront: "rgba(252, 204, 226, 0.24)"
    },
    lantern: {
      top: "#E5DFF8",
      cloud: "rgba(255, 255, 255, 0.46)",
      stars: true,
      trim: "rgba(235, 228, 255, 0.48)",
      grid: "rgba(124, 116, 189, 0.065)",
      hillBack: "rgba(124, 116, 189, 0.15)",
      hillFront: "rgba(168, 156, 222, 0.18)"
    },
    space: {
      top: "#E3DEF7",
      cloud: "rgba(255, 255, 255, 0.44)",
      stars: true,
      trim: "rgba(232, 226, 255, 0.48)",
      grid: "rgba(124, 116, 189, 0.065)",
      hillBack: "rgba(116, 108, 184, 0.15)",
      hillFront: "rgba(162, 152, 218, 0.18)"
    },
    castle: {
      top: "#E6E1F5",
      cloud: "rgba(255, 255, 255, 0.5)",
      stars: true,
      trim: "rgba(238, 232, 255, 0.48)",
      grid: "rgba(124, 116, 189, 0.06)",
      hillBack: "rgba(130, 120, 190, 0.15)",
      hillFront: "rgba(176, 166, 224, 0.18)"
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

      const grad = ctx.createLinearGradient(0, 0, 0, ch);
      grad.addColorStop(0, pal.top);
      grad.addColorStop(1, colors.floorA);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, cw, ch);

      const camX = S.platCam ? S.platCam.x : 0;
      const camY = S.platCam ? S.platCam.y : 0;

      ctx.save();

      // Subtle twinkling stars on twilight/space/lantern themes
      if (pal.stars) {
        for (let i = 0; i < 14; i++) {
          const sx = (((i * 97 + 41 - camX * 0.08) % cw) + cw) % cw;
          const sy = 22 + ((i * 53) % Math.max(80, Math.floor(ch * 0.48)));
          const twinkle = 0.3 + 0.45 * Math.abs(Math.sin((ts || 0) / 550 + i * 1.3));
          ctx.fillStyle = `rgba(124, 116, 189, ${twinkle.toFixed(3)})`;
          ctx.beginPath();
          ctx.arc(sx, sy, i % 3 === 0 ? 2.2 : 1.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Soft parallax clouds
      ctx.fillStyle = pal.cloud;
      const drift = (ts || 0) * 0.008;
      for (let i = 0; i < 4; i++) {
        const span = cw + 180;
        const cx = (((i * 210 + drift - camX * 0.22) % span) + span) % span - 90;
        const cy = 44 + (i % 2) * 34 - clamp(camY * 0.08, -16, 16);
        const r = 18 + (i % 3) * 5;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.arc(cx + r * 0.9, cy - 4, r * 0.85, 0, Math.PI * 2);
        ctx.arc(cx + r * 1.7, cy + 2, r * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }

      // Gentle distant rolling hills (two-tone pastel waves for depth & scrolling cue)
      ctx.fillStyle = pal.hillBack || "rgba(124, 116, 189, 0.12)";
      const backShift = -(camX * 0.24) % 280;
      ctx.beginPath();
      ctx.moveTo(0, ch);
      for (let hx = backShift - 280; hx <= cw + 280; hx += 280) {
        ctx.quadraticCurveTo(hx + 140, ch - 118, hx + 280, ch - 38);
      }
      ctx.lineTo(cw, ch);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = pal.hillFront || "rgba(248, 212, 228, 0.2)";
      const hillShift = -(camX * 0.38) % 240;
      ctx.beginPath();
      ctx.moveTo(0, ch);
      for (let hx = hillShift - 240; hx <= cw + 240; hx += 240) {
        ctx.quadraticCurveTo(hx + 120, ch - 82, hx + 240, ch - 20);
      }
      ctx.lineTo(cw, ch);
      ctx.closePath();
      ctx.fill();

      // Faint notebook graph-paper grid lines (ties into the Sketch-to-Play paper aesthetic)
      const gridStep = S.platCam?.viewTile || layout.tile || 36;
      if (gridStep >= 16) {
        const ox = (((S.platCam ? S.platCam.offX : layout.offX) % gridStep) + gridStep) % gridStep;
        const oy = (((S.platCam ? S.platCam.offY : layout.offY) % gridStep) + gridStep) % gridStep;
        ctx.strokeStyle = pal.grid || "rgba(124, 116, 189, 0.055)";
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

    drawActors(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;
      const plat = S.plat;
      const rows = S.playGrid.length;
      const cols = (S.playGrid[0] && S.playGrid[0].length) || 0;
      const swatch = getActiveSwatch(S);
      const pal = SKY_PALETTES[swatch] || SKY_PALETTES.moss;

      // Platform top-edge surface trim on exposed walkable ledges (reads clearly as side-view ledges)
      if (rows > 1 && cols > 0) {
        ctx.save();
        ctx.fillStyle = pal.trim;
        const trimH = Math.max(3, Math.round(tile * 0.11));
        for (let y = 1; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            if (S.playGrid[y][x] === "#" && S.playGrid[y - 1][x] !== "#") {
              ctx.beginPath();
              ctx.roundRect(offX + x * tile + 4, offY + y * tile + 2, tile - 8, trimH, 3);
              ctx.fill();
            }
          }
        }
        ctx.restore();
      }

      // Snappy Mario-style upward block bump feedback when bonking a ceiling block
      if (S.platBumps && S.platBumps.length) {
        const bevel = Math.max(4, Math.round(tile * 0.14));
        const wallRadius = Math.max(5, Math.round(tile * 0.2));
        const inset = colors.isDefaultTheme ? 1.5 : 2;
        const bw = tile - inset * 2;
        const bh = tile - inset * 2;
        ctx.save();
        for (const b of S.platBumps) {
          const prog = 1 - clamp(b.life / b.maxLife, 0, 1);
          const lift = Math.sin(prog * Math.PI) * tile * 0.22;
          const bx = offX + b.x * tile;
          const by = offY + b.y * tile - lift;
          ctx.fillStyle = colors.wallFront;
          ctx.beginPath();
          ctx.roundRect(bx + inset, by + inset, bw, bh, wallRadius);
          ctx.fill();
          ctx.fillStyle = colors.wallTop;
          ctx.beginPath();
          ctx.roundRect(bx + inset, by + inset - 0.5, bw, Math.max(4, bh - bevel + 1), wallRadius);
          ctx.fill();
          ctx.fillStyle = "rgba(255, 255, 255, 0.35)";
          ctx.beginPath();
          ctx.roundRect(bx + 4, by + 2, tile - 8, Math.max(3, tile * 0.11), 3);
          ctx.fill();
        }
        ctx.restore();
      }

      // Subtle grounded Start pad decal at spawn point
      if (S.platSpawn) {
        const spx = offX + S.platSpawn.x * tile;
        const spy = offY + (S.platSpawn.y + HERO_HH) * tile;
        ctx.save();
        ctx.fillStyle = "rgba(59, 163, 199, 0.22)";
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
