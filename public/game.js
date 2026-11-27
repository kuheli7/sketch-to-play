/**
 * Sketch-to-Play 2.5D Canvas Game Engine (window.SketchGame)
 * Supports 4 playable modes on `# . o x P F` grids:
 *   - quest: reach F, dodge 2-axis patrolling x, collect o for stars
 *   - treasure: F stays locked until all o collectibles are gathered
 *   - chase: x critters actively stalk toward the player
 *   - rush: dynamic countdown timer; collecting o grants +3s, hitting x costs -2s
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

  function mount(canvas, callbacks = {}) {
    const ctx = canvas.getContext("2d");
    let sourceGrid = [];
    let playGrid = [];
    let mode = "quest";
    let sprites = { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" };
    let player = { x: 1, y: 1, vx: 1, vy: 1, faceX: 1, faceY: 0, hop: 0 };
    let startPos = { x: 1, y: 1 };
    let finishPos = { x: 2, y: 1 };
    let foes = [];
    let particles = [];
    let popups = [];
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
          x: offX + (gx + 0.5) * tile,
          y: offY + (gy + 0.5) * tile,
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
        x: offX + (gx + 0.5) * tile,
        y: offY + (gy + 0.2) * tile,
        text,
        color,
        life: 36
      });
    }

    function isGoalLocked() {
      return mode === "treasure" && coinsGot < coinsTotal;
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
        locked: isGoalLocked()
      });
    }

    function buildPlayState() {
      if (!sourceGrid.length) return;
      playGrid = sourceGrid.map(r => [...r]);
      foes = [];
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
            playGrid[y][x] = ".";
          }
        }
      }

      // Compute 2-axis patrol lane (pick whichever axis has more open runway)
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
          f.axis = "y";
          f.min = ty;
          f.max = by;
        } else {
          f.axis = "x";
          f.min = lx;
          f.max = rx;
        }
      });

      const spLen = bfsShortestLen(playGrid, startPos, finishPos);
      rushLimitSec = Math.max(18, Math.round(spLen * 1.45 + 8));

      player = {
        x: startPos.x,
        y: startPos.y,
        vx: startPos.x,
        vy: startPos.y,
        faceX: 1,
        faceY: 0,
        hop: 0
      };
      emitHud();
    }

    function loadLevel(levelObj) {
      sourceGrid = Array.isArray(levelObj.grid) ? levelObj.grid.slice() : [];
      mode = levelObj.gameMode || "quest";
      sprites = Object.assign(
        { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
        levelObj.sprites || {}
      );
      buildPlayState();
    }

    function setMode(newMode) {
      mode = newMode || "quest";
      buildPlayState();
    }

    function triggerDeath() {
      deaths++;
      burst(player.x, player.y, "#DE6B7D");
      if (mode === "rush") {
        rushBonusSec -= 2;
        addPopup(player.x, player.y, "-2s!", "#DE6B7D");
      }
      player.x = startPos.x;
      player.y = startPos.y;
      player.vx = startPos.x;
      player.vy = startPos.y;
      callbacks.onDeath?.({ deaths });
      emitHud();
    }

    function step(dx, dy) {
      if (finished || !playGrid.length) return;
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
        burst(nx, ny, "#E5A93C");
        if (mode === "rush") {
          rushBonusSec += 3;
          addPopup(nx, ny, "+3s", "#4B9F78");
        } else {
          addPopup(nx, ny, "+1", "#E5A93C");
        }
        if (mode === "treasure" && coinsGot === coinsTotal) {
          burst(finishPos.x, finishPos.y, "#4B9F78");
          addPopup(finishPos.x, finishPos.y, "Unlocked!", "#4B9F78");
        }
      }

      if (foes.some(f => f.x === player.x && f.y === player.y)) {
        triggerDeath();
        return;
      }

      if (player.x === finishPos.x && player.y === finishPos.y) {
        if (isGoalLocked()) {
          addPopup(finishPos.x, finishPos.y, `Need ${coinsTotal - coinsGot} more!`, "#E06448");
        } else {
          finished = true;
          burst(nx, ny, "#4B9F78");
          const stars =
            deaths === 0 && (coinsTotal === 0 || coinsGot === coinsTotal)
              ? 3
              : deaths <= 2
                ? 2
                : 1;
          emitHud();
          callbacks.onWin?.({
            coinsGot,
            coinsTotal,
            deaths,
            timeSec: elapsed,
            stars,
            mode
          });
          return;
        }
      }
      emitHud();
    }

    function moveFoes() {
      if (finished || !playGrid.length) return;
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

      foes.forEach((f, idx) => {
        if (mode === "chase") {
          // Smart greedy Manhattan step every beat (skip every 3rd beat per index so player can outrun)
          if ((elapsed + idx) % 3 === 0) return;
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
                c.y < playGrid.length - 1 &&
                c.x > 0 &&
                c.x < playGrid[0].length - 1 &&
                playGrid[c.y][c.x] !== "#" &&
                !(c.x === finishPos.x && c.y === finishPos.y)
            )
            .sort(
              (a, b) =>
                Math.abs(a.x - player.x) +
                Math.abs(a.y - player.y) -
                (Math.abs(b.x - player.x) + Math.abs(b.y - player.y))
            );
          if (candidates.length) {
            f.x = candidates[0].x;
            f.y = candidates[0].y;
          }
        } else {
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
        }
        if (f.x === player.x && f.y === player.y) {
          triggerDeath();
        }
      });

      emitHud();
    }

    function draw(ts) {
      if (!playGrid.length) {
        rafId = requestAnimationFrame(draw);
        return;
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

      // Checkerboard floor
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          ctx.fillStyle = (x + y) % 2 === 0 ? floorA : floorB;
          ctx.fillRect(offX + x * tile, offY + y * tile, tile, tile);
        }
      }

      // Patrol dashed tracks
      if (mode !== "chase") {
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

      // 2.5D Walls, Coins, Goal
      const bevel = Math.max(4, Math.round(tile * 0.14));
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const px = offX + x * tile;
          const py = offY + y * tile;
          const ch = playGrid[y][x];
          if (ch === "#") {
            ctx.fillStyle = "rgba(35, 34, 43, 0.11)";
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
            ctx.fillStyle = "rgba(229, 169, 60, 0.22)";
            ctx.beginPath();
            ctx.arc(0, 0, tile * 0.27, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = goldCol;
            ctx.lineWidth = Math.max(3, tile * 0.1);
            ctx.beginPath();
            ctx.arc(0, 0, tile * 0.2, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          } else if (ch === "F") {
            const cx = px + tile / 2;
            const cy = py + tile / 2;
            const locked = isGoalLocked();
            const pulse = 1 + Math.sin(ts / 260) * 0.08;

            ctx.strokeStyle = locked ? "rgba(224, 100, 72, 0.45)" : "rgba(75, 159, 120, 0.38)";
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            ctx.arc(cx, cy, tile * 0.33 * pulse, 0, Math.PI * 2);
            ctx.stroke();

            if (locked) {
              // Padlock indicator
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
              const wave = Math.sin(ts / 190) * 2.5;
              ctx.strokeStyle = "#23222B";
              ctx.lineWidth = 2.4;
              ctx.beginPath();
              ctx.moveTo(cx - tile * 0.14, cy + tile * 0.24);
              ctx.lineTo(cx - tile * 0.14, cy - tile * 0.28);
              ctx.stroke();

              ctx.fillStyle = sageCol;
              ctx.beginPath();
              ctx.moveTo(cx - tile * 0.14, cy - tile * 0.28);
              ctx.lineTo(cx + tile * 0.24, cy - tile * 0.14 + wave);
              ctx.lineTo(cx - tile * 0.14, cy - tile * 0.01);
              ctx.closePath();
              ctx.fill();
            }
          }
        }
      }

      // Foes
      foes.forEach((f, idx) => {
        f.vx += (f.x - f.vx) * 0.24;
        f.vy += (f.y - f.vy) * 0.24;
        const fx = offX + (f.vx + 0.5) * tile;
        const fy = offY + (f.vy + 0.52) * tile + Math.abs(Math.sin(ts / 180 + idx)) * -2.5;

        ctx.fillStyle = "rgba(35, 34, 43, 0.16)";
        ctx.beginPath();
        ctx.ellipse(fx, offY + (f.vy + 0.78) * tile, tile * 0.24, tile * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = foeCol;
        ctx.beginPath();
        ctx.arc(fx, fy, tile * 0.28, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fff";
        ctx.beginPath();
        ctx.arc(fx - tile * 0.09, fy - 2, tile * 0.065, 0, Math.PI * 2);
        ctx.arc(fx + tile * 0.09, fy - 2, tile * 0.065, 0, Math.PI * 2);
        ctx.fill();
        if (mode === "chase") {
          // Alert pupils pointing at hero
          ctx.fillStyle = "#23222B";
          const dx = Math.sign(player.x - f.x) * 1.4;
          const dy = Math.sign(player.y - f.y) * 1.4;
          ctx.beginPath();
          ctx.arc(fx - tile * 0.09 + dx, fy - 2 + dy, tile * 0.03, 0, Math.PI * 2);
          ctx.arc(fx + tile * 0.09 + dx, fy - 2 + dy, tile * 0.03, 0, Math.PI * 2);
          ctx.fill();
        }
      });

      // Hero
      player.vx += (player.x - player.vx) * 0.28;
      player.vy += (player.y - player.vy) * 0.28;
      player.hop = Math.max(0, player.hop - 0.09);
      const hopOffset = Math.sin(player.hop * Math.PI) * (tile * 0.16);
      const px = offX + (player.vx + 0.5) * tile;
      const py = offY + (player.vy + 0.5) * tile - hopOffset;

      ctx.fillStyle = "rgba(35, 34, 43, 0.16)";
      ctx.beginPath();
      ctx.ellipse(px, offY + (player.vy + 0.78) * tile, tile * 0.26, tile * 0.09, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = heroCol;
      ctx.beginPath();
      ctx.arc(px, py, tile * 0.3, 0, Math.PI * 2);
      ctx.fill();

      const lookX = (player.faceX || 0) * 2.2;
      const lookY = (player.faceY || 0) * 2.2;
      ctx.fillStyle = "#FFFFFF";
      ctx.beginPath();
      ctx.arc(px - tile * 0.09 + lookX, py - 2 + lookY, tile * 0.06, 0, Math.PI * 2);
      ctx.arc(px + tile * 0.09 + lookX, py - 2 + lookY, tile * 0.06, 0, Math.PI * 2);
      ctx.fill();

      // Particles
      particles = particles.filter(p => p.life > 0);
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        p.life--;
        ctx.globalAlpha = p.life / 24;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha = 1;
      });

      // Floating score/time popups
      popups = popups.filter(p => p.life > 0);
      popups.forEach(p => {
        p.y -= 0.7;
        p.life--;
        ctx.globalAlpha = Math.min(1, p.life / 16);
        ctx.fillStyle = p.color;
        ctx.font = "700 13px 'DM Sans', sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(p.text, p.x, p.y);
        ctx.globalAlpha = 1;
      });

      rafId = requestAnimationFrame(draw);
    }

    // Touch swipe support on canvas
    let touchOrigin = null;
    function onPointerDown(e) {
      touchOrigin = { x: e.clientX, y: e.clientY };
    }
    function onPointerUp(e) {
      if (!touchOrigin) return;
      const dx = e.clientX - touchOrigin.x;
      const dy = e.clientY - touchOrigin.y;
      touchOrigin = null;
      if (Math.hypot(dx, dy) < 18) return;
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
      setMode,
      restart: buildPlayState,
      getStats: () => ({
        coinsGot,
        coinsTotal,
        deaths,
        timeSec: elapsed,
        mode,
        finished
      }),
      destroy: () => {
        if (rafId) cancelAnimationFrame(rafId);
        if (tickId) clearInterval(tickId);
        canvas.removeEventListener("pointerdown", onPointerDown);
        canvas.removeEventListener("pointerup", onPointerUp);
      }
    };
  }

  global.SketchGame = { mount };
})(window);
