(function () {
  const STRINGS = {
    en: {
      building: "Gemini is reading your drawing & choosing the best game engine…",
      adapting: "Coach is adapting your game…",
      listening: "Listening… tap to stop",
      speak: "Speak Idea",
      modeRules: {
        quest: "Maze Quest · Reach the flag & grab bonus coins",
        treasure: "Treasure Lock · Collect ALL coins to unlock the goal!",
        chase: "Monster Tag · Foes actively chase your steps!",
        rush: "Time Dash · Beat the clock (+3s per coin, -2s on hit)",
        racer: "Drift Racer · Steer corners, hit nitro pads (o), Space/Action for Turbo!",
        platformer: "Side Platformer · Run & Jump (Up/Space), stomp foes from above!",
        blaster: "Space Blaster · Shoot lasers (Space/Click) & clear all foes to unlock exit!",
        custom: "Custom Any-Game Sandbox · Built by Gemini 4 Neon"
      },
      actionLabels: {
        racer: "⚡ Turbo",
        platformer: "🦘 Jump",
        blaster: "🔥 Fire",
        custom: "🅰️ Action",
        quest: "⚡ Dash",
        treasure: "⚡ Dash",
        chase: "⚡ Dash",
        rush: "⚡ Dash"
      },
      coachTitles: {
        racer: "🏎️ Race Coach",
        platformer: "🍄 Platform Coach",
        blaster: "🚀 Space Coach",
        custom: "🕹️ Arcade Coach",
        quest: "🧠 Maze Coach",
        treasure: "🧠 Maze Coach",
        chase: "🧠 Maze Coach",
        rush: "🧠 Maze Coach"
      },
      defaultCoachNotes: {
        racer: "Steer smooth lines through corners and tap ⚡ Turbo on straights! Ask Coach anytime to tune the track.",
        platformer: "Run, double-jump across ledges, and stomp foes from above! Ask Coach anytime to tune the course.",
        blaster: "Dodge and fire lasers to clear every foe and unlock the warp gate! Ask Coach to tune the challenge.",
        custom: "Play your custom arcade game! Too tricky or too easy? Tap Adapt so Coach tunes the speed and challenge.",
        quest: "Reach the flag and grab bonus coins! Stuck or breezing through? Ask Coach to adapt your maze.",
        treasure: "Collect every glowing treasure to unlock the exit gate! Ask Coach to rebalance the route anytime.",
        chase: "Keep moving — foes actively chase your steps! Ask Coach if you want a gentler or tougher chase.",
        rush: "Beat the countdown clock (+3s per coin)! Ask Coach anytime to tune the course."
      }
    }
  };
  const T = STRINGS.en;

  const TOOLS = [
    { sym: "#", label: "Wall", icon: "⬛" },
    { sym: ".", label: "Floor", icon: "⬜" },
    { sym: "o", label: "Coin", icon: "⭕" },
    { sym: "x", label: "Foe", icon: "❌" },
    { sym: "P", label: "Start", icon: "🅿️" },
    { sym: "F", label: "Goal", icon: "🚩" }
  ];

  let preferredMode = "auto";
  let activeTool = "#";
  let uploadedDataUrl = null;
  let recordedAudioBlob = null;
  let currentLevel = null;
  let originalGrid = [];
  let editGrid = [];
  let samples = [];
  let game = null;
  let painting = false;

  const $ = id => document.getElementById(id);

  function toast(msg) {
    const el = $("toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 2500);
  }

  function setStatus(msg) {
    const el = $("buildStatus");
    if (!msg) {
      el.classList.remove("show");
      el.textContent = "";
    } else {
      el.textContent = msg;
      el.classList.add("show");
    }
  }

  function applyTheme(swatch) {
    document.body.setAttribute("data-swatch", swatch || "pastel");
    document.querySelectorAll(".swatch").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.swatch === swatch);
    });
  }

  function goStep(n) {
    [1, 2, 3].forEach(i => {
      $(`screen${i}`).classList.toggle("active", i === n);
      $(`nav${i}`).classList.toggle("active", i === n);
    });
    if (n === 2 && currentLevel) renderStampView();
    if (n === 3 && currentLevel) launchPlay();
  }

  document.querySelectorAll(".swatch").forEach(btn => {
    btn.addEventListener("click", () => applyTheme(btn.dataset.swatch));
  });

  $("nav1").addEventListener("click", () => goStep(1));
  $("nav2").addEventListener("click", () => {
    if (!currentLevel) return toast("Upload a sketch or pick a sample first!");
    goStep(2);
  });
  $("nav3").addEventListener("click", () => {
    if (!currentLevel) return toast("Upload a sketch or pick a sample first!");
    goStep(3);
  });

  $("modePills").querySelectorAll(".mode-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      preferredMode = btn.dataset.mode;
      $("modePills").querySelectorAll(".mode-pill").forEach(b => b.classList.toggle("active", b === btn));
    });
  });

  // Split lens drag + preview animation
  const splitLens = $("splitLens");
  let draggingSplit = false;
  let userTouchedSplit = false;

  function setSplit(clientX) {
    const r = splitLens.getBoundingClientRect();
    const pct = Math.max(8, Math.min(92, ((clientX - r.left) / r.width) * 100));
    splitLens.style.setProperty("--split", `${pct.toFixed(1)}%`);
  }
  splitLens.addEventListener("pointerdown", e => {
    draggingSplit = true;
    userTouchedSplit = true;
    splitLens.setPointerCapture(e.pointerId);
    setSplit(e.clientX);
  });
  splitLens.addEventListener("pointermove", e => {
    if (draggingSplit) setSplit(e.clientX);
  });
  window.addEventListener("pointerup", () => {
    draggingSplit = false;
    painting = false;
  });

  const lensGame = window.SketchGame.mount($("lensCanvas"));
  lensGame.loadLevel({
    gameMode: "quest",
    grid: [
      "############",
      "#P..#..o..F#",
      "#.#.#.###.##",
      "#..o..x....#",
      "###.###.##.#",
      "#..o.....x.#",
      "############"
    ]
  });
  (function breatheSplit() {
    if ($("screen1").classList.contains("active") && !userTouchedSplit) {
      const pct = 50 + Math.sin(Date.now() / 1100) * 14;
      splitLens.style.setProperty("--split", `${pct.toFixed(1)}%`);
    }
    requestAnimationFrame(breatheSplit);
  })();

  // Voice Input
  let mediaRecorder = null;
  let audioChunks = [];
  let speechRec = null;
  let isRecording = false;

  $("voiceBtn").addEventListener("click", async () => {
    if (isRecording) {
      stopRecording();
      return;
    }

    isRecording = true;
    $("voiceBtn").classList.add("recording");
    $("voiceBtnLabel").textContent = T.listening;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        speechRec = new SpeechRec();
        speechRec.lang = "en-US";
        speechRec.interimResults = true;
        speechRec.onresult = ev => {
          const transcript = Array.from(ev.results).map(r => r[0].transcript).join(" ");
          $("ideaInput").value = transcript;
        };
        speechRec.onerror = () => {};
        speechRec.start();
      } catch {}
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        audioChunks = [];
        mediaRecorder = new MediaRecorder(stream);
        mediaRecorder.ondataavailable = e => {
          if (e.data.size > 0) audioChunks.push(e.data);
        };
        mediaRecorder.onstop = async () => {
          stream.getTracks().forEach(t => t.stop());
          if (audioChunks.length > 0) {
            recordedAudioBlob = new Blob(audioChunks, { type: mediaRecorder.mimeType || "audio/webm" });
            if (!$("ideaInput").value.trim()) {
              setStatus("Transcribing your voice idea…");
              const res = await window.SketchAPI.transcribeVoice(recordedAudioBlob).catch(() => ({ text: "" }));
              setStatus("");
              if (res.text) $("ideaInput").value = res.text;
            }
          }
        };
        mediaRecorder.start();
      } catch {
        if (!speechRec) {
          toast("Microphone blocked — type your idea in the box instead!");
          stopRecording();
        }
      }
    }
  });

  function stopRecording() {
    isRecording = false;
    $("voiceBtn").classList.remove("recording");
    $("voiceBtnLabel").textContent = T.speak;
    try { speechRec?.stop(); } catch {}
    try {
      if (mediaRecorder && mediaRecorder.state !== "inactive") mediaRecorder.stop();
    } catch {}
  }

  function acceptLevel(level, previewUrl) {
    currentLevel = level;
    uploadedDataUrl = previewUrl || null;
    originalGrid = level.grid.map(r => [...r]);
    editGrid = level.grid.map(r => [...r]);
    applyTheme(level.theme || "pastel");
    const modeSel = $("editModeSelect");
    const customOpt = modeSel.querySelector('option[value="custom"]');
    if (customOpt) {
      customOpt.disabled = !level.customGame?.code;
    }
    modeSel.value = level.gameMode || "quest";
    goStep(2);
    if (level.note) toast(level.note);
  }

  async function runSketchBuild(file) {
    setStatus(T.building);
    $("snapWrapBtn").disabled = true;
    $("ideaOnlyBtn").disabled = true;

    try {
      let downscaled = null;
      if (file) {
        downscaled = await window.SketchAPI.downscaleImage(file, 1280);
      }
      const level = await window.SketchAPI.buildLevel({
        file: downscaled?.blob || null,
        prompt: $("ideaInput").value,
        audioBlob: recordedAudioBlob,
        preferredMode
      });
      recordedAudioBlob = null;
      acceptLevel(level, downscaled?.dataUrl || null);
    } catch (err) {
      toast(err.message || "Could not process sketch");
    } finally {
      setStatus("");
      $("snapWrapBtn").disabled = false;
      $("ideaOnlyBtn").disabled = false;
    }
  }

  $("photoInput").addEventListener("change", e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) runSketchBuild(file);
  });

  $("ideaOnlyBtn").addEventListener("click", () => {
    const text = $("ideaInput").value.trim();
    if (!text && !recordedAudioBlob) {
      return toast("Type or speak a game idea first, or snap a drawing!");
    }
    runSketchBuild(null);
  });

  document.querySelectorAll(".test-sketch-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (btn.dataset.prompt !== undefined) {
        $("ideaInput").value = btn.dataset.prompt;
      }
      if (btn.dataset.mode) {
        preferredMode = btn.dataset.mode;
        $("modePills").querySelectorAll(".mode-pill").forEach(b => b.classList.toggle("active", b.dataset.mode === preferredMode));
      }
      try {
        setStatus("Loading backup sketch…");
        const resp = await fetch(btn.dataset.url);
        if (!resp.ok) throw new Error("Could not load backup sketch");
        const blob = await resp.blob();
        await runSketchBuild(blob);
      } catch (err) {
        setStatus("");
        toast(err.message || "Backup sketch failed");
      }
    });
  });

  function buildSampleMiniSvg(gridRows) {
    const h = gridRows.length;
    const w = gridRows[0].length;
    return `
      <svg viewBox="0 0 ${w * 10} ${h * 10}" xmlns="http://www.w3.org/2000/svg">
        ${gridRows
          .map((row, y) =>
            [...row]
              .map((ch, x) => {
                const px = x * 10;
                const py = y * 10;
                if (ch === "#") return `<rect x="${px + 1}" y="${py + 1}" width="8" height="8" rx="1.5" fill="#7C74BD"/>`;
                if (ch === "o") return `<circle cx="${px + 5}" cy="${py + 5}" r="2.5" fill="none" stroke="#E5A93C" stroke-width="1.7"/>`;
                if (ch === "x") return `<path d="M${px + 2.5} ${py + 2.5}L${px + 7.5} ${py + 7.5}M${px + 7.5} ${py + 2.5}L${px + 2.5} ${py + 7.5}" stroke="#DE6B7D" stroke-width="1.7"/>`;
                if (ch === "P") return `<circle cx="${px + 5}" cy="${py + 5}" r="3" fill="#3BA3C7"/>`;
                if (ch === "F") return `<rect x="${px + 2}" y="${py + 2}" width="6" height="6" rx="1.5" fill="#4B9F78"/>`;
                return "";
              })
              .join("")
          )
          .join("")}
      </svg>
    `;
  }

  async function loadSamples() {
    try {
      samples = await window.SketchAPI.fetchSamples();
    } catch {
      samples = [];
    }
    const gridEl = $("sampleGrid");
    gridEl.innerHTML = "";
    samples.forEach(s => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sample-card";
      btn.dataset.testid = "sample-card";
      btn.dataset.sampleId = s.id || s.gameMode || "sample";
      btn.dataset.sampleMode = s.gameMode || "quest";
      btn.innerHTML = `
        ${buildSampleMiniSvg(s.grid)}
        <div style="font-weight:700; font-size:0.86rem;">${s.sprites?.hero || "🎮"} ${s.name}</div>
        <div style="font-size:0.74rem; color:var(--ink-soft);">${s.gameMode.toUpperCase()}</div>
      `;
      btn.addEventListener("click", () => {
        acceptLevel({ ...s, source: "sample", buildMs: 0, fixes: [] }, null);
      });
      gridEl.appendChild(btn);
    });
  }

  // Screen 2: Stamp & Gemini's View
  function renderStampDock() {
    const dock = $("stampDock");
    dock.innerHTML = "";
    TOOLS.forEach(t => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `stamp-tool ${activeTool === t.sym ? "active" : ""}`;
      btn.textContent = `${t.icon} ${t.label}`;
      btn.addEventListener("click", () => {
        activeTool = t.sym;
        renderStampDock();
      });
      dock.appendChild(btn);
    });
  }

  function applyStamp(y, x) {
    if (activeTool === "P" || activeTool === "F") {
      editGrid.forEach((r, ry) =>
        r.forEach((c, rx) => {
          if (c === activeTool) editGrid[ry][rx] = ".";
        })
      );
    }
    editGrid[y][x] = activeTool;
    renderStampBoard();
  }

  function renderStampBoard() {
    const board = $("stampBoard");
    board.style.gridTemplateColumns = `repeat(${editGrid[0].length}, 1fr)`;
    board.innerHTML = "";
    editGrid.forEach((row, y) => {
      row.forEach((sym, x) => {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.className = `tile-btn ${sym === "#" ? "is-wall" : ""}`;
        if (sym === "o") cell.textContent = "🪙";
        else if (sym === "x") cell.textContent = "❌";
        else if (sym === "P") cell.textContent = "P";
        else if (sym === "F") cell.textContent = "🏁";

        cell.addEventListener("pointerdown", e => {
          e.preventDefault();
          painting = true;
          applyStamp(y, x);
        });
        cell.addEventListener("pointerenter", () => {
          if (painting) applyStamp(y, x);
        });
        board.appendChild(cell);
      });
    });
  }

  function renderStampView() {
    $("editTitlePreview").textContent = currentLevel.title || "Your Level";
    const box = $("stampPhotoBox");
    if (uploadedDataUrl) {
      box.innerHTML = `<img src="${uploadedDataUrl}" alt="Uploaded drawing preview" />`;
    } else {
      box.innerHTML = buildSampleMiniSvg(editGrid.map(r => r.join("")));
    }

    const chips = $("geminiMetaChips");
    chips.innerHTML = "";
    if (currentLevel.buildMs) {
      const sec = (currentLevel.buildMs / 1000).toFixed(1);
      chips.innerHTML += `<span class="info-chip speed">⚡ ${currentLevel.model || "Gemini"} · ${sec}s</span>`;
    }
    if (currentLevel.decision?.source === "gemini-decision-1") {
      const pct = Math.round((currentLevel.decision.confidence || 0.5) * 100);
      chips.innerHTML += `<span class="info-chip decision">🎯 Decision 1: ${currentLevel.decision.bestEngine} (${pct}%)</span>`;
    }
    if (currentLevel.gameMode === "custom" && currentLevel.customGame?.genreLabel) {
      chips.innerHTML += `<span class="info-chip decision">🪄 ${currentLevel.customGame.genreLabel}</span>`;
    }
    (currentLevel.fixes || []).forEach(f => {
      chips.innerHTML += `<span class="info-chip">✓ ${f}</span>`;
    });

    const extraNote =
      currentLevel.gameMode === "custom" && currentLevel.customGame?.controlsHint
        ? ` · Controls: ${currentLevel.customGame.controlsHint}`
        : "";
    $("sketchNotesText").textContent = (currentLevel.sketchNotes || "") + extraNote;

    renderStampDock();
    renderStampBoard();
  }

  $("changeSketchBtn").addEventListener("click", () => goStep(1));
  $("resetGridBtn").addEventListener("click", () => {
    editGrid = originalGrid.map(r => [...r]);
    renderStampBoard();
    toast("Grid reset");
  });
  $("editModeSelect").addEventListener("change", e => {
    if (currentLevel) currentLevel.gameMode = e.target.value;
  });
  $("playNowBtn").addEventListener("click", () => {
    currentLevel.grid = editGrid.map(r => r.join(""));
    currentLevel.gameMode = $("editModeSelect").value;
    goStep(3);
  });

  // Screen 3: Play Engine
  const playCanvas = $("playCanvas");
  game = window.SketchGame.mount(playCanvas, {
    onHudUpdate: hud => {
      $("hudCoins").textContent = `${hud.coinsGot} / ${hud.coinsTotal}`;
      $("hudDeaths").textContent = `${hud.deaths}`;
      const secVal = hud.timeLeftSec !== null && hud.timeLeftSec !== undefined ? hud.timeLeftSec : hud.timeSec;
      const mins = Math.floor(secVal / 60);
      const secs = String(secVal % 60).padStart(2, "0");
      $("hudTime").textContent = `${mins}:${secs}`;
    },
    onDeath: ({ deaths }) => {
      if (deaths >= 5) {
        toast("Tip: Tap 'Coach: Adapt My Game' for an easier setup!");
      }
    },
    onWin: stats => {
      $("resultHeading").textContent = `Level Cleared! ${"⭐".repeat(stats.stars || 3)}`;
      $("winStats").innerHTML = `
        <span class="hud-chip coins">🪙 ${stats.coinsGot}/${stats.coinsTotal}</span>
        <span class="hud-chip deaths">💀 ${stats.deaths}</span>
        <span class="hud-chip time">⏱️ ${stats.timeSec}s</span>
      `;
      $("winSheet").classList.add("show");
    },
    onLoss: stats => {
      $("resultHeading").textContent = stats.reason || "Time's Up!";
      $("winStats").innerHTML = `
        <span class="hud-chip coins">🪙 ${stats.coinsGot}/${stats.coinsTotal}</span>
        <span class="hud-chip deaths">💀 ${stats.deaths}</span>
      `;
      $("winSheet").classList.add("show");
    }
  });

  function launchPlay() {
    $("winSheet").classList.remove("show");
    const gm = currentLevel.gameMode || "quest";
    $("playTitle").textContent = currentLevel.title || "Sketch Game";
    $("playStory").textContent = currentLevel.story || "";
    const customRule =
      gm === "custom" && currentLevel.customGame?.genreLabel
        ? `${currentLevel.customGame.genreLabel} · ${currentLevel.customGame.controlsHint || "Custom Sandbox"}`
        : T.modeRules[gm] || T.modeRules.quest;
    $("modeRuleBanner").textContent = customRule;
    $("actionBtn").textContent = T.actionLabels[gm] || "🅰️ Action";
    $("controlsHelpText").textContent =
      gm === "custom" && currentLevel.customGame?.controlsHint
        ? currentLevel.customGame.controlsHint
        : "Arrow keys · WASD · Space (Action) · Touch";
    $("coachModeTag").textContent = currentLevel.coachTag || "Original";
    if ($("coachTitle")) {
      $("coachTitle").textContent = T.coachTitles[gm] || "🧠 Game Coach";
    }
    if (currentLevel.hint) {
      $("coachNote").textContent = currentLevel.hint;
    } else if (gm === "custom" && currentLevel.customGame?.genreLabel) {
      $("coachNote").textContent = `Playing ${currentLevel.customGame.genreLabel}! Too tricky or too easy? Ask Coach to tune speed and difficulty.`;
    } else {
      $("coachNote").textContent = T.defaultCoachNotes[gm] || T.defaultCoachNotes.quest;
    }
    game.loadLevel(currentLevel);
  }

  $("restartBtn").addEventListener("click", () => {
    $("winSheet").classList.remove("show");
    game.restart();
  });
  $("winReplayBtn").addEventListener("click", () => {
    $("winSheet").classList.remove("show");
    game.restart();
  });
  $("editTilesBtn").addEventListener("click", () => goStep(2));

  function isActiveMaze() {
    const gm = currentLevel?.gameMode || "quest";
    return gm === "quest" || gm === "treasure" || gm === "chase" || gm === "rush";
  }

  const keyDirMap = {
    ArrowUp: "up", w: "up", W: "up",
    ArrowDown: "down", s: "down", S: "down",
    ArrowLeft: "left", a: "left", A: "left",
    ArrowRight: "right", d: "right", D: "right",
    " ": "action"
  };
  const keyStepMap = {
    ArrowUp: [0, -1], w: [0, -1], W: [0, -1],
    ArrowDown: [0, 1], s: [0, 1], S: [0, 1],
    ArrowLeft: [-1, 0], a: [-1, 0], A: [-1, 0],
    ArrowRight: [1, 0], d: [1, 0], D: [1, 0]
  };

  window.addEventListener("keydown", e => {
    if (!$("screen3").classList.contains("active")) return;
    if (document.activeElement?.tagName === "INPUT") return;
    const dir = keyDirMap[e.key];
    if (dir) {
      e.preventDefault();
      game.setInput(dir, true);
    }
    if (isActiveMaze() && keyStepMap[e.key]) {
      e.preventDefault();
      game.step(keyStepMap[e.key][0], keyStepMap[e.key][1]);
    }
  });

  window.addEventListener("keyup", e => {
    const dir = keyDirMap[e.key];
    if (dir) game.setInput(dir, false);
  });

  document.querySelectorAll(".dpad-btn").forEach(btn => {
    const dir = btn.dataset.dir;
    btn.addEventListener("pointerdown", e => {
      e.preventDefault();
      if (isActiveMaze()) {
        game.step(Number(btn.dataset.dx), Number(btn.dataset.dy));
      } else if (dir) {
        game.setInput(dir, true);
      }
    });
    const release = () => {
      if (dir) game.setInput(dir, false);
    };
    btn.addEventListener("pointerup", release);
    btn.addEventListener("pointercancel", release);
    btn.addEventListener("pointerleave", release);
  });

  const actionBtn = $("actionBtn");
  actionBtn.addEventListener("pointerdown", e => {
    e.preventDefault();
    game.setInput("action", true);
  });
  const releaseAction = () => game.setInput("action", false);
  actionBtn.addEventListener("pointerup", releaseAction);
  actionBtn.addEventListener("pointercancel", releaseAction);
  actionBtn.addEventListener("pointerleave", releaseAction);

  // Coach Adapt
  async function runAdapt(requestedMode) {
    if (!currentLevel) return;
    const stats = game.getStats();
    const btns = [$("adaptAutoBtn"), $("adaptEasierBtn"), $("adaptHarderBtn"), $("winAdaptBtn")];
    btns.forEach(b => (b.disabled = true));
    $("coachNote").textContent = T.adapting;

    try {
      const res = await window.SketchAPI.adaptLevel({
        grid: currentLevel.grid,
        deaths: stats.deaths,
        timeSec: stats.timeSec,
        coins: stats.coinsGot,
        totalCoins: stats.coinsTotal,
        won: stats.finished,
        requestedMode,
        gameMode: currentLevel.gameMode,
        title: currentLevel.title,
        previousInteractionId: currentLevel.interactionId || null,
        physics: currentLevel.physics || null,
        customGame: currentLevel.customGame || null
      });
      currentLevel.grid = res.grid;
      currentLevel.hint = res.hint;
      if (res.physics) currentLevel.physics = res.physics;
      if (res.customGame) currentLevel.customGame = res.customGame;
      if (res.difficultyScale) currentLevel.difficultyScale = res.difficultyScale;
      if (res.interactionId) currentLevel.interactionId = res.interactionId;
      currentLevel.coachTag =
        res.difficultyChange === "easier"
          ? "Gentle Path"
          : res.difficultyChange === "harder"
            ? "Extra Challenge"
            : "Adapted";
      editGrid = res.grid.map(r => [...r]);
      launchPlay();
      toast(`Coach updated game (${currentLevel.coachTag})`);
    } catch (err) {
      toast(err.message || "Coach could not adapt right now");
    } finally {
      btns.forEach(b => (b.disabled = false));
    }
  }

  $("adaptAutoBtn").addEventListener("click", () => runAdapt("auto"));
  $("winAdaptBtn").addEventListener("click", () => runAdapt("auto"));
  $("adaptEasierBtn").addEventListener("click", () => runAdapt("easier"));
  $("adaptHarderBtn").addEventListener("click", () => runAdapt("harder"));

  // Share + QR Modal
  let latestShareUrl = window.location.href;
  $("shareBtn").addEventListener("click", () => {
    if (!currentLevel) return;
    const hash = window.SketchAPI.encodeShareHash(currentLevel);
    latestShareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
    const qrBox = $("qrBox");
    if (window.qrcode) {
      const qr = window.qrcode(0, "M");
      qr.addData(latestShareUrl);
      qr.make();
      qrBox.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2 });
    } else {
      qrBox.innerHTML = `<div style="font-size:0.8rem; word-break:break-all;">${latestShareUrl}</div>`;
    }
    $("qrModal").classList.add("open");
  });

  $("copyShareBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(latestShareUrl);
      toast("Share link copied!");
    } catch {
      toast("Copy the URL from your address bar");
    }
    $("qrModal").classList.remove("open");
  });
  $("closeQrBtn").addEventListener("click", () => $("qrModal").classList.remove("open"));
  $("qrModal").addEventListener("click", e => {
    if (e.target === $("qrModal")) $("qrModal").classList.remove("open");
  });

  const shared = window.SketchAPI.decodeShareHash();
  loadSamples().then(() => {
    if (shared) {
      acceptLevel(shared, null);
      goStep(3);
      toast("Loaded shared game!");
    }
  });
})();
