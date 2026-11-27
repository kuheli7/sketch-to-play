(function () {
  const STRINGS = {
    en: {
      building: "Gemini is reading your drawing & choosing the best game engine…",
      adapting: "Coach is adapting your game…",
      listening: "Listening… tap to stop",
      speak: "Speak Idea",
      modeLabels: {
        quest: "Maze Quest",
        treasure: "Treasure Lock",
        chase: "Monster Tag",
        rush: "Time Dash",
        racer: "Drift Racer",
        platformer: "Platformer",
        blaster: "Space Blaster",
        custom: "Custom Arcade"
      },
      modeRules: {
        quest: "Maze Quest · Reach the flag & grab bonus coins",
        treasure: "Treasure Lock · Collect ALL coins to unlock the goal!",
        chase: "Monster Tag · Foes actively chase your steps!",
        rush: "Time Dash · Beat the clock (+3s per coin, -2s on hit)",
        racer: "Drift Racer · Steer corners, hit nitro pads (o), Space for Turbo!",
        platformer: "Platformer · Run & Jump (Up/Space), stomp foes from above!",
        blaster: "Space Blaster · Shoot lasers (Space/Click) & clear all foes!",
        custom: "Custom Arcade · Interactive Sandbox"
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
        racer: "✨ Coach · Drift Racer",
        platformer: "✨ Coach · Platformer",
        blaster: "✨ Coach · Space Blaster",
        custom: "✨ Coach · Custom Arcade",
        quest: "✨ Coach · Maze Quest",
        treasure: "✨ Coach · Treasure Lock",
        chase: "✨ Coach · Monster Tag",
        rush: "✨ Coach · Time Dash"
      },
      defaultCoachNotes: {
        racer: "Steer smooth lines through corners and tap ⚡ Turbo on straights! Tell Coach how to tune your track.",
        platformer: "Run, double-jump across ledges, and stomp foes from above! Tell Coach how to tune the course.",
        blaster: "Dodge and fire lasers to clear every foe and unlock the warp gate! Tell Coach what to tweak.",
        custom: "Play your custom arcade game! Too tricky or too easy? Tell Coach how to tune the speed and challenge.",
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

  // Featured 4 templates on Home, remaining behind "View All"
  const FEATURED_SAMPLE_IDS = [
    "sunlit-courtyard",
    "turbo-drift",
    "sky-jumper",
    "flappy-dragon"
  ];

  const TEMPLATE_STYLE = {
    "sunlit-courtyard": { tint: "tint-lav", wall: "#966AD8", cat: "maze" },
    "turbo-drift": { tint: "tint-pink", wall: "#EC8AB5", cat: "racing" },
    "sky-jumper": { tint: "tint-blue", wall: "#8CA0E6", cat: "platformer" },
    "flappy-dragon": { tint: "tint-cream", wall: "#EE9F58", cat: "arcade" },
    "star-blaster": { tint: "tint-lav", wall: "#7A69D4", cat: "arcade" },
    "pearl-reef": { tint: "tint-aqua", wall: "#5AA3C2", cat: "maze" },
    "space-tag": { tint: "tint-pink", wall: "#8E63C4", cat: "maze" },
    "dino-dash": { tint: "tint-peach", wall: "#E48668", cat: "maze" }
  };

  let activeScreen = "screen1";
  let preferredMode = "auto";
  let activeTool = "#";
  let uploadedDataUrl = null;
  let recordedAudioBlob = null;
  let currentLevel = null;
  let originalGrid = [];
  let editGrid = [];
  let gridEdited = false;
  let modeChanged = false;
  let samples = [];
  let showingAllTemplates = false;
  let activeTemplateFilter = "all";
  let game = null;
  let painting = false;
  let lastPaintedKey = "";
  let currentHeroCanvas = null;
  let lastProtectToastAt = 0;
  let genStepTimers = [];
  let pendingUnusableLevel = null;
  let currentActionBaseLabel = "⚡ Boost";
  let ttsAudio = null;
  let ttsAbort = null;
  let ttsPlaying = false;
  const ttsUrlCache = new Map();

  const $ = id => document.getElementById(id);

  function sfxClick() {
    try {
      window.SketchSFX?.play?.("click");
    } catch {}
  }

  function toast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), 2600);
  }

  function setStatus(msg) {
    const el = $("buildStatus");
    if (!el) return;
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

  function showScreen(screenId) {
    const prev = activeScreen;
    activeScreen = screenId;
    const allIds = ["screen1", "screenCreate", "screenGenerating", "screen2", "screen3"];
    allIds.forEach(id => {
      const el = $(id);
      if (el) el.classList.toggle("active", id === screenId);
    });

    const navMap = {
      screen1: 1,
      screenCreate: 1,
      screenGenerating: 1,
      screen2: 2,
      screen3: 3
    };
    const activeNav = navMap[screenId] || 1;
    [1, 2, 3].forEach(i => {
      const pill = $(`nav${i}`);
      if (pill) pill.classList.toggle("active", i === activeNav);
    });

    const backBtn = $("backBtn");
    if (backBtn) {
      backBtn.hidden = screenId === "screen1" || screenId === "screenGenerating";
    }
    document.body.classList.toggle("is-play-screen", screenId === "screen3");

    if (prev === "screen3" && screenId !== "screen3") {
      stopStoryNarration();
      try {
        game?.pause?.();
      } catch {}
    }

    window.scrollTo({ top: 0, behavior: "instant" });
  }

  function goStep(n) {
    if (n === 1) {
      showScreen("screen1");
    } else if (n === 2) {
      if (!currentLevel) return toast("Draw, upload a sketch, or pick a template first!");
      showScreen("screen2");
      renderStampView();
    } else if (n === 3) {
      if (!currentLevel) return toast("Draw, upload a sketch, or pick a template first!");
      showScreen("screen3");
      launchPlay();
    }
  }

  // Mute button sync (Header + Play toolbar)
  function syncMuteUi() {
    const muted = Boolean(window.SketchSFX?.muted);
    [$("muteBtn"), $("playMuteBtn")].forEach(btn => {
      if (!btn) return;
      btn.setAttribute("aria-pressed", String(muted));
      const onIcon = btn.querySelector(".icon-sound-on");
      const offIcon = btn.querySelector(".icon-sound-off");
      if (onIcon) onIcon.hidden = muted;
      if (offIcon) offIcon.hidden = !muted;
    });
    const lbl = $("playMuteLabel");
    if (lbl) lbl.textContent = muted ? "Muted" : "Sound";
  }

  function toggleMute() {
    const nextMuted = !Boolean(window.SketchSFX?.muted);
    try {
      window.SketchSFX?.setMuted?.(nextMuted);
    } catch {}
    if (nextMuted) stopStoryNarration();
    syncMuteUi();
    if (!nextMuted) sfxClick();
    toast(nextMuted ? "Sound muted" : "Sound on");
  }

  $("muteBtn")?.addEventListener("click", toggleMute);
  $("playMuteBtn")?.addEventListener("click", toggleMute);
  syncMuteUi();

  document.querySelectorAll(".swatch").forEach(btn => {
    btn.addEventListener("click", () => {
      sfxClick();
      applyTheme(btn.dataset.swatch);
    });
  });

  $("brandHomeBtn")?.addEventListener("click", () => {
    sfxClick();
    goStep(1);
  });

  $("backBtn")?.addEventListener("click", () => {
    sfxClick();
    if (activeScreen === "screen3") goStep(2);
    else if (activeScreen === "screen2") showScreen("screenCreate");
    else goStep(1);
  });

  $("nav1").addEventListener("click", () => {
    sfxClick();
    goStep(1);
  });
  $("nav2").addEventListener("click", () => {
    sfxClick();
    goStep(2);
  });
  $("nav3").addEventListener("click", () => {
    sfxClick();
    goStep(3);
  });

  // Home CTA & step tiles
  $("openCreateBtn")?.addEventListener("click", () => {
    sfxClick();
    showScreen("screenCreate");
  });
  $("tileSketchBtn")?.addEventListener("click", () => {
    sfxClick();
    showScreen("screenCreate");
  });
  $("tileGenerateBtn")?.addEventListener("click", () => {
    sfxClick();
    showScreen("screenCreate");
  });
  $("tilePlayBtn")?.addEventListener("click", () => {
    sfxClick();
    $("templatesSection")?.scrollIntoView({ behavior: "smooth" });
  });

  // SketchPad integration (Item 2)
  function openSketchPadFlow() {
    sfxClick();
    if (!window.SketchPad || typeof window.SketchPad.open !== "function") {
      toast("Drawing pad isn't loaded — upload a photo or type an idea!");
      return;
    }
    let syncCancelled = false;
    let receivedBlob = false;
    const t0 = performance.now();
    window.SketchPad.open(blob => {
      if (blob) {
        receivedBlob = true;
        runSketchBuild(blob);
      } else if (performance.now() - t0 < 40) {
        syncCancelled = true;
      }
    });
    if (syncCancelled && !receivedBlob) {
      toast("Drawing pad is coming soon — try Upload a Sketch or Describe your idea!");
    }
  }

  $("quickDrawBtn")?.addEventListener("click", openSketchPadFlow);
  $("drawHereBtn")?.addEventListener("click", openSketchPadFlow);
  $("quickUploadBtn")?.addEventListener("click", () => {
    sfxClick();
    $("photoInput")?.click();
  });

  $("modePills").querySelectorAll(".mode-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      sfxClick();
      preferredMode = btn.dataset.mode;
      $("modePills").querySelectorAll(".mode-pill").forEach(b => b.classList.toggle("active", b === btn));
    });
  });

  window.addEventListener("pointerup", () => {
    painting = false;
    lastPaintedKey = "";
  });
  window.addEventListener("pointercancel", () => {
    painting = false;
    lastPaintedKey = "";
  });

  // Voice Input (Item 8: wait for recording to finish + skip audio when SpeechRecognition got text)
  let mediaRecorder = null;
  let audioChunks = [];
  let speechRec = null;
  let isRecording = false;
  let speechProducedText = false;
  let pendingStopPromise = null;
  let resolveStopPromise = null;

  $("voiceBtn").addEventListener("click", async () => {
    if (isRecording) {
      await stopRecording();
      return;
    }

    sfxClick();
    isRecording = true;
    speechProducedText = false;
    recordedAudioBlob = null;
    $("voiceBtn").classList.add("recording");
    $("voiceBtnLabel").textContent = T.listening;

    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (SpeechRec) {
      try {
        speechRec = new SpeechRec();
        speechRec.lang = "en-US";
        speechRec.interimResults = true;
        speechRec.onresult = ev => {
          const transcript = Array.from(ev.results).map(r => r[0].transcript).join(" ").trim();
          if (transcript) {
            speechProducedText = true;
            $("ideaInput").value = transcript;
          }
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
            if (!speechProducedText && !$("ideaInput").value.trim()) {
              setStatus("Transcribing your voice idea…");
              const res = await window.SketchAPI.transcribeVoice(recordedAudioBlob).catch(() => ({ text: "" }));
              setStatus("");
              if (res.text) {
                $("ideaInput").value = res.text;
                speechProducedText = true;
              }
            }
          }
          if (resolveStopPromise) {
            resolveStopPromise();
            resolveStopPromise = null;
          }
        };
        mediaRecorder.start();
      } catch {
        if (!speechRec) {
          toast("Microphone blocked — type your idea in the box instead!");
          await stopRecording();
        }
      }
    }
  });

  function stopRecording() {
    if (!isRecording) return pendingStopPromise || Promise.resolve();
    isRecording = false;
    $("voiceBtn").classList.remove("recording");
    $("voiceBtnLabel").textContent = T.speak;
    try { speechRec?.stop(); } catch {}

    if (mediaRecorder && mediaRecorder.state !== "inactive") {
      pendingStopPromise = new Promise(resolve => {
        resolveStopPromise = resolve;
        setTimeout(() => {
          if (resolveStopPromise) {
            resolveStopPromise();
            resolveStopPromise = null;
          }
        }, 1200);
        try {
          mediaRecorder.stop();
        } catch {
          resolve();
        }
      });
      return pendingStopPromise;
    }
    return Promise.resolve();
  }

  // Timed Generating Checklist (Item 5)
  function clearGenTimers() {
    genStepTimers.forEach(t => clearTimeout(t));
    genStepTimers = [];
  }

  function setGenStepState(activeIdx) {
    const rows = document.querySelectorAll("#genChecklist .check-row");
    rows.forEach((row, idx) => {
      row.classList.toggle("done", idx < activeIdx);
      row.classList.toggle("active", idx === activeIdx);
    });
  }

  function startGeneratingScreen() {
    clearGenTimers();
    pendingUnusableLevel = null;
    const tipCard = $("photoTipCard");
    if (tipCard) tipCard.hidden = true;
    const list = $("genChecklist");
    if (list) list.hidden = false;

    setGenStepState(0);
    showScreen("screenGenerating");

    genStepTimers.push(setTimeout(() => setGenStepState(1), 1100));
    genStepTimers.push(setTimeout(() => setGenStepState(2), 2400));
  }

  function finishGeneratingScreen() {
    clearGenTimers();
    setGenStepState(3);
  }

  function showPhotoTip(level, previewUrl) {
    clearGenTimers();
    pendingUnusableLevel = { level, previewUrl };
    const backBtn = $("backBtn");
    if (backBtn) backBtn.hidden = false;
    const list = $("genChecklist");
    if (list) list.hidden = true;
    const tipText = $("photoTipText");
    if (tipText) {
      tipText.textContent =
        level.decision?.photoTip ||
        "That photo was a bit hard to read. Try brighter lighting, bold dark lines, or draw right on our canvas!";
    }
    const tipCard = $("photoTipCard");
    if (tipCard) tipCard.hidden = false;
  }

  $("retryPhotoBtn")?.addEventListener("click", () => {
    sfxClick();
    showScreen("screenCreate");
    $("photoInput")?.click();
  });
  $("retryDrawBtn")?.addEventListener("click", () => {
    openSketchPadFlow();
  });
  $("continueAnywayBtn")?.addEventListener("click", () => {
    sfxClick();
    if (pendingUnusableLevel) {
      const { level, previewUrl } = pendingUnusableLevel;
      pendingUnusableLevel = null;
      acceptLevel(level, previewUrl);
    } else {
      showScreen("screenCreate");
    }
  });

  // Local BFS & 0-1 BFS grid validation (fallback for Screen 2 editor + solver stats)
  function localValidateGrid(matrix) {
    const rows = matrix.length;
    const cols = matrix[0]?.length || 0;
    const grid = matrix.map(r => [...r]);
    let changed = false;
    const fixes = [];

    let pPos = null;
    let fPos = null;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (grid[y][x] === "P") {
          if (!pPos) pPos = { x, y };
          else {
            grid[y][x] = ".";
            changed = true;
          }
        }
        if (grid[y][x] === "F") {
          if (!fPos) fPos = { x, y };
          else {
            grid[y][x] = ".";
            changed = true;
          }
        }
      }
    }

    if (!pPos) {
      pPos = { x: Math.min(1, cols - 1), y: Math.min(1, rows - 1) };
      grid[pPos.y][pPos.x] = "P";
      changed = true;
      fixes.push("Restored missing Start (P)");
    }
    if (!fPos || (fPos.x === pPos.x && fPos.y === pPos.y)) {
      fPos = { x: Math.max(1, cols - 2), y: Math.max(1, rows - 2) };
      if (fPos.x === pPos.x && fPos.y === pPos.y) fPos = { x: Math.max(0, cols - 1), y: 0 };
      grid[fPos.y][fPos.x] = "F";
      changed = true;
      fixes.push("Restored missing Goal (F)");
    }

    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    function bfsPathLen() {
      const dist = Array.from({ length: rows }, () => Array(cols).fill(-1));
      const q = [[pPos.x, pPos.y]];
      dist[pPos.y][pPos.x] = 0;
      let head = 0;
      while (head < q.length) {
        const [cx, cy] = q[head++];
        if (cx === fPos.x && cy === fPos.y) return dist[cy][cx];
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          if (grid[ny][nx] === "#" || dist[ny][nx] !== -1) continue;
          dist[ny][nx] = dist[cy][cx] + 1;
          q.push([nx, ny]);
        }
      }
      return -1;
    }

    let wallsOpened = 0;
    let pathLen = bfsPathLen();
    if (pathLen === -1) {
      // 0-1 BFS to open minimal interior walls
      const INF = 1e9;
      const cost = Array.from({ length: rows }, () => Array(cols).fill(INF));
      const parent = Array.from({ length: rows }, () => Array(cols).fill(null));
      const dq = [[pPos.x, pPos.y]];
      cost[pPos.y][pPos.x] = 0;
      while (dq.length > 0) {
        const [cx, cy] = dq.shift();
        if (cx === fPos.x && cy === fPos.y) break;
        for (const [dx, dy] of dirs) {
          const nx = cx + dx;
          const ny = cy + dy;
          if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
          const isOuter = nx === 0 || ny === 0 || nx === cols - 1 || ny === rows - 1;
          if (isOuter && !(nx === fPos.x && ny === fPos.y)) continue;
          const stepCost = grid[ny][nx] === "#" ? 1 : 0;
          const nextCost = cost[cy][cx] + stepCost;
          if (nextCost < cost[ny][nx]) {
            cost[ny][nx] = nextCost;
            parent[ny][nx] = [cx, cy];
            if (stepCost === 0) dq.unshift([nx, ny]);
            else dq.push([nx, ny]);
          }
        }
      }
      let cur = [fPos.x, fPos.y];
      while (cur) {
        const [x, y] = cur;
        if (grid[y][x] === "#") {
          grid[y][x] = ".";
          wallsOpened++;
        }
        cur = parent[y][x];
      }
      if (wallsOpened > 0) {
        changed = true;
        fixes.push(`Opened ${wallsOpened} wall${wallsOpened > 1 ? "s" : ""} so Goal is reachable`);
      }
      pathLen = bfsPathLen();
    }

    return {
      grid: grid.map(r => r.join("")),
      changed,
      fixes,
      verification: {
        solvable: pathLen > 0,
        pathLength: Math.max(0, pathLen),
        wallsOpened,
        checks: ["Start & Goal present", pathLen > 0 ? "Goal reachable" : "Path repaired"]
      }
    };
  }

  let serverValidateUnavailable = false;

  async function validateEditorGrid(mode, { forceServer = false } = {}) {
    const gridRows = editGrid.map(r => r.join(""));
    const shouldCallServer = !serverValidateUnavailable && (forceServer || gridEdited || modeChanged);

    if (shouldCallServer) {
      try {
        let data = null;
        if (typeof window.SketchAPI?.validateGrid === "function") {
          data = await window.SketchAPI.validateGrid({ grid: gridRows, mode: mode || "quest" });
        } else {
          const res = await fetch("/api/validate", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ grid: gridRows, mode: mode || "quest" })
          });
          if (res.status === 404) {
            serverValidateUnavailable = true;
          } else if (res.ok) {
            data = await res.json();
          }
        }
        if (data) {
          if (Array.isArray(data.grid) && data.grid.length > 0) {
            editGrid = data.grid.map(r => [...r]);
            currentLevel.grid = data.grid;
          }
          if (data.verification) {
            currentLevel.verification = data.verification;
          }
          if (Array.isArray(data.fixes)) {
            currentLevel.fixes = data.fixes;
          }
          if (data.changed) {
            const noteText =
              (Array.isArray(data.fixes) && data.fixes[0]) ||
              "Auto-fixed your grid so it stays fun and solvable!";
            showValidateNote(noteText);
            toast(noteText);
          } else {
            showValidateNote("");
          }
          gridEdited = false;
          modeChanged = false;
          return { ok: true, changed: Boolean(data.changed) };
        }
      } catch {
        // Fall through to local validation
      }
    }

    const local = localValidateGrid(editGrid);
    if (local.changed) {
      editGrid = local.grid.map(r => [...r]);
      currentLevel.grid = local.grid;
      const msg = local.fixes[0] || "Auto-fixed your grid so the Goal is reachable!";
      showValidateNote(msg);
      toast(msg);
    } else {
      showValidateNote("");
    }
    if (!currentLevel.verification || gridEdited || local.changed) {
      currentLevel.verification = local.verification;
    }
    gridEdited = false;
    modeChanged = false;
    return { ok: true, changed: local.changed };
  }

  function showValidateNote(msg) {
    const el = $("validateNote");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
    } else {
      el.textContent = `🔧 ${msg}`;
      el.hidden = false;
    }
  }

  // Hero Doodle Cutout (Item 7)
  async function updateHeroCutout(level, previewUrl) {
    currentHeroCanvas = null;
    const badge = $("heroCutoutBadge");
    if (badge) badge.hidden = true;
    if (!game?.setHeroImage) return;
    game.setHeroImage(null);
    if (level?.heroBox && previewUrl && window.SketchDoodle?.cutout) {
      try {
        const cutoutCanvas = await window.SketchDoodle.cutout(previewUrl, level.heroBox);
        if (currentLevel !== level) return;
        currentHeroCanvas = cutoutCanvas || null;
        game.setHeroImage(currentHeroCanvas);
        if (badge) badge.hidden = !currentHeroCanvas;
        return;
      } catch {
        // Fallback to emoji hero
      }
    }
  }

  function acceptLevel(level, previewUrl) {
    currentLevel = level;
    uploadedDataUrl = previewUrl || null;
    originalGrid = level.grid.map(r => [...r]);
    editGrid = level.grid.map(r => [...r]);
    gridEdited = false;
    modeChanged = false;
    showValidateNote("");
    applyTheme(level.theme || "pastel");

    const modeSel = $("editModeSelect");
    const customOpt = modeSel.querySelector('option[value="custom"]');
    if (customOpt) {
      customOpt.disabled = !level.customGame?.code;
    }
    modeSel.value = level.gameMode || "quest";

    // Prepare doodle sprite cutout asynchronously if heroBox is present
    updateHeroCutout(level, previewUrl);

    goStep(2);
    if (level.note) toast(level.note);
  }

  async function runSketchBuild(file) {
    // Item 8: always wait for voice recording to finish first
    if (isRecording) {
      await stopRecording();
    }

    setStatus(T.building);
    $("snapWrapBtn").disabled = true;
    $("ideaOnlyBtn").disabled = true;
    startGeneratingScreen();

    try {
      let downscaled = null;
      if (file) {
        downscaled = await window.SketchAPI.downscaleImage(file, 1280);
      }

      const ideaText = $("ideaInput").value.trim();
      // Item 8: Don't send audio if speech recognition already produced text
      const audioToSend = ideaText || speechProducedText ? null : recordedAudioBlob;

      const level = await window.SketchAPI.buildLevel({
        file: downscaled?.blob || null,
        prompt: ideaText,
        audioBlob: audioToSend,
        preferredMode
      });
      recordedAudioBlob = null;
      speechProducedText = false;

      finishGeneratingScreen();

      if (level.decision?.unusablePhoto) {
        showPhotoTip(level, downscaled?.dataUrl || null);
        return;
      }

      acceptLevel(level, downscaled?.dataUrl || null);
    } catch (err) {
      clearGenTimers();
      showScreen("screenCreate");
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

  $("ideaOnlyBtn").addEventListener("click", async () => {
    sfxClick();
    if (isRecording) {
      await stopRecording();
    }
    const text = $("ideaInput").value.trim();
    if (!text && !recordedAudioBlob) {
      return toast("Type or speak a game idea first, or draw/upload a sketch!");
    }
    runSketchBuild(null);
  });

  $("ideaInput")?.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("ideaOnlyBtn")?.click();
    }
  });

  document.querySelectorAll(".test-sketch-btn").forEach(btn => {
    btn.addEventListener("click", async () => {
      sfxClick();
      if (btn.dataset.prompt !== undefined) {
        $("ideaInput").value = btn.dataset.prompt;
      }
      if (btn.dataset.mode) {
        preferredMode = btn.dataset.mode;
        $("modePills").querySelectorAll(".mode-pill").forEach(b => b.classList.toggle("active", b.dataset.mode === preferredMode));
      }
      try {
        setStatus("Loading sample sketch…");
        const resp = await fetch(btn.dataset.url);
        if (!resp.ok) throw new Error("Could not load sample sketch");
        const blob = await resp.blob();
        await runSketchBuild(blob);
      } catch (err) {
        setStatus("");
        toast(err.message || "Sample sketch failed");
      }
    });
  });

  let svgUid = 0;

  function buildSampleMiniSvg(gridRows, wallColor = "#9266CC", gameMode = "quest") {
    const h = gridRows.length;
    const w = gridRows[0].length;
    const vw = w * 10;
    const vh = h * 10;
    const uid = ++svgUid;

    if (gameMode === "custom") {
      // Flappy / Custom Arcade preview: pastel sky, candy pillars, diamonds, and gliding hero
      return `
        <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="flSky${uid}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FFF4FA"/>
              <stop offset="100%" stop-color="#FFE8D6"/>
            </linearGradient>
          </defs>
          <rect width="120" height="70" fill="url(#flSky${uid})" rx="6"/>
          <ellipse cx="26" cy="15" rx="13" ry="5" fill="#FFFFFF" opacity="0.85"/>
          <ellipse cx="88" cy="13" rx="15" ry="5.5" fill="#FFFFFF" opacity="0.85"/>
          <rect x="44" y="0" width="11" height="22" rx="3" fill="#EC7EA9"/>
          <rect x="42" y="18" width="15" height="5" rx="2" fill="#D45B8C"/>
          <rect x="44" y="47" width="11" height="23" rx="3" fill="#EC7EA9"/>
          <rect x="42" y="45" width="15" height="5" rx="2" fill="#D45B8C"/>
          <rect x="84" y="0" width="11" height="30" rx="3" fill="#F29B59"/>
          <rect x="82" y="26" width="15" height="5" rx="2" fill="#DC7A38"/>
          <rect x="84" y="54" width="11" height="16" rx="3" fill="#F29B59"/>
          <rect x="82" y="52" width="15" height="5" rx="2" fill="#DC7A38"/>
          <polygon points="49.5,31 53.5,35 49.5,39 45.5,35" fill="#38BDF8"/>
          <polygon points="89.5,39 93.5,43 89.5,47 85.5,43" fill="#38BDF8"/>
          <circle cx="22" cy="36" r="6.5" fill="#8B5CF6"/>
          <path d="M16 34 L10 30 L15 39 Z" fill="#C084FC"/>
          <circle cx="24.5" cy="34.5" r="1.4" fill="#FFFFFF"/>
        </svg>
      `;
    }

    if (gameMode === "platformer") {
      // Side-view Platformer preview: open sky, soft clouds, floating beveled ledges (no boxy border)
      return `
        <svg viewBox="0 0 ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="plSky${uid}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#EEF5FF"/>
              <stop offset="100%" stop-color="#FAFCFF"/>
            </linearGradient>
          </defs>
          <rect width="${vw}" height="${vh}" fill="url(#plSky${uid})" rx="5"/>
          <ellipse cx="${vw * 0.25}" cy="${vh * 0.2}" rx="${vw * 0.12}" ry="${vh * 0.08}" fill="#FFFFFF" opacity="0.9"/>
          <ellipse cx="${vw * 0.72}" cy="${vh * 0.16}" rx="${vw * 0.14}" ry="${vh * 0.08}" fill="#FFFFFF" opacity="0.9"/>
          ${gridRows
            .map((row, y) =>
              [...row]
                .map((ch, x) => {
                  const isSideOrTop = y === 0 || x === 0 || x === w - 1;
                  if (ch === "#" && isSideOrTop) return "";
                  const px = x * 10;
                  const py = y * 10;
                  if (ch === "#") {
                    const isFloor = y === h - 1;
                    const fill = isFloor ? "#6AA8E8" : wallColor;
                    return `<rect x="${px + 0.5}" y="${py + 1}" width="9" height="8" rx="2.4" fill="${fill}"/><rect x="${px + 1.2}" y="${py + 1}" width="7.6" height="2.2" rx="1" fill="#FFFFFF" opacity="0.35"/>`;
                  }
                  if (ch === "o") return `<circle cx="${px + 5}" cy="${py + 5}" r="3.1" fill="none" stroke="#F5B52E" stroke-width="2.1"/>`;
                  if (ch === "x") return `<circle cx="${px + 5}" cy="${py + 5.6}" r="3.1" fill="#E0637B"/>`;
                  if (ch === "P") return `<circle cx="${px + 5}" cy="${py + 5.2}" r="3.6" fill="#29A9DF"/>`;
                  if (ch === "F") return `<rect x="${px + 2}" y="${py + 2}" width="6" height="6" rx="1.6" fill="#3EA67B"/>`;
                  return "";
                })
                .join("")
            )
            .join("")}
        </svg>
      `;
    }

    if (gameMode === "racer") {
      // Top-down Drift Racer preview: asphalt road corridors, pink-coral racing barriers & nitro pads
      return `
        <svg viewBox="0 0 ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg">
          <rect width="${vw}" height="${vh}" fill="#FFF1F7" rx="5"/>
          ${gridRows
            .map((row, y) =>
              [...row]
                .map((ch, x) => {
                  const px = x * 10;
                  const py = y * 10;
                  if (ch === "#") {
                    const isOuter = y === 0 || x === 0 || y === h - 1 || x === w - 1;
                    if (isOuter) return `<rect x="${px + 1.4}" y="${py + 1.4}" width="7.2" height="7.2" rx="2.4" fill="${wallColor}" opacity="0.45"/>`;
                    return `<rect x="${px + 0.7}" y="${py + 0.7}" width="8.6" height="8.6" rx="2.8" fill="${wallColor}"/><rect x="${px + 2}" y="${py + 2}" width="6" height="2" rx="1" fill="#FFFFFF" opacity="0.35"/>`;
                  }
                  const road = `<rect x="${px}" y="${py}" width="10" height="10" fill="#47415D"/>`;
                  if (ch === "o") return road + `<circle cx="${px + 5}" cy="${py + 5}" r="2.7" fill="#FBBF24"/>`;
                  if (ch === "x") return road + `<circle cx="${px + 5}" cy="${py + 5}" r="2.4" fill="#38BDF8" opacity="0.85"/>`;
                  if (ch === "P") return road + `<rect x="${px + 2}" y="${py + 2.6}" width="6.2" height="4.8" rx="1.8" fill="#FB7185"/>`;
                  if (ch === "F") return road + `<rect x="${px + 1.8}" y="${py + 1.8}" width="6.4" height="6.4" rx="1.4" fill="#34D399"/>`;
                  return road;
                })
                .join("")
            )
            .join("")}
        </svg>
      `;
    }

    if (gameMode === "blaster") {
      // Space Blaster preview: starry indigo arena, rocky asteroids & glowing laser bolt
      return `
        <svg viewBox="0 0 ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg">
          <rect width="${vw}" height="${vh}" fill="#1E183D" rx="5"/>
          <circle cx="${vw * 0.22}" cy="${vh * 0.24}" r="1.2" fill="#FFFFFF" opacity="0.7"/>
          <circle cx="${vw * 0.56}" cy="${vh * 0.18}" r="1" fill="#C4B5FD" opacity="0.8"/>
          <circle cx="${vw * 0.8}" cy="${vh * 0.72}" r="1.3" fill="#FDE047" opacity="0.7"/>
          ${gridRows
            .map((row, y) =>
              [...row]
                .map((ch, x) => {
                  const isOuter = y === 0 || x === 0 || y === h - 1 || x === w - 1;
                  if (ch === "#" && isOuter) return "";
                  const px = x * 10;
                  const py = y * 10;
                  if (ch === "#") return `<circle cx="${px + 5}" cy="${py + 5}" r="4.1" fill="#6E5FA8"/><circle cx="${px + 3.8}" cy="${py + 3.8}" r="1.3" fill="#9E8FD8" opacity="0.6"/>`;
                  if (ch === "o") return `<circle cx="${px + 5}" cy="${py + 5}" r="2.4" fill="#FDE047"/>`;
                  if (ch === "x") return `<ellipse cx="${px + 5}" cy="${py + 5}" rx="3.4" ry="2.4" fill="#F472B6"/>`;
                  if (ch === "P") return `<polygon points="${px + 8.5},${py + 5} ${px + 2},${py + 2} ${px + 3.5},${py + 5} ${px + 2},${py + 8}" fill="#38BDF8"/>`;
                  if (ch === "F") return `<circle cx="${px + 5}" cy="${py + 5}" r="3.4" fill="none" stroke="#34D399" stroke-width="2"/>`;
                  return "";
                })
                .join("")
            )
            .join("")}
        </svg>
      `;
    }

    // Maze Quest / Treasure Lock / Monster Tag / Time Dash
    return `
      <svg viewBox="0 0 ${vw} ${vh}" xmlns="http://www.w3.org/2000/svg">
        <rect width="${vw}" height="${vh}" fill="#FCF9FF" rx="4" />
        ${gridRows
          .map((row, y) =>
            [...row]
              .map((ch, x) => {
                const px = x * 10;
                const py = y * 10;
                if (ch === "#") return `<rect x="${px + 0.8}" y="${py + 0.8}" width="8.4" height="8.4" rx="2.2" fill="${wallColor}"/>`;
                if (ch === "o") return `<circle cx="${px + 5}" cy="${py + 5}" r="2.7" fill="none" stroke="#F5B52E" stroke-width="1.9"/>`;
                if (ch === "x") return `<path d="M${px + 2.6} ${py + 2.6}L${px + 7.4} ${py + 7.4}M${px + 7.4} ${py + 2.6}L${px + 2.6} ${py + 7.4}" stroke="#E0637B" stroke-width="1.8" stroke-linecap="round"/>`;
                if (ch === "P") return `<circle cx="${px + 5}" cy="${py + 5}" r="3.2" fill="#29A9DF"/>`;
                if (ch === "F") return `<rect x="${px + 2}" y="${py + 2}" width="6" height="6" rx="1.6" fill="#3EA67B"/>`;
                return "";
              })
              .join("")
          )
          .join("")}
      </svg>
    `;
  }

  function applyTemplateVisibility() {
    const gridEl = $("sampleGrid");
    const filtersEl = $("templateFilters");
    const moreBtn = $("moreModesBtn");
    if (!gridEl) return;

    gridEl.classList.toggle("show-all", showingAllTemplates);
    if (filtersEl) filtersEl.hidden = !showingAllTemplates;
    if (moreBtn) moreBtn.textContent = showingAllTemplates ? "Show Less ↑" : "View All →";

    gridEl.querySelectorAll(".sample-card").forEach(card => {
      if (!showingAllTemplates || activeTemplateFilter === "all") {
        card.classList.remove("filter-hidden");
      } else {
        const cat = card.dataset.category || "maze";
        card.classList.toggle("filter-hidden", cat !== activeTemplateFilter);
      }
    });
  }

  $("moreModesBtn")?.addEventListener("click", () => {
    sfxClick();
    showingAllTemplates = !showingAllTemplates;
    if (!showingAllTemplates) activeTemplateFilter = "all";
    $("templateFilters")?.querySelectorAll(".filter-pill").forEach(p => {
      p.classList.toggle("active", p.dataset.filter === activeTemplateFilter);
    });
    applyTemplateVisibility();
  });

  $("templateFilters")?.querySelectorAll(".filter-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      sfxClick();
      activeTemplateFilter = btn.dataset.filter || "all";
      $("templateFilters").querySelectorAll(".filter-pill").forEach(p => p.classList.toggle("active", p === btn));
      applyTemplateVisibility();
    });
  });

  async function loadSamples() {
    try {
      samples = await window.SketchAPI.fetchSamples();
    } catch {
      samples = [];
    }

    // Order the 4 featured templates first
    const ordered = [
      ...FEATURED_SAMPLE_IDS.map(id => samples.find(s => s.id === id)).filter(Boolean),
      ...samples.filter(s => !FEATURED_SAMPLE_IDS.includes(s.id))
    ];

    const gridEl = $("sampleGrid");
    gridEl.innerHTML = "";
    ordered.forEach((s, idx) => {
      const style = TEMPLATE_STYLE[s.id] || { tint: "tint-lav", wall: "#9266CC", cat: "maze" };
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sample-card ${style.tint} ${idx >= 4 ? "sample-extra" : ""}`;
      btn.dataset.testid = "sample-card";
      btn.dataset.sampleId = s.id || s.gameMode || "sample";
      btn.dataset.sampleMode = s.gameMode || "quest";
      btn.dataset.category = style.cat;
      btn.innerHTML = `
        ${buildSampleMiniSvg(s.grid, style.wall, s.gameMode)}
        <div class="sample-name">${s.name}</div>
        <div class="sample-mode-tag">${T.modeLabels[s.gameMode] || s.gameMode}</div>
      `;
      btn.addEventListener("click", () => {
        sfxClick();
        acceptLevel({ ...s, source: "sample", buildMs: 0, fixes: [] }, null);
      });
      gridEl.appendChild(btn);
    });
    applyTemplateVisibility();
  }

  // Review Screen (Screen 2): Stamp Editor & Gemini's Decision Card
  function renderStampDock() {
    const dock = $("stampDock");
    dock.innerHTML = "";
    TOOLS.forEach(t => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `stamp-tool ${activeTool === t.sym ? "active" : ""}`;
      btn.textContent = `${t.icon} ${t.label}`;
      btn.addEventListener("click", () => {
        sfxClick();
        activeTool = t.sym;
        renderStampDock();
      });
      dock.appendChild(btn);
    });
  }

  // Item 1: Painting over P or F must NEVER erase them
  function applyStamp(y, x) {
    const current = editGrid[y][x];
    if ((current === "P" || current === "F") && activeTool !== current) {
      const now = Date.now();
      if (now - lastProtectToastAt > 1200) {
        lastProtectToastAt = now;
        const label = current === "P" ? "Start (P)" : "Goal (F)";
        toast(`${label} can't be erased — select ${label} to move it!`);
      }
      return;
    }

    if (activeTool === "P" || activeTool === "F") {
      editGrid.forEach((r, ry) =>
        r.forEach((c, rx) => {
          if (c === activeTool) editGrid[ry][rx] = ".";
        })
      );
    }

    if (editGrid[y][x] !== activeTool) {
      editGrid[y][x] = activeTool;
      gridEdited = true;
      renderStampBoard();
    }
  }

  function renderStampBoard() {
    const board = $("stampBoard");
    board.style.gridTemplateColumns = `repeat(${editGrid[0].length}, 1fr)`;
    board.innerHTML = "";
    editGrid.forEach((row, y) => {
      row.forEach((sym, x) => {
        const cell = document.createElement("button");
        cell.type = "button";
        cell.dataset.x = String(x);
        cell.dataset.y = String(y);
        cell.className = `tile-btn ${sym === "#" ? "is-wall" : ""} ${sym === "P" ? "is-start" : ""} ${sym === "F" ? "is-goal" : ""}`;
        if (sym === "o") cell.innerHTML = '<span class="t-coin" aria-hidden="true"></span>';
        else if (sym === "x") cell.innerHTML = '<span class="t-foe" aria-hidden="true">✕</span>';
        else if (sym === "P") cell.innerHTML = '<span class="t-start">P</span>';
        else if (sym === "F") cell.innerHTML = '<span class="t-goal" aria-hidden="true">🏁</span>';

        cell.addEventListener("pointerdown", e => {
          e.preventDefault();
          painting = true;
          lastPaintedKey = `${y},${x}`;
          applyStamp(y, x);
        });
        cell.addEventListener("pointerenter", () => {
          if (painting) {
            const key = `${y},${x}`;
            if (key !== lastPaintedKey) {
              lastPaintedKey = key;
              applyStamp(y, x);
            }
          }
        });
        board.appendChild(cell);
      });
    });
  }

  // Smooth touch-drag painting across tiles on mobile phones & tablets
  $("stampBoard")?.addEventListener("pointermove", e => {
    if (!painting) return;
    const hit = document.elementFromPoint(e.clientX, e.clientY)?.closest?.(".tile-btn");
    if (!hit) return;
    const y = Number(hit.dataset.y);
    const x = Number(hit.dataset.x);
    if (!Number.isInteger(y) || !Number.isInteger(x)) return;
    const key = `${y},${x}`;
    if (key !== lastPaintedKey) {
      lastPaintedKey = key;
      applyStamp(y, x);
    }
  });

  function renderDecisionCard() {
    const safeBadge = $("decisionSafeBadge");
    const kidSafeNote = $("kidSafeNote");
    const isBlocked = currentLevel.decision?.kidSafe === false;
    if (safeBadge) {
      safeBadge.textContent = isBlocked ? "🛡️ Kid-safe check" : "✓ Kid-safe";
      safeBadge.classList.toggle("is-blocked", isBlocked);
    }
    if (kidSafeNote) {
      if (isBlocked) {
        kidSafeNote.textContent =
          currentLevel.note ||
          "Let's keep it kid-friendly! Here's a fun game instead. Try a different idea.";
        kidSafeNote.hidden = false;
      } else {
        kidSafeNote.hidden = true;
        kidSafeNote.textContent = "";
      }
    }

    const chips = $("geminiMetaChips");
    chips.innerHTML = "";
    const gm = currentLevel.gameMode || "quest";
    const modeName = T.modeLabels[gm] || gm;
    const realModel = currentLevel.decision?.modelUsed || currentLevel.model || "";
    const isRealGeminiModel = Boolean(realModel && !/^sample/i.test(realModel));

    if (currentLevel.decision) {
      const engine = T.modeLabels[currentLevel.decision.bestEngine] || currentLevel.decision.bestEngine || modeName;
      const pct = Math.round((currentLevel.decision.confidence || 0.5) * 100);
      chips.innerHTML += `<span class="info-chip decision">🎯 ${engine} · ${pct}% confidence</span>`;
      if (currentLevel.decision.escalated || /neon/i.test(realModel)) {
        chips.innerHTML += `<span class="info-chip neon">⚡ Escalated to Gemini 4 Neon</span>`;
      }
    } else {
      chips.innerHTML += `<span class="info-chip decision">🎮 ${modeName}</span>`;
      if (/neon/i.test(realModel)) {
        chips.innerHTML += `<span class="info-chip neon">⚡ Escalated to Gemini 4 Neon</span>`;
      }
    }

    if (isRealGeminiModel) {
      const secPart = currentLevel.buildMs ? ` · ${(currentLevel.buildMs / 1000).toFixed(1)}s` : "";
      chips.innerHTML += `<span class="info-chip speed">⚡ ${realModel}${secPart}</span>`;
    } else if (currentLevel.buildMs) {
      const sec = (currentLevel.buildMs / 1000).toFixed(1);
      chips.innerHTML += `<span class="info-chip speed">⚡ Gemini · ${sec}s</span>`;
    }
    if (gm === "custom" && currentLevel.customGame?.genreLabel) {
      chips.innerHTML += `<span class="info-chip decision">🪄 ${currentLevel.customGame.genreLabel}</span>`;
    }
    (currentLevel.fixes || []).forEach(f => {
      chips.innerHTML += `<span class="info-chip">✓ ${f}</span>`;
    });

    // Solver Verified Badge (Item 3)
    let ver = currentLevel.verification;
    if (!ver) {
      const localCheck = localValidateGrid(editGrid);
      ver = localCheck.verification;
      if (currentLevel.stats?.shortestPathLen > 0) {
        ver.pathLength = currentLevel.stats.shortestPathLen;
      }
    }
    const pathLen = ver.pathLength ?? currentLevel.stats?.shortestPathLen ?? 0;
    const wallsOpened = ver.wallsOpened ?? 0;
    const wallsLabel = `${wallsOpened} wall${wallsOpened === 1 ? "" : "s"} opened`;
    const badgeText = ver.solvable === false
      ? "Solver check: tap Play to repair path"
      : pathLen > 0
        ? `Solver verified: ${pathLen}-step path · ${wallsLabel}`
        : `Solver verified: level ready · ${wallsLabel}`;
    const solverTextEl = $("solverBadgeText");
    if (solverTextEl) solverTextEl.textContent = badgeText;
    const solverBanner = $("solverBadge");
    if (solverBanner) {
      solverBanner.title = Array.isArray(ver.checks) && ver.checks.length
        ? ver.checks.join(" · ")
        : badgeText;
    }
  }

  function renderStampView() {
    $("editTitlePreview").textContent = currentLevel.title || "Your Level";
    const box = $("stampPhotoBox");
    const previewCard = $("sketchPreviewCard");
    const underlayBar = $("underlayBar");
    const underlayImg = $("stampUnderlayImg");
    const stampBoard = $("stampBoard");

    if (uploadedDataUrl) {
      previewCard?.classList.remove("no-photo");
      box.innerHTML = `<img src="${uploadedDataUrl}" alt="Uploaded drawing preview" />`;
      if (underlayBar && underlayImg) {
        const op = Number($("underlayRange")?.value ?? 20);
        underlayBar.hidden = false;
        underlayImg.src = uploadedDataUrl;
        underlayImg.hidden = false;
        underlayImg.style.opacity = String(op / 100);
        stampBoard?.classList.toggle("has-underlay", op > 0);
      }
    } else {
      previewCard?.classList.add("no-photo");
      const st = TEMPLATE_STYLE[currentLevel.id] || { wall: "#9266CC" };
      box.innerHTML = buildSampleMiniSvg(editGrid.map(r => r.join("")), st.wall, currentLevel.gameMode || "quest");
      if (underlayBar && underlayImg) {
        underlayBar.hidden = true;
        underlayImg.hidden = true;
      }
      stampBoard?.classList.remove("has-underlay");
    }

    renderDecisionCard();

    const extraNote =
      currentLevel.gameMode === "custom" && currentLevel.customGame?.controlsHint
        ? ` · Controls: ${currentLevel.customGame.controlsHint}`
        : "";
    $("sketchNotesText").textContent = (currentLevel.sketchNotes || "") + extraNote;

    renderStampDock();
    renderStampBoard();
  }

  $("underlayRange")?.addEventListener("input", e => {
    const val = Number(e.target.value);
    const underlayImg = $("stampUnderlayImg");
    if (underlayImg) underlayImg.style.opacity = String(val / 100);
    $("stampBoard")?.classList.toggle("has-underlay", val > 0);
  });

  $("changeSketchBtn").addEventListener("click", () => {
    sfxClick();
    showScreen("screenCreate");
  });

  $("resetGridBtn").addEventListener("click", () => {
    sfxClick();
    editGrid = originalGrid.map(r => [...r]);
    gridEdited = true;
    renderStampBoard();
    renderDecisionCard();
    toast("Grid reset");
  });

  $("editModeSelect").addEventListener("change", async e => {
    if (!currentLevel) return;
    currentLevel.gameMode = e.target.value;
    modeChanged = true;
    await validateEditorGrid(currentLevel.gameMode);
    renderStampBoard();
    renderDecisionCard();
  });

  $("playNowBtn").addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    const btn = $("playNowBtn");
    btn.disabled = true;
    try {
      currentLevel.gameMode = $("editModeSelect").value;
      await validateEditorGrid(currentLevel.gameMode);
      currentLevel.grid = editGrid.map(r => r.join(""));
      goStep(3);
    } finally {
      btn.disabled = false;
    }
  });

  // Screen 3 (Design Screen 5): Play Engine
  const playCanvas = $("playCanvas");
  game = window.SketchGame.mount(playCanvas, {
    onHudUpdate: hud => {
      $("hudCoins").textContent = `${hud.coinsGot} / ${hud.coinsTotal}`;
      $("hudDeaths").textContent = `${hud.deaths}`;
      const secVal = hud.timeLeftSec !== null && hud.timeLeftSec !== undefined ? hud.timeLeftSec : hud.timeSec;
      const mins = Math.floor(secVal / 60);
      const secs = String(secVal % 60).padStart(2, "0");
      $("hudTime").textContent = `${mins}:${secs}`;

      const extraEl = $("hudExtra");
      if (extraEl) {
        if (hud.lapsTotal && hud.lapsTotal > 0) {
          extraEl.textContent = `🏁 Lap ${hud.lap || 1}/${hud.lapsTotal}`;
          extraEl.hidden = false;
        } else if (typeof hud.foesRemaining === "number") {
          extraEl.textContent = hud.foesRemaining > 0 ? `👾 ${hud.foesRemaining} left` : "🌀 Warp Open!";
          extraEl.hidden = false;
        } else if (hud.mode === "treasure") {
          extraEl.textContent = hud.locked ? "🔒 Locked" : "🔓 Goal Open";
          extraEl.hidden = false;
        } else {
          extraEl.hidden = true;
        }
      }

      if (typeof hud.actionReady === "boolean") {
        const aBtn = $("actionBtn");
        if (aBtn) {
          aBtn.classList.toggle("cooling", !hud.actionReady);
          if (!hud.actionReady && typeof hud.actionCooldown === "number" && hud.actionCooldown > 0) {
            aBtn.textContent = `${currentActionBaseLabel} (${hud.actionCooldown}s)`;
          } else if (aBtn.textContent !== currentActionBaseLabel) {
            aBtn.textContent = currentActionBaseLabel;
          }
        }
      }
    },
    onDeath: ({ deaths }) => {
      if (deaths >= 5) {
        toast("Tip: Ask Coach to adapt your game!");
      }
    },
    onWin: stats => {
      try { game?.pause?.(); } catch {}
      if ($("winBadge")) $("winBadge").textContent = "🏆";
      $("resultHeading").textContent = `Level Cleared! ${"⭐".repeat(stats.stars || 3)}`;
      $("winStats").innerHTML = `
        <span class="hud-chip coins">🪙 ${stats.coinsGot}/${stats.coinsTotal}</span>
        <span class="hud-chip deaths">💀 ${stats.deaths}</span>
        <span class="hud-chip time">⏱️ ${stats.timeSec}s</span>
      `;
      $("winSheet").classList.add("show");
    },
    onLoss: stats => {
      try { game?.pause?.(); } catch {}
      if ($("winBadge")) $("winBadge").textContent = "⏱️";
      $("resultHeading").textContent = stats.reason || "Time's Up!";
      $("winStats").innerHTML = `
        <span class="hud-chip coins">🪙 ${stats.coinsGot}/${stats.coinsTotal}</span>
        <span class="hud-chip deaths">💀 ${stats.deaths}</span>
      `;
      $("winSheet").classList.add("show");
    }
  });

  function blurActiveButton() {
    if (document.activeElement && document.activeElement.tagName === "BUTTON") {
      document.activeElement.blur();
    }
  }

  // Optional Item 10: Gemini TTS Story Narration ("🔊 Listen" via POST /api/tts)
  function setListenUi(state) {
    const btn = $("listenStoryBtn");
    const lbl = $("listenStoryLabel");
    if (!btn) return;
    const icon = btn.querySelector(".listen-icon");
    if (state === "loading") {
      btn.disabled = true;
      btn.classList.remove("is-speaking");
      if (icon) icon.textContent = "⏳";
      if (lbl) lbl.textContent = "Loading…";
    } else if (state === "speaking") {
      btn.disabled = false;
      btn.classList.add("is-speaking");
      if (icon) icon.textContent = "⏹";
      if (lbl) lbl.textContent = "Stop";
    } else {
      btn.disabled = false;
      btn.classList.remove("is-speaking");
      if (icon) icon.textContent = "🔊";
      if (lbl) lbl.textContent = "Listen";
    }
  }

  function stopStoryNarration() {
    ttsPlaying = false;
    if (ttsAbort) {
      try { ttsAbort.abort(); } catch {}
      ttsAbort = null;
    }
    if (ttsAudio) {
      try {
        ttsAudio.pause();
        ttsAudio.currentTime = 0;
      } catch {}
      ttsAudio = null;
    }
    try {
      if (window.speechSynthesis?.speaking || window.speechSynthesis?.pending) {
        window.speechSynthesis.cancel();
      }
    } catch {}
    setListenUi("idle");
  }

  function speakWithBrowserFallback(text) {
    if (!("speechSynthesis" in window)) {
      setListenUi("idle");
      toast("Voice narration isn't available right now.");
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.rate = 1.02;
      utt.pitch = 1.05;
      ttsPlaying = true;
      setListenUi("speaking");
      utt.onend = () => {
        ttsPlaying = false;
        setListenUi("idle");
      };
      utt.onerror = () => {
        ttsPlaying = false;
        setListenUi("idle");
      };
      window.speechSynthesis.speak(utt);
    } catch {
      ttsPlaying = false;
      setListenUi("idle");
    }
  }

  async function toggleStoryNarration() {
    if (ttsPlaying || ttsAbort) {
      stopStoryNarration();
      return;
    }
    if (!currentLevel) return;
    const title = String(currentLevel.title || "").trim();
    const story = String(currentLevel.story || "").trim();
    const text = [title, story].filter(Boolean).join(". ").slice(0, 380);
    if (!text) return;

    if (window.SketchSFX?.muted) {
      toast("Unmute sound to listen to the story!");
      return;
    }

    const playAudioUrl = url => {
      const audio = new Audio(url);
      ttsAudio = audio;
      ttsPlaying = true;
      setListenUi("speaking");
      audio.onended = () => {
        if (ttsAudio === audio) {
          ttsAudio = null;
          ttsPlaying = false;
          setListenUi("idle");
        }
      };
      audio.onerror = () => {
        if (ttsAudio === audio) {
          ttsAudio = null;
          ttsPlaying = false;
          speakWithBrowserFallback(text);
        }
      };
      audio.play().catch(() => {
        if (ttsAudio === audio) {
          ttsAudio = null;
          ttsPlaying = false;
          speakWithBrowserFallback(text);
        }
      });
    };

    const cachedUrl = ttsUrlCache.get(text);
    if (cachedUrl) {
      playAudioUrl(cachedUrl);
      return;
    }

    setListenUi("loading");
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    ttsAbort = controller;
    try {
      const res = await fetch("/api/tts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller?.signal
      });
      if (ttsAbort !== controller) return;
      ttsAbort = null;

      if (!res.ok) {
        speakWithBrowserFallback(text);
        return;
      }

      const blob = await res.blob();
      if (!blob || blob.size === 0) {
        speakWithBrowserFallback(text);
        return;
      }

      if (ttsUrlCache.size >= 12) {
        const oldestKey = ttsUrlCache.keys().next().value;
        const oldestUrl = ttsUrlCache.get(oldestKey);
        ttsUrlCache.delete(oldestKey);
        if (oldestUrl) URL.revokeObjectURL(oldestUrl);
      }
      const objUrl = URL.createObjectURL(blob);
      ttsUrlCache.set(text, objUrl);
      playAudioUrl(objUrl);
    } catch (err) {
      if (err?.name === "AbortError") {
        setListenUi("idle");
        return;
      }
      ttsAbort = null;
      speakWithBrowserFallback(text);
    }
  }

  $("listenStoryBtn")?.addEventListener("click", () => {
    blurActiveButton();
    toggleStoryNarration();
  });

  function launchPlay() {
    blurActiveButton();
    stopStoryNarration();
    $("winSheet").classList.remove("show");
    const gm = currentLevel.gameMode || "quest";
    $("playTitle").textContent = currentLevel.title || "Sketch Game";
    $("playStory").textContent = currentLevel.story || "";
    const listenBtn = $("listenStoryBtn");
    if (listenBtn) listenBtn.hidden = !currentLevel.story && !currentLevel.title;
    const realModel = currentLevel.decision?.modelUsed || currentLevel.model || "";
    const modelTag = realModel && !/^sample/i.test(realModel) ? `Built by ${realModel}` : "Interactive Sandbox";
    const customRule =
      gm === "custom" && currentLevel.customGame?.genreLabel
        ? `${currentLevel.customGame.genreLabel} · ${currentLevel.customGame.controlsHint || modelTag}`
        : gm === "custom"
          ? `Custom Arcade · ${modelTag}`
          : T.modeRules[gm] || T.modeRules.quest;
    $("modeRuleBanner").textContent = customRule;
    currentActionBaseLabel = T.actionLabels[gm] || "🅰️ Action";
    $("actionBtn").textContent = currentActionBaseLabel;
    $("actionBtn").classList.remove("cooling");
    $("controlsHelpText").textContent =
      gm === "custom" && currentLevel.customGame?.controlsHint
        ? currentLevel.customGame.controlsHint
        : "Arrow keys · WASD · Space (Action) · Touch";
    $("coachModeTag").textContent = currentLevel.coachTag || "Original";
    if ($("coachTitle")) {
      $("coachTitle").textContent = T.coachTitles[gm] || "✨ Coach";
    }
    if (currentLevel.hint) {
      $("coachNote").textContent = currentLevel.hint;
    } else if (gm === "custom" && currentLevel.customGame?.genreLabel) {
      $("coachNote").textContent = `Playing ${currentLevel.customGame.genreLabel}! Too tricky or too easy? Tell Coach what to change.`;
    } else {
      $("coachNote").textContent = T.defaultCoachNotes[gm] || T.defaultCoachNotes.quest;
    }
    game.loadLevel(currentLevel);
    if (currentHeroCanvas && game?.setHeroImage) {
      try { game.setHeroImage(currentHeroCanvas); } catch {}
    }
    try { game?.resume?.(); } catch {}
  }

  $("restartBtn").addEventListener("click", () => {
    sfxClick();
    blurActiveButton();
    $("winSheet").classList.remove("show");
    game.restart();
    try { game?.resume?.(); } catch {}
  });
  $("winReplayBtn").addEventListener("click", () => {
    sfxClick();
    blurActiveButton();
    $("winSheet").classList.remove("show");
    game.restart();
    try { game?.resume?.(); } catch {}
  });
  $("editTilesBtn").addEventListener("click", () => {
    sfxClick();
    goStep(2);
  });

  $("fullscreenBtn")?.addEventListener("click", async () => {
    sfxClick();
    blurActiveButton();
    const card = document.querySelector("#screen3 .board-card");
    if (!card) return;
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else if (card.requestFullscreen) {
        await card.requestFullscreen();
      } else {
        toast("Fullscreen isn't supported in this browser");
      }
    } catch {
      toast("Could not toggle fullscreen");
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (activeScreen !== "screen3") return;
    if (document.hidden) {
      try { game?.pause?.(); } catch {}
    } else if (!$("winSheet").classList.contains("show") && !$("qrModal").classList.contains("open")) {
      try { game?.resume?.(); } catch {}
    }
  });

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
    if (e.key === "Escape" && $("qrModal")?.classList.contains("open")) {
      closeQrModal();
      return;
    }
    if (!$("screen3").classList.contains("active")) return;
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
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

  window.addEventListener("blur", () => {
    ["left", "right", "up", "down", "action"].forEach(d => {
      try { game.setInput(d, false); } catch {}
    });
  });

  document.querySelectorAll(".dpad-btn").forEach(btn => {
    const dir = btn.dataset.dir;
    let repeatDelay = null;
    let repeatTick = null;
    const stopRepeat = () => {
      clearTimeout(repeatDelay);
      clearInterval(repeatTick);
      repeatDelay = null;
      repeatTick = null;
    };
    btn.addEventListener("pointerdown", e => {
      e.preventDefault();
      stopRepeat();
      if (isActiveMaze()) {
        const dx = Number(btn.dataset.dx);
        const dy = Number(btn.dataset.dy);
        game.step(dx, dy);
        repeatDelay = setTimeout(() => {
          repeatTick = setInterval(() => {
            if ($("screen3").classList.contains("active") && isActiveMaze()) {
              game.step(dx, dy);
            } else {
              stopRepeat();
            }
          }, 150);
        }, 260);
      } else if (dir) {
        game.setInput(dir, true);
      }
    });
    const release = () => {
      stopRepeat();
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

  // Coach Adapt (Item 6: includes custom text request)
  async function runAdapt(requestedMode, customRequest = "") {
    if (!currentLevel) return;
    sfxClick();
    const stats = game.getStats();
    const btns = [
      $("adaptAutoBtn"),
      $("adaptEasierBtn"),
      $("adaptHarderBtn"),
      $("winAdaptBtn"),
      $("coachRequestBtn")
    ].filter(Boolean);
    btns.forEach(b => (b.disabled = true));
    $("coachNote").textContent = customRequest
      ? `Coach is updating your game: “${customRequest}”…`
      : T.adapting;

    try {
      const payload = {
        grid: currentLevel.grid,
        deaths: stats.deaths,
        timeSec: stats.timeSec,
        coins: stats.coinsGot,
        totalCoins: stats.coinsTotal,
        won: stats.finished,
        requestedMode,
        gameMode: currentLevel.gameMode,
        fallbackGenre: currentLevel.fallbackGenre || "quest",
        title: currentLevel.title,
        previousInteractionId: currentLevel.interactionId || null,
        physics: currentLevel.physics || null,
        customGame: currentLevel.customGame || null
      };
      if (customRequest) {
        payload.request = customRequest;
      }

      const res = await window.SketchAPI.adaptLevel(payload);
      currentLevel.grid = res.grid;
      currentLevel.hint = res.hint;
      if (res.theme) {
        currentLevel.theme = res.theme;
        applyTheme(res.theme);
      }
      if (res.physics) currentLevel.physics = res.physics;
      if (res.customGame) currentLevel.customGame = res.customGame;
      if (res.difficultyScale) currentLevel.difficultyScale = res.difficultyScale;
      if (res.interactionId) currentLevel.interactionId = res.interactionId;
      if (res.verification) currentLevel.verification = res.verification;
      if (Array.isArray(res.fixes)) currentLevel.fixes = res.fixes;
      currentLevel.coachTag = customRequest
        ? "Custom Tweak"
        : res.difficultyChange === "easier"
          ? "Gentle Path"
          : res.difficultyChange === "harder"
            ? "Extra Challenge"
            : "Adapted";
      editGrid = res.grid.map(r => [...r]);
      if ($("coachRequestInput")) $("coachRequestInput").value = "";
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

  function submitCoachRequest() {
    const req = $("coachRequestInput")?.value?.trim() || "";
    if (!req) {
      toast("Tell Coach what you want to change first!");
      $("coachRequestInput")?.focus();
      return;
    }
    runAdapt("auto", req);
  }
  $("coachRequestBtn")?.addEventListener("click", submitCoachRequest);
  $("coachRequestInput")?.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitCoachRequest();
    }
  });

  // Share + QR Modal (uses Chat 5's deflate-raw compressed #lvlz= share links + QR M/L fallback)
  let latestShareUrl = window.location.href;
  $("shareBtn").addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    stopStoryNarration();
    try { game?.pause?.(); } catch {}

    let shareInfo = null;
    try {
      if (typeof window.SketchAPI.getShareInfo === "function") {
        shareInfo = await window.SketchAPI.getShareInfo(currentLevel);
        latestShareUrl = shareInfo.url;
      } else {
        const hash = window.SketchAPI.encodeShareHashAsync
          ? await window.SketchAPI.encodeShareHashAsync(currentLevel)
          : await window.SketchAPI.encodeShareHash(currentLevel);
        latestShareUrl = `${window.location.origin}${window.location.pathname}${hash}`;
      }
    } catch {
      latestShareUrl = window.location.href;
    }

    const qrBox = $("qrBox");
    const qrMeta = $("qrMeta");
    let rendered = false;
    if (window.qrcode) {
      const levelsToTry = shareInfo?.qrLevel ? [shareInfo.qrLevel, "L"] : ["M", "L"];
      const seen = new Set();
      for (const ecLevel of levelsToTry) {
        if (!ecLevel || seen.has(ecLevel)) continue;
        seen.add(ecLevel);
        try {
          const qr = window.qrcode(0, ecLevel);
          qr.addData(latestShareUrl);
          qr.make();
          qrBox.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 2, scalable: true });
          rendered = true;
          break;
        } catch {
          // Try next error-correction level
        }
      }
    }

    if (!rendered) {
      qrBox.innerHTML = `<div style="font-size:0.82rem; color:var(--ink-soft); padding:10px 6px;">This custom game is super rich — tap <strong>Copy Link</strong> below to share it!</div>`;
    }

    if (qrMeta) {
      if (rendered && shareInfo?.compressed) {
        qrMeta.textContent = "✨ Compressed link · full game fits right inside the QR!";
        qrMeta.hidden = false;
      } else if (!rendered) {
        qrMeta.textContent = "Link ready to paste into any browser or chat.";
        qrMeta.hidden = false;
      } else {
        qrMeta.hidden = true;
        qrMeta.textContent = "";
      }
    }
    $("qrModal").classList.add("open");
  });

  function closeQrModal() {
    $("qrModal").classList.remove("open");
    if (activeScreen === "screen3" && !$("winSheet").classList.contains("show")) {
      try { game?.resume?.(); } catch {}
    }
  }

  $("copyShareBtn").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(latestShareUrl);
      toast("Share link copied!");
    } catch {
      toast("Copy the URL from your address bar");
    }
    closeQrModal();
  });
  $("closeQrBtn").addEventListener("click", closeQrModal);
  $("qrModal").addEventListener("click", e => {
    if (e.target === $("qrModal")) closeQrModal();
  });

  (async () => {
    const decodeFn = window.SketchAPI.decodeShareHashAsync || window.SketchAPI.decodeShareHash;
    const [shared] = await Promise.all([
      Promise.resolve().then(() => decodeFn()).catch(() => null),
      loadSamples()
    ]);
    if (shared && Array.isArray(shared.grid)) {
      acceptLevel(shared, null);
      goStep(3);
      toast("Loaded shared game!");
    }
  })();
})();
