/**
 * Sketch-to-Play Side-View Platformer Mode (60fps)
 * Registered on window.SketchModes.platformer.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  global.SketchModes.platformer = {
    init(S, api, spawnedFoes) {
      S.platFoes = spawnedFoes.map(f => ({
        x: f.x + 0.5,
        y: f.y + 0.5,
        dir: 1,
        alive: true
      }));
      S.plat = {
        x: S.startPos.x + 0.5,
        y: S.startPos.y + 0.5,
        vx: 0,
        vy: 0,
        onGround: false,
        coyote: 0,
        jumpsLeft: 2,
        face: 1,
        invuln: 0
      };
    },

    getHeroPos(S) {
      return { x: S.plat.x, y: S.plat.y };
    },

    onDeath(S, api, respawn) {
      if (respawn) {
        S.plat.x = S.startPos.x + 0.5;
        S.plat.y = S.startPos.y + 0.5;
        S.plat.vx = 0;
        S.plat.vy = 0;
        S.plat.invuln = 1.1;
      }
    },

    onAction() {},

    onPointerDown(S, api, info) {
      if (info.cy < S.canvas.height * 0.55) S.jumpQueued = true;
    },

    update(S, api, dt) {
      const plat = S.plat;
      const held = S.held;
      const physics = S.physics;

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

      if (S.jumpQueued || S.actionQueued) {
        if (plat.coyote > 0 || plat.jumpsLeft > 0) {
          plat.vy = -10.8 * physics.jumpForce;
          plat.onGround = false;
          plat.coyote = 0;
          plat.jumpsLeft = Math.max(0, plat.jumpsLeft - 1);
          api.burst(plat.x, plat.y + 0.35, "#3BA3C7");
        }
      }
      S.jumpQueued = false;
      S.actionQueued = false;

      plat.vy = Math.min(14, plat.vy + 24 * physics.gravity * dt);

      const hw = 0.28;
      const hh = 0.36;
      const nx = plat.x + plat.vx * dt;
      if (!api.rectHitsWall(nx, plat.y, hw, hh)) {
        plat.x = nx;
      } else {
        plat.vx = 0;
      }

      const ny = plat.y + plat.vy * dt;
      if (!api.rectHitsWall(plat.x, ny, hw, hh)) {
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
      if (S.playGrid[ty]?.[tx] === "o") {
        S.playGrid[ty][tx] = ".";
        S.coinsGot++;
        api.burst(plat.x, plat.y, "#E5A93C");
        api.addPopup(plat.x, plat.y - 0.4, "+1", "#E5A93C");
        api.emitHud();
      }

      // Patrol monsters & head-stomp
      for (const f of S.platFoes) {
        if (!f.alive) continue;
        const fnx = f.x + f.dir * 1.9 * dt;
        const aheadWall = api.isWallAt(fnx + f.dir * 0.32, f.y);
        const floorBelow = api.isWallAt(fnx + f.dir * 0.32, f.y + 0.65);
        if (aheadWall || !floorBelow) f.dir *= -1;
        else f.x = fnx;

        if (Math.abs(plat.x - f.x) < 0.62 && Math.abs(plat.y - f.y) < 0.62) {
          if (plat.vy > 0.8 && plat.y < f.y - 0.12) {
            f.alive = false;
            plat.vy = -8.4 * physics.jumpForce;
            plat.jumpsLeft = 1;
            S.coinsGot++;
            S.coinsTotal++;
            api.burst(f.x, f.y, "#4B9F78");
            api.addPopup(f.x, f.y - 0.35, "STOMP!", "#4B9F78");
            api.emitHud();
          } else if (plat.invuln <= 0) {
            api.triggerDeath(true);
            return;
          }
        }
      }

      if (Math.hypot(plat.x - (S.finishPos.x + 0.5), plat.y - (S.finishPos.y + 0.5)) < 0.65) {
        api.burst(plat.x, plat.y, "#4B9F78");
        api.triggerWin();
      }
    },

    drawBackground(S, api, ctx, layout, colors) {
      const grad = ctx.createLinearGradient(0, 0, 0, S.canvas.height);
      grad.addColorStop(0, "#DFF3FF");
      grad.addColorStop(1, colors.floorA);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, S.canvas.width, S.canvas.height);
    },

    drawActors(S, api, ctx, layout, colors) {
      const { tile, offX, offY } = layout;
      S.platFoes.forEach(f => {
        if (!f.alive) return;
        const fx = offX + f.x * tile;
        const fy = offY + f.y * tile;
        ctx.fillStyle = colors.foeCol;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * 0.3, 0, Math.PI * 2);
        ctx.fill();
        api.drawEmoji(S.sprites.foe || "👾", fx, fy, tile * 0.46);
      });
      const px = offX + S.plat.x * tile;
      const py = offY + S.plat.y * tile;
      if (S.plat.invuln <= 0 || Math.floor(S.plat.invuln * 12) % 2 === 0) {
        ctx.fillStyle = colors.heroCol;
        ctx.beginPath();
        ctx.arc(px, py, tile * 0.32, 0, Math.PI * 2);
        ctx.fill();
        api.drawEmoji(S.sprites.hero || "🐸", px, py, tile * 0.5);
      }
    }
  };
})(window);
