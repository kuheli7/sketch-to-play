/**
 * Sketch-to-Play Sandboxed Custom Any-Game Runner (window.SketchArcade)
 * Executes Gemini-generated setup(sdk) / tick(dt, input, sdk) inside an isolated
 * <iframe sandbox="allow-scripts"> with strict CSP and automatic error fallback.
 */
(function (global) {
  function buildSrcDoc(levelObj) {
    const payload = JSON.stringify({
      grid: levelObj.grid || [],
      sprites: levelObj.sprites || { hero: "🦊", coin: "🪙", foe: "👾", goal: "🏁" },
      theme: levelObj.theme || "pastel",
      difficultyScale: Number(levelObj.difficultyScale) || 1.0,
      code: levelObj.customGame?.code || ""
    }).replace(/<\/script/gi, "<\\/script");

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8" />
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:;" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  html, body { width: 100%; height: 100%; overflow: hidden; background: #FAF9FE; font-family: system-ui, sans-serif; }
  canvas { width: 100%; height: 100%; display: block; touch-action: none; }
</style>
</head>
<body>
<canvas id="c" width="640" height="420"></canvas>
<script>
(function () {
  var INIT = ${payload};
  var canvas = document.getElementById("c");
  var ctx = canvas.getContext("2d");
  var W = 640, H = 420;
  var particles = [];
  var popups = [];
  var deaths = 0;
  var startTs = Date.now();
  var ended = false;
  var rafId = null;
  var prevUp = false;
  var prevAction = false;
  var prevPointerDown = false;

  var inputState = {
    left: false, right: false, up: false, down: false, action: false,
    upJustPressed: false, actionJustPressed: false,
    pointer: { x: 320, y: 210, down: false, justPressed: false }
  };

  function post(type, data) {
    try { parent.postMessage({ type: type, data: data }, "*"); } catch (e) {}
  }

  function toCanvasCoords(e) {
    var r = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - r.left) / Math.max(1, r.width)) * W,
      y: ((e.clientY - r.top) / Math.max(1, r.height)) * H
    };
  }

  canvas.addEventListener("pointerdown", function (e) {
    var p = toCanvasCoords(e);
    inputState.pointer.x = p.x;
    inputState.pointer.y = p.y;
    inputState.pointer.down = true;
  });
  canvas.addEventListener("pointermove", function (e) {
    var p = toCanvasCoords(e);
    inputState.pointer.x = p.x;
    inputState.pointer.y = p.y;
  });
  window.addEventListener("pointerup", function () {
    inputState.pointer.down = false;
  });

  window.addEventListener("keydown", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") inputState.left = true;
    if (k === "ArrowRight" || k === "d" || k === "D") inputState.right = true;
    if (k === "ArrowUp" || k === "w" || k === "W") inputState.up = true;
    if (k === "ArrowDown" || k === "s" || k === "S") inputState.down = true;
    if (k === " " || k === "Enter") { inputState.action = true; e.preventDefault(); }
  });
  window.addEventListener("keyup", function (e) {
    var k = e.key;
    if (k === "ArrowLeft" || k === "a" || k === "A") inputState.left = false;
    if (k === "ArrowRight" || k === "d" || k === "D") inputState.right = false;
    if (k === "ArrowUp" || k === "w" || k === "W") inputState.up = false;
    if (k === "ArrowDown" || k === "s" || k === "S") inputState.down = false;
    if (k === " " || k === "Enter") inputState.action = false;
  });

  window.addEventListener("message", function (ev) {
    var msg = ev.data || {};
    if (msg.type === "arcade:input") {
      var n = msg.name;
      if (n === "left" || n === "right" || n === "up" || n === "down" || n === "action") {
        inputState[n] = Boolean(msg.down);
      }
    } else if (msg.type === "arcade:action") {
      inputState.action = true;
      setTimeout(function () { inputState.action = false; }, 90);
    } else if (msg.type === "arcade:restart") {
      bootUserGame();
    }
  });

  var sdk = {
    width: W,
    height: H,
    ctx: ctx,
    sprites: INIT.sprites,
    theme: INIT.theme,
    grid: INIT.grid,
    difficultyScale: INIT.difficultyScale,
    state: {},
    sketchEntities: function () {
      var g = INIT.grid || [];
      var rows = g.length || 7;
      var cols = (g[0] && g[0].length) || 12;
      var cw = W / cols, ch = H / rows;
      var out = { cols: cols, rows: rows, player: { x: 80, y: 210 }, goal: { x: 560, y: 210 }, walls: [], coins: [], foes: [] };
      for (var y = 0; y < rows; y++) {
        for (var x = 0; x < cols; x++) {
          var sym = g[y][x];
          var cx = (x + 0.5) * cw, cy = (y + 0.5) * ch;
          if (sym === "#") out.walls.push({ x: x * cw, y: y * ch, w: cw, h: ch });
          else if (sym === "o") out.coins.push({ x: cx, y: cy });
          else if (sym === "x") out.foes.push({ x: cx, y: cy });
          else if (sym === "P") out.player = { x: cx, y: cy };
          else if (sym === "F") out.goal = { x: cx, y: cy };
        }
      }
      return out;
    },
    clear: function (bg) {
      ctx.fillStyle = bg || "#FAF9FE";
      ctx.fillRect(0, 0, W, H);
    },
    drawSprite: function (emoji, x, y, size) {
      ctx.save();
      ctx.font = (size || 28) + "px 'Apple Color Emoji','Segoe UI Emoji',sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(String(emoji || "⭐"), x, y);
      ctx.restore();
    },
    drawBar: function (x, y, w, h, ratio, color) {
      var r = Math.max(0, Math.min(1, Number(ratio) || 0));
      ctx.fillStyle = "rgba(35,34,43,0.14)";
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = color || "#4B9F78";
      ctx.fillRect(x, y, w * r, h);
    },
    burst: function (x, y, color) {
      for (var i = 0; i < 12; i++) {
        var a = (Math.PI * 2 * i) / 12;
        particles.push({ x: x, y: y, vx: Math.cos(a) * (1.4 + Math.random() * 2.2), vy: Math.sin(a) * (1.4 + Math.random() * 2.2), life: 22, color: color || "#E5A93C" });
      }
    },
    popup: function (x, y, text, color) {
      popups.push({ x: x, y: y, text: String(text || ""), color: color || "#23222B", life: 34 });
    },
    clamp: function (v, min, max) { return Math.max(min, Math.min(max, v)); },
    dist: function (x1, y1, x2, y2) { return Math.hypot(x2 - x1, y2 - y1); },
    overlap: function (ax, ay, ar, bx, by, br) { return Math.hypot(bx - ax, by - ay) < (ar + br); },
    hud: function (h) {
      var elapsed = Math.floor((Date.now() - startTs) / 1000);
      post("arcade:hud", {
        coinsGot: Number(h && h.score) || 0,
        coinsTotal: Number(h && h.total) || 0,
        deaths: typeof (h && h.deaths) === "number" ? h.deaths : deaths,
        timeSec: elapsed,
        timeLeftSec: typeof (h && h.timeLeftSec) === "number" ? h.timeLeftSec : null
      });
    },
    hurt: function () {
      deaths++;
      post("arcade:hurt", { deaths: deaths });
    },
    win: function (stars) {
      if (ended) return;
      ended = true;
      post("arcade:win", {
        stars: Math.max(1, Math.min(3, Math.round(Number(stars) || 3))),
        deaths: deaths,
        timeSec: Math.floor((Date.now() - startTs) / 1000)
      });
    },
    lose: function (reason) {
      if (ended) return;
      ended = true;
      post("arcade:lose", {
        reason: String(reason || "Game Over!"),
        deaths: deaths,
        timeSec: Math.floor((Date.now() - startTs) / 1000)
      });
    }
  };

  var userSetup = null;
  var userTick = null;

  function bootUserGame() {
    if (rafId) cancelAnimationFrame(rafId);
    particles = [];
    popups = [];
    deaths = 0;
    startTs = Date.now();
    ended = false;
    sdk.state = {};
    try {
      var factory = new Function(INIT.code + "\\nreturn { setup: typeof setup === 'function' ? setup : null, tick: typeof tick === 'function' ? tick : null };");
      var fns = factory();
      if (!fns || typeof fns.setup !== "function" || typeof fns.tick !== "function") {
        throw new Error("Custom game missing setup or tick");
      }
      userSetup = fns.setup;
      userTick = fns.tick;
      userSetup(sdk);
      // 1-frame smoke check before scheduling animation loop
      userTick(0.016, {
        left: false, right: false, up: false, down: false, action: false,
        upJustPressed: false, actionJustPressed: false,
        pointer: { x: 320, y: 210, down: false, justPressed: false }
      }, sdk);
    } catch (err) {
      post("arcade:error", { error: String((err && err.message) || err) });
      return;
    }

    var lastTs = performance.now();
    function loop(now) {
      var dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
      lastTs = now;
      inputState.upJustPressed = inputState.up && !prevUp;
      inputState.actionJustPressed = inputState.action && !prevAction;
      inputState.pointer.justPressed = inputState.pointer.down && !prevPointerDown;
      prevUp = inputState.up;
      prevAction = inputState.action;
      prevPointerDown = inputState.pointer.down;

      try {
        userTick(dt, inputState, sdk);
      } catch (err) {
        post("arcade:error", { error: String((err && err.message) || err) });
        return;
      }

      particles = particles.filter(function (p) { return p.life > 0; });
      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];
        p.x += p.vx; p.y += p.vy; p.life--;
        ctx.globalAlpha = p.life / 22;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      popups = popups.filter(function (p) { return p.life > 0; });
      for (var j = 0; j < popups.length; j++) {
        var q = popups[j];
        q.y -= 0.7; q.life--;
        ctx.globalAlpha = Math.min(1, q.life / 14);
        ctx.fillStyle = q.color;
        ctx.font = "700 13px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillText(q.text, q.x, q.y);
      }
      ctx.globalAlpha = 1;

      rafId = requestAnimationFrame(loop);
    }
    rafId = requestAnimationFrame(loop);
  }

  bootUserGame();
})();
</script>
</body>
</html>`;
  }

  function createHost(canvasEl, handlers = {}) {
    let iframe = null;
    let active = false;
    let lastStats = { coinsGot: 0, coinsTotal: 0, deaths: 0, timeSec: 0, finished: false };

    function ensureIframe() {
      if (iframe) return iframe;
      iframe = document.createElement("iframe");
      iframe.setAttribute("sandbox", "allow-scripts");
      iframe.setAttribute("title", "Custom Arcade Sandbox");
      iframe.className = "arcade-frame";
      iframe.style.width = "100%";
      iframe.style.aspectRatio = `${canvasEl.width || 640} / ${canvasEl.height || 420}`;
      iframe.style.border = "1px solid var(--line, rgba(35,34,43,0.12))";
      iframe.style.borderRadius = "16px";
      iframe.style.display = "none";
      iframe.style.background = "#FAF9FE";
      if (canvasEl.parentNode) {
        canvasEl.parentNode.insertBefore(iframe, canvasEl.nextSibling);
      }
      return iframe;
    }

    function onMessage(ev) {
      if (!active || !iframe || ev.source !== iframe.contentWindow) return;
      const msg = ev.data || {};
      if (msg.type === "arcade:hud") {
        lastStats = { ...lastStats, ...(msg.data || {}) };
        handlers.onHud?.(lastStats);
      } else if (msg.type === "arcade:hurt") {
        lastStats.deaths = msg.data?.deaths ?? lastStats.deaths + 1;
        handlers.onHurt?.({ deaths: lastStats.deaths });
      } else if (msg.type === "arcade:win") {
        lastStats.finished = true;
        handlers.onWin?.({
          coinsGot: lastStats.coinsGot,
          coinsTotal: lastStats.coinsTotal,
          deaths: msg.data?.deaths ?? lastStats.deaths,
          timeSec: msg.data?.timeSec ?? lastStats.timeSec,
          stars: msg.data?.stars ?? 3,
          mode: "custom"
        });
      } else if (msg.type === "arcade:lose") {
        lastStats.finished = true;
        handlers.onLoss?.({
          reason: msg.data?.reason || "Game Over!",
          coinsGot: lastStats.coinsGot,
          coinsTotal: lastStats.coinsTotal,
          deaths: msg.data?.deaths ?? lastStats.deaths,
          timeSec: msg.data?.timeSec ?? lastStats.timeSec,
          mode: "custom"
        });
      } else if (msg.type === "arcade:error") {
        handlers.onError?.(msg.data?.error || "Custom arcade error");
      }
    }

    window.addEventListener("message", onMessage);

    return {
      mount(levelObj) {
        const frame = ensureIframe();
        active = true;
        lastStats = { coinsGot: 0, coinsTotal: 0, deaths: 0, timeSec: 0, finished: false };
        canvasEl.style.display = "none";
        frame.style.display = "block";
        frame.srcdoc = buildSrcDoc(levelObj);
      },
      hide() {
        active = false;
        if (iframe) {
          iframe.style.display = "none";
          iframe.srcdoc = "";
        }
        canvasEl.style.display = "block";
      },
      sendInput(name, down) {
        if (!active || !iframe?.contentWindow) return;
        iframe.contentWindow.postMessage({ type: "arcade:input", name, down: Boolean(down) }, "*");
      },
      triggerAction() {
        if (!active || !iframe?.contentWindow) return;
        iframe.contentWindow.postMessage({ type: "arcade:action" }, "*");
      },
      restart() {
        if (!active || !iframe?.contentWindow) return;
        lastStats = { coinsGot: 0, coinsTotal: 0, deaths: 0, timeSec: 0, finished: false };
        iframe.contentWindow.postMessage({ type: "arcade:restart" }, "*");
      },
      getStats() {
        return { ...lastStats, mode: "custom" };
      },
      destroy() {
        active = false;
        window.removeEventListener("message", onMessage);
        if (iframe?.parentNode) iframe.parentNode.removeChild(iframe);
        iframe = null;
        canvasEl.style.display = "block";
      }
    };
  }

  global.SketchArcade = { createHost };
})(window);
