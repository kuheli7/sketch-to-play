(function () {
  const STRINGS = {
    en: {
      building: "Building your game…",
      adapting: "Applying changes…",
      listening: "Listening…",
      speak: "Speak Idea",
      modeLabels: {
        quest: "Maze Quest",
        treasure: "Treasure Lock",
        chase: "Monster Tag",
        rush: "Time Dash",
        racer: "Drift Racer",
        platformer: "Platformer",
        blaster: "Space Blaster",
        custom: "Custom Game"
      },
      modeRules: {
        quest: "Maze Quest · Reach the goal & grab pickups",
        treasure: "Treasure Lock · Collect all pickups to unlock exit",
        chase: "Monster Tag · Hazards actively track your steps",
        rush: "Time Dash · Beat the clock (+3s per pickup)",
        racer: "Drift Racer · Steer corners, hit nitro pads, Space for Turbo",
        platformer: "Platformer · Run & Jump (Up/Space), stomp foes from above",
        blaster: "Space Blaster · Fire lasers (Space/Click) & clear foes",
        custom: "Custom Game · Interactive Sandbox"
      },
      actionLabels: {
        racer: "Turbo",
        platformer: "Jump",
        blaster: "Fire",
        custom: "Action",
        quest: "Dash",
        treasure: "Dash",
        chase: "Dash",
        rush: "Dash"
      },
      coachTitles: {
        racer: "Drift Racer",
        platformer: "Platformer",
        blaster: "Space Blaster",
        custom: "Custom Game",
        quest: "Maze Quest",
        treasure: "Treasure Lock",
        chase: "Monster Tag",
        rush: "Time Dash"
      },
      defaultCoachNotes: {
        racer: "Steer smooth lines through corners and press Space for Turbo.",
        platformer: "Run, double-jump across ledges, and stomp foes from above.",
        blaster: "Dodge and fire lasers to clear foes and unlock the gate.",
        custom: "Switch levels, rebalance difficulty, or customize art.",
        quest: "Reach the goal and collect bonus pickups.",
        treasure: "Collect every pickup to unlock the exit gate.",
        chase: "Keep moving while foes track your steps.",
        rush: "Beat the countdown clock (+3s per pickup)."
      }
    }
  };
  const T = STRINGS.en;

  const TOOLS = [
    { sym: "#", label: "Wall", swatch: "swatch-wall" },
    { sym: ".", label: "Floor", swatch: "swatch-floor" },
    { sym: "o", label: "Pickup", swatch: "swatch-coin" },
    { sym: "x", label: "Hazard", swatch: "swatch-foe" },
    { sym: "P", label: "Start", swatch: "swatch-start" },
    { sym: "F", label: "Goal", swatch: "swatch-goal" }
  ];

  // Featured 8 showcase worlds on Home (2x4 widescreen desktop grid); remaining behind "View All"
  const FEATURED_SAMPLE_IDS = [
    "turbo-drift",
    "sky-jumper",
    "star-blaster",
    "crystal-brick-breaker",
    "four-in-a-row-ai",
    "othello-tactics-ai",
    "flappy-dragon",
    "sunstone-runner"
  ];

  const TEMPLATE_STYLE = {
    "turbo-drift": { tint: "tint-pink", wall: "#EC8AB5", cat: "racing", thumb: "/img/sample-turbo-drift.jpg?v=20261128b", subtitle: "Drift Racer · 3 Laps vs AI" },
    "sky-jumper": { tint: "tint-blue", wall: "#7E9AE8", cat: "platformer", thumb: "/img/sample-sky-jumper.jpg?v=20261128b", subtitle: "Platformer · Jump & Stomp" },
    "four-in-a-row-ai": { tint: "tint-lav", wall: "#6E56CF", cat: "arcade", thumb: "/img/sample-four-in-a-row-ai.jpg?v=20261128b", subtitle: "Board vs AI · 5 Stages" },
    "othello-tactics-ai": { tint: "tint-aqua", wall: "#3B7A75", cat: "arcade", thumb: "/img/sample-othello-tactics-ai.jpg?v=20261128b", subtitle: "Strategy vs AI · 6×6 Flip" },
    "crystal-brick-breaker": { tint: "tint-blue", wall: "#5B7CE6", cat: "arcade", thumb: "/img/sample-crystal-brick-breaker.jpg?v=20261128b", subtitle: "Brick Breaker · 5 Stages" },
    "star-blaster": { tint: "tint-lav", wall: "#7A69D4", cat: "arcade", thumb: "/img/sample-star-blaster.jpg?v=20261128b", subtitle: "Space Blaster · 3 Waves" },
    "flappy-dragon": { tint: "tint-cream", wall: "#EE9F58", cat: "arcade", thumb: "/img/sample-flappy-dragon.jpg?v=20261128b", subtitle: "Arcade Flyer · 5 Stages" },
    "fruit-catcher": { tint: "tint-mint", wall: "#5D8768", cat: "arcade", thumb: "/img/sample-fruit-catcher.jpg?v=20261128b", subtitle: "Orchard Catch · Reflex" },
    "manor-detective": { tint: "tint-lav", wall: "#7C6BA0", cat: "arcade", thumb: "/img/sample-manor-detective.jpg?v=20261128b", subtitle: "Lantern Mystery · Clues" },
    "sunstone-runner": { tint: "tint-peach", wall: "#C87A56", cat: "arcade", thumb: "/img/sample-sunstone-runner.jpg?v=20261128b", subtitle: "Desert Runner · Endless" },
    "sunlit-courtyard": { tint: "tint-lav", wall: "#966AD8", cat: "maze", thumb: "/img/sample-sunlit-courtyard.jpg?v=20261128b", subtitle: "Maze Quest · Classic" },
    "pearl-reef": { tint: "tint-aqua", wall: "#5AA3C2", cat: "maze", thumb: "/img/sample-pearl-reef.jpg?v=20261128b", subtitle: "Treasure Lock · Puzzle" },
    "space-tag": { tint: "tint-pink", wall: "#8E63C4", cat: "maze", thumb: "/img/sample-space-tag.jpg?v=20261128b", subtitle: "Monster Tag · Stealth" },
    "dino-dash": { tint: "tint-peach", wall: "#E48668", cat: "maze", thumb: "/img/sample-dino-dash.jpg?v=20261128b", subtitle: "Time Dash · Speedrun" }
  };

  // Deterministic Daily Game Prompts
  const DAILY_CHALLENGES = [
    { text: "Pinball bounce table with glowing bumpers and multi-ball combos", mode: "custom" },
    { text: "Hairpin turbo race circuit with shortcut nitro pads", mode: "racer" },
    { text: "Othello strategy board vs AI with corner sanctuaries and chain flips", mode: "custom" },
    { text: "Tower defense lane protecting a crystal core from waves", mode: "custom" },
    { text: "Orchard reflex game catching falling fruit and dodging pinecones", mode: "auto" },
    { text: "Lantern mystery manor with hidden relics in dark rooms", mode: "auto" },
    { text: "Sky-island obstacle course with 3 floating bridges", mode: "platformer" },
    { text: "Brick breaker arena with 3D beveled blocks and laser paddle", mode: "custom" },
    { text: "Starry asteroid arena with twin-stick laser waves", mode: "blaster" }
  ];

  const STICKER_DEFS = {
    first_clear: "First Clear",
    zero_death: "Zero-Death Clear",
    all_coins: "All Pickups",
    speed_runner: "Speed Runner",
    remixer: "Genre Remixer"
  };

  const STICKER_HINTS = {
    first_clear: "Clear any game world from start to goal.",
    zero_death: "Finish a level with zero deaths.",
    all_coins: "Collect every coin or star in a run.",
    speed_runner: "Clear a level in 20 seconds or less.",
    remixer: "Remix a sketch into a new game genre."
  };

  const STICKER_ICONS = {
    first_clear:
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 21V4"/><path d="M5 4h12l-2.4 4L17 12H5" fill="currentColor" fill-opacity="0.16"/><path d="M9 4v8"/><path d="M13 4v8"/><path d="M5 8h10.2"/></svg>',
    zero_death:
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5l7 3.2v5.6c0 4.8-3 8.8-7 10.2-4-1.4-7-5.4-7-10.2V5.7l7-3.2z" fill="currentColor" fill-opacity="0.14"/><polygon points="12 7.2 13.3 9.9 16.2 10.3 14.1 12.3 14.6 15.2 12 13.8 9.4 15.2 9.9 12.3 7.8 10.3 10.7 9.9 12 7.2" fill="currentColor"/></svg>',
    all_coins:
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polygon points="6.5 3.5 17.5 3.5 21.5 9.5 12 20.5 2.5 9.5" fill="currentColor" fill-opacity="0.16"/><path d="M2.5 9.5h19"/><path d="M12 20.5L8.5 9.5 10 3.5"/><path d="M12 20.5l3.5-11L14 3.5"/></svg>',
    speed_runner:
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="13" r="8" fill="currentColor" fill-opacity="0.14"/><path d="M10 2h4"/><path d="M12 2v3"/><path d="M18.5 6.5l1.5-1.5"/><polygon points="12.6 8.6 9.6 13.2 12.2 13.2 11.4 17.4 14.4 12.8 11.8 12.8 12.6 8.6" fill="currentColor"/></svg>',
    remixer:
      '<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><line x1="4" y1="6" x2="20" y2="6"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="18" x2="20" y2="18"/><circle cx="9" cy="6" r="2.3" fill="currentColor"/><circle cx="15" cy="12" r="2.3" fill="currentColor"/><circle cx="10" cy="18" r="2.3" fill="currentColor"/></svg>'
  };

  let activeScreen = "screen1";
  let preferredMode = "auto";
  let activeTool = "#";
  let uploadedDataUrl = null;
  let lastPhotoDataUrl = null;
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
  let currentDefaultHeroCanvas = null;
  let currentHeroCanvas = null;
  let currentAiHeroCanvas = null;
  let aiHeroGenerating = false;
  let heroStyleMode = "polished";
  let useCustomHeroCutout = false;
  let lastProtectToastAt = 0;
  let genStepTimers = [];
  let pendingUnusableLevel = null;
  let currentActionBaseLabel = "Boost";
  let ttsAudio = null;
  let ttsAbort = null;
  let ttsPlaying = false;
  const ttsUrlCache = new Map();
  let inStageMode = false;
  let cameFromReview = false;
  let stageWaitingToStart = false;
  let stageUsedNativeFullscreen = false;
  let stageHistoryPushed = false;
  let ignoringProgrammaticPopstate = 0;
  let buildSessionSeq = 0;
  let adaptSessionSeq = 0;
  let heroArtSeq = 0;
  let lastModalTriggerEl = null;
  let lastCoachTriggerEl = null;
  let backdropReqSeq = 0;
  let backdropAbort = null;
  let trailerAbort = null;
  let currentStageBackdropImg = null;
  let restoredBackdropImg = null;
  let restoredBackdropKey = "";
  let compactUploadedDataUrl = null;
  let saveSessionTimer = null;
  let urlSyncSeq = 0;
  let syncedSessionUrlToken = "";
  let isRestoringSession = false;
  let stageScene3dMounted = false;
  let scene3dLoadPromise = null;
  let stageParallaxRaf = null;
  let nextStagesSeq = 0;
  let nextStagesPromise = null;
  let nextStagesPending = false;
  let waitingAutoAdvanceStage = 0;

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

  function escapeHtml(val) {
    return String(val == null ? "" : val)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function hasBlockingPlayModal() {
    return Boolean(
      stageWaitingToStart ||
      document.hidden ||
      $("screen3")?.classList.contains("coach-open") ||
      $("coachCard")?.classList.contains("open") ||
      $("winSheet")?.classList.contains("show") ||
      $("qrModal")?.classList.contains("open") ||
      $("qrModal")?.open ||
      $("trustModal")?.classList.contains("open") ||
      $("trustModal")?.open ||
      $("stickersModal")?.classList.contains("open") ||
      $("stickersModal")?.open
    );
  }

  function focusDialogFirst(preferredEl) {
    if (!preferredEl) return;
    requestAnimationFrame(() => {
      try {
        preferredEl.focus({ preventScroll: true });
      } catch {
        try { preferredEl.focus(); } catch {}
      }
    });
  }

  function restoreDialogFocus(savedEl) {
    if (activeScreen === "screen3" && !hasBlockingPlayModal() && !lastCompletedStats) {
      if (document.activeElement && document.activeElement.tagName === "BUTTON") {
        try { document.activeElement.blur(); } catch {}
      }
      return;
    }
    if (savedEl && typeof savedEl.focus === "function" && document.contains(savedEl)) {
      requestAnimationFrame(() => {
        try {
          savedEl.focus({ preventScroll: true });
        } catch {
          try { savedEl.focus(); } catch {}
        }
      });
    }
  }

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
  const ACTIVE_GAME_KEY = "stp_active_game_v1";
  const ACTIVE_ASSETS_KEY = "stp_active_game_assets_v1";
  const TAB_SCREEN_KEY = "stp_tab_screen_v1";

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
    const labelText = `${count}/${total} Badges`;
    const txtEl = $("homeStickerText");
    if (txtEl) {
      txtEl.textContent = labelText;
    } else {
      pill.textContent = labelText;
    }
    pill.title = count > 0
      ? rec.stickers.map(id => STICKER_DEFS[id] || id).join(" · ")
      : "View local achievements";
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
        tag.textContent = `Best ${formatShortTime(best.bestTime)}`;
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
    lastModalTriggerEl = document.activeElement;
    if (activeScreen === "screen3") {
      try { game?.pause?.({ silent: true }); } catch {}
    }
    const rec = loadLocalRecords();
    const unlockedSet = new Set(rec.stickers);
    const total = Object.keys(STICKER_DEFS).length;
    const bestCount = Object.keys(rec.bests || {}).length;
    if (sub) {
      sub.textContent = `${unlockedSet.size}/${total} badges · ${bestCount} best time${bestCount === 1 ? "" : "s"} saved locally.`;
    }
    grid.innerHTML = Object.entries(STICKER_DEFS)
      .map(([id, label]) => {
        const unlocked = unlockedSet.has(id);
        return `
          <div class="sticker-tile ${unlocked ? "unlocked" : ""}">
            <span class="sticker-tile-icon" aria-hidden="true">${STICKER_ICONS[id] || ""}</span>
            <span class="sticker-tile-name">${escapeHtml(unlocked ? label : `Locked · ${label}`)}</span>
            <span class="sticker-tile-hint">${escapeHtml(unlocked ? "Unlocked" : STICKER_HINTS[id])}</span>
          </div>
        `;
      })
      .join("");
    modal.classList.add("open");
    focusDialogFirst($("closeStickersBtn"));
  }

  function closeStickersModal() {
    const modal = $("stickersModal");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    if (activeScreen === "screen3" && !hasBlockingPlayModal() && !lastCompletedStats) {
      try { game?.resume?.(); } catch {}
    }
    const prev = lastModalTriggerEl;
    lastModalTriggerEl = null;
    restoreDialogFocus(prev);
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
      showScreen("screenCreate");
      const input = $("ideaInput");
      if (input) {
        input.value = ch.text;
        try {
          input.focus({ preventScroll: true });
        } catch {
          input.focus();
        }
      }
      syncIdeaClearBtn();
      preferredMode = ch.mode || "auto";
      $("modePills")?.querySelectorAll(".mode-pill").forEach(b => {
        b.classList.toggle("active", b.dataset.mode === preferredMode);
      });
      toast("Daily challenge loaded — generate or pair with a sketch!");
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

  const SWATCH_STORAGE_KEY = "stp_swatch_pref";
  let userPreferredSwatch = (() => {
    try {
      return localStorage.getItem(SWATCH_STORAGE_KEY) || "";
    } catch {
      return "";
    }
  })();

  function applyTheme(swatch, { explicit = false } = {}) {
    if (explicit && swatch) {
      userPreferredSwatch = swatch;
      try {
        localStorage.setItem(SWATCH_STORAGE_KEY, swatch);
      } catch {}
    }
    const effectiveSwatch =
      !explicit && userPreferredSwatch === "lantern"
        ? "lantern"
        : swatch || userPreferredSwatch || "pastel";
    document.body.setAttribute("data-swatch", effectiveSwatch);
    document.querySelectorAll(".swatch").forEach(btn => {
      btn.classList.toggle("active", btn.dataset.swatch === effectiveSwatch);
    });
  }

  function clearStaleShareUrlInAddressBar({ clearQuery = true } = {}) {
    urlSyncSeq++;
    const rawHash = window.location.hash || "";
    const hasShareHash = /^#(lvlz|lvl)(=|%3d)/i.test(rawHash);
    const hasSampleQuery = clearQuery && /[?&]sample=/i.test(window.location.search || "");
    if (!hasShareHash && !hasSampleQuery) return;
    lastLoadedShareHash = "";
    const nextSearch = clearQuery ? "" : (window.location.search || "");
    try {
      history.replaceState(history.state, "", `${window.location.pathname}${nextSearch}`);
    } catch {}
  }

  function cancelPendingBuildUi() {
    buildSessionSeq++;
    pendingUnusableLevel = null;
    clearGenTimers();
    setStatus("");
    if ($("snapWrapBtn")) $("snapWrapBtn").disabled = false;
    if ($("ideaOnlyBtn")) $("ideaOnlyBtn").disabled = false;
  }

  function showScreen(screenId) {
    const prev = activeScreen;
    activeScreen = screenId;
    if (screenId === "screen1" || screenId === "screenCreate") {
      cancelPendingBuildUi();
      adaptSessionSeq++;
      heroArtSeq++;
      if (aiHeroGenerating) {
        aiHeroGenerating = false;
        syncCharacterStyleUi();
      }
    }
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
    document.body.classList.toggle("is-home-screen", screenId === "screen1" || screenId === "screenCreate");
    document.body.classList.toggle("is-review-screen", screenId === "screen2");
    setTabScreenMarker(screenId === "screenCreate" ? "screen1" : screenId);

    if (prev === "screen3" && screenId !== "screen3") {
      adaptSessionSeq++;
      if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
      if (inStageMode) exitGameStage({ skipHistoryBack: true });
      abortPendingMedia();
      stopStoryNarration();
      try {
        game?.pause?.({ silent: true });
      } catch {}
    }

    if (screenId === "screen1") {
      syncResumeGameBar();
    } else if ((screenId === "screen2" || screenId === "screen3") && currentLevel && !isRestoringSession) {
      scheduleSaveSession();
    }

    window.scrollTo({ top: 0, behavior: "instant" });
    if (screenId === "screenCreate") {
      try {
        $("ideaInput")?.focus({ preventScroll: true });
      } catch {}
    }
  }

  function goStep(n, { showStart = false } = {}) {
    if (n === 1) {
      cameFromReview = false;
      clearStaleShareUrlInAddressBar({ clearQuery: true });
      showScreen("screen1");
    } else if (n === 2) {
      if (!currentLevel) return toast("Select a world or build a game first");
      cameFromReview = true;
      showScreen("screen2");
      renderStampView();
    } else if (n === 3) {
      if (!currentLevel) return toast("Select a world or build a game first");
      showScreen("screen3");
      launchPlay({ showStart });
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
  if (userPreferredSwatch) {
    applyTheme(userPreferredSwatch);
  }

  document.querySelectorAll(".swatch").forEach(btn => {
    btn.addEventListener("click", () => {
      sfxClick();
      const sw = btn.dataset.swatch;
      applyTheme(sw, { explicit: true });
      if (currentLevel && sw) {
        currentLevel.theme = sw;
        currentLevel.palette = null;
        currentLevel.isModifiedByUser = true;
        restoredBackdropImg = null;
        restoredBackdropKey = "";
        scheduleSaveSession({ syncAssets: true });
      }
    });
  });

  $("brandHomeBtn")?.addEventListener("click", () => {
    sfxClick();
    cancelPendingBuildUi();
    adaptSessionSeq++;
    heroArtSeq++;
    goStep(1);
  });

  $("backBtn")?.addEventListener("click", () => {
    sfxClick();
    if (activeScreen === "screen3") leavePlayScreen();
    else if (activeScreen === "screen2") showScreen("screenCreate");
    else goStep(1);
  });

  $("nav1")?.addEventListener("click", () => {
    sfxClick();
    goStep(1);
  });
  $("nav2")?.addEventListener("click", () => {
    sfxClick();
    goStep(2);
  });
  $("nav3")?.addEventListener("click", () => {
    sfxClick();
    goStep(3);
  });

  // Home CTA & step tiles
  $("openCreateBtn")?.addEventListener("click", () => {
    sfxClick();
    clearStaleShareUrlInAddressBar({ clearQuery: true });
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
  $("quickCameraBtn")?.addEventListener("click", () => {
    sfxClick();
    $("photoInput")?.click();
  });
  $("quickUploadBtn")?.addEventListener("click", () => {
    sfxClick();
    ($("galleryInput") || $("photoInput"))?.click();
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
    const modal = $("trustModal");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    if (activeScreen === "screen3" && !hasBlockingPlayModal() && !lastCompletedStats) {
      try { game?.resume?.(); } catch {}
    }
    const prev = lastModalTriggerEl;
    lastModalTriggerEl = null;
    restoreDialogFocus(prev);
  }
  $("trustPillBtn")?.addEventListener("click", () => {
    sfxClick();
    lastModalTriggerEl = document.activeElement;
    if (activeScreen === "screen3") {
      try { game?.pause?.({ silent: true }); } catch {}
    }
    $("trustModal")?.classList.add("open");
    focusDialogFirst($("closeTrustBtn"));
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

  function startGeneratingScreen({ hasPhoto = false } = {}) {
    clearGenTimers();
    pendingUnusableLevel = null;
    setMascotImgPose($("genMascotImg"), "laptop");
    const tipCard = $("photoTipCard");
    if (tipCard) tipCard.hidden = true;
    const list = $("genChecklist");
    if (list) list.hidden = false;
    const step0 = $("genStep0Text");
    if (step0) step0.textContent = hasPhoto ? "Reading your sketch" : "Designing Stage 1";
    const sub = $("genSubText");
    if (sub) {
      sub.textContent = hasPhoto
        ? "Building Stage 1 first so you can play fast — Stages 2–5 craft while you play."
        : "Launching Stage 1 first — Stages 2–5 craft in the background while you play.";
    }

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
          scheduleSaveSession();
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
    scheduleSaveSession();
    return { ok: true, changed: local.changed };
  }

  function showValidateNote(msg) {
    const el = $("validateNote");
    if (!el) return;
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
    } else {
      el.textContent = msg;
      el.hidden = false;
    }
  }

  // Character Style & Doodle Cutout (default "polished" so raw stick figures never auto-replace hero)
  function syncHeroCutoutBadge() {
    const badge = $("heroCutoutBadge");
    if (!badge) return;
    const isSketchActive = heroStyleMode === "sketch" && Boolean(currentHeroCanvas);
    useCustomHeroCutout = isSketchActive;
    badge.hidden = !currentHeroCanvas;
    badge.classList.toggle("is-off", !isSketchActive);
    badge.setAttribute("aria-pressed", String(isSketchActive));
    badge.textContent = isSketchActive ? "Sketch Cutout: On" : "Sketch Cutout: Off";
  }

  function buildDefaultHeroMiniSvg(level) {
    const gm = level?.gameMode || "quest";
    const hint = `${level?.id || ""} ${level?.title || ""} ${level?.customGame?.genreLabel || ""}`.toLowerCase();
    if (gm === "custom") {
      if (/othello|reversi|flip/.test(hint)) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9.5" cy="13" r="6" fill="#8E62DC" stroke="#E9D5FF" stroke-width="1.3"/><circle cx="14.8" cy="10.5" r="6" fill="#F6C445" stroke="#FEF3C7" stroke-width="1.4"/></svg>`;
      }
      if (/four-in-a-row|connect|board/.test(hint)) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="13.5" r="5.6" fill="#38BDF8" stroke="#E0F2FE" stroke-width="1.3"/><circle cx="15" cy="10" r="5.6" fill="#F5B52E" stroke="#FEF3C7" stroke-width="1.3"/></svg>`;
      }
      if (/brick|breakout|paddle/.test(hint)) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="13" cy="8.5" r="3.6" fill="#38BDF8"/><rect x="4" y="15" width="16" height="4.5" rx="2.2" fill="#6C8AE8"/></svg>`;
      }
      if (/flappy|dragon/.test(hint)) {
        return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12.5" cy="12.5" r="6.5" fill="#EC4899"/><path d="M5 11.5l5-3.5v6z" fill="#2DD4BF"/><circle cx="14.8" cy="11" r="1.5" fill="#FFF"/></svg>`;
      }
    }
    if (gm === "racer") {
      return `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="7.5" width="16" height="9" rx="4" fill="#EF5B78"/><rect x="10" y="9.2" width="5.5" height="5.6" rx="1.8" fill="#FFE4EC"/></svg>`;
    }
    if (gm === "platformer") {
      return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="9.5" r="5.2" fill="#29A9DF"/><rect x="5" y="16.5" width="14" height="3.8" rx="1.9" fill="#7E9AE8"/></svg>`;
    }
    if (gm === "blaster") {
      return `<svg viewBox="0 0 24 24" aria-hidden="true"><polygon points="19,12 6,6 9.5,12 6,18" fill="#60A5FA"/><circle cx="15" cy="12" r="2" fill="#FDE047"/></svg>`;
    }
    return `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.8" fill="#7D4CE0"/><circle cx="10" cy="10.8" r="1.3" fill="#FFF"/><circle cx="14" cy="10.8" r="1.3" fill="#FFF"/></svg>`;
  }

  function isBoardOrPaddleGame(level) {
    if (!level) return false;
    const gm = level.gameMode || "quest";
    if (gm !== "custom") return false;
    const hint = `${level.id || ""} ${level.title || ""} ${level.customGame?.genreLabel || ""}`.toLowerCase();
    return /\b(othello|reversi|flip[\s-]*tactics|four[\s-]*in[\s-]*a[\s-]*row|connect[\s-]*4|connect[\s-]*four|chess|checkers|tic[\s-]*tac[\s-]*toe|gomoku|sudoku|minesweeper|2048|mahjong|solitaire|memory[\s-]*match|brick[\s-]*breaker|breakout|arkanoid|pong|pinball|air[\s-]*hockey|paddle)\b/.test(hint);
  }

  function renderCharacterMiniIcons() {
    const defEl = $("charDefaultPreview");
    if (defEl) {
      const defUrl = canvasToPngDataUrl(currentDefaultHeroCanvas);
      if (defUrl) {
        defEl.innerHTML = `<img src="${defUrl}" alt="" />`;
      } else {
        defEl.innerHTML = buildDefaultHeroMiniSvg(currentLevel);
      }
    }
    const aiEl = $("charAiPreview");
    if (aiEl) {
      const aiUrl = canvasToPngDataUrl(currentAiHeroCanvas);
      if (aiUrl) {
        aiEl.innerHTML = `<img src="${aiUrl}" alt="" />`;
      } else {
        aiEl.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.1 5.1L19.2 10l-5.1 2.1L12 17.2l-2.1-5.1L4.8 10l5.1-1.9L12 3z" fill="currentColor" fill-opacity="0.22"/><circle cx="18.5" cy="17.5" r="1.5" fill="currentColor"/></svg>`;
      }
    }
    const skEl = $("charSketchPreview");
    if (skEl && currentHeroCanvas) {
      const skUrl = canvasToPngDataUrl(currentHeroCanvas);
      if (skUrl) {
        skEl.innerHTML = `<img src="${skUrl}" alt="" />`;
      }
    }
  }

  function syncCharacterStyleUi() {
    syncHeroCutoutBadge();
    const hasSketch = Boolean(currentHeroCanvas);
    renderCharacterMiniIcons();

    $("screen2CharPills")?.querySelectorAll("[data-hero-style]").forEach(btn => {
      const style = btn.dataset.heroStyle;
      const active = style === heroStyleMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
      if (style === "polished") {
        const lbl = btn.querySelector(".char-pill-txt");
        if (lbl) lbl.textContent = "Cute Hero";
      } else if (style === "sketch") {
        btn.hidden = !hasSketch;
      } else if (style === "ai") {
        btn.disabled = aiHeroGenerating;
        btn.classList.toggle("is-generating", aiHeroGenerating);
        const lbl = btn.querySelector(".char-pill-txt") || $("charAiLabel");
        if (lbl) lbl.textContent = aiHeroGenerating ? "Creating…" : "AI Sprite";
      }
    });

    [$("rerollAiHeroBtn"), $("stageRerollAiHeroBtn")].forEach(rerollBtn => {
      if (!rerollBtn) return;
      rerollBtn.disabled = aiHeroGenerating;
      rerollBtn.classList.toggle("is-spinning", aiHeroGenerating);
    });

    $("stageCharStyleGroup")?.querySelectorAll("[data-hero-style]").forEach(btn => {
      const style = btn.dataset.heroStyle;
      const active = style === heroStyleMode;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-pressed", String(active));
      if (style === "polished") {
        btn.textContent = "Cute Hero";
      } else if (style === "sketch") {
        btn.disabled = !hasSketch;
        btn.title = hasSketch
          ? "Use the character drawn in your sketch"
          : "Available when a character sketch is detected";
      } else if (style === "ai") {
        btn.disabled = aiHeroGenerating;
        btn.textContent = aiHeroGenerating ? "Creating…" : "AI Sprite";
      }
    });
  }

  function applyActiveHeroStyle() {
    useCustomHeroCutout = heroStyleMode === "sketch" && Boolean(currentHeroCanvas);
    if (!game?.setHeroImage) return;
    try {
      if (heroStyleMode === "ai" && currentAiHeroCanvas) {
        if (currentAiHeroCanvas.dataset && !currentAiHeroCanvas.dataset.source) {
          currentAiHeroCanvas.dataset.source = "ai-character";
        }
        game.setHeroImage(currentAiHeroCanvas);
      } else if (heroStyleMode === "sketch" && currentHeroCanvas) {
        if (currentHeroCanvas.dataset) {
          currentHeroCanvas.dataset.source = "sketch-cutout";
        }
        game.setHeroImage(currentHeroCanvas);
      } else {
        if (currentDefaultHeroCanvas?.dataset && !currentDefaultHeroCanvas.dataset.source) {
          currentDefaultHeroCanvas.dataset.source = "kawaii-hero";
        }
        game.setHeroImage(currentDefaultHeroCanvas || null);
      }
    } catch {}
  }

  function dataUrlToHeroCanvas(srcUrl) {
    return new Promise(resolve => {
      if (!srcUrl || typeof srcUrl !== "string") return resolve(null);
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        try {
          const maxDim = 128;
          const w = img.naturalWidth || img.width || 64;
          const h = img.naturalHeight || img.height || 64;
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const cw = Math.max(16, Math.round(w * scale));
          const ch = Math.max(16, Math.round(h * scale));
          const c = document.createElement("canvas");
          c.width = cw;
          c.height = ch;
          const ctx = c.getContext("2d");
          ctx.drawImage(img, 0, 0, cw, ch);
          resolve(c);
        } catch {
          resolve(img);
        }
      };
      img.onerror = () => resolve(null);
      img.src = srcUrl;
    });
  }

  async function hydrateDefaultHero(level) {
    if (!level) return null;
    try {
      let fn = window.SketchMedia?.defaultHero;
      if (typeof fn !== "function" && window.SketchMedia?.ready) {
        try { await window.SketchMedia.ready; } catch {}
        fn = window.SketchMedia?.defaultHero;
      }
      if (typeof fn !== "function") {
        if (currentLevel === level) {
          currentDefaultHeroCanvas = null;
          applyActiveHeroStyle();
          renderCharacterMiniIcons();
        }
        return null;
      }
      const res = await fn.call(window.SketchMedia, level);
      if (currentLevel !== level) return null;
      let defCanvas = res?.canvas || (res instanceof HTMLCanvasElement ? res : null);
      if (!defCanvas && (res?.dataUrl || typeof res === "string")) {
        defCanvas = await dataUrlToHeroCanvas(res.dataUrl || res);
      }
      if (currentLevel !== level) return null;
      if (defCanvas && defCanvas.dataset && !defCanvas.dataset.source) {
        defCanvas.dataset.source = "kawaii-hero";
      }
      currentDefaultHeroCanvas = defCanvas || null;
      applyActiveHeroStyle();
      renderCharacterMiniIcons();
      syncCharacterStyleUi();
      return currentDefaultHeroCanvas;
    } catch {
      if (currentLevel === level) {
        currentDefaultHeroCanvas = null;
        applyActiveHeroStyle();
        renderCharacterMiniIcons();
      }
      return null;
    }
  }

  async function selectHeroStyle(mode, { refresh = false } = {}) {
    if (!currentLevel) return;
    sfxClick();
    if (mode === "polished") {
      heroArtSeq++;
      aiHeroGenerating = false;
      heroStyleMode = "polished";
      if (!currentDefaultHeroCanvas) {
        hydrateDefaultHero(currentLevel);
      }
      applyActiveHeroStyle();
      syncCharacterStyleUi();
      scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
      toast("Using Cute Hero sprite");
      return;
    }
    if (mode === "sketch") {
      if (!currentHeroCanvas) {
        toast("No sketch character cutout detected on this level");
        return;
      }
      if (currentHeroCanvas.dataset) {
        currentHeroCanvas.dataset.source = "sketch-cutout";
      }
      heroArtSeq++;
      aiHeroGenerating = false;
      heroStyleMode = "sketch";
      applyActiveHeroStyle();
      syncCharacterStyleUi();
      scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
      toast("Using your hand-drawn character cutout");
      return;
    }
    if (mode === "ai") {
      if (!refresh && currentAiHeroCanvas) {
        heroArtSeq++;
        aiHeroGenerating = false;
        heroStyleMode = "ai";
        applyActiveHeroStyle();
        syncCharacterStyleUi();
        scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
        toast("Using cute AI character");
        return;
      }
      if (aiHeroGenerating) return;
      if (typeof window.SketchMedia?.character !== "function" && window.SketchMedia?.ready) {
        try { await window.SketchMedia.ready; } catch {}
      }
      if (typeof window.SketchMedia?.character !== "function") {
        toast("AI character generator isn't available right now — keeping Cute Hero");
        return;
      }
      const reqId = ++heroArtSeq;
      const levelRef = currentLevel;
      aiHeroGenerating = true;
      syncCharacterStyleUi();
      try {
        const opts = refresh ? { refresh: true } : undefined;
        const res = await window.SketchMedia.character(buildMediaLevelPayload(levelRef), opts);
        if (currentLevel !== levelRef) return;
        let heroCanvas = res?.canvas || (res instanceof HTMLCanvasElement ? res : null);
        if (!heroCanvas && (res?.dataUrl || res?.imageDataUrl || typeof res === "string")) {
          heroCanvas = await dataUrlToHeroCanvas(res.dataUrl || res.imageDataUrl || res);
        }
        if (currentLevel !== levelRef) return;
        if (!heroCanvas) {
          if (reqId === heroArtSeq) {
            toast("Could not generate AI character right now — keeping current hero");
          }
          return;
        }
        if (heroCanvas.dataset && !heroCanvas.dataset.source) {
          heroCanvas.dataset.source = "ai-character";
        }
        currentAiHeroCanvas = heroCanvas;
        if (reqId !== heroArtSeq) return;
        heroStyleMode = "ai";
        applyActiveHeroStyle();
        scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
        toast(refresh ? "Generated a fresh cute AI hero!" : "Generated cute AI character!");
      } catch {
        if (reqId === heroArtSeq && currentLevel === levelRef) {
          toast("Could not generate AI character right now");
        }
      } finally {
        if (reqId === heroArtSeq && currentLevel === levelRef) {
          aiHeroGenerating = false;
          syncCharacterStyleUi();
        } else if (currentLevel === levelRef) {
          syncCharacterStyleUi();
        }
      }
    }
  }

  $("heroCutoutBadge")?.addEventListener("click", () => {
    if (!currentHeroCanvas) return;
    selectHeroStyle(heroStyleMode === "sketch" ? "polished" : "sketch");
  });

  document.querySelectorAll("#screen2CharPills [data-hero-style], #stageCharStyleGroup [data-hero-style]").forEach(btn => {
    btn.addEventListener("click", () => {
      const targetStyle = btn.dataset.heroStyle;
      if (targetStyle) selectHeroStyle(targetStyle);
    });
  });

  $("rerollAiHeroBtn")?.addEventListener("click", () => {
    selectHeroStyle("ai", { refresh: true });
  });
  $("stageRerollAiHeroBtn")?.addEventListener("click", () => {
    selectHeroStyle("ai", { refresh: true });
  });

  async function updateHeroCutout(level, previewUrl) {
    const reqId = ++heroArtSeq;
    currentDefaultHeroCanvas = null;
    currentHeroCanvas = null;
    currentAiHeroCanvas = null;
    aiHeroGenerating = false;
    heroStyleMode = "polished";
    useCustomHeroCutout = false;
    applyActiveHeroStyle();
    syncCharacterStyleUi();

    // 1. Immediately equip local kawaii preset hero (goggle-cat / rocket / candy-dragon / detective-kitty)
    hydrateDefaultHero(level);

    // 2. Extract hand-drawn hero cutout when heroBox + sketch image exist
    if (level?.heroBox && previewUrl && window.SketchDoodle?.cutout) {
      Promise.resolve()
        .then(() => window.SketchDoodle.cutout(previewUrl, level.heroBox))
        .then(cutoutCanvas => {
          if (currentLevel !== level || !cutoutCanvas) return;
          if (cutoutCanvas.dataset) {
            cutoutCanvas.dataset.source = "sketch-cutout";
          }
          currentHeroCanvas = cutoutCanvas;
          syncCharacterStyleUi();
          scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
        })
        .catch(() => {});
    }

    // 3. For newly generated Gemini games (non-board/paddle), seamlessly illustrate a bespoke AI hero in the background
    if (level?.source === "gemini" && !isBoardOrPaddleGame(level)) {
      aiHeroGenerating = true;
      syncCharacterStyleUi();
      (async () => {
        try {
          if (typeof window.SketchMedia?.character !== "function" && window.SketchMedia?.ready) {
            try { await window.SketchMedia.ready; } catch {}
          }
          if (currentLevel !== level || typeof window.SketchMedia?.character !== "function") return;
          const res = await window.SketchMedia.character(buildMediaLevelPayload(level));
          if (currentLevel !== level) return;
          let heroCanvas = res?.canvas || (res instanceof HTMLCanvasElement ? res : null);
          if (!heroCanvas && (res?.dataUrl || res?.imageDataUrl || typeof res === "string")) {
            heroCanvas = await dataUrlToHeroCanvas(res.dataUrl || res.imageDataUrl || res);
          }
          if (currentLevel !== level || !heroCanvas) return;
          if (heroCanvas.dataset && !heroCanvas.dataset.source) {
            heroCanvas.dataset.source = "ai-character";
          }
          currentAiHeroCanvas = heroCanvas;
          if (heroStyleMode !== "sketch" && reqId === heroArtSeq) {
            heroStyleMode = "ai";
            applyActiveHeroStyle();
          }
          scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
        } catch {
          // Keep Cute Hero sprite seamlessly on failure
        } finally {
          if (currentLevel === level && reqId === heroArtSeq) {
            aiHeroGenerating = false;
          }
          if (currentLevel === level) {
            syncCharacterStyleUi();
          }
        }
      })();
    }
  }

  const STAGE_NAMES = [
    "Stage 1 · Opening Run",
    "Stage 2 · Rising Tempo",
    "Stage 3 · Midpoint Twist",
    "Stage 4 · Starlight Rush",
    "Stage 5 · Grand Finale"
  ];

  function buildClientFiveLevels(baseGridOrLevel, gameMode, basePhys, coachScaleArg) {
    const isLevelObj =
      baseGridOrLevel &&
      !Array.isArray(baseGridOrLevel) &&
      typeof baseGridOrLevel === "object";
    const baseGridRows = isLevelObj ? baseGridOrLevel.grid : baseGridOrLevel;
    const gm = (isLevelObj ? baseGridOrLevel.gameMode : gameMode) || "quest";
    const rawPhys = isLevelObj ? baseGridOrLevel.physics : basePhys;
    const rawCoach = isLevelObj ? baseGridOrLevel.coachScale : coachScaleArg;
    const coachScale =
      typeof rawCoach === "number" && isFinite(rawCoach) && rawCoach > 0
        ? Math.max(0.5, Math.min(2.0, rawCoach))
        : 1;
    const gridMode = gm === "custom" ? "quest" : gm;
    const phys0 = {
      speed: 1,
      drift: 1,
      gravity: 1,
      jumpForce: 1,
      fireRate: 1,
      laps: gm === "racer" ? 2 : 1,
      ...(rawPhys || {})
    };
    const out = [];
    let prevRows = (baseGridRows || []).map(r => (Array.isArray(r) ? r.join("") : String(r)));
    for (let stg = 1; stg <= 5; stg++) {
      let nextRows = prevRows.slice();
      if (stg > 1 && nextRows.length >= 3) {
        const mat = nextRows.map(r => [...r]);
        const rows = mat.length;
        const cols = mat[0]?.length || 0;
        let px = 1, py = 1, fx = cols - 2, fy = rows - 2;
        for (let y = 0; y < rows; y++) {
          for (let x = 0; x < cols; x++) {
            if (mat[y][x] === "P") { px = x; py = y; }
            else if (mat[y][x] === "F") { fx = x; fy = y; }
          }
        }
        // BFS flood-fill from P so Stages 2-5 NEVER place 'o' keys/coins or 'x' foes inside sealed wall pockets
        const reachable = Array.from({ length: rows }, () => Array(cols).fill(false));
        const bfsQ = [[px, py]];
        if (py >= 0 && py < rows && px >= 0 && px < cols) {
          reachable[py][px] = true;
        }
        let bfsHead = 0;
        const bfsDirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        while (bfsHead < bfsQ.length) {
          const [cx, cy] = bfsQ[bfsHead++];
          for (const [dx, dy] of bfsDirs) {
            const nx = cx + dx;
            const ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
            if (reachable[ny][nx] || mat[ny][nx] === "#") continue;
            reachable[ny][nx] = true;
            bfsQ.push([nx, ny]);
          }
        }
        const floors = [];
        for (let y = 1; y < rows - 1; y++) {
          for (let x = 1; x < cols - 1; x++) {
            if (mat[y][x] !== "." || !reachable[y][x]) continue;
            const dp = Math.abs(x - px) + Math.abs(y - py);
            const df = Math.abs(x - fx) + Math.abs(y - fy);
            if (dp < 3 || df < 2) continue;
            const onFloor = y + 1 < rows && mat[y + 1][x] === "#";
            const nearLedge =
              onFloor ||
              (y + 2 < rows && mat[y + 2][x] === "#") ||
              (y + 3 < rows && mat[y + 3][x] === "#");
            floors.push({ x, y, dp, onFloor, nearLedge, h: ((x * 37 + y * 53 + stg * 97) % 101) / 101 });
          }
        }
        floors.sort((a, b) => a.h - b.h);
        const wantCoins = stg >= 4 ? 2 : 1;
        const wantFoes = stg >= 5 ? 2 : 1;
        let gotC = 0, gotF = 0;
        for (const c of floors) {
          if (mat[c.y][c.x] !== ".") continue;
          const safeFoeLane = (c.x !== px && c.y !== py) || c.dp >= 5;
          if (gridMode === "platformer") {
            if (gotF < wantFoes && c.onFloor && c.dp >= 4) { mat[c.y][c.x] = "x"; gotF++; continue; }
            if (gotC < wantCoins && c.nearLedge) { mat[c.y][c.x] = "o"; gotC++; }
          } else {
            if (gotC < wantCoins) { mat[c.y][c.x] = "o"; gotC++; continue; }
            if (gotF < wantFoes && c.dp >= 4 && safeFoeLane) { mat[c.y][c.x] = "x"; gotF++; }
          }
          if (gotC >= wantCoins && gotF >= wantFoes) break;
        }
        const validated = localValidateGrid(mat);
        nextRows = validated.grid;
      }
      prevRows = nextRows;
      const spdMult = [1.0, 1.05, 1.1, 1.15, 1.2][stg - 1];
      const baseDiff = [1.0, 1.12, 1.24, 1.36, 1.48][stg - 1];
      const diffScale = Number((baseDiff * coachScale).toFixed(3));
      out.push({
        stage: stg,
        totalLevels: 5,
        stageTitle: STAGE_NAMES[stg - 1],
        grid: nextRows,
        physics: {
          ...phys0,
          speed: Number(Math.min(1.85, (phys0.speed || 1) * spdMult).toFixed(2)),
          laps: gm === "racer" ? (stg >= 5 ? Math.min(3, Math.max(phys0.laps || 2, 3)) : Math.max(1, phys0.laps || 2)) : (phys0.laps || 1)
        },
        difficultyScale: diffScale
      });
    }
    return out;
  }

  function ensureLevelStages(level) {
    if (!level) return;
    if (!Array.isArray(level.levels) || level.levels.length < 5) {
      level.levels = buildClientFiveLevels(level);
    }
    level.totalLevels = level.levels.length || 5;
    if (!level.currentStage || level.currentStage < 1 || level.currentStage > level.totalLevels) {
      level.currentStage = 1;
    }
  }

  function syncLevelStageUi() {
    if (!currentLevel) return;
    ensureLevelStages(currentLevel);
    const cur = currentLevel.currentStage || 1;
    const total = currentLevel.totalLevels || 5;
    const stgEntry = currentLevel.levels[cur - 1];
    const baseSubLabel = stgEntry?.stageTitle || STAGE_NAMES[cur - 1] || `Stage ${cur}`;
    const subLabel =
      nextStagesPending && cur === 1
        ? `${baseSubLabel} · Crafting Lv 2–5…`
        : baseSubLabel;
    if ($("levelStageSub")) {
      $("levelStageSub").textContent = subLabel;
    }
    if ($("stageMenuLevelSub")) {
      $("stageMenuLevelSub").textContent = subLabel;
    }
    $("levelStagePills")?.querySelectorAll(".stage-pill").forEach(btn => {
      const n = Number(btn.dataset.stage);
      const isPendingStage = Boolean(nextStagesPending && n >= 2);
      const stgTitle = currentLevel.levels?.[n - 1]?.stageTitle || STAGE_NAMES[n - 1] || `Stage ${n}`;
      btn.classList.toggle("active", n === cur);
      btn.classList.toggle("is-building", isPendingStage);
      btn.title = isPendingStage ? `${stgTitle} (building in background…)` : stgTitle;
      btn.setAttribute("aria-pressed", String(n === cur));
    });
    $("stageMenuLevelPills")?.querySelectorAll(".studio-lvl-pill").forEach(btn => {
      const n = Number(btn.dataset.stage);
      const isPendingStage = Boolean(nextStagesPending && n >= 2);
      btn.classList.toggle("active", n === cur);
      btn.classList.toggle("is-building", isPendingStage);
      btn.setAttribute("aria-pressed", String(n === cur));
    });
    if ($("hudStage")) {
      $("hudStage").textContent = `Lv ${cur}/${total}`;
    }
  }

  function syncPendingNextLevelWinUi() {
    const winSheet = $("winSheet");
    const nextBtn = $("winNextLevelBtn");
    if (!winSheet || !nextBtn || !winSheet.classList.contains("show") || nextBtn.hidden) return;
    const curStage = Math.max(1, Math.round(Number(currentLevel?.currentStage) || 1));
    const totStage = Math.max(1, Math.round(Number(currentLevel?.totalLevels) || 5));
    if (curStage >= totStage) return;
    const nextStage = curStage + 1;
    const existingBanner = document.getElementById("winBuildingNextPill");
    if (nextStagesPending) {
      nextBtn.classList.add("is-building-next");
      nextBtn.textContent =
        waitingAutoAdvanceStage === nextStage
          ? `Preparing Level ${nextStage}…`
          : `Building Level ${nextStage}…`;
      const recRow = $("winRecordRow");
      if (recRow && !existingBanner) {
        const span = document.createElement("span");
        span.id = "winBuildingNextPill";
        span.className = "record-pill is-building-msg";
        span.textContent = `Next level is being made — ready in a moment!`;
        recRow.prepend(span);
        recRow.hidden = false;
      } else if (existingBanner && waitingAutoAdvanceStage === nextStage) {
        existingBanner.textContent = `Finishing Level ${nextStage} — starting right away…`;
      }
    } else {
      nextBtn.classList.remove("is-building-next");
      nextBtn.disabled = false;
      nextBtn.textContent = `Level ${nextStage} →`;
      if (existingBanner) {
        existingBanner.remove();
        const recRow = $("winRecordRow");
        if (recRow && !recRow.children.length) recRow.hidden = true;
      }
    }
  }

  function queueBackgroundNextStages(level) {
    nextStagesSeq++;
    nextStagesPromise = null;
    nextStagesPending = false;
    waitingAutoAdvanceStage = 0;

    if (!level || !level.levelsPending || typeof window.SketchAPI?.buildNextStages !== "function") {
      return;
    }

    const seq = nextStagesSeq;
    nextStagesPending = true;
    syncLevelStageUi();
    syncPendingNextLevelWinUi();

    const stg1 = level.levels?.[0];
    const payload = {
      title: level.title || "My Sketch Game",
      story: level.story || "",
      twist: level.twist || "",
      gameMode: level.gameMode || "quest",
      fallbackGenre: level.fallbackGenre || "quest",
      theme: level.theme || "pastel",
      grid: stg1?.grid || level.grid || [],
      physics: stg1?.physics || level.physics || null,
      previousInteractionId: level.interactionId || null
    };

    const p = window.SketchAPI.buildNextStages(payload)
      .then(res => {
        if (seq !== nextStagesSeq || currentLevel !== level) return false;
        level.levelsPending = false;
        nextStagesPending = false;
        nextStagesPromise = null;

        if (res?.ok && Array.isArray(res.stages) && res.stages.length > 0 && Array.isArray(level.levels)) {
          for (const stg of res.stages) {
            const idx = Math.round(Number(stg?.stage)) - 1;
            if (idx >= 1 && idx < level.levels.length && !level._editedStages?.[idx + 1]) {
              level.levels[idx] = {
                ...level.levels[idx],
                ...stg,
                provisional: false
              };
            }
          }
          const cur = level.currentStage || 1;
          if (cur >= 2 && !level._editedStages?.[cur] && level.levels[cur - 1]) {
            const activeEntry = level.levels[cur - 1];
            if (Array.isArray(activeEntry.grid) && activeEntry.grid.length > 0) {
              level.grid = activeEntry.grid.slice();
              if (activeScreen === "screen2" && !gridEdited) {
                editGrid = activeEntry.grid.map(r => [...r]);
                renderStampBoard();
                renderDecisionCard();
              }
            }
          }
        }

        syncLevelStageUi();
        syncPendingNextLevelWinUi();
        scheduleSaveSession({ skipUrlSync: true });
        return true;
      })
      .catch(() => {
        if (seq !== nextStagesSeq || currentLevel !== level) return false;
        level.levelsPending = false;
        nextStagesPending = false;
        nextStagesPromise = null;
        syncLevelStageUi();
        syncPendingNextLevelWinUi();
        return false;
      });

    nextStagesPromise = p;
  }

  function selectLevelStage(stageNum, { relaunch = false } = {}) {
    if (!currentLevel) return;
    ensureLevelStages(currentLevel);
    const total = currentLevel.totalLevels || 5;
    const next = Math.max(1, Math.min(total, Math.round(Number(stageNum) || 1)));
    const entry = currentLevel.levels[next - 1];
    currentLevel.currentStage = next;
    if (entry) {
      if (Array.isArray(entry.grid) && entry.grid.length > 0) {
        currentLevel.grid = entry.grid.slice();
        editGrid = entry.grid.map(r => [...r]);
      }
      if (entry.physics) currentLevel.physics = { ...(currentLevel.physics || {}), ...entry.physics };
      if (typeof entry.difficultyScale === "number") currentLevel.difficultyScale = entry.difficultyScale;
      if (entry.verification) currentLevel.verification = entry.verification;
    }
    syncLevelStageUi();
    scheduleSaveSession();
    if (activeScreen === "screen2") {
      renderStampBoard();
      renderDecisionCard();
    }
    if (relaunch) {
      closeCoachDrawer(true);
      launchPlay({ showStart: false, openStage: true });
      toast(`Level ${next} of ${total} · ${entry?.stageTitle || "Ready"}`);
    }
  }

  $("levelStagePills")?.querySelectorAll(".stage-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!currentLevel) return;
      sfxClick();
      selectLevelStage(Number(btn.dataset.stage) || 1, { relaunch: false });
    });
  });

  $("stageMenuLevelPills")?.querySelectorAll(".studio-lvl-pill").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!currentLevel) return;
      sfxClick();
      selectLevelStage(Number(btn.dataset.stage) || 1, { relaunch: true });
    });
  });

  function syncEditedStages({ modeRemixed = false } = {}) {
    if (!currentLevel || !editGrid.length) return;
    const rows = editGrid.map(r => r.join(""));
    currentLevel.grid = rows;
    const gm = currentLevel.gameMode || "quest";
    if (modeRemixed) {
      if (originalLevelMeta && gm === originalLevelMeta.gameMode && originalLevelMeta.physics) {
        currentLevel.physics = { ...originalLevelMeta.physics };
      } else {
        const curPhys = currentLevel.physics || {};
        currentLevel.physics = {
          speed: Number.isFinite(curPhys.speed) ? curPhys.speed : 1,
          drift: Number.isFinite(curPhys.drift) ? curPhys.drift : 1,
          gravity: Number.isFinite(curPhys.gravity) ? curPhys.gravity : 1,
          jumpForce: Number.isFinite(curPhys.jumpForce) ? curPhys.jumpForce : 1,
          fireRate: Number.isFinite(curPhys.fireRate) ? curPhys.fireRate : 1,
          laps: gm === "racer" ? Math.max(2, curPhys.laps || 2) : 1
        };
      }
      currentLevel._editedStages = {};
      currentLevel.levels = buildClientFiveLevels({
        ...currentLevel,
        grid: rows,
        physics: currentLevel.physics
      });
      currentLevel.currentStage = 1;
      const stg1 = currentLevel.levels[0];
      if (stg1) {
        currentLevel.grid = stg1.grid.slice();
        editGrid = stg1.grid.map(r => [...r]);
        currentLevel.physics = { ...stg1.physics };
        currentLevel.difficultyScale = stg1.difficultyScale;
      }
      syncLevelStageUi();
      return;
    }

    ensureLevelStages(currentLevel);
    const cur = Math.max(1, Math.min(currentLevel.totalLevels || 5, Math.round(Number(currentLevel.currentStage) || 1)));
    if (cur === 1) {
      const basePhys = currentLevel.levels?.[0]?.physics || currentLevel.physics;
      const rebuilt = buildClientFiveLevels({
        ...currentLevel,
        grid: rows,
        physics: basePhys
      });
      if (currentLevel._editedStages) {
        for (let s = 2; s <= rebuilt.length; s++) {
          if (currentLevel._editedStages[s] && Array.isArray(currentLevel.levels?.[s - 1]?.grid)) {
            rebuilt[s - 1].grid = currentLevel.levels[s - 1].grid.slice();
          }
        }
      }
      currentLevel.levels = rebuilt;
    } else if (currentLevel.levels[cur - 1]) {
      if (!currentLevel._editedStages) currentLevel._editedStages = {};
      currentLevel._editedStages[cur] = true;
      currentLevel.levels[cur - 1].grid = rows.slice();
    }
  }

  $("hudStage")?.addEventListener("click", () => {
    if (inStageMode) openCoachDrawer();
  });
  $("hudStage")?.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (inStageMode) openCoachDrawer();
    }
  });

  function acceptLevel(level, previewUrl, { skipReview = false, showStart = false, initialStage = null, keepUrlQuery = false } = {}) {
    cancelPendingBuildUi();
    adaptSessionSeq++;
    heroArtSeq++;
    if (level?.source !== "shared") {
      clearStaleShareUrlInAddressBar({ clearQuery: !keepUrlQuery });
    }
    currentLevel = level;
    if (typeof currentLevel.isModifiedByUser !== "boolean") {
      currentLevel.isModifiedByUser = level?.source === "shared";
    }
    ensureLevelStages(currentLevel);
    const targetStage = Math.max(
      1,
      Math.min(
        currentLevel.totalLevels || 5,
        Math.round(Number(initialStage || level.currentStage) || 1)
      )
    );
    currentLevel.currentStage = targetStage;
    originalLevelMeta = {
      gameMode: level.gameMode || "quest",
      physics: level.levels?.[0]?.physics
        ? { ...level.levels[0].physics }
        : level.physics
          ? { ...level.physics }
          : null,
      sprites: level.sprites ? { ...level.sprites } : null
    };
    lastCompletedStats = null;
    uploadedDataUrl = previewUrl || null;
    lastPhotoDataUrl = uploadedDataUrl;
    compactUploadedDataUrl = null;
    restoredBackdropImg = null;
    restoredBackdropKey = "";
    if (uploadedDataUrl) {
      compactImageDataUrlForStorage(uploadedDataUrl, 420).then(compact => {
        if (lastPhotoDataUrl === uploadedDataUrl && compact) {
          compactUploadedDataUrl = compact;
          scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
        }
      });
    }
    if (!previewUrl) lastSketchBlob = null;
    originalGrid = (currentLevel.levels?.[0]?.grid || level.grid).map(r => [...r]);
    if (targetStage > 1) {
      selectLevelStage(targetStage, { relaunch: false });
    } else {
      editGrid = level.grid.map(r => [...r]);
      syncLevelStageUi();
    }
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

    // Kick off background Stage 2-5 generation immediately while the user reviews or plays Stage 1!
    queueBackgroundNextStages(currentLevel);

    if (skipReview) {
      cameFromReview = false;
      goStep(3, { showStart });
    } else {
      goStep(2);
    }
    scheduleSaveSession({ syncAssets: true });
    if (level.note) toast(level.note);
  }

  async function runSketchBuild(file, { overrideMode = null, overridePrompt = null, preserveExistingPhoto = false } = {}) {
    const reqId = ++buildSessionSeq;
    // Item 8: always wait for voice recording to finish first
    if (isRecording) {
      await stopRecording();
      if (reqId !== buildSessionSeq) return;
    }

    const preservedPhotoUrl = preserveExistingPhoto ? lastPhotoDataUrl : null;
    setStatus(T.building);
    $("snapWrapBtn").disabled = true;
    $("ideaOnlyBtn").disabled = true;
    startGeneratingScreen({ hasPhoto: Boolean(file && !preserveExistingPhoto) });

    try {
      let downscaled = null;
      if (file) {
        if (!preserveExistingPhoto) lastSketchBlob = file;
        downscaled = await window.SketchAPI.downscaleImage(file, 1280);
        if (reqId !== buildSessionSeq) return;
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
      if (reqId !== buildSessionSeq) return;
      recordedAudioBlob = null;
      speechProducedText = false;

      finishGeneratingScreen();

      const effectivePreviewUrl = preserveExistingPhoto
        ? preservedPhotoUrl
        : downscaled?.dataUrl || null;

      if (level.decision?.unusablePhoto) {
        showPhotoTip(level, effectivePreviewUrl);
        return;
      }

      // Always land on Screen 2 (Gemini's View) first so judges & players see Gemini's Decision card,
      // Kid-safe gate, Decision 1 confidence, Neon escalation status, and Solver / Sandbox VM proof!
      const directToPlay = false;
      acceptLevel(level, effectivePreviewUrl, {
        skipReview: directToPlay,
        showStart: false
      });
    } catch (err) {
      if (reqId !== buildSessionSeq) return;
      clearGenTimers();
      showScreen("screenCreate");
      toast(err.message || "Could not build game");
    } finally {
      if (reqId === buildSessionSeq) {
        setStatus("");
        $("snapWrapBtn").disabled = false;
        if ($("galleryWrapBtn")) $("galleryWrapBtn").disabled = false;
        $("ideaOnlyBtn").disabled = false;
      }
    }
  }

  $("photoInput").addEventListener("change", e => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (file) runSketchBuild(file);
  });

  $("galleryWrapBtn")?.addEventListener("click", e => {
    if (e.target.tagName === "INPUT") return;
    sfxClick();
    $("galleryInput")?.click();
  });

  $("galleryInput")?.addEventListener("change", e => {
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
      if (levelObj?.id === "crystal-brick-breaker" || /brick[\s-]*breaker|breakout|arkanoid|crystal[\s-]*brick/.test(hintText)) {
        const rowsSpec = [
          ["#F06A7E", "#EAB308", "#EAB308", "#EAB308", "#F06A7E"],
          ["#F2B44B", "#48BF91", "#48BF91", null, "#F2B44B"],
          ["#4EA8DE", "#9B7BF2", "#4EA8DE", "#9B7BF2", "#4EA8DE"]
        ];
        const lipMap = {
          "#F06A7E": "#BE3E55",
          "#EAB308": "#B47B04",
          "#F2B44B": "#C0821E",
          "#48BF91": "#2C8E67",
          "#4EA8DE": "#2B78AC",
          "#9B7BF2": "#6B4BC7"
        };
        let bricksSvg = "";
        for (let r = 0; r < rowsSpec.length; r++) {
          for (let c = 0; c < 5; c++) {
            const col = rowsSpec[r][c];
            if (!col) continue;
            const bx = 15 + c * 26.5;
            const by = 13 + r * 12;
            const lip = lipMap[col] || "#33446E";
            bricksSvg += `<rect x="${bx}" y="${by + 2}" width="23.5" height="8.5" rx="2.4" fill="${lip}"/>`;
            bricksSvg += `<rect x="${bx}" y="${by}" width="23.5" height="8.2" rx="2.4" fill="${col}"/>`;
            bricksSvg += `<rect x="${bx + 2.5}" y="${by + 1.3}" width="18.5" height="2" rx="1" fill="#FFFFFF" opacity="0.38"/>`;
            if (col === "#EAB308") {
              bricksSvg += `<circle cx="${bx + 3}" cy="${by + 4.2}" r="1" fill="#FEF9C3"/><circle cx="${bx + 20.5}" cy="${by + 4.2}" r="1" fill="#FEF9C3"/>`;
            }
          }
        }
        return `
          <svg viewBox="0 0 160 100" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="cbBg${uid}" x1="0" y1="0" x2="0.35" y2="1">
                <stop offset="0%" stop-color="#182038"/>
                <stop offset="100%" stop-color="#243256"/>
              </linearGradient>
            </defs>
            <rect width="160" height="100" fill="url(#cbBg${uid})" rx="8"/>
            <rect x="5" y="6" width="150" height="4" rx="2" fill="#5B7CE6" opacity="0.85"/>
            <rect x="5" y="6" width="4" height="88" rx="2" fill="#33446E"/>
            <rect x="151" y="6" width="4" height="88" rx="2" fill="#33446E"/>
            <circle cx="24" cy="64" r="1.2" fill="#CFE2FF" opacity="0.45"/>
            <circle cx="136" cy="56" r="1.4" fill="#CFE2FF" opacity="0.4"/>
            <circle cx="52" cy="74" r="1" fill="#CFE2FF" opacity="0.35"/>
            ${bricksSvg}
            <circle cx="104" cy="28" r="1.8" fill="#FDE68A"/>
            <circle cx="110" cy="31" r="1.4" fill="#48BF91"/>
            <circle cx="101" cy="33" r="1.3" fill="#FFFFFF" opacity="0.85"/>
            <rect x="33" y="54" width="22" height="10" rx="5" fill="#0284C7"/>
            <rect x="33" y="52.5" width="22" height="9.5" rx="4.8" fill="#38BDF8"/>
            <circle cx="39.5" cy="57.2" r="1.6" fill="#FFFFFF"/>
            <circle cx="44" cy="56.2" r="1.6" fill="#FFFFFF"/>
            <circle cx="48.5" cy="57.6" r="1.6" fill="#FFFFFF"/>
            <rect x="61" y="62" width="3" height="11" rx="1.5" fill="#FDE047"/>
            <rect x="61.8" y="63.5" width="1.4" height="8" rx="0.7" fill="#FFFFFF"/>
            <rect x="96" y="56" width="3" height="11" rx="1.5" fill="#FDE047"/>
            <rect x="96.8" y="57.5" width="1.4" height="8" rx="0.7" fill="#FFFFFF"/>
            <circle cx="96" cy="48" r="2.2" fill="#7DD3FC" opacity="0.22"/>
            <circle cx="91" cy="54" r="3" fill="#7DD3FC" opacity="0.34"/>
            <circle cx="86" cy="60" r="3.8" fill="#7DD3FC" opacity="0.48"/>
            <circle cx="81" cy="66" r="5" fill="#E0F2FE" stroke="#38BDF8" stroke-width="1.6"/>
            <circle cx="79.4" cy="64.3" r="1.7" fill="#FFFFFF"/>
            <rect x="54" y="84.5" width="52" height="8.5" rx="4.2" fill="#435BB5"/>
            <rect x="54" y="82" width="52" height="8.5" rx="4.2" fill="#6C8AE8"/>
            <rect x="61" y="83.5" width="38" height="2.2" rx="1.1" fill="#FFFFFF" opacity="0.48"/>
            <rect x="59.5" y="79" width="5" height="3.5" rx="1" fill="#FEF08A"/>
            <rect x="95.5" y="79" width="5" height="3.5" rx="1" fill="#FEF08A"/>
          </svg>
        `;
      }
      if (/othello|reversi|flip-tactics|flip tactics/.test(hintText)) {
        const gold = new Set(["1,2", "2,2", "2,3", "3,2", "0,0"]);
        const violet = new Set(["3,3", "3,4", "2,4", "1,4"]);
        const legal = [
          [1, 3],
          [3, 5],
          [4, 3]
        ];
        const legalSet = new Set(legal.map(([r, c]) => `${r},${c}`));
        const corners = new Set(["0,0", "0,5", "5,0", "5,5"]);
        let boardCells = "";
        for (let r = 0; r < 6; r++) {
          for (let c = 0; c < 6; c++) {
            const x = 66 + c * 18;
            const y = 20 + r * 17;
            const cx = x + 8.2;
            const cy = y + 7.8;
            const shade = (r + c) % 2 === 0 ? "#28655F" : "#1F514C";
            boardCells += `<rect x="${x}" y="${y}" width="16.4" height="15.6" rx="3" fill="${shade}"/>`;
            const k = `${r},${c}`;
            if (corners.has(k)) {
              boardCells += `<rect x="${x + 1.1}" y="${y + 1.1}" width="14.2" height="13.4" rx="2.3" fill="none" stroke="#F6C445" stroke-width="0.9" stroke-opacity="0.55" stroke-dasharray="3 2"/>`;
            }
            if (gold.has(k)) {
              boardCells += `
                <circle cx="${cx}" cy="${cy + 1.1}" r="6.1" fill="#A16A0B"/>
                <circle cx="${cx}" cy="${cy - 0.2}" r="6.1" fill="url(#otGold${uid})" stroke="#FFF3BA" stroke-width="0.8"/>
                <ellipse cx="${cx - 1.8}" cy="${cy - 2.2}" rx="2.2" ry="1.1" fill="#FFFFFF" opacity="0.55"/>
              `;
            } else if (violet.has(k)) {
              const isFlipping = k === "2,4" || k === "3,4";
              boardCells += `
                <circle cx="${cx}" cy="${cy + 1.1}" r="6.1" fill="#4C2889"/>
                <circle cx="${cx}" cy="${cy - 0.2}" r="6.1" fill="url(#otViolet${uid})" stroke="${isFlipping ? "#FDE68A" : "#E5D4FF"}" stroke-width="${isFlipping ? "1.25" : "0.8"}"/>
                <ellipse cx="${cx - 1.8}" cy="${cy - 2.2}" rx="2.2" ry="1.1" fill="#FFFFFF" opacity="0.42"/>
              `;
            } else if (legalSet.has(k)) {
              const isPrimaryCue = k === "3,5";
              boardCells += `
                <g transform="translate(${cx} ${cy})">
                  <circle class="svg-pulse-ring${isPrimaryCue ? " is-hot" : ""}" cx="0" cy="0" r="5.3" fill="${isPrimaryCue ? "rgba(254, 240, 138, 0.18)" : "none"}" stroke="#FFE074" stroke-width="1.45" stroke-dasharray="2.6 1.8"/>
                  <circle cx="0" cy="0" r="1.7" fill="#FFE074" opacity="${isPrimaryCue ? "0.95" : "0.65"}"/>
                </g>
              `;
            }
          }
        }
        return `
          <svg viewBox="0 0 240 135" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="otBg${uid}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#102928"/>
                <stop offset="55%" stop-color="#1A423F"/>
                <stop offset="100%" stop-color="#132F36"/>
              </linearGradient>
              <linearGradient id="otGold${uid}" x1="0" y1="0" x2="0.2" y2="1">
                <stop offset="0%" stop-color="#FFE47A"/>
                <stop offset="100%" stop-color="#E5A218"/>
              </linearGradient>
              <linearGradient id="otViolet${uid}" x1="0" y1="0" x2="0.2" y2="1">
                <stop offset="0%" stop-color="#B18BF5"/>
                <stop offset="100%" stop-color="#7647CA"/>
              </linearGradient>
            </defs>
            <rect width="240" height="135" fill="url(#otBg${uid})" rx="10"/>
            <ellipse cx="120" cy="72" rx="92" ry="54" fill="#34D399" opacity="0.08"/>
            <!-- Carved 2.5D Board Plinth -->
            <rect x="58" y="18" width="124" height="111" rx="11" fill="#0F2927"/>
            <rect x="58" y="13" width="124" height="111" rx="11" fill="#32736C" stroke="#78C8BF" stroke-width="1.3"/>
            ${boardCells}
            <!-- Cascading Flip-Arrow Visual Cue from Gold (3,2) across Violet (3,3..3,4) to legal ring (3,5) -->
            <path class="svg-flip-arc" d="M 111 74 Q 138 61 163 74" fill="none" stroke="#FDE047" stroke-width="2.1" stroke-linecap="round" stroke-dasharray="4 2.5"/>
            <polygon points="165,75 158.8,70.8 160.2,76.8" fill="#FDE047"/>
            <!-- Compact Score Pill -->
            <g transform="translate(194 42)">
              <rect x="0" y="0" width="34" height="52" rx="9" fill="#0F2625" fill-opacity="0.78" stroke="#5EA9A1" stroke-width="0.9"/>
              <circle cx="11" cy="15" r="4.5" fill="url(#otGold${uid})"/>
              <text x="24" y="18" text-anchor="middle" fill="#FEF3C7" font-family="sans-serif" font-size="8.5" font-weight="800">5</text>
              <line x1="6" y1="26" x2="28" y2="26" stroke="#5EA9A1" stroke-opacity="0.35" stroke-width="0.8"/>
              <circle cx="11" cy="37" r="4.5" fill="url(#otViolet${uid})"/>
              <text x="24" y="40" text-anchor="middle" fill="#E9D5FF" font-family="sans-serif" font-size="8.5" font-weight="800">4</text>
            </g>
          </svg>
        `;
      }
      if (/four-in-a-row|connect|board-vs-ai|board vs ai/.test(hintText)) {
        const discs = [
          [1, 4, "gold"], [2, 4, "sky"], [2, 3, "gold"],
          [3, 4, "sky"], [3, 3, "sky"], [3, 2, "gold"],
          [4, 4, "gold"], [4, 3, "sky"], [4, 2, "sky"], [4, 1, "gold"],
          [5, 4, "sky"], [5, 3, "gold"]
        ];
        const discMap = new Map(discs.map(([c, r, col]) => [`${c},${r}`, col]));
        let cellsSvg = "";
        for (let r = 0; r < 5; r++) {
          for (let c = 0; c < 7; c++) {
            const cx = 66 + c * 18;
            const cy = 34 + r * 18;
            const kind = discMap.get(`${c},${r}`);
            if (kind === "gold") {
              cellsSvg += `<circle cx="${cx}" cy="${cy + 1}" r="6.7" fill="#B47608"/><circle cx="${cx}" cy="${cy}" r="6.7" fill="#F6C445" stroke="#FEF3C7" stroke-width="0.8"/>`;
            } else if (kind === "sky") {
              cellsSvg += `<circle cx="${cx}" cy="${cy + 1}" r="6.7" fill="#0369A1"/><circle cx="${cx}" cy="${cy}" r="6.7" fill="#38BDF8" stroke="#E0F2FE" stroke-width="0.8"/>`;
            } else {
              cellsSvg += `<circle cx="${cx}" cy="${cy}" r="6.7" fill="#171332"/>`;
            }
          }
        }
        return `
          <svg viewBox="0 0 240 135" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="bdBg${uid}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#191536"/>
                <stop offset="100%" stop-color="#31265E"/>
              </linearGradient>
            </defs>
            <rect width="240" height="135" fill="url(#bdBg${uid})" rx="10"/>
            <!-- Hovering drop cue in column 4 -->
            <g transform="translate(120 13)">
              <circle class="svg-pulse-ring is-hot" cx="0" cy="0" r="6.4" fill="#F6C445" stroke="#FEF3C7" stroke-width="1.2"/>
            </g>
            <rect x="51" y="25" width="138" height="99" rx="11" fill="#2E2284"/>
            <rect x="51" y="21" width="138" height="99" rx="11" fill="#4E3EC8" stroke="#9B8AFB" stroke-width="1.4"/>
            ${cellsSvg}
            <line x1="84" y1="88" x2="138" y2="52" stroke="#FDE68A" stroke-width="3" stroke-linecap="round" opacity="0.92"/>
          </svg>
        `;
      }
      const isFlappy = !levelObj || /flappy|dragon/.test(hintText);
      if (/fruit|orchard|catcher/.test(hintText)) {
        return `
          <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="frBg${uid}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#EAF7EE"/>
                <stop offset="100%" stop-color="#FDF6E7"/>
              </linearGradient>
            </defs>
            <rect width="120" height="70" fill="url(#frBg${uid})" rx="6"/>
            <circle cx="20" cy="8" r="18" fill="#8BC49A" opacity="0.45"/>
            <circle cx="60" cy="4" r="22" fill="#74B488" opacity="0.4"/>
            <circle cx="102" cy="8" r="18" fill="#8BC49A" opacity="0.45"/>
            <ellipse cx="60" cy="66" rx="58" ry="10" fill="#B7DEC0"/>
            <circle cx="34" cy="24" r="5.2" fill="#E05A6D"/><circle cx="32.4" cy="22.3" r="1.5" fill="#FFFFFF" opacity="0.7"/>
            <circle cx="64" cy="18" r="5" fill="#F59E0B"/><circle cx="62.5" cy="16.4" r="1.4" fill="#FFFFFF" opacity="0.7"/>
            <polygon points="90,22 92,27 97,27.5 93,31 94.2,36 90,33.2 85.8,36 87,31 83,27.5 88,27" fill="#FBBF24"/>
            <rect x="44" y="49" width="32" height="12" rx="4" fill="#B87A4B"/>
            <rect x="42" y="47" width="36" height="4" rx="2" fill="#D49A6A"/>
          </svg>
        `;
      }
      if (/manor|detective|mystery|clue|noir/.test(hintText)) {
        return `
          <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="mnBg${uid}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="#1A1C2C"/>
                <stop offset="100%" stop-color="#2D2946"/>
              </linearGradient>
            </defs>
            <rect width="120" height="70" fill="url(#mnBg${uid})" rx="6"/>
            <polygon points="32,38 96,14 102,58" fill="#FDE68A" opacity="0.22"/>
            <circle cx="32" cy="38" r="13" fill="#FBBF24" opacity="0.18"/>
            <circle cx="32" cy="38" r="5.5" fill="#C6A876"/>
            <polygon points="74,26 79,32 74,38 69,32" fill="#38BDF8"/>
            <circle cx="88" cy="44" r="4" fill="none" stroke="#F5B52E" stroke-width="2"/>
            <rect x="14" y="12" width="18" height="10" rx="2" fill="#3F3659"/>
            <rect x="14" y="50" width="22" height="9" rx="2" fill="#3F3659"/>
          </svg>
        `;
      }
      if (/sunstone|runner|desert|sandstone/.test(hintText)) {
        return `
          <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="snBg${uid}" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stop-color="#FDE8D7"/>
                <stop offset="100%" stop-color="#F6C8A8"/>
              </linearGradient>
            </defs>
            <rect width="120" height="70" fill="url(#snBg${uid})" rx="6"/>
            <circle cx="92" cy="19" r="9" fill="#F59E0B" opacity="0.85"/>
            <polygon points="48,54 70,26 92,54" fill="#E2A47E" opacity="0.55"/>
            <rect x="0" y="52" width="52" height="18" fill="#C87A56"/>
            <rect x="64" y="48" width="56" height="22" fill="#C87A56"/>
            <rect x="78" y="36" width="10" height="12" rx="2" fill="#9E5234"/>
            <circle cx="58" cy="30" r="4.2" fill="#FBBF24" stroke="#FFFBEB" stroke-width="1.4"/>
            <circle cx="30" cy="42" r="4.8" fill="#29A9DF"/>
            <path d="M24 43 L17 45" stroke="#EF5B78" stroke-width="2.2" stroke-linecap="round"/>
          </svg>
        `;
      }
      if (!isFlappy) {
        const pal = resolveStagePalette(levelObj);
        const bg1 = pal.bg || "#231F3A";
        const bg2 = pal.bg2 || "#38305C";
        const acc = pal.accent || wallColor || "#A78DE6";
        return `
          <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
            <defs>
              <linearGradient id="cuBg${uid}" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stop-color="${bg1}"/>
                <stop offset="100%" stop-color="${bg2}"/>
              </linearGradient>
            </defs>
            <rect width="120" height="70" fill="url(#cuBg${uid})" rx="6"/>
            <rect x="18" y="14" width="22" height="8" rx="2.5" fill="${acc}" opacity="0.9"/>
            <rect x="49" y="14" width="22" height="8" rx="2.5" fill="#38BDF8" opacity="0.9"/>
            <rect x="80" y="14" width="22" height="8" rx="2.5" fill="#F5B52E" opacity="0.9"/>
            <rect x="33" y="26" width="22" height="8" rx="2.5" fill="#EC6D9D" opacity="0.85"/>
            <rect x="64" y="26" width="22" height="8" rx="2.5" fill="${acc}" opacity="0.78"/>
            <circle cx="62" cy="43" r="4.5" fill="#FFFFFF"/>
            <rect x="42" y="55" width="36" height="6" rx="3" fill="${acc}"/>
          </svg>
        `;
      }
      // Flappy / Custom Arcade preview: pastel sky, candy towers, golden Star Ring & right-facing winged Candy Dragon
      return `
        <svg viewBox="0 0 120 70" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="flSky${uid}" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#FFF4FA"/>
              <stop offset="100%" stop-color="#FFE8D6"/>
            </linearGradient>
            <linearGradient id="drBody${uid}" x1="0" y1="0" x2="0.2" y2="1">
              <stop offset="0%" stop-color="#FF8EC0"/>
              <stop offset="100%" stop-color="#E64988"/>
            </linearGradient>
            <linearGradient id="drWing${uid}" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="#99F6E4"/>
              <stop offset="100%" stop-color="#2DD4BF"/>
            </linearGradient>
          </defs>
          <rect width="120" height="70" fill="url(#flSky${uid})" rx="6"/>
          <ellipse cx="26" cy="14" rx="13" ry="5" fill="#FFFFFF" opacity="0.88"/>
          <ellipse cx="90" cy="12" rx="15" ry="5.5" fill="#FFFFFF" opacity="0.88"/>
          <rect x="48" y="0" width="12" height="21" rx="3" fill="#EC7EA9"/>
          <rect x="50" y="0" width="3" height="20" rx="1" fill="#FFD1E4" opacity="0.55"/>
          <rect x="46" y="17" width="16" height="5" rx="2" fill="#D45B8C"/>
          <rect x="48" y="48" width="12" height="22" rx="3" fill="#EC7EA9"/>
          <rect x="50" y="49" width="3" height="20" rx="1" fill="#FFD1E4" opacity="0.55"/>
          <rect x="46" y="46" width="16" height="5" rx="2" fill="#D45B8C"/>
          <rect x="88" y="0" width="12" height="29" rx="3" fill="#F29B59"/>
          <rect x="90" y="0" width="3" height="28" rx="1" fill="#FFE2C8" opacity="0.55"/>
          <rect x="86" y="25" width="16" height="5" rx="2" fill="#DC7A38"/>
          <rect x="88" y="54" width="12" height="16" rx="3" fill="#F29B59"/>
          <rect x="86" y="52" width="16" height="5" rx="2" fill="#DC7A38"/>
          <ellipse cx="71" cy="35" rx="5.6" ry="8" fill="none" stroke="#F59E0B" stroke-width="2.4"/>
          <ellipse cx="71" cy="35" rx="5.6" ry="8" fill="none" stroke="#FEF08A" stroke-width="0.95"/>
          <polygon points="71,31.2 72.1,33.7 74.8,34 72.7,35.8 73.3,38.5 71,37 68.7,38.5 69.3,35.8 67.2,34 69.9,33.7" fill="#FBBF24"/>
          <polygon points="94,39 97.6,42.8 94,46.6 90.4,42.8" fill="#38BDF8"/>
          <ellipse cx="25" cy="46.5" rx="9" ry="2.2" fill="#D45B8C" opacity="0.18"/>
          <path d="M18.2 39.2 C14.2 40.6 11.2 38.2 11.5 34.4 C11.8 31.8 14.3 31.6 14.9 33.5" fill="none" stroke="#E64988" stroke-width="2.8" stroke-linecap="round"/>
          <polygon points="10.4,32.2 13.6,31.1 12.3,34.8" fill="#2DD4BF"/>
          <path d="M23.5 33.2 C21.8 27.6 18.2 24.4 16.4 25.8 C17.2 28.6 18.8 31.2 21.2 33.2 Z" fill="#14B8A6" opacity="0.85"/>
          <polygon points="19.2,34.4 20.4,31.8 21.8,33.8" fill="#FBBF24"/>
          <polygon points="21.8,33.4 23.1,30.9 24.4,33.1" fill="#FBBF24"/>
          <ellipse cx="24.2" cy="37.6" rx="7.2" ry="5.8" fill="url(#drBody${uid})" stroke="#BE326D" stroke-width="0.85"/>
          <ellipse cx="26.2" cy="39.2" rx="4.3" ry="3.1" fill="#FFF0F6"/>
          <ellipse cx="22.8" cy="43.1" rx="1.9" ry="1.1" fill="#D93879"/>
          <ellipse cx="27.4" cy="42.9" rx="1.8" ry="1.1" fill="#D93879"/>
          <path d="M23.8 35.4 C20.6 28.6 15.6 25.4 13.4 27.2 C14.9 30.2 16.8 32.8 19.6 34.4 C17.8 35.1 17.3 36.4 19.5 36.8 Z" fill="url(#drWing${uid})" stroke="#0D9488" stroke-width="0.85" stroke-linejoin="round"/>
          <polygon points="27.0,30.2 25.3,25.2 28.9,28.8" fill="#F59E0B" stroke="#B45309" stroke-width="0.55"/>
          <polygon points="29.3,29.8 28.5,24.8 31.4,28.8" fill="#FDE047" stroke="#B45309" stroke-width="0.55"/>
          <circle cx="30.2" cy="33.2" r="4.7" fill="url(#drBody${uid})" stroke="#BE326D" stroke-width="0.8"/>
          <ellipse cx="33.8" cy="34.4" rx="3.4" ry="2.5" fill="#FF8EC0" stroke="#BE326D" stroke-width="0.75"/>
          <circle cx="35.6" cy="33.6" r="0.55" fill="#831843"/>
          <ellipse cx="31.2" cy="35.4" rx="1.35" ry="0.85" fill="#FDA4AF"/>
          <path d="M31.9 35.4 Q33.8 36.9 35.6 35.3" fill="none" stroke="#831843" stroke-width="0.95" stroke-linecap="round"/>
          <circle cx="31.9" cy="32.2" r="1.75" fill="#FFFFFF"/>
          <circle cx="32.4" cy="32.2" r="1.05" fill="#2A1237"/>
          <circle cx="32.7" cy="31.7" r="0.42" fill="#FFFFFF"/>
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

    const expandAll = showingAllTemplates || activeTemplateFilter !== "all";
    gridEl.classList.toggle("show-all", expandAll);
    if (filtersEl) filtersEl.hidden = !expandAll;
    if (moreBtn) {
      const totalCount = samples.length;
      moreBtn.hidden = totalCount <= FEATURED_SAMPLE_IDS.length && !showingAllTemplates;
      moreBtn.textContent = showingAllTemplates
        ? "Show Less"
        : totalCount > FEATURED_SAMPLE_IDS.length
          ? `View All (${totalCount}) →`
          : "View All →";
    }

    gridEl.querySelectorAll(".sample-card").forEach(card => {
      if (activeTemplateFilter === "all") {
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
    activeTemplateFilter = "all";
    $("templateFilters")?.querySelectorAll(".filter-pill").forEach(p => {
      p.classList.toggle("active", p.dataset.filter === "all");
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

  function cloneSampleLevel(s) {
    return {
      ...s,
      grid: Array.isArray(s.grid) ? [...s.grid] : [],
      levels: Array.isArray(s.levels)
        ? s.levels.map(st => ({
            ...st,
            grid: Array.isArray(st.grid) ? [...st.grid] : [],
            physics: st.physics ? { ...st.physics } : null
          }))
        : undefined,
      physics: s.physics ? { ...s.physics } : null,
      sprites: s.sprites ? { ...s.sprites } : null,
      palette: s.palette ? { ...s.palette } : null,
      customGame: s.customGame ? { ...s.customGame } : null,
      verification: s.verification
        ? { ...s.verification, checks: Array.isArray(s.verification.checks) ? [...s.verification.checks] : [] }
        : null,
      decision: s.decision ? { ...s.decision } : null,
      isModifiedByUser: false,
      source: "sample",
      buildMs: 0,
      fixes: []
    };
  }

  async function loadSamples() {
    try {
      samples = await window.SketchAPI.fetchSamples();
    } catch {
      samples = [];
    }

    // Order the 8 featured worlds first
    const ordered = [
      ...FEATURED_SAMPLE_IDS.map(id => samples.find(s => s.id === id)).filter(Boolean),
      ...samples.filter(s => !FEATURED_SAMPLE_IDS.includes(s.id))
    ];

    const gridEl = $("sampleGrid");
    gridEl.innerHTML = "";
    const rec = loadLocalRecords();
    const genreLabels = {
      racing: "Racing",
      platformer: "Platformer",
      arcade: "Arcade",
      maze: "Maze"
    };
    const playBadgeSvg = `<span class="sample-play-chip" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="currentColor"><polygon points="6 4 20 12 6 20 6 4"/></svg></span>`;
    ordered.forEach((s, idx) => {
      const style = TEMPLATE_STYLE[s.id] || { tint: "tint-lav", wall: "#9266CC", cat: "maze" };
      const cat = style.cat || "maze";
      const genreText = genreLabels[cat] || "Maze";
      const best = rec.bests[computeLevelKey(s)];
      const bestHtml = best && typeof best.bestTime === "number"
        ? `<span class="sample-best-tag">Best ${escapeHtml(formatShortTime(best.bestTime))}</span>`
        : "";
      const subtitle = style.subtitle || T.modeLabels[s.gameMode] || s.gameMode;
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `sample-card ${style.tint} ${idx >= FEATURED_SAMPLE_IDS.length ? "sample-extra" : ""}`;
      btn.dataset.testid = "sample-card";
      btn.dataset.sampleId = s.id || s.gameMode || "sample";
      btn.dataset.sampleMode = s.gameMode || "quest";
      btn.dataset.category = cat;
      const thumbHtml = style.thumb
        ? `<div class="sample-thumb"><img src="${escapeHtml(style.thumb)}" alt="${escapeHtml(s.title || s.name)}" decoding="sync" />${bestHtml}${playBadgeSvg}</div>`
        : `<div class="sample-thumb">${buildSampleMiniSvg(s.grid, style.wall, s.gameMode, s)}${bestHtml}${playBadgeSvg}</div>`;
      btn.innerHTML = `
        ${thumbHtml}
        <div class="sample-card-foot">
          <div class="sample-card-copy">
            <div class="sample-name">${escapeHtml(s.name)}</div>
            <div class="sample-mode-tag">${escapeHtml(subtitle)}</div>
          </div>
          <span class="sample-genre-pill genre-${escapeHtml(cat)}">${escapeHtml(genreText)}</span>
        </div>
      `;
      const img = btn.querySelector(".sample-thumb img");
      if (img) {
        img.addEventListener("error", () => {
          const wrap = btn.querySelector(".sample-thumb");
          if (wrap) {
            wrap.innerHTML = `${buildSampleMiniSvg(s.grid, style.wall, s.gameMode, s)}${bestHtml}${playBadgeSvg}`;
          }
        }, { once: true });
      }
      btn.addEventListener("click", () => {
        sfxClick();
        acceptLevel(cloneSampleLevel(s), null);
      });
      gridEl.appendChild(btn);
    });
    applyTemplateVisibility();
  }

  // Review Screen (Screen 2): Game-First Level Overview & Editor
  function renderStampDock() {
    const dock = $("stampDock");
    if (!dock) return;
    dock.innerHTML = "";
    TOOLS.forEach(t => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `stamp-tool ${activeTool === t.sym ? "active" : ""}`;
      btn.innerHTML = `<span class="tool-swatch ${t.swatch}" aria-hidden="true"></span><span>${t.label}</span>`;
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
        toast(`${label} is protected — select ${label} tool to move it`);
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
      if (currentLevel) {
        currentLevel.isModifiedByUser = true;
        syncEditedStages({ modeRemixed: false });
      }
      renderStampBoard();
      scheduleSaveSession();
    }
  }

  function renderStampBoard() {
    const board = $("stampBoard");
    if (!board || !editGrid.length) return;
    const rows = editGrid.length;
    const cols = editGrid[0]?.length || 1;
    $("stampBoardWrap")?.style.setProperty("--grid-aspect", (cols / rows).toFixed(3));
    board.style.gridTemplateColumns = `repeat(${cols}, minmax(0, 1fr))`;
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
        else if (sym === "F") cell.innerHTML = '<span class="t-goal">F</span>';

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

  const SAMPLE_MICRO_TAGLINES = {
    "othello-tactics-ai": "Outsmart AI with chain-flipping disc tactics.",
    "four-in-a-row-ai": "Drop golden tokens and connect four vs AI.",
    "crystal-brick-breaker": "Shatter 3D crystal vaults and catch power-ups.",
    "flappy-dragon": "Thread candy towers and golden star rings.",
    "fruit-catcher": "Catch orchard fruit and dodge spiky cones.",
    "manor-detective": "Sweep your lantern to uncover eight clues.",
    "sunstone-runner": "Double-jump canyon boulders for fifteen sunstones.",
    "turbo-drift": "Drift tight hairpins and boost past rivals.",
    "sky-jumper": "Double-jump sky ledges and stomp patrol foes.",
    "star-blaster": "Blast alien waves to unlock the warp gate.",
    "sunlit-courtyard": "Weave through hedges and grab golden coins.",
    "pearl-reef": "Collect every reef pearl to unlock exit.",
    "space-tag": "Outsmart pursuing chasers across looped corridors.",
    "dino-dash": "Sprint the labyrinth and grab +3s boosts."
  };

  const SAMPLE_MICRO_TWISTS = {
    "othello-tactics-ai": { icon: "lock", label: "Corners locked · Anchor edges" },
    "four-in-a-row-ai": { icon: "ai", label: "Tactical AI · Scales Lv 1–5" },
    "crystal-brick-breaker": { icon: "bolt", label: "Multi-ball & laser paddle drops" },
    "flappy-dragon": { icon: "star", label: "Golden star rings · +2 bonus" },
    "fruit-catcher": { icon: "star", label: "Golden apples trigger frenzy" },
    "manor-detective": { icon: "eye", label: "Lantern beam reveals hidden clues" },
    "sunstone-runner": { icon: "bolt", label: "Double-jump chains boost speed" },
    "turbo-drift": { icon: "bolt", label: "3 laps · Nitro apex shortcuts" },
    "sky-jumper": { icon: "star", label: "Air-stomp foes for high bounce" },
    "star-blaster": { icon: "bolt", label: "Twin-wave arena · Combo shield" },
    "sunlit-courtyard": { icon: "star", label: "Side alcoves hide bonus coins" },
    "pearl-reef": { icon: "lock", label: "All pearls required to open gate" },
    "space-tag": { icon: "bolt", label: "Looped lanes outflank chasers" },
    "dino-dash": { icon: "clock", label: "Each pickup adds +3s to clock" }
  };

  const TWIST_BADGE_ICONS = {
    lock: '<svg class="twist-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2.5"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>',
    ai: '<svg class="twist-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="5" width="14" height="14" rx="3"/><circle cx="9.5" cy="10.5" r="1.3" fill="currentColor"/><circle cx="14.5" cy="10.5" r="1.3" fill="currentColor"/><path d="M9 15h6"/></svg>',
    bolt: '<svg class="twist-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="13 2 4 14 11 14 10 22 20 10 13 10 13 2"/></svg>',
    star: '<svg class="twist-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="12 2.5 14.9 8.4 21.4 9.3 16.7 13.9 17.8 20.4 12 17.3 6.2 20.4 7.3 13.9 2.6 9.3 9.1 8.4 12 2.5"/></svg>',
    eye: '<svg class="twist-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.6-6 10-6 10 6 10 6-3.6 6-10 6-10-6-10-6z"/><circle cx="12" cy="12" r="2.8"/></svg>',
    clock: '<svg class="twist-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15.5 14"/></svg>'
  };

  function formatCompactTagline(level) {
    if (level?.id && SAMPLE_MICRO_TAGLINES[level.id]) {
      return SAMPLE_MICRO_TAGLINES[level.id];
    }
    const raw = stripEmojis(level?.story || "").trim();
    if (!raw) return "";
    const firstSentence = raw.split(/(?<=[.!?])\s+/)[0] || raw;
    const firstClause = firstSentence.split(/\s*[—–;]\s*/)[0] || firstSentence;
    const words = firstClause.split(/\s+/).filter(Boolean);
    if (words.length <= 9) return firstClause;
    const trimmed = words.slice(0, 8).join(" ").replace(/[,:;]+$/, "");
    return `${trimmed}.`;
  }

  function formatCompactTwistBadge(level) {
    const fullTwist = stripEmojis(level?.twist || "").trim();
    if (level?.id && SAMPLE_MICRO_TWISTS[level.id]) {
      const preset = SAMPLE_MICRO_TWISTS[level.id];
      return {
        iconSvg: TWIST_BADGE_ICONS[preset.icon] || TWIST_BADGE_ICONS.star,
        label: preset.label,
        full: fullTwist || preset.label
      };
    }
    if (!fullTwist) return null;
    const lower = fullTwist.toLowerCase();
    let iconKey = "star";
    if (/corner|lock|sanctuary|gate|key|seal/.test(lower)) iconKey = "lock";
    else if (/\bai\b|bot|opponent|smart/.test(lower)) iconKey = "ai";
    else if (/time|clock|second|countdown/.test(lower)) iconKey = "clock";
    else if (/lantern|dark|light|clue|shadow/.test(lower)) iconKey = "eye";
    else if (/wind|boost|speed|laser|gravity|multi|flip|dash|wave/.test(lower)) iconKey = "bolt";

    if (/corner.*sanctuar|never\s+be\s+flipped/.test(lower)) {
      return { iconSvg: TWIST_BADGE_ICONS.lock, label: "Corners locked · Anchor edges", full: fullTwist };
    }
    const clause = fullTwist
      .replace(/^twist:\s*/i, "")
      .split(/\s*[—–.;!]\s*/)[0]
      .trim();
    const words = clause.split(/\s+/).filter(Boolean);
    const shortLabel = words.length <= 6 ? clause : `${words.slice(0, 5).join(" ").replace(/[,:]+$/, "")}…`;
    return {
      iconSvg: TWIST_BADGE_ICONS[iconKey] || TWIST_BADGE_ICONS.star,
      label: shortLabel,
      full: fullTwist
    };
  }

  function renderVisualControlsHtml(level) {
    const pointerSvg = '<svg class="ctrl-ic" width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l7.2 16.5 2.4-6.3 6.4-2.4L4 4z"/><path d="M14 14l5 5"/></svg>';
    const hintText = `${level?.id || ""} ${level?.title || ""} ${level?.customGame?.genreLabel || ""} ${level?.customGame?.controlsHint || ""}`.toLowerCase();
    if (/othello|reversi|flip/.test(hintText)) {
      return `<span class="ctrl-group">${pointerSvg}<span>Click / tap ring</span></span><span class="ctrl-dot" aria-hidden="true">·</span><span class="ctrl-group"><kbd>WASD</kbd><kbd>Arrows</kbd><span>+</span><kbd>Space</kbd></span>`;
    }
    if (/four-in-a-row|connect/.test(hintText)) {
      return `<span class="ctrl-group">${pointerSvg}<span>Click / tap column</span></span><span class="ctrl-dot" aria-hidden="true">·</span><span class="ctrl-group"><kbd>◀ ▶</kbd><kbd>A D</kbd><span>+</span><kbd>Space</kbd></span>`;
    }
    if (/brick[\s-]*breaker|breakout|fruit|catcher|paddle/.test(hintText)) {
      return `<span class="ctrl-group">${pointerSvg}<span>Drag / tap</span></span><span class="ctrl-dot" aria-hidden="true">·</span><span class="ctrl-group"><kbd>◀ ▶</kbd><kbd>A D</kbd><span>+</span><kbd>Space</kbd></span>`;
    }
    if (/flappy|runner|sunstone/.test(hintText)) {
      return `<span class="ctrl-group">${pointerSvg}<span>Tap / click</span></span><span class="ctrl-dot" aria-hidden="true">·</span><span class="ctrl-group"><kbd>Space</kbd><kbd>▲</kbd><span>Jump / Flap</span></span>`;
    }
    const raw = stripEmojis(level?.customGame?.controlsHint || "").trim();
    if (!raw) {
      return `<span class="ctrl-group">${pointerSvg}<span>Tap / click</span></span><span class="ctrl-dot" aria-hidden="true">·</span><span class="ctrl-group"><kbd>WASD</kbd><kbd>Arrows</kbd><span>+</span><kbd>Space</kbd></span>`;
    }
    const compact = raw.length > 68 ? `${raw.slice(0, 66).trim()}…` : raw;
    const formatted = escapeHtml(compact)
      .replace(/\b(WASD|Arrows|Arrow keys|Space|Enter|Click|Tap|Drag)\b/gi, m => `<kbd>${m}</kbd>`);
    return `<span class="ctrl-group">${pointerSvg}<span>${formatted}</span></span>`;
  }

  function renderDecisionCard() {
    const safeBadge = $("decisionSafeBadge");
    const kidSafeNote = $("kidSafeNote");
    const isBlocked = currentLevel.decision?.kidSafe === false;
    if (safeBadge) {
      safeBadge.textContent = isBlocked ? "⚠ Safety filter" : "✓ Kid-safe";
      safeBadge.classList.toggle("is-blocked", isBlocked);
    }
    if (kidSafeNote) {
      if (isBlocked) {
        kidSafeNote.textContent =
          stripEmojis(currentLevel.note) ||
          "Adjusted to keep content kid-friendly.";
        kidSafeNote.hidden = false;
      } else {
        kidSafeNote.hidden = true;
        kidSafeNote.textContent = "";
      }
    }

    const reviewStoryEl = $("reviewStoryText");
    if (reviewStoryEl) {
      const fullStory = stripEmojis(currentLevel.story || "").trim();
      const tagline = fullStory || formatCompactTagline(currentLevel);
      reviewStoryEl.textContent = tagline;
      reviewStoryEl.title = fullStory || tagline;
      reviewStoryEl.hidden = !tagline;
    }

    const chips = $("geminiMetaChips");
    chips.innerHTML = "";
    const gm = currentLevel.gameMode || "quest";
    const modeName = T.modeLabels[gm] || gm;
    const realModel = currentLevel.decision?.modelUsed || currentLevel.model || "";
    const isRealGeminiModel = Boolean(realModel && !/^sample/i.test(realModel));
    const isEscalated = Boolean(currentLevel.decision?.escalated || /neon/i.test(realModel));

    if (currentLevel.decision) {
      const engine = T.modeLabels[currentLevel.decision.bestEngine] || currentLevel.decision.bestEngine || modeName;
      const ranDecision1 = currentLevel.decision.source === "gemini-decision-1";
      if (!ranDecision1) {
        chips.innerHTML += `<span class="info-chip decision">Engine: ${engine}${currentLevel.decision.modeOverride ? " (Picked)" : ""}</span>`;
      } else if (currentLevel.decision.modeOverride) {
        const routerNote = currentLevel.decision.routerBestEngine
          ? ` (Decision 1 suggested ${T.modeLabels[currentLevel.decision.routerBestEngine] || currentLevel.decision.routerBestEngine})`
          : "";
        chips.innerHTML += `<span class="info-chip decision" title="Explicit mode selected${routerNote}">Decision 1 · ${engine} (Picked)</span>`;
      } else {
        const pct = Math.round((currentLevel.decision.confidence || 0.5) * 100);
        chips.innerHTML += `<span class="info-chip decision" title="Calibrated routing via gemini-decision-1 (auto-escalates to Gemini 4 Neon below 78% confidence or high sketch complexity)">Decision 1: ${engine} · ${pct}% sure</span>`;
      }
      if (isEscalated) {
        chips.innerHTML += `<span class="info-chip neon">⚡ Escalated to Gemini 4 Neon</span>`;
      }
    } else {
      chips.innerHTML += `<span class="info-chip decision">Engine: ${modeName}</span>`;
      if (isEscalated) {
        chips.innerHTML += `<span class="info-chip neon">⚡ Escalated to Gemini 4 Neon</span>`;
      }
    }

    if (isRealGeminiModel) {
      const secPart = currentLevel.buildMs ? ` · ${(currentLevel.buildMs / 1000).toFixed(1)}s` : "";
      const escHint = !isEscalated && currentLevel.decision?.source === "gemini-decision-1" ? " (Neon <78%)" : "";
      chips.innerHTML += `<span class="info-chip speed">Built by ${realModel}${secPart}${escHint}</span>`;
    } else if (currentLevel.buildMs) {
      const sec = (currentLevel.buildMs / 1000).toFixed(1);
      chips.innerHTML += `<span class="info-chip speed">${sec}s</span>`;
    }
    if (gm === "custom" && currentLevel.customGame?.genreLabel) {
      chips.innerHTML += `<span class="info-chip decision">${stripEmojis(currentLevel.customGame.genreLabel)}</span>`;
    }
    const verChecks = Array.isArray(currentLevel.verification?.checks)
      ? currentLevel.verification.checks
      : [];
    const wasSelfHealed = Boolean(
      currentLevel.decision?.selfHealed ||
      verChecks.some(c => /self-heal/i.test(String(c)))
    );
    if (wasSelfHealed) {
      chips.innerHTML += `<span class="info-chip healed">✓ Self-healed code</span>`;
    }
    (currentLevel.fixes || []).forEach(f => {
      chips.innerHTML += `<span class="info-chip">${stripEmojis(f)}</span>`;
    });

    const twistEl = $("decisionTwist");
    if (twistEl) {
      const twistInfo = formatCompactTwistBadge(currentLevel);
      if (twistInfo) {
        twistEl.innerHTML = `${twistInfo.iconSvg}<span>${escapeHtml(twistInfo.full || twistInfo.label)}</span>`;
        twistEl.title = twistInfo.full;
        twistEl.hidden = false;
      } else {
        twistEl.hidden = true;
        twistEl.innerHTML = "";
        twistEl.removeAttribute("title");
      }
    }

    const summaryEl = $("techProofSummaryText");
    const safeSummaryEl = $("proofSafeSummaryText");
    const safePillEl = $("proofSafePill");
    const safeShort = isBlocked ? "Safety-filtered" : "Kid-safe";
    if (safeSummaryEl) safeSummaryEl.textContent = safeShort;
    if (safePillEl) safePillEl.classList.toggle("is-blocked", isBlocked);
    const solverTextEl = $("solverBadgeText");
    const solverBanner = $("solverBadge");
    if (gm === "custom") {
      const vmMatch = verChecks.map(String).join(" ").match(/(\d+)-frame sandbox/i);
      const customChecks = verChecks.length
        ? verChecks
        : ["Sandboxed iframe", "Syntax validated", "50k-loop guard", "60fps check"];
      const customBadgeText = vmMatch
        ? `Sandbox verified · ${vmMatch[1]}-frame VM & loop guard`
        : "Sandbox verified · 50k-loop guard & 60fps check";
      if (solverTextEl) solverTextEl.textContent = customBadgeText;
      if (solverBanner) solverBanner.title = customChecks.join(" · ");
      if (summaryEl) summaryEl.textContent = "60fps Sandbox verified";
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
      ? "Path check: click Play to auto-repair"
      : pathLen > 0
        ? `Solver verified · ${pathLen}-step path · ${wallsLabel}`
        : `Solver verified · ${wallsLabel}`;
    if (solverTextEl) solverTextEl.textContent = badgeText;
    if (solverBanner) {
      solverBanner.title = Array.isArray(ver.checks) && ver.checks.length
        ? ver.checks.join(" · ")
        : badgeText;
    }
    if (summaryEl) {
      summaryEl.textContent =
        ver.solvable === false
          ? "Auto-repair ready"
          : pathLen > 0
            ? `Solver verified · ${pathLen}-step path`
            : "Solver verified";
    }
  }

  function renderStampView() {
    const gm = currentLevel.gameMode || "quest";
    const cleanTitle = stripEmojis(currentLevel.title || "Your Game");
    if ($("reviewGameTitle")) {
      $("reviewGameTitle").textContent = cleanTitle;
    }
    const modeLabel =
      gm === "custom"
        ? stripEmojis(currentLevel.customGame?.genreLabel || "Custom Game")
        : T.modeLabels[gm] || gm;
    $("editTitlePreview").textContent = `${modeLabel} · ${currentLevel.totalLevels || 5} Stages`;

    const box = $("stampPhotoBox");
    const previewCard = $("sketchPreviewCard");
    const underlayBar = $("underlayBar");
    const underlayImg = $("stampUnderlayImg");
    const stampBoard = $("stampBoard");

    if (uploadedDataUrl) {
      if (previewCard) {
        previewCard.hidden = false;
        previewCard.classList.remove("no-photo");
      }
      box.innerHTML = `<img src="${uploadedDataUrl}" alt="Uploaded sketch" />`;
      if (underlayBar && underlayImg) {
        const op = Number($("underlayRange")?.value ?? 20);
        underlayBar.hidden = gm === "custom";
        underlayImg.src = uploadedDataUrl;
        underlayImg.hidden = false;
        underlayImg.style.opacity = String(op / 100);
        stampBoard?.classList.toggle("has-underlay", op > 0);
      }
    } else {
      if (previewCard) {
        previewCard.hidden = true;
        previewCard.classList.add("no-photo");
      }
      if (underlayBar && underlayImg) {
        underlayBar.hidden = true;
        underlayImg.hidden = true;
      }
      stampBoard?.classList.remove("has-underlay");
    }

    renderDecisionCard();

    if ($("sketchNotesText")) {
      $("sketchNotesText").textContent = stripEmojis(currentLevel.sketchNotes || "");
    }

    renderStampDock();
    renderStampBoard();
    syncRemixChips();
    syncCharacterStyleUi();
  }

  function syncRemixChips() {
    const gm = currentLevel?.gameMode || "quest";
    const isCustom = gm === "custom";
    const isBoardAi =
      isCustom &&
      /four-in-a-row|othello|reversi|flip-tactics|flip tactics|connect|board vs ai|board-vs-ai|strategy board/i.test(
        `${currentLevel?.id || ""} ${currentLevel?.title || ""} ${currentLevel?.customGame?.genreLabel || ""}`
      );
    const isMazeFamily = gm === "quest" || gm === "treasure" || gm === "chase" || gm === "rush";
    $("remixChips")?.querySelectorAll(".remix-chip").forEach(btn => {
      const target = btn.dataset.remix;
      const isActive =
        (target === "board-ai" && isBoardAi) ||
        (target === "custom" && isCustom && !isBoardAi) ||
        (target !== "custom" && target !== "board-ai" && (target === gm || (target === "quest" && isMazeFamily)));
      btn.classList.toggle("active", isActive);
    });

    const mazeVarBar = $("mazeVariantBar");
    if (mazeVarBar) {
      mazeVarBar.hidden = !isMazeFamily;
      if (isMazeFamily) {
        mazeVarBar.querySelectorAll("[data-maze-mode]").forEach(b => {
          b.classList.toggle("active", b.dataset.mazeMode === gm);
        });
      }
    }

    const customBanner = $("customModeBanner");
    if (customBanner) {
      customBanner.hidden = !isCustom;
      if (isCustom && currentLevel) {
        const genreEl = $("customModeGenre");
        const cueTagEl = $("customModeCueTag");
        const storyEl = $("customModeStory");
        const ctrlEl = $("customModeControls");
        const visEl = $("customVisualPreview");
        const hintStr = `${currentLevel.id || ""} ${currentLevel.title || ""} ${currentLevel.customGame?.genreLabel || ""}`.toLowerCase();
        if (genreEl) {
          genreEl.textContent = stripEmojis(currentLevel.customGame?.genreLabel || "Custom Game");
        }
        if (cueTagEl) {
          cueTagEl.textContent = /othello|reversi/.test(hintStr)
            ? "6×6 vs AI"
            : /four-in-a-row|connect/.test(hintStr)
              ? "7×6 vs AI"
              : `Lv ${currentLevel.currentStage || 1} · 60fps`;
        }
        if (storyEl) {
          storyEl.hidden = true;
          storyEl.textContent = "";
        }
        if (ctrlEl) {
          ctrlEl.innerHTML = renderVisualControlsHtml(currentLevel);
        }
        if (visEl) {
          const st = TEMPLATE_STYLE[currentLevel.id] || { wall: "#7D4CE0" };
          visEl.innerHTML = buildSampleMiniSvg(editGrid.map(r => r.join("")), st.wall, "custom", currentLevel);
        }
      }
    }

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
    if (previewCard) previewCard.hidden = !uploadedDataUrl;
    if (editorHeading) {
      editorHeading.textContent = isCustom ? "Interactive Preview" : "Level Layout";
    }
    if (editorSub) {
      editorSub.hidden = isCustom;
      editorSub.textContent = isCustom ? "" : "Click or drag · P & F locked";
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

      if (targetMode === "board-ai") {
        unlockSticker("remixer");
        const nextSampleId = currentLevel?.id === "four-in-a-row-ai" ? "othello-tactics-ai" : "four-in-a-row-ai";
        const boardSample = samples.find(s => s.id === nextSampleId) || samples.find(s => s.id === "four-in-a-row-ai");
        if (boardSample && !lastSketchBlob && !uploadedDataUrl) {
          acceptLevel(cloneSampleLevel(boardSample), null);
          toast(`Loaded ${boardSample.title || "Board vs AI"}!`);
          return;
        }
        const usedSynthetic = !lastSketchBlob;
        const sketchBlob = lastSketchBlob || (await renderGridAsSketchBlob(editGrid));
        const ideaTxt = $("ideaInput")?.value?.trim() || "";
        const wantsOthello = /\b(othello|reversi|flip\s*tactics)\b/i.test(`${ideaTxt} ${currentLevel.title || ""}`);
        const boardPrompt = wantsOthello
          ? `Turn this sketch (${currentLevel.title || "game world"}) into a strategic 6x6 Othello Reversi disc-flipping board game vs a smart AI opponent`
          : `Turn this sketch (${currentLevel.title || "game world"}) into a strategic Four-in-a-Row board game vs a smart AI opponent`;
        await runSketchBuild(sketchBlob, {
          overrideMode: "custom",
          overridePrompt: boardPrompt,
          preserveExistingPhoto: usedSynthetic
        });
        return;
      }

      if (targetMode === "custom") {
        if (currentLevel.customGame?.code) {
          currentLevel.gameMode = "custom";
          if (originalLevelMeta?.gameMode === "custom") {
            if (originalLevelMeta.physics) currentLevel.physics = { ...originalLevelMeta.physics };
            if (originalLevelMeta.sprites) currentLevel.sprites = { ...originalLevelMeta.sprites };
          }
          $("editModeSelect").value = "custom";
          modeChanged = false;
          currentLevel.isModifiedByUser =
            Boolean(currentLevel.coachTag) ||
            originalLevelMeta?.gameMode !== "custom" ||
            editGrid.map(r => r.join("")).join("\n") !== originalGrid.map(r => r.join("")).join("\n");
          syncEditedStages({ modeRemixed: true });
          syncRemixChips();
          renderDecisionCard();
          scheduleSaveSession();
          toast("Switched back to your Custom Arcade game!");
          return;
        }
        unlockSticker("remixer");
        const usedSynthetic = !lastSketchBlob;
        const sketchBlob = lastSketchBlob || (await renderGridAsSketchBlob(editGrid));
        const customPrompt =
          $("ideaInput")?.value?.trim() ||
          `Turn this sketch (${currentLevel.title || "game level"}) into an original fun custom arcade game`;
        await runSketchBuild(sketchBlob, {
          overrideMode: "custom",
          overridePrompt: customPrompt,
          preserveExistingPhoto: usedSynthetic
        });
        return;
      }

      // Instant remix on the same grid with ZERO new Gemini API call
      nextStagesSeq++;
      nextStagesPending = false;
      nextStagesPromise = null;
      const chips = $("remixChips").querySelectorAll(".remix-chip");
      chips.forEach(c => (c.disabled = true));
      try {
        currentLevel.gameMode = targetMode;
        currentLevel.isModifiedByUser = true;
        currentLevel.physics =
          originalLevelMeta && targetMode === originalLevelMeta.gameMode && originalLevelMeta.physics
            ? { ...originalLevelMeta.physics }
            : { speed: 1, drift: 1, gravity: 1, jumpForce: 1, fireRate: 1, laps: targetMode === "racer" ? 2 : 1 };
        $("editModeSelect").value = targetMode;
        modeChanged = true;
        syncRemixChips();
        renderStampBoard();
        renderDecisionCard();
        await validateEditorGrid(targetMode);
        syncEditedStages({ modeRemixed: true });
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
        hydrateDefaultHero(currentLevel);
        unlockSticker("remixer");
        scheduleSaveSession();
        toast(`Remixed into ${T.modeLabels[targetMode] || targetMode} — instant, no wait!`);
      } finally {
        chips.forEach(c => (c.disabled = false));
      }
    });
  });

  $("mazeVariantBar")?.querySelectorAll("[data-maze-mode]").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!currentLevel) return;
      const subMode = btn.dataset.mazeMode;
      if (!subMode || currentLevel.gameMode === subMode) return;
      sfxClick();
      const sel = $("editModeSelect");
      if (sel) {
        sel.value = subMode;
        sel.dispatchEvent(new Event("change"));
      }
    });
  });

  $("customStageFrame")?.addEventListener("click", () => {
    $("playNowBtn")?.click();
  });
  $("customStageFrame")?.addEventListener("keydown", e => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      $("playNowBtn")?.click();
    }
  });

  document.addEventListener("click", e => {
    const tp = $("techProofDetails");
    if (tp?.open && !tp.contains(e.target)) {
      tp.open = false;
    }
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
    if (currentLevel) {
      currentLevel._editedStages = {};
      currentLevel.currentStage = 1;
      currentLevel.isModifiedByUser =
        Boolean(currentLevel.coachTag) ||
        currentLevel.gameMode !== originalLevelMeta?.gameMode;
      syncEditedStages({ modeRemixed: false });
      syncLevelStageUi();
    }
    renderStampBoard();
    renderDecisionCard();
    scheduleSaveSession();
    toast("Grid reset");
  });

  $("editModeSelect").addEventListener("change", async e => {
    if (!currentLevel) return;
    const nextMode = e.target.value;
    currentLevel.gameMode = nextMode;
    if (nextMode === "custom" && originalLevelMeta?.gameMode === "custom") {
      if (originalLevelMeta.physics) currentLevel.physics = { ...originalLevelMeta.physics };
      if (originalLevelMeta.sprites) currentLevel.sprites = { ...originalLevelMeta.sprites };
    } else if (originalLevelMeta && nextMode === originalLevelMeta.gameMode && originalLevelMeta.physics) {
      currentLevel.physics = { ...originalLevelMeta.physics };
    } else {
      currentLevel.physics = {
        speed: 1,
        drift: 1,
        gravity: 1,
        jumpForce: 1,
        fireRate: 1,
        laps: nextMode === "racer" ? 2 : 1
      };
    }
    currentLevel.isModifiedByUser =
      Boolean(currentLevel.coachTag) ||
      nextMode !== originalLevelMeta?.gameMode ||
      editGrid.map(r => r.join("")).join("\n") !== originalGrid.map(r => r.join("")).join("\n");
    modeChanged = true;
    syncRemixChips();
    renderStampBoard();
    renderDecisionCard();
    if (nextMode !== "custom") {
      await validateEditorGrid(nextMode);
    } else {
      modeChanged = false;
    }
    syncEditedStages({ modeRemixed: true });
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
    hydrateDefaultHero(currentLevel);
    scheduleSaveSession();
  });

  $("screen2RebuildBtn")?.addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    const note = $("screen2SeqPrompt")?.value?.trim() || "";
    const fallbackPrompt = $("ideaInput")?.value?.trim() || "";
    if (!note && !lastSketchBlob && !uploadedDataUrl) {
      toast("Add a note or upload a sketch to rebuild!");
      $("screen2SeqPrompt")?.focus();
      return;
    }
    const usedSynthetic = !lastSketchBlob;
    const sketchBlob = lastSketchBlob || (await renderGridAsSketchBlob(editGrid));
    await runSketchBuild(sketchBlob, {
      overridePrompt: note || fallbackPrompt,
      preserveExistingPhoto: Boolean(usedSynthetic && uploadedDataUrl)
    });
  });

  $("screen2SeqPrompt")?.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      $("screen2RebuildBtn")?.click();
    }
  });

  $("screen2VoiceBtn")?.addEventListener("click", () => {
    sfxClick();
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
    const inp = $("screen2SeqPrompt");
    if (!SpeechRec || !inp) {
      inp?.focus();
      toast("Type a quick note in the box and tap Rebuild!");
      return;
    }
    try {
      const rec = new SpeechRec();
      rec.lang = "en-US";
      $("screen2VoiceBtn")?.classList.add("recording");
      rec.onresult = ev => {
        const txt = Array.from(ev.results).map(r => r[0].transcript).join(" ").trim();
        if (txt) inp.value = txt;
      };
      rec.onend = () => $("screen2VoiceBtn")?.classList.remove("recording");
      rec.onerror = () => $("screen2VoiceBtn")?.classList.remove("recording");
      rec.start();
      toast("Listening for your rebuild note…");
    } catch {
      $("screen2VoiceBtn")?.classList.remove("recording");
      inp.focus();
    }
  });

  $("playNowBtn").addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    const btn = $("playNowBtn");
    btn.disabled = true;
    try {
      const prevMode = currentLevel.gameMode;
      const nextMode = $("editModeSelect").value;
      const hadModeChange = modeChanged || nextMode !== prevMode;
      const hadGridEdit = gridEdited;
      currentLevel.gameMode = nextMode;
      if (hadModeChange) modeChanged = true;
      if (currentLevel.gameMode !== "custom" || gridEdited) {
        await validateEditorGrid(currentLevel.gameMode);
      }
      if (hadModeChange) {
        currentLevel.isModifiedByUser = true;
        syncEditedStages({ modeRemixed: true });
      } else if (hadGridEdit) {
        currentLevel.isModifiedByUser = true;
        syncEditedStages({ modeRemixed: false });
      } else {
        currentLevel.grid = editGrid.map(r => r.join(""));
      }
      goStep(3, { showStart: false });
    } finally {
      btn.disabled = false;
    }
  });

  function stripEmojis(str) {
    return String(str || "")
      .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  function renderWinStarsMarkup(stars, won) {
    if (!won) {
      return '<span class="round-over-pill">Round Over</span>';
    }
    const earnedCount = Math.max(1, Math.min(3, Math.round(Number(stars) || 3)));
    let html = "";
    for (let i = 1; i <= 3; i++) {
      const cls = i <= earnedCount ? "earned" : "empty";
      html += `<svg class="win-star-svg ${cls}" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2.4l2.92 5.92 6.53.95-4.72 4.6 1.11 6.5L12 17.3l-5.84 3.07 1.11-6.5-4.72-4.6 6.53-.95L12 2.4z"/></svg>`;
    }
    return html;
  }

  // Screen 3 (Design Screen 5): Play Engine
  const playCanvas = $("playCanvas");
  game = window.SketchGame.mount(playCanvas, {
    onHudUpdate: hud => {
      $("hudCoins").textContent = `${hud.coinsGot} / ${hud.coinsTotal}`;
      $("hudDeaths").textContent = `${hud.deaths}`;
      const curStage = currentLevel?.currentStage || 1;
      const totStage = currentLevel?.totalLevels || 5;
      if ($("hudStage")) {
        $("hudStage").textContent = `Lv ${curStage}/${totStage}`;
      }
      const heartsEl = $("hudHearts");
      if (heartsEl) {
        if (typeof hud.hp === "number" && typeof hud.maxHp === "number" && hud.maxHp > 0) {
          const safeHp = Math.max(0, Math.min(hud.maxHp, Math.round(hud.hp)));
          heartsEl.textContent = `${safeHp}/${hud.maxHp} HP`;
          heartsEl.hidden = false;
        } else {
          heartsEl.hidden = true;
        }
      }
      const secVal = hud.timeLeftSec !== null && hud.timeLeftSec !== undefined ? hud.timeLeftSec : hud.timeSec;
      const mins = Math.floor(secVal / 60);
      const secs = String(secVal % 60).padStart(2, "0");
      $("hudTime").textContent = `${mins}:${secs}`;

      const hudExtraEl = $("hudExtra");
      if (hudExtraEl) {
        let extraText = "";
        let extraTone = "";
        if ((hud.mode === "racer" || (hud.lapsTotal && hud.lapsTotal > 0)) && hud.lapsTotal > 0) {
          const posPrefix =
            typeof hud.racePos === "number" && typeof hud.totalRacers === "number" && hud.totalRacers > 1
              ? `P${hud.racePos}/${hud.totalRacers} · `
              : "";
          extraText = `${posPrefix}Lap ${hud.lap || 1}/${hud.lapsTotal}`;
          if (hud.racePos === 1) extraTone = "gold";
        } else if ((hud.mode === "blaster" || typeof hud.foesRemaining === "number") && typeof hud.foesRemaining === "number") {
          const wavePrefix =
            typeof hud.wave === "number" && typeof hud.wavesTotal === "number" && hud.wavesTotal > 1
              ? `W${hud.wave}/${hud.wavesTotal} · `
              : "";
          const comboSuffix = typeof hud.combo === "number" && hud.combo >= 2 ? ` · x${hud.combo}` : "";
          extraText =
            hud.foesRemaining > 0
              ? `${wavePrefix}${hud.foesRemaining} left${comboSuffix}`
              : `Gate Open${comboSuffix}`;
          if (hud.foesRemaining === 0 || (hud.combo || 0) >= 3) extraTone = "gold";
        } else if (hud.mode === "platformer") {
          if (typeof hud.airChain === "number" && hud.airChain >= 2) {
            extraText = `x${hud.airChain} Air Chain`;
            extraTone = "gold";
          } else if (typeof hud.starStreak === "number" && hud.starStreak >= 2) {
            extraText = `x${hud.starStreak} Streak`;
            extraTone = "gold";
          } else if (hud.checkpointReached) {
            extraText = "Checkpoint";
          }
        } else if (hud.mode === "treasure") {
          const streakSuffix =
            !hud.locked && typeof hud.coinStreak === "number" && hud.coinStreak >= 2
              ? ` · x${hud.coinStreak}`
              : "";
          extraText = hud.locked ? "Goal Locked" : `Goal Open${streakSuffix}`;
          if (!hud.locked) extraTone = "gold";
        } else if (typeof hud.coinStreak === "number" && hud.coinStreak >= 2) {
          extraText = `x${hud.coinStreak} Streak`;
          extraTone = "gold";
        }
        if (extraText) {
          hudExtraEl.hidden = false;
          hudExtraEl.textContent = extraText;
          if (extraTone) hudExtraEl.dataset.tone = extraTone;
          else delete hudExtraEl.dataset.tone;
        } else {
          hudExtraEl.hidden = true;
          hudExtraEl.textContent = "";
          delete hudExtraEl.dataset.tone;
        }
      }

      if (typeof hud.actionReady === "boolean") {
        const aBtn = $("actionBtn");
        if (aBtn) {
          aBtn.classList.toggle("cooling", !hud.actionReady);
          if (!hud.actionReady && typeof hud.actionCooldown === "number" && hud.actionCooldown > 0) {
            aBtn.textContent = `${currentActionBaseLabel} (${Math.ceil(hud.actionCooldown)}s)`;
          } else if (aBtn.textContent !== currentActionBaseLabel) {
            aBtn.textContent = currentActionBaseLabel;
          }
        }
      }
    },
    onDeath: ({ deaths }) => {
      if (deaths >= 5) {
        toast("Tip: Open Adapt in the top bar to tune difficulty");
      }
    },
    onRestart: () => {
      lastCompletedStats = null;
      if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
      syncWinTrailerUi();
    },
    onWin: stats => {
      try { game?.pause?.({ silent: true }); } catch {}
      closeCoachDrawer(true);
      if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
      const safeCoinsGot = Math.max(0, Math.round(Number(stats.coinsGot) || 0));
      const safeCoinsTotal = Math.max(0, Math.round(Number(stats.coinsTotal) || 0));
      const safeStars = Math.max(1, Math.min(3, Math.round(Number(stats.stars) || 3)));
      const safeTimeSec = Math.max(0, Number(stats.timeSec) || 0);
      lastCompletedStats = { ...stats, coinsGot: safeCoinsGot, coinsTotal: safeCoinsTotal, stars: safeStars, timeSec: safeTimeSec, won: true };
      ensureLevelStages(currentLevel);
      const curStage = Math.max(1, Math.round(Number(currentLevel?.currentStage) || 1));
      const totStage = Math.max(1, Math.round(Number(currentLevel?.totalLevels) || 5));
      const hasNextStage = curStage < totStage;
      if ($("winStarsRow")) {
        $("winStarsRow").innerHTML = renderWinStarsMarkup(safeStars, true);
      }
      if ($("winHarderBtn")) $("winHarderBtn").textContent = "Harder";
      const nextBtn = $("winNextLevelBtn");
      const replayBtn = $("winReplayBtn");
      if (nextBtn) {
        if (hasNextStage) {
          nextBtn.textContent = `Level ${curStage + 1} →`;
          nextBtn.hidden = false;
        } else {
          nextBtn.hidden = true;
        }
      }
      if (replayBtn) {
        replayBtn.className = hasNextStage ? "ghost-btn" : "primary-pill";
        replayBtn.textContent = "Play Again";
      }
      $("resultHeading").textContent = hasNextStage
        ? `Level ${curStage} of ${totStage} Complete`
        : `All ${totStage} Levels Complete`;
      const scoreVal =
        safeCoinsTotal > 0
          ? `${safeCoinsGot} / ${safeCoinsTotal}`
          : `${safeStars} / 3`;
      $("winStats").innerHTML = `
        <div class="win-stat-cell"><span class="win-stat-lbl">LEVEL</span><strong class="win-stat-val">${escapeHtml(`${curStage} / ${totStage}`)}</strong></div>
        <div class="win-stat-cell"><span class="win-stat-lbl">SCORE</span><strong class="win-stat-val">${escapeHtml(scoreVal)}</strong></div>
        <div class="win-stat-cell"><span class="win-stat-lbl">TIME</span><strong class="win-stat-val">${escapeHtml(formatShortTime(safeTimeSec))}</strong></div>
      `;
      const recRes = recordLevelWin(currentLevel, lastCompletedStats);
      syncSampleBestBadges();
      const recRow = $("winRecordRow");
      if (recRow) {
        const pills = [];
        if (recRes.isNewBest) pills.push(`<span class="record-pill is-best">New Personal Best</span>`);
        recRes.newlyUnlocked.forEach(lbl => {
          pills.push(`<span class="record-pill is-sticker">Unlocked · ${escapeHtml(stripEmojis(lbl))}</span>`);
        });
        recRow.innerHTML = pills.join("");
        recRow.hidden = pills.length === 0;
      }
      syncWinTrailerUi();
      $("winSheet").classList.add("show", "is-win");
      syncPendingNextLevelWinUi();
      const primaryWinCta = hasNextStage ? nextBtn : replayBtn;
      if (primaryWinCta) {
        requestAnimationFrame(() => {
          if ($("winSheet")?.classList.contains("show") && !isTypingTarget(document.activeElement)) {
            try {
              primaryWinCta.focus({ preventScroll: true });
            } catch {
              try { primaryWinCta.focus(); } catch {}
            }
          }
        });
      }
    },
    onLoss: stats => {
      try { game?.pause?.({ silent: true }); } catch {}
      closeCoachDrawer(true);
      if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
      const safeCoinsGot = Math.max(0, Math.round(Number(stats.coinsGot) || 0));
      const safeCoinsTotal = Math.max(0, Math.round(Number(stats.coinsTotal) || 0));
      lastCompletedStats = { ...stats, coinsGot: safeCoinsGot, coinsTotal: safeCoinsTotal, won: false };
      ensureLevelStages(currentLevel);
      const curStage = Math.max(1, Math.round(Number(currentLevel?.currentStage) || 1));
      const totStage = Math.max(1, Math.round(Number(currentLevel?.totalLevels) || 5));
      if ($("winStarsRow")) {
        $("winStarsRow").innerHTML = renderWinStarsMarkup(0, false);
      }
      const cleanReason = stripEmojis(stats.reason) || "Round Over";
      if ($("winNextLevelBtn")) $("winNextLevelBtn").hidden = true;
      const replayBtn = $("winReplayBtn");
      if (replayBtn) {
        replayBtn.className = "primary-pill";
        replayBtn.textContent = "Try Again";
      }
      if ($("winHarderBtn")) $("winHarderBtn").textContent = "Harder";
      $("resultHeading").textContent = cleanReason;
      const scoreVal =
        safeCoinsTotal > 0
          ? `${safeCoinsGot} / ${safeCoinsTotal}`
          : "0";
      const timeVal = typeof stats.timeSec === "number" && Number.isFinite(stats.timeSec) ? formatShortTime(stats.timeSec) : "—";
      $("winStats").innerHTML = `
        <div class="win-stat-cell"><span class="win-stat-lbl">LEVEL</span><strong class="win-stat-val">${escapeHtml(`${curStage} / ${totStage}`)}</strong></div>
        <div class="win-stat-cell"><span class="win-stat-lbl">SCORE</span><strong class="win-stat-val">${escapeHtml(scoreVal)}</strong></div>
        <div class="win-stat-cell"><span class="win-stat-lbl">TIME</span><strong class="win-stat-val">${escapeHtml(timeVal)}</strong></div>
      `;
      if ($("winRecordRow")) {
        $("winRecordRow").innerHTML = "";
        $("winRecordRow").hidden = true;
      }
      syncWinTrailerUi();
      $("winSheet").classList.remove("is-win");
      $("winSheet").classList.add("show");
      if (replayBtn) {
        requestAnimationFrame(() => {
          if ($("winSheet")?.classList.contains("show") && !isTypingTarget(document.activeElement)) {
            try {
              replayBtn.focus({ preventScroll: true });
            } catch {
              try { replayBtn.focus(); } catch {}
            }
          }
        });
      }
    }
  });

  function blurActiveButton() {
    if (document.activeElement && document.activeElement.tagName === "BUTTON") {
      document.activeElement.blur();
    }
  }

  // Optional Item 10: Gemini TTS Story Narration ("Read Aloud" via POST /api/tts)
  function setListenUi(state) {
    const pairs = [
      [$("listenStoryBtn"), $("listenStoryLabel")],
      [$("stageListenBtn"), $("stageListenLabel")]
    ];
    pairs.forEach(([btn, lbl]) => {
      if (!btn) return;
      if (state === "loading") {
        btn.disabled = true;
        btn.classList.remove("is-speaking");
        if (lbl) lbl.textContent = "Loading…";
      } else if (state === "speaking") {
        btn.disabled = false;
        btn.classList.add("is-speaking");
        if (lbl) lbl.textContent = "Stop";
      } else {
        btn.disabled = false;
        btn.classList.remove("is-speaking");
        if (lbl) lbl.textContent = "Read Aloud";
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
    const levelBackdropKey = `${computeLevelKey(level)}::${level?.theme || "pastel"}`;
    const cachedImg =
      (typeof window.SketchMedia?.getCachedBackdrop === "function"
        ? window.SketchMedia.getCachedBackdrop(mediaLevel)
        : null) ||
      (restoredBackdropImg && restoredBackdropImg.src && restoredBackdropKey === levelBackdropKey
        ? restoredBackdropImg
        : null);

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
        restoredBackdropImg = img;
        restoredBackdropKey = levelBackdropKey;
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
        scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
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

  // Keep custom arcade iframes synchronized with Stage Start, pause state, and open modals ([P1-2])
  window.addEventListener("message", ev => {
    if (activeScreen !== "screen3" || !inStageMode) return;
    const iframe = document.querySelector("#screen3 iframe.arcade-frame");
    if (!iframe || ev.source !== iframe.contentWindow) return;
    if (ev.data?.type === "arcade:ready") {
      if (hasBlockingPlayModal() || Boolean(game?.isPaused?.()) || Boolean(lastCompletedStats)) {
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
    const stgNum = level?.currentStage || 1;
    const totNum = level?.totalLevels || 5;
    if ($("stageStartMode")) {
      $("stageStartMode").textContent = `LEVEL ${stgNum} OF ${totNum} · ${modeLabel.toUpperCase()}`;
    }
    if ($("stageStartTitle")) $("stageStartTitle").textContent = level?.title || "Sketch Game";
    const storyText = String(level?.story || "").trim();
    const oneLine = storyText.split(/(?<=[.!?])\s+/)[0] || storyText;
    if ($("stageStartStory")) $("stageStartStory").textContent = oneLine;

    const twistEl = $("stageStartTwist");
    if (twistEl) {
      const twist = stripEmojis(level?.twist || "");
      if (twist) {
        twistEl.textContent = `Twist: ${twist}`;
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
        bestEl.textContent = `Best ${formatShortTime(best.bestTime)} · ${best.bestStars || 3}/3 Stars`;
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
        ctrlEl.textContent = stripEmojis(level.customGame.controlsHint);
      } else if (isTouch) {
        ctrlEl.textContent = `D-pad + ${T.actionLabels[gm] || "Action"} button · Tap anywhere to begin`;
      } else {
        ctrlEl.textContent = `WASD / Arrow keys · Space for ${T.actionLabels[gm] || "Action"} · R to restart`;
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
    scheduleSaveSession({ skipUrlSync: true });
  }

  function syncCoachDifficultyUi() {
    const tag = String(currentLevel?.coachTag || "").toLowerCase();
    const easierBtn = $("adaptEasierBtn");
    const autoBtn = $("adaptAutoBtn");
    const harderBtn = $("adaptHarderBtn");
    const active = tag === "easier" ? easierBtn : tag === "harder" ? harderBtn : autoBtn;
    [easierBtn, autoBtn, harderBtn].filter(Boolean).forEach(btn => {
      btn.classList.toggle("is-primary", btn === active);
    });
  }

  function openCoachDrawer() {
    if (!inStageMode) return;
    const s3 = $("screen3");
    if (!s3) return;
    sfxClick();
    lastCoachTriggerEl = document.activeElement;
    syncLevelStageUi();
    syncCoachDifficultyUi();
    syncCharacterStyleUi();
    if ($("coachNote") && $("coachNote").textContent.trim()) {
      $("coachNote").hidden = false;
    }
    s3.classList.add("coach-open");
    $("coachCard")?.classList.add("open");
    try { game?.pause?.({ silent: true }); } catch {}
    focusDialogFirst($("coachDrawerCloseBtn"));
  }

  function closeCoachDrawer(silent = false) {
    const s3 = $("screen3");
    if (!s3 || !s3.classList.contains("coach-open")) return;
    if (!silent) sfxClick();
    s3.classList.remove("coach-open");
    $("coachCard")?.classList.remove("open");
    if (!silent && activeScreen === "screen3" && lastCompletedStats) {
      if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
      $("winSheet")?.classList.toggle("is-win", Boolean(lastCompletedStats.won));
      $("winSheet")?.classList.add("show");
      const nextBtn = $("winNextLevelBtn");
      const focusBtn = nextBtn && !nextBtn.hidden ? nextBtn : $("winReplayBtn");
      focusDialogFirst(focusBtn);
      lastCoachTriggerEl = null;
      return;
    }
    if (
      activeScreen === "screen3" &&
      !hasBlockingPlayModal() &&
      !lastCompletedStats
    ) {
      try { game?.resume?.(); } catch {}
    }
    const prev = lastCoachTriggerEl;
    lastCoachTriggerEl = null;
    if (!silent) restoreDialogFocus(prev);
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
        if (!history.state?.stpStage) {
          history.pushState({ stpStage: true }, "", window.location.href);
        }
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
    if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
    $("winSheet")?.classList.remove("show", "is-win");
    syncWinTrailerUi();
    closeCoachDrawer(true);
    unmountStageScene3D();
    try { game?.pause?.({ silent: true }); } catch {}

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
        ignoringProgrammaticPopstate++;
        try {
          history.back();
        } catch {
          ignoringProgrammaticPopstate = Math.max(0, ignoringProgrammaticPopstate - 1);
        }
      }
    }

    requestAnimationFrame(() => {
      try { game?.resize?.(); } catch {}
    });
  }

  function leavePlayScreen({ fromPopstate = false } = {}) {
    adaptSessionSeq++;
    if (inStageMode) {
      exitGameStage({ fromPopstate });
    }
    if (currentLevel && cameFromReview) {
      goStep(2);
    } else {
      goStep(1);
    }
  }

  async function refreshWorldArtInPlace() {
    if (!currentLevel) return;
    sfxClick();
    if (typeof window.SketchMedia?.backdrop !== "function") {
      toast("World art generator isn't available right now");
      return;
    }
    const btn = $("refreshWorldArtBtn");
    const lbl = $("refreshWorldArtLabel");
    if (btn?.disabled) return;
    const reqId = ++backdropReqSeq;
    if (backdropAbort) {
      try { backdropAbort.abort(); } catch {}
      backdropAbort = null;
    }
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    backdropAbort = controller;
    const levelRef = currentLevel;
    if (btn) btn.disabled = true;
    if (lbl) lbl.textContent = "Painting World…";
    try {
      const img = await window.SketchMedia.backdrop(buildMediaLevelPayload(levelRef), {
        refresh: true,
        skipStatic: true,
        ...(controller ? { signal: controller.signal } : {})
      });
      if (backdropAbort === controller) backdropAbort = null;
      if (reqId !== backdropReqSeq || currentLevel !== levelRef) return;
      if (!img || !img.src) {
        toast("Could not generate new world art right now");
        return;
      }
      currentStageBackdropImg = img;
      restoredBackdropImg = img;
      restoredBackdropKey = `${computeLevelKey(levelRef)}::${levelRef?.theme || "pastel"}`;
      const bgImg = $("stageBackdropImg");
      if (bgImg) {
        bgImg.classList.remove("loaded");
        bgImg.src = img.src;
        bgImg.hidden = false;
        requestAnimationFrame(() => bgImg.classList.add("loaded"));
      }
      try { game?.setBackdrop?.(img); } catch {}
      if (inStageMode) {
        mountStageScene3D(img);
      }
      scheduleSaveSession({ syncAssets: true, skipUrlSync: true });
      toast("Updated world art!");
    } catch {
      if (backdropAbort === controller) backdropAbort = null;
      if (currentLevel === levelRef) {
        toast("Could not generate new world art right now");
      }
    } finally {
      if (btn) btn.disabled = false;
      if (lbl) lbl.textContent = "New World Backdrop";
    }
  }

  $("refreshWorldArtBtn")?.addEventListener("click", refreshWorldArtInPlace);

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
      trailerBtn.textContent = "5s Clip";
      trailerBtn.hidden = !Boolean(window.SketchMedia?.available?.trailer);
    }
  }

  $("stageStartOverlay")?.addEventListener("pointerdown", e => {
    e.preventDefault();
    dismissStageStart();
  });
  function dismissWinSheetToStage() {
    $("winSheet")?.classList.remove("show", "is-win");
    const isFinished = Boolean(lastCompletedStats || game?.getStats?.()?.finished);
    const floatBtn = $("floatingReplayBtn");
    if (isFinished && floatBtn) {
      const hasNext = Boolean(
        lastCompletedStats?.won &&
        currentLevel &&
        (currentLevel.currentStage || 1) < (currentLevel.totalLevels || 5)
      );
      floatBtn.textContent = hasNext
        ? `Level ${(currentLevel.currentStage || 1) + 1} →`
        : lastCompletedStats && !lastCompletedStats.won
          ? "Try Again"
          : "Play Again";
      floatBtn.dataset.nextStage = hasNext ? "1" : "";
      floatBtn.hidden = false;
      focusDialogFirst(floatBtn);
    } else if (!hasBlockingPlayModal()) {
      try { game?.resume?.(); } catch {}
    }
  }

  $("floatingReplayBtn")?.addEventListener("click", () => {
    const floatBtn = $("floatingReplayBtn");
    const wantsNext = floatBtn?.dataset.nextStage === "1";
    if (floatBtn) floatBtn.hidden = true;
    if (wantsNext && $("winNextLevelBtn") && !$("winNextLevelBtn").hidden) {
      $("winNextLevelBtn").click();
    } else {
      $("winReplayBtn")?.click();
    }
  });

  $("stageExitBtn")?.addEventListener("click", () => {
    sfxClick();
    leavePlayScreen();
  });
  $("winExitBtn")?.addEventListener("click", () => {
    sfxClick();
    if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
    $("winSheet").classList.remove("show", "is-win");
    leavePlayScreen();
  });
  $("winCloseBtn")?.addEventListener("click", () => {
    sfxClick();
    dismissWinSheetToStage();
  });
  $("winEasierBtn")?.addEventListener("click", () => {
    runAdapt("easier");
  });
  $("winHarderBtn")?.addEventListener("click", () => {
    runAdapt("harder");
  });
  function submitWinQuickAdapt() {
    const req = $("winQuickAdaptInput")?.value?.trim() || "";
    if (!req) {
      toast("Type how you want to adapt the game, or tap Easier / Harder");
      $("winQuickAdaptInput")?.focus();
      return;
    }
    runAdapt("auto", req);
  }
  $("winQuickAdaptBtn")?.addEventListener("click", submitWinQuickAdapt);
  $("winQuickAdaptInput")?.addEventListener("keydown", e => {
    if (e.key === "Enter") {
      e.preventDefault();
      submitWinQuickAdapt();
    }
  });
  $("winAskCoachBtn")?.addEventListener("click", () => {
    $("winSheet")?.classList.remove("show", "is-win");
    openCoachDrawer();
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
    btn.textContent = "Rendering clip…";
    try {
      const res = await window.SketchMedia.trailer(buildMediaLevelPayload(levelRef), {
        signal: controller?.signal,
        onProgress: stage => {
          if (trailerAbort !== controller || currentLevel !== levelRef) return;
          if (stage === "starting") btn.textContent = "Starting clip…";
          else if (stage === "in_progress") btn.textContent = "Rendering 5s clip…";
        }
      });
      if (trailerAbort !== controller || controller?.signal?.aborted) return;
      trailerAbort = null;
      if (currentLevel !== levelRef || !$("winSheet")?.classList.contains("show")) return;
      if (res?.url && box) {
        box.innerHTML = `<video src="${res.url}" controls autoplay loop playsinline></video>`;
        box.hidden = false;
        btn.textContent = "Clip Ready";
      } else {
        btn.disabled = false;
        btn.textContent = "5s Clip";
        toast("Clip couldn't be generated right now.");
      }
    } catch {
      if (trailerAbort === controller) trailerAbort = null;
      if (currentLevel === levelRef && $("winSheet")?.classList.contains("show")) {
        btn.disabled = false;
        btn.textContent = "5s Clip";
        toast("Clip couldn't be generated right now.");
      }
    }
  });

  window.addEventListener("popstate", () => {
    if (ignoringProgrammaticPopstate > 0) {
      ignoringProgrammaticPopstate--;
      return;
    }
    if (inStageMode) {
      leavePlayScreen({ fromPopstate: true });
    }
  });

  function syncFullscreenBtnUi() {
    const fsBtn = $("fullscreenBtn");
    const fsLbl = $("fullscreenBtnLabel");
    const isFs = Boolean(document.fullscreenElement);
    if (fsBtn) fsBtn.setAttribute("aria-pressed", String(isFs));
    if (fsLbl) fsLbl.textContent = isFs ? "Exit Full" : "Fullscreen";
  }

  document.addEventListener("fullscreenchange", () => {
    if (inStageMode && stageUsedNativeFullscreen && !document.fullscreenElement) {
      stageUsedNativeFullscreen = false;
    }
    syncFullscreenBtnUi();
    if (inStageMode) {
      requestAnimationFrame(() => {
        try { game?.resize?.(); } catch {}
      });
    }
  });

  window.addEventListener("resize", () => {
    if (activeScreen === "screen3") {
      try { game?.resize?.(); } catch {}
    }
  });

  function launchPlay({ showStart = false } = {}) {
    blurActiveButton();
    stopStoryNarration();
    lastCompletedStats = null;
    if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
    closeCoachDrawer(true);
    $("winSheet").classList.remove("show", "is-win");
    syncWinTrailerUi();
    // Reset HUD state cleanly before mounting so custom games never inherit stale pills (BUG-08)
    if ($("hudExtra")) {
      $("hudExtra").hidden = true;
      $("hudExtra").textContent = "";
      delete $("hudExtra").dataset.tone;
    }
    if ($("hudHearts")) {
      $("hudHearts").hidden = true;
      $("hudHearts").textContent = "";
    }
    if ($("hudCoins")) $("hudCoins").textContent = "0 / 0";
    if ($("hudDeaths")) $("hudDeaths").textContent = "0";
    if ($("hudTime")) $("hudTime").textContent = "0:00";
    syncLevelStageUi();
    syncCharacterStyleUi();
    const gm = currentLevel.gameMode || "quest";
    const cleanTitle = stripEmojis(currentLevel.title || "Game");
    $("playTitle").textContent = cleanTitle;
    if ($("hudGameTitle")) {
      $("hudGameTitle").textContent = cleanTitle;
      $("hudGameTitle").title = cleanTitle;
    }
    $("playStory").textContent = stripEmojis(currentLevel.story || "");
    const listenBtn = $("listenStoryBtn");
    if (listenBtn) listenBtn.hidden = !currentLevel.story && !currentLevel.title;
    const realModel = currentLevel.decision?.modelUsed || currentLevel.model || "";
    const modelTag = realModel && !/^sample/i.test(realModel) ? `Built by ${realModel}` : "Interactive Sandbox";
    const customRule =
      gm === "custom" && currentLevel.customGame?.genreLabel
        ? `${stripEmojis(currentLevel.customGame.genreLabel)} · ${stripEmojis(currentLevel.customGame.controlsHint || modelTag)}`
        : gm === "custom"
          ? `Custom Game · ${modelTag}`
          : T.modeRules[gm] || T.modeRules.quest;
    $("modeRuleBanner").textContent = customRule;
    currentActionBaseLabel = T.actionLabels[gm] || "Action";
    $("actionBtn").textContent = currentActionBaseLabel;
    $("actionBtn").classList.remove("cooling");
    $("controlsHelpText").textContent =
      gm === "custom" && currentLevel.customGame?.controlsHint
        ? stripEmojis(currentLevel.customGame.controlsHint)
        : "Arrow keys · WASD · Space · Touch";
    $("coachModeTag").textContent = currentLevel.coachTag || "Original";
    syncCoachDifficultyUi();
    if ($("coachTitle")) {
      $("coachTitle").textContent = T.coachTitles[gm] || "Adapt & Levels";
    }
    if ($("coachNote")) {
      $("coachNote").hidden = false;
      $("coachNote").classList.remove("is-safety");
    }
    if (currentLevel.hint) {
      $("coachNote").textContent = stripEmojis(currentLevel.hint);
    } else if (gm === "custom" && currentLevel.customGame?.genreLabel) {
      $("coachNote").textContent = `Playing ${stripEmojis(currentLevel.customGame.genreLabel)}. Switch levels, rebalance difficulty, or customize art.`;
    } else {
      $("coachNote").textContent = T.defaultCoachNotes[gm] || T.defaultCoachNotes.quest;
    }
    if (game?.setStageActive) {
      try { game.setStageActive(true); } catch {}
    }
    game.loadLevel(currentLevel);
    applyActiveHeroStyle();
    loadStageBackdropAsync(currentLevel, {
      preserveWhileLoading: !showStart && inStageMode
    });

    // Keep Play inside the clean web viewport tab by default; never hijack OS fullscreen automatically!
    enterGameStage({ showStart, tryFullscreen: false });
    syncFullscreenBtnUi();
    if (!showStart) {
      try { game?.resume?.(); } catch {}
      sendArcadeStartSignal();
    }
  }

  $("restartBtn").addEventListener("click", () => {
    sfxClick();
    blurActiveButton();
    lastCompletedStats = null;
    if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
    syncWinTrailerUi();
    $("winSheet").classList.remove("show", "is-win");
    stageWaitingToStart = false;
    if ($("stageStartOverlay")) $("stageStartOverlay").hidden = true;
    game.restart();
    try { game?.resume?.(); } catch {}
    sendArcadeStartSignal();
  });
  $("winNextLevelBtn")?.addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    blurActiveButton();
    const nextStage = Math.min(currentLevel.totalLevels || 5, (currentLevel.currentStage || 1) + 1);
    if (nextStagesPending && nextStagesPromise && nextStage >= 2) {
      waitingAutoAdvanceStage = nextStage;
      const btn = $("winNextLevelBtn");
      if (btn) btn.disabled = true;
      syncPendingNextLevelWinUi();
      toast(`Crafting Level ${nextStage} — starting in a moment…`);
      const levelRef = currentLevel;
      await Promise.race([
        nextStagesPromise,
        new Promise(resolve => setTimeout(resolve, 4200))
      ]);
      waitingAutoAdvanceStage = 0;
      if (btn) btn.disabled = false;
      if (currentLevel !== levelRef || activeScreen !== "screen3" || !$("winSheet")?.classList.contains("show")) {
        return;
      }
    }
    lastCompletedStats = null;
    if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
    syncWinTrailerUi();
    $("winSheet").classList.remove("show", "is-win");
    selectLevelStage(nextStage, { relaunch: true });
  });
  $("winReplayBtn").addEventListener("click", () => {
    sfxClick();
    blurActiveButton();
    const beatFinalStage = Boolean(
      lastCompletedStats?.won &&
      currentLevel &&
      (currentLevel.currentStage || 1) >= (currentLevel.totalLevels || 5)
    );
    lastCompletedStats = null;
    if ($("floatingReplayBtn")) $("floatingReplayBtn").hidden = true;
    syncWinTrailerUi();
    $("winSheet").classList.remove("show", "is-win");
    if (beatFinalStage) {
      selectLevelStage(1, { relaunch: true });
      return;
    }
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
    if (document.fullscreenElement) {
      stageUsedNativeFullscreen = false;
      try {
        document.exitFullscreen?.().catch?.(() => {});
      } catch {}
      return;
    }
    const fsRoot = document.documentElement;
    if (typeof fsRoot?.requestFullscreen === "function") {
      try {
        const p = fsRoot.requestFullscreen();
        if (p && typeof p.then === "function") {
          p.then(() => {
            stageUsedNativeFullscreen = true;
            syncFullscreenBtnUi();
          }).catch(() => {});
        }
      } catch {}
    }
  });

  document.addEventListener("visibilitychange", () => {
    if (activeScreen !== "screen3") return;
    if (document.hidden) {
      try { game?.pause?.({ silent: true }); } catch {}
      sendArcadePauseSignal();
    } else if (!hasBlockingPlayModal() && !lastCompletedStats) {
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

  function isTypingTarget(el) {
    const node = el || document.activeElement;
    if (!node) return false;
    const tag = node.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || Boolean(node.isContentEditable);
  }

  function trapModalTab(e, containerEl) {
    if (!containerEl) return false;
    const focusables = Array.from(
      containerEl.querySelectorAll(
        'button:not([disabled]):not([hidden]), [href], input:not([disabled]):not([hidden]), select:not([disabled]):not([hidden]), textarea:not([disabled]):not([hidden]), [tabindex]:not([tabindex="-1"]):not([hidden])'
      )
    ).filter(el => el.offsetParent !== null || el === document.activeElement);
    if (!focusables.length) return false;
    const first = focusables[0];
    const last = focusables[focusables.length - 1];
    if (e.shiftKey) {
      if (document.activeElement === first || !containerEl.contains(document.activeElement)) {
        e.preventDefault();
        last.focus();
        return true;
      }
    } else if (document.activeElement === last || !containerEl.contains(document.activeElement)) {
      e.preventDefault();
      first.focus();
      return true;
    }
    return false;
  }

  window.addEventListener("keydown", e => {
    if (e.key === "Tab") {
      if ($("stickersModal")?.classList.contains("open")) {
        trapModalTab(e, $("stickersModal"));
        return;
      }
      if ($("trustModal")?.classList.contains("open")) {
        trapModalTab(e, $("trustModal"));
        return;
      }
      if ($("qrModal")?.classList.contains("open")) {
        trapModalTab(e, $("qrModal"));
        return;
      }
      if ($("screen3")?.classList.contains("coach-open")) {
        trapModalTab(e, $("coachCard"));
        return;
      }
    }
    if (e.key === "Escape") {
      if ($("techProofDetails")?.open) {
        $("techProofDetails").open = false;
        return;
      }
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
        dismissWinSheetToStage();
        return;
      }
      if (inStageMode) {
        leavePlayScreen();
        return;
      }
    }
    if (!$("screen3").classList.contains("active")) return;
    if (
      $("qrModal")?.classList.contains("open") ||
      $("trustModal")?.classList.contains("open") ||
      $("stickersModal")?.classList.contains("open")
    ) {
      return;
    }
    if ($("winSheet")?.classList.contains("show")) {
      if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && (e.key === "Enter" || e.key === " " || e.code === "Space")) {
        // If focus is already on an explicit button/link inside #winSheet, let native click run once
        if (e.target && typeof e.target.closest === "function" && e.target.closest("#winSheet button, #winSheet a")) {
          return;
        }
        e.preventDefault();
        const nextBtn = $("winNextLevelBtn");
        if (nextBtn && !nextBtn.hidden) nextBtn.click();
        else $("winReplayBtn")?.click();
      }
      return;
    }
    if (isTypingTarget(e.target) || isTypingTarget(document.activeElement)) return;
    if ($("screen3").classList.contains("coach-open")) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!$("floatingReplayBtn")?.hidden && !e.repeat && (e.key === "Enter" || e.key === " " || e.code === "Space")) {
      if (e.target !== $("floatingReplayBtn")) {
        e.preventDefault();
        $("floatingReplayBtn")?.click();
      }
      return;
    }
    if ((e.key === "r" || e.key === "R") && !stageWaitingToStart) {
      if (e.repeat || e.defaultPrevented) return;
      e.preventDefault();
      $("restartBtn")?.click();
      return;
    }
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

  // In-Game Studio Adapt (supports difficulty balance + custom text request from menu or end card)
  async function runAdapt(requestedMode, customRequest = "", triggerBtn = null) {
    if (!currentLevel) return;
    const reqId = ++adaptSessionSeq;
    const levelRef = currentLevel;
    const stageRef = Math.max(1, Math.min(currentLevel.totalLevels || 5, Math.round(Number(currentLevel.currentStage) || 1)));
    sfxClick();
    const stats = game.getStats();
    const btns = [
      $("adaptAutoBtn"),
      $("adaptEasierBtn"),
      $("adaptHarderBtn"),
      $("winAdaptBtn"),
      $("winEasierBtn"),
      $("winHarderBtn"),
      $("winQuickAdaptBtn"),
      $("winAskCoachBtn"),
      $("coachRequestBtn"),
      ...document.querySelectorAll(".coach-quick-chip")
    ].filter(Boolean);
    btns.forEach(b => (b.disabled = true));

    const coachNoteEl = $("coachNote");
    const prevCoachNote = coachNoteEl?.textContent || "";
    const prevCoachWasSafety = Boolean(coachNoteEl?.classList.contains("is-safety"));

    const activeBtn =
      triggerBtn ||
      (customRequest
        ? $("coachRequestBtn")
        : requestedMode === "easier"
          ? $("adaptEasierBtn")
          : requestedMode === "harder"
            ? $("adaptHarderBtn")
            : $("adaptAutoBtn"));
    const savedBtnLabels = new Map();
    const markBusyBtn = btn => {
      if (!btn || savedBtnLabels.has(btn)) return;
      savedBtnLabels.set(btn, btn.textContent);
      btn.textContent = "Adapting…";
    };
    markBusyBtn(activeBtn);
    if (!triggerBtn) {
      if (customRequest) markBusyBtn($("winQuickAdaptBtn"));
      else if (requestedMode === "easier") markBusyBtn($("winEasierBtn"));
      else if (requestedMode === "harder") markBusyBtn($("winHarderBtn"));
      else markBusyBtn($("winAdaptBtn"));
    }

    if (coachNoteEl) {
      coachNoteEl.hidden = false;
      coachNoteEl.classList.remove("is-safety");
      coachNoteEl.textContent = customRequest
        ? `Applying change: “${customRequest}”…`
        : T.adapting;
    }

    try {
      const payload = {
        grid: levelRef.grid,
        deaths: stats.deaths,
        timeSec: stats.timeSec,
        coins: stats.coinsGot,
        totalCoins: stats.coinsTotal,
        won: Boolean(lastCompletedStats?.won),
        requestedMode,
        gameMode: levelRef.gameMode,
        fallbackGenre: levelRef.fallbackGenre || "quest",
        title: levelRef.title,
        theme: levelRef.theme || "pastel",
        sprites: levelRef.sprites || null,
        previousInteractionId: levelRef.interactionId || null,
        physics: levelRef.levels?.[0]?.physics || levelRef.physics || null,
        customGame: levelRef.customGame || null
      };
      if (customRequest) {
        payload.request = customRequest;
      }

      const res = await window.SketchAPI.adaptLevel(payload);
      if (reqId !== adaptSessionSeq || currentLevel !== levelRef || activeScreen !== "screen3") {
        return;
      }
      if (res.decision?.kidSafe === false) {
        const safeMsg =
          res.hint || "Let's keep it kid-friendly! Try another fun twist for your game.";
        if (coachNoteEl) {
          coachNoteEl.hidden = false;
          coachNoteEl.textContent = safeMsg;
          coachNoteEl.classList.add("is-safety");
        }
        if ($("coachRequestInput")) $("coachRequestInput").value = "";
        if ($("winQuickAdaptInput")) $("winQuickAdaptInput").value = "";
        toast(safeMsg);
        return;
      }

      if (coachNoteEl) coachNoteEl.classList.remove("is-safety");
      currentLevel.isModifiedByUser = true;
      const prevTheme = currentLevel.theme;
      currentLevel.grid = res.grid;
      currentLevel.hint = res.hint;
      if (res.theme) {
        if (res.theme !== currentLevel.theme && !res.palette) {
          currentLevel.palette = null;
        }
        currentLevel.theme = res.theme;
        applyTheme(res.theme, { explicit: true });
      }
      if ((res.theme && res.theme !== prevTheme) || (res.palette && typeof res.palette === "object")) {
        restoredBackdropImg = null;
        restoredBackdropKey = "";
      }
      if (res.palette && typeof res.palette === "object") {
        currentLevel.palette = res.palette;
      }
      if (res.sprites && typeof res.sprites === "object") {
        currentLevel.sprites = { ...(currentLevel.sprites || {}), ...res.sprites };
      }
      const nextBasePhys = res.physics || currentLevel.levels?.[0]?.physics || currentLevel.physics;
      if (nextBasePhys) currentLevel.physics = { ...nextBasePhys };
      if (res.customGame) currentLevel.customGame = res.customGame;
      if (typeof res.difficultyScale === "number" && isFinite(res.difficultyScale) && res.difficultyScale > 0) {
        currentLevel.coachScale = res.difficultyScale;
        currentLevel.difficultyScale = res.difficultyScale;
      }
      if (res.interactionId) currentLevel.interactionId = res.interactionId;
      if (res.verification) currentLevel.verification = res.verification;
      if (Array.isArray(res.fixes)) currentLevel.fixes = res.fixes;
      currentLevel.coachTag = customRequest
        ? "Custom Tweak"
        : res.difficultyChange === "easier"
          ? "Easier"
          : res.difficultyChange === "harder"
            ? "Harder"
            : "Balanced";
      editGrid = res.grid.map(r => [...r]);
      currentLevel._editedStages = {};
      currentLevel.levels = buildClientFiveLevels({
        ...currentLevel,
        grid: res.grid,
        physics: nextBasePhys
      });
      currentLevel.currentStage = stageRef;
      const activeStageEntry = currentLevel.levels[stageRef - 1];
      if (activeStageEntry) {
        activeStageEntry.grid = res.grid.slice();
        currentLevel.grid = res.grid.slice();
        if (activeStageEntry.physics) currentLevel.physics = { ...activeStageEntry.physics };
        if (typeof activeStageEntry.difficultyScale === "number") {
          currentLevel.difficultyScale = activeStageEntry.difficultyScale;
        }
      }
      syncLevelStageUi();
      syncCoachDifficultyUi();
      if ($("coachRequestInput")) $("coachRequestInput").value = "";
      if ($("winQuickAdaptInput")) $("winQuickAdaptInput").value = "";
      closeCoachDrawer(true);
      $("winSheet")?.classList.remove("show", "is-win");
      launchPlay({ showStart: false, openStage: true });
      scheduleSaveSession({ syncAssets: true });
      const cleanCoachHint = stripEmojis(res.hint || "").trim();
      toast(cleanCoachHint ? `${currentLevel.coachTag}: ${cleanCoachHint}` : `Game updated (${currentLevel.coachTag})`);
    } catch (err) {
      if (reqId !== adaptSessionSeq || currentLevel !== levelRef || activeScreen !== "screen3") {
        return;
      }
      if (coachNoteEl) {
        coachNoteEl.textContent = prevCoachNote || T.defaultCoachNotes[levelRef.gameMode] || T.defaultCoachNotes.quest;
        coachNoteEl.classList.toggle("is-safety", prevCoachWasSafety);
      }
      toast(err.message || "Could not adapt game right now");
    } finally {
      for (const [btn, prevText] of savedBtnLabels.entries()) {
        if (btn && prevText != null) btn.textContent = prevText;
      }
      btns.forEach(b => (b.disabled = false));
    }
  }

  $("adaptAutoBtn").addEventListener("click", e => runAdapt("auto", "", e.currentTarget));
  $("winAdaptBtn").addEventListener("click", e => runAdapt("auto", "", e.currentTarget));
  $("adaptEasierBtn").addEventListener("click", e => runAdapt("easier", "", e.currentTarget));
  $("adaptHarderBtn").addEventListener("click", e => runAdapt("harder", "", e.currentTarget));

  function submitCoachRequest() {
    const req = $("coachRequestInput")?.value?.trim() || "";
    if (!req) {
      toast("Tell Coach what you want to change first!");
      $("coachRequestInput")?.focus();
      return;
    }
    runAdapt("auto", req, $("coachRequestBtn"));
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
      runAdapt("auto", req, btn);
    });
  });

  function loadImageElement(src) {
    return new Promise(resolve => {
      if (!src) return resolve(null);
      const img = new Image();
      img.decoding = "async";
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  function drawRoundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawContainedImage(ctx, source, x, y, w, h, pad = 14) {
    if (!source) return false;
    const sw = source.naturalWidth || source.videoWidth || source.width || 640;
    const sh = source.naturalHeight || source.videoHeight || source.height || 420;
    if (!sw || !sh) return false;
    const availW = Math.max(10, w - pad * 2);
    const availH = Math.max(10, h - pad * 2);
    const scale = Math.min(availW / sw, availH / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const dx = x + (w - dw) / 2;
    const dy = y + (h - dh) / 2;
    ctx.drawImage(source, dx, dy, dw, dh);
    return true;
  }

  async function downloadSketchVsGameCard() {
    if (!lastPhotoDataUrl || !currentLevel) {
      toast("Upload or draw a sketch first to export a comparison card!");
      return;
    }
    sfxClick();
    const btn = $("saveComparisonBtn");
    if (btn) btn.disabled = true;
    try {
      const W = 1280;
      const H = 640;
      const out = document.createElement("canvas");
      out.width = W;
      out.height = H;
      const ctx = out.getContext("2d");
      if (!ctx) throw new Error("Canvas unavailable");

      const sketchImg = await loadImageElement(lastPhotoDataUrl);
      const gm = currentLevel.gameMode || "quest";
      const st = TEMPLATE_STYLE[currentLevel.id] || { wall: "#7D4CE0" };
      const svgMarkup = buildSampleMiniSvg(
        currentLevel.grid || ["#####", "#P.F#", "#####"],
        st.wall,
        gm,
        currentLevel
      ).trim();
      const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgMarkup)}`;
      const svgPreviewImg = await loadImageElement(svgDataUrl);

      const renderComposite = (c2d, useLiveCanvas) => {
        const bgGrad = c2d.createLinearGradient(0, 0, W, H);
        bgGrad.addColorStop(0, "#1E1938");
        bgGrad.addColorStop(1, "#2F2557");
        c2d.fillStyle = bgGrad;
        c2d.fillRect(0, 0, W, H);

        c2d.fillStyle = "rgba(167, 141, 230, 0.16)";
        c2d.beginPath();
        c2d.arc(210, 90, 220, 0, Math.PI * 2);
        c2d.fill();
        c2d.beginPath();
        c2d.arc(1070, 550, 240, 0, Math.PI * 2);
        c2d.fill();

        c2d.fillStyle = "#E9E2FF";
        c2d.font = "800 22px 'Plus Jakarta Sans', 'DM Sans', system-ui, sans-serif";
        c2d.textAlign = "left";
        c2d.textBaseline = "middle";
        c2d.fillText("Sketch-to-Play", 44, 42);

        const modeTag = gm === "custom"
          ? stripEmojis(currentLevel.customGame?.genreLabel || "Custom Arcade")
          : T.modeLabels[gm] || gm;
        c2d.fillStyle = "rgba(246, 243, 255, 0.72)";
        c2d.font = "700 15px 'DM Sans', system-ui, sans-serif";
        c2d.textAlign = "right";
        c2d.fillText(`Hand-Drawn Sketch -> ${modeTag}`, W - 44, 42);

        const cardY = 74;
        const cardW = 572;
        const cardH = 514;
        const leftX = 44;
        const rightX = 664;

        // Left Card: Original Sketch
        drawRoundedRectPath(c2d, leftX, cardY, cardW, cardH, 22);
        c2d.fillStyle = "rgba(255, 255, 255, 0.96)";
        c2d.fill();
        c2d.lineWidth = 2;
        c2d.strokeStyle = "rgba(255, 255, 255, 0.35)";
        c2d.stroke();

        c2d.fillStyle = "#2C1A57";
        c2d.font = "800 19px 'Plus Jakarta Sans', 'DM Sans', system-ui, sans-serif";
        c2d.textAlign = "left";
        c2d.fillText("Original Sketch", leftX + 22, cardY + 32);

        drawRoundedRectPath(c2d, leftX + 18, cardY + 56, cardW - 36, cardH - 74, 14);
        c2d.fillStyle = "#FFFFFF";
        c2d.fill();
        c2d.strokeStyle = "rgba(114, 83, 186, 0.18)";
        c2d.lineWidth = 1.5;
        c2d.stroke();
        if (sketchImg) {
          c2d.save();
          drawRoundedRectPath(c2d, leftX + 18, cardY + 56, cardW - 36, cardH - 74, 14);
          c2d.clip();
          drawContainedImage(c2d, sketchImg, leftX + 18, cardY + 56, cardW - 36, cardH - 74, 14);
          c2d.restore();
        }

        // Right Card: Playable Game
        const pal = resolveStagePalette(currentLevel);
        drawRoundedRectPath(c2d, rightX, cardY, cardW, cardH, 22);
        c2d.fillStyle = "rgba(32, 26, 54, 0.95)";
        c2d.fill();
        c2d.lineWidth = 2;
        c2d.strokeStyle = "rgba(167, 141, 230, 0.42)";
        c2d.stroke();

        const gameTitle = stripEmojis(currentLevel.title || "Playable Game").slice(0, 38);
        c2d.fillStyle = "#FFFFFF";
        c2d.font = "800 19px 'Plus Jakarta Sans', 'DM Sans', system-ui, sans-serif";
        c2d.textAlign = "left";
        c2d.fillText(gameTitle, rightX + 22, cardY + 32);

        const viewX = rightX + 18;
        const viewY = cardY + 56;
        const viewW = cardW - 36;
        const viewH = cardH - 74;
        c2d.save();
        drawRoundedRectPath(c2d, viewX, viewY, viewW, viewH, 14);
        c2d.clip();
        const stGrad = c2d.createLinearGradient(viewX, viewY, viewX + viewW, viewY + viewH);
        stGrad.addColorStop(0, pal.bg || "#231F3A");
        stGrad.addColorStop(1, pal.bg2 || "#38305C");
        c2d.fillStyle = stGrad;
        c2d.fillRect(viewX, viewY, viewW, viewH);

        const pCanvas = $("playCanvas");
        if (useLiveCanvas && gm !== "custom" && pCanvas && pCanvas.width > 0 && pCanvas.height > 0) {
          if (currentStageBackdropImg) {
            try {
              c2d.globalAlpha = 0.55;
              c2d.drawImage(currentStageBackdropImg, viewX, viewY, viewW, viewH);
              c2d.globalAlpha = 1;
            } catch {
              c2d.globalAlpha = 1;
            }
          }
          drawContainedImage(c2d, pCanvas, viewX, viewY, viewW, viewH, 12);
        } else if (svgPreviewImg) {
          drawContainedImage(c2d, svgPreviewImg, viewX, viewY, viewW, viewH, 16);
        }
        c2d.restore();

        // Center connector arrow pill
        c2d.beginPath();
        c2d.arc(W / 2, cardY + cardH / 2, 22, 0, Math.PI * 2);
        c2d.fillStyle = "#7D4CE0";
        c2d.fill();
        c2d.lineWidth = 3;
        c2d.strokeStyle = "#FFFFFF";
        c2d.stroke();
        c2d.fillStyle = "#FFFFFF";
        c2d.font = "800 20px system-ui, sans-serif";
        c2d.textAlign = "center";
        c2d.textBaseline = "middle";
        c2d.fillText("→", W / 2, cardY + cardH / 2 + 1);

        c2d.fillStyle = "rgba(246, 243, 255, 0.68)";
        c2d.font = "600 13px 'DM Sans', system-ui, sans-serif";
        c2d.textAlign = "center";
        c2d.fillText("Drawn on paper · Verified solvable · Playable in browser", W / 2, H - 22);
      };

      renderComposite(ctx, true);
      let dataUrl = null;
      try {
        dataUrl = out.toDataURL("image/png");
      } catch {
        const safeOut = document.createElement("canvas");
        safeOut.width = W;
        safeOut.height = H;
        const sCtx = safeOut.getContext("2d");
        renderComposite(sCtx, false);
        dataUrl = safeOut.toDataURL("image/png");
      }

      const a = document.createElement("a");
      a.href = dataUrl;
      a.download = "sketch-vs-game.png";
      document.body.appendChild(a);
      a.click();
      a.remove();
      toast("Saved sketch-vs-game.png!");
    } catch {
      toast("Could not save comparison image right now");
    } finally {
      if (btn) btn.disabled = false;
    }
  }

  $("saveComparisonBtn")?.addEventListener("click", downloadSketchVsGameCard);

  // Share + QR Modal (supports crisp ?sample=<id> v4 QR for all 14 worlds + #lvlz= compressed links)
  let latestShareUrl = window.location.href;
  $("shareBtn").addEventListener("click", async () => {
    if (!currentLevel) return;
    sfxClick();
    lastModalTriggerEl = document.activeElement;
    stopStoryNarration();
    try { game?.pause?.({ silent: true }); } catch {}

    const saveCompBtn = $("saveComparisonBtn");
    if (saveCompBtn) {
      saveCompBtn.hidden = !lastPhotoDataUrl;
    }

    let shareInfo = null;
    try {
      const canUseSampleShortUrl =
        Boolean(currentLevel.id && TEMPLATE_STYLE[currentLevel.id]) &&
        !currentLevel.isModifiedByUser &&
        !currentLevel.coachTag &&
        currentLevel.source !== "gemini" &&
        currentLevel.source !== "shared";
      if (canUseSampleShortUrl) {
        const stg = Math.max(1, Math.min(5, Math.round(Number(currentLevel.currentStage) || 1)));
        const sampleQuery = `?sample=${encodeURIComponent(currentLevel.id)}${stg > 1 ? `&stage=${stg}` : ""}`;
        latestShareUrl = `${window.location.origin}${window.location.pathname}${sampleQuery}`;
        shareInfo = {
          url: latestShareUrl,
          isSampleLink: true,
          compressed: false,
          length: latestShareUrl.length,
          qrLevel: "M",
          qrSafe: true
        };
      } else if (typeof window.SketchAPI.getShareInfo === "function") {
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
    if (window.qrcode && (!shareInfo || shareInfo.qrSafe !== false)) {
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
      qrBox.innerHTML = `<div style="font-size:0.82rem; color:var(--ink-soft); padding:10px 6px;">This custom game is super rich — tap <strong>Copy Link</strong> below to share the full playable link!</div>`;
    }

    if (qrMeta) {
      if (rendered && shareInfo?.isSampleLink) {
        qrMeta.textContent = "Instant scan QR ready for any phone camera.";
        qrMeta.hidden = false;
      } else if (rendered && shareInfo?.compressed) {
        qrMeta.textContent = "Compressed share link ready.";
        qrMeta.hidden = false;
      } else if (!rendered) {
        qrMeta.textContent = "Full game link ready — tap Copy Link below.";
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
    focusDialogFirst($("copyShareBtn") || $("closeQrBtn"));
  });

  function closeQrModal() {
    const modal = $("qrModal");
    if (!modal || !modal.classList.contains("open")) return;
    modal.classList.remove("open");
    if (
      activeScreen === "screen3" &&
      !hasBlockingPlayModal() &&
      !lastCompletedStats
    ) {
      try { game?.resume?.(); } catch {}
    }
    const prev = lastModalTriggerEl;
    lastModalTriggerEl = null;
    restoreDialogFocus(prev);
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
  let pendingAssetSync = false;
  let pendingUrlSync = false;

  function setTabScreenMarker(screenId) {
    try {
      sessionStorage.setItem(TAB_SCREEN_KEY, String(screenId || "screen1"));
    } catch {}
  }

  function getTabScreenMarker() {
    try {
      return sessionStorage.getItem(TAB_SCREEN_KEY) || "";
    } catch {
      return "";
    }
  }

  function isReloadNavigation() {
    try {
      const nav = performance.getEntriesByType?.("navigation")?.[0];
      if (nav && nav.type) return nav.type === "reload";
      if (performance.navigation) return performance.navigation.type === 1;
    } catch {}
    return false;
  }

  function getCurrentUrlShareToken() {
    const rawHash = (window.location.hash || "").trim();
    if (
      rawHash.startsWith("#lvl=") ||
      rawHash.startsWith("#lvlz=") ||
      rawHash.startsWith("#lvl%3D") ||
      rawHash.startsWith("#lvlz%3D")
    ) {
      return rawHash;
    }
    const search = window.location.search || "";
    if (search) {
      try {
        const params = new URLSearchParams(search);
        const rawSample = (params.get("sample") || "").trim().toLowerCase();
        if (rawSample) {
          const stg = Math.max(1, Math.min(5, Math.round(Number(params.get("stage")) || 1)));
          return `?sample=${encodeURIComponent(rawSample)}${stg > 1 ? `&stage=${stg}` : ""}`;
        }
      } catch {}
    }
    return "";
  }

  function compactImageDataUrlForStorage(dataUrl, maxDim = 420) {
    return new Promise(resolve => {
      if (!dataUrl || typeof dataUrl !== "string") return resolve(null);
      if (dataUrl.length <= 75000) return resolve(dataUrl);
      const img = new Image();
      img.decoding = "async";
      img.onload = () => {
        try {
          const w = img.naturalWidth || img.width;
          const h = img.naturalHeight || img.height;
          if (!w || !h) return resolve(null);
          const scale = Math.min(1, maxDim / Math.max(w, h));
          const cw = Math.max(32, Math.round(w * scale));
          const ch = Math.max(32, Math.round(h * scale));
          const c = document.createElement("canvas");
          c.width = cw;
          c.height = ch;
          const ctx = c.getContext("2d");
          if (!ctx) return resolve(null);
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(0, 0, cw, ch);
          ctx.drawImage(img, 0, 0, cw, ch);
          const out = c.toDataURL("image/jpeg", 0.72);
          resolve(out && out.startsWith("data:image/") ? out : null);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = dataUrl;
    });
  }

  function canvasToPngDataUrl(canvas) {
    try {
      if (canvas instanceof HTMLCanvasElement && canvas.width > 0 && canvas.height > 0) {
        const out = canvas.toDataURL("image/png");
        return out && out.startsWith("data:image/png") ? out : null;
      }
    } catch {}
    return null;
  }

  function captureBackdropStorageRef(img) {
    try {
      if (!img || !img.src) return null;
      const attrSrc = img.getAttribute?.("src") || "";
      if (attrSrc.startsWith("/media/worlds/")) return attrSrc;
      if (window.location?.origin && img.src.startsWith(`${window.location.origin}/media/worlds/`)) {
        return img.src.slice(window.location.origin.length);
      }
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) return null;
      const maxDim = 520;
      const scale = Math.min(1, maxDim / Math.max(w, h));
      const cw = Math.max(64, Math.round(w * scale));
      const ch = Math.max(36, Math.round(h * scale));
      const c = document.createElement("canvas");
      c.width = cw;
      c.height = ch;
      const ctx = c.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(img, 0, 0, cw, ch);
      const out = c.toDataURL("image/jpeg", 0.74);
      return out && out.startsWith("data:image/") ? out : null;
    } catch {
      return null;
    }
  }

  function serializeLevelForStorage(level) {
    if (!level || typeof level !== "object") return null;
    const keys = [
      "id", "name", "title", "story", "twist", "theme", "palette",
      "gameMode", "fallbackGenre", "physics", "sprites", "grid",
      "levels", "currentStage", "totalLevels", "_editedStages",
      "fixes", "verification", "heroBox", "goalBox", "sketchNotes",
      "voiceSummary", "customGame", "decision", "interactionId", "stats",
      "coachScale", "difficultyScale", "coachTag", "hint",
      "isModifiedByUser", "source", "model", "buildMs", "note"
    ];
    const out = {};
    for (const k of keys) {
      if (level[k] !== undefined) out[k] = level[k];
    }
    return JSON.parse(JSON.stringify(out));
  }

  function loadPersistedSession() {
    try {
      const raw = localStorage.getItem(ACTIVE_GAME_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object" || !parsed.level || !Array.isArray(parsed.level.grid)) {
        return null;
      }
      if (parsed.level.grid.length < 3) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function loadPersistedAssets() {
    try {
      const raw = localStorage.getItem(ACTIVE_ASSETS_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === "object" ? parsed : null;
    } catch {
      return null;
    }
  }

  function clearPersistedSession() {
    if (saveSessionTimer) {
      clearTimeout(saveSessionTimer);
      saveSessionTimer = null;
    }
    pendingAssetSync = false;
    pendingUrlSync = false;
    syncedSessionUrlToken = "";
    try { localStorage.removeItem(ACTIVE_GAME_KEY); } catch {}
    try { localStorage.removeItem(ACTIVE_ASSETS_KEY); } catch {}
    syncResumeGameBar();
  }

  function flushSaveSessionSync({ syncAssets = false } = {}) {
    if (saveSessionTimer) {
      clearTimeout(saveSessionTimer);
      saveSessionTimer = null;
    }
    if (!currentLevel || !Array.isArray(currentLevel.grid) || currentLevel.grid.length < 3) return;
    const prevSaved = loadPersistedSession();
    const persistedScreen =
      activeScreen === "screen2" || activeScreen === "screen3"
        ? activeScreen
        : prevSaved?.screen === "screen2"
          ? "screen2"
          : "screen3";

    const snapshot = {
      version: 1,
      savedAt: Date.now(),
      screen: persistedScreen,
      cameFromReview: Boolean(cameFromReview),
      stageWaitingToStart: Boolean(stageWaitingToStart),
      heroStyleMode: heroStyleMode || "polished",
      syncedUrlToken: syncedSessionUrlToken || prevSaved?.syncedUrlToken || "",
      level: serializeLevelForStorage(currentLevel),
      originalGrid:
        Array.isArray(originalGrid) && originalGrid.length
          ? originalGrid.map(r => (Array.isArray(r) ? r.join("") : String(r)))
          : (currentLevel.levels?.[0]?.grid || currentLevel.grid || []).slice(),
      editGrid:
        Array.isArray(editGrid) && editGrid.length
          ? editGrid.map(r => (Array.isArray(r) ? r.join("") : String(r)))
          : (currentLevel.grid || []).slice(),
      originalLevelMeta: originalLevelMeta || null
    };

    try {
      localStorage.setItem(ACTIVE_GAME_KEY, JSON.stringify(snapshot));
    } catch {}

    if (syncAssets) {
      const levelKey = computeLevelKey(currentLevel);
      const backdropThemeKey = `${levelKey}::${currentLevel.theme || "pastel"}`;
      const prevAssets = loadPersistedAssets();
      const sameLevelPrev = prevAssets?.levelKey === levelKey ? prevAssets : null;
      const uploadedRef =
        compactUploadedDataUrl ||
        (uploadedDataUrl && uploadedDataUrl.length <= 95000 ? uploadedDataUrl : null) ||
        (uploadedDataUrl ? sameLevelPrev?.uploadedDataUrl || null : null);
      const heroCutoutRef =
        canvasToPngDataUrl(currentHeroCanvas) ||
        (currentHeroCanvas ? sameLevelPrev?.heroCutoutDataUrl || null : null);
      const aiHeroRef =
        canvasToPngDataUrl(currentAiHeroCanvas) ||
        (currentAiHeroCanvas ? sameLevelPrev?.aiHeroDataUrl || null : null);
      const backdropRef =
        captureBackdropStorageRef(currentStageBackdropImg) ||
        (sameLevelPrev?.backdropThemeKey === backdropThemeKey ? sameLevelPrev?.backdropSrc || null : null);

      const assetsPayload = {
        levelKey,
        backdropThemeKey,
        uploadedDataUrl: uploadedRef,
        heroCutoutDataUrl: heroCutoutRef,
        aiHeroDataUrl: aiHeroRef,
        backdropSrc: backdropRef
      };
      try {
        localStorage.setItem(ACTIVE_ASSETS_KEY, JSON.stringify(assetsPayload));
      } catch {
        try {
          localStorage.setItem(
            ACTIVE_ASSETS_KEY,
            JSON.stringify({ ...assetsPayload, backdropSrc: null })
          );
        } catch {
          try { localStorage.removeItem(ACTIVE_ASSETS_KEY); } catch {}
        }
      }
    }

    if (activeScreen === "screen1") {
      syncResumeGameBar();
    }
  }

  async function syncAddressBarShareUrl() {
    if (activeScreen !== "screen2" && activeScreen !== "screen3") return;
    if (!currentLevel || typeof window.SketchAPI?.getShareInfo !== "function") return;
    const seq = ++urlSyncSeq;
    const levelRef = currentLevel;
    try {
      const info = await window.SketchAPI.getShareInfo(levelRef);
      if (seq !== urlSyncSeq || currentLevel !== levelRef) return;
      if (activeScreen !== "screen2" && activeScreen !== "screen3") return;
      const token = info.isSampleLink ? info.query : info.hash;
      if (!token) return;
      lastLoadedShareHash = info.hash || "";
      syncedSessionUrlToken = token;
      const nextRelUrl = `${window.location.pathname}${token}`;
      const curRelUrl = `${window.location.pathname}${window.location.search || ""}${window.location.hash || ""}`;
      if (curRelUrl !== nextRelUrl) {
        try {
          history.replaceState(history.state, "", nextRelUrl);
        } catch {}
      }
      const saved = loadPersistedSession();
      if (saved) {
        saved.syncedUrlToken = token;
        try {
          localStorage.setItem(ACTIVE_GAME_KEY, JSON.stringify(saved));
        } catch {}
      }
    } catch {}
  }

  function scheduleSaveSession({ syncAssets = false, skipUrlSync = false } = {}) {
    if (isRestoringSession || !currentLevel) return;
    if (syncAssets) pendingAssetSync = true;
    if (!skipUrlSync) pendingUrlSync = true;
    if (saveSessionTimer) clearTimeout(saveSessionTimer);
    saveSessionTimer = setTimeout(() => {
      const doAssets = pendingAssetSync;
      const doUrl = pendingUrlSync;
      pendingAssetSync = false;
      pendingUrlSync = false;
      saveSessionTimer = null;
      flushSaveSessionSync({ syncAssets: doAssets });
      if (doUrl) {
        syncAddressBarShareUrl();
      }
    }, 80);
  }

  window.addEventListener("pagehide", () => {
    if (currentLevel) {
      flushSaveSessionSync({ syncAssets: pendingAssetSync });
    }
  });

  window.addEventListener("beforeunload", () => {
    if (currentLevel) {
      flushSaveSessionSync({ syncAssets: pendingAssetSync });
    }
  });

  function syncResumeGameBar() {
    const bar = $("resumeGameBar");
    if (!bar) return;
    const saved = loadPersistedSession();
    if (!saved?.level) {
      bar.hidden = true;
      return;
    }
    const lvl = saved.level;
    const gm = lvl.gameMode || "quest";
    const modeLabel =
      gm === "custom" && lvl.customGame?.genreLabel
        ? stripEmojis(lvl.customGame.genreLabel)
        : T.modeLabels[gm] || gm;
    const stg = Math.max(1, Math.round(Number(lvl.currentStage) || 1));
    const tot = Math.max(1, Math.round(Number(lvl.totalLevels) || 5));
    const titleEl = $("resumeGameTitle");
    const metaEl = $("resumeGameMeta");
    if (titleEl) titleEl.textContent = stripEmojis(lvl.title || "My Sketch Game");
    if (metaEl) metaEl.textContent = `${modeLabel} · Lv ${stg}/${tot}`;
    bar.hidden = false;
  }

  async function restorePersistedSession(saved, { overrideScreen = null, forceStartOverlay = null } = {}) {
    if (!saved?.level || !Array.isArray(saved.level.grid)) return false;
    isRestoringSession = true;
    try {
      cancelPendingBuildUi();
      adaptSessionSeq++;
      heroArtSeq++;

      const level = serializeLevelForStorage(saved.level);
      currentLevel = level;
      ensureLevelStages(currentLevel);
      cameFromReview = Boolean(saved.cameFromReview);
      syncedSessionUrlToken = saved.syncedUrlToken || getCurrentUrlShareToken() || "";
      if (window.location.hash) {
        lastLoadedShareHash = window.location.hash;
      }

      originalLevelMeta = saved.originalLevelMeta || {
        gameMode: currentLevel.gameMode || "quest",
        physics: currentLevel.levels?.[0]?.physics
          ? { ...currentLevel.levels[0].physics }
          : currentLevel.physics
            ? { ...currentLevel.physics }
            : null,
        sprites: currentLevel.sprites ? { ...currentLevel.sprites } : null
      };
      lastCompletedStats = null;

      const baseOrigRows =
        Array.isArray(saved.originalGrid) && saved.originalGrid.length
          ? saved.originalGrid
          : currentLevel.levels?.[0]?.grid || currentLevel.grid;
      originalGrid = baseOrigRows.map(r => [...String(r)]);

      const baseEditRows =
        Array.isArray(saved.editGrid) && saved.editGrid.length
          ? saved.editGrid
          : currentLevel.grid;
      editGrid = baseEditRows.map(r => [...String(r)]);
      gridEdited = false;
      modeChanged = false;

      // Restore cached sketch photo, cutout hero, AI sprite, and world backdrop if matching
      const levelKey = computeLevelKey(currentLevel);
      const assets = loadPersistedAssets();
      const matchingAssets = assets && assets.levelKey === levelKey ? assets : null;

      uploadedDataUrl = matchingAssets?.uploadedDataUrl || null;
      lastPhotoDataUrl = uploadedDataUrl;
      compactUploadedDataUrl = uploadedDataUrl;
      currentDefaultHeroCanvas = null;
      currentHeroCanvas = null;
      currentAiHeroCanvas = null;
      aiHeroGenerating = false;
      restoredBackdropImg = null;
      restoredBackdropKey = "";

      const assetPromises = [];
      if (matchingAssets?.heroCutoutDataUrl) {
        assetPromises.push(
          dataUrlToHeroCanvas(matchingAssets.heroCutoutDataUrl).then(c => {
            if (c) {
              if (c.dataset) c.dataset.source = "sketch-cutout";
              currentHeroCanvas = c;
            }
          })
        );
      }
      if (matchingAssets?.aiHeroDataUrl) {
        assetPromises.push(
          dataUrlToHeroCanvas(matchingAssets.aiHeroDataUrl).then(c => {
            if (c) {
              if (c.dataset && !c.dataset.source) c.dataset.source = "ai-character";
              currentAiHeroCanvas = c;
            }
          })
        );
      }
      if (matchingAssets?.backdropSrc) {
        assetPromises.push(
          loadImageElement(matchingAssets.backdropSrc).then(img => {
            if (img && img.src) {
              restoredBackdropImg = img;
              restoredBackdropKey =
                matchingAssets.backdropThemeKey || `${levelKey}::${currentLevel.theme || "pastel"}`;
            }
          })
        );
      }
      if (assetPromises.length) {
        await Promise.all(assetPromises);
      }

      if (saved.heroStyleMode === "sketch" && currentHeroCanvas) {
        heroStyleMode = "sketch";
      } else if (saved.heroStyleMode === "ai" && currentAiHeroCanvas) {
        heroStyleMode = "ai";
      } else {
        heroStyleMode = "polished";
      }
      useCustomHeroCutout = heroStyleMode === "sketch" && Boolean(currentHeroCanvas);

      showValidateNote("");
      applyTheme(currentLevel.theme || "pastel");
      const modeSel = $("editModeSelect");
      if (modeSel) {
        const customOpt = modeSel.querySelector('option[value="custom"]');
        if (customOpt) customOpt.disabled = !currentLevel.customGame?.code;
        modeSel.value = currentLevel.gameMode || "quest";
      }
      syncLevelStageUi();
      hydrateDefaultHero(currentLevel);
      syncCharacterStyleUi();

      if (!currentHeroCanvas && currentLevel.heroBox && uploadedDataUrl && window.SketchDoodle?.cutout) {
        window.SketchDoodle.cutout(uploadedDataUrl, currentLevel.heroBox)
          .then(c => {
            if (currentLevel === level && c) {
              if (c.dataset) c.dataset.source = "sketch-cutout";
              currentHeroCanvas = c;
              syncCharacterStyleUi();
            }
          })
          .catch(() => {});
      }

      const targetScreen = overrideScreen || (saved.screen === "screen2" ? "screen2" : "screen3");
      if (targetScreen === "screen2") {
        goStep(2);
      } else {
        const showStart =
          forceStartOverlay !== null ? Boolean(forceStartOverlay) : Boolean(saved.stageWaitingToStart);
        goStep(3, { showStart });
      }
    } finally {
      isRestoringSession = false;
    }
    scheduleSaveSession({ syncAssets: false });
    return true;
  }

  $("resumePlayBtn")?.addEventListener("click", () => {
    sfxClick();
    const saved = loadPersistedSession();
    if (saved) restorePersistedSession(saved, { overrideScreen: "screen3", forceStartOverlay: false });
  });

  $("resumeEditBtn")?.addEventListener("click", () => {
    sfxClick();
    const saved = loadPersistedSession();
    if (saved) {
      saved.cameFromReview = true;
      restorePersistedSession(saved, { overrideScreen: "screen2" });
    }
  });

  $("resumeDismissBtn")?.addEventListener("click", () => {
    sfxClick();
    clearPersistedSession();
    toast("Cleared saved game");
  });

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
      acceptLevel(shared, null, { skipReview: true, showStart: true });
      toast("Loaded shared game");
      return true;
    }
    return false;
  }

  window.addEventListener("hashchange", () => {
    loadSharedHashIfPresent();
  });

  window.addEventListener("sketchmedia:ready", () => {
    refreshAllMascotPoses();
    if (currentLevel && !currentDefaultHeroCanvas) {
      hydrateDefaultHero(currentLevel);
    }
    const trailerBtn = $("winTrailerBtn");
    if (trailerBtn && !trailerBtn.disabled) {
      trailerBtn.hidden = !Boolean(window.SketchMedia?.available?.trailer);
    }
  });

  function loadSharedSampleParamIfPresent() {
    const search = window.location.search || "";
    if (!search) return false;
    try {
      const params = new URLSearchParams(search);
      const rawSample = (params.get("sample") || "").trim().toLowerCase();
      if (!rawSample) return false;
      const matched = samples.find(s => String(s.id || "").toLowerCase() === rawSample);
      if (!matched) return false;
      const rawStage = Number(params.get("stage"));
      const initialStage = Number.isFinite(rawStage) && rawStage >= 1 ? Math.min(5, Math.round(rawStage)) : 1;
      acceptLevel(cloneSampleLevel(matched), null, {
        skipReview: true,
        showStart: true,
        initialStage,
        keepUrlQuery: true
      });
      return true;
    } catch {
      return false;
    }
  }

  (async () => {
    const bootTabScreen = getTabScreenMarker();
    const bootReload = isReloadNavigation();
    const bootUrlToken = getCurrentUrlShareToken();
    const saved = loadPersistedSession();

    document.querySelector(".hud-chip.deaths")?.classList.add("hud-stat-deaths");
    refreshAllMascotPoses();
    initHomeHeroVideo();
    initDailyChallenge();
    syncIdeaClearBtn();
    syncHomeStickerPill();

    const isOwnReload =
      Boolean(saved) &&
      bootReload &&
      (bootTabScreen === "screen2" ||
        bootTabScreen === "screen3" ||
        (!bootTabScreen && (saved.screen === "screen2" || saved.screen === "screen3"))) &&
      (!bootUrlToken || !saved.syncedUrlToken || bootUrlToken === saved.syncedUrlToken);

    const isMatchingSavedUrl =
      Boolean(saved) &&
      Boolean(bootUrlToken) &&
      Boolean(saved.syncedUrlToken) &&
      bootUrlToken === saved.syncedUrlToken;

    if (isOwnReload || isMatchingSavedUrl) {
      const keepSavedScreen =
        isOwnReload || bootTabScreen === "screen2" || bootTabScreen === "screen3";
      const targetScreen = keepSavedScreen ? saved.screen : "screen3";
      const forceStart = !keepSavedScreen && targetScreen === "screen3" ? true : null;
      await Promise.all([
        restorePersistedSession(saved, { overrideScreen: targetScreen, forceStartOverlay: forceStart }),
        loadSamples()
      ]);
      return;
    }

    const [loadedHash] = await Promise.all([
      loadSharedHashIfPresent(),
      loadSamples()
    ]);
    const loadedSample = !loadedHash ? loadSharedSampleParamIfPresent() : false;
    if (!loadedHash && !loadedSample) {
      setTabScreenMarker("screen1");
      syncResumeGameBar();
    }
  })();
})();
