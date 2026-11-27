/**
 * Sketch-to-Play Space Blaster Mode (60fps)
 * Registered on window.SketchModes.blaster.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  function spawnPlayerLaser(S, dirX, dirY) {
    const len = Math.hypot(dirX, dirY) || 1;
    const nx = dirX / len;
    const ny = dirY / len;
    S.bullets.push({
      x: S.ship.x + nx * 0.35,
      y: S.ship.y + ny * 0.35,
      vx: nx * 13.5,
      vy: ny * 13.5,
      life: 1.5
    });
    S.ship.fireCd = (S.ship.rapidTimer > 0 ? 0.13 : 0.28) / Math.max(0.6, S.physics.fireRate);
  }

  global.SketchModes.blaster = {
    init(S, api, spawnedFoes) {
      S.bullets = [];
      S.foeBullets = [];
      S.blasterFoes = spawnedFoes.map(f => ({
        x: f.x + 0.5,
        y: f.y + 0.5,
        vx: 0,
        vy: 0,
        hp: 2,
        flash: 0,
        fireTimer: 1.2 + Math.random() * 1.4,
        dirX: Math.random() < 0.5 ? 1 : -1,
        dirY: 0,
        alive: true
      }));
      S.ship = {
        x: S.startPos.x + 0.5,
        y: S.startPos.y + 0.5,
        faceX: 1,
        faceY: 0,
        fireCd: 0,
        rapidTimer: 0,
        invuln: 0
      };
      S.foesRemaining = S.blasterFoes.length;
    },

    isGoalLocked(S) {
      return S.foesRemaining > 0;
    },

    getHudExtras(S) {
      return {
        foesRemaining: S.foesRemaining
      };
    },

    getHeroPos(S) {
      return { x: S.ship.x, y: S.ship.y };
    },

    onDeath(S, api, respawn) {
      if (respawn) {
        S.ship.x = S.startPos.x + 0.5;
        S.ship.y = S.startPos.y + 0.5;
        S.ship.invuln = 1.3;
      }
    },

    onAction() {},

    onPointerDown(S, api, info) {
      const { tile, offX, offY } = info.layout;
      const gx = (info.cx - offX) / tile;
      const gy = (info.cy - offY) / tile;
      const dx = gx - S.ship.x;
      const dy = gy - S.ship.y;
      const d = Math.hypot(dx, dy) || 1;
      S.ship.faceX = dx / d;
      S.ship.faceY = dy / d;
      spawnPlayerLaser(S, dx, dy);
    },

    update(S, api, dt) {
      const ship = S.ship;
      const held = S.held;
      const physics = S.physics;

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
      if (!api.rectHitsWall(nx, ship.y, hw, hw)) ship.x = nx;
      const ny = ship.y + (my ? (my / Math.hypot(mx, my)) * spd * dt : 0);
      if (!api.rectHitsWall(ship.x, ny, hw, hw)) ship.y = ny;

      if ((held.action || S.actionQueued) && ship.fireCd <= 0) {
        spawnPlayerLaser(S, ship.faceX, ship.faceY);
      }
      S.actionQueued = false;

      const tx = Math.floor(ship.x);
      const ty = Math.floor(ship.y);
      if (S.playGrid[ty]?.[tx] === "o") {
        S.playGrid[ty][tx] = ".";
        S.coinsGot++;
        ship.rapidTimer = 6.0;
        api.burst(ship.x, ship.y, "#E5A93C");
        api.addPopup(ship.x, ship.y - 0.35, "RAPID FIRE!", "#E5A93C");
        api.emitHud();
      }

      // Player lasers
      S.bullets = S.bullets.filter(b => {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || api.isWallAt(b.x, b.y)) {
          api.burst(b.x, b.y, "#3BA3C7");
          return false;
        }
        for (const f of S.blasterFoes) {
          if (f.alive && Math.hypot(b.x - f.x, b.y - f.y) < 0.45) {
            f.hp--;
            f.flash = 0.14;
            api.burst(b.x, b.y, "#DE6B7D");
            if (f.hp <= 0) {
              f.alive = false;
              S.foesRemaining = S.blasterFoes.filter(k => k.alive).length;
              api.addPopup(f.x, f.y - 0.3, S.foesRemaining === 0 ? "GATE OPEN!" : "BLAST!", "#4B9F78");
              api.emitHud();
            }
            return false;
          }
        }
        return true;
      });

      // Foe patrol + plasma fire
      for (const f of S.blasterFoes) {
        if (!f.alive) continue;
        if (f.flash > 0) f.flash -= dt;
        const fnx = f.x + f.dirX * 1.6 * dt;
        const fny = f.y + f.dirY * 1.6 * dt;
        if (api.rectHitsWall(fnx, fny, 0.3, 0.3)) {
          const dirs = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
          ];
          const pick = dirs[Math.floor(Math.random() * dirs.length)];
          f.dirX = pick[0];
          f.dirY = pick[1];
        } else {
          f.x = fnx;
          f.y = fny;
        }
        f.fireTimer -= dt;
        if (f.fireTimer <= 0) {
          f.fireTimer = 2.1 + Math.random() * 1.3;
          const dx = ship.x - f.x;
          const dy = ship.y - f.y;
          const d = Math.hypot(dx, dy) || 1;
          if (d < 8.5) {
            S.foeBullets.push({ x: f.x, y: f.y, vx: (dx / d) * 4.2, vy: (dy / d) * 4.2, life: 2.5 });
          }
        }
        if (ship.invuln <= 0 && Math.hypot(ship.x - f.x, ship.y - f.y) < 0.55) {
          api.triggerDeath(true);
          return;
        }
      }

      S.foeBullets = S.foeBullets.filter(b => {
        b.life -= dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;
        if (b.life <= 0 || api.isWallAt(b.x, b.y)) return false;
        if (ship.invuln <= 0 && Math.hypot(b.x - ship.x, b.y - ship.y) < 0.36) {
          api.triggerDeath(true);
          return false;
        }
        return true;
      });

      if (Math.hypot(ship.x - (S.finishPos.x + 0.5), ship.y - (S.finishPos.y + 0.5)) < 0.62) {
        if (S.foesRemaining > 0) {
          if (Math.random() < 0.08) {
            api.addPopup(S.finishPos.x + 0.5, S.finishPos.y + 0.2, `Blast ${S.foesRemaining} left!`, "#E06448");
          }
        } else {
          api.burst(ship.x, ship.y, "#4B9F78");
          api.triggerWin();
        }
      }
    },

    drawActors(S, api, ctx, layout, colors) {
      const { tile, offX, offY } = layout;
      S.blasterFoes.forEach(f => {
        if (!f.alive) return;
        const fx = offX + f.x * tile;
        const fy = offY + f.y * tile;
        ctx.fillStyle = f.flash > 0 ? "#FFFFFF" : colors.foeCol;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * 0.32, 0, Math.PI * 2);
        ctx.fill();
        api.drawEmoji(S.sprites.foe || "🛸", fx, fy, tile * 0.48);
      });
      S.bullets.forEach(b => {
        ctx.fillStyle = "#3BA3C7";
        ctx.beginPath();
        ctx.arc(offX + b.x * tile, offY + b.y * tile, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
      S.foeBullets.forEach(b => {
        ctx.fillStyle = "#DE6B7D";
        ctx.beginPath();
        ctx.arc(offX + b.x * tile, offY + b.y * tile, 4.5, 0, Math.PI * 2);
        ctx.fill();
      });
      const sx = offX + S.ship.x * tile;
      const sy = offY + S.ship.y * tile;
      if (S.ship.invuln <= 0 || Math.floor(S.ship.invuln * 12) % 2 === 0) {
        ctx.fillStyle = S.ship.rapidTimer > 0 ? "#E5A93C" : colors.heroCol;
        ctx.beginPath();
        ctx.arc(sx, sy, tile * 0.34, 0, Math.PI * 2);
        ctx.fill();
        api.drawEmoji(S.sprites.hero || "🚀", sx, sy, tile * 0.5);
      }
    }
  };
})(window);
