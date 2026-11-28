/**
 * Sketch-to-Play Web Audio Sound Effects Synthesizer (window.SketchSFX)
 * Zero external files, zero dependencies. Unlocks after first user gesture,
 * keeps output gentle, and persists mute state in localStorage.
 */
(function (global) {
  const STORAGE_KEY = "sketch-to-play:muted";
  const MASTER_GAIN = 0.18;
  const DEBOUNCE_MS = 55;
  const COIN_DEBOUNCE_MS = 30;
  const RESUME_PLAY_WINDOW_MS = 220;
  const COIN_STREAK_WINDOW_MS = 2500;
  const COIN_STREAK_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];

  let audioCtx = null;
  let masterNode = null;
  let unlocked = false;
  let muted = false;
  let coinStreak = 0;
  let lastCoinTs = 0;
  let activeVolMult = 1;
  const lastPlayed = Object.create(null);

  function nowMs() {
    return typeof performance !== "undefined" && typeof performance.now === "function"
      ? performance.now()
      : Date.now();
  }

  try {
    muted = global.localStorage?.getItem(STORAGE_KEY) === "1";
  } catch {
    muted = false;
  }

  function ensureContext() {
    if (audioCtx) {
      if (audioCtx.state === "closed") {
        audioCtx = null;
        masterNode = null;
      } else {
        if (unlocked && audioCtx.state !== "running" && typeof audioCtx.resume === "function") {
          audioCtx.resume().catch(() => {});
        }
        return audioCtx;
      }
    }
    const Ctor = global.AudioContext || global.webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
      masterNode = audioCtx.createGain();
      masterNode.gain.value = muted ? 0 : MASTER_GAIN;
      if (typeof audioCtx.createDynamicsCompressor === "function") {
        try {
          const comp = audioCtx.createDynamicsCompressor();
          comp.threshold.value = -14;
          comp.knee.value = 18;
          comp.ratio.value = 6;
          comp.attack.value = 0.005;
          comp.release.value = 0.12;
          masterNode.connect(comp);
          comp.connect(audioCtx.destination);
        } catch {
          masterNode.connect(audioCtx.destination);
        }
      } else {
        masterNode.connect(audioCtx.destination);
      }
      if (audioCtx.state !== "running" && typeof audioCtx.resume === "function") {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      audioCtx = null;
      masterNode = null;
      return null;
    }
  }

  function unlockFromGesture() {
    unlocked = true;
    const ctx = ensureContext();
    if (ctx && ctx.state !== "running" && typeof ctx.resume === "function") {
      ctx.resume().catch(() => {});
    }
  }

  if (global.addEventListener) {
    const opts = { capture: true, passive: true };
    // Keep lightweight passive gesture handler so mobile Safari/Chrome re-unlocks after tab switches
    const onGesture = () => {
      if (unlocked && (!audioCtx || audioCtx.state === "running")) return;
      unlockFromGesture();
    };
    global.addEventListener("pointerdown", onGesture, opts);
    global.addEventListener("keydown", onGesture, opts);
    global.addEventListener("touchstart", onGesture, opts);
    global.addEventListener("click", onGesture, opts);
  }
  if (typeof document !== "undefined" && document.addEventListener) {
    document.addEventListener("visibilitychange", () => {
      if (
        !document.hidden &&
        unlocked &&
        !muted &&
        audioCtx &&
        audioCtx.state !== "running" &&
        audioCtx.state !== "closed"
      ) {
        audioCtx.resume().catch(() => {});
      }
    });
  }

  function tone(
    ctx,
    { type = "sine", freqStart, freqEnd, start = 0, dur = 0.12, gain = 0.8, filterFreq = null }
  ) {
    const t0 = ctx.currentTime + start;
    const t1 = t0 + dur;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const peakGain = Math.max(0.001, gain * activeVolMult);
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t1);
    }
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.014, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    let filter = null;
    if (filterFreq && typeof ctx.createBiquadFilter === "function") {
      filter = ctx.createBiquadFilter();
      filter.type = "lowpass";
      filter.frequency.setValueAtTime(filterFreq, t0);
      osc.connect(filter);
      filter.connect(env);
    } else {
      osc.connect(env);
    }

    env.connect(masterNode);
    osc.onended = () => {
      try {
        osc.disconnect();
        if (filter) filter.disconnect();
        env.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };
    osc.start(t0);
    osc.stop(t1 + 0.015);
  }

  function jitter(freq, spread = 0.015) {
    return freq * (1 + (Math.random() * 2 - 1) * spread);
  }

  function resolvePitch(opts) {
    const raw =
      typeof opts === "number"
        ? opts
        : opts && typeof opts === "object" && typeof opts.pitch === "number"
          ? opts.pitch
          : null;
    if (raw === null || !Number.isFinite(raw) || raw <= 0) return null;
    return Math.max(0.5, Math.min(2.5, raw));
  }

  function resolveVolume(opts) {
    if (!opts || typeof opts !== "object" || typeof opts.volume !== "number") return 1;
    if (!Number.isFinite(opts.volume)) return 1;
    if (opts.volume <= 0) return 0;
    return Math.max(0.08, Math.min(1.2, opts.volume));
  }

  const SOUNDS = {
    coin(ctx, pitchMult = null) {
      const now = nowMs();
      let baseMult = pitchMult;
      if (baseMult === null) {
        if (lastCoinTs && now - lastCoinTs <= COIN_STREAK_WINDOW_MS) {
          coinStreak = Math.min(COIN_STREAK_SEMITONES.length - 1, coinStreak + 1);
        } else {
          coinStreak = 0;
        }
        baseMult = Math.pow(2, COIN_STREAK_SEMITONES[coinStreak] / 12);
      }
      lastCoinTs = now;
      const s = jitter(baseMult, 0.01);
      tone(ctx, { type: "triangle", freqStart: 987.77 * s, freqEnd: 987.77 * s, start: 0, dur: 0.075, gain: 0.72 });
      tone(ctx, { type: "sine", freqStart: 1318.51 * s, freqEnd: 1318.51 * s, start: 0.06, dur: 0.17, gain: 0.82 });
      tone(ctx, { type: "sine", freqStart: 1975.53 * s, freqEnd: 1975.53 * s, start: 0.065, dur: 0.11, gain: 0.22 });
      if (baseMult >= 1.45) {
        // Extra crystalline shimmer overtone for 4x+ combo streaks
        tone(ctx, { type: "sine", freqStart: 2637.02 * Math.min(1.5, s * 0.75), freqEnd: 2637.02 * Math.min(1.5, s * 0.75), start: 0.095, dur: 0.12, gain: 0.16 });
      }
    },
    jump(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      tone(ctx, { type: "triangle", freqStart: 240 * p, freqEnd: 560 * p, start: 0, dur: 0.135, gain: 0.78 });
      tone(ctx, { type: "sine", freqStart: 360 * p, freqEnd: 720 * p, start: 0.02, dur: 0.1, gain: 0.25 });
    },
    laser(ctx, pitchMult = null) {
      const s = jitter(pitchMult ?? 1, 0.025);
      tone(ctx, {
        type: "sawtooth",
        freqStart: 900 * s,
        freqEnd: 220 * s,
        start: 0,
        dur: 0.095,
        gain: 0.42,
        filterFreq: 2100
      });
      tone(ctx, { type: "sine", freqStart: 640 * s, freqEnd: 190 * s, start: 0.008, dur: 0.085, gain: 0.36 });
    },
    hurt(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      tone(ctx, {
        type: "sawtooth",
        freqStart: 245 * p,
        freqEnd: 105 * p,
        start: 0,
        dur: 0.16,
        gain: 0.44,
        filterFreq: 880
      });
      tone(ctx, { type: "triangle", freqStart: 175 * p, freqEnd: 82 * p, start: 0.04, dur: 0.18, gain: 0.62 });
    },
    boost(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      tone(ctx, { type: "triangle", freqStart: 330 * p, freqEnd: 780 * p, start: 0, dur: 0.15, gain: 0.62 });
      tone(ctx, { type: "sine", freqStart: 495 * p, freqEnd: 1046.5 * p, start: 0.04, dur: 0.17, gain: 0.52 });
    },
    win(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        tone(ctx, {
          type: "triangle",
          freqStart: f * p,
          freqEnd: f * p,
          start: i * 0.088,
          dur: i === 3 ? 0.3 : 0.12,
          gain: 0.72
        });
      });
      tone(ctx, { type: "sine", freqStart: 783.99 * p, freqEnd: 1046.5 * p, start: 0.26, dur: 0.28, gain: 0.4 });
      tone(ctx, { type: "sine", freqStart: 1567.98 * p, freqEnd: 1567.98 * p, start: 0.28, dur: 0.22, gain: 0.2 });
    },
    click(ctx, pitchMult = null) {
      const s = jitter(pitchMult ?? 1, 0.02);
      tone(ctx, { type: "sine", freqStart: 580 * s, freqEnd: 350 * s, start: 0, dur: 0.038, gain: 0.4 });
    }
  };

  const SOUND_ALIASES = {
    dash: "boost",
    leap: "boost",
    vault: "boost",
    turbo: "boost",
    whoosh: "boost",
    swoosh: "boost",
    checkpoint: "boost",
    powerup: "boost",
    unlock: "boost",
    gate: "boost",
    shield: "boost",
    combo: "boost",
    levelup: "win",
    fanfare: "win",
    yay: "win",
    stomp: "jump",
    bounce: "jump",
    flap: "jump",
    hop: "jump",
    spring: "jump",
    shoot: "laser",
    fire: "laser",
    zap: "laser",
    splash: "laser",
    pop: "click",
    tick: "click",
    countdown: "click",
    select: "click",
    start: "click",
    hit: "hurt",
    crash: "hurt",
    thud: "hurt",
    boom: "hurt",
    explode: "hurt",
    fail: "hurt",
    gameover: "hurt",
    lose: "hurt",
    oof: "hurt",
    victory: "win",
    clear: "win",
    goal: "win",
    tap: "click",
    bump: "click",
    retry: "click",
    resume: "click",
    ding: "coin",
    chime: "coin",
    star: "coin",
    key: "coin",
    pearl: "coin",
    gem: "coin",
    score: "coin",
    point: "coin",
    bonus: "coin",
    collect: "coin",
    pickup: "coin"
  };

  function runSynthSafe(ctx, synth, pitchMult, volMult = 1) {
    const prevVol = activeVolMult;
    activeVolMult = volMult;
    try {
      synth(ctx, pitchMult);
    } catch {
      // Never break gameplay on audio hiccups
    } finally {
      activeVolMult = prevVol;
    }
  }

  const api = {
    get muted() {
      return muted;
    },
    set muted(val) {
      api.setMuted(val);
    },
    setMuted(on) {
      muted = Boolean(on);
      try {
        global.localStorage?.setItem(STORAGE_KEY, muted ? "1" : "0");
      } catch {
        // Ignore storage errors (private mode, sandboxed iframe, etc.)
      }
      if (!muted && unlocked) {
        ensureContext();
      }
      if (masterNode && audioCtx) {
        try {
          const t = audioCtx.currentTime;
          masterNode.gain.cancelScheduledValues?.(t);
          masterNode.gain.setValueAtTime(masterNode.gain.value, t);
          masterNode.gain.linearRampToValueAtTime(muted ? 0 : MASTER_GAIN, t + 0.015);
        } catch {
          masterNode.gain.value = muted ? 0 : MASTER_GAIN;
        }
      }
    },
    unlock() {
      unlockFromGesture();
    },
    resetCoinStreak() {
      coinStreak = 0;
      lastCoinTs = 0;
    },
    play(name, opts) {
      if (muted || !unlocked || typeof name !== "string") return;
      if (typeof document !== "undefined" && document.hidden) return;
      const rawKey = name.trim().toLowerCase();
      const key = SOUNDS[rawKey] ? rawKey : SOUND_ALIASES[rawKey] || rawKey;
      const synth = SOUNDS[key];
      if (!synth) return;
      const now = nowMs();
      const debounce = key === "coin" ? COIN_DEBOUNCE_MS : DEBOUNCE_MS;
      if (lastPlayed[key] && now - lastPlayed[key] < debounce) return;
      lastPlayed[key] = now;
      const pitchMult = resolvePitch(opts);
      const volMult = resolveVolume(opts);
      if (volMult <= 0) return;
      const ctx = ensureContext();
      if (!ctx) return;
      if (ctx.state === "running") {
        runSynthSafe(ctx, synth, pitchMult, volMult);
      } else if (typeof ctx.resume === "function") {
        const requestedAt = now;
        ctx
          .resume()
          .then(() => {
            if (!muted && ctx.state === "running" && nowMs() - requestedAt < RESUME_PLAY_WINDOW_MS) {
              runSynthSafe(ctx, synth, pitchMult, volMult);
            }
          })
          .catch(() => {});
      }
    }
  };

  global.SketchSFX = api;
})(window);
