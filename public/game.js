/**
 * Sketch-to-Play Multi-Genre 2.5D & 60fps Canvas Game Engine (window.SketchGame)
 * Supports:
 *   - Maze engines: quest, treasure, chase, rush
 *   - 60fps Physics engines: racer (Drift Racer), platformer (Side-View Mario-style), blaster (Laser Arena)
 *   - Custom Any-Game Sandbox: custom (delegated to window.SketchArcade with automatic fallback)
 */
(function (global) {
  function bfsShortestLen(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;
    const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
    const q = [[start.x, start.y]];
    dist[start.y][start.x] = 0;
    let head = 0;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < q.length) {
      const [cx, cy] = q[head++];
      if (cx === goal.x && cy === goal.y) return dist[cy][cx];
      for (const [dx, dy] of dirs) {
        const nx = cx + dx;
        const ny = cy + dy;
        if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
        if (grid[ny][nx] === "#" || dist[ny][nx] !== -1) continue;
        dist[ny][nx] = dist[cy][cx] + 1;
        q.push([nx, ny]);
      }
    }
    return 18;
  }

  function findCheckpointTile(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;
    let best = { x: Math.floor(cols / 2), y: Math.floor(rows / 2), score: -1 };
    for (let y = 1; y < rows - 1; y++) {
      for (let x = 1; x < cols - 1; x++) {
        if (grid[y][x] === "#") continue;
        const dStart = Math.abs(x - start.x) + Math.abs(y - start.y);
        const dGoal = Math.abs(x - goal.x) + Math.abs(y - goal.y);
        const score = Math.min(dStart, dGoal);
        if (score > best.score) best = { x, y, score };
      }
    }
    return { x: best.x, y: best.y };
  }

  function mount(canvas, callbacks = {}) {
    const ctx = canvas.getContext("2d");
    let sourceGrid = [];
    let playGrid = [];
    let currentLevelObj = null;
    let mode = "quest";
    let physics = { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 };
    let sprites = { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" };

    // Shared HUD / lifecycle state
    let startPos = { x: 1, y: 1 };
    let finishPos = { x: 2, y: 1 };
    let coinsGot = 0;
    let coinsTotal = 0;
    let deaths = 0;
    let startTs = Date.now();
    let elapsed = 0;
    let rushLimitSec = 30;
    let rushBonusSec = 0;
    let finished = false;
    let rafId = null;
    let tickId = null;
    let lastFrameTs = performance.now();

    // Maze state
    let player = { x: 1, y: 1, vx: 1, vy: 1, faceX: 1, faceY: 0, hop: 0 };
    let foes = [];
    let particles = [];
    let popups = [];

    // 60fps Continuous Input State
    const held = { left: false, right: false, up: false, down: false, action: false };
    let actionQueued = false;
    let jumpQueued = false;

    // 60fps Racer State
    let car = {
      x: 1.5, y: 1.5, vx: 0, vy: 0, angle: 0,
      spinTimer: 0, boostTimer: 0, boostCooldown: 0, invuln: 0,
      lap: 1, lapsTotal: 1, hitCheckpoint: false, checkpoint: { x: 2, y: 2 }
    };
    let skids = [];

    // 60fps Platformer State
    let plat = { x: 1.5, y: 1.5, vx: 0, vy: 0, onGround: false, coyote: 0, jumpsLeft: 2, face: 1, invuln: 0 };
    let platFoes = [];

    // 60fps Blaster State
    let ship = { x: 1.5, y: 1.5, faceX: 1, faceY: 0, fireCd: 0, rapidTimer: 0, invuln: 0 };
    let bullets = [];
    let foeBullets = [];
    let blasterFoes = [];
    let foesRemaining = 0;

    // Custom Arcade Sandbox Host (lazily initialized)
    let arcadeHost = null;

    function isMazeMode(m = mode) {
      return m === "quest" || m === "treasure" || m === "chase" || m === "rush";
    }

    function getLayout() {
      const rows = playGrid.length || 7;
      const cols = (playGrid[0] && playGrid[0].length) || 12;
      const pad = 14;
      const tile = Math.floor(Math.min((canvas.width - pad * 2) / cols, (canvas.height - pad * 2) / rows));
      const offX = (canvas.width - cols * tile) / 2;
      const offY = (canvas.height - rows * tile) / 2;
      return { tile, offX, offY };
    }

    function burst(gx, gy, color) {
      const { tile, offX, offY } = getLayout();
      for (let i = 0; i < 14; i++) {
        const ang = (Math.PI * 2 * i) / 14;
        particles.push({
          x: offX + gx * tile,
          y: offY + gy * tile,
          vx: Math.cos(ang) * (1.3 + Math.random() * 2.2),
          vy: Math.sin(ang) * (1.3 + Math.random() * 2.2),
          life: 24,
          color
        });
      }
    }

    function addPopup(gx, gy, text, color) {
      const { tile, offX, offY } = getLayout();
      popups.push({
        x: offX + gx * tile,
        y: offY + gy * tile,
        text,
        color,
        life: 36
      });
    }

    function isGoalLocked() {
      if (mode === "treasure") return coinsGot < coinsTotal;
      if (mode === "blaster") return foesRemaining > 0;
      return false;
    }

    function emitHud() {
      const timeLeftSec =
        mode === "rush" ? Math.max(0, rushLimitSec + rushBonusSec - elapsed) : null;
      callbacks.onHudUpdate?.({
        coinsGot,
        coinsTotal,
        deaths,
        timeSec: elapsed,
        timeLeftSec,
        mode,
        locked: isGoalLocked(),
        lap: mode === "racer" ? car.lap : null,
        lapsTotal: mode === "racer" ? car.lapsTotal : null,
        foesRemaining: mode === "blaster" ? foesRemaining : null
      });
    }

    function isWallAt(gx, gy) {
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      if (iy < 0 || iy >= playGrid.length || ix < 0 || ix >= playGrid[0].length) return true;
      return playGrid[iy][ix] === "#";
    }

    function rectHitsWall(cx, cy, halfW, halfH) {
      const xs = [cx - halfW, cx + halfW];
      const ys = [cy - halfH, cy + halfH];
      for (const x of xs) {
        for (const y of ys) {
          if (isWallAt(x, y)) return true;
        }
      }
      return false;
    }

    function buildPlayState() {
      if (mode === "custom" && currentLevelObj?.customGame?.code && global.SketchArcade) {
        if (!arcadeHost) {
          arcadeHost = global.SketchArcade.createHost(canvas, {
            onHud: h => callbacks.onHudUpdate?.({ ...h, mode: "custom", locked: false }),
            onHurt: d => callbacks.onDeath?.(d),
            onWin: w => callbacks.onWin?.(w),
            onLoss: l => callbacks.onLoss?.(l),
            onError: errMsg => {
              console.warn("[SketchArcade] runtime fallback:", errMsg);
              const fb = currentLevelObj?.fallbackGenre || "blaster";
              arcadeHost?.hide();
              mode = fb;
              buildPlayState();
            }
          });
        }
        arcadeHost.mount(currentLevelObj);
        return;
      }

      arcadeHost?.hide();
      if (!sourceGrid.length) return;
      playGrid = sourceGrid.map(r => [...r]);
      foes = [];
      platFoes = [];
      blasterFoes = [];
      bullets = [];
      foeBullets = [];
      skids = [];
      particles = [];
      popups = [];
      coinsGot = 0;
      coinsTotal = 0;
      deaths = 0;
      elapsed = 0;
      rushBonusSec = 0;
      finished = false;
      startTs = Date.now();

      for (let y = 0; y < playGrid.length; y++) {
        for (let x = 0; x < playGrid[0].length; x++) {
          const ch = playGrid[y][x];
          if (ch === "P") startPos = { x, y };
          if (ch === "F") finishPos = { x, y };
          if (ch === "o") coinsTotal++;
          if (ch === "x") {
            foes.push({ x, y, vx: x, vy: y, axis: "x", min: x, max: x, dir: 1 });
            if (mode === "platformer") {
              platFoes.push({ x: x + 0.5, y: y + 0.5, dir: 1, alive: true });
            } else if (mode === "blaster") {
              blasterFoes.push({
                x: x + 0.5, y: y + 0.5, vx: 0, vy: 0,
                hp: 2, flash: 0, fireTimer: 1.2 + Math.random() * 1.4,
                dirX: Math.random() < 0.5 ? 1 : -1, dirY: 0, alive: true
              });
            }
            if (mode !== "racer") {
              playGrid[y][x] = ".";
            }
          }
        }
      }

      // Maze patrol lane computation
      foes.forEach(f => {
        let lx = f.x;
        while (lx > 0 && playGrid[f.y][lx - 1] !== "#") lx--;
        let rx = f.x;
        while (rx < playGrid[0].length - 1 && playGrid[f.y][rx + 1] !== "#") rx++;
        let ty = f.y;
        while (ty > 0 && playGrid[ty - 1][f.x] !== "#") ty--;
        let by = f.y;
        while (by < playGrid.length - 1 && playGrid[by + 1][f.x] !== "#") by++;

        if (by - ty > rx - lx) {
          f.axis = "y"; f.min = ty; f.max = by;
        } else {
          f.axis = "x"; f.min = lx; f.max = rx;
        }
      });

      const spLen = bfsShortestLen(playGrid, startPos, finishPos);
      rushLimitSec = Math.max(18, Math.round(spLen * 1.45 + 8));

      // Maze hero
      player = { x: startPos.x, y: startPos.y, vx: startPos.x, vy: startPos.y, faceX: 1, faceY: 0, hop: 0 };

      // Racer init: face toward open road
      let initAngle = 0;
      const openDirs = [
        [1, 0, 0],
        [0, 1, Math.PI / 2],
        [-1, 0, Math.PI],
        [0, -1, -Math.PI / 2]
      ];
      for (const [dx, dy, ang] of openDirs) {
        if (!isWallAt(startPos.x + dx, startPos.y + dy)) {
          initAngle = ang;
          break;
        }
      }
      const cp = findCheckpointTile(playGrid, startPos, finishPos);
      car = {
        x: startPos.x + 0.5,
        y: startPos.y + 0.5,
        vx: 0,
        vy: 0,
        angle: initAngle,
        spinTimer: 0,
        boostTimer: 0,
        boostCooldown: 0,
        invuln: 0,
        lap: 1,
        lapsTotal: Math.max(1, Math.min(3, Number(physics.laps) || 1)),
        hitCheckpoint: false,
        checkpoint: cp
      };

      // Platformer init
      plat = {
        x: startPos.x + 0.5,
        y: startPos.y + 0.5,
        vx: 0,
        vy: 0,
        onGround: false,
        coyote: 0,
        jumpsLeft: 2,
        face: 1,
        invuln: 0
      };

      // Blaster init
      ship = {
        x: startPos.x + 0.5,
        y: startPos.y + 0.5,
        faceX: 1,
        faceY: 0,
        fireCd: 0,
        rapidTimer: 0,
        invuln: 0
      };
      foesRemaining = blasterFoes.length;

      emitHud();
    }

    function loadLevel(levelObj) {
      currentLevelObj = levelObj;
      sourceGrid = Array.isArray(levelObj.grid) ? levelObj.grid.slice() : [];
      mode = levelObj.gameMode || "quest";
      if (mode === "custom" && (!levelObj.customGame?.code || !global.SketchArcade)) {
        mode = levelObj.fallbackGenre || "blaster";
      }
      physics = Object.assign(
        { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
        levelObj.physics || {}
      );
      sprites = Object.assign(
        { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
        levelObj.sprites || {}
      );
      buildPlayState();
    }

    function setMode(newMode) {
      mode = newMode || "quest";
      if (mode === "custom" && !currentLevelObj?.customGame?.code) {
        mode = currentLevelObj?.fallbackGenre || "blaster";
      }
      buildPlayState();
    }

    function setInput(name, down) {
      if (mode === "custom" && arcadeHost) {
        arcadeHost.sendInput(name, down);
        return;
      }
      if (name === "action" && down && !held.action) actionQueued = true;
      if ((name === "up" || name === "action") && down && !held[name]) jumpQueued = true;
      if (name in held) held[name] = Boolean(down);
    }

    function triggerAction() {
      if (mode === "custom" && arcadeHost) {
        arcadeHost.triggerAction();
        return;
      }
      actionQueued = true;
      jumpQueued = true;
    }

    function triggerWin(starsOverride) {
      if (finished) return;
      finished = true;
      elapsed = Math.floor((Date.now() - startTs) / 1000);
      const stars =
        starsOverride ??
        (deaths === 0 && (coinsTotal === 0 || coinsGot >= coinsTotal)
          ? 3
          : deaths <= 2
            ? 2
            : 1);
      emitHud();
      callbacks.onWin?.({
        coinsGot,
        coinsTotal,
        deaths,
        timeSec: elapsed,
        stars,
        mode
      });
    }

    function triggerDeath(respawn = true) {
      deaths++;
      const px = isMazeMode() ? player.x + 0.5 : mode === "platformer" ? plat.x : mode === "blaster" ? ship.x : car.x;
      const py = isMazeMode() ? player.y + 0.5 : mode === "platformer" ? plat.y : mode === "blaster" ? ship.y : car.y;
      burst(px, py, "#DE6B7D");
      if (mode === "rush") {
        rushBonusSec -= 2;
        addPopup(px, py, "-2s!", "#DE6B7D");
      }
      if (respawn) {
        if (isMazeMode()) {
          player.x = startPos.x; player.y = startPos.y;
          player.vx = startPos.x; player.vy = startPos.y;
        } else if (mode === "platformer") {
          plat.x = startPos.x + 0.5; plat.y = startPos.y + 0.5;
          plat.vx = 0; plat.vy = 0; plat.invuln = 1.1;
        } else if (mode === "blaster") {
          ship.x = startPos.x + 0.5; ship.y = startPos.y + 0.5;
          ship.invuln = 1.3;
        }
      }
      callbacks.onDeath?.({ deaths });
      emitHud();
    }

    // Discrete step for maze mode + gentle nudge for D-pad taps in 60fps modes
    function step(dx, dy) {
      if (mode === "custom") {
        if (dx < 0) arcadeHost?.sendInput("left", true);
        if (dx > 0) arcadeHost?.sendInput("right", true);
        if (dy < 0) arcadeHost?.sendInput("up", true);
        if (dy > 0) arcadeHost?.sendInput("down", true);
        setTimeout(() => {
          arcadeHost?.sendInput("left", false);
          arcadeHost?.sendInput("right", false);
          arcadeHost?.sendInput("up", false);
          arcadeHost?.sendInput("down", false);
        }, 120);
        return;
      }
      if (finished || !playGrid.length) return;
      if (!isMazeMode()) {
        // Quick tap pulse for touch buttons
        if (dy < 0) jumpQueued = true;
        if (dx < 0) { held.left = true; setTimeout(() => { held.left = false; }, 130); }
        if (dx > 0) { held.right = true; setTimeout(() => { held.right = false; }, 130); }
        if (dy < 0) { held.up = true; setTimeout(() => { held.up = false; }, 130); }
        if (dy > 0) { held.down = true; setTimeout(() => { held.down = false; }, 130); }
        return;
      }

      const nx = player.x + dx;
      const ny = player.y + dy;
      player.faceX = dx;
      player.faceY = dy;
      if (ny < 0 || ny >= playGrid.length || nx < 0 || nx >= playGrid[0].length) return;
      if (playGrid[ny][nx] === "#") return;

      player.x = nx;
      player.y = ny;
      player.hop = 1;

      if (playGrid[ny][nx] === "o") {
        playGrid[ny][nx] = ".";
        coinsGot++;
        burst(nx + 0.5, ny + 0.5, "#E5A93C");
        if (mode === "rush") {
          rushBonusSec += 3;
          addPopup(nx + 0.5, ny + 0.2, "+3s", "#4B9F78");
        } else {
          addPopup(nx + 0.5, ny + 0.2, "+1", "#E5A93C");
        }
        if (mode === "treasure" && coinsGot === coinsTotal) {
          burst(finishPos.x + 0.5, finishPos.y + 0.5, "#4B9F78");
          addPopup(finishPos.x + 0.5, finishPos.y + 0.2, "Unlocked!", "#4B9F78");
        }
      }

      if (foes.some(f => f.x === player.x && f.y === player.y)) {
        triggerDeath(true);
        return;
      }

      if (player.x === finishPos.x && player.y === finishPos.y) {
        if (isGoalLocked()) {
          addPopup(finishPos.x + 0.5, finishPos.y + 0.2, `Need ${coinsTotal - coinsGot} more!`, "#E06448");
        } else {
          burst(nx + 0.5, ny + 0.5, "#4B9F78");
          triggerWin();
          return;
        }
      }
      emitHud();
    }

    function moveFoes() {
      if (finished || !playGrid.length || mode === "custom") return;
      elapsed = Math.floor((Date.now() - startTs) / 1000);

      if (mode === "rush" && rushLimitSec + rushBonusSec - elapsed <= 0) {
        finished = true;
        emitHud();
        callbacks.onLoss?.({
          reason: "Time's up!",
          deaths,
          coinsGot,
          coinsTotal,
          timeSec: elapsed,
          mode
        });
        return;
      }

      if (!isMazeMode()) {
        emitHud();
        return;
      }

      foes.forEach((f, idx) => {
        if (mode === "chase") {
          if ((elapsed + idx) % 3 === 0) return;
          const candidates = [[1, 0], [-1, 0], [0, 1], [0, -1]]
            .map(([dx, dy]) => ({ x: f.x + dx, y: f.y + dy }))
            .filter(
              c =>
                c.y > 0 && c.y < playGrid.length - 1 &&
                c.x > 0 && c.x < playGrid[0].length - 1 &&
                playGrid[c.y][c.x] !== "#" &&
                !(c.x === finishPos.x && c.y === finishPos.y)
            )
            .sort(
              (a, b) =>
                Math.abs(a.x - player.x) + Math.abs(a.y - player.y) -
                (Math.abs(b.x - player.x) + Math.abs(b.y - player.y))
            );
          if (candidates.length) {
            f.x = candidates[0].x;
            f.y = candidates[0].y;
          }
        } else if (f.max > f.min) {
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
        if (f.x === player.x && f.y === player.y) triggerDeath(true);
      });

      emitHud();
    }

    // --- 60FPS UPDATE ROUTINES ---
    function updateRacer(dt) {
      if (car.invuln > 0) car.invuln -= dt;
      if (car.boostCooldown > 0) car.boostCooldown -= dt;
      if (car.boostTimer > 0) car.boostTimer -= dt;

      if (actionQueued && car.boostCooldown <= 0 && car.spinTimer <= 0) {
        car.boostTimer = 0.9;
        car.boostCooldown = 2.6;
        addPopup(car.x, car.y - 0.3, "TURBO!", "#E5A93C");
        burst(car.x, car.y, "#E5A93C");
      }
      actionQueued = false;

      if (car.spinTimer > 0) {
        car.spinTimer -= dt;
        car.angle += 14 * dt;
        car.vx *= Math.pow(0.15, dt);
        car.vy *= Math.pow(0.15, dt);
      } else {
        const steer = (held.right ? 1 : 0) - (held.left ? 1 : 0);
        const curSpd = Math.hypot(car.vx, car.vy);
        const steerRate = (3.4 + Math.min(1.5, curSpd * 0.4)) * (0.85 + 0.15 * physics.drift);
        car.angle += steer * steerRate * dt;

        const gas = (held.up || held.action ? 1 : 0) - (held.down ? 0.65 : 0);
        const accel = (car.boostTimer > 0 ? 18 : 11.5) * physics.speed;
        car.vx += Math.cos(car.angle) * gas * accel * dt;
        car.vy += Math.sin(car.angle) * gas * accel * dt;

        // Lateral drift damping: keeps nose grip while allowing smooth slides
        const fx = Math.cos(car.angle), fy = Math.sin(car.angle);
        const rx = -fy, ry = fx;
        const forwardVel = car.vx * fx + car.vy * fy;
        const sideVel = car.vx * rx + car.vy * ry;
        const grip = Math.pow(0.06 / Math.max(0.5, physics.drift), dt);
        const dampedSide = sideVel * grip;

        if (Math.abs(sideVel) > 1.2 && curSpd > 2.2) {
          skids.push({ x: car.x, y: car.y, life: 45 });
          if (skids.length > 90) skids.shift();
        }
        car.vx = fx * forwardVel + rx * dampedSide;
        car.vy = fy * forwardVel + ry * dampedSide;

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

      if (car.boostTimer > 0 && Math.random() < 0.45) {
        burst(car.x - Math.cos(car.angle) * 0.3, car.y - Math.sin(car.angle) * 0.3, "#F4A261");
      }

      const r = 0.28;
      const nx = car.x + car.vx * dt;
      if (!rectHitsWall(nx, car.y, r, r)) car.x = nx;
      else car.vx = -car.vx * 0.45;

      const ny = car.y + car.vy * dt;
      if (!rectHitsWall(car.x, ny, r, r)) car.y = ny;
      else car.vy = -car.vy * 0.45;

      const tx = Math.floor(car.x);
      const ty = Math.floor(car.y);
      const tileCh = playGrid[ty]?.[tx];
      if (tileCh === "o") {
        playGrid[ty][tx] = ".";
        coinsGot++;
        car.boostTimer = 1.5;
        burst(car.x, car.y, "#E5A93C");
        addPopup(car.x, car.y - 0.3, "NITRO!", "#E5A93C");
        emitHud();
      } else if (tileCh === "x" && car.invuln <= 0) {
        car.spinTimer = 0.45;
        car.invuln = 1.4;
        addPopup(car.x, car.y - 0.3, "SPINOUT!", "#DE6B7D");
        triggerDeath(false);
      }

      if (Math.hypot(car.x - (car.checkpoint.x + 0.5), car.y - (car.checkpoint.y + 0.5)) < 1.35) {
        car.hitCheckpoint = true;
      }

      if (Math.hypot(car.x - (finishPos.x + 0.5), car.y - (finishPos.y + 0.5)) < 0.62) {
        if (car.lapsTotal <= 1 || car.hitCheckpoint) {
          if (car.lap < car.lapsTotal) {
            car.lap++;
            car.hitCheckpoint = false;
            // Restore nitro pads for next lap
            for (let y = 0; y < sourceGrid.length; y++) {
              for (let x = 0; x < sourceGrid[0].length; x++) {
                if (sourceGrid[y][x] === "o") playGrid[y][x] = "o";
              }
            }
            burst(car.x, car.y, "#4B9F78");
            addPopup(car.x, car.y - 0.3, `LAP ${car.lap}/${car.lapsTotal}!`, "#4B9F78");
            emitHud();
          } else {
            burst(car.x, car.y, "#4B9F78");
            triggerWin();
          }
        }
      }
    }

    function updatePlatformer(dt) {
      if (plat.invuln > 0) plat.invuln -= dt;
      const move = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      if (move !== 0) plat.face = move;

      const targetVx = move * 5.2 * physics.speed;
      plat.vx += (targetVx - plat.vx) * Math.min(1, 14 * dt);

      if (plat.onGround) {
        plat.coyote = 0.12;
        plat.jumpsLeft = 2;
      } else if (plat.coyote > 0) {
        plat.coyote -= dt;
      }

      if (jumpQueued || actionQueued) {
        if (plat.coyote > 0 || plat.jumpsLeft > 0) {
          plat.vy = -10.8 * physics.jumpForce;
          plat.onGround = false;
          plat.coyote = 0;
          plat.jumpsLeft = Math.max(0, plat.jumpsLeft - 1);
          burst(plat.x, plat.y + 0.35, "#3BA3C7");
        }
      }
      jumpQueued = false;
      actionQueued = false;

      plat.vy = Math.min(14, plat.vy + 24 * physics.gravity * dt);

      const hw = 0.28, hh = 0.36;
      const nx = plat.x + plat.vx * dt;
      if (!rectHitsWall(nx, plat.y, hw, hh)) {
        plat.x = nx;
      } else {
        plat.vx = 0;
      }

      const ny = plat.y + plat.vy * dt;
      if (!rectHitsWall(plat.x, ny, hw, hh)) {
        plat.y = ny;
        plat.onGround = false;
      } else {
        if (plat.vy > 0) {
          plat.y = Math.floor(ny + hh) - hh - 0.002;
          plat.onGround = true;
        } else {
          plat.y = Math.ceil(ny - hh) + hh + 0.002;
        }
        plat.vy = 0;
      }

      // Collect coins
      const tx = Math.floor(plat.x);
      const ty = Math.floor(plat.y);
      if (playGrid[ty]?.[tx] === "o") {
        playGrid[ty][tx] = ".";
        coinsGot++;
        burst(plat.x, plat.y, "#E5A93C");
        addPopup(plat.x, plat.y - 0.4, "+1", "#E5A93C");
        emitHud();
      }

      // Patrol monsters & head-stomp
      for (const f of platFoes) {
        if (!f.alive) continue;
        const fnx = f.x + f.dir * 1.9 * dt;
        const aheadWall = isWallAt(fnx + f.dir * 0.32, f.y);
        const floorBelow = isWallAt(fnx + f.dir * 0.32, f.y + 0.65);
        if (aheadWall || !floorBelow) f.dir *= -1;
        else f.x = fnx;

        if (Math.abs(plat.x - f.x) < 0.62 && Math.abs(plat.y - f.y) < 0.62) {
          if (plat.vy > 0.8 && plat.y < f.y - 0.12) {
            f.alive = false;
            plat.vy = -8.4 * physics.jumpForce;
            plat.jumpsLeft = 1;
            coinsGot++;
            coinsTotal++;
            burst(f.x, f.y, "#4B9F78");
            addPopup(f.x, f.y - 0.35, "STOMP!", "#4B9F78");
            emitHud();
          } else if (plat.invuln <= 0) {
            triggerDeath(true);
            return;
          }
        }
      }

      if (Math.hypot(plat.x - (finishPos.x + 0.5), plat.y - (finishPos.y + 0.5)) < 0.65) {
        burst(plat.x, plat.y, "#4B9F78");
        triggerWin();
      }
    }

    function spawnPlayerLaser(dirX, dirY) {
      const len = Math.hypot(dirX, dirY) || 1;
      const nx = dirX / len, ny = dirY / len;
      bullets.push({ x: ship.x + nx * 0.35, y: ship.y + ny * 0.35, vx: nx * 13.5, vy: ny * 13.5, life: 1.5 });
      ship.fireCd = (ship.rapidTimer > 0 ? 0.13 : 0.28) / Math.max(0.6, physics.fireRate);
    }

    function updateBlaster(dt) {
      if (ship.invuln > 0) ship.invuln -= dt;
      if (ship.rapidTimer > 0) ship.rapidTimer -= dt;
      if (ship.fireCd > 0) ship.fireCd -= dt;

      const mx = (held.right ? 1 : 0) - (held.left ? 1 : 0);
      const my = (held.down ? 1 : 0) - (held.up ? 1 : 0);
      if (mx !== 0 || my !== 0) {
        const l = Math.hypot(mx, my);
        ship.faceX = mx / l;
        ship.faceY = my / l;
      }

      const spd = 5.0 * physics.speed;
      const hw = 0.28;
      const nx = ship.x + (mx ? (mx / Math.hypot(mx, my)) * spd * dt : 0);
      if (!rectHitsWall(nx, ship.y, hw, hw)) ship.x = nx;
      const ny = ship.y + (my ? (my / Math.hypot(mx, my)) * spd * dt : 0);
      if (!rectHitsWall(ship.x, ny, hw, hw)) ship.y = ny;

      if ((held.action || actionQueued) && ship.fireCd <= 0) {
        spawnPlayerLaser(ship.faceX, ship.faceY);
      }
      actionQueued = false;

      const tx = Math.floor(ship.x), ty = Math.floor(ship.y);
      if (playGrid[ty]?.[tx] === "o") {
        playGrid[ty][tx] = ".";
        coinsGot++;
        ship.rapidTimer = 6.0;
        burst(ship.x, ship.y, "#E5A93C");
        addPopup(ship.x, ship.y - 0.35, "RAPID FIRE!", "#E5A93C");
        emitHud();
      }

      // Player lasers
      bullets = bullets.filter(b => {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || isWallAt(b.x, b.y)) {
          burst(b.x, b.y, "#3BA3C7");
          return false;
        }
        for (const f of blasterFoes) {
          if (f.alive && Math.hypot(b.x - f.x, b.y - f.y) < 0.45) {
            f.hp--;
            f.flash = 0.14;
            burst(b.x, b.y, "#DE6B7D");
            if (f.hp <= 0) {
              f.alive = false;
              foesRemaining = blasterFoes.filter(k => k.alive).length;
              addPopup(f.x, f.y - 0.3, foesRemaining === 0 ? "GATE OPEN!" : "BLAST!", "#4B9F78");
              emitHud();
            }
            return false;
          }
        }
        return true;
      });

      // Foe patrol + plasma fire
      for (const f of blasterFoes) {
        if (!f.alive) continue;
        if (f.flash > 0) f.flash -= dt;
        const fnx = f.x + f.dirX * 1.6 * dt;
        const fny = f.y + f.dirY * 1.6 * dt;
        if (rectHitsWall(fnx, fny, 0.3, 0.3)) {
          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          const pick = dirs[Math.floor(Math.random() * dirs.length)];
          f.dirX = pick[0]; f.dirY = pick[1];
        } else {
          f.x = fnx; f.y = fny;
        }
        f.fireTimer -= dt;
        if (f.fireTimer <= 0) {
          f.fireTimer = 2.1 + Math.random() * 1.3;
          const dx = ship.x - f.x, dy = ship.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 8.5) {
            foeBullets.push({ x: f.x, y: f.y, vx: (dx / d) * 4.2, vy: (dy / d) * 4.2, life: 2.5 });
          }
        }
        if (ship.invuln <= 0 && Math.hypot(ship.x - f.x, ship.y - f.y) < 0.55) {
          triggerDeath(true);
          return;
        }
      }

      foeBullets = foeBullets.filter(b => {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || isWallAt(b.x, b.y)) return false;
        if (ship.invuln <= 0 && Math.hypot(b.x - ship.x, b.y - ship.y) < 0.36) {
          triggerDeath(true);
          return false;
        }
        return true;
      });

      if (Math.hypot(ship.x - (finishPos.x + 0.5), ship.y - (finishPos.y + 0.5)) < 0.62) {
        if (foesRemaining > 0) {
          if (Math.random() < 0.08) addPopup(finishPos.x + 0.5, finishPos.y + 0.2, `Blast ${foesRemaining} left!`, "#E06448");
        } else {
          burst(ship.x, ship.y, "#4B9F78");
          triggerWin();
        }
      }
    }

    // --- DRAWING ---
    function drawEmoji(emoji, x, y, pxSize) {
      ctx.save();
      ctx.font = `${Math.round(pxSize)}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(emoji, x, y);
      ctx.restore();
    }

    function draw(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
      lastFrameTs = ts;

      if (mode === "custom" || !playGrid.length) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      if (!finished) {
        if (mode === "racer") updateRacer(dt);
        else if (mode === "platformer") updatePlatformer(dt);
        else if (mode === "blaster") updateBlaster(dt);
      }

      const rows = playGrid.length;
      const cols = playGrid[0].length;
      const { tile, offX, offY } = getLayout();
      const st = getComputedStyle(document.body);
      const wallTop = st.getPropertyValue("--wall-top").trim() || "#7C74BD";
      const wallFront = st.getPropertyValue("--wall-front").trim() || "#5E569E";
      const floorA = st.getPropertyValue("--floor-a").trim() || "#FAF9FE";
      const floorB = st.getPropertyValue("--floor-b").trim() || "#F0EEF8";
      const heroCol = st.getPropertyValue("--hero").trim() || "#3BA3C7";
      const foeCol = st.getPropertyValue("--foe").trim() || "#DE6B7D";
      const goldCol = st.getPropertyValue("--gold").trim() || "#E5A93C";
      const sageCol = st.getPropertyValue("--sage").trim() || "#4B9F78";

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background / floor by genre
      if (mode === "platformer") {
        const grad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        grad.addColorStop(0, "#DFF3FF");
        grad.addColorStop(1, floorA);
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      } else if (mode === "racer") {
        ctx.fillStyle = "#3A3C49";
        ctx.fillRect(offX, offY, cols * tile, rows * tile);
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = 1;
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            if (playGrid[y][x] !== "#") {
              ctx.strokeRect(offX + x * tile, offY + y * tile, tile, tile);
            }
          }
        }
      } else {
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            ctx.fillStyle = (x + y) % 2 === 0 ? floorA : floorB;
            ctx.fillRect(offX + x * tile, offY + y * tile, tile, tile);
          }
        }
      }

      // Racer skid marks + checkpoint
      if (mode === "racer") {
        skids = skids.filter(s => s.life > 0);
        skids.forEach(s => {
          s.life--;
          ctx.fillStyle = `rgba(20, 20, 26, ${(s.life / 45) * 0.45})`;
          ctx.fillRect(offX + s.x * tile - 2, offY + s.y * tile - 2, 4, 4);
        });
        if (car.lapsTotal > 1) {
          const cpx = offX + (car.checkpoint.x + 0.5) * tile;
          const cpy = offY + (car.checkpoint.y + 0.5) * tile;
          ctx.strokeStyle = car.hitCheckpoint ? sageCol : "rgba(255,255,255,0.4)";
          ctx.lineWidth = 2;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(cpx, cpy, tile * 0.45, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }

      // Maze patrol tracks
      if (isMazeMode() && mode !== "chase") {
        foes.forEach(f => {
          if (f.max > f.min) {
            ctx.save();
            ctx.strokeStyle = "rgba(35, 34, 43, 0.14)";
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
      }

      // 2.5D Walls, Pickups, Oil Slicks, Goal
      const bevel = Math.max(4, Math.round(tile * 0.14));
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const px = offX + x * tile;
          const py = offY + y * tile;
          const ch = playGrid[y][x];
          if (ch === "#") {
            ctx.fillStyle = "rgba(35, 34, 43, 0.12)";
            ctx.beginPath();
            ctx.roundRect(px + 2, py + 4, tile - 4, tile - 3, 6);
            ctx.fill();

            ctx.fillStyle = wallFront;
            ctx.beginPath();
            ctx.roundRect(px + 2, py + 2, tile - 4, tile - 4, 6);
            ctx.fill();

            ctx.fillStyle = wallTop;
            ctx.beginPath();
            ctx.roundRect(px + 2, py + 1, tile - 4, tile - bevel - 2, 6);
            ctx.fill();
          } else if (ch === "o") {
            const spin = Math.max(0.32, Math.abs(Math.cos(ts / 340 + x * 0.7)));
            const bob = Math.sin(ts / 240 + x) * 2.4;
            ctx.save();
            ctx.translate(px + tile / 2, py + tile / 2 + bob);
            ctx.scale(spin, 1);
            ctx.fillStyle = "rgba(229, 169, 60, 0.24)";
            ctx.beginPath();
            ctx.arc(0, 0, tile * 0.28, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = goldCol;
            ctx.lineWidth = Math.max(3, tile * 0.1);
            ctx.beginPath();
            ctx.arc(0, 0, tile * 0.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (ch === "x" && mode === "racer") {
            ctx.fillStyle = "rgba(25, 25, 32, 0.85)";
            ctx.beginPath();
            ctx.ellipse(px + tile / 2, py + tile / 2, tile * 0.34, tile * 0.24, 0.3, 0, Math.PI * 2);
            ctx.fill();
            drawEmoji(sprites.foe || "🛢️", px + tile / 2, py + tile / 2, tile * 0.44);
          } else if (ch === "F") {
            const cx = px + tile / 2;
            const cy = py + tile / 2;
            const locked = isGoalLocked();
            const pulse = 1 + Math.sin(ts / 260) * 0.08;
            ctx.strokeStyle = locked ? "rgba(224, 100, 72, 0.5)" : "rgba(75, 159, 120, 0.45)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, tile * 0.34 * pulse, 0, Math.PI * 2);
            ctx.stroke();

            if (locked) {
              ctx.fillStyle = "#E06448";
              ctx.beginPath();
              ctx.roundRect(cx - tile * 0.16, cy - tile * 0.04, tile * 0.32, tile * 0.25, 4);
              ctx.fill();
              ctx.strokeStyle = "#23222B";
              ctx.lineWidth = 2.2;
              ctx.beginPath();
              ctx.arc(cx, cy - tile * 0.06, tile * 0.11, Math.PI, 0);
              ctx.stroke();
            } else {
              drawEmoji(sprites.goal || "🏁", cx, cy, tile * 0.56);
            }
          }
        }
      }

      // Genre Entities
      if (isMazeMode()) {
        foes.forEach((f, idx) => {
          f.vx += (f.x - f.vx) * 0.24;
          f.vy += (f.y - f.vy) * 0.24;
          const fx = offX + (f.vx + 0.5) * tile;
          const fy = offY + (f.vy + 0.52) * tile + Math.abs(Math.sin(ts / 180 + idx)) * -2.5;
          ctx.fillStyle = foeCol;
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.28, 0, Math.PI * 2);
          ctx.fill();
          drawEmoji(sprites.foe || "👾", fx, fy, tile * 0.44);
        });

        player.vx += (player.x - player.vx) * 0.28;
        player.vy += (player.y - player.vy) * 0.28;
        player.hop = Math.max(0, player.hop - 0.09);
        const hopOffset = Math.sin(player.hop * Math.PI) * (tile * 0.16);
        const px = offX + (player.vx + 0.5) * tile;
        const py = offY + (player.vy + 0.5) * tile - hopOffset;
        ctx.fillStyle = heroCol;
        ctx.beginPath();
        ctx.arc(px, py, tile * 0.31, 0, Math.PI * 2);
        ctx.fill();
        drawEmoji(sprites.hero || "🦊", px, py, tile * 0.46);
      } else if (mode === "racer") {
        const cx = offX + car.x * tile;
        const cy = offY + car.y * tile;
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(car.angle);
        ctx.fillStyle = car.boostTimer > 0 ? "#F4A261" : heroCol;
        ctx.beginPath();
        ctx.roundRect(-tile * 0.34, -tile * 0.22, tile * 0.68, tile * 0.44, 6);
        ctx.fill();
        ctx.fillStyle = "#fff";
        ctx.fillRect(tile * 0.08, -tile * 0.14, tile * 0.16, tile * 0.28);
        ctx.restore();
      } else if (mode === "platformer") {
        platFoes.forEach(f => {
          if (!f.alive) return;
          const fx = offX + f.x * tile;
          const fy = offY + f.y * tile;
          ctx.fillStyle = foeCol;
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.3, 0, Math.PI * 2);
          ctx.fill();
          drawEmoji(sprites.foe || "👾", fx, fy, tile * 0.46);
        });
        const px = offX + plat.x * tile;
        const py = offY + plat.y * tile;
        if (plat.invuln <= 0 || Math.floor(plat.invuln * 12) % 2 === 0) {
          ctx.fillStyle = heroCol;
          ctx.beginPath();
          ctx.arc(px, py, tile * 0.32, 0, Math.PI * 2);
          ctx.fill();
          drawEmoji(sprites.hero || "🐸", px, py, tile * 0.5);
        }
      } else if (mode === "blaster") {
        blasterFoes.forEach(f => {
          if (!f.alive) return;
          const fx = offX + f.x * tile;
          const fy = offY + f.y * tile;
          ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : foeCol;
          ctx.beginPath();
          ctx.arc(fx, fy, tile * 0.32, 0, Math.PI * 2);
          ctx.fill();
          drawEmoji(sprites.foe || "🛸", fx, fy, tile * 0.48);
        });
        bullets.forEach(b => {
          ctx.fillStyle = "#3BA3C7";
          ctx.beginPath();
          ctx.arc(offX + b.x * tile, offY + b.y * tile, 4.5, 0, Math.PI * 2);
          ctx.fill();
        });
        foeBullets.forEach(b => {
          ctx.fillStyle = "#DE6B7D";
          ctx.beginPath();
          ctx.arc(offX + b.x * tile, offY + b.y * tile, 4.5, 0, Math.PI * 2);
          ctx.fill();
        });
        const sx = offX + ship.x * tile;
        const sy = offY + ship.y * tile;
        if (ship.invuln <= 0 || Math.floor(ship.invuln * 12) % 2 === 0) {
          ctx.fillStyle = ship.rapidTimer > 0 ? "#E5A93C" : heroCol;
          ctx.beginPath();
          ctx.arc(sx, sy, tile * 0.34, 0, Math.PI * 2);
          ctx.fill();
          drawEmoji(sprites.hero || "🚀", sx, sy, tile * 0.5);
        }
      }

      // Particles & Popups
      particles = particles.filter(p => p.life > 0);
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy; p.life--;
        ctx.globalAlpha = p.life / 24;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      popups = popups.filter(p => p.life > 0);
      popups.forEach(p => {
        p.y -= 0.7; p.life--;
        ctx.globalAlpha = Math.min(1, p.life / 16);
        ctx.fillStyle = p.color;
        ctx.font = "700 13px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
        ctx.globalAlpha = 1;
      });

      rafId = requestAnimationFrame(draw);
    }

    // Touch swipe (maze) & canvas tap/aim (60fps modes)
    let touchOrigin = null;
    function onPointerDown(e) {
      const r = canvas.getBoundingClientRect();
      const cx = ((e.clientX - r.left) / Math.max(1, r.width)) * canvas.width;
      const cy = ((e.clientY - r.top) / Math.max(1, r.height)) * canvas.height;
      touchOrigin = { x: e.clientX, y: e.clientY };

      if (mode === "blaster") {
        const { tile, offX, offY } = getLayout();
        const gx = (cx - offX) / tile;
        const gy = (cy - offY) / tile;
        const dx = gx - ship.x;
        const dy = gy - ship.y;
        const d = Math.hypot(dx, dy) || 1;
        ship.faceX = dx / d;
        ship.faceY = dy / d;
        spawnPlayerLaser(dx, dy);
      } else if (mode === "platformer") {
        if (cy < canvas.height * 0.55) jumpQueued = true;
      } else if (mode === "racer") {
        actionQueued = true;
      }
    }
    function onPointerUp(e) {
      if (!touchOrigin) return;
      const dx = e.clientX - touchOrigin.x;
      const dy = e.clientY - touchOrigin.y;
      touchOrigin = null;
      if (Math.hypot(dx, dy) < 18 || !isMazeMode()) return;
      if (Math.abs(dx) > Math.abs(dy)) step(dx > 0 ? 1 : -1, 0);
      else step(0, dy > 0 ? 1 : -1);
    }
    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointerup", onPointerUp);

    rafId = requestAnimationFrame(draw);
    tickId = setInterval(moveFoes, 440);

    return {
      loadLevel,
      step,
      setInput,
      triggerAction,
      setMode,
      restart: () => {
        if (mode === "custom" && arcadeHost) arcadeHost.restart();
        else buildPlayState();
      },
      getStats: () => {
        if (mode === "custom" && arcadeHost) return arcadeHost.getStats();
        return { coinsGot, coinsTotal, deaths, timeSec: elapsed, mode, finished };
      },
      destroy: () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (tickId) clearInterval(tickId);
        arcadeHost?.destroy();
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointerup", onPointerUp);
      }
    };
  }

  global.SketchGame = { mount };
})(window);
