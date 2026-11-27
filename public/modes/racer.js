/**
 * Sketch-to-Play Drift Racer Mode (60fps)
 * Registered on window.SketchModes.racer.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const CARDINAL_DIRS = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1]
  ];

  const COUNTDOWN_BEAT_SEC = 0.65;
  const COUNTDOWN_TOTAL_SEC = COUNTDOWN_BEAT_SEC * 3;
  const GO_BANNER_SEC = 0.7;

  function playSfx(name) {
    try {
      global.SketchSFX?.play?.(name);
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

  function bfsDistances(grid, origin) {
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
   * If start and goal are adjacent (a closed loop track), place the
   * checkpoint on the far side of the reachable loop instead.
   */
  function findCheckpointTile(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;
    const distStart = bfsDistances(grid, start);
    const distGoal = bfsDistances(grid, goal);
    const shortestLen = distStart[goal.y]?.[goal.x] ?? -1;

    // Case 1: Normal route between P and F — pick the midpoint on a true shortest path
    if (shortestLen >= 4) {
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
          // Lower error wins; break ties with non-oil tiles and wider track sections
          const score = -err * 100 + safeTile * 12 + openNeighbors * 2;
          if (!best || score > best.score) {
            best = { x, y, score };
          }
        }
      }
      if (best) return { x: best.x, y: best.y };
    }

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

  function chooseInitialHeading(S, api) {
    const dirs = [
      [1, 0, 0],
      [0, 1, Math.PI / 2],
      [-1, 0, Math.PI],
      [0, -1, -Math.PI / 2]
    ];
    let bestAng = 0;
    let bestRun = -1;
    for (const [dx, dy, ang] of dirs) {
      let run = 0;
      for (let step = 1; step <= 4; step++) {
        if (api.isWallAt(S.startPos.x + dx * step, S.startPos.y + dy * step)) break;
        run++;
      }
      if (run > bestRun) {
        bestRun = run;
        bestAng = ang;
      }
    }
    return bestAng;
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
      const initAngle = chooseInitialHeading(S, api);
      const cp = findCheckpointTile(S.playGrid, S.startPos, S.finishPos);
      const cpDistToFinish = Math.hypot(cp.x - S.finishPos.x, cp.y - S.finishPos.y);
      S.skids = [];
      S.car = {
        x: S.startPos.x + 0.5,
        y: S.startPos.y + 0.5,
        vx: 0,
        vy: 0,
        angle: initAngle,
        spinTimer: 0,
        boostTimer: 0,
        boostCooldown: 0,
        invuln: 0,
        bumpTimer: 0,
        crashSoundCd: 0,
        cpHintCd: 0,
        smokeCd: 0,
        lap: 1,
        lapsTotal: Math.max(1, Math.min(3, Number(S.physics.laps) || 1)),
        hitCheckpoint: false,
        checkpoint: cp,
        checkpointRadius: Math.min(1.28, Math.max(0.65, cpDistToFinish * 0.55)),
        // Countdown & lap timing state
        countdown: COUNTDOWN_TOTAL_SEC,
        lastBeat: 4,
        goTimer: 0,
        raceTime: 0,
        lapStartTime: 0,
        lapTimes: [],
        bestLap: null,
        lastLapFlash: 0,
        // Continuous drift tire tracking
        drifting: false,
        prevTires: null
      };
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
          : false
      };
    },

    getHeroPos(S) {
      if (!S.car) return { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
      return { x: S.car.x, y: S.car.y };
    },

    onAction() {},

    onPointerDown(S) {
      if (!S.car || S.car.countdown > 0) return;
      S.actionQueued = true;
    },

    update(S, api, dt) {
      const car = S.car;
      if (!car) return;
      const held = S.held;
      const physics = S.physics;

      // Decay drift skid marks in real time (respects pause)
      if (S.skids.length) {
        for (let i = S.skids.length - 1; i >= 0; i--) {
          S.skids[i].life -= dt;
          if (S.skids[i].life <= 0) S.skids.splice(i, 1);
        }
      }

      if (car.goTimer > 0) car.goTimer = Math.max(0, car.goTimer - dt);
      if (car.lastLapFlash > 0) car.lastLapFlash = Math.max(0, car.lastLapFlash - dt);
      if (car.bumpTimer > 0) car.bumpTimer = Math.max(0, car.bumpTimer - dt);
      if (car.crashSoundCd > 0) car.crashSoundCd = Math.max(0, car.crashSoundCd - dt);
      if (car.cpHintCd > 0) car.cpHintCd = Math.max(0, car.cpHintCd - dt);
      if (car.smokeCd > 0) car.smokeCd = Math.max(0, car.smokeCd - dt);

      // 3-2-1 Countdown before green light
      if (car.countdown > 0) {
        const beat = Math.ceil(car.countdown / COUNTDOWN_BEAT_SEC);
        if (beat < car.lastBeat && beat >= 1 && beat <= 3) {
          car.lastBeat = beat;
          playSfx("click");
        }
        car.countdown -= dt;
        // Keep race clock at 0:00 while waiting on the starting grid
        S.startTs = Date.now();
        S.elapsed = 0;
        S.actionQueued = false;

        if (car.countdown <= 0) {
          car.countdown = 0;
          car.goTimer = GO_BANNER_SEC;
          playSfx("boost");
          // Reward holding throttle at green light with a tiny launch puff
          if (held.up) {
            api.burst(
              car.x - Math.cos(car.angle) * 0.28,
              car.y - Math.sin(car.angle) * 0.28,
              "#4B9F78"
            );
          }
        }
        return;
      }

      // Active race timing
      car.raceTime += dt;

      if (car.invuln > 0) car.invuln = Math.max(0, car.invuln - dt);
      if (car.boostCooldown > 0) car.boostCooldown = Math.max(0, car.boostCooldown - dt);
      if (car.boostTimer > 0) car.boostTimer = Math.max(0, car.boostTimer - dt);

      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      const rx = -fy;
      const ry = fx;

      if (S.actionQueued && car.boostCooldown <= 0 && car.spinTimer <= 0) {
        car.boostTimer = 0.9;
        car.boostCooldown = 2.6;
        playSfx("boost");
        api.addPopup(car.x, car.y - 0.35, "TURBO!", "#E5A93C");
        api.burst(car.x - fx * 0.25, car.y - fy * 0.25, "#E5A93C");
        // Give a crisp speed surge only if already throttling/moving forward (never forces throttle on)
        const curFwd = car.vx * fx + car.vy * fy;
        if ((held.up || curFwd > 1.0) && !held.down) {
          const boostMax = 7.8 * physics.speed;
          const boostedFwd = Math.min(boostMax, curFwd + 1.5);
          const curSide = car.vx * rx + car.vy * ry;
          car.vx = fx * boostedFwd + rx * curSide;
          car.vy = fy * boostedFwd + ry * curSide;
        }
        api.emitHud();
      }
      S.actionQueued = false;

      let isDrifting = false;

      if (car.spinTimer > 0) {
        car.spinTimer = Math.max(0, car.spinTimer - dt);
        car.angle += 14 * dt;
        car.vx *= Math.pow(0.15, dt);
        car.vy *= Math.pow(0.15, dt);
        if (Math.hypot(car.vx, car.vy) > 0.7) {
          isDrifting = true;
        }
      } else {
        const steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
        const curSpd = Math.hypot(car.vx, car.vy);
        const steerRate = (3.4 + Math.min(1.5, curSpd * 0.4)) * (0.85 + 0.15 * physics.drift);
        car.angle += steer * steerRate * dt;

        // Strict throttle: only Up/Down control gas/brake — held.action NEVER forces gas on
        const gas = (held.up ? 1 : 0) - (held.down ? 0.65 : 0);
        const nfx = Math.cos(car.angle);
        const nfy = Math.sin(car.angle);
        const nrx = -nfy;
        const nry = nfx;

        const accel = (car.boostTimer > 0 ? 18 : 11.5) * physics.speed;
        car.vx += nfx * gas * accel * dt;
        car.vy += nfy * gas * accel * dt;

        // Lateral drift damping: keeps nose grip while allowing smooth slides
        const forwardVel = car.vx * nfx + car.vy * nfy;
        const sideVel = car.vx * nrx + car.vy * nry;
        const grip = Math.pow(0.06 / Math.max(0.5, physics.drift), dt);
        const dampedSide = sideVel * grip;

        if (Math.abs(sideVel) > 0.85 && curSpd > 1.7) {
          isDrifting = true;
        }

        car.vx = nfx * forwardVel + nrx * dampedSide;
        car.vy = nfy * forwardVel + nry * dampedSide;

        const maxSpd = (car.boostTimer > 0 ? 7.8 : 5.1) * physics.speed;
        const spd = Math.hypot(car.vx, car.vy);
        if (spd > maxSpd) {
          car.vx = (car.vx / spd) * maxSpd;
          car.vy = (car.vy / spd) * maxSpd;
        }
        const drag = Math.pow(gas === 0 ? 0.18 : 0.65, dt);
        car.vx *= drag;
        car.vy *= drag;
      }

      // Record dual rear-tire skid ribbons while drifting
      if (isDrifting) {
        const tires = getRearTirePositions(car);
        if (car.prevTires) {
          const dLeft = Math.hypot(tires.lx - car.prevTires.lx, tires.ly - car.prevTires.ly);
          if (dLeft > 0.02 && dLeft < 0.8) {
            const maxLife = 2.4;
            const hot = car.boostTimer > 0;
            S.skids.push(
              {
                x1: car.prevTires.lx,
                y1: car.prevTires.ly,
                x2: tires.lx,
                y2: tires.ly,
                life: maxLife,
                maxLife,
                hot
              },
              {
                x1: car.prevTires.rx,
                y1: car.prevTires.ry,
                x2: tires.rx,
                y2: tires.ry,
                life: maxLife,
                maxLife,
                hot
              }
            );
            if (S.skids.length > 220) S.skids.splice(0, S.skids.length - 220);
          }
        }
        car.prevTires = tires;
        car.drifting = true;
        if (car.smokeCd <= 0) {
          car.smokeCd = 0.09;
          const layout = api.getLayout();
          S.particles.push({
            x: layout.offX + ((tires.lx + tires.rx) * 0.5) * layout.tile,
            y: layout.offY + ((tires.ly + tires.ry) * 0.5) * layout.tile,
            vx: (Math.random() - 0.5) * 0.7,
            vy: (Math.random() - 0.5) * 0.7,
            life: 14,
            color: car.boostTimer > 0 ? "#F4A261" : "rgba(225, 228, 240, 0.75)"
          });
        }
      } else {
        car.drifting = false;
        car.prevTires = null;
      }

      if (car.boostTimer > 0) {
        const layout = api.getLayout();
        const bfx = Math.cos(car.angle);
        const bfy = Math.sin(car.angle);
        const brx = -bfy;
        const bry = bfx;
        const exX = layout.offX + (car.x - bfx * 0.34) * layout.tile;
        const exY = layout.offY + (car.y - bfy * 0.34) * layout.tile;
        for (let i = 0; i < 2; i++) {
          const spread = (Math.random() - 0.5) * 0.9;
          const speed = 1.1 + Math.random() * 1.4;
          S.particles.push({
            x: exX + brx * spread * 6,
            y: exY + bry * spread * 6,
            vx: -bfx * speed + brx * spread,
            vy: -bfy * speed + bry * spread,
            life: 11 + Math.floor(Math.random() * 5),
            color: i === 0 ? "#FFD166" : "#F48C42"
          });
        }
      }

      // Movement & wall crash detection
      const r = 0.28;
      let crashImpact = 0;

      const nx = car.x + car.vx * dt;
      if (!api.rectHitsWall(nx, car.y, r, r)) {
        car.x = nx;
      } else {
        crashImpact = Math.max(crashImpact, Math.abs(car.vx));
        car.vx = -car.vx * 0.45;
      }

      const ny = car.y + car.vy * dt;
      if (!api.rectHitsWall(car.x, ny, r, r)) {
        car.y = ny;
      } else {
        crashImpact = Math.max(crashImpact, Math.abs(car.vy));
        car.vy = -car.vy * 0.45;
      }

      if (crashImpact > 1.4 && car.crashSoundCd <= 0) {
        const shakeAmt = Math.min(10, Math.max(3, Math.round(crashImpact * 1.45)));
        api.shake?.(shakeAmt);
        car.bumpTimer = 0.14;
        car.crashSoundCd = 0.28;
        api.burst(car.x, car.y, "#F4A261");
        if (crashImpact > 2.3) {
          playSfx("hurt");
          api.flash?.("rgba(222, 107, 125, 0.18)");
        }
        if (crashImpact > 3.5) {
          api.addPopup(car.x, car.y - 0.35, "BONK!", "#F4A261");
        }
      }

      // Tile interactions: Nitro pads & Oil slicks
      const tx = Math.floor(car.x);
      const ty = Math.floor(car.y);
      const tileCh = S.playGrid[ty]?.[tx];
      if (tileCh === "o") {
        S.playGrid[ty][tx] = ".";
        S.coinsGot++;
        car.boostTimer = 1.5;
        playSfx("boost");
        api.burst(car.x, car.y, "#E5A93C");
        api.addPopup(car.x, car.y - 0.35, "NITRO!", "#E5A93C");
        // Smoothly amplify current velocity along heading if moving forward
        const nfx = Math.cos(car.angle);
        const nfy = Math.sin(car.angle);
        const curFwd = car.vx * nfx + car.vy * nfy;
        if (curFwd > 0.6 && !held.down) {
          const boostMax = 7.8 * physics.speed;
          const boosted = Math.min(boostMax, curFwd + 1.4);
          car.vx += nfx * (boosted - curFwd);
          car.vy += nfy * (boosted - curFwd);
        }
        api.emitHud();
      } else if (tileCh === "x" && car.invuln <= 0) {
        car.spinTimer = 0.45;
        car.invuln = 1.4;
        car.bumpTimer = 0.22;
        playSfx("hurt");
        api.shake?.(9);
        api.flash?.("rgba(222, 107, 125, 0.28)");
        api.addPopup(car.x, car.y - 0.35, "SPINOUT!", "#DE6B7D");
        api.triggerDeath(false);
      }

      // Lap checkpoint check (BFS halfway tile)
      if (
        !car.hitCheckpoint &&
        Math.hypot(car.x - (car.checkpoint.x + 0.5), car.y - (car.checkpoint.y + 0.5)) <
          car.checkpointRadius
      ) {
        car.hitCheckpoint = true;
        if (car.lapsTotal > 1) {
          playSfx("coin");
          api.burst(car.checkpoint.x + 0.5, car.checkpoint.y + 0.5, "#4B9F78");
          api.addPopup(car.x, car.y - 0.4, "CHECKPOINT!", "#4B9F78");
        }
      }

      // Finish line / Lap completion
      if (Math.hypot(car.x - (S.finishPos.x + 0.5), car.y - (S.finishPos.y + 0.5)) < 0.62) {
        if (car.lapsTotal <= 1 || car.hitCheckpoint) {
          const lapSec = Math.max(0.1, car.raceTime - car.lapStartTime);
          const isNewBest = car.bestLap === null || lapSec < car.bestLap;
          car.lapTimes.push(lapSec);
          if (isNewBest) car.bestLap = lapSec;
          car.lapStartTime = car.raceTime;
          car.lastLapFlash = 2.0;

          if (car.lap < car.lapsTotal) {
            car.lap++;
            car.hitCheckpoint = false;
            // Restore nitro pads for next lap
            for (let y = 0; y < S.sourceGrid.length; y++) {
              for (let x = 0; x < S.sourceGrid[0].length; x++) {
                if (S.sourceGrid[y][x] === "o") S.playGrid[y][x] = "o";
              }
            }
            playSfx("coin");
            api.burst(car.x, car.y, "#4B9F78");
            api.addPopup(
              car.x,
              car.y - 0.35,
              `LAP ${car.lap}/${car.lapsTotal} · ${formatLapTime(lapSec)}`,
              "#4B9F78"
            );
            api.emitHud();
          } else {
            playSfx("win");
            api.burst(car.x, car.y, "#4B9F78");
            api.addPopup(car.x, car.y - 0.35, `FINISH ${formatLapTime(car.raceTime)}`, "#4B9F78");
            api.triggerWin();
          }
        } else if (car.cpHintCd <= 0) {
          car.cpHintCd = 1.6;
          api.addPopup(S.finishPos.x + 0.5, S.finishPos.y - 0.1, "HIT CHECKPOINT!", "#E5A93C");
        }
      }
    },

    drawBackground(S, api, ctx, layout) {
      if (!S.playGrid.length || !S.playGrid[0]) return;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const { tile, offX, offY } = layout;

      // Asphalt surface
      ctx.fillStyle = "#353744";
      ctx.fillRect(offX, offY, cols * tile, rows * tile);

      // Subtle alternating road texture & lane grid
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (S.playGrid[y][x] !== "#") {
            const px = offX + x * tile;
            const py = offY + y * tile;
            if ((x + y) % 2 === 0) {
              ctx.fillStyle = "rgba(255, 255, 255, 0.025)";
              ctx.fillRect(px, py, tile, tile);
            }
            ctx.strokeStyle = "rgba(255, 255, 255, 0.06)";
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
          }
        }
      }
    },

    drawUnderTiles(S, api, ctx, layout, colors, ts = performance.now()) {
      if (!S.playGrid.length || !S.playGrid[0]) return;
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const car = S.car;

      // 1. Start grid bracket under P
      if (S.startPos) {
        const sx = offX + S.startPos.x * tile;
        const sy = offY + S.startPos.y * tile;
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
        ctx.lineWidth = Math.max(1.5, tile * 0.06);
        ctx.strokeRect(sx + tile * 0.14, sy + tile * 0.14, tile * 0.72, tile * 0.72);
        ctx.restore();
      }

      // 2. Checkered finish strip under F
      if (S.finishPos) {
        const fx = offX + S.finishPos.x * tile;
        const fy = offY + S.finishPos.y * tile;
        const sq = tile / 4;
        ctx.save();
        ctx.globalAlpha = 0.32;
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? "#FFFFFF" : "#15161E";
            ctx.fillRect(fx + c * sq, fy + r * sq, sq, sq);
          }
        }
        ctx.restore();
      }

      // 3. Glowing animated boost pads (and dim recharge pads for spent ones)
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const isActivePad = S.playGrid[y][x] === "o";
          const isSpentPad = !isActivePad && S.sourceGrid[y]?.[x] === "o";
          if (!isActivePad && !isSpentPad) continue;

          const px = offX + x * tile;
          const py = offY + y * tile;
          const cx = px + tile * 0.5;
          const cy = py + tile * 0.5;

          if (isSpentPad) {
            ctx.save();
            ctx.strokeStyle = "rgba(229, 169, 60, 0.22)";
            ctx.setLineDash([3, 3]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(px + tile * 0.12, py + tile * 0.18, tile * 0.76, tile * 0.64, 5);
            ctx.stroke();
            ctx.restore();
            continue;
          }

          const pulse = 0.5 + 0.5 * Math.sin(ts / 210 + x * 0.9 + y * 0.6);

          // Outer neon radial glow
          ctx.save();
          const glow = ctx.createRadialGradient(cx, cy, tile * 0.08, cx, cy, tile * 0.64);
          glow.addColorStop(0, `rgba(255, 204, 77, ${0.42 + pulse * 0.2})`);
          glow.addColorStop(0.55, `rgba(244, 162, 97, ${0.18 + pulse * 0.12})`);
          glow.addColorStop(1, "rgba(244, 162, 97, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, cy, tile * 0.64, 0, Math.PI * 2);
          ctx.fill();

          // Glowing pad plate
          const padX = px + tile * 0.1;
          const padY = py + tile * 0.16;
          const padW = tile * 0.8;
          const padH = tile * 0.68;
          ctx.fillStyle = "rgba(38, 30, 20, 0.8)";
          ctx.strokeStyle = `rgba(255, 210, 80, ${0.72 + pulse * 0.28})`;
          ctx.lineWidth = Math.max(1.8, tile * 0.06);
          ctx.beginPath();
          ctx.roundRect(padX, padY, padW, padH, Math.max(4, tile * 0.14));
          ctx.fill();
          ctx.stroke();

          // Animated triple boost chevrons scrolling across pad
          const phase = (ts / 450) % 1;
          ctx.lineWidth = Math.max(1.8, tile * 0.07);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (let i = -1; i <= 1; i++) {
            const offset = ((i + phase * 1.5 + 1.5) % 3) - 1.5;
            const chX = cx + offset * tile * 0.2;
            const alpha = Math.max(0.15, 1 - Math.abs(offset) * 0.55);
            ctx.strokeStyle = `rgba(255, 232, 128, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(chX - tile * 0.08, cy - tile * 0.16);
            ctx.lineTo(chX + tile * 0.07, cy);
            ctx.lineTo(chX - tile * 0.08, cy + tile * 0.16);
            ctx.stroke();
          }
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
          ctx.strokeStyle = s.hot
            ? `rgba(244, 140, 65, ${frac * 0.55})`
            : `rgba(14, 14, 20, ${frac * 0.52})`;
          ctx.beginPath();
          ctx.moveTo(offX + s.x1 * tile, offY + s.y1 * tile);
          ctx.lineTo(offX + s.x2 * tile, offY + s.y2 * tile);
          ctx.stroke();
        }
        ctx.restore();
      }

      // 5. Lap checkpoint ring (BFS halfway marker)
      if (car && car.lapsTotal > 1) {
        const cpx = offX + (car.checkpoint.x + 0.5) * tile;
        const cpy = offY + (car.checkpoint.y + 0.5) * tile;
        const pulse = 1 + Math.sin(ts / 260) * 0.08;
        ctx.save();
        ctx.fillStyle = car.hitCheckpoint
          ? "rgba(75, 159, 120, 0.18)"
          : "rgba(96, 196, 255, 0.16)";
        ctx.beginPath();
        ctx.arc(cpx, cpy, tile * 0.44 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = car.hitCheckpoint ? colors.sageCol : "#6CE0FF";
        ctx.lineWidth = Math.max(2, tile * 0.065);
        ctx.setLineDash(car.hitCheckpoint ? [] : [5, 4]);
        ctx.beginPath();
        ctx.arc(cpx, cpy, tile * 0.44 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = car.hitCheckpoint ? "#9CF3C8" : "#D6F5FF";
        ctx.font = `800 ${Math.max(9, Math.round(tile * 0.25))}px 'DM Sans', sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(car.hitCheckpoint ? "✓ CP" : "CP", cpx, cpy);
        ctx.restore();
      }
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile) {
      if (ch !== "x") return false;
      ctx.save();
      ctx.fillStyle = "rgba(18, 18, 26, 0.88)";
      ctx.beginPath();
      ctx.ellipse(px + tile / 2, py + tile / 2, tile * 0.36, tile * 0.25, 0.25, 0, Math.PI * 2);
      ctx.fill();
      // Subtle iridescent oil sheen ring
      ctx.strokeStyle = "rgba(148, 124, 210, 0.42)";
      ctx.lineWidth = Math.max(1.2, tile * 0.045);
      ctx.beginPath();
      ctx.ellipse(
        px + tile * 0.48,
        py + tile * 0.48,
        tile * 0.24,
        tile * 0.14,
        0.25,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
      api.drawEmoji(S.sprites.foe || "🛢️", px + tile / 2, py + tile / 2, tile * 0.44);
      return true;
    },

    drawActors(S, api, ctx, layout, colors, ts = performance.now()) {
      const car = S.car;
      if (!car) return;
      const { tile, offX, offY } = layout;

      // Subtle local jolt on wall crash (complements canvas api.shake)
      let joltX = 0;
      let joltY = 0;
      if (car.bumpTimer > 0) {
        const mag = (car.bumpTimer / 0.14) * Math.max(2, tile * 0.08);
        joltX = Math.sin(ts * 0.09) * mag;
        joltY = Math.cos(ts * 0.11) * mag;
      }

      const cx = offX + car.x * tile + joltX;
      const cy = offY + car.y * tile + joltY;

      // Ground shadow, directional headlight cone, boost exhaust flame & sleek under-glow
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(car.angle);

      // Soft ground shadow
      ctx.fillStyle = "rgba(12, 12, 18, 0.38)";
      ctx.beginPath();
      ctx.ellipse(0, tile * 0.05, tile * 0.36, tile * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Forward headlight beam so heading is unmistakable for any emoji or doodle
      const beamGrad = ctx.createLinearGradient(tile * 0.22, 0, tile * 0.92, 0);
      beamGrad.addColorStop(0, "rgba(255, 246, 196, 0.38)");
      beamGrad.addColorStop(1, "rgba(255, 246, 196, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(tile * 0.2, -tile * 0.12);
      ctx.lineTo(tile * 0.92, -tile * 0.34);
      ctx.lineTo(tile * 0.92, tile * 0.34);
      ctx.lineTo(tile * 0.2, tile * 0.12);
      ctx.closePath();
      ctx.fill();

      // Turbo flame plume behind car
      if (car.boostTimer > 0) {
        const flicker = 0.85 + Math.sin(ts * 0.06) * 0.25;
        ctx.fillStyle = "rgba(255, 168, 52, 0.85)";
        ctx.beginPath();
        ctx.moveTo(-tile * 0.26, -tile * 0.14);
        ctx.lineTo(-tile * (0.68 * flicker), 0);
        ctx.lineTo(-tile * 0.26, tile * 0.14);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "rgba(255, 244, 170, 0.92)";
        ctx.beginPath();
        ctx.moveTo(-tile * 0.26, -tile * 0.07);
        ctx.lineTo(-tile * (0.48 * flicker), 0);
        ctx.lineTo(-tile * 0.26, tile * 0.07);
        ctx.closePath();
        ctx.fill();
      }

      // Colored chassis badge / aura behind hero sprite
      ctx.fillStyle = car.boostTimer > 0 ? "rgba(244, 162, 97, 0.42)" : "rgba(59, 163, 199, 0.3)";
      ctx.strokeStyle = car.boostTimer > 0 ? "#FFC857" : colors.heroCol;
      ctx.lineWidth = Math.max(1.5, tile * 0.055);
      ctx.beginPath();
      ctx.ellipse(0, 0, tile * 0.34, tile * 0.24, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Tiny forward nose chevron at front of chassis
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.moveTo(tile * 0.37, 0);
      ctx.lineTo(tile * 0.26, -tile * 0.08);
      ctx.lineTo(tile * 0.26, tile * 0.08);
      ctx.closePath();
      ctx.fill();

      ctx.restore();

      // Draw Gemini's chosen sprite or kid's cutout doodle via api.drawHero rotated to car heading
      const blinkAlpha =
        car.invuln > 0 && Math.floor(car.invuln * 12) % 2 === 0 ? 0.58 : 1;
      ctx.save();
      ctx.globalAlpha = blinkAlpha;
      api.drawHero(cx, cy, tile * 0.68, car.angle);
      ctx.restore();

      // On-canvas Race Telemetry HUD (lap counter, live lap timer, best lap, turbo status)
      drawRacerHud(S, ctx, layout, ts);

      // 3-2-1-GO! Countdown overlay
      if (car.countdown > 0 || car.goTimer > 0) {
        drawCountdownOverlay(car, ctx, S.canvas);
      }
    }
  };

  function drawRacerHud(S, ctx, layout, ts) {
    const car = S.car;
    const cw = S.canvas.width;
    const compact = cw < 460;
    const pad = 8;
    const curLapSec = Math.max(0, car.raceTime - car.lapStartTime);

    ctx.save();

    // Top-left: Lap & Lap Timer pill
    const fontSize = compact ? 11 : 13;
    ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
    const lapLabel = `LAP ${car.lap}/${car.lapsTotal}`;
    const timeLabel = formatLapTime(curLapSec);
    const bestLabel = car.bestLap !== null ? `  ★ ${formatLapTime(car.bestLap)}` : "";
    const leftText = `${lapLabel}  ·  ${timeLabel}${bestLabel}`;
    const leftW = Math.ceil(ctx.measureText(leftText).width) + 20;
    const pillH = compact ? 24 : 28;

    ctx.fillStyle =
      car.lastLapFlash > 0 && Math.floor(ts / 160) % 2 === 0
        ? "rgba(44, 122, 88, 0.9)"
        : "rgba(22, 23, 34, 0.82)";
    ctx.strokeStyle =
      car.lastLapFlash > 0 ? "rgba(122, 234, 178, 0.8)" : "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, leftW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#F7F8FC";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(leftText, pad + 10, pad + pillH / 2 + 0.5);

    // Top-right: Turbo readiness pill
    let turboText = "⚡ TURBO READY";
    let turboColor = "#FFD166";
    let fillFrac = 1;
    if (car.boostTimer > 0) {
      turboText = "⚡ BOOST!";
      turboColor = "#FF9F43";
      fillFrac = Math.min(1, car.boostTimer / 1.5);
    } else if (car.boostCooldown > 0) {
      turboText = `⚡ ${car.boostCooldown.toFixed(1)}s`;
      turboColor = "#B8BED4";
      fillFrac = Math.max(0, 1 - car.boostCooldown / 2.6);
    }
    if (compact && turboText === "⚡ TURBO READY") turboText = "⚡ READY";

    const rightW = Math.ceil(ctx.measureText(turboText).width) + 20;
    const rx = cw - pad - rightW;

    ctx.fillStyle = "rgba(22, 23, 34, 0.82)";
    ctx.strokeStyle =
      car.boostCooldown <= 0 || car.boostTimer > 0
        ? "rgba(255, 209, 102, 0.65)"
        : "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(rx, pad, rightW, pillH, pillH / 2);
    ctx.fill();

    // Subtle recharge progress bar along bottom edge of turbo pill
    if (fillFrac > 0 && fillFrac < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rx, pad, rightW, pillH, pillH / 2);
      ctx.clip();
      ctx.fillStyle = car.boostTimer > 0 ? "rgba(255, 159, 67, 0.35)" : "rgba(255, 209, 102, 0.2)";
      ctx.fillRect(rx, pad, rightW * fillFrac, pillH);
      ctx.restore();
    }
    ctx.stroke();

    ctx.fillStyle = turboColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(turboText, rx + rightW / 2, pad + pillH / 2 + 0.5);

    ctx.restore();
  }

  function drawCountdownOverlay(car, ctx, canvas) {
    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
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
    const lightR = Math.max(7, Math.min(12, canvas.width * 0.02));
    const spacing = lightR * 2.8;
    const barW = spacing * 3 + lightR * 1.4;
    const barH = lightR * 3.1;
    const barY = cy - lightR * 5.8;

    ctx.fillStyle = "rgba(20, 21, 30, 0.88)";
    ctx.strokeStyle = "rgba(255, 255, 255, 0.24)";
    ctx.lineWidth = 2;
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

    // Big animated countdown text
    const label = isGo ? "GO!" : String(beat);
    const baseFont = Math.max(36, Math.min(68, Math.round(canvas.width * 0.11)));
    ctx.translate(cx, cy + 4);
    ctx.scale(scale, scale);
    ctx.font = `900 ${baseFont}px 'DM Sans', sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineWidth = Math.max(5, baseFont * 0.13);
    ctx.strokeStyle = "rgba(20, 21, 30, 0.92)";
    ctx.strokeText(label, 0, 0);
    ctx.fillStyle = isGo ? "#5DF29B" : beat === 1 ? "#FFD166" : "#FFFFFF";
    ctx.fillText(label, 0, 0);

    ctx.restore();
  }
})(window);
