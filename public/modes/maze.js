/**
 * Sketch-to-Play Maze Modes (quest, treasure, chase, rush)
 * Registered on window.SketchModes.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const DASH_COOLDOWN_SEC = 3.0;
  const CHASE_GRACE_SEC = 2.0;
  const COIN_COMBO_WINDOW_SEC = 2.5;
  const COIN_COMBO_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];
  const RESPAWN_SHIELD_SEC = 1.0;
  const FOE_RESPAWN_GRACE_SEC = 0.65;
  const REPEAT_STEP_MIN_MS = 118;
  const HOLD_WALK_INITIAL_SEC = 0.21;
  const HOLD_WALK_INTERVAL_SEC = 0.128;
  const DIR_VECTORS = {
    left: [-1, 0],
    right: [1, 0],
    up: [0, -1],
    down: [0, 1]
  };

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
      // Tie-break by Euclidean distance to player for natural diagonals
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

  function hasCustomCoinEmoji(S) {
    const sp = typeof S?.sprites?.coin === "string" ? S.sprites.coin.trim() : "";
    return Boolean(sp && sp !== "🪙" && sp !== "o");
  }

  function hasCustomTreasureEmoji(S) {
    const sp = typeof S?.sprites?.coin === "string" ? S.sprites.coin.trim() : "";
    return Boolean(sp && sp !== "🪙" && sp !== "o" && sp !== "🗝️" && sp !== "🔑");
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
    const comboColor = streak >= 4 ? "#7A5FA8" : streak === 3 ? "#C7644E" : streak === 2 ? "#D98A1C" : "#C68D2C";

    api.burst(nx + 0.5, ny + 0.5, streak >= 2 ? comboColor : "#DFAA44");
    if (soundDelayMs > 0) {
      S.coinSfxTimers = S.coinSfxTimers || [];
      const tid = setTimeout(() => {
        S.coinSfxTimers = (S.coinSfxTimers || []).filter(id => id !== tid);
        if (!S.paused && !S.finished) {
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
      S.rushRemaining = Math.max(0, S.rushLimitSec + S.rushBonusSec - (Date.now() - S.startTs) / 1000);
      S.rushFlash = { text: "+3s!", color: "#5B9B7E", life: 0.9 };
      api.pop(
        nx + 0.5,
        ny + 0.2,
        allCoinsJustGot ? "✨ +3s All!" : `+3s${comboSuffix}`,
        streak >= 2 && !allCoinsJustGot ? comboColor : "#5B9B7E",
        allCoinsJustGot ? 1.15 : popScale
      );
      if (allCoinsJustGot) {
        api.burst(nx + 0.5, ny + 0.5, "#5B9B7E");
      }
    } else if (S.mode === "treasure") {
      S.treasureBadgePulse = 1.0;
      const icon = hasCustomTreasureEmoji(S) ? S.sprites.coin.trim() : "🗝️";
      api.pop(nx + 0.5, ny + 0.2, `${icon} +1${comboSuffix}`, comboColor, popScale);
    } else if (allCoinsJustGot) {
      api.burst(nx + 0.5, ny + 0.5, "#5B9B7E");
      api.pop(
        nx + 0.5,
        ny + 0.15,
        streak >= 2 ? `✨ All Coins! ${streak}x!` : "✨ All Coins!",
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
      api.pop(S.finishPos.x + 0.5, S.finishPos.y + 0.15, "🔓 Unlocked!", "#5B9B7E", 1.15);
      if (S.unlockSfxTimer) clearTimeout(S.unlockSfxTimer);
      const unlockDelay = soundDelayMs + 95;
      S.unlockSfxTimer = setTimeout(() => {
        S.unlockSfxTimer = null;
        if (!S.finished && !S.paused && S.mode === "treasure") {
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
      const itemLabel = hasCustomTreasureEmoji(S)
        ? S.sprites.coin.trim()
        : rem === 1
          ? "key"
          : "keys";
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
    // 1. If a directional key is actively held toward an open tile, aim Dash along the newest held direction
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
    // 2. Kid-friendly L-corner & 1-way dead-end assist:
    // if facing straight into a wall, follow the single open perpendicular turn,
    // or turn around cleanly at a 3-wall dead end so Dash escapes instead of bonking!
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
          `⚡ ${Math.ceil(S.player.dashCooldown)}s`,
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
    const trail = [{ x: startX, y: startY, alpha: 0.72 }];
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
      moved++;
      trail.push({ x: nx, y: ny, alpha: stepIdx === 0 ? 0.55 : 0.35 });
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

    S.player.hop = 1;
    S.player.dashCooldown = DASH_COOLDOWN_SEC;
    S.player.lastActionReady = false;
    S.player.dashTrail.push(...trail);
    S.player.dashRibbon = {
      fromX: startX + 0.5,
      fromY: startY + 0.5,
      toX: S.player.x + 0.5,
      toY: S.player.y + 0.5,
      alpha: 0.72
    };
    const landedOnFoe =
      (S.player.invulnTimer || 0) <= 0 &&
      S.foes.some(f => f.x === S.player.x && f.y === S.player.y);
    const cleanLeap = moved === 2 && Boolean(leapedFoePos) && !landedOnFoe;
    api.burst(S.player.x + 0.5, S.player.y + 0.5, cleanLeap ? "#DFAA44" : "#8368AE");
    if (cleanLeap) {
      // Brief landing grace so a 440ms foe tick right after vaulting never unfairly clips the hero
      S.player.invulnTimer = Math.max(S.player.invulnTimer || 0, 0.55);
      api.burst(leapedFoePos.x + 0.5, leapedFoePos.y + 0.5, "#DFAA44");
      api.pop(
        S.player.x + 0.5,
        coinsThisDash > 0 ? S.player.y + 0.65 : S.player.y + 0.15,
        "⚡ LEAP!",
        "#D98A1C",
        1.15
      );
      global.SketchSFX?.play("boost", { pitch: 1.14 });
    } else {
      api.pop(
        S.player.x + 0.5,
        coinsThisDash > 0 ? S.player.y + 0.65 : S.player.y + 0.15,
        "⚡ DASH!",
        "#7A5FA8"
      );
      global.SketchSFX?.play("boost");
    }

    // Check win first if we landed on unlocked goal
    if (checkFinishTile(S, api)) return;

    // Dashing leaps over an enemy on tile 1; only hits if landing directly on a foe
    if (landedOnFoe) {
      api.triggerDeath(true);
      return;
    }

    if (S.mode === "chase" && (S.chaseGrace || 0) <= 0) {
      refreshChaseRadar(S);
    }

    api.emitHud();
  }

  function drawKeyIcon(ctx, cx, cy, r, bob, colors) {
    ctx.save();
    ctx.translate(cx, cy + bob);

    // Warm golden aura
    ctx.fillStyle = "rgba(246, 181, 30, 0.24)";
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.12, 0, Math.PI * 2);
    ctx.fill();

    // Key bow (ring)
    ctx.strokeStyle = colors.goldCol || "#F6B51E";
    ctx.fillStyle = "#FFF7D6";
    ctx.lineWidth = Math.max(2.4, r * 0.24);
    ctx.beginPath();
    ctx.arc(-r * 0.32, 0, r * 0.36, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Key shaft & teeth
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(r * 0.04, 0);
    ctx.lineTo(r * 0.72, 0);
    ctx.moveTo(r * 0.42, 0);
    ctx.lineTo(r * 0.42, r * 0.3);
    ctx.moveTo(r * 0.68, 0);
    ctx.lineTo(r * 0.68, r * 0.26);
    ctx.stroke();

    ctx.restore();
  }

  function drawLockedGoal(ctx, cx, cy, tile, remaining, ts, shakeAmt = 0) {
    const pulse = 1 + Math.sin(ts / 250) * 0.06;
    const rattle = shakeAmt > 0 ? Math.sin(ts / 22) * tile * 0.09 * shakeAmt : 0;
    ctx.save();
    if (rattle) ctx.translate(rattle, 0);

    // Locked warning ring
    ctx.fillStyle = "rgba(224, 100, 72, 0.14)";
    ctx.beginPath();
    ctx.arc(cx, cy, tile * 0.4 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(224, 100, 72, 0.65)";
    ctx.lineWidth = 2.2;
    ctx.setLineDash([4, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    // Shackle
    ctx.strokeStyle = "#5B4A73";
    ctx.lineWidth = Math.max(2.6, tile * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy - tile * 0.1, tile * 0.13, Math.PI, 0);
    ctx.stroke();

    // Padlock body
    const bw = tile * 0.38;
    const bh = tile * 0.3;
    ctx.fillStyle = "#D66F5D";
    ctx.beginPath();
    ctx.roundRect(cx - bw / 2, cy - tile * 0.09, bw, bh, 5);
    ctx.fill();
    ctx.strokeStyle = "#A84B3B";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Keyhole
    ctx.fillStyle = "#FFF7E8";
    ctx.beginPath();
    ctx.arc(cx, cy + tile * 0.03, tile * 0.045, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(cx - tile * 0.02, cy + tile * 0.04, tile * 0.04, tile * 0.09);

    // Remaining keys mini pill (guaranteed comfortable padding on compact 390px phone tiles)
    if (remaining > 0) {
      const label = `${remaining}`;
      const fontSize = Math.max(9.5, Math.round(tile * 0.23));
      const badgeW = Math.max(label.length > 1 ? 18 : 14, tile * (label.length > 1 ? 0.42 : 0.34));
      const badgeH = Math.max(13.5, tile * 0.32);
      const bx = Math.min(cx + tile * 0.46 - badgeW, cx + tile * 0.12);
      const by = Math.max(cy - tile * 0.46, cy - tile * 0.42);
      ctx.fillStyle = "#2E1A5E";
      ctx.beginPath();
      ctx.roundRect(bx, by, badgeW, badgeH, Math.min(6, badgeH * 0.45));
      ctx.fill();
      ctx.fillStyle = "#FFD56B";
      ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label, bx + badgeW / 2, by + badgeH / 2 + 0.5);
    }

    ctx.restore();
  }

  function clearMazeAudioTimers(S) {
    if (S.unlockSfxTimer) {
      clearTimeout(S.unlockSfxTimer);
      S.unlockSfxTimer = null;
    }
    if (Array.isArray(S.coinSfxTimers) && S.coinSfxTimers.length) {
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
        nextX: f.x,
        nextY: f.y,
        axis: "x",
        min: f.x,
        max: f.x,
        dir: 1
      }));

      clearMazeAudioTimers(S);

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

        // Prevent patrol lanes from camping the tile directly adjacent to Start P when there is room
        if (f.axis === "x" && f.y === S.startPos.y) {
          if (f.min === S.startPos.x + 1 && f.max > f.min) f.min++;
          if (f.max === S.startPos.x - 1 && f.max > f.min) f.max--;
        } else if (f.axis === "y" && f.x === S.startPos.x) {
          if (f.min === S.startPos.y + 1 && f.max > f.min) f.min++;
          if (f.max === S.startPos.y - 1 && f.max > f.min) f.max--;
        }
      };
      S.foes.forEach(computePatrolLane);

      // Relocate any foe that spawned dangerously close to P (manhattan <= 2 or clear line-of-sight <= 3)
      // to the safest open tile along its patrol lane (or farther along the maze) so kids never get spawn-camped
      const usedSpawns = new Set(S.foes.map(f => `${f.x},${f.y}`));
      S.foes.forEach(f => {
        if (f.axis === "x") {
          f.x = Math.max(f.min, Math.min(f.max, f.x));
        } else {
          f.y = Math.max(f.min, Math.min(f.max, f.y));
        }
        if (isFoeTooCloseToStart(S.playGrid, f.x, f.y, S.startPos)) {
          usedSpawns.delete(`${f.x},${f.y}`);
          let best = { x: f.x, y: f.y, dist: Math.abs(f.x - S.startPos.x) + Math.abs(f.y - S.startPos.y) };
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
          // If still trapped in a tiny alcove within manhattan <= 2 of P (in ANY maze mode),
          // scan reachable interior floor tiles for a fair spawn and recompute its patrol lane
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
        // Start patrolling away from P if possible, and never start facing into a lane endpoint wall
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
        f.nextX = f.x;
        f.nextY = f.y;
        f.spawnDir = f.dir;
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
      // Freeze foes & clocks on Play screens until the kid's first deliberate move/tap
      S.awaitingFirstMove = S.canvas.id !== "lensCanvas";

      // Pick a clear initial facing direction so Dash immediately feels intuitive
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
        faceX: initFaceX,
        faceY: initFaceY,
        bumpX: 0,
        bumpY: 0,
        hop: 0,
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
    },

    isGoalLocked(S) {
      return S.mode === "treasure" ? S.coinsGot < S.coinsTotal : false;
    },

    getHudExtras(S) {
      const cd = Math.max(0, S.player?.dashCooldown || 0);
      return {
        timeLeftSec:
          S.mode === "rush"
            ? Math.ceil(Math.max(0, S.rushRemaining ?? S.rushLimitSec + S.rushBonusSec - S.elapsed))
            : null,
        actionReady: cd <= 0,
        actionCooldown: Math.ceil(cd)
      };
    },

    getHeroPos(S) {
      return { x: S.player.x + 0.5, y: S.player.y + 0.5 };
    },

    onDeath(S, api, respawn) {
      S.coinStreak = 0;
      S.coinStreakTimer = 0;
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
        // Reset ALL maze foes to their safe initial spawn tiles so foes can never spawn-camp P
        S.foeRespawnGrace = FOE_RESPAWN_GRACE_SEC;
        S.foes.forEach(f => {
          if (f.spawnX !== undefined && f.spawnY !== undefined) {
            const moved = f.x !== f.spawnX || f.y !== f.spawnY;
            f.x = f.spawnX;
            f.y = f.spawnY;
            f.vx = f.spawnX;
            f.vy = f.spawnY;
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
        S.player.bumpX = 0;
        S.player.bumpY = 0;
        S.player.invulnTimer = RESPAWN_SHIELD_SEC;
        S.player.holdWalkTimer = 0;
      }
    },

    step(S, api, dx, dy) {
      const now = performance.now();
      // Pace rapid OS key-repeat events (~30Hz) into smooth controllable walking (~8 tiles/sec)
      if (S.isRepeatInput && now - (S.player.lastStepTs || 0) < REPEAT_STEP_MIN_MS) {
        return;
      }

      const nx = S.player.x + dx;
      const ny = S.player.y + dy;
      if (ny < 0 || ny >= S.playGrid.length || nx < 0 || nx >= S.playGrid[0].length) return;
      if (S.playGrid[ny][nx] === "#") {
        // When pre-holding a blocked turn direction alongside an open held corridor (Pac-Man corner-turn assist),
        // let update()'s smooth hold-walker glide without OS key-repeat starving lastStepTs / holdWalkTimer.
        if (
          S.isRepeatInput &&
          S.heldOrder?.some(d => {
            const v = S.held?.[d] && DIR_VECTORS[d];
            return v && (v[0] !== dx || v[1] !== dy) && !api.isWallAt(S.player.x + v[0], S.player.y + v[1]);
          })
        ) {
          return;
        }
        // Gentle tactile wall nudge without changing Dash facing direction or prematurely starting clocks
        S.player.bumpX = dx * 0.14;
        S.player.bumpY = dy * 0.14;
        if (!S.isRepeatInput && !S.player.fromHoldWalk && now - (S.player.lastBumpSfxTs || 0) >= 280) {
          S.player.lastBumpSfxTs = now;
          global.SketchSFX?.play("click", { volume: 0.45 });
        }
        return;
      }

      wakeFromFirstMove(S);
      S.player.lastStepTs = now;
      S.player.holdWalkTimer =
        S.isRepeatInput || S.player.fromHoldWalk ? HOLD_WALK_INTERVAL_SEC : HOLD_WALK_INITIAL_SEC;

      const prevX = S.player.x;
      const prevY = S.player.y;
      S.player.faceX = dx;
      S.player.faceY = dy;
      S.player.bumpX = 0;
      S.player.bumpY = 0;
      S.player.x = nx;
      S.player.y = ny;
      S.player.hop = 1;

      if (S.stepDust) {
        S.stepDust.push(
          { x: prevX + 0.42 + Math.random() * 0.16, y: prevY + 0.54 + Math.random() * 0.12, life: 0.28, r: 3.2 },
          { x: prevX + 0.42 + Math.random() * 0.16, y: prevY + 0.54 + Math.random() * 0.12, life: 0.22, r: 2.2 }
        );
        if (S.stepDust.length > 18) S.stepDust.splice(0, S.stepDust.length - 18);
      }

      collectTileCoin(S, api, nx, ny);

      if ((S.player.invulnTimer || 0) <= 0 && S.foes.some(f => f.x === S.player.x && f.y === S.player.y)) {
        api.triggerDeath(true);
        return;
      }

      if (checkFinishTile(S, api)) return;

      if (S.mode === "chase" && (S.chaseGrace || 0) <= 0) {
        refreshChaseRadar(S);
      }

      api.emitHud();
    },

    onCanvasTap(S, api, { gx, gy, cx, cy }) {
      if (S.finished || S.paused || !S.playGrid.length) return;
      // Tapping the on-canvas "⚡ Dash Ready" pill triggers Dash directly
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
      // Tapping directly on the hero triggers Dash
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
      } else if (secondary && !api.isWallAt(S.player.x + secondary[0], S.player.y + secondary[1])) {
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
          // Fair rhythm: each chaser pauses 1 out of 3 beats so kids can outmaneuver them
          if ((S.chaseBeat + idx) % 3 === 0) {
            const preview = pickChaseStep(S, f, distMap, new Set());
            if (preview) {
              f.nextX = preview.x;
              f.nextY = preview.y;
            }
            continue;
          }
          occupied.delete(`${f.x},${f.y}`);
          const next = pickChaseStep(S, f, distMap, occupied);
          if (next) {
            f.x = next.x;
            f.y = next.y;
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
        // Update closest BFS distance from any chaser to hero for the chase alert badge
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
        if ((S.player.invulnTimer || 0) <= 0 && f.x === S.player.x && f.y === S.player.y) {
          api.triggerDeath(true);
          break;
        }
      }
    },

    update(S, api, dt) {
      // Frame-rate-independent visual smoothing so 30Hz/60Hz/120Hz screens animate identically
      const heroLerp = 1 - Math.pow(0.00018, dt);
      const foeLerp = 1 - Math.pow(0.0005, dt);
      S.player.vx += (S.player.x - S.player.vx) * heroLerp;
      S.player.vy += (S.player.y - S.player.vy) * heroLerp;
      S.player.hop = Math.max(0, S.player.hop - dt * 5.4);
      S.foes.forEach(f => {
        f.vx += (f.x - f.vx) * foeLerp;
        f.vy += (f.y - f.vy) * foeLerp;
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

      // Coin combo streak timer (pause-aware because update() pauses cleanly)
      if ((S.coinStreakTimer || 0) > 0) {
        S.coinStreakTimer = Math.max(0, S.coinStreakTimer - dt);
        if (S.coinStreakTimer <= 0) {
          S.coinStreak = 0;
        }
      }

      // Brief post-respawn invulnerability shield, foe grace & Treasure badge shimmer
      if ((S.player.invulnTimer || 0) > 0) {
        S.player.invulnTimer = Math.max(0, S.player.invulnTimer - dt);
      }
      if ((S.foeRespawnGrace || 0) > 0) {
        S.foeRespawnGrace = Math.max(0, S.foeRespawnGrace - dt);
      }
      if ((S.treasureBadgePulse || 0) > 0) {
        S.treasureBadgePulse = Math.max(0, S.treasureBadgePulse - dt * 3.0);
      }

      // Smooth held-key continuous walking on desktop with Pac-Man corner-turn assist:
      // prefers the newest held direction that is open so pre-holding a turn glides right into the corridor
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
            performance.now() - (S.player.lastStepTs || 0) >= REPEAT_STEP_MIN_MS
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

      // Decay wall-bump spring, lock rattle, unlock wave, and step dust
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
      if (S.stepDust?.length) {
        S.stepDust.forEach(d => {
          d.life -= dt;
        });
        S.stepDust = S.stepDust.filter(d => d.life > 0);
      }

      // Decay dash ghost trail & speed ribbon
      if (S.player.dashTrail?.length) {
        S.player.dashTrail.forEach(t => {
          t.alpha -= dt * 2.6;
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

      // Chase grace timer (immediately compute chaser intent chevrons & radar the instant grace ends)
      if (S.mode === "chase" && S.chaseGrace > 0) {
        S.chaseGrace = Math.max(0, S.chaseGrace - dt);
        if (S.chaseGrace === 0) {
          refreshChaseRadar(S);
        }
      }

      // Smooth Rush countdown timer (synced to real wall clock via S.startTs so pause/resume works accurately)
      if (S.mode === "rush" && !S.finished) {
        S.rushRemaining = Math.max(0, S.rushLimitSec + S.rushBonusSec - (Date.now() - S.startTs) / 1000);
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
      const { tile, offX, offY } = layout;

      // Subtle start-pad ring + faint P watermark so kids can see where they started / respawn
      if (S.canvas.id !== "lensCanvas") {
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
          ctx.font = `800 ${Math.max(9, Math.round(tile * 0.28))}px 'DM Sans', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText("P", scx, scy + 0.5);
        }
        ctx.restore();
      }

      // Soft step dust puffs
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

      // Expanding unlock celebration ring on Treasure Lock gate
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

      if (S.mode === "chase") return;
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
      const cx = px + tile / 2;
      const cy = py + tile / 2;

      if (S.mode === "treasure") {
        if (ch === "o") {
          const bobPhase = Math.sin(ts / 240 + x * 0.9);
          const bob = bobPhase * 2.5;
          const sScale = 1 - bobPhase * 0.12;
          const isFinalKey = S.coinsTotal >= 2 && S.coinsTotal - S.coinsGot === 1;
          api.drawGroundShadow?.(
            cx + 1,
            py + tile * 0.79,
            tile * 0.23 * sScale,
            tile * 0.08 * sScale,
            colors.isDarkFloor ? 0.34 : 0.18
          );
          if (isFinalKey) {
            const beacon = 1 + Math.sin(ts / 170) * 0.14;
            ctx.save();
            ctx.strokeStyle = "rgba(223, 170, 68, 0.62)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(cx, cy - 1.5 + bob, tile * 0.39 * beacon, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }
          if (hasCustomTreasureEmoji(S)) {
            const by = cy - 1.5 + bob;
            ctx.save();
            ctx.fillStyle = "rgba(223, 170, 68, 0.22)";
            ctx.beginPath();
            ctx.arc(cx, by, tile * 0.32, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = "rgba(223, 170, 68, 0.62)";
            ctx.lineWidth = 1.6;
            ctx.stroke();
            api.drawEmoji(S.sprites.coin.trim(), cx, by + 0.5, tile * 0.44);
            // Tiny golden lock-key pip so kids clearly see each pearl/gem unlocks the padlock
            const pipX = cx + tile * 0.2;
            const pipY = by + tile * 0.18;
            const pipR = Math.max(4.5, tile * 0.13);
            ctx.fillStyle = "#FFF7D6";
            ctx.strokeStyle = colors.goldCol || "#DFAA44";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(pipX, pipY, pipR, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#B57B1C";
            ctx.beginPath();
            ctx.arc(pipX, pipY - pipR * 0.12, pipR * 0.28, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(pipX - pipR * 0.11, pipY, pipR * 0.22, pipR * 0.42);
            ctx.restore();
          } else {
            drawKeyIcon(ctx, cx, cy - 1.5, tile * 0.28, bob, colors);
          }
          return true;
        }
        if (ch === "F") {
          if (api.isGoalLocked()) {
            const rem = Math.max(0, S.coinsTotal - S.coinsGot);
            api.drawGroundShadow?.(cx + 1, py + tile * 0.8, tile * 0.24, tile * 0.085, colors.isDarkFloor ? 0.34 : 0.2);
            drawLockedGoal(ctx, cx, cy, tile, rem, ts, S.lockShake || 0);
            return true;
          }
          // Unlocked Treasure Gate: glowing emerald celebration halo
          const pulse = 1 + Math.sin(ts / 200) * 0.1;
          ctx.save();
          ctx.fillStyle = colors.isDarkFloor ? "rgba(91, 155, 126, 0.28)" : "rgba(91, 155, 126, 0.2)";
          ctx.beginPath();
          ctx.arc(cx, cy, tile * 0.42 * pulse, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(91, 155, 126, 0.72)";
          ctx.lineWidth = 2.4;
          ctx.stroke();
          ctx.restore();
          const goalBob = S.paused ? 0 : Math.sin(ts / 340) * 1.6;
          api.drawGroundShadow?.(cx + 1, py + tile * 0.78, tile * 0.22, tile * 0.075, colors.isDarkFloor ? 0.32 : 0.16);
          api.drawEmoji(S.sprites.goal || "🏁", cx, cy - 1 + goalBob, tile * 0.56);
          return true;
        }
      }

      if (S.mode === "rush" && ch === "o") {
        const bobPhase = Math.sin(ts / 220 + x);
        const bob = bobPhase * 2.2;
        const sScale = 1 - bobPhase * 0.12;
        const urgentRush = (S.rushRemaining ?? S.rushLimitSec) <= 6 && !S.awaitingFirstMove;
        api.drawGroundShadow?.(
          cx + 1,
          py + tile * 0.79,
          tile * 0.21 * sScale,
          tile * 0.075 * sScale,
          colors.isDarkFloor ? 0.32 : 0.18
        );
        if (urgentRush) {
          const beacon = 1 + Math.sin(ts / 150 + x) * 0.15;
          ctx.save();
          ctx.strokeStyle = "rgba(91, 155, 126, 0.58)";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy + bob - 1.5, tile * 0.36 * beacon, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        const compactTile = tile < 34;
        if (hasCustomCoinEmoji(S)) {
          const by = cy + bob + (compactTile ? 2.5 : -1.5);
          ctx.save();
          ctx.fillStyle = "rgba(75, 159, 120, 0.22)";
          ctx.beginPath();
          ctx.arc(cx, by, tile * (compactTile ? 0.26 : 0.3), 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "rgba(91, 155, 126, 0.52)";
          ctx.lineWidth = 1.5;
          ctx.stroke();
          api.drawEmoji(S.sprites.coin.trim(), cx, by + 0.5, tile * (compactTile ? 0.37 : 0.43));
          ctx.restore();
        } else {
          const spin = Math.max(0.45, Math.abs(Math.cos(ts / 320 + x * 0.7)));
          ctx.save();
          ctx.translate(cx, cy + bob + (compactTile ? 2.5 : -1.5));
          ctx.scale(spin, 1);
          ctx.fillStyle = "rgba(75, 159, 120, 0.22)";
          ctx.beginPath();
          ctx.arc(0, 0, tile * (compactTile ? 0.26 : 0.3), 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = colors.goldCol;
          ctx.lineWidth = Math.max(3, tile * 0.1);
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.2, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Crisp +3s hint tag (kept cleanly inside tile bounds & hidden while a foe overlaps the tile)
        const coveredByFoe = S.foes.some(f => Math.round(f.vx) === x && Math.round(f.vy) === y);
        if (!coveredByFoe) {
          const tagY = py + Math.max(5.5, tile * (compactTile ? 0.19 : 0.16));
          ctx.save();
          ctx.font = `700 ${Math.max(8, Math.round(tile * 0.21))}px 'DM Sans', sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.lineWidth = 2.8;
          ctx.strokeStyle = "rgba(255,255,255,0.94)";
          ctx.strokeText("+3s", cx, tagY);
          ctx.fillStyle = "#2E855E";
          ctx.fillText("+3s", cx, tagY);
          ctx.restore();
        }
        return true;
      }

      return false;
    },

    drawActors(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;

      // Quest mode all-coins golden 3-star aura over Finish F
      if (S.mode === "quest" && !S.finished && S.coinsTotal >= 2 && S.coinsGot >= S.coinsTotal) {
        const fx = offX + (S.finishPos.x + 0.5) * tile;
        const fy = offY + (S.finishPos.y + 0.5) * tile;
        const pulse = S.paused ? 1 : 1 + Math.sin(ts / 220) * 0.08;
        ctx.save();
        ctx.strokeStyle = "rgba(223, 170, 68, 0.85)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * 0.44 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        api.drawEmoji("⭐", fx + tile * 0.3, fy - tile * 0.3, Math.max(10, tile * 0.28));
        ctx.restore();
      }

      // Dash speed ribbon + ghost trail
      if (S.player.dashRibbon) {
        const rb = S.player.dashRibbon;
        const ribbonCol = colors.isDefaultTheme
          ? "#8D75BF"
          : colors.wallTopLight || colors.wallTop || "#8D75BF";
        ctx.save();
        ctx.globalAlpha = Math.max(0, rb.alpha * 0.42);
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
          ctx.save();
          ctx.globalAlpha = Math.max(0, t.alpha * 0.48);
          ctx.fillStyle = "#8D75BF";
          ctx.beginPath();
          ctx.arc(offX + (t.x + 0.5) * tile, offY + (t.y + 0.5) * tile, tile * 0.27, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        });
      }

      // Foes (with grounded 2.5D drop shadow, gentle bob, and top-left rim sheen)
      S.foes.forEach((f, idx) => {
        const bobMag = S.paused ? 0 : Math.abs(Math.sin(ts / 210 + idx));
        const fx = offX + (f.vx + 0.5) * tile;
        const baseFy = offY + (f.vy + 0.5) * tile;
        const fy = baseFy - bobMag * (tile * 0.085);

        // Grounded soft shadow on floor beneath bobbing foe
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
          const pulse = 1 + Math.sin(ts / 200 + idx) * 0.12;
          ctx.save();
          if (inGrace) {
            // Shrinking golden countdown ring shows visually when chasers wake up
            const frac = Math.max(0, Math.min(1, S.chaseGrace / CHASE_GRACE_SEC));
            ctx.strokeStyle = "rgba(223, 170, 68, 0.26)";
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(fx, fy, tile * 0.37, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = "rgba(223, 170, 68, 0.88)";
            ctx.lineWidth = 2.6;
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.arc(fx, fy, tile * 0.37, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
            ctx.stroke();
          } else {
            ctx.strokeStyle = "rgba(207, 109, 126, 0.58)";
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(fx, fy, tile * 0.36 * pulse, 0, Math.PI * 2);
            ctx.stroke();

            // Crisp white-outlined directional chevron showing next chase step (matches patrol chevrons)
            const ddx = (f.nextX ?? f.x) - f.x;
            const ddy = (f.nextY ?? f.y) - f.y;
            if (ddx !== 0 || ddy !== 0) {
              const cang = Math.atan2(ddy, ddx);
              const cOrbit = tile * 0.35;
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
          // Subtle golden pause arc while patrolling foes wait briefly after a player respawn
          const frac = Math.max(0, Math.min(1, S.foeRespawnGrace / FOE_RESPAWN_GRACE_SEC));
          ctx.save();
          ctx.strokeStyle = "rgba(223, 170, 68, 0.72)";
          ctx.lineWidth = 2.1;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.35, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac);
          ctx.stroke();
          ctx.restore();
        } else if (S.canvas.id !== "lensCanvas" && f.max > f.min) {
          // Crisp leading-edge direction chevron telegraphing the foe's next step (flips immediately at lane ends)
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
          const pOrbit = tile * 0.34;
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

        ctx.fillStyle = colors.foeCol;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * 0.28, 0, Math.PI * 2);
        ctx.fill();
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * 0.265, Math.PI * 0.9, Math.PI * 1.75);
        ctx.stroke();
        ctx.restore();
        api.drawEmoji(S.sprites.foe || "👾", fx, fy, tile * 0.44);
      });

      // Player (with grounded 2.5D shadow + gentle idle bob + hop squash/stretch)
      const hopSine = Math.sin(S.player.hop * Math.PI);
      const idleBob = S.paused ? 0 : Math.sin(ts / 340) * (tile * 0.035);
      const hopOffset = hopSine * (tile * 0.16) - idleBob;
      const basePx = offX + (S.player.vx + (S.player.bumpX || 0) + 0.5) * tile;
      const basePy = offY + (S.player.vy + (S.player.bumpY || 0) + 0.5) * tile;
      const px = basePx;
      const py = basePy - hopOffset;

      // Grounded soft shadow stays on floor and scales cleanly with hop/bob height
      const hShadowScale = Math.max(0.68, 1 - hopSine * 0.26 + (idleBob / Math.max(1, tile)) * 0.8);
      api.drawGroundShadow?.(
        basePx + 1.5,
        offY + (S.player.vy + (S.player.bumpY || 0) + 0.81) * tile,
        tile * 0.29 * hShadowScale,
        tile * 0.105 * hShadowScale,
        S.hasBackdrop || colors.isDarkFloor ? 0.36 : 0.22
      );

      // Danger pulse halo in Monster Tag when a chaser is <= 2 steps away
      if (S.mode === "chase" && (S.chaseGrace || 0) <= 0 && (S.chaseMinDist ?? 99) <= 2 && !S.finished) {
        const alertPulse = 1 + Math.sin(ts / 140) * 0.14;
        ctx.save();
        ctx.strokeStyle = "rgba(229, 72, 91, 0.55)";
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(px, py, tile * 0.44 * alertPulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Subtle Dash-ready recharge ring pulse & live in-world Dash radial cooldown arc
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
      } else if (S.canvas.id !== "lensCanvas" && (S.player.dashCooldown || 0) > 0) {
        const pct = Math.max(0, Math.min(1, 1 - S.player.dashCooldown / DASH_COOLDOWN_SEC));
        const arcR = tile * 0.375;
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

      // Brief shimmering respawn shield ring so kids feel safe right after respawning
      if ((S.player.invulnTimer || 0) > 0) {
        const shieldAlpha = Math.min(1, S.player.invulnTimer / 0.3) * (0.55 + Math.sin(ts / 65) * 0.25);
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
      if (hopSine > 0.01) {
        ctx.scale(1 - hopSine * 0.08, 1 + hopSine * 0.09);
      }

      if (S.heroImage) {
        // Soft ring so the kid's own cutout drawing stands out cleanly
        ctx.strokeStyle = colors.heroCol;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.36, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.save();
        ctx.shadowColor = "rgba(35, 34, 43, 0.16)";
        ctx.shadowBlur = 4;
        ctx.shadowOffsetY = 2;
        ctx.fillStyle = colors.heroCol;
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.32, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.92)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.32, 0, Math.PI * 2);
        ctx.stroke();
      }

      api.drawHero(0, 0, tile * 0.48, 0);
      ctx.restore();

      // Directional mini-arrow chevron previewing the exact Dash launch direction (including L-corner assist!)
      if (S.canvas.id !== "lensCanvas" && (S.player.faceX || S.player.faceY)) {
        const effDash = getEffectiveDashDir(S, api);
        const ang = Math.atan2(effDash.dy, effDash.dx);
        const orbit = tile * 0.41;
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

      // Treasure Lock flying magic unlock orb arcing from final key/pearl to Gate F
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

    drawOverlay(S, api, ctx, layout, colors, ts) {
      if (S.canvas.id === "lensCanvas") return;
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const boardW = cols * tile;
      const boardH = rows * tile;
      // Anchor top/bottom canvas pills snugly near the maze board so portrait full-screen stages
      // keep them clear of floating top HUD pills and bottom touch controls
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
          const pulse = 0.08 + Math.abs(Math.sin(ts / 190)) * 0.12;
          ctx.save();
          ctx.strokeStyle = `rgba(212, 91, 108, ${pulse.toFixed(3)})`;
          ctx.lineWidth = 10;
          ctx.strokeRect(5, 5, S.canvas.width - 10, S.canvas.height - 10);
          ctx.restore();
        }

        const barW = Math.max(120, Math.min(236, Math.max(boardW - 24, S.canvas.width * 0.46)));
        const barH = 25;
        const bx = S.canvas.width / 2 - barW / 2;
        const by = topBarY;

        ctx.save();
        ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
        ctx.shadowColor = "rgba(35, 34, 43, 0.14)";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.roundRect(bx, by, barW, barH, 12.5);
        ctx.fill();
        ctx.shadowColor = "transparent";

        ctx.fillStyle = "rgba(35, 34, 43, 0.08)";
        ctx.beginPath();
        ctx.roundRect(bx + 3, by + 3, barW - 6, barH - 6, 9.5);
        ctx.fill();

        ctx.fillStyle = barColor;
        ctx.beginPath();
        ctx.roundRect(bx + 3, by + 3, Math.max(10, (barW - 6) * pct), barH - 6, 9.5);
        ctx.fill();

        // Crisp readable center pill behind timer text so it's sharp at any fill %
        const timeText = `${rem.toFixed(1)}s`;
        const chipW = 68;
        ctx.fillStyle = "rgba(255, 255, 255, 0.94)";
        ctx.beginPath();
        ctx.roundRect(bx + barW / 2 - chipW / 2, by + 3, chipW, barH - 6, 9);
        ctx.fill();
        if (urgent) {
          ctx.strokeStyle = `rgba(229, 72, 91, ${(0.45 + Math.abs(Math.sin(ts / 160)) * 0.5).toFixed(3)})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }

        ctx.font = "700 12px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = urgent ? "#B91C2C" : "#23222B";
        ctx.fillText(`⏱ ${timeText}`, bx + barW / 2, by + barH / 2 + 0.5);

        // Separate bonus/penalty badge beside bar (or cleanly below on very narrow screens)
        if (S.rushFlash) {
          const fitsRight = bx + barW + 58 < S.canvas.width;
          const fx = fitsRight ? bx + barW + 8 : S.canvas.width / 2 - 23;
          const fy = fitsRight ? by + 2 : by + barH + 4;
          ctx.fillStyle = S.rushFlash.color;
          ctx.beginPath();
          ctx.roundRect(fx, fy, 46, barH - 4, 10);
          ctx.fill();
          ctx.fillStyle = "#FFFFFF";
          ctx.font = "700 11.5px 'DM Sans', sans-serif";
          ctx.fillText(S.rushFlash.text, fx + 23, fy + (barH - 4) / 2 + 0.5);
        }
        ctx.restore();
      }

      // 2. Treasure key progress badge (centered cleanly above board to match Chase & Rush)
      let centerTopBadgeRight = 0;
      if (S.mode === "treasure" && !S.finished) {
        const unlocked = !api.isGoalLocked();
        const customIcon = hasCustomTreasureEmoji(S) ? S.sprites.coin.trim() : null;
        const label = unlocked
          ? "🔓 Gate Unlocked!"
          : customIcon
            ? `${customIcon} ${S.coinsGot} / ${S.coinsTotal} · 🔒`
            : `🗝️ Keys ${S.coinsGot} / ${S.coinsTotal}`;
        const pillW = unlocked ? 138 : customIcon ? 116 : 118;
        const px = S.canvas.width / 2 - pillW / 2;
        const py = topBarY;
        const popScale = 1 + Math.sin((S.treasureBadgePulse || 0) * Math.PI) * 0.08;
        centerTopBadgeRight = px + pillW;
        ctx.save();
        ctx.translate(px + pillW / 2, py + 12);
        if (popScale > 1.005) ctx.scale(popScale, popScale);
        ctx.fillStyle = unlocked ? "rgba(234, 247, 238, 0.96)" : "rgba(253, 246, 228, 0.96)";
        ctx.strokeStyle = unlocked ? "rgba(75, 159, 120, 0.45)" : "rgba(229, 169, 60, 0.5)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(-pillW / 2, -12, pillW, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = unlocked ? "#266D4D" : "#7A4F07";
        ctx.font = "700 11.5px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, 0, 0.5);
        ctx.restore();
      }

      // 3. Chase live radar status badge (head start / hunting / close danger / clear path)
      if (S.mode === "chase" && !S.finished) {
        const noFoes = S.foes.length === 0;
        const inGrace = !noFoes && (S.chaseGrace || 0) > 0;
        const inDanger = !noFoes && !inGrace && (S.chaseMinDist ?? 99) <= 2;
        const label = noFoes
          ? "✨ Clear Path!"
          : inGrace
            ? `🏃 Head start ${Math.ceil(S.chaseGrace)}s`
            : inDanger
              ? "⚠️ Monster close!"
              : "👾 Monsters hunting";
        const pillW = noFoes ? 116 : inGrace ? 148 : 144;
        const px = S.canvas.width / 2 - pillW / 2;
        const py = topBarY;
        centerTopBadgeRight = px + pillW;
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
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, 24, 12);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = noFoes ? "#266D4D" : inGrace ? "#8A5B0B" : inDanger ? "#B91C2C" : "#9F3249";
        ctx.font = "700 11.5px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, px + pillW / 2, py + 12.5);
        ctx.restore();
      }

      // 3b. Live Coin Combo meter pill (shows active 2x+ streak & draining 2.5s window)
      if (!S.finished && (S.coinStreak || 0) >= 2 && (S.coinStreakTimer || 0) > 0) {
        const pct = Math.max(0, Math.min(1, S.coinStreakTimer / COIN_COMBO_WINDOW_SEC));
        const streak = S.coinStreak;
        const comboIcon = streak >= 4 ? "⚡" : streak === 3 ? "✨" : "🔥";
        const comboTint = streak >= 4 ? "#7A5FA8" : streak === 3 ? "#C7644E" : "#D98A1C";
        const pillW = 86;
        const pillH = 22;
        const desiredTopX = Math.min(S.canvas.width - pillW - 10, offX + boardW - pillW - 4);
        const rushBarRight = S.mode === "rush"
          ? S.canvas.width / 2 + Math.max(120, Math.min(236, Math.max(boardW - 24, S.canvas.width * 0.46))) / 2 + 56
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
        ctx.beginPath();
        ctx.roundRect(cxPill, cyPill, pillW, pillH, 11);
        ctx.fill();
        ctx.stroke();

        // Draining combo bar along the bottom edge of the pill
        ctx.fillStyle = comboTint;
        ctx.globalAlpha = 0.22;
        ctx.beginPath();
        ctx.roundRect(cxPill + 2, cyPill + 2, Math.max(6, (pillW - 4) * pct), pillH - 4, 9);
        ctx.fill();
        ctx.globalAlpha = 1;

        ctx.fillStyle = comboTint;
        ctx.font = "800 11.5px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(`${comboIcon} ${streak}x!`, cxPill + pillW / 2, cyPill + pillH / 2 + 0.5);
        ctx.restore();
      }

      // 4. Ready-to-start prompt (until first move, hidden while paused so stage start screen stays single)
      //    OR compact tappable Dash badge (hidden in Stage Mode when floating #actionBtn is already visible)
      S.dashPillRect = null;
      if (!S.finished && S.awaitingFirstMove && !S.paused) {
        const isRush = S.mode === "rush";
        const promptText = isRush
          ? S.canvas.width < 420
            ? "✨ Tap to start clock!"
            : "✨ Move to start the clock!"
          : S.canvas.width < 420
            ? "✨ Tap or swipe to start"
            : "✨ Move, swipe, or tap to start";
        const pillW = S.canvas.width < 420 ? 176 : isRush ? 196 : 214;
        const pillH = 24;
        const px = S.canvas.width / 2 - pillW / 2;
        const py = bottomBarY;
        const pulse = 0.92 + Math.sin(ts / 340) * 0.08;
        ctx.save();
        ctx.globalAlpha = pulse;
        ctx.fillStyle = "rgba(255, 255, 255, 0.96)";
        ctx.strokeStyle = colors.isDefaultTheme
          ? "rgba(131, 104, 174, 0.42)"
          : "rgba(35, 34, 43, 0.22)";
        ctx.lineWidth = 1.4;
        ctx.shadowColor = "rgba(86, 52, 145, 0.14)";
        ctx.shadowBlur = 8;
        ctx.beginPath();
        ctx.roundRect(px, py, pillW, pillH, 12);
        ctx.fill();
        ctx.shadowColor = "transparent";
        ctx.stroke();
        ctx.fillStyle = "#342852";
        ctx.font = "700 11.5px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(promptText, px + pillW / 2, py + pillH / 2 + 0.5);
        ctx.restore();
      } else if (!S.finished && !S.awaitingFirstMove && boardW >= 220 && !isStageActionBtnVisible()) {
        const cd = Math.max(0, S.player.dashCooldown || 0);
        const ready = cd <= 0;
        const accent = colors.isDefaultTheme ? "#7A5FA8" : colors.wallTop || "#7A5FA8";
        const pillW = 94;
        const pillH = 22;
        const dx = Math.min(S.canvas.width - pillW - 10, offX + boardW - pillW - 4);
        const dy = bottomBarY;
        S.dashPillRect = { x: dx, y: dy, w: pillW, h: pillH };
        ctx.save();
        ctx.fillStyle = ready ? accent : "rgba(255, 255, 255, 0.94)";
        ctx.strokeStyle = ready ? "rgba(35, 34, 43, 0.18)" : "rgba(131, 104, 174, 0.36)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.roundRect(dx, dy, pillW, pillH, 11);
        ctx.fill();
        ctx.stroke();

        if (!ready) {
          const fillPct = 1 - cd / DASH_COOLDOWN_SEC;
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = accent;
          ctx.beginPath();
          ctx.roundRect(dx + 2, dy + 2, Math.max(4, (pillW - 4) * fillPct), pillH - 4, 9);
          ctx.fill();
          ctx.globalAlpha = 1;
        }

        ctx.fillStyle = ready ? colors.accentInk || "#FFFFFF" : "#3E3068";
        ctx.font = "700 11px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(ready ? "⚡ Dash Ready" : `⚡ Dash ${Math.ceil(cd)}s`, dx + pillW / 2, dy + pillH / 2 + 0.5);
        ctx.restore();
      }
    }
  };

  global.SketchModes.quest = mazeMode;
  global.SketchModes.treasure = mazeMode;
  global.SketchModes.chase = mazeMode;
  global.SketchModes.rush = mazeMode;
})(window);
