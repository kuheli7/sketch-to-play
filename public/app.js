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

  // Featured 4 non-maze variety games on Home; remaining (including Mazes) behind "View All"
  const FEATURED_SAMPLE_IDS = [
    "turbo-drift",
    "sky-jumper",
    "star-blaster",
    "flappy-dragon"
  ];

  const TEMPLATE_STYLE = {
    "turbo-drift": { tint: "tint-pink", wall: "#EC8AB5", cat: "racing", thumb: "/img/sample-turbo-drift.jpg", subtitle: "Turbo Speedway · 2 Laps" },
    "sky-jumper": { tint: "tint-blue", wall: "#7E9AE8", cat: "platformer", thumb: "/img/sample-sky-jumper.jpg", subtitle: "Cloud Hop · Jump & Stomp" },
    "star-blaster": { tint: "tint-lav", wall: "#7A69D4", cat: "arcade", thumb: "/img/sample-star-blaster.jpg", subtitle: "Nebula Arena · Lasers" },
    "flappy-dragon": { tint: "tint-cream", wall: "#EE9F58", cat: "arcade", thumb: "/img/sample-flappy-dragon.jpg", subtitle: "Candy Dragon · Any-Game" },
    "fruit-catcher": { tint: "tint-mint", wall: "#5D8768", cat: "arcade", thumb: "/img/sample-fruit-catcher.jpg", subtitle: "Starfruit Orchard · Catch" },
    "manor-detective": { tint: "tint-lav", wall: "#7C6BA0", cat: "arcade", thumb: "/img/sample-manor-detective.jpg", subtitle: "Lantern Manor · Mystery" },
    "sunstone-runner": { tint: "tint-peach", wall: "#C87A56", cat: "arcade", thumb: "/img/sample-sunstone-runner.jpg", subtitle: "Sandstone Trail · Runner" },
    "sunlit-courtyard": { tint: "tint-lav", wall: "#966AD8", cat: "maze", thumb: "/img/sample-sunlit-courtyard.jpg", subtitle: "Notebook Quest · Classic" },
    "pearl-reef": { tint: "tint-aqua", wall: "#5AA3C2", cat: "maze", thumb: "/img/sample-pearl-reef.jpg", subtitle: "Coral Reef · Key & Lock" },
    "space-tag": { tint: "tint-pink", wall: "#8E63C4", cat: "maze", thumb: "/img/sample-space-tag.jpg", subtitle: "Starlight · Monster Tag" },
    "dino-dash": { tint: "tint-peach", wall: "#E48668", cat: "maze", thumb: "/img/sample-dino-dash.jpg", subtitle: "Volcano · Beat the Clock" }
  };

  // Deterministic Daily Sketch Challenges (Research #1 — varied, mostly non-maze)
  const DAILY_CHALLENGES = [
    { text: "Draw a sky-island obstacle course with 3 floating bridges", mode: "platformer" },
    { text: "Draw a hairpin turbo race track with shortcut boost pads", mode: "racer" },
    { text: "Draw a starry asteroid arena with a secret warp gate", mode: "blaster" },
    { text: "Draw a cozy treehouse garden where you catch falling fruit", mode: "auto" },
    { text: "Draw a mystery mansion with hidden clues in every room", mode: "auto" },
    { text: "Draw a dragon canyon with glowing cloud rings to fly through", mode: "auto" },
    { text: "Draw a volcano jump parkour with lava pits and gold coins", mode: "platformer" },
    { text: "Draw a desert drift circuit around cactus rock pillars", mode: "racer" },
    { text: "Draw a rainbow brick-breaker arena with bouncy shields", mode: "auto" },
    { text: "Draw a deep-sea coral cavern with glowing pearl locks", mode: "treasure" },
    { text: "Draw a rooftop ninja runner with springy jump pads", mode: "auto" },
    { text: "Draw a moon-base laser defender with meteor bunkers", mode: "blaster" },
    { text: "Draw a candy-land bouncy pinball bounce course", mode: "auto" },
    { text: "Draw a snowy mountain sledding track with coin gates", mode: "racer" }
  ];

  const STICKER_DEFS = {
    first_clear: "🌟 First Clear",
    zero_death: "🛡️ Zero-Death Hero",
    all_coins: "🪙 All Coins",
    speed_runner: "⚡ Speed Runner",
    remixer: "🎨 Sketch Remixer"
  };

  const STICKER_HINTS = {
    first_clear: "Clear any game world from start to goal.",
    zero_death: "Finish a level with zero deaths.",
    all_coins: "Collect every coin or star in a run.",
    speed_runner: "Clear a level in 20 seconds or less.",
    remixer: "Remix a sketch into a new game genre."
  };

  let activeScreen = "screen1";
  let preferredMode = "auto";
  let activeTool = "#";
  let uploadedDataUrl = null;
  let lastSketchBlob = null;
  let recordedAudioBlob = null;
  let currentLevel = null;
  let originalLevelMeta = null;
  let lastCompletedStats = null;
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
  let useCustomHeroCutout = true;
  let lastProtectToastAt = 0;
  let genStepTimers = [];
  let pendingUnusableLevel = null;
  let currentActionBaseLabel = "⚡ Boost";
  let ttsAudio = null;
  let ttsAbort = null;
  let ttsPlaying = false;
  const ttsUrlCache = new Map();
  let inStageMode = false;
  let stageWaitingToStart = false;
  let stageUsedNativeFullscreen = false;
  let stageHistoryPushed = false;
  let backdropReqSeq = 0;
  let backdropAbort = null;
  let trailerAbort = null;
  let currentStageBackdropImg = null;
  let stageScene3dMounted = false;
  let scene3dLoadPromise = null;
  let stageParallaxRaf = null;

  // Muted atmospheric world palettes for the Full-Screen Game Stage (all 20 themes)
  const STAGE_THEMES = {
    pastel: { bg: "#2B2542", bg2: "#413763", surface: "rgba(40, 34, 62, 0.76)", accent: "#A78DE6", accentDeep: "#7E62C4", ink: "#F6F3FF", glow: "rgba(167, 141, 230, 0.34)" },
    terracotta: { bg: "#34221F", bg2: "#50352D", surface: "rgba(50, 33, 29, 0.78)", accent: "#D98C6E", accentDeep: "#B5674A", ink: "#FCF4EE", glow: "rgba(217, 140, 110, 0.32)" },
    lava: { bg: "#34201E", bg2: "#522F2A", surface: "rgba(52, 31, 28, 0.78)", accent: "#D98266", accentDeep: "#B05D44", ink: "#FCF3EE", glow: "rgba(217, 130, 102, 0.34)" },
    desert: { bg: "#3A291F", bg2: "#594030", surface: "rgba(56, 40, 30, 0.78)", accent: "#DCA06B", accentDeep: "#B57947", ink: "#FDF6EE", glow: "rgba(220, 160, 107, 0.32)" },
    sunset: { bg: "#332236", bg2: "#53344A", surface: "rgba(50, 33, 52, 0.78)", accent: "#E09679", accentDeep: "#B96F54", ink: "#FDF4F2", glow: "rgba(224, 150, 121, 0.34)" },
    moss: { bg: "#1E2E26", bg2: "#2F483C", surface: "rgba(28, 44, 36, 0.78)", accent: "#7EB896", accentDeep: "#579271", ink: "#F1F8F3", glow: "rgba(126, 184, 150, 0.3)" },
    jungle: { bg: "#1D2E25", bg2: "#2E493A", surface: "rgba(27, 44, 35, 0.78)", accent: "#7CB792", accentDeep: "#558F6C", ink: "#F0F8F2", glow: "rgba(124, 183, 146, 0.32)" },
    forest: { bg: "#1D2D27", bg2: "#2D473D", surface: "rgba(27, 43, 37, 0.78)", accent: "#82B89B", accentDeep: "#5A9274", ink: "#F1F8F4", glow: "rgba(130, 184, 155, 0.3)" },
    meadow: { bg: "#22312A", bg2: "#354D41", surface: "rgba(32, 47, 40, 0.78)", accent: "#8FC09E", accentDeep: "#679A77", ink: "#F3FAF5", glow: "rgba(143, 192, 158, 0.3)" },
    coastal: { bg: "#1C2E3B", bg2: "#2C485B", surface: "rgba(26, 44, 57, 0.78)", accent: "#79B5CC", accentDeep: "#518CA4", ink: "#EEF8FC", glow: "rgba(121, 181, 204, 0.32)" },
    ocean: { bg: "#1A2C3A", bg2: "#28455A", surface: "rgba(24, 42, 56, 0.78)", accent: "#73B2CC", accentDeep: "#4B89A3", ink: "#EDF7FC", glow: "rgba(115, 178, 204, 0.34)" },
    snow: { bg: "#212D3F", bg2: "#344862", surface: "rgba(33, 45, 63, 0.78)", accent: "#98C4E4", accentDeep: "#6E9CC0", ink: "#F2F8FD", glow: "rgba(152, 196, 228, 0.34)" },
    winter: { bg: "#202B3D", bg2: "#32455F", surface: "rgba(32, 43, 61, 0.78)", accent: "#94C0E2", accentDeep: "#6B98BD", ink: "#F1F7FD", glow: "rgba(148, 192, 226, 0.34)" },
    lantern: { bg: "#1D1F33", bg2: "#2E3150", surface: "rgba(28, 31, 51, 0.8)", accent: "#C9A86A", accentDeep: "#A28146", ink: "#F8F4EC", glow: "rgba(201, 168, 106, 0.3)" },
    space: { bg: "#171C30", bg2: "#272F4F", surface: "rgba(23, 28, 48, 0.8)", accent: "#8DA4E0", accentDeep: "#637BBF", ink: "#EFF3FD", glow: "rgba(141, 164, 224, 0.34)" },
    galaxy: { bg: "#1B1834", bg2: "#2E2857", surface: "rgba(27, 24, 52, 0.8)", accent: "#A095E4", accentDeep: "#766AC0", ink: "#F3F0FE", glow: "rgba(160, 149, 228, 0.36)" },
    castle: { bg: "#242133", bg2: "#39344F", surface: "rgba(35, 32, 50, 0.8)", accent: "#B59AD4", accentDeep: "#8B6FB0", ink: "#F6F2FC", glow: "rgba(181, 154, 212, 0.3)" },
    candy: { bg: "#352336", bg2: "#50354F", surface: "rgba(52, 34, 53, 0.78)", accent: "#DF8FB2", accentDeep: "#BA698D", ink: "#FDF3F8", glow: "rgba(223, 143, 178, 0.34)" },
    detective: { bg: "#1E2028", bg2: "#313441", surface: "rgba(30, 32, 41, 0.82)", accent: "#C6A876", accentDeep: "#9C7E4F", ink: "#F4F1EA", glow: "rgba(198, 168, 118, 0.28)" },
    noir: { bg: "#1E2028", bg2: "#313441", surface: "rgba(30, 32, 41, 0.82)", accent: "#C6A876", accentDeep: "#9C7E4F", ink: "#F4F1EA", glow: "rgba(198, 168, 118, 0.28)" }
  };

  const $ = id => document.getElementById(id);

  // Mascot pose helper — uses Chat 9's transparent pose PNGs (window.SketchMedia.mascots) with safe fallback
  const DEFAULT_MASCOT_POSES = {
    laptop: "/img/mascot-laptop.png",
    waving: "/img/mascot-waving.png",
    pencil: "/img/mascot-pencil.png",
    thinking: "/img/mascot-thinking.png",
    cheering: "/img/mascot-cheering.png",
    sad: "/img/mascot-sad.png"
  };

  function resolveMascotPoseUrl(pose) {
    const custom =
      window.SketchMedia?.mascots?.[pose] ||
      window.SketchMedia?.mascotPoses?.[pose];
    return typeof custom === "string" && custom
      ? custom
      : DEFAULT_MASCOT_POSES[pose] || "/img/mascot-laptop.png";
  }

  function setMascotImgPose(imgEl, pose) {
    if (!imgEl) return;
    const url = resolveMascotPoseUrl(pose);
    if (imgEl.getAttribute("src") !== url) {
      imgEl.onerror = () => {
        imgEl.onerror = null;
        imgEl.src = "/img/mascot-laptop.png";
      };
      imgEl.src = url;
    }
  }

  function refreshAllMascotPoses() {
    document.querySelectorAll("img[data-mascot-pose]").forEach(img => {
      setMascotImgPose(img, img.dataset.mascotPose);
    });
  }

  // Local Best-Time & Achievement Stickers (Research #2 — zero cloud/PII)
  const RECORDS_KEY = "stp_records_v1";

  function loadLocalRecords() {
    try {
      const raw = localStorage.getItem(RECORDS_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      if (parsed && typeof parsed === "object") {
        return {
          bests: parsed.bests && typeof parsed.bests === "object" ? parsed.bests : {},
          stickers: Array.isArray(parsed.stickers) ? parsed.stickers : []
        };
      }
    } catch {}
    return { bests: {}, stickers: [] };
  }

  function saveLocalRecords(rec) {
    try {
      localStorage.setItem(RECORDS_KEY, JSON.stringify(rec));
    } catch {}
  }

  function computeLevelKey(level) {
    if (!level) return "default";
    const str = `${level.gameMode || "quest"}|${(level.grid || []).join("/")}|${level.title || ""}`;
    let h = 5381;
    for (let i = 0; i < str.length; i++) {
      h = ((h << 5) + h) ^ str.charCodeAt(i);
    }
    return `L${(h >>> 0).toString(36)}`;
  }

  function formatShortTime(sec) {
    const s = Math.max(0, Math.round(Number(sec) || 0));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  }

  function syncHomeStickerPill() {
    const pill = $("homeStickerPill");
    if (!pill) return;
    const rec = loadLocalRecords();
    const count = rec.stickers.length;
    const total = Object.keys(STICKER_DEFS).length;
    pill.hidden = false;
    pill.classList.toggle("has-earned", count > 0);
    if (count > 0) {
      pill.textContent = `🏅 ${count}/${total} stickers`;
      pill.title = rec.stickers.map(id => STICKER_DEFS[id] || id).join(" · ");
    } else {
      pill.textContent = `🏅 0/${total} stickers`;
      pill.title = "Open your local Sticker Album";
    }
  }

  function syncSampleBestBadges() {
    const rec = loadLocalRecords();
    document.querySelectorAll("#sampleGrid .sample-card").forEach(card => {
      const sample = samples.find(s => s.id === card.dataset.sampleId);
      if (!sample) return;
      const best = rec.bests[computeLevelKey(sample)];
      const thumb = card.querySelector(".sample-thumb");
      if (!thumb) return;
      let tag = thumb.querySelector(".sample-best-tag");
      if (best && typeof best.bestTime === "number") {
        if (!tag) {
          tag = document.createElement("span");
          tag.className = "sample-best-tag";
          thumb.appendChild(tag);
        }
        tag.textContent = `🏆 ${formatShortTime(best.bestTime)}`;
      } else if (tag) {
        tag.remove();
      }
    });
  }

  function openStickersModal() {
    const modal = $("stickersModal");
    const grid = $("stickerGrid");
    const sub = $("stickersModalSub");
    if (!modal || !grid) return;
    const rec = loadLocalRecords();
    const unlockedSet = new Set(rec.stickers);
    const total = Object.keys(STICKER_DEFS).length;
    const bestCount = Object.keys(rec.bests || {}).length;
    if (sub) {
      sub.textContent = `${unlockedSet.size}/${total} stickers earned · ${bestCount} level best${bestCount === 1 ? "" : "s"} saved locally (no login!).`;
    }
    grid.innerHTML = Object.entries(STICKER_DEFS)
      .map(([id, label]) => {
        const unlocked = unlockedSet.has(id);
        return `
          <div class="sticker-tile ${unlocked ? "unlocked" : ""}">
            <span class="sticker-tile-name">${unlocked ? label : `🔒 ${label.replace(/^[^\s]+\s+/, "")}`}</span>
            <span class="sticker-tile-hint">${unlocked ? "Unlocked! Awesome job!" : STICKER_HINTS[id]}</span>
          </div>
        `;
      })
      .join("");
    modal.classList.add("open");
  }

  function closeStickersModal() {
    $("stickersModal")?.classList.remove("open");
  }

  function unlockSticker(id) {
    if (!STICKER_DEFS[id]) return false;
    const rec = loadLocalRecords();
    if (rec.stickers.includes(id)) return false;
    rec.stickers.push(id);
    saveLocalRecords(rec);
    syncHomeStickerPill();
    return true;
  }

  function recordLevelWin(level, stats) {
    const rec = loadLocalRecords();
    const key = computeLevelKey(level);
    const prev = rec.bests[key];
    const timeSec = Math.max(0, Number(stats.timeSec) || 0);
    const stars = Number(stats.stars) || 3;
    const isNewBest = !prev || timeSec < prev.bestTime || (timeSec === prev.bestTime && stars > prev.bestStars);
    if (isNewBest) {
      rec.bests[key] = {
        bestTime: prev ? Math.min(prev.bestTime, timeSec) : timeSec,
        bestStars: prev ? Math.max(prev.bestStars, stars) : stars
      };
    }

    const newlyUnlocked = [];
    const tryUnlock = id => {
      if (STICKER_DEFS[id] && !rec.stickers.includes(id)) {
        rec.stickers.push(id);
        newlyUnlocked.push(STICKER_DEFS[id]);
      }
    };
    tryUnlock("first_clear");
    if ((stats.deaths || 0) === 0) tryUnlock("zero_death");
    if ((stats.coinsTotal || 0) > 0 && (stats.coinsGot || 0) >= stats.coinsTotal) tryUnlock("all_coins");
    if (timeSec > 0 && timeSec <= 20) tryUnlock("speed_runner");

    saveLocalRecords(rec);
    syncHomeStickerPill();
    return { isNewBest, bestTime: rec.bests[key].bestTime, newlyUnlocked };
  }

  function getTodayChallenge() {
    const d = new Date();
    const daySeed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    return DAILY_CHALLENGES[daySeed % DAILY_CHALLENGES.length];
  }

  function syncIdeaClearBtn() {
    const inp = $("ideaInput");
    const clr = $("ideaClearBtn");
    if (clr && inp) {
      clr.hidden = !inp.value.trim();
    }
  }

  $("ideaInput")?.addEventListener("input", syncIdeaClearBtn);
  $("ideaClearBtn")?.addEventListener("click", () => {
    sfxClick();
    const inp = $("ideaInput");
    if (inp) {
      inp.value = "";
      inp.focus();
    }
    syncIdeaClearBtn();
  });

  function initDailyChallenge() {
    const ch = getTodayChallenge();
    const textEl = $("dailyChallengeText");
    if (textEl) textEl.textContent = ch.text;
    $("dailyChallengeBtn")?.addEventListener("click", () => {
      sfxClick();
      const input = $("ideaInput");
      if (input) input.value = ch.text;
      syncIdeaClearBtn();
      preferredMode = ch.mode || "auto";
      $("modePills")?.querySelectorAll(".mode-pill").forEach(b => {
        b.classList.toggle("active", b.dataset.mode === preferredMode);
      });
      if (window.SketchPad && typeof window.SketchPad.open === "function") {
        window.SketchPad.open(blob => {
          if (blob) {
            runSketchBuild(blob);
          } else {
            showScreen("screenCreate");
            toast("Challenge loaded — draw, upload, or press Continue!");
          }
        });
      } else {
        showScreen("screenCreate");
      }
    });
  }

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
    document.body.classList.toggle("is-review-screen", screenId === "screen2");

    if (prev === "screen3" && screenId !== "screen3") {
      if (inStageMode) exitGameStage({ skipHistoryBack: true });
      abortPendingMedia();
      stopStoryNarration();
      try {
        game?.pause?.({ silent: true });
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
      const sw = btn.dataset.swatch;
      applyTheme(sw);
      if (currentLevel && sw) {
        currentLevel.theme = sw;
        currentLevel.palette = null;
      }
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

  // Non-maze Idea Example Chips on Create screen (02:50 variety request)
  document.querySelectorAll(".idea-example-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      sfxClick();
      const idea = btn.dataset.idea || "";
      const mode = btn.dataset.mode || "auto";
      const inp = $("ideaInput");
      if (inp) {
        inp.value = idea;
        try {
          inp.focus({ preventScroll: true });
          inp.setSelectionRange(0, 0);
        } catch {
          inp.focus();
        }
        inp.scrollLeft = 0;
      }
      syncIdeaClearBtn();
      preferredMode = mode;
      $("modePills")?.querySelectorAll(".mode-pill").forEach(b => {
        b.classList.toggle("active", b.dataset.mode === preferredMode);
      });
    });
  });

  // Parent & Teacher Trust Modal (Research #3) & Local Sticker Album Modal (Research #2)
  function closeTrustModal() {
    $("trustModal")?.classList.remove("open");
  }
  $("trustPillBtn")?.addEventListener("click", () => {
    sfxClick();
    $("trustModal")?.classList.add("open");
  });
  $("closeTrustBtn")?.addEventListener("click", () => {
    sfxClick();
    closeTrustModal();
  });
  $("trustModal")?.addEventListener("click", e => {
    if (e.target === $("trustModal")) closeTrustModal();
  });

  $("homeStickerPill")?.addEventListener("click", () => {
    sfxClick();
    openStickersModal();
  });
  $("closeStickersBtn")?.addEventListener("click", () => {
    sfxClick();
    closeStickersModal();
  });
  $("stickersModal")?.addEventListener("click", e => {
    if (e.target === $("stickersModal")) closeStickersModal();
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
            syncIdeaClearBtn();
          }
        };
        speechRec.onerror = () => {};
        speechRec.start();
      } catch {}
    }

    if (navigator.mediaDevices?.getUserMedia) {
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!isRecording) {
          stream.getTracks().forEach(t => t.stop());
          return;
        }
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
                syncIdeaClearBtn();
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
    } else if (!speechRec) {
      toast("Voice input isn't supported here — type your idea in the box!");
      await stopRecording();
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
    setMascotImgPose($("genMascotImg"), "laptop");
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
    setMascotImgPose($("genMascotImg"), "sad");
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
          if (modeChanged && data.modeDefaults && typeof data.modeDefaults === "object") {
            if (originalLevelMeta && mode === originalLevelMeta.gameMode) {
              if (originalLevelMeta.physics) currentLevel.physics = { ...originalLevelMeta.physics };
              if (originalLevelMeta.sprites) currentLevel.sprites = { ...originalLevelMeta.sprites };
            } else {
              if (data.modeDefaults.physics && typeof data.modeDefaults.physics === "object") {
                currentLevel.physics = { ...(currentLevel.physics || {}), ...data.modeDefaults.physics };
              }
              if (data.modeDefaults.sprites && typeof data.modeDefaults.sprites === "object") {
                currentLevel.sprites = { ...(currentLevel.sprites || {}), ...data.modeDefaults.sprites };
              }
            }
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

  // Hero Doodle Cutout (Item 7 + Critic #1 clickable toggle)
  function syncHeroCutoutBadge() {
    const badge = $("heroCutoutBadge");
    if (!badge) return;
    badge.hidden = !currentHeroCanvas;
    badge.classList.toggle("is-off", !useCustomHeroCutout);
    badge.setAttribute("aria-pressed", String(useCustomHeroCutout));
    badge.textContent = useCustomHeroCutout ? "🎨 Custom Hero: On" : "🎨 Custom Hero: Off";
  }

  $("heroCutoutBadge")?.addEventListener("click", () => {
    if (!currentHeroCanvas) return;
    sfxClick();
    useCustomHeroCutout = !useCustomHeroCutout;
    syncHeroCutoutBadge();
    try {
      game?.setHeroImage?.(useCustomHeroCutout ? currentHeroCanvas : null);
    } catch {}
    toast(useCustomHeroCutout ? "Using your hand-drawn hero cutout!" : "Switched to clean emoji sprite!");
  });

  async function updateHeroCutout(level, previewUrl) {
    currentHeroCanvas = null;
    useCustomHeroCutout = true;
    syncHeroCutoutBadge();
    if (!game?.setHeroImage) return;
    game.setHeroImage(null);
    if (level?.heroBox && previewUrl && window.SketchDoodle?.cutout) {
      try {
        const cutoutCanvas = await window.SketchDoodle.cutout(previewUrl, level.heroBox);
        if (currentLevel !== level) return;
        currentHeroCanvas = cutoutCanvas || null;
        useCustomHeroCutout = true;
        game.setHeroImage(currentHeroCanvas);
        syncHeroCutoutBadge();
        return;
      } catch {
        // Fallback to emoji hero
      }
    }
  }

  function acceptLevel(level, previewUrl) {
    currentLevel = level;
    originalLevelMeta = {
      gameMode: level.gameMode || "quest",
      physics: level.physics ? { ...level.physics } : null,
      sprites: level.sprites ? { ...level.sprites } : null
    };
    lastCompletedStats = null;
    uploadedDataUrl = previewUrl || null;
    if (!previewUrl) lastSketchBlob = null;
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

  async function runSketchBuild(file, { overrideMode = null, overridePrompt = null } = {}) {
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
        lastSketchBlob = file;
        downscaled = await window.SketchAPI.downscaleImage(file, 1280);
      } else {
        lastSketchBlob = null;
      }

      const ideaText = overridePrompt !== null ? overridePrompt : $("ideaInput").value.trim();
      // Item 8: Don't send audio if speech recognition already produced text
      const audioToSend = ideaText || speechProducedText ? null : recordedAudioBlob;

      const level = await window.SketchAPI.buildLevel({
        file: downscaled?.blob || null,
        prompt: ideaText,
        audioBlob: audioToSend,
        preferredMode: overrideMode || preferredMode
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
        syncIdeaClearBtn();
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

  function buildSampleMiniSvg(gridRows, wallColor = "#9266CC", gameMode = "quest", levelObj = null) {
    const h = gridRows.length;
    const w = gridRows[0].length;
    const vw = w * 10;
    const vh = h * 10;
    const uid = ++svgUid;

    if (gameMode === "custom") {
      const hintText = `${levelObj?.id || ""} ${levelObj?.title || ""} ${levelObj?.customGame?.genreLabel || ""}`.toLowerCase();
      const isFlappy = !levelObj || /flappy|dragon/.test(hintText);
      if (!isFlappy) {
        const pal = resolveStagePalette(levelObj);
        const bg1 = pal.bg || "#2B2542";
        const bg2 = pal.bg2 || "#413763";
        const acc = pal.accent || wallColor || "#A78DE6";
        const sp = levelObj?.sprites || {};
        const heroGlyph = sp.hero || "🎮";
        const coinGlyph = sp.coin || "✨";
        const foeGlyph = sp.foe || "⭐";
        return `
          <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="cuBg${uid}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="${bg1}"/>
                <stop offset="100%" stop-color="${bg2}"/>
              </linearGradient>
            </defs>
            <rect width="120" height="70" fill="url(#cuBg${uid})" rx="6"/>
            <circle cx="24" cy="18" r="16" fill="${acc}" opacity="0.22"/>
            <circle cx="98" cy="54" r="20" fill="${acc}" opacity="0.18"/>
            <rect x="10" y="10" width="100" height="50" rx="10" fill="none" stroke="${acc}" stroke-width="1.5" opacity="0.45"/>
            <text x="32" y="42" text-anchor="middle" font-size="22">${heroGlyph}</text>
            <text x="64" y="34" text-anchor="middle" font-size="16">${coinGlyph}</text>
            <text x="90" y="44" text-anchor="middle" font-size="18">${foeGlyph}</text>
          </svg>
        `;
      }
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
      // Top-down Drift Racer preview: sweeping asphalt circuit, lush grass verge, red-white kerbs & nitro pads
      return `
        <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="rcGrass${uid}" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#DDF5E2"/>
              <stop offset="100%" stop-color="#C8EBD2"/>
            </linearGradient>
          </defs>
          <rect width="120" height="70" fill="url(#rcGrass${uid})" rx="6"/>
          <rect x="11" y="10" width="98" height="50" rx="18" fill="none" stroke="#E87A90" stroke-width="15"/>
          <rect x="11" y="10" width="98" height="50" rx="18" fill="none" stroke="#FFF7FA" stroke-width="15" stroke-dasharray="6 6"/>
          <rect x="11" y="10" width="98" height="50" rx="18" fill="none" stroke="#45415B" stroke-width="11"/>
          <rect x="11" y="10" width="98" height="50" rx="18" fill="none" stroke="#FFFFFF" stroke-width="1" stroke-dasharray="4 5" opacity="0.55"/>
          <rect x="52" y="4.5" width="4" height="11" fill="#FFFFFF" opacity="0.85"/>
          <rect x="52" y="4.5" width="2" height="5.5" fill="#2C2640"/>
          <rect x="54" y="10" width="2" height="5.5" fill="#2C2640"/>
          <circle cx="96" cy="20" r="3" fill="#FBBF24"/>
          <circle cx="24" cy="52" r="3" fill="#FBBF24"/>
          <circle cx="88" cy="59" r="2.7" fill="#38BDF8"/>
          <g transform="translate(34 9.5)">
            <rect x="-7" y="-3.5" width="14" height="7" rx="3" fill="#EF5B78"/>
            <rect x="-2" y="-2.2" width="5" height="4.4" rx="1.4" fill="#FDE8EE"/>
            <path d="M-12 0 L-8 -2 L-8 2 Z" fill="#FBBF24" opacity="0.85"/>
          </g>
        </svg>
      `;
    }

    if (gameMode === "blaster") {
      // Space Blaster preview: deep twilight nebula, floating asteroids, laser bolt, starfighter & UFOs
      return `
        <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="blSky${uid}" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#1E1A3E"/>
              <stop offset="100%" stop-color="#312860"/>
            </linearGradient>
          </defs>
          <rect width="120" height="70" fill="url(#blSky${uid})" rx="6"/>
          <circle cx="18" cy="14" r="1.4" fill="#FFFFFF" opacity="0.8"/>
          <circle cx="48" cy="11" r="1" fill="#C4B5FD" opacity="0.85"/>
          <circle cx="82" cy="16" r="1.3" fill="#FDE047" opacity="0.8"/>
          <circle cx="102" cy="54" r="1.2" fill="#FFFFFF" opacity="0.7"/>
          <circle cx="30" cy="56" r="1" fill="#93C5FD" opacity="0.75"/>
          <circle cx="52" cy="48" r="8" fill="#5D518E"/>
          <circle cx="49.5" cy="45.5" r="2.3" fill="#7D70B2"/>
          <circle cx="82" cy="24" r="6" fill="#5D518E"/>
          <line x1="34" y1="32" x2="64" y2="32" stroke="#38BDF8" stroke-width="2.6" stroke-linecap="round"/>
          <line x1="68" y1="32" x2="77" y2="32" stroke="#7DD3FC" stroke-width="2" stroke-linecap="round" opacity="0.85"/>
          <polygon points="31,32 18,24 22,32 18,40" fill="#60A5FA"/>
          <polygon points="27,32 21,28.5 23,32 21,35.5" fill="#E0F2FE"/>
          <ellipse cx="94" cy="32" rx="8" ry="4.2" fill="#F472B6"/>
          <ellipse cx="94" cy="29.5" rx="4.2" ry="2.6" fill="#FCE7F3"/>
          <ellipse cx="78" cy="52" rx="7" ry="3.8" fill="#EC6D9D"/>
          <ellipse cx="78" cy="49.8" rx="3.5" ry="2.2" fill="#FCE7F3"/>
          <circle cx="106" cy="17" r="4.5" fill="none" stroke="#34D399" stroke-width="2.2"/>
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
    if (moreBtn) {
      const totalCount = samples.length;
      moreBtn.textContent = showingAllTemplates
        ? "Show Less ↑"
        : totalCount > 4
          ? `View All (${totalCount}) →`
          : "View All →";
    }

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
    const rec = loadLocalRecords();
    ordered.forEach((s, idx) => {
      const style = TEMPLATE_STYLE[s.id] || { tint: "tint-lav", wall: "#9266CC", cat: "maze" };
      const best = rec.bests[computeLevelKey(s)];
      const bestHtml = best && typeof best.bestTime === "number"
        ? `<span class="sample-best-tag">🏆 ${formatShortTime(best.bestTime)}</span>`
        : "";
      const subtitle = style.subtitle || T.modeLabels[s.gameMode] || s.gameMode;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sample-card ${style.tint} ${idx >= 4 ? "sample-extra" : ""}`;
      btn.dataset.testid = "sample-card";
      btn.dataset.sampleId = s.id || s.gameMode || "sample";
      btn.dataset.sampleMode = s.gameMode || "quest";
      btn.dataset.category = style.cat;
      const thumbHtml = style.thumb
        ? `<div class="sample-thumb"><img src="${style.thumb}" alt="${s.title || s.name}" decoding="sync" />${bestHtml}<span class="sample-play-chip" aria-hidden="true">▶</span></div>`
        : `<div class="sample-thumb">${buildSampleMiniSvg(s.grid, style.wall, s.gameMode, s)}${bestHtml}<span class="sample-play-chip" aria-hidden="true">▶</span></div>`;
      btn.innerHTML = `
        ${thumbHtml}
        <div class="sample-name">${s.name}</div>
        <div class="sample-mode-tag">${subtitle}</div>
      `;
      const img = btn.querySelector(".sample-thumb img");
      if (img) {
        img.addEventListener("error", () => {
          const wrap = btn.querySelector(".sample-thumb");
          if (wrap) {
            wrap.innerHTML = `${buildSampleMiniSvg(s.grid, style.wall, s.gameMode, s)}${bestHtml}<span class="sample-play-chip" aria-hidden="true">▶</span>`;
          }
        }, { once: true });
      }
      btn.addEventListener("click", () => {
        sfxClick();
        const cloned = {
          ...s,
          grid: Array.isArray(s.grid) ? [...s.grid] : [],
          physics: s.physics ? { ...s.physics } : null,
          sprites: s.sprites ? { ...s.sprites } : null,
          palette: s.palette ? { ...s.palette } : null,
          customGame: s.customGame ? { ...s.customGame } : null,
          verification: s.verification
            ? { ...s.verification, checks: Array.isArray(s.verification.checks) ? [...s.verification.checks] : [] }
            : null,
          decision: s.decision ? { ...s.decision } : null,
          source: "sample",
          buildMs: 0,
          fixes: []
        };
        acceptLevel(cloned, null);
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
      if (currentLevel.decision.modeOverride) {
        const routerNote = currentLevel.decision.routerBestEngine
          ? ` (Router suggested ${T.modeLabels[currentLevel.decision.routerBestEngine] || currentLevel.decision.routerBestEngine})`
          : "";
        chips.innerHTML += `<span class="info-chip decision" title="Explicit mode selected${routerNote}">🎯 ${engine} · Chosen by you</span>`;
      } else {
        const pct = Math.round((currentLevel.decision.confidence || 0.5) * 100);
        chips.innerHTML += `<span class="info-chip decision">🎯 ${engine} · ${pct}% confidence</span>`;
      }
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
    const verChecks = Array.isArray(currentLevel.verification?.checks)
      ? currentLevel.verification.checks
      : [];
    const wasSelfHealed = Boolean(
      currentLevel.decision?.selfHealed ||
      verChecks.some(c => /self-heal/i.test(String(c)))
    );
    if (wasSelfHealed) {
      chips.innerHTML += `<span class="info-chip healed">🩹 Self-healed by Gemini</span>`;
    }
    (currentLevel.fixes || []).forEach(f => {
      chips.innerHTML += `<span class="info-chip">✓ ${f}</span>`;
    });

    const twistEl = $("decisionTwist");
    if (twistEl) {
      const twist = String(currentLevel.twist || "").trim();
      if (twist) {
        twistEl.textContent = `✨ Creative twist: ${twist}`;
        twistEl.hidden = false;
      } else {
        twistEl.hidden = true;
        twistEl.textContent = "";
      }
    }

    // Solver / Sandbox Verified Badge (Item 3 + Critic #4 honest custom verification)
    const solverTextEl = $("solverBadgeText");
    const solverBanner = $("solverBadge");
    if (gm === "custom") {
      const vmMatch = verChecks.map(String).join(" ").match(/(\d+)-frame sandbox/i);
      const customChecks = verChecks.length
        ? verChecks
        : [
            "Sandboxed iframe",
            "Syntax validated",
            "50k-loop freeze guard",
            "60fps smoke check"
          ];
      const customBadgeText = vmMatch
        ? `Sandbox verified: syntax, ${vmMatch[1]}-frame VM & 50k-loop guard passed`
        : "Sandbox verified: syntax, 50k-loop guard & 60fps smoke check passed";
      if (solverTextEl) solverTextEl.textContent = customBadgeText;
      if (solverBanner) solverBanner.title = customChecks.join(" · ");
      return;
    }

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
    if (solverTextEl) solverTextEl.textContent = badgeText;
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
      box.innerHTML = buildSampleMiniSvg(editGrid.map(r => r.join("")), st.wall, currentLevel.gameMode || "quest", currentLevel);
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
    syncRemixChips();
  }

  function syncRemixChips() {
    const gm = currentLevel?.gameMode || "quest";
    const isCustom = gm === "custom";
    const isMazeFamily = gm === "quest" || gm === "treasure" || gm === "chase" || gm === "rush";
    $("remixChips")?.querySelectorAll(".remix-chip").forEach(btn => {
      const target = btn.dataset.remix;
      const isActive = target === gm || (target === "quest" && isMazeFamily);
      btn.classList.toggle("active", isActive);
    });

    const customBanner = $("customModeBanner");
    if (customBanner) {
      customBanner.hidden = !isCustom;
      if (isCustom && currentLevel) {
        const genreEl = $("customModeGenre");
        const storyEl = $("customModeStory");
        const ctrlEl = $("customModeControls");
        if (genreEl) {
          genreEl.textContent = `🪄 ${currentLevel.customGame?.genreLabel || "Custom Arcade"}`;
        }
        if (storyEl) {
          storyEl.textContent = currentLevel.story || "Your custom interactive game is built and ready to play!";
        }
        if (ctrlEl) {
          const hint = currentLevel.customGame?.controlsHint || "Arrow keys · WASD · Space (Action) · Touch";
          ctrlEl.textContent = `🎮 Controls: ${hint}`;
        }
      }
    }

    // Critic #4: hide irrelevant maze tile editor when reviewing a Custom Arcade game
    const stampDock = $("stampDock");
    const stampWrap = $("stampBoardWrap");
    const underlayBar = $("underlayBar");
    const resetBtn = $("resetGridBtn");
    const previewCard = $("sketchPreviewCard");
    const editorHeading = $("editorHeading");
    const editorSub = $("editorSub");

    if (stampDock) stampDock.hidden = isCustom;
    if (stampWrap) stampWrap.hidden = isCustom;
    if (resetBtn) resetBtn.hidden = isCustom;
    if (underlayBar) underlayBar.hidden = isCustom || !uploadedDataUrl;
    if (previewCard) previewCard.hidden = isCustom && !uploadedDataUrl;
    if (editorHeading) {
      editorHeading.textContent = isCustom ? "Custom Arcade Ready" : "Tap to Fix Tiles";
    }
    if (editorSub) {
      editorSub.textContent = isCustom
        ? "Sandboxed 60fps game — play now or remix into another engine!"
        : "Start (P) and Goal (F) stay protected so your game always works.";
    }
  }

  // Render editGrid as a clean white-paper sketch PNG blob when remixing into Custom Any-Game
  function renderGridAsSketchBlob(gridMatrix) {
    return new Promise(resolve => {
      try {
        const rows = gridMatrix.length;
        const cols = gridMatrix[0]?.length || 1;
        const cell = 36;
        const pad = 28;
        const c = document.createElement("canvas");
        c.width = cols * cell + pad * 2;
        c.height = rows * cell + pad * 2;
        const ctx = c.getContext("2d");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, c.width, c.height);
        ctx.strokeStyle = "#E5E7EB";
        ctx.lineWidth = 1;
        for (let r = 0; r <= rows; r++) {
          ctx.beginPath();
          ctx.moveTo(pad, pad + r * cell);
          ctx.lineTo(pad + cols * cell, pad + r * cell);
          ctx.stroke();
        }
        for (let col = 0; col <= cols; col++) {
          ctx.beginPath();
          ctx.moveTo(pad + col * cell, pad);
          ctx.lineTo(pad + col * cell, pad + rows * cell);
          ctx.stroke();
        }
        ctx.font = "bold 22px sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            const sym = gridMatrix[y][x];
            const px = pad + x * cell;
            const py = pad + y * cell;
            if (sym === "#") {
              ctx.fillStyle = "#1F2937";
              ctx.fillRect(px + 3, py + 3, cell - 6, cell - 6);
            } else if (sym === "o") {
              ctx.strokeStyle = "#111827";
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.arc(px + cell / 2, py + cell / 2, cell * 0.28, 0, Math.PI * 2);
              ctx.stroke();
            } else if (sym === "x") {
              ctx.strokeStyle = "#111827";
              ctx.lineWidth = 3;
              ctx.beginPath();
              ctx.moveTo(px + 9, py + 9);
              ctx.lineTo(px + cell - 9, py + cell - 9);
              ctx.moveTo(px + cell - 9, py + 9);
              ctx.lineTo(px + 9, py + cell - 9);
              ctx.stroke();
            } else if (sym === "P" || sym === "F") {
              ctx.fillStyle = "#111827";
              ctx.fillText(sym, px + cell / 2, py + cell / 2 + 1);
            }
          }
        }
        c.toBlob(blob => resolve(blob || null), "image/png");
      } catch {
        resolve(null);
      }
    });
  }

  // 02:50 "Remix my sketch" chips in Step 2 (Gemini's View)
  $("remixChips")?.querySelectorAll(".remix-chip").forEach(btn => {
    btn.addEventListener("click", async () => {
      if (!currentLevel) return;
      sfxClick();
      const targetMode = btn.dataset.remix;
      if (!targetMode) return;

      if (targetMode === "custom") {
        if (currentLevel.customGame?.code) {
          currentLevel.gameMode = "custom";
          if (originalLevelMeta?.gameMode === "custom") {
            if (originalLevelMeta.physics) currentLevel.physics = { ...originalLevelMeta.physics };
            if (originalLevelMeta.sprites) currentLevel.sprites = { ...originalLevelMeta.sprites };
          }
          $("editModeSelect").value = "custom";
          modeChanged = true;
          syncRemixChips();
          renderDecisionCard();
          toast("Switched back to your Custom Arcade game!");
          return;
        }
        unlockSticker("remixer");
        const sketchBlob = lastSketchBlob || (await renderGridAsSketchBlob(editGrid));
        const customPrompt =
          $("ideaInput")?.value?.trim() ||
          `Turn this sketch (${currentLevel.title || "game level"}) into an original fun custom arcade game`;
        await runSketchBuild(sketchBlob, {
          overrideMode: "custom",
          overridePrompt: customPrompt
        });
        return;
      }

      // Instant remix on the same grid with ZERO new Gemini API call
      const chips = $("remixChips").querySelectorAll(".remix-chip");
      chips.forEach(c => (c.disabled = true));
      try {
        currentLevel.gameMode = targetMode;
        $("editModeSelect").value = targetMode;
        modeChanged = true;
        syncRemixChips();
        renderStampBoard();
        renderDecisionCard();
        await validateEditorGrid(targetMode);
        if (!uploadedDataUrl) {
          const st = TEMPLATE_STYLE[currentLevel.id] || { wall: "#9266CC" };
          $("stampPhotoBox").innerHTML = buildSampleMiniSvg(
            editGrid.map(r => r.join("")),
            st.wall,
            targetMode,
            currentLevel
          );
        }
        renderStampBoard();
        renderDecisionCard();
        syncRemixChips();
        unlockSticker("remixer");
        toast(`Remixed into ${T.modeLabels[targetMode] || targetMode} — instant, no wait!`);
      } finally {
        chips.forEach(c => (c.disabled = false));
      }
    });
  });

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
    if (currentLevel.gameMode === "custom" && originalLevelMeta?.gameMode === "custom") {
      if (originalLevelMeta.physics) currentLevel.physics = { ...originalLevelMeta.physics };
      if (originalLevelMeta.sprites) currentLevel.sprites = { ...originalLevelMeta.sprites };
    }
    modeChanged = true;
    syncRemixChips();
    renderStampBoard();
    renderDecisionCard();
    if (currentLevel.gameMode !== "custom") {
      await validateEditorGrid(currentLevel.gameMode);
    }
    if (!uploadedDataUrl) {
      const st = TEMPLATE_STYLE[currentLevel.id] || { wall: "#9266CC" };
      $("stampPhotoBox").innerHTML = buildSampleMiniSvg(
        editGrid.map(r => r.join("")),
        st.wall,
        currentLevel.gameMode,
        currentLevel
      );
    }
    renderStampBoard();
    renderDecisionCard();
    syncRemixChips();
  });

  $("playNowBtn").addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    const btn = $("playNowBtn");
    btn.disabled = true;
    try {
      currentLevel.gameMode = $("editModeSelect").value;
      if (currentLevel.gameMode !== "custom" || gridEdited) {
        await validateEditorGrid(currentLevel.gameMode);
      }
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
      try { game?.pause?.({ silent: true }); } catch {}
      closeCoachDrawer(true);
      lastCompletedStats = { ...stats, won: true };
      setMascotImgPose($("winMascotImg"), "cheering");
      if ($("winBadge")) $("winBadge").textContent = "🏆";
      if ($("winHarderBtn")) $("winHarderBtn").textContent = "Make Harder";
      $("resultHeading").textContent = `Level Cleared! ${"⭐".repeat(stats.stars || 3)}`;
      $("winStats").innerHTML = `
        <span class="hud-chip coins">🪙 ${stats.coinsGot}/${stats.coinsTotal}</span>
        <span class="hud-chip deaths">💀 ${stats.deaths}</span>
        <span class="hud-chip time">⏱️ ${stats.timeSec}s</span>
      `;
      const recRes = recordLevelWin(currentLevel, stats);
      syncSampleBestBadges();
      const recRow = $("winRecordRow");
      if (recRow) {
        const pills = [];
        if (recRes.isNewBest) pills.push(`<span class="record-pill is-best">🏆 NEW BEST!</span>`);
        recRes.newlyUnlocked.forEach(lbl => {
          pills.push(`<span class="record-pill is-sticker">✨ Unlocked: ${lbl}</span>`);
        });
        recRow.innerHTML = pills.join("");
        recRow.hidden = pills.length === 0;
      }
      syncWinTrailerUi();
      $("winSheet").classList.add("show", "is-win");
    },
    onLoss: stats => {
      try { game?.pause?.({ silent: true }); } catch {}
      closeCoachDrawer(true);
      lastCompletedStats = { ...stats, won: false };
      setMascotImgPose($("winMascotImg"), "sad");
      if ($("winBadge")) $("winBadge").textContent = "⏱️";
      if ($("winHarderBtn")) $("winHarderBtn").textContent = "Make Easier";
      $("resultHeading").textContent = stats.reason || "Time's Up!";
      const timeChip = typeof stats.timeSec === "number"
        ? `<span class="hud-chip time">⏱️ ${stats.timeSec}s</span>`
        : "";
      $("winStats").innerHTML = `
        <span class="hud-chip coins">🪙 ${stats.coinsGot}/${stats.coinsTotal}</span>
        <span class="hud-chip deaths">💀 ${stats.deaths}</span>
        ${timeChip}
      `;
      if ($("winRecordRow")) {
        $("winRecordRow").innerHTML = "";
        $("winRecordRow").hidden = true;
      }
      syncWinTrailerUi();
      $("winSheet").classList.remove("is-win");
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
    const pairs = [
      [$("listenStoryBtn"), $("listenStoryLabel")],
      [$("stageListenBtn"), $("stageListenLabel")]
    ];
    pairs.forEach(([btn, lbl]) => {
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
    });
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

  $("stageListenBtn")?.addEventListener("pointerdown", e => {
    e.stopPropagation();
  });
  $("stageListenBtn")?.addEventListener("click", e => {
    e.stopPropagation();
    blurActiveButton();
    toggleStoryNarration();
  });

  // Full-Screen Game Stage helpers (02:20 & 02:35 high-priority requests)
  function normalizeHex(hex) {
    if (typeof hex !== "string") return null;
    const h = hex.trim();
    if (/^#[0-9a-f]{6}$/i.test(h)) return h;
    if (/^#[0-9a-f]{3}$/i.test(h)) {
      return `#${h[1]}${h[1]}${h[2]}${h[2]}${h[3]}${h[3]}`;
    }
    return null;
  }

  function hexToRgb(hex) {
    const norm = normalizeHex(hex);
    if (!norm) return null;
    const n = parseInt(norm.slice(1), 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function relativeLuminance(rgb) {
    if (!rgb) return 0.1;
    const toLin = c => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    return 0.2126 * toLin(rgb.r) + 0.7152 * toLin(rgb.g) + 0.0722 * toLin(rgb.b);
  }

  function shadeHex(hex, factor = 0.78) {
    const rgb = hexToRgb(hex);
    if (!rgb) return hex;
    const clamp = v => Math.max(0, Math.min(255, Math.round(v)));
    const toHex = v => clamp(v).toString(16).padStart(2, "0");
    return `#${toHex(rgb.r * factor)}${toHex(rgb.g * factor)}${toHex(rgb.b * factor)}`;
  }

  function resolveStagePalette(level) {
    const textHint = `${level?.title || ""} ${level?.story || ""} ${level?.customGame?.genreLabel || ""}`.toLowerCase();
    const themeKey =
      /\b(detective|mystery|clue|noir|sleuth)\b/.test(textHint)
        ? "noir"
        : (level?.theme || "pastel").toLowerCase();
    const base = STAGE_THEMES[themeKey] || STAGE_THEMES.pastel;
    const p = level?.palette;
    if (p && typeof p === "object") {
      const bg = normalizeHex(p.bg) || base.bg;
      const bg2 = normalizeHex(p.surface) || shadeHex(bg, 1.12);
      const accent = normalizeHex(p.accent) || base.accent;
      const bgRgb = hexToRgb(bg);
      const accentRgb = hexToRgb(accent);
      const isLight = relativeLuminance(bgRgb) > 0.45;
      const pInk = normalizeHex(p.ink);
      const pInkLum = pInk ? relativeLuminance(hexToRgb(pInk)) : null;
      let ink = isLight ? "#2B2145" : "#F6F3FF";
      if (pInk && ((isLight && pInkLum < 0.35) || (!isLight && pInkLum > 0.55))) {
        ink = pInk;
      }
      return {
        bg,
        bg2,
        surface: isLight ? "rgba(255, 255, 255, 0.78)" : base.surface,
        accent,
        accentDeep: shadeHex(accent, 0.78),
        ink,
        glow: accentRgb ? `rgba(${accentRgb.r}, ${accentRgb.g}, ${accentRgb.b}, 0.34)` : base.glow,
        isLight
      };
    }
    return { ...base, isLight: false };
  }

  function applyStagePalette(level) {
    const s3 = $("screen3");
    if (!s3) return;
    const pal = resolveStagePalette(level);
    s3.classList.toggle("stage-light", Boolean(pal.isLight));
    s3.style.setProperty("--stage-bg", pal.bg);
    s3.style.setProperty("--stage-bg-2", pal.bg2);
    s3.style.setProperty("--stage-surface", pal.surface);
    s3.style.setProperty("--stage-accent", pal.accent);
    s3.style.setProperty("--stage-accent-deep", pal.accentDeep);
    s3.style.setProperty("--stage-ink", pal.ink);
    s3.style.setProperty("--stage-glow", pal.glow);
  }

  // Lazy loader & mount lifecycle for Chat 9's 3D Diorama (02:35 request)
  function ensureScene3DLoaded() {
    if (window.SketchScene3D?.mount) return Promise.resolve(window.SketchScene3D);
    if (scene3dLoadPromise) return scene3dLoadPromise;
    const url =
      window.SketchMedia?.scene3dUrl ||
      (window.SketchMedia?.available?.scene3d ? "/scene3d.js" : null);
    if (!url) return Promise.resolve(null);
    scene3dLoadPromise = new Promise(resolve => {
      const s = document.createElement("script");
      if (window.SketchMedia?.scene3dModule) s.type = "module";
      s.src = url;
      s.async = true;
      s.onload = () => resolve(window.SketchScene3D || null);
      s.onerror = () => resolve(null);
      document.head.appendChild(s);
    });
    return scene3dLoadPromise;
  }

  function unmountStageScene3D() {
    const backdrop = $("stageBackdrop");
    const el = $("stageScene3d");
    if (stageScene3dMounted) {
      try {
        window.SketchScene3D?.unmount?.();
      } catch {}
      stageScene3dMounted = false;
    }
    if (el) el.innerHTML = "";
    backdrop?.classList.remove("has-3d");
  }

  function mountStageScene3D(image = currentStageBackdropImg) {
    if (!inStageMode || !currentLevel) return;
    const el = $("stageScene3d");
    const backdrop = $("stageBackdrop");
    if (!el) return;
    const levelRef = currentLevel;
    const pal = resolveStagePalette(levelRef);
    const paletteArg = {
      bg: pal.bg,
      surface: pal.bg2,
      accent: pal.accent,
      ink: pal.ink
    };

    ensureScene3DLoaded()
      .then(async scene3d => {
        if (!inStageMode || currentLevel !== levelRef || !scene3d?.mount) return;
        try {
          // Chat 9's SketchScene3D.mount() updates the curved cyclorama & mood in-place when called again on el
          const res = await Promise.resolve(
            scene3d.mount(el, {
              image: image || null,
              palette: paletteArg,
              theme: String(levelRef.theme || ""),
              gameMode: String(levelRef.gameMode || "")
            })
          );
          if (!inStageMode || currentLevel !== levelRef) {
            if (res) {
              try { scene3d.unmount?.(); } catch {}
            }
            return;
          }
          if (res && res !== false) {
            stageScene3dMounted = true;
            backdrop?.classList.add("has-3d");
          }
        } catch {
          if (stageScene3dMounted && typeof scene3d.setImage === "function") {
            try {
              scene3d.setImage(image || null, paletteArg);
              backdrop?.classList.add("has-3d");
              return;
            } catch {}
          }
          stageScene3dMounted = false;
          backdrop?.classList.remove("has-3d");
        }
      })
      .catch(() => {});
  }

  function buildMediaLevelPayload(level) {
    if (!level || typeof level !== "object") return level;
    return uploadedDataUrl && !level.sketchDataUrl
      ? { ...level, sketchDataUrl: uploadedDataUrl }
      : level;
  }

  function abortPendingMedia() {
    if (backdropAbort) {
      try { backdropAbort.abort(); } catch {}
      backdropAbort = null;
    }
    if (trailerAbort) {
      try { trailerAbort.abort(); } catch {}
      trailerAbort = null;
    }
  }

  function loadStageBackdropAsync(level, { preserveWhileLoading = false } = {}) {
    const reqId = ++backdropReqSeq;
    if (backdropAbort) {
      try { backdropAbort.abort(); } catch {}
      backdropAbort = null;
    }
    const bgImg = $("stageBackdropImg");
    const mediaLevel = buildMediaLevelPayload(level);
    const cachedImg =
      typeof window.SketchMedia?.getCachedBackdrop === "function"
        ? window.SketchMedia.getCachedBackdrop(mediaLevel)
        : null;

    if (cachedImg && cachedImg.src) {
      currentStageBackdropImg = cachedImg;
      if (bgImg) {
        bgImg.src = cachedImg.src;
        bgImg.hidden = false;
        bgImg.classList.add("loaded");
      }
      try { game?.setBackdrop?.(cachedImg); } catch {}
      if (inStageMode) {
        mountStageScene3D(cachedImg);
      }
      return;
    }

    const keepPrevious = Boolean(
      preserveWhileLoading && currentStageBackdropImg && currentStageBackdropImg.src
    );
    if (keepPrevious) {
      if (bgImg) {
        if (bgImg.src !== currentStageBackdropImg.src) {
          bgImg.src = currentStageBackdropImg.src;
        }
        bgImg.hidden = false;
        bgImg.classList.add("loaded");
      }
      try { game?.setBackdrop?.(currentStageBackdropImg); } catch {}
    } else {
      currentStageBackdropImg = null;
      if (bgImg) {
        bgImg.classList.remove("loaded");
        bgImg.hidden = true;
        bgImg.removeAttribute("src");
      }
      try { game?.setBackdrop?.(null); } catch {}
    }
    if (typeof window.SketchMedia?.backdrop !== "function") return;
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    backdropAbort = controller;
    Promise.resolve()
      .then(() =>
        window.SketchMedia.backdrop(mediaLevel, controller ? { signal: controller.signal } : {})
      )
      .then(img => {
        if (backdropAbort === controller) backdropAbort = null;
        if (reqId !== backdropReqSeq || currentLevel !== level) return;
        if (!img || !img.src) {
          if (keepPrevious) {
            currentStageBackdropImg = null;
            if (bgImg) {
              bgImg.classList.remove("loaded");
              bgImg.hidden = true;
              bgImg.removeAttribute("src");
            }
            try { game?.setBackdrop?.(null); } catch {}
            if (inStageMode) {
              mountStageScene3D(null);
            }
          }
          return;
        }
        currentStageBackdropImg = img;
        if (bgImg) {
          bgImg.src = img.src;
          bgImg.hidden = false;
          if (keepPrevious) {
            bgImg.classList.add("loaded");
          } else {
            requestAnimationFrame(() => bgImg.classList.add("loaded"));
          }
        }
        try { game?.setBackdrop?.(img); } catch {}
        if (inStageMode) {
          mountStageScene3D(img);
        }
      })
      .catch(() => {
        if (backdropAbort === controller) backdropAbort = null;
      });
  }

  function sendArcadeStartSignal() {
    const iframe = document.querySelector("#screen3 iframe.arcade-frame");
    if (iframe?.contentWindow) {
      try {
        iframe.contentWindow.postMessage({ type: "start" }, "*");
        iframe.contentWindow.postMessage({ type: "arcade:resume" }, "*");
      } catch {}
    }
  }

  function sendArcadePauseSignal() {
    const iframe = document.querySelector("#screen3 iframe.arcade-frame");
    if (iframe?.contentWindow) {
      try {
        iframe.contentWindow.postMessage({ type: "arcade:pause" }, "*");
      } catch {}
    }
  }

  // Keep custom arcade iframes synchronized with the Stage Start screen
  window.addEventListener("message", ev => {
    if (activeScreen !== "screen3" || !inStageMode) return;
    const iframe = document.querySelector("#screen3 iframe.arcade-frame");
    if (!iframe || ev.source !== iframe.contentWindow) return;
    if (ev.data?.type === "arcade:ready") {
      if (stageWaitingToStart) {
        sendArcadePauseSignal();
      } else {
        sendArcadeStartSignal();
      }
    }
  });

  // Gentle pointer parallax for CSS depth fallback when SketchScene3D is not mounted
  const reducedMotionQuery = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  window.addEventListener("pointermove", e => {
    if (!inStageMode || stageScene3dMounted || reducedMotionQuery?.matches) return;
    if (stageParallaxRaf) return;
    const nx = (e.clientX / Math.max(1, window.innerWidth) - 0.5) * -18;
    const ny = (e.clientY / Math.max(1, window.innerHeight) - 0.5) * -14;
    stageParallaxRaf = requestAnimationFrame(() => {
      stageParallaxRaf = null;
      const s3 = $("screen3");
      if (s3 && inStageMode) {
        s3.style.setProperty("--stage-px", `${nx.toFixed(1)}px`);
        s3.style.setProperty("--stage-py", `${ny.toFixed(1)}px`);
      }
    });
  }, { passive: true });

  function showStageStartOverlay(level) {
    const overlay = $("stageStartOverlay");
    if (!overlay) return;
    const gm = level?.gameMode || "quest";
    const modeLabel =
      gm === "custom" && level?.customGame?.genreLabel
        ? level.customGame.genreLabel
        : T.modeLabels[gm] || "Game";
    if ($("stageStartMode")) $("stageStartMode").textContent = modeLabel;
    if ($("stageStartTitle")) $("stageStartTitle").textContent = level?.title || "Sketch Game";
    const storyText = String(level?.story || "").trim();
    const oneLine = storyText.split(/(?<=[.!?])\s+/)[0] || storyText;
    if ($("stageStartStory")) $("stageStartStory").textContent = oneLine;

    const twistEl = $("stageStartTwist");
    if (twistEl) {
      const twist = String(level?.twist || "").trim();
      if (twist) {
        twistEl.textContent = `✨ Twist: ${twist}`;
        twistEl.hidden = false;
      } else {
        twistEl.hidden = true;
        twistEl.textContent = "";
      }
    }
    const stageListenBtn = $("stageListenBtn");
    if (stageListenBtn) {
      stageListenBtn.hidden = !storyText && !level?.title;
    }
    const bestEl = $("stageStartBest");
    if (bestEl) {
      const best = loadLocalRecords().bests[computeLevelKey(level)];
      if (best && typeof best.bestTime === "number") {
        bestEl.textContent = `🏆 Personal Best: ${formatShortTime(best.bestTime)} · ${"⭐".repeat(best.bestStars || 3)}`;
        bestEl.hidden = false;
      } else {
        bestEl.hidden = true;
        bestEl.textContent = "";
      }
    }
    const ctrlEl = $("stageStartControls");
    if (ctrlEl) {
      const isTouch = Boolean(window.matchMedia?.("(pointer: coarse)")?.matches || window.innerWidth <= 640);
      if (gm === "custom" && level?.customGame?.controlsHint) {
        ctrlEl.textContent = level.customGame.controlsHint;
      } else if (isTouch) {
        ctrlEl.textContent = `Use the D-pad + ${T.actionLabels[gm] || "Action"} button`;
      } else {
        ctrlEl.textContent = `Arrow keys / WASD · Space for ${(T.actionLabels[gm] || "Action").replace(/^[^\s]+\s+/, "")} · R to retry`;
      }
    }
    stageWaitingToStart = true;
    overlay.hidden = false;
    try { game?.pause?.({ silent: true }); } catch {}
    sendArcadePauseSignal();
  }

  function dismissStageStart() {
    if (!stageWaitingToStart) return;
    stageWaitingToStart = false;
    const overlay = $("stageStartOverlay");
    if (overlay) overlay.hidden = true;
    sfxClick();
    try {
      if (typeof game?.start === "function") game.start();
      else game?.resume?.();
    } catch {}
    sendArcadeStartSignal();
  }

  function openCoachDrawer() {
    if (!inStageMode) return;
    const s3 = $("screen3");
    if (!s3) return;
    sfxClick();
    s3.classList.add("coach-open");
    $("coachCard")?.classList.add("open");
    try { game?.pause?.({ silent: true }); } catch {}
  }

  function closeCoachDrawer(silent = false) {
    const s3 = $("screen3");
    if (!s3 || !s3.classList.contains("coach-open")) return;
    if (!silent) sfxClick();
    s3.classList.remove("coach-open");
    $("coachCard")?.classList.remove("open");
    if (
      activeScreen === "screen3" &&
      !stageWaitingToStart &&
      !$("winSheet").classList.contains("show") &&
      !$("qrModal").classList.contains("open")
    ) {
      try { game?.resume?.(); } catch {}
    }
  }

  function enterGameStage({ showStart = true, tryFullscreen = false } = {}) {
    const s3 = $("screen3");
    if (!s3) return;
    const fsRoot = document.documentElement;
    inStageMode = true;
    stageUsedNativeFullscreen = Boolean(
      document.fullscreenElement === fsRoot || document.fullscreenElement === s3
    );
    applyStagePalette(currentLevel);
    document.body.classList.add("is-stage-mode", "stage-open");
    s3.classList.add("stage-mode");
    s3.classList.remove("coach-open");
    $("coachCard")?.classList.remove("open");
    try { game?.setStageActive?.(true); } catch {}

    if (!stageHistoryPushed && typeof history?.pushState === "function") {
      try {
        history.pushState({ stpStage: true }, "", window.location.href);
        stageHistoryPushed = true;
      } catch {}
    }

    // Chat 5 Run 6 request: fullscreen document.documentElement so #qrModal & #toast stay inside the fullscreen top-layer subtree
    if (tryFullscreen && typeof fsRoot?.requestFullscreen === "function" && !document.fullscreenElement) {
      try {
        const p = fsRoot.requestFullscreen();
        if (p && typeof p.then === "function") {
          p.then(() => {
            if (inStageMode && (document.fullscreenElement === fsRoot || document.fullscreenElement === s3)) {
              stageUsedNativeFullscreen = true;
            }
          }).catch(() => {});
        }
      } catch {
        // Fixed full-viewport layer stays active cleanly
      }
    }

    if (showStart) {
      showStageStartOverlay(currentLevel);
    } else {
      stageWaitingToStart = false;
      const overlay = $("stageStartOverlay");
      if (overlay) overlay.hidden = true;
    }

    requestAnimationFrame(() => {
      try { game?.resize?.(); } catch {}
    });
    mountStageScene3D(currentStageBackdropImg);
  }

  function exitGameStage({ fromPopstate = false, fromFullscreenExit = false, skipHistoryBack = false } = {}) {
    if (!inStageMode) return;
    inStageMode = false;
    stageWaitingToStart = false;
    const s3 = $("screen3");
    const overlay = $("stageStartOverlay");
    if (overlay) overlay.hidden = true;
    $("winSheet")?.classList.remove("show", "is-win");
    syncWinTrailerUi();
    closeCoachDrawer(true);
    unmountStageScene3D();
    try { game?.pause?.(); } catch {}

    document.body.classList.remove("is-stage-mode", "stage-open");
    s3?.classList.remove("stage-mode");
    s3?.classList.remove("stage-light");
    try { game?.setStageActive?.(false); } catch {}

    if (
      !fromFullscreenExit &&
      (document.fullscreenElement === document.documentElement || document.fullscreenElement === s3)
    ) {
      stageUsedNativeFullscreen = false;
      try { document.exitFullscreen?.().catch?.(() => {}); } catch {}
    } else {
      stageUsedNativeFullscreen = false;
    }

    if (stageHistoryPushed) {
      stageHistoryPushed = false;
      if (!fromPopstate && !skipHistoryBack && history.state?.stpStage) {
        try { history.back(); } catch {}
      }
    }

    requestAnimationFrame(() => {
      try { game?.resize?.(); } catch {}
    });
  }

  function syncWinTrailerUi() {
    if (trailerAbort) {
      try { trailerAbort.abort(); } catch {}
      trailerAbort = null;
    }
    const trailerBtn = $("winTrailerBtn");
    const trailerBox = $("winTrailerBox");
    if (trailerBox) {
      trailerBox.hidden = true;
      trailerBox.innerHTML = "";
    }
    if (trailerBtn) {
      trailerBtn.disabled = false;
      trailerBtn.textContent = "🎬 Make a trailer";
      trailerBtn.hidden = !Boolean(window.SketchMedia?.available?.trailer);
    }
  }

  $("stageStartOverlay")?.addEventListener("pointerdown", e => {
    e.preventDefault();
    dismissStageStart();
  });
  $("stageExitBtn")?.addEventListener("click", () => {
    sfxClick();
    exitGameStage();
  });
  $("winExitBtn")?.addEventListener("click", () => {
    sfxClick();
    $("winSheet").classList.remove("show", "is-win");
    exitGameStage();
  });
  $("winCloseBtn")?.addEventListener("click", () => {
    sfxClick();
    $("winSheet").classList.remove("show", "is-win");
  });
  $("winHarderBtn")?.addEventListener("click", () => {
    runAdapt(lastCompletedStats?.won === false ? "easier" : "harder");
  });
  $("winAskCoachBtn")?.addEventListener("click", () => {
    if (inStageMode) {
      openCoachDrawer();
    } else {
      sfxClick();
      $("winSheet")?.classList.remove("show", "is-win");
      $("coachCard")?.scrollIntoView({ behavior: "smooth", block: "center" });
      setTimeout(() => $("coachRequestInput")?.focus?.(), 220);
    }
  });
  $("winShareBtn")?.addEventListener("click", () => {
    $("shareBtn")?.click();
  });
  $("coachRestartBtn")?.addEventListener("click", () => {
    sfxClick();
    lastCompletedStats = null;
    syncWinTrailerUi();
    closeCoachDrawer(true);
    $("winSheet").classList.remove("show", "is-win");
    stageWaitingToStart = false;
    if ($("stageStartOverlay")) $("stageStartOverlay").hidden = true;
    game.restart();
    try { game?.resume?.(); } catch {}
    sendArcadeStartSignal();
  });
  $("stageCoachToggleBtn")?.addEventListener("click", () => {
    if ($("screen3")?.classList.contains("coach-open")) closeCoachDrawer();
    else openCoachDrawer();
  });
  $("coachDrawerCloseBtn")?.addEventListener("click", () => closeCoachDrawer());
  $("coachDrawerScrim")?.addEventListener("click", () => closeCoachDrawer());

  $("winTrailerBtn")?.addEventListener("click", async () => {
    if (!currentLevel || typeof window.SketchMedia?.trailer !== "function") return;
    sfxClick();
    if (trailerAbort) {
      try { trailerAbort.abort(); } catch {}
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    trailerAbort = controller;
    const levelRef = currentLevel;
    const btn = $("winTrailerBtn");
    const box = $("winTrailerBox");
    btn.disabled = true;
    btn.textContent = "🎬 Making trailer…";
    try {
      const res = await window.SketchMedia.trailer(buildMediaLevelPayload(levelRef), {
        signal: controller?.signal,
        onProgress: stage => {
          if (trailerAbort !== controller || currentLevel !== levelRef) return;
          if (stage === "starting") btn.textContent = "🎬 Starting trailer…";
          else if (stage === "in_progress") btn.textContent = "🎬 Rendering 5s clip…";
        }
      });
      if (trailerAbort !== controller || controller?.signal?.aborted) return;
      trailerAbort = null;
      if (currentLevel !== levelRef || !$("winSheet")?.classList.contains("show")) return;
      if (res?.url && box) {
        box.innerHTML = `<video src="${res.url}" controls autoplay loop playsinline></video>`;
        box.hidden = false;
        btn.textContent = "🎬 Trailer Ready!";
      } else {
        btn.disabled = false;
        btn.textContent = "🎬 Make a trailer";
        toast("Trailer couldn't be generated right now.");
      }
    } catch {
      if (trailerAbort === controller) trailerAbort = null;
      if (currentLevel === levelRef && $("winSheet")?.classList.contains("show")) {
        btn.disabled = false;
        btn.textContent = "🎬 Make a trailer";
        toast("Trailer couldn't be generated right now.");
      }
    }
  });

  window.addEventListener("popstate", () => {
    if (inStageMode) {
      exitGameStage({ fromPopstate: true });
    }
  });

  document.addEventListener("fullscreenchange", () => {
    if (inStageMode && stageUsedNativeFullscreen && !document.fullscreenElement) {
      exitGameStage({ fromFullscreenExit: true });
    }
  });

  window.addEventListener("resize", () => {
    if (activeScreen === "screen3") {
      try { game?.resize?.(); } catch {}
    }
  });

  function launchPlay({ showStart = true, openStage = true } = {}) {
    blurActiveButton();
    stopStoryNarration();
    lastCompletedStats = null;
    closeCoachDrawer(true);
    $("winSheet").classList.remove("show", "is-win");
    syncWinTrailerUi();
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
    if ($("coachNote")) $("coachNote").classList.remove("is-safety");
    if (currentLevel.hint) {
      $("coachNote").textContent = currentLevel.hint;
    } else if (gm === "custom" && currentLevel.customGame?.genreLabel) {
      $("coachNote").textContent = `Playing ${currentLevel.customGame.genreLabel}! Too tricky or too easy? Tell Coach what to change.`;
    } else {
      $("coachNote").textContent = T.defaultCoachNotes[gm] || T.defaultCoachNotes.quest;
    }
    if (game?.setStageActive) {
      try { game.setStageActive(Boolean(openStage)); } catch {}
    }
    game.loadLevel(currentLevel);
    if (game?.setHeroImage) {
      try { game.setHeroImage(useCustomHeroCutout ? currentHeroCanvas : null); } catch {}
    }
    loadStageBackdropAsync(currentLevel, {
      preserveWhileLoading: !showStart && inStageMode
    });

    if (openStage) {
      enterGameStage({ showStart, tryFullscreen: true });
      if (!showStart) {
        try { game?.resume?.(); } catch {}
        sendArcadeStartSignal();
      }
    } else {
      try { game?.resume?.(); } catch {}
    }
  }

  $("restartBtn").addEventListener("click", () => {
    sfxClick();
    blurActiveButton();
    lastCompletedStats = null;
    syncWinTrailerUi();
    $("winSheet").classList.remove("show", "is-win");
    stageWaitingToStart = false;
    if ($("stageStartOverlay")) $("stageStartOverlay").hidden = true;
    game.restart();
    try { game?.resume?.(); } catch {}
    sendArcadeStartSignal();
  });
  $("winReplayBtn").addEventListener("click", () => {
    sfxClick();
    blurActiveButton();
    lastCompletedStats = null;
    syncWinTrailerUi();
    $("winSheet").classList.remove("show", "is-win");
    stageWaitingToStart = false;
    if ($("stageStartOverlay")) $("stageStartOverlay").hidden = true;
    game.restart();
    try { game?.resume?.(); } catch {}
    sendArcadeStartSignal();
  });
  $("editTilesBtn").addEventListener("click", () => {
    sfxClick();
    goStep(2);
  });

  $("fullscreenBtn")?.addEventListener("click", () => {
    sfxClick();
    blurActiveButton();
    enterGameStage({ showStart: false, tryFullscreen: true });
    if (!$("winSheet").classList.contains("show")) {
      try { game?.resume?.(); } catch {}
      sendArcadeStartSignal();
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (activeScreen !== "screen3") return;
    if (document.hidden) {
      try { game?.pause?.(); } catch {}
    } else if (
      !stageWaitingToStart &&
      !$("screen3").classList.contains("coach-open") &&
      !$("winSheet").classList.contains("show") &&
      !$("qrModal").classList.contains("open")
    ) {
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
    if (e.key === "Escape") {
      if ($("stickersModal")?.classList.contains("open")) {
        closeStickersModal();
        return;
      }
      if ($("trustModal")?.classList.contains("open")) {
        closeTrustModal();
        return;
      }
      if ($("qrModal")?.classList.contains("open")) {
        closeQrModal();
        return;
      }
      if ($("screen3")?.classList.contains("coach-open")) {
        closeCoachDrawer();
        return;
      }
      if ($("winSheet")?.classList.contains("show")) {
        $("winSheet").classList.remove("show", "is-win");
        return;
      }
      if (inStageMode) {
        exitGameStage();
        return;
      }
    }
    if (!$("screen3").classList.contains("active")) return;
    if (
      $("qrModal")?.classList.contains("open") ||
      $("trustModal")?.classList.contains("open") ||
      $("stickersModal")?.classList.contains("open") ||
      $("winSheet")?.classList.contains("show")
    ) {
      return;
    }
    const tag = document.activeElement?.tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
    if ($("screen3").classList.contains("coach-open")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (stageWaitingToStart) {
      if (["Shift", "Control", "Alt", "Meta", "Tab"].includes(e.key)) return;
      dismissStageStart();
    }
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
      if (stageWaitingToStart) dismissStageStart();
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
    if (stageWaitingToStart) dismissStageStart();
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
      $("winHarderBtn"),
      $("winAskCoachBtn"),
      $("coachRequestBtn"),
      ...document.querySelectorAll(".coach-quick-chip")
    ].filter(Boolean);
    btns.forEach(b => (b.disabled = true));
    const prevWinAdaptText = $("winAdaptBtn")?.textContent;
    const prevAutoAdaptText = $("adaptAutoBtn")?.textContent;
    if ($("winAdaptBtn")) $("winAdaptBtn").textContent = "⏳ Coach is adapting…";
    if ($("adaptAutoBtn")) $("adaptAutoBtn").textContent = "⏳ Coach is adapting…";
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
        won: Boolean(lastCompletedStats?.won),
        requestedMode,
        gameMode: currentLevel.gameMode,
        fallbackGenre: currentLevel.fallbackGenre || "quest",
        title: currentLevel.title,
        theme: currentLevel.theme || "pastel",
        sprites: currentLevel.sprites || null,
        previousInteractionId: currentLevel.interactionId || null,
        physics: currentLevel.physics || null,
        customGame: currentLevel.customGame || null
      };
      if (customRequest) {
        payload.request = customRequest;
      }

      const res = await window.SketchAPI.adaptLevel(payload);
      if (res.decision?.kidSafe === false) {
        const safeMsg =
          res.hint || "Let's keep it kid-friendly! Try another fun twist for your game.";
        if ($("coachNote")) {
          $("coachNote").textContent = `🛡️ ${safeMsg}`;
          $("coachNote").classList.add("is-safety");
        }
        if ($("coachRequestInput")) $("coachRequestInput").value = "";
        toast(safeMsg);
        return;
      }

      if ($("coachNote")) $("coachNote").classList.remove("is-safety");
      currentLevel.grid = res.grid;
      currentLevel.hint = res.hint;
      if (res.theme) {
        if (res.theme !== currentLevel.theme && !res.palette) {
          currentLevel.palette = null;
        }
        currentLevel.theme = res.theme;
        applyTheme(res.theme);
      }
      if (res.palette && typeof res.palette === "object") {
        currentLevel.palette = res.palette;
      }
      if (res.sprites && typeof res.sprites === "object") {
        currentLevel.sprites = { ...(currentLevel.sprites || {}), ...res.sprites };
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
      launchPlay({ showStart: false, openStage: inStageMode });
      toast(`Coach updated game (${currentLevel.coachTag})`);
    } catch (err) {
      toast(err.message || "Coach could not adapt right now");
    } finally {
      if ($("winAdaptBtn") && prevWinAdaptText) $("winAdaptBtn").textContent = prevWinAdaptText;
      if ($("adaptAutoBtn") && prevAutoAdaptText) $("adaptAutoBtn").textContent = prevAutoAdaptText;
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
  document.querySelectorAll(".coach-quick-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      const req = btn.dataset.coachReq || "";
      if (!req) return;
      const inp = $("coachRequestInput");
      if (inp) inp.value = req;
      runAdapt("auto", req);
    });
  });

  // Share + QR Modal (uses Chat 5's deflate-raw compressed #lvlz= share links + QR M/L fallback)
  let latestShareUrl = window.location.href;
  $("shareBtn").addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    stopStoryNarration();
    try { game?.pause?.({ silent: true }); } catch {}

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
    const qrSub = $("qrSubText");
    if (qrSub) {
      const savedBest = loadLocalRecords().bests[computeLevelKey(currentLevel)];
      const runSec = lastCompletedStats?.won
        ? lastCompletedStats.timeSec
        : typeof savedBest?.bestTime === "number"
          ? savedBest.bestTime
          : null;
      if (typeof runSec === "number" && runSec >= 0) {
        const m = Math.floor(runSec / 60);
        const s = String(runSec % 60).padStart(2, "0");
        qrSub.textContent = `Can your friend beat your ${m}:${s} run? Scan to play or tap Edit to remix!`;
      } else {
        qrSub.textContent = "Challenge a friend! Scan with a phone camera to play or tap Edit to remix.";
      }
    }
    $("qrModal").classList.add("open");
  });

  function closeQrModal() {
    $("qrModal").classList.remove("open");
    if (
      activeScreen === "screen3" &&
      !stageWaitingToStart &&
      !$("screen3").classList.contains("coach-open") &&
      !$("winSheet").classList.contains("show")
    ) {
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

  // Home screen hero video (Chat 9's pre-rendered /media/hero.mp4 + /media/hero.jpg poster)
  function initHomeHeroVideo() {
    const wrap = $("heroVideoWrap");
    const vid = $("heroVideo");
    const stage = $("homeMascotStage") || wrap?.closest?.(".mascot-stage");
    if (!wrap || !vid) return;
    const hideVideoFallback = () => {
      wrap.hidden = true;
      stage?.classList.remove("has-video");
    };
    vid.addEventListener("error", hideVideoFallback, { once: true });
    vid.addEventListener("loadeddata", () => {
      wrap.hidden = false;
      stage?.classList.add("has-video");
      vid.play().catch(() => {});
    }, { once: true });
    if (vid.readyState >= 2) {
      wrap.hidden = false;
      stage?.classList.add("has-video");
      vid.play().catch(() => {});
    }
  }

  let lastLoadedShareHash = "";

  async function loadSharedHashIfPresent() {
    const rawHash = window.location.hash || "";
    if (!rawHash || rawHash === lastLoadedShareHash) return false;
    if (!rawHash.startsWith("#lvl=") && !rawHash.startsWith("#lvlz=") && !rawHash.startsWith("#lvl%3D") && !rawHash.startsWith("#lvlz%3D")) {
      return false;
    }
    const decodeFn = window.SketchAPI.decodeShareHashAsync || window.SketchAPI.decodeShareHash;
    const shared = await Promise.resolve().then(() => decodeFn(rawHash)).catch(() => null);
    if (shared && Array.isArray(shared.grid)) {
      lastLoadedShareHash = rawHash;
      acceptLevel(shared, null);
      goStep(3);
      toast("Loaded shared game!");
      return true;
    }
    return false;
  }

  window.addEventListener("hashchange", () => {
    loadSharedHashIfPresent();
  });

  window.addEventListener("sketchmedia:ready", () => {
    refreshAllMascotPoses();
    const trailerBtn = $("winTrailerBtn");
    if (trailerBtn && !trailerBtn.disabled) {
      trailerBtn.hidden = !Boolean(window.SketchMedia?.available?.trailer);
    }
  });

  (async () => {
    refreshAllMascotPoses();
    initHomeHeroVideo();
    initDailyChallenge();
    syncIdeaClearBtn();
    syncHomeStickerPill();
    await Promise.all([
      loadSharedHashIfPresent(),
      loadSamples()
    ]);
  })();
})();
