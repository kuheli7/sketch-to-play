/**
 * Sketch-to-Play Drift Racer Mode (60fps)
 * Registered on window.SketchModes.racer.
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
    "🚐", "🛻", "🚚", "🚛", "🚜", "🚲", "🛵", "🏍️", "🏍", "🚂",
    "🚄", "🚅", "🚆", "🚤", "🚢"
  ]);

  const COUNTDOWN_BEAT_SEC = 0.52;
  const COUNTDOWN_TOTAL_SEC = COUNTDOWN_BEAT_SEC * 3;
  const GO_BANNER_SEC = 0.72;
  const DRIFT_CHARGE_SEC = 0.55;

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

  function isLeftFacingVehicle(emoji) {
    if (!emoji || typeof emoji !== "string") return false;
    return LEFT_FACING_VEHICLES.has(emoji) || LEFT_FACING_VEHICLES.has(emoji.replace(/\uFE0F/g, ""));
  }

  function smartPopup(api, gx, gy, text, color) {
    // Avoid floating into the top border / top HUD pills when car is in row 1
    const yOff = gy < 1.9 ? 0.58 : -0.38;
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

    // Walk up to 3 tiles down the BFS gradient so corners anticipate smoothly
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
          // Prefer non-oil, wider cells when multiple shortest steps exist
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
  function findCheckpointTile(grid, start, goal, distStartIn, distGoalIn) {
    const rows = grid.length;
    const cols = grid[0].length;
    const distStart = distStartIn || bfsDistances(grid, start);
    const distGoal = distGoalIn || bfsDistances(grid, goal);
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

  function chooseInitialHeading(S, api, distGoal) {
    let bestAng = 0;
    let bestScore = -1e9;
    const rows = S.playGrid.length;
    const cols = S.playGrid[0]?.length || 0;
    const d0 = distGoal?.[S.startPos.y]?.[S.startPos.x] ?? -1;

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
      const dn = distGoal?.[ny]?.[nx] ?? -1;
      // Strongly prefer long open straightaways + visible boost pads; avoid dead-end 1-tile stubs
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
   * - Racing kerbs along road edges that touch walls
   * - Centerline corridor markings
   * - Optimal directional flow angle for each nitro boost pad
   */
  function buildTrackMeta(grid, distGoal, distCp, lapsTotal) {
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    const isWall = (x, y) => y < 0 || y >= rows || x < 0 || x >= cols || grid[y][x] === "#";
    const kerbs = [];
    const cornerKerbs = [];
    const centerlines = [];
    const padDirs = Object.create(null);

    const flowDist = lapsTotal > 1 && distCp ? distCp : distGoal;

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y][x] === "#") continue;

        const wTop = isWall(x, y - 1);
        const wBot = isWall(x, y + 1);
        const wLeft = isWall(x - 1, y);
        const wRight = isWall(x + 1, y);

        if (wTop) kerbs.push({ x, y, side: 0 });
        if (wRight) kerbs.push({ x, y, side: 1 });
        if (wBot) kerbs.push({ x, y, side: 2 });
        if (wLeft) kerbs.push({ x, y, side: 3 });

        // Outer-corner kerb caps where a diagonal wall pokes into an open turn
        if (!wTop && !wLeft && isWall(x - 1, y - 1)) cornerKerbs.push({ x, y, corner: 0 });
        if (!wTop && !wRight && isWall(x + 1, y - 1)) cornerKerbs.push({ x, y, corner: 1 });
        if (!wBot && !wRight && isWall(x + 1, y + 1)) cornerKerbs.push({ x, y, corner: 2 });
        if (!wBot && !wLeft && isWall(x - 1, y + 1)) cornerKerbs.push({ x, y, corner: 3 });

        // Painted centerline dash on 1-tile straightaways
        if (wTop && wBot && !wLeft && !wRight) {
          centerlines.push({ x, y, horiz: true });
        } else if (wLeft && wRight && !wTop && !wBot) {
          centerlines.push({ x, y, horiz: false });
        }

        if (grid[y][x] === "o") {
          let chosenAng = 0;
          const curD = flowDist?.[y]?.[x] ?? -1;
          let bestStepScore = -1e9;
          for (const [dx, dy, ang] of CARDINAL_DIRS) {
            if (isWall(x + dx, y + dy)) continue;
            let s = 0;
            // Prefer moving along an open corridor axis
            if (dx !== 0 && !isWall(x - dx, y)) s += 8;
            if (dy !== 0 && !isWall(x, y - dy)) s += 8;
            // Align with BFS flow toward checkpoint/finish
            const nd = flowDist?.[y + dy]?.[x + dx] ?? -1;
            if (curD >= 0 && nd >= 0) {
              if (nd < curD) s += 12;
              else if (nd > curD) s -= 4;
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

    return { kerbs, cornerKerbs, centerlines, padDirs, distGoal, distCp };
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
      const cp = findCheckpointTile(S.playGrid, S.startPos, S.finishPos, distStart, distGoal);
      const distCp = bfsDistances(S.playGrid, cp);
      const initAngle = chooseInitialHeading(S, api, distGoal);

      const cpDistToFinish = Math.hypot(cp.x - S.finishPos.x, cp.y - S.finishPos.y);
      const cpDistToStart = Math.hypot(cp.x - S.startPos.x, cp.y - S.startPos.y);
      const maxSafeFromStart = cpDistToStart > 0.8 ? cpDistToStart * 0.72 : 0.65;
      const checkpointRadius = Math.min(
        1.28,
        maxSafeFromStart,
        Math.max(0.62, cpDistToFinish * 0.55)
      );

      const trackMeta = buildTrackMeta(S.playGrid, distGoal, distCp, lapsTotal);
      const initTarget = lapsTotal > 1 ? cp : S.finishPos;
      const initField = lapsTotal > 1 ? distCp : distGoal;
      const initWaypointAngle = computeBfsTargetAngle(
        S.playGrid,
        initField,
        S.startPos.x + 0.5,
        S.startPos.y + 0.5,
        initTarget
      );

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
        invuln: 0,
        bumpTimer: 0,
        crashSoundCd: 0,
        cpHintCd: 0,
        smokeCd: 0,
        revSmokeCd: 0,
        revving: false,
        braking: false,
        reversing: false,
        lap: 1,
        lapsTotal,
        hitCheckpoint: false,
        checkpoint: cp,
        checkpointRadius,
        nitroHits: 0,
        collectedPads: new Set(),
        // Countdown & lap timing state
        countdown: COUNTDOWN_TOTAL_SEC,
        lastBeat: 4,
        goTimer: 0,
        raceTime: 0,
        lapStartTime: 0,
        lapTimes: [],
        bestLap: null,
        lastLapFlash: 0,
        // Continuous drift tire tracking & Mario-Kart mini-turbo charge
        drifting: false,
        driftCharge: 0,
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
      if (car.bumpTimer > 0) car.bumpTimer = Math.max(0, car.bumpTimer - dt);
      if (car.crashSoundCd > 0) car.crashSoundCd = Math.max(0, car.crashSoundCd - dt);
      if (car.cpHintCd > 0) car.cpHintCd = Math.max(0, car.cpHintCd - dt);
      if (car.smokeCd > 0) car.smokeCd = Math.max(0, car.smokeCd - dt);
      if (car.revSmokeCd > 0) car.revSmokeCd = Math.max(0, car.revSmokeCd - dt);

      const speedScale = Math.max(0.55, Math.min(1.85, Number(physics.speed) || 1));
      const driftScale = Math.max(0.4, Math.min(2.0, Number(physics.drift) || 1));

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

        // Tactile engine rev feedback when player holds throttle on the starting grid
        car.revving = Boolean(held.up && !held.down);
        car.braking = Boolean(held.down);
        car.reversing = false;
        if (car.revving && car.revSmokeCd <= 0) {
          car.revSmokeCd = 0.09;
          const layout = api.getLayout();
          const rfx = Math.cos(car.angle);
          const rfy = Math.sin(car.angle);
          S.particles.push({
            x: layout.offX + (car.x - rfx * 0.34) * layout.tile,
            y: layout.offY + (car.y - rfy * 0.34) * layout.tile,
            vx: -rfx * (0.9 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.6,
            vy: -rfy * (0.9 + Math.random() * 0.8) + (Math.random() - 0.5) * 0.6,
            life: 11,
            color: car.countdown < COUNTDOWN_BEAT_SEC ? "#FFD166" : "rgba(235, 238, 248, 0.72)"
          });
        }

        if (car.countdown <= 0) {
          car.countdown = 0;
          car.revving = false;
          car.goTimer = GO_BANNER_SEC;
          playSfx("boost");
          // Reward holding throttle at green light with a Rocket Start!
          if (held.up && !held.down) {
            const fx0 = Math.cos(car.angle);
            const fy0 = Math.sin(car.angle);
            car.boostTimer = 0.65;
            car.vx = fx0 * (1.8 * speedScale);
            car.vy = fy0 * (1.8 * speedScale);
            spawnRing(car, car.x, car.y, "#5DF29B", 1.05, 0.42);
            api.burst(car.x - fx0 * 0.28, car.y - fy0 * 0.28, "#5DF29B");
            smartPopup(api, car.x, car.y, "ROCKET START!", "#059669");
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
      if (car.boostCooldown > 0) car.boostCooldown = Math.max(0, car.boostCooldown - dt);
      if (car.boostTimer > 0) car.boostTimer = Math.max(0, car.boostTimer - dt);

      const fx = Math.cos(car.angle);
      const fy = Math.sin(car.angle);
      const rx = -fy;
      const ry = fx;
      const boostMax = 7.8 * speedScale;

      if (S.actionQueued && car.boostCooldown <= 0 && car.spinTimer <= 0) {
        car.boostTimer = 0.9;
        car.boostCooldown = 2.6;
        playSfx("boost");
        spawnRing(car, car.x, car.y, "#FFD166", 0.92, 0.36);
        smartPopup(api, car.x, car.y, "TURBO!", "#D97706");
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

      if (car.spinTimer > 0) {
        car.spinTimer = Math.max(0, car.spinTimer - dt);
        car.driftCharge = 0;
        car.braking = false;
        car.reversing = false;
        car.angle += 14 * dt;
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

        const accel = (car.boostTimer > 0 ? 18 : 11.5) * speedScale;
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

        let nextFwd = forwardVel;
        if (Math.abs(sideVel) > 0.8 && curSpd > 1.65) {
          isDrifting = true;
          car.driftCharge = Math.min(1, car.driftCharge + dt / DRIFT_CHARGE_SEC);
        } else {
          // Release a charged Drift Mini-Turbo when straightening out while moving forward!
          if (car.driftCharge >= 1 && forwardVel > 1.2 && !held.down) {
            car.boostTimer = Math.max(car.boostTimer, 0.58);
            nextFwd = Math.min(boostMax, forwardVel + 1.25);
            playSfx("boost");
            spawnRing(car, car.x, car.y, "#6CE0FF", 1.0, 0.38);
            api.burst(car.x - nfx * 0.25, car.y - nfy * 0.25, "#6CE0FF");
            smartPopup(api, car.x, car.y, "DRIFT BOOST!", "#0284C7");
            car.driftCharge = 0;
          } else {
            car.driftCharge = Math.max(0, car.driftCharge - dt * 2.4);
          }
        }

        car.vx = nfx * nextFwd + nrx * dampedSide;
        car.vy = nfy * nextFwd + nry * dampedSide;

        const maxSpd = (car.boostTimer > 0 ? 7.8 : 5.1) * speedScale;
        const spd = Math.hypot(car.vx, car.vy);
        if (spd > maxSpd) {
          car.vx = (car.vx / spd) * maxSpd;
          car.vy = (car.vy / spd) * maxSpd;
        }
        // Gentler coasting while steering so single-thumb phone D-pad cornering feels smooth
        const drag = Math.pow(gas !== 0 ? 0.68 : steer !== 0 ? 0.44 : 0.24, dt);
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
          const sparkCol =
            car.driftCharge >= 1
              ? "#FFD166"
              : car.driftCharge >= 0.45
                ? "#6CE0FF"
                : car.boostTimer > 0
                  ? "#F4A261"
                  : "rgba(225, 228, 240, 0.75)";
          S.particles.push({
            x: layout.offX + ((tires.lx + tires.rx) * 0.5) * layout.tile,
            y: layout.offY + ((tires.ly + tires.ry) * 0.5) * layout.tile,
            vx: (Math.random() - 0.5) * 0.9,
            vy: (Math.random() - 0.5) * 0.9,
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

      // Movement, corner wall-sliding, & wall crash detection
      const r = 0.27;
      let crashImpact = 0;

      const nx = car.x + car.vx * dt;
      if (!api.rectHitsWall(nx, car.y, r, r)) {
        car.x = nx;
      } else {
        const nudge = 0.125;
        const canUp = !api.rectHitsWall(nx, car.y - nudge, r, r);
        const canDown = !api.rectHitsWall(nx, car.y + nudge, r, r);
        if (car.spinTimer <= 0 && canUp !== canDown) {
          car.y += (canUp ? -1 : 1) * Math.min(nudge, Math.abs(car.vx * dt) + 0.045);
          if (!api.rectHitsWall(nx, car.y, r, r)) car.x = nx;
          car.vx *= 0.9;
        } else {
          crashImpact = Math.max(crashImpact, Math.abs(car.vx));
          car.vx = -car.vx * 0.38;
        }
      }

      const ny = car.y + car.vy * dt;
      if (!api.rectHitsWall(car.x, ny, r, r)) {
        car.y = ny;
      } else {
        const nudge = 0.125;
        const canLeft = !api.rectHitsWall(car.x - nudge, ny, r, r);
        const canRight = !api.rectHitsWall(car.x + nudge, ny, r, r);
        if (car.spinTimer <= 0 && canLeft !== canRight) {
          car.x += (canLeft ? -1 : 1) * Math.min(nudge, Math.abs(car.vy * dt) + 0.045);
          if (!api.rectHitsWall(car.x, ny, r, r)) car.y = ny;
          car.vy *= 0.9;
        } else {
          crashImpact = Math.max(crashImpact, Math.abs(car.vy));
          car.vy = -car.vy * 0.38;
        }
      }

      if (crashImpact > 1.4 && car.crashSoundCd <= 0) {
        const shakeAmt = Math.min(10, Math.max(3, Math.round(crashImpact * 1.45)));
        api.shake?.(shakeAmt);
        car.bumpTimer = 0.14;
        car.crashSoundCd = 0.28;
        car.driftCharge = 0;
        spawnRing(car, car.x, car.y, "#F4A261", 0.78, 0.3);
        api.burst(car.x, car.y, "#F4A261");
        if (crashImpact > 2.3) {
          playSfx("hurt");
          api.flash?.("#DE6B7D");
        }
        if (crashImpact > 3.5) {
          smartPopup(api, car.x, car.y, "BONK!", "#EA580C");
        }
      }

      // Smooth BFS-guided waypoint angle toward CP (if locked) or Finish (if unlocked)
      if (car.trackMeta) {
        const target = car.lapsTotal > 1 && !car.hitCheckpoint ? car.checkpoint : S.finishPos;
        const distField =
          car.lapsTotal > 1 && !car.hitCheckpoint ? car.trackMeta.distCp : car.trackMeta.distGoal;
        const desiredWp = computeBfsTargetAngle(S.playGrid, distField, car.x, car.y, target);
        car.waypointAngle = lerpAngle(car.waypointAngle, desiredWp, Math.min(1, dt * 11));
      }

      // Tile interactions: Nitro pads & Oil slicks
      const tx = Math.floor(car.x);
      const ty = Math.floor(car.y);
      const tileCh = S.playGrid[ty]?.[tx];
      if (tileCh === "o") {
        S.playGrid[ty][tx] = ".";
        car.nitroHits++;
        const padKey = `${tx},${ty}`;
        if (!car.collectedPads.has(padKey)) {
          car.collectedPads.add(padKey);
          if (S.coinsGot < S.coinsTotal) S.coinsGot++;
        }
        car.boostTimer = 1.5;
        playSfx("boost");
        spawnRing(car, tx + 0.5, ty + 0.5, "#FFD166", 1.15, 0.42);
        api.burst(car.x, car.y, "#E5A93C");
        smartPopup(api, car.x, car.y, "NITRO!", "#D97706");
        // Smoothly amplify current velocity along heading if moving forward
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
        car.driftCharge = 0;
        playSfx("hurt");
        api.shake?.(9);
        api.flash?.("#DE6B7D");
        spawnRing(car, tx + 0.5, ty + 0.5, "#DE6B7D", 1.0, 0.4);
        smartPopup(api, car.x, car.y, "SPINOUT!", "#E11D48");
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
          spawnRing(car, car.checkpoint.x + 0.5, car.checkpoint.y + 0.5, "#5DF29B", 1.3, 0.52);
          spawnRing(car, S.finishPos.x + 0.5, S.finishPos.y + 0.5, "#5DF29B", 1.1, 0.52);
          api.burst(car.checkpoint.x + 0.5, car.checkpoint.y + 0.5, "#4B9F78");
          smartPopup(api, car.x, car.y, "CHECKPOINT!", "#059669");
          api.emitHud();
        }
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

          if (car.lap < car.lapsTotal) {
            car.lapStartTime = car.raceTime;
            car.lap++;
            car.hitCheckpoint = false;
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
            playSfx("coin");
            spawnRing(car, car.x, car.y, "#5DF29B", 1.35, 0.5);
            api.burst(car.x, car.y, "#4B9F78");
            const deltaSuffix =
              prevBest !== null
                ? isNewBest
                  ? ` ★ -${(prevBest - lapSec).toFixed(1)}s`
                  : ` +${(lapSec - prevBest).toFixed(1)}s`
                : "";
            smartPopup(
              api,
              car.x,
              car.y,
              `LAP ${car.lap}/${car.lapsTotal} · ${formatLapTime(lapSec)}${deltaSuffix}`,
              "#059669"
            );
            api.emitHud();
          } else {
            playSfx("win");
            spawnRing(car, car.x, car.y, "#5DF29B", 1.6, 0.6);
            api.burst(car.x, car.y, "#4B9F78");
            const finishMsg =
              prevBest !== null && isNewBest
                ? `NEW BEST! ${formatLapTime(car.raceTime)}`
                : `FINISH ${formatLapTime(car.raceTime)}`;
            smartPopup(api, car.x, car.y, finishMsg, "#059669");
            api.triggerWin();
          }
        } else if (car.cpHintCd <= 0) {
          car.cpHintCd = 1.6;
          smartPopup(api, S.finishPos.x + 0.5, S.finishPos.y + 0.5, "HIT CHECKPOINT!", "#D97706");
        }
      }
    },

    drawBackground(S, api, ctx, layout) {
      if (!S.playGrid.length || !S.playGrid[0]) return;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const { tile, offX, offY } = layout;

      // Deep asphalt surface
      ctx.fillStyle = "#323442";
      ctx.fillRect(offX, offY, cols * tile, rows * tile);

      // Subtle alternating road texture & lane grid
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (S.playGrid[y][x] !== "#") {
            const px = offX + x * tile;
            const py = offY + y * tile;
            if ((x + y) % 2 === 0) {
              ctx.fillStyle = "rgba(255, 255, 255, 0.028)";
              ctx.fillRect(px, py, tile, tile);
            }
            ctx.strokeStyle = "rgba(255, 255, 255, 0.055)";
            ctx.lineWidth = 1;
            ctx.strokeRect(px + 0.5, py + 0.5, tile - 1, tile - 1);
          }
        }
      }

      const meta = S.car?.trackMeta;
      if (!meta) return;

      // Painted dashed road centerline on straight corridors
      if (meta.centerlines.length) {
        ctx.save();
        ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
        ctx.lineWidth = Math.max(1.5, tile * 0.05);
        ctx.lineCap = "round";
        for (const c of meta.centerlines) {
          const px = offX + c.x * tile;
          const py = offY + c.y * tile;
          ctx.beginPath();
          if (c.horiz) {
            ctx.moveTo(px + tile * 0.24, py + tile * 0.5);
            ctx.lineTo(px + tile * 0.76, py + tile * 0.5);
          } else {
            ctx.moveTo(px + tile * 0.5, py + tile * 0.24);
            ctx.lineTo(px + tile * 0.5, py + tile * 0.76);
          }
          ctx.stroke();
        }
        ctx.restore();
      }

      // Red-and-white F1 racing kerbs along road edges touching walls
      if (meta.kerbs.length || meta.cornerKerbs?.length) {
        const kw = Math.max(2.5, tile * 0.095);
        const segs = 4;
        const segLen = tile / segs;
        ctx.save();
        for (const k of meta.kerbs) {
          const px = offX + k.x * tile;
          const py = offY + k.y * tile;
          const parityBase = (k.x + k.y) % 2;
          for (let i = 0; i < segs; i++) {
            ctx.fillStyle =
              (i + parityBase) % 2 === 0
                ? "rgba(228, 82, 92, 0.72)"
                : "rgba(246, 247, 252, 0.72)";
            if (k.side === 0) {
              ctx.fillRect(px + i * segLen, py, segLen + 0.4, kw);
            } else if (k.side === 2) {
              ctx.fillRect(px + i * segLen, py + tile - kw, segLen + 0.4, kw);
            } else if (k.side === 3) {
              ctx.fillRect(px, py + i * segLen, kw, segLen + 0.4);
            } else {
              ctx.fillRect(px + tile - kw, py + i * segLen, kw, segLen + 0.4);
            }
          }
        }
        // Continuous apex kerb caps on outer diagonal wall corners
        for (const ck of meta.cornerKerbs || []) {
          const px = offX + ck.x * tile;
          const py = offY + ck.y * tile;
          ctx.fillStyle = (ck.x + ck.y) % 2 === 0 ? "rgba(228, 82, 92, 0.76)" : "rgba(246, 247, 252, 0.76)";
          if (ck.corner === 0) ctx.fillRect(px, py, kw, kw);
          else if (ck.corner === 1) ctx.fillRect(px + tile - kw, py, kw, kw);
          else if (ck.corner === 2) ctx.fillRect(px + tile - kw, py + tile - kw, kw, kw);
          else ctx.fillRect(px, py + tile - kw, kw, kw);
        }
        ctx.restore();
      }
    },

    drawUnderTiles(S, api, ctx, layout, colors, ts = performance.now()) {
      if (!S.playGrid.length || !S.playGrid[0]) return;
      const { tile, offX, offY } = layout;
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const car = S.car;

      // 1. Oriented F1 starting grid bracket under P
      if (S.startPos) {
        const scx = offX + (S.startPos.x + 0.5) * tile;
        const scy = offY + (S.startPos.y + 0.5) * tile;
        const initAng = car ? car.initAngle : 0;
        const half = tile * 0.36;
        ctx.save();
        ctx.translate(scx, scy);
        ctx.rotate(initAng);
        ctx.strokeStyle = "rgba(255, 255, 255, 0.45)";
        ctx.lineWidth = Math.max(2, tile * 0.065);
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        // Open-back starting grid box pointing forward (+X)
        ctx.beginPath();
        ctx.moveTo(-half * 0.5, -half);
        ctx.lineTo(half, -half);
        ctx.lineTo(half, half);
        ctx.lineTo(-half * 0.5, half);
        ctx.stroke();
        ctx.restore();
      }

      // 2. Checkered finish strip under F + active emerald readiness glow when unlocked
      if (S.finishPos) {
        const fx = offX + S.finishPos.x * tile;
        const fy = offY + S.finishPos.y * tile;
        const sq = tile / 4;
        const finishReady = !car || car.lapsTotal <= 1 || car.hitCheckpoint;
        ctx.save();
        if (finishReady) {
          const glowPulse = 0.5 + 0.5 * Math.sin(ts / 220);
          const fcx = fx + tile * 0.5;
          const fcy = fy + tile * 0.5;
          const fg = ctx.createRadialGradient(fcx, fcy, tile * 0.1, fcx, fcy, tile * 0.65);
          fg.addColorStop(0, `rgba(93, 242, 155, ${0.28 + glowPulse * 0.16})`);
          fg.addColorStop(1, "rgba(93, 242, 155, 0)");
          ctx.fillStyle = fg;
          ctx.beginPath();
          ctx.arc(fcx, fcy, tile * 0.65, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = finishReady ? 0.42 : 0.24;
        for (let r = 0; r < 4; r++) {
          for (let c = 0; c < 4; c++) {
            ctx.fillStyle = (r + c) % 2 === 0 ? "#FFFFFF" : "#15161E";
            ctx.fillRect(fx + c * sq, fy + r * sq, sq, sq);
          }
        }
        ctx.restore();
      }

      // 3. Glowing directional boost pads (and dim recharge outlines for spent pads)
      const padDirs = car?.trackMeta?.padDirs || {};
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const isActivePad = S.playGrid[y][x] === "o";
          const isSpentPad = !isActivePad && S.sourceGrid[y]?.[x] === "o";
          if (!isActivePad && !isSpentPad) continue;

          const px = offX + x * tile;
          const py = offY + y * tile;
          const cx = px + tile * 0.5;
          const cy = py + tile * 0.5;
          const padAngle = padDirs[`${x},${y}`] || 0;

          if (isSpentPad) {
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(padAngle);
            ctx.strokeStyle = "rgba(229, 169, 60, 0.24)";
            ctx.setLineDash([3, 3]);
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.roundRect(-tile * 0.38, -tile * 0.32, tile * 0.76, tile * 0.64, 5);
            ctx.stroke();
            ctx.restore();
            continue;
          }

          const pulse = 0.5 + 0.5 * Math.sin(ts / 210 + x * 0.9 + y * 0.6);

          ctx.save();
          // Outer neon radial glow
          const glow = ctx.createRadialGradient(cx, cy, tile * 0.1, cx, cy, tile * 0.68);
          glow.addColorStop(0, `rgba(255, 204, 77, ${0.44 + pulse * 0.2})`);
          glow.addColorStop(0.55, `rgba(244, 162, 97, ${0.2 + pulse * 0.12})`);
          glow.addColorStop(1, "rgba(244, 162, 97, 0)");
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(cx, cy, tile * 0.68, 0, Math.PI * 2);
          ctx.fill();

          // Rotate pad plate & chevrons along track flow direction
          ctx.translate(cx, cy);
          ctx.rotate(padAngle);

          const padW = tile * 0.84;
          const padH = tile * 0.7;
          ctx.fillStyle = "rgba(34, 27, 18, 0.84)";
          ctx.strokeStyle = `rgba(255, 214, 92, ${0.74 + pulse * 0.26})`;
          ctx.lineWidth = Math.max(1.8, tile * 0.06);
          ctx.beginPath();
          ctx.roundRect(-padW / 2, -padH / 2, padW, padH, Math.max(4, tile * 0.14));
          ctx.fill();
          ctx.stroke();

          // Luminous side rails framing the spinning gold core from game.js
          ctx.strokeStyle = `rgba(255, 232, 138, ${0.42 + pulse * 0.25})`;
          ctx.lineWidth = Math.max(1.4, tile * 0.045);
          ctx.beginPath();
          ctx.moveTo(-padW * 0.36, -padH * 0.34);
          ctx.lineTo(padW * 0.36, -padH * 0.34);
          ctx.moveTo(-padW * 0.36, padH * 0.34);
          ctx.lineTo(padW * 0.36, padH * 0.34);
          ctx.stroke();

          // Animated front & rear directional chevrons flanking the core
          const phase = (ts / 420) % 1;
          ctx.lineWidth = Math.max(1.8, tile * 0.068);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (const slot of [-0.28, 0.24]) {
            const slide = (phase - 0.5) * tile * 0.09;
            const chX = slot * tile + slide;
            const alpha = slot > 0 ? 0.65 + pulse * 0.35 : 0.45 + (1 - pulse) * 0.3;
            ctx.strokeStyle = `rgba(255, 235, 138, ${alpha})`;
            ctx.beginPath();
            ctx.moveTo(chX - tile * 0.07, -tile * 0.18);
            ctx.lineTo(chX + tile * 0.07, 0);
            ctx.lineTo(chX - tile * 0.07, tile * 0.18);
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
            ? `rgba(244, 140, 65, ${frac * 0.6})`
            : s.charged
              ? `rgba(108, 224, 255, ${frac * 0.45})`
              : `rgba(14, 14, 20, ${frac * 0.55})`;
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
          : "rgba(96, 196, 255, 0.18)";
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

    drawTile(S, api, ctx, ch, x, y, px, py, tile, ts = performance.now()) {
      if (ch !== "x") return false;
      const shimmer = 0.5 + 0.5 * Math.sin(ts / 380 + x * 1.3 + y * 0.9);
      ctx.save();
      ctx.fillStyle = "rgba(18, 18, 26, 0.88)";
      ctx.beginPath();
      ctx.ellipse(px + tile / 2, py + tile / 2, tile * 0.36, tile * 0.25, 0.25, 0, Math.PI * 2);
      ctx.fill();
      // Animated iridescent oil sheen rings
      ctx.strokeStyle = `rgba(${Math.round(135 + shimmer * 55)}, ${Math.round(115 + (1 - shimmer) * 60)}, 225, ${0.42 + shimmer * 0.24})`;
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
      ctx.restore();
      api.drawEmoji(S.sprites.foe || "🛢️", px + tile / 2, py + tile / 2, tile * 0.44);
      return true;
    },

    drawActors(S, api, ctx, layout, colors, ts = performance.now()) {
      const car = S.car;
      if (!car) return;
      const { tile, offX, offY } = layout;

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

      // BFS path-following next-objective waypoint chevron (steers around walls toward CP or F!)
      if (car.countdown <= 0 && !S.finished) {
        const target =
          car.lapsTotal > 1 && !car.hitCheckpoint ? car.checkpoint : S.finishPos;
        const distT = Math.hypot(target.x + 0.5 - car.x, target.y + 0.5 - car.y);
        if (distT > 1.8) {
          const angT = car.waypointAngle ?? Math.atan2(target.y + 0.5 - car.y, target.x + 0.5 - car.x);
          const orbit = tile * 0.54;
          const isCpTarget = car.lapsTotal > 1 && !car.hitCheckpoint;
          ctx.save();
          ctx.translate(cx + Math.cos(angT) * orbit, cy + Math.sin(angT) * orbit);
          ctx.rotate(angT);
          ctx.fillStyle = isCpTarget ? "rgba(108, 224, 255, 0.9)" : "rgba(93, 242, 155, 0.9)";
          ctx.strokeStyle = "rgba(18, 20, 30, 0.65)";
          ctx.lineWidth = Math.max(1, tile * 0.035);
          ctx.beginPath();
          ctx.moveTo(tile * 0.13, 0);
          ctx.lineTo(-tile * 0.06, -tile * 0.09);
          ctx.lineTo(-tile * 0.02, 0);
          ctx.lineTo(-tile * 0.06, tile * 0.09);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // Spinout dizzy swirl arcs while slipping on oil
      if (car.spinTimer > 0) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(ts * 0.015);
        ctx.strokeStyle = "rgba(255, 152, 172, 0.78)";
        ctx.lineWidth = Math.max(2, tile * 0.065);
        ctx.lineCap = "round";
        for (let k = 0; k < 2; k++) {
          const base = k * Math.PI;
          ctx.beginPath();
          ctx.arc(0, 0, tile * 0.46, base, base + Math.PI * 0.55);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Ground shadow, headlight cone, boost exhaust/speed lines, drift arc & chassis badge
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(car.angle);

      // Soft ground shadow
      ctx.fillStyle = "rgba(12, 12, 18, 0.38)";
      ctx.beginPath();
      ctx.ellipse(0, tile * 0.05, tile * 0.36, tile * 0.25, 0, 0, Math.PI * 2);
      ctx.fill();

      // Forward headlight beam so heading is unmistakable for any emoji or doodle
      const beamGrad = ctx.createLinearGradient(tile * 0.22, 0, tile * 0.94, 0);
      beamGrad.addColorStop(0, "rgba(255, 246, 196, 0.4)");
      beamGrad.addColorStop(1, "rgba(255, 246, 196, 0)");
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(tile * 0.2, -tile * 0.12);
      ctx.lineTo(tile * 0.94, -tile * 0.34);
      ctx.lineTo(tile * 0.94, tile * 0.34);
      ctx.lineTo(tile * 0.2, tile * 0.12);
      ctx.closePath();
      ctx.fill();

      // Drift mini-turbo charge arc behind rear bumper
      if (car.driftCharge > 0.15 && car.spinTimer <= 0) {
        const span = Math.PI * 0.56 * Math.min(1, car.driftCharge);
        const charged = car.driftCharge >= 1;
        ctx.strokeStyle = charged
          ? Math.floor(ts / 90) % 2 === 0
            ? "#FFE57F"
            : "#FF9F43"
          : "#6CE0FF";
        ctx.lineWidth = Math.max(2.2, tile * 0.075);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, 0, tile * 0.43, Math.PI - span / 2, Math.PI + span / 2);
        ctx.stroke();
      }

      // Turbo flame plume & sleek flank speed lines
      if (car.boostTimer > 0) {
        const flicker = 0.85 + Math.sin(ts * 0.06) * 0.25;
        ctx.fillStyle = "rgba(255, 168, 52, 0.88)";
        ctx.beginPath();
        ctx.moveTo(-tile * 0.26, -tile * 0.14);
        ctx.lineTo(-tile * (0.72 * flicker), 0);
        ctx.lineTo(-tile * 0.26, tile * 0.14);
        ctx.closePath();
        ctx.fill();

        ctx.fillStyle = "rgba(255, 244, 170, 0.94)";
        ctx.beginPath();
        ctx.moveTo(-tile * 0.26, -tile * 0.07);
        ctx.lineTo(-tile * (0.5 * flicker), 0);
        ctx.lineTo(-tile * 0.26, tile * 0.07);
        ctx.closePath();
        ctx.fill();

        if (spd > 3.0) {
          ctx.strokeStyle = "rgba(255, 244, 190, 0.5)";
          ctx.lineWidth = Math.max(1.3, tile * 0.045);
          ctx.lineCap = "round";
          const streak = tile * (0.34 + 0.14 * flicker);
          ctx.beginPath();
          ctx.moveTo(-tile * 0.16, -tile * 0.3);
          ctx.lineTo(-tile * 0.16 - streak, -tile * 0.3);
          ctx.moveTo(-tile * 0.16, tile * 0.3);
          ctx.lineTo(-tile * 0.16 - streak, tile * 0.3);
          ctx.stroke();
        }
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

      // Rear brake lights (crimson) and reverse lamps (white)
      if (car.braking && car.spinTimer <= 0) {
        const tailColor = car.reversing ? "rgba(245, 248, 255, 0.92)" : "rgba(255, 72, 92, 0.95)";
        const glowColor = car.reversing ? "rgba(220, 236, 255, 0.35)" : "rgba(255, 64, 86, 0.42)";
        const rLight = Math.max(2.2, tile * 0.075);
        for (const side of [-1, 1]) {
          const ly = side * tile * 0.15;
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

      // Draw Gemini's chosen sprite or kid's cutout doodle via api.drawHero rotated to heading.
      // For left-facing vehicle emojis (e.g. 🏎️, 🚗), orient nose forward and keep roof upright!
      const blinkAlpha =
        car.invuln > 0 && Math.floor(car.invuln * 12) % 2 === 0 ? 0.58 : 1;
      const heroSize = tile * 0.68;
      ctx.save();
      ctx.globalAlpha = blinkAlpha;
      if (!S.heroImage && isLeftFacingVehicle(S.sprites?.hero)) {
        if (Math.cos(car.angle) >= 0) {
          ctx.translate(cx, cy);
          ctx.scale(-1, 1);
          api.drawHero(0, 0, heroSize, -car.angle);
        } else {
          api.drawHero(cx, cy, heroSize, car.angle - Math.PI);
        }
      } else {
        api.drawHero(cx, cy, heroSize, car.angle);
      }
      ctx.restore();
    },

    drawOverlay(S, api, ctx, layout, colors, ts = performance.now()) {
      const car = S.car;
      if (!car) return;

      // On-canvas Race Telemetry HUD (drawn above particles & popups)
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
    const ch = S.canvas.height;
    const cssW = S.canvas?.clientWidth || cw;
    const narrowCanvas = cw < 460;
    const phoneScaled = !narrowCanvas && cssW > 0 && cssW < 420;
    const pad = 8;
    const curLapSec = Math.max(0, car.raceTime - car.lapStartTime);

    ctx.save();

    let fontSize = narrowCanvas ? 11.5 : phoneScaled ? 14.5 : 13;
    ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
    let leftText;
    if (S.finished) {
      const bestSuffix =
        car.lapsTotal > 1 && car.bestLap !== null ? `  ★ ${formatLapTime(car.bestLap)}` : "";
      leftText = `🏁 FINISH  ·  ${formatLapTime(car.raceTime)}${bestSuffix}`;
    } else {
      const lapLabel = `LAP ${car.lap}/${car.lapsTotal}`;
      const timeLabel = formatLapTime(curLapSec);
      const bestLabel = car.bestLap !== null ? `  ★ ${formatLapTime(car.bestLap)}` : "";
      leftText = `${lapLabel}  ·  ${timeLabel}${bestLabel}`;
    }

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
    if ((narrowCanvas || phoneScaled) && turboText === "⚡ TURBO READY") turboText = "⚡ READY";

    let leftW = Math.ceil(ctx.measureText(leftText).width) + 20;
    let rightW = Math.ceil(ctx.measureText(turboText).width) + 20;
    // Prevent pills from colliding on very narrow canvases
    if (leftW + rightW + pad * 3 > cw) {
      fontSize = 11;
      ctx.font = `700 ${fontSize}px 'DM Sans', sans-serif`;
      if (turboText === "⚡ TURBO READY") turboText = "⚡ READY";
      leftW = Math.ceil(ctx.measureText(leftText).width) + 16;
      rightW = Math.ceil(ctx.measureText(turboText).width) + 16;
    }

    const pillH = narrowCanvas ? 24 : phoneScaled ? 30 : 28;

    // Top-left pill
    ctx.fillStyle =
      S.finished || (car.lastLapFlash > 0 && Math.floor(ts / 160) % 2 === 0)
        ? "rgba(44, 122, 88, 0.9)"
        : "rgba(22, 23, 34, 0.84)";
    ctx.strokeStyle =
      S.finished || car.lastLapFlash > 0
        ? "rgba(122, 234, 178, 0.85)"
        : "rgba(255, 255, 255, 0.18)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(pad, pad, leftW, pillH, pillH / 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = "#F7F8FC";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    ctx.fillText(leftText, pad + 10, pad + pillH / 2 + 0.5);

    // Top-right pill
    const rx = cw - pad - rightW;
    ctx.fillStyle = "rgba(22, 23, 34, 0.84)";
    ctx.strokeStyle =
      car.boostCooldown <= 0 || car.boostTimer > 0
        ? "rgba(255, 209, 102, 0.65)"
        : "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(rx, pad, rightW, pillH, pillH / 2);
    ctx.fill();

    if (fillFrac > 0 && fillFrac < 1) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(rx, pad, rightW, pillH, pillH / 2);
      ctx.clip();
      ctx.fillStyle =
        car.boostTimer > 0 ? "rgba(255, 159, 67, 0.35)" : "rgba(255, 209, 102, 0.2)";
      ctx.fillRect(rx, pad, rightW * fillFrac, pillH);
      ctx.restore();
    }
    ctx.stroke();

    ctx.fillStyle = turboColor;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(turboText, rx + rightW / 2, pad + pillH / 2 + 0.5);

    // Bottom-right compact speedometer pill (sits cleanly over the outer bottom wall border)
    const speedScale = Math.max(0.55, Math.min(1.85, Number(S.physics?.speed) || 1));
    const maxDisplaySpd = 7.8 * speedScale;
    const curSpd = Math.hypot(car.vx, car.vy);
    const spdFrac = Math.min(1, curSpd / Math.max(0.1, maxDisplaySpd));
    const kmh = Math.round(curSpd * 30);

    const spPillH = narrowCanvas ? 20 : phoneScaled ? 25 : 23;
    const spPillW = narrowCanvas ? 96 : phoneScaled ? 124 : 114;
    const spX = cw - pad - spPillW;
    const spY = ch - pad - spPillH;

    ctx.fillStyle = "rgba(22, 23, 34, 0.82)";
    ctx.strokeStyle =
      car.boostTimer > 0
        ? "rgba(255, 159, 67, 0.72)"
        : car.driftCharge >= 1
          ? "rgba(255, 214, 102, 0.72)"
          : "rgba(255, 255, 255, 0.16)";
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.roundRect(spX, spY, spPillW, spPillH, spPillH / 2);
    ctx.fill();

    // Live color-shifting speed bar fill inside speedometer pill
    if (spdFrac > 0.02) {
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(spX, spY, spPillW, spPillH, spPillH / 2);
      ctx.clip();
      ctx.fillStyle =
        car.boostTimer > 0
          ? "rgba(255, 148, 56, 0.42)"
          : spdFrac > 0.58
            ? "rgba(255, 209, 102, 0.28)"
            : "rgba(108, 224, 255, 0.26)";
      ctx.fillRect(spX, spY, spPillW * spdFrac, spPillH);
      ctx.restore();
    }
    ctx.stroke();

    const spFont = narrowCanvas ? 10.5 : phoneScaled ? 12.5 : 11.5;
    ctx.font = `700 ${spFont}px 'DM Sans', sans-serif`;
    ctx.fillStyle = car.boostTimer > 0 ? "#FFE57F" : "#E8ECF8";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const spLabel = car.reversing ? `R ${kmh} KM/H` : `${kmh} KM/H`;
    ctx.fillText(spLabel, spX + spPillW / 2, spY + spPillH / 2 + 0.5);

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

    // Subtle Rocket Start hint pill below the countdown number
    if (!isGo) {
      const tipText = car.revving ? "🔥 REV READY!" : "HOLD ▲ FOR ROCKET START";
      const tipFont = Math.max(10, Math.min(12.5, Math.round(canvas.width * 0.019)));
      ctx.font = `700 ${tipFont}px 'DM Sans', sans-serif`;
      const tipW = Math.ceil(ctx.measureText(tipText).width) + 20;
      const tipH = tipFont + 11;
      const tipY = cy + Math.max(38, canvas.height * 0.12);

      ctx.fillStyle = car.revving ? "rgba(44, 122, 88, 0.9)" : "rgba(20, 21, 30, 0.84)";
      ctx.strokeStyle = car.revving ? "rgba(123, 247, 178, 0.85)" : "rgba(255, 255, 255, 0.2)";
      ctx.lineWidth = 1.4;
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
