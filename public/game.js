/**
 * Sketch-to-Play Multi-Genre 2.5D & 60fps Canvas Game Engine Core (window.SketchGame)
 * Mode implementations register on window.SketchModes from public/modes/*.js:
 *   - maze.js: quest, treasure, chase, rush
 *   - racer.js: racer (Drift Racer)
 *   - platformer.js: platformer (Side-View Mario-style)
 *   - blaster.js: blaster (Laser Arena)
 *   - Custom Any-Game Sandbox: custom (delegated to window.SketchArcade with automatic fallback)
 */
(function (global) {
  global.SketchModes = global.SketchModes || {};

  function bfsShortestLen(grid, start, goal) {
    const rows = grid.length;
    const cols = grid[0].length;
    const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
    const q = [[start.x, start.y]];
    dist[start.y][start.x] = 0;
    let head = 0;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1]
    ];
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

    const S = {
      canvas,
      ctx,
      sourceGrid: [],
      playGrid: [],
      currentLevelObj: null,
      mode: "quest",
      physics: { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
      sprites: { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },

      // Shared HUD / lifecycle state
      startPos: { x: 1, y: 1 },
      finishPos: { x: 2, y: 1 },
      coinsGot: 0,
      coinsTotal: 0,
      deaths: 0,
      startTs: Date.now(),
      elapsed: 0,
      rushLimitSec: 30,
      rushBonusSec: 0,
      finished: false,
      paused: false,
      heroImage: null,
      particles: [],
      popups: [],

      // 60fps Continuous Input State
      held: { left: false, right: false, up: false, down: false, action: false },
      actionQueued: false,
      jumpQueued: false,

      // Mode-specific state containers (initialized by each mode's init())
      player: { x: 1, y: 1, vx: 1, vy: 1, faceX: 1, faceY: 0, hop: 0 },
      foes: [],
      car: null,
      skids: [],
      plat: null,
      platFoes: [],
      ship: null,
      bullets: [],
      foeBullets: [],
      blasterFoes: [],
      foesRemaining: 0
    };

    let rafId = null;
    let tickId = null;
    let lastFrameTs = performance.now();
    let arcadeHost = null;

    function getModeHandler(m = S.mode) {
      return global.SketchModes?.[m] || global.SketchModes?.quest || null;
    }

    function isMazeMode(m = S.mode) {
      return Boolean(getModeHandler(m)?.isDiscreteMaze);
    }

    function getLayout() {
      const rows = S.playGrid.length || 7;
      const cols = (S.playGrid[0] && S.playGrid[0].length) || 12;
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
        S.particles.push({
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
      S.popups.push({
        x: offX + gx * tile,
        y: offY + gy * tile,
        text,
        color,
        life: 36
      });
    }

    function isGoalLocked() {
      return Boolean(getModeHandler()?.isGoalLocked?.(S));
    }

    function emitHud() {
      const handler = getModeHandler();
      const extras = handler?.getHudExtras?.(S) || {};
      callbacks.onHudUpdate?.({
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        deaths: S.deaths,
        timeSec: S.elapsed,
        timeLeftSec: null,
        mode: S.mode,
        locked: isGoalLocked(),
        lap: null,
        lapsTotal: null,
        foesRemaining: null,
        ...extras
      });
    }

    function isWallAt(gx, gy) {
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      if (iy < 0 || iy >= S.playGrid.length || ix < 0 || ix >= S.playGrid[0].length) return true;
      return S.playGrid[iy][ix] === "#";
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

    function drawEmoji(emoji, x, y, pxSize) {
      ctx.save();
      ctx.font = `${Math.round(pxSize)}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(emoji, x, y);
      ctx.restore();
    }

    function triggerWin(starsOverride) {
      if (S.finished) return;
      S.finished = true;
      S.elapsed = Math.floor((Date.now() - S.startTs) / 1000);
      const stars =
        starsOverride ??
        (S.deaths === 0 && (S.coinsTotal === 0 || S.coinsGot >= S.coinsTotal)
          ? 3
          : S.deaths <= 2
            ? 2
            : 1);
      emitHud();
      callbacks.onWin?.({
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        deaths: S.deaths,
        timeSec: S.elapsed,
        stars,
        mode: S.mode
      });
    }

    function triggerLoss(reason = "Time's up!") {
      if (S.finished) return;
      S.finished = true;
      emitHud();
      callbacks.onLoss?.({
        reason,
        deaths: S.deaths,
        coinsGot: S.coinsGot,
        coinsTotal: S.coinsTotal,
        timeSec: S.elapsed,
        mode: S.mode
      });
    }

    function triggerDeath(respawn = true) {
      S.deaths++;
      const handler = getModeHandler();
      const pos = handler?.getHeroPos?.(S) || { x: S.startPos.x + 0.5, y: S.startPos.y + 0.5 };
      burst(pos.x, pos.y, "#DE6B7D");
      handler?.onDeath?.(S, api, respawn);
      callbacks.onDeath?.({ deaths: S.deaths });
      emitHud();
    }

    const api = {
      getLayout,
      isWallAt,
      rectHitsWall,
      bfsShortestLen,
      burst,
      addPopup,
      emitHud,
      triggerWin,
      triggerLoss,
      triggerDeath,
      drawEmoji,
      isGoalLocked,
      // Shared contract stubs (Chat 1 wires these up):
      shake(strength) {},
      flash(color) {},
      pop(gx, gy, text) {},
      drawHero(x, y, size, angle = 0) {
        ctx.save();
        ctx.translate(x, y);
        if (angle) ctx.rotate(angle);
        drawEmoji(S.sprites.hero || "🦊", 0, 0, size);
        ctx.restore();
      }
    };

    function buildPlayState() {
      if (S.mode === "custom" && S.currentLevelObj?.customGame?.code && global.SketchArcade) {
        if (!arcadeHost) {
          arcadeHost = global.SketchArcade.createHost(canvas, {
            onHud: h => callbacks.onHudUpdate?.({ ...h, mode: "custom", locked: false }),
            onHurt: d => callbacks.onDeath?.(d),
            onWin: w => callbacks.onWin?.(w),
            onLoss: l => callbacks.onLoss?.(l),
            onError: errMsg => {
              console.warn("[SketchArcade] runtime fallback:", errMsg);
              const fb = S.currentLevelObj?.fallbackGenre || "blaster";
              arcadeHost?.hide();
              S.mode = fb;
              buildPlayState();
            }
          });
        }
        arcadeHost.mount(S.currentLevelObj);
        return;
      }

      arcadeHost?.hide();
      if (!S.sourceGrid.length) return;
      S.playGrid = S.sourceGrid.map(r => [...r]);
      S.foes = [];
      S.platFoes = [];
      S.blasterFoes = [];
      S.bullets = [];
      S.foeBullets = [];
      S.skids = [];
      S.particles = [];
      S.popups = [];
      S.coinsGot = 0;
      S.coinsTotal = 0;
      S.deaths = 0;
      S.elapsed = 0;
      S.rushBonusSec = 0;
      S.finished = false;
      S.startTs = Date.now();

      const handler = getModeHandler();
      const spawnedFoes = [];
      for (let y = 0; y < S.playGrid.length; y++) {
        for (let x = 0; x < S.playGrid[0].length; x++) {
          const ch = S.playGrid[y][x];
          if (ch === "P") S.startPos = { x, y };
          if (ch === "F") S.finishPos = { x, y };
          if (ch === "o") S.coinsTotal++;
          if (ch === "x") {
            spawnedFoes.push({ x, y });
            if (!handler?.keepFoeTiles) {
              S.playGrid[y][x] = ".";
            }
          }
        }
      }

      handler?.init?.(S, api, spawnedFoes);
      emitHud();
    }

    function loadLevel(levelObj) {
      S.currentLevelObj = levelObj;
      S.sourceGrid = Array.isArray(levelObj.grid) ? levelObj.grid.slice() : [];
      S.mode = levelObj.gameMode || "quest";
      if (S.mode === "custom" && (!levelObj.customGame?.code || !global.SketchArcade)) {
        S.mode = levelObj.fallbackGenre || "blaster";
      }
      S.physics = Object.assign(
        { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: 1 },
        levelObj.physics || {}
      );
      S.sprites = Object.assign(
        { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
        levelObj.sprites || {}
      );
      buildPlayState();
    }

    function setMode(newMode) {
      S.mode = newMode || "quest";
      if (S.mode === "custom" && !S.currentLevelObj?.customGame?.code) {
        S.mode = S.currentLevelObj?.fallbackGenre || "blaster";
      }
      buildPlayState();
    }

    function setInput(name, down) {
      if (S.mode === "custom" && arcadeHost) {
        arcadeHost.sendInput(name, down);
        return;
      }
      if (name === "action" && down && !S.held.action) S.actionQueued = true;
      if ((name === "up" || name === "action") && down && !S.held[name]) S.jumpQueued = true;
      if (name in S.held) S.held[name] = Boolean(down);
    }

    function triggerAction() {
      if (S.mode === "custom" && arcadeHost) {
        arcadeHost.triggerAction();
        return;
      }
      S.actionQueued = true;
      S.jumpQueued = true;
      getModeHandler()?.onAction?.(S, api);
    }

    function step(dx, dy) {
      if (S.mode === "custom") {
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
      if (S.finished || !S.playGrid.length) return;

      const handler = getModeHandler();
      if (handler?.step) {
        handler.step(S, api, dx, dy);
        return;
      }

      // Quick tap pulse for touch buttons in 60fps modes
      if (dy < 0) S.jumpQueued = true;
      if (dx < 0) {
        S.held.left = true;
        setTimeout(() => {
          S.held.left = false;
        }, 130);
      }
      if (dx > 0) {
        S.held.right = true;
        setTimeout(() => {
          S.held.right = false;
        }, 130);
      }
      if (dy < 0) {
        S.held.up = true;
        setTimeout(() => {
          S.held.up = false;
        }, 130);
      }
      if (dy > 0) {
        S.held.down = true;
        setTimeout(() => {
          S.held.down = false;
        }, 130);
      }
    }

    function moveFoes() {
      if (S.finished || !S.playGrid.length || S.mode === "custom") return;
      S.elapsed = Math.floor((Date.now() - S.startTs) / 1000);
      getModeHandler()?.tickFoes?.(S, api);
      if (!S.finished) emitHud();
    }

    function draw(ts) {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastFrameTs) / 1000));
      lastFrameTs = ts;

      if (S.mode === "custom" || !S.playGrid.length) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const handler = getModeHandler();
      if (!S.finished) {
        handler?.update?.(S, api, dt);
      }

      const rows = S.playGrid.length;
      const cols = S.playGrid[0].length;
      const layout = getLayout();
      const { tile, offX, offY } = layout;
      const st = getComputedStyle(document.body);
      const colors = {
        wallTop: st.getPropertyValue("--wall-top").trim() || "#7C74BD",
        wallFront: st.getPropertyValue("--wall-front").trim() || "#5E569E",
        floorA: st.getPropertyValue("--floor-a").trim() || "#FAF9FE",
        floorB: st.getPropertyValue("--floor-b").trim() || "#F0EEF8",
        heroCol: st.getPropertyValue("--hero").trim() || "#3BA3C7",
        foeCol: st.getPropertyValue("--foe").trim() || "#DE6B7D",
        goldCol: st.getPropertyValue("--gold").trim() || "#E5A93C",
        sageCol: st.getPropertyValue("--sage").trim() || "#4B9F78"
      };

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Background / floor by genre
      if (handler?.drawBackground) {
        handler.drawBackground(S, api, ctx, layout, colors, ts);
      } else {
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            ctx.fillStyle = (x + y) % 2 === 0 ? colors.floorA : colors.floorB;
            ctx.fillRect(offX + x * tile, offY + y * tile, tile, tile);
          }
        }
      }

      // Under-tile overlays (skid marks, checkpoint, patrol tracks)
      handler?.drawUnderTiles?.(S, api, ctx, layout, colors, ts);

      // 2.5D Walls, Pickups, Custom Tile Overlays, Goal
      const bevel = Math.max(4, Math.round(tile * 0.14));
      for (let y = 0; y < rows; y++) {
        for (let x = 0; x < cols; x++) {
          const px = offX + x * tile;
          const py = offY + y * tile;
          const ch = S.playGrid[y][x];
          if (ch === "#") {
            ctx.fillStyle = "rgba(35, 34, 43, 0.12)";
            ctx.beginPath();
            ctx.roundRect(px + 2, py + 4, tile - 4, tile - 3, 6);
            ctx.fill();

            ctx.fillStyle = colors.wallFront;
            ctx.beginPath();
            ctx.roundRect(px + 2, py + 2, tile - 4, tile - 4, 6);
            ctx.fill();

            ctx.fillStyle = colors.wallTop;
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
            ctx.strokeStyle = colors.goldCol;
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
              drawEmoji(S.sprites.goal || "🏁", cx, cy, tile * 0.56);
            }
          } else if (handler?.drawTile) {
            handler.drawTile(S, api, ctx, ch, x, y, px, py, tile, ts, colors);
          }
        }
      }

      // Genre Entities
      handler?.drawActors?.(S, api, ctx, layout, colors, ts);

      // Particles & Popups
      S.particles = S.particles.filter(p => p.life > 0);
      S.particles.forEach(p => {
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

      S.popups = S.popups.filter(p => p.life > 0);
      S.popups.forEach(p => {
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

    // Touch swipe (maze) & canvas tap/aim (60fps modes)
    let touchOrigin = null;
    function onPointerDown(e) {
      const r = canvas.getBoundingClientRect();
      const cx = ((e.clientX - r.left) / Math.max(1, r.width)) * canvas.width;
      const cy = ((e.clientY - r.top) / Math.max(1, r.height)) * canvas.height;
      touchOrigin = { x: e.clientX, y: e.clientY };

      getModeHandler()?.onPointerDown?.(S, api, { cx, cy, layout: getLayout(), event: e });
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
      pause() {},
      resume() {},
      setHeroImage(img) {},
      restart: () => {
        if (S.mode === "custom" && arcadeHost) arcadeHost.restart();
        else buildPlayState();
      },
      getStats: () => {
        if (S.mode === "custom" && arcadeHost) return arcadeHost.getStats();
        return {
          coinsGot: S.coinsGot,
          coinsTotal: S.coinsTotal,
          deaths: S.deaths,
          timeSec: S.elapsed,
          mode: S.mode,
          finished: S.finished
        };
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
