/**
 * Sketch-to-Play Maze Modes (quest, treasure, chase, rush)
 * Registered on window.SketchModes.
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  const mazeMode = {
    isDiscreteMaze: true,

    init(S, api, spawnedFoes) {
      S.foes = spawnedFoes.map(f => ({
        x: f.x,
        y: f.y,
        vx: f.x,
        vy: f.y,
        axis: "x",
        min: f.x,
        max: f.x,
        dir: 1
      }));

      // Maze patrol lane computation
      S.foes.forEach(f => {
        let lx = f.x;
        while (lx > 0 && S.playGrid[f.y][lx - 1] !== "#") lx--;
        let rx = f.x;
        while (rx < S.playGrid[0].length - 1 && S.playGrid[f.y][rx + 1] !== "#") rx++;
        let ty = f.y;
        while (ty > 0 && S.playGrid[ty - 1][f.x] !== "#") ty--;
        let by = f.y;
        while (by < S.playGrid.length - 1 && S.playGrid[by + 1][f.x] !== "#") by++;

        if (by - ty > rx - lx) {
          f.axis = "y";
          f.min = ty;
          f.max = by;
        } else {
          f.axis = "x";
          f.min = lx;
          f.max = rx;
        }
      });

      const spLen = api.bfsShortestLen(S.playGrid, S.startPos, S.finishPos);
      S.rushLimitSec = Math.max(18, Math.round(spLen * 1.45 + 8));

      S.player = {
        x: S.startPos.x,
        y: S.startPos.y,
        vx: S.startPos.x,
        vy: S.startPos.y,
        faceX: 1,
        faceY: 0,
        hop: 0
      };
    },

    isGoalLocked(S) {
      return S.mode === "treasure" ? S.coinsGot < S.coinsTotal : false;
    },

    getHudExtras(S) {
      return {
        timeLeftSec:
          S.mode === "rush" ? Math.max(0, S.rushLimitSec + S.rushBonusSec - S.elapsed) : null
      };
    },

    getHeroPos(S) {
      return { x: S.player.x + 0.5, y: S.player.y + 0.5 };
    },

    onDeath(S, api, respawn) {
      if (S.mode === "rush") {
        S.rushBonusSec -= 2;
        api.addPopup(S.player.x + 0.5, S.player.y + 0.5, "-2s!", "#DE6B7D");
      }
      if (respawn) {
        S.player.x = S.startPos.x;
        S.player.y = S.startPos.y;
        S.player.vx = S.startPos.x;
        S.player.vy = S.startPos.y;
      }
    },

    step(S, api, dx, dy) {
      const nx = S.player.x + dx;
      const ny = S.player.y + dy;
      S.player.faceX = dx;
      S.player.faceY = dy;
      if (ny < 0 || ny >= S.playGrid.length || nx < 0 || nx >= S.playGrid[0].length) return;
      if (S.playGrid[ny][nx] === "#") return;

      S.player.x = nx;
      S.player.y = ny;
      S.player.hop = 1;

      if (S.playGrid[ny][nx] === "o") {
        S.playGrid[ny][nx] = ".";
        S.coinsGot++;
        api.burst(nx + 0.5, ny + 0.5, "#E5A93C");
        if (S.mode === "rush") {
          S.rushBonusSec += 3;
          api.addPopup(nx + 0.5, ny + 0.2, "+3s", "#4B9F78");
        } else {
          api.addPopup(nx + 0.5, ny + 0.2, "+1", "#E5A93C");
        }
        if (S.mode === "treasure" && S.coinsGot === S.coinsTotal) {
          api.burst(S.finishPos.x + 0.5, S.finishPos.y + 0.5, "#4B9F78");
          api.addPopup(S.finishPos.x + 0.5, S.finishPos.y + 0.2, "Unlocked!", "#4B9F78");
        }
      }

      if (S.foes.some(f => f.x === S.player.x && f.y === S.player.y)) {
        api.triggerDeath(true);
        return;
      }

      if (S.player.x === S.finishPos.x && S.player.y === S.finishPos.y) {
        if (api.isGoalLocked()) {
          api.addPopup(
            S.finishPos.x + 0.5,
            S.finishPos.y + 0.2,
            `Need ${S.coinsTotal - S.coinsGot} more!`,
            "#E06448"
          );
        } else {
          api.burst(nx + 0.5, ny + 0.5, "#4B9F78");
          api.triggerWin();
          return;
        }
      }
      api.emitHud();
    },

    tickFoes(S, api) {
      if (S.mode === "rush" && S.rushLimitSec + S.rushBonusSec - S.elapsed <= 0) {
        api.triggerLoss("Time's up!");
        return;
      }

      S.foes.forEach((f, idx) => {
        if (S.mode === "chase") {
          if ((S.elapsed + idx) % 3 === 0) return;
          const candidates = [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1]
          ]
            .map(([dx, dy]) => ({ x: f.x + dx, y: f.y + dy }))
            .filter(
              c =>
                c.y > 0 &&
                c.y < S.playGrid.length - 1 &&
                c.x > 0 &&
                c.x < S.playGrid[0].length - 1 &&
                S.playGrid[c.y][c.x] !== "#" &&
                !(c.x === S.finishPos.x && c.y === S.finishPos.y)
            )
            .sort(
              (a, b) =>
                Math.abs(a.x - S.player.x) +
                Math.abs(a.y - S.player.y) -
                (Math.abs(b.x - S.player.x) + Math.abs(b.y - S.player.y))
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
        if (f.x === S.player.x && f.y === S.player.y) api.triggerDeath(true);
      });
    },

    update() {},

    onAction() {},

    drawUnderTiles(S, api, ctx, layout) {
      if (S.mode === "chase") return;
      const { tile, offX, offY } = layout;
      S.foes.forEach(f => {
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
    },

    drawActors(S, api, ctx, layout, colors, ts) {
      const { tile, offX, offY } = layout;
      S.foes.forEach((f, idx) => {
        f.vx += (f.x - f.vx) * 0.24;
        f.vy += (f.y - f.vy) * 0.24;
        const fx = offX + (f.vx + 0.5) * tile;
        const fy = offY + (f.vy + 0.52) * tile + Math.abs(Math.sin(ts / 180 + idx)) * -2.5;
        ctx.fillStyle = colors.foeCol;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * 0.28, 0, Math.PI * 2);
        ctx.fill();
        api.drawEmoji(S.sprites.foe || "👾", fx, fy, tile * 0.44);
      });

      S.player.vx += (S.player.x - S.player.vx) * 0.28;
      S.player.vy += (S.player.y - S.player.vy) * 0.28;
      S.player.hop = Math.max(0, S.player.hop - 0.09);
      const hopOffset = Math.sin(S.player.hop * Math.PI) * (tile * 0.16);
      const px = offX + (S.player.vx + 0.5) * tile;
      const py = offY + (S.player.vy + 0.5) * tile - hopOffset;
      ctx.fillStyle = colors.heroCol;
      ctx.beginPath();
      ctx.arc(px, py, tile * 0.31, 0, Math.PI * 2);
      ctx.fill();
      api.drawEmoji(S.sprites.hero || "🦊", px, py, tile * 0.46);
    }
  };

  global.SketchModes.quest = mazeMode;
  global.SketchModes.treasure = mazeMode;
  global.SketchModes.chase = mazeMode;
  global.SketchModes.rush = mazeMode;
})(window);
