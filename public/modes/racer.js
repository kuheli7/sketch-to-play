/**
 * Sketch-to-Play Drift Racer Mode (60fps)
 * Registered on window.SketchModes.racer.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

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

  global.SketchModes.racer = {
    keepFoeTiles: true,

    init(S, api) {
      let initAngle = 0;
      const openDirs = [
        [1, 0, 0],
        [0, 1, Math.PI / 2],
        [-1, 0, Math.PI],
        [0, -1, -Math.PI / 2]
      ];
      for (const [dx, dy, ang] of openDirs) {
        if (!api.isWallAt(S.startPos.x + dx, S.startPos.y + dy)) {
          initAngle = ang;
          break;
        }
      }
      const cp = findCheckpointTile(S.playGrid, S.startPos, S.finishPos);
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
        lap: 1,
        lapsTotal: Math.max(1, Math.min(3, Number(S.physics.laps) || 1)),
        hitCheckpoint: false,
        checkpoint: cp
      };
    },

    getHudExtras(S) {
      return {
        lap: S.car ? S.car.lap : null,
        lapsTotal: S.car ? S.car.lapsTotal : null
      };
    },

    getHeroPos(S) {
      return { x: S.car.x, y: S.car.y };
    },

    onAction() {},

    onPointerDown(S) {
      S.actionQueued = true;
    },

    update(S, api, dt) {
      const car = S.car;
      const held = S.held;
      const physics = S.physics;

      if (car.invuln > 0) car.invuln -= dt;
      if (car.boostCooldown > 0) car.boostCooldown -= dt;
      if (car.boostTimer > 0) car.boostTimer -= dt;

      if (S.actionQueued && car.boostCooldown <= 0 && car.spinTimer <= 0) {
        car.boostTimer = 0.9;
        car.boostCooldown = 2.6;
        api.addPopup(car.x, car.y - 0.3, "TURBO!", "#E5A93C");
        api.burst(car.x, car.y, "#E5A93C");
      }
      S.actionQueued = false;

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
        const fx = Math.cos(car.angle);
        const fy = Math.sin(car.angle);
        const rx = -fy;
        const ry = fx;
        const forwardVel = car.vx * fx + car.vy * fy;
        const sideVel = car.vx * rx + car.vy * ry;
        const grip = Math.pow(0.06 / Math.max(0.5, physics.drift), dt);
        const dampedSide = sideVel * grip;

        if (Math.abs(sideVel) > 1.2 && curSpd > 2.2) {
          S.skids.push({ x: car.x, y: car.y, life: 45 });
          if (S.skids.length > 90) S.skids.shift();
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
        api.burst(car.x - Math.cos(car.angle) * 0.3, car.y - Math.sin(car.angle) * 0.3, "#F4A261");
      }

      const r = 0.28;
      const nx = car.x + car.vx * dt;
      if (!api.rectHitsWall(nx, car.y, r, r)) car.x = nx;
      else car.vx = -car.vx * 0.45;

      const ny = car.y + car.vy * dt;
      if (!api.rectHitsWall(car.x, ny, r, r)) car.y = ny;
      else car.vy = -car.vy * 0.45;

      const tx = Math.floor(car.x);
      const ty = Math.floor(car.y);
      const tileCh = S.playGrid[ty]?.[tx];
      if (tileCh === "o") {
        S.playGrid[ty][tx] = ".";
        S.coinsGot++;
        car.boostTimer = 1.5;
        api.burst(car.x, car.y, "#E5A93C");
        api.addPopup(car.x, car.y - 0.3, "NITRO!", "#E5A93C");
        api.emitHud();
      } else if (tileCh === "x" && car.invuln <= 0) {
        car.spinTimer = 0.45;
        car.invuln = 1.4;
        api.addPopup(car.x, car.y - 0.3, "SPINOUT!", "#DE6B7D");
        api.triggerDeath(false);
      }

      if (Math.hypot(car.x - (car.checkpoint.x + 0.5), car.y - (car.checkpoint.y + 0.5)) < 1.35) {
        car.hitCheckpoint = true;
      }

      if (Math.hypot(car.x - (S.finishPos.x + 0.5), car.y - (S.finishPos.y + 0.5)) < 0.62) {
        if (car.lapsTotal <= 1 || car.hitCheckpoint) {
          if (car.lap < car.lapsTotal) {
            car.lap++;
            car.hitCheckpoint = false;
            // Restore nitro pads for next lap
            for (let y = 0; y < S.sourceGrid.length; y++) {
              for (let x = 0; x < S.sourceGrid[0].length; x++) {
                if (S.sourceGrid[y][x] === "o") S.playGrid[y][x] = "o";
              }
            }
            api.burst(car.x, car.y, "#4B9F78");
            api.addPopup(car.x, car.y - 0.3, `LAP ${car.lap}/${car.lapsTotal}!`, "#4B9F78");
            api.emitHud();
          } else {
            api.burst(car.x, car.y, "#4B9F78");
            api.triggerWin();
          }
        }
      }
    },

    drawBackground(S, api, ctx, layout) {
      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const { tile, offX, offY } = layout;
      ctx.fillStyle = "#3A3C49";
      ctx.fillRect(offX, offY, cols * tile, rows * tile);
      ctx.strokeStyle = "rgba(255,255,255,0.08)";
      ctx.lineWidth = 1;
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          if (S.playGrid[y][x] !== "#") {
            ctx.strokeRect(offX + x * tile, offY + y * tile, tile, tile);
          }
        }
      }
    },

    drawUnderTiles(S, api, ctx, layout, colors) {
      const { tile, offX, offY } = layout;
      S.skids = S.skids.filter(s => s.life > 0);
      S.skids.forEach(s => {
        s.life--;
        ctx.fillStyle = `rgba(20, 20, 26, ${(s.life / 45) * 0.45})`;
        ctx.fillRect(offX + s.x * tile - 2, offY + s.y * tile - 2, 4, 4);
      });
      if (S.car.lapsTotal > 1) {
        const cpx = offX + (S.car.checkpoint.x + 0.5) * tile;
        const cpy = offY + (S.car.checkpoint.y + 0.5) * tile;
        ctx.strokeStyle = S.car.hitCheckpoint ? colors.sageCol : "rgba(255,255,255,0.4)";
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.arc(cpx, cpy, tile * 0.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    },

    drawTile(S, api, ctx, ch, x, y, px, py, tile) {
      if (ch !== "x") return false;
      ctx.fillStyle = "rgba(25, 25, 32, 0.85)";
      ctx.beginPath();
      ctx.ellipse(px + tile / 2, py + tile / 2, tile * 0.34, tile * 0.24, 0.3, 0, Math.PI * 2);
      ctx.fill();
      api.drawEmoji(S.sprites.foe || "🛢️", px + tile / 2, py + tile / 2, tile * 0.44);
      return true;
    },

    drawActors(S, api, ctx, layout, colors) {
      const { tile, offX, offY } = layout;
      const car = S.car;
      const cx = offX + car.x * tile;
      const cy = offY + car.y * tile;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(car.angle);
      ctx.fillStyle = car.boostTimer > 0 ? "#F4A261" : colors.heroCol;
      ctx.beginPath();
      ctx.roundRect(-tile * 0.34, -tile * 0.22, tile * 0.68, tile * 0.44, 6);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillRect(tile * 0.08, -tile * 0.14, tile * 0.16, tile * 0.28);
      ctx.restore();
    }
  };
})(window);
