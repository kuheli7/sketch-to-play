/**
 * Sketch-to-Play Web Audio Sound Effects Synthesizer 2.0 (window.SketchSFX)
 * Zero external files, zero dependencies. Unlocks after first user gesture,
 * keeps output gentle via DynamicsCompressorNode, caches a 1-pole smoothed
 * tactile noise buffer per AudioContext, supports swept BiquadFilterNode +
 * safe StereoPannerNode, and persists mute state in localStorage.
 */
(function (global) {
  const STORAGE_KEY = "sketch-to-play:muted";
  const MASTER_GAIN = 0.18;
  const DEBOUNCE_MS = 55;
  const COIN_SHINE_MAX_HZ = 3520;
  const PAN_LIMIT = 0.65;
  const RESUME_PLAY_WINDOW_MS = 220;
  const COIN_STREAK_WINDOW_MS = 2500;
  const COIN_STREAK_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];

  const SOUND_DEBOUNCE_MS = {
    coin: 30,
    jump: 55,
    laser: 45,
    hurt: 55,
    boost: 55,
    win: 55,
    click: 35,
    place: 32,
    flip: 28,
    dash: 50,
    stomp: 45
  };

  let audioCtx = null;
  let masterNode = null;
  let noiseBufCtx = null;
  let noiseBuf = null;
  let unlocked = false;
  let muted = false;
  let coinStreak = 0;
  let lastCoinTs = 0;
  let activeVolMult = 1;
  let activePanOffset = 0;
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
        noiseBufCtx = null;
        noiseBuf = null;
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

  function safeHz(ctx, val, fallback = 220) {
    const n = Number(val);
    const maxHz = Math.min(18000, Math.max(4000, (Number(ctx?.sampleRate) || 44100) * 0.45));
    if (!Number.isFinite(n) || n <= 0) {
      return Math.max(24, Math.min(maxHz, fallback));
    }
    return Math.max(24, Math.min(maxHz, n));
  }

  function clampPan(val) {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-PAN_LIMIT, Math.min(PAN_LIMIT, n));
  }

  function getNoiseBuffer(ctx) {
    if (noiseBuf && noiseBufCtx === ctx) return noiseBuf;
    if (!ctx || typeof ctx.createBuffer !== "function") return null;
    try {
      const sampleRate = Math.max(8000, Number(ctx.sampleRate) || 44100);
      const length = Math.max(1, Math.floor(sampleRate * 0.35));
      const buf = ctx.createBuffer(1, length, sampleRate);
      const data = buf.getChannelData(0);
      let prev = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        // 1-pole smoothed warm studio texture (avoids harsh white-noise hiss)
        prev = prev * 0.58 + white * 0.42;
        data[i] = Math.max(-1, Math.min(1, prev * 1.35));
      }
      noiseBufCtx = ctx;
      noiseBuf = buf;
      return buf;
    } catch {
      return null;
    }
  }

  function connectVoiceChain(
    ctx,
    srcNode,
    envNode,
    { t0, t1, filterType = "lowpass", filterFreq = null, filterEnd = null, filterQ = 1.0, pan = 0 }
  ) {
    let filter = null;
    if (filterFreq && typeof ctx.createBiquadFilter === "function") {
      try {
        filter = ctx.createBiquadFilter();
        filter.type = filterType || "lowpass";
        const f0 = safeHz(ctx, filterFreq, 1200);
        if (typeof filter.frequency?.setValueAtTime === "function") {
          filter.frequency.setValueAtTime(f0, t0);
        } else if (filter.frequency) {
          filter.frequency.value = f0;
        }
        if (
          filterEnd &&
          filterEnd !== filterFreq &&
          typeof filter.frequency?.exponentialRampToValueAtTime === "function"
        ) {
          const f1 = safeHz(ctx, filterEnd, f0);
          if (f1 !== f0) {
            filter.frequency.exponentialRampToValueAtTime(f1, t1);
          }
        }
        if (filterQ != null && Number.isFinite(filterQ) && filterQ > 0 && filter.Q) {
          if (typeof filter.Q.setValueAtTime === "function") {
            filter.Q.setValueAtTime(filterQ, t0);
          } else {
            filter.Q.value = filterQ;
          }
        }
      } catch {
        filter = null;
      }
    }

    if (filter) {
      srcNode.connect(filter);
      filter.connect(envNode);
    } else {
      srcNode.connect(envNode);
    }

    let panner = null;
    const netPan = clampPan((Number(pan) || 0) + activePanOffset);
    if (Math.abs(netPan) > 0.0005 && typeof ctx.createStereoPanner === "function") {
      try {
        panner = ctx.createStereoPanner();
        if (panner.pan) {
          if (typeof panner.pan.setValueAtTime === "function") {
            panner.pan.setValueAtTime(netPan, t0);
          } else {
            panner.pan.value = netPan;
          }
        }
      } catch {
        panner = null;
      }
    }

    if (panner) {
      envNode.connect(panner);
      panner.connect(masterNode);
    } else {
      envNode.connect(masterNode);
    }

    srcNode.onended = () => {
      try {
        srcNode.disconnect();
        if (filter) filter.disconnect();
        envNode.disconnect();
        if (panner) panner.disconnect();
      } catch {
        // Ignore already-disconnected nodes
      }
    };
  }

  function tone(
    ctx,
    {
      type = "sine",
      freqStart,
      freqEnd,
      start = 0,
      dur = 0.12,
      gain = 0.8,
      filterType = "lowpass",
      filterFreq = null,
      filterEnd = null,
      filterQ = 1.0,
      pan = 0
    }
  ) {
    const safeDur = Math.max(0.008, Number(dur) || 0.12);
    const t0 = ctx.currentTime + Math.max(0, Number(start) || 0);
    const t1 = t0 + safeDur;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const peakGain = Math.max(0.0005, (Number(gain) || 0.001) * activeVolMult);

    osc.type = type === "sawtooth" || type === "triangle" ? type : "sine";
    const f0 = safeHz(ctx, freqStart, 220);
    osc.frequency.setValueAtTime(f0, t0);
    if (freqEnd && freqEnd !== freqStart) {
      const f1 = safeHz(ctx, freqEnd, f0);
      if (f1 !== f0) {
        osc.frequency.exponentialRampToValueAtTime(f1, t1);
      }
    }

    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.014, safeDur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    connectVoiceChain(ctx, osc, env, {
      t0,
      t1,
      filterType,
      filterFreq,
      filterEnd,
      filterQ,
      pan
    });

    osc.start(t0);
    osc.stop(t1 + 0.015);
  }

  function noiseBurst(
    ctx,
    {
      start = 0,
      dur = 0.04,
      gain = 0.14,
      filterType = "bandpass",
      filterFreq = 1200,
      filterEnd = null,
      filterQ = 1.6,
      pan = 0
    }
  ) {
    if (typeof ctx.createBufferSource !== "function") return;
    const buf = getNoiseBuffer(ctx);
    if (!buf) return;

    const safeDur = Math.max(0.008, Math.min(0.32, Number(dur) || 0.04));
    const t0 = ctx.currentTime + Math.max(0, Number(start) || 0);
    const t1 = t0 + safeDur;
    const src = ctx.createBufferSource();
    const env = ctx.createGain();
    const peakGain = Math.max(0.0005, (Number(gain) || 0.001) * activeVolMult);

    src.buffer = buf;
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(peakGain, t0 + Math.min(0.006, safeDur * 0.22));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);

    connectVoiceChain(ctx, src, env, {
      t0,
      t1,
      filterType,
      filterFreq,
      filterEnd,
      filterQ,
      pan
    });

    const maxOffset = Math.max(0, 0.33 - safeDur);
    const offset = maxOffset > 0 ? Math.random() * maxOffset : 0;
    src.start(t0, offset);
    src.stop(t1 + 0.01);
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

  function resolvePan(opts) {
    if (!opts || typeof opts !== "object" || typeof opts.pan !== "number") return 0;
    return clampPan(opts.pan);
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
      const fOnset = Math.min(COIN_SHINE_MAX_HZ, 987.77 * s);
      const fBell = Math.min(COIN_SHINE_MAX_HZ, 1318.51 * s);
      const fHarm = Math.min(COIN_SHINE_MAX_HZ, 1975.53 * s);
      tone(ctx, {
        type: "triangle",
        freqStart: fOnset,
        freqEnd: fOnset,
        start: 0,
        dur: 0.075,
        gain: 0.7,
        filterFreq: 3800,
        pan: -0.08
      });
      tone(ctx, {
        type: "sine",
        freqStart: fBell,
        freqEnd: fBell,
        start: 0.058,
        dur: 0.17,
        gain: 0.8,
        pan: 0.08
      });
      tone(ctx, {
        type: "sine",
        freqStart: fHarm,
        freqEnd: fHarm,
        start: 0.065,
        dur: 0.11,
        gain: 0.2,
        pan: -0.08
      });
      if (baseMult >= 1.45) {
        // Crystalline shimmer overtone for 4x+ combo streaks, strictly capped <= 3520 Hz
        const fShimmer = Math.min(COIN_SHINE_MAX_HZ, 2637.02 * Math.min(1.5, s * 0.75));
        tone(ctx, {
          type: "sine",
          freqStart: fShimmer,
          freqEnd: fShimmer,
          start: 0.095,
          dur: 0.12,
          gain: 0.15,
          pan: 0.08
        });
      }
    },
    jump(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      tone(ctx, {
        type: "triangle",
        freqStart: 240 * p,
        freqEnd: 560 * p,
        start: 0,
        dur: 0.135,
        gain: 0.76,
        filterFreq: 2800
      });
      tone(ctx, {
        type: "sine",
        freqStart: 360 * p,
        freqEnd: 720 * p,
        start: 0.02,
        dur: 0.1,
        gain: 0.25
      });
      noiseBurst(ctx, {
        start: 0,
        dur: 0.032,
        gain: 0.11,
        filterType: "bandpass",
        filterFreq: 950 * p,
        filterQ: 1.8
      });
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
        filterType: "lowpass",
        filterFreq: 2600,
        filterEnd: 480,
        filterQ: 1.8
      });
      tone(ctx, {
        type: "sine",
        freqStart: 640 * s,
        freqEnd: 190 * s,
        start: 0.008,
        dur: 0.085,
        gain: 0.36
      });
    },
    hurt(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      tone(ctx, {
        type: "sawtooth",
        freqStart: 245 * p,
        freqEnd: 105 * p,
        start: 0,
        dur: 0.16,
        gain: 0.42,
        filterType: "lowpass",
        filterFreq: 760,
        filterEnd: 190,
        filterQ: 1.2
      });
      tone(ctx, {
        type: "triangle",
        freqStart: 175 * p,
        freqEnd: 82 * p,
        start: 0.035,
        dur: 0.175,
        gain: 0.56,
        filterFreq: 680
      });
      tone(ctx, {
        type: "sine",
        freqStart: 115 * p,
        freqEnd: 58 * p,
        start: 0,
        dur: 0.09,
        gain: 0.34
      });
    },
    boost(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      tone(ctx, {
        type: "triangle",
        freqStart: 330 * p,
        freqEnd: 780 * p,
        start: 0,
        dur: 0.15,
        gain: 0.58,
        filterFreq: 3200,
        pan: -0.08
      });
      tone(ctx, {
        type: "sine",
        freqStart: 415.3 * p,
        freqEnd: 987.77 * p,
        start: 0.02,
        dur: 0.155,
        gain: 0.2,
        pan: 0.12
      });
      tone(ctx, {
        type: "sine",
        freqStart: 495 * p,
        freqEnd: 1046.5 * p,
        start: 0.04,
        dur: 0.17,
        gain: 0.48,
        pan: -0.04
      });
      noiseBurst(ctx, {
        start: 0.01,
        dur: 0.14,
        gain: 0.09,
        filterType: "bandpass",
        filterFreq: 1100 * p,
        filterEnd: 2300 * p,
        filterQ: 1.5
      });
    },
    win(ctx, pitchMult = null) {
      const p = pitchMult ?? 1;
      const arp = [523.25, 659.25, 783.99, 1046.5];
      const arpPans = [-0.14, -0.05, 0.06, 0.14];
      arp.forEach((f, i) => {
        tone(ctx, {
          type: "triangle",
          freqStart: f * p,
          freqEnd: f * p,
          start: i * 0.082,
          dur: i === 3 ? 0.34 : 0.13,
          gain: i === 3 ? 0.62 : 0.66,
          filterFreq: 2800,
          pan: arpPans[i]
        });
      });
      // Warm stereo Cmaj9 studio chord pad blooming at 0.246s
      tone(ctx, {
        type: "triangle",
        freqStart: 329.63 * p,
        freqEnd: 329.63 * p,
        start: 0.246,
        dur: 0.42,
        gain: 0.32,
        filterFreq: 2200,
        pan: -0.18
      });
      tone(ctx, {
        type: "sine",
        freqStart: 392.0 * p,
        freqEnd: 392.0 * p,
        start: 0.246,
        dur: 0.42,
        gain: 0.3,
        pan: 0
      });
      tone(ctx, {
        type: "triangle",
        freqStart: 587.33 * p,
        freqEnd: 587.33 * p,
        start: 0.246,
        dur: 0.42,
        gain: 0.26,
        filterFreq: 2600,
        pan: 0.18
      });
      tone(ctx, {
        type: "sine",
        freqStart: 783.99 * p,
        freqEnd: 1046.5 * p,
        start: 0.256,
        dur: 0.38,
        gain: 0.26,
        filterFreq: 2800,
        pan: -0.06
      });
      tone(ctx, {
        type: "sine",
        freqStart: Math.min(COIN_SHINE_MAX_HZ, 1567.98 * p),
        freqEnd: Math.min(COIN_SHINE_MAX_HZ, 1567.98 * p),
        start: 0.276,
        dur: 0.32,
        gain: 0.14,
        filterFreq: 2800,
        pan: 0.08
      });
    },
    click(ctx, pitchMult = null) {
      const s = jitter(pitchMult ?? 1, 0.02);
      tone(ctx, {
        type: "sine",
        freqStart: 680 * s,
        freqEnd: 360 * s,
        start: 0,
        dur: 0.028,
        gain: 0.36
      });
      tone(ctx, {
        type: "triangle",
        freqStart: 1420 * s,
        freqEnd: 720 * s,
        start: 0,
        dur: 0.018,
        gain: 0.11,
        filterFreq: 2200
      });
    },
    place(ctx, pitchMult = null) {
      const s = jitter(pitchMult ?? 1, 0.018);
      tone(ctx, {
        type: "sine",
        freqStart: 330 * s,
        freqEnd: 162 * s,
        start: 0,
        dur: 0.052,
        gain: 0.56
      });
      tone(ctx, {
        type: "triangle",
        freqStart: 790 * s,
        freqEnd: 480 * s,
        start: 0,
        dur: 0.026,
        gain: 0.32,
        filterFreq: 1950
      });
      noiseBurst(ctx, {
        start: 0,
        dur: 0.015,
        gain: 0.16,
        filterType: "bandpass",
        filterFreq: 1850 * s,
        filterQ: 2.8
      });
    },
    flip(ctx, pitchMult = null) {
      const p = jitter(pitchMult ?? 1, 0.012);
      noiseBurst(ctx, {
        start: 0,
        dur: 0.052,
        gain: 0.13,
        filterType: "bandpass",
        filterFreq: 950 * p,
        filterEnd: 2250 * p,
        filterQ: 2.2
      });
      tone(ctx, {
        type: "triangle",
        freqStart: 520 * p,
        freqEnd: 790 * p,
        start: 0.01,
        dur: 0.062,
        gain: 0.42,
        filterFreq: 2400
      });
      const settleHz = Math.min(COIN_SHINE_MAX_HZ, 1046.5 * p);
      tone(ctx, {
        type: "sine",
        freqStart: settleHz,
        freqEnd: settleHz,
        start: 0.036,
        dur: 0.072,
        gain: 0.26
      });
    },
    dash(ctx, pitchMult = null) {
      const p = jitter(pitchMult ?? 1, 0.018);
      noiseBurst(ctx, {
        start: 0,
        dur: 0.095,
        gain: 0.18,
        filterType: "bandpass",
        filterFreq: 680 * p,
        filterEnd: 1980 * p,
        filterQ: 1.6
      });
      tone(ctx, {
        type: "sine",
        freqStart: 295 * p,
        freqEnd: 630 * p,
        start: 0,
        dur: 0.088,
        gain: 0.44
      });
      tone(ctx, {
        type: "triangle",
        freqStart: 440 * p,
        freqEnd: 880 * p,
        start: 0.014,
        dur: 0.078,
        gain: 0.24,
        filterFreq: 2600
      });
    },
    stomp(ctx, pitchMult = null) {
      const p = jitter(pitchMult ?? 1, 0.015);
      tone(ctx, {
        type: "sine",
        freqStart: 215 * p,
        freqEnd: 78 * p,
        start: 0,
        dur: 0.072,
        gain: 0.62
      });
      noiseBurst(ctx, {
        start: 0,
        dur: 0.022,
        gain: 0.15,
        filterType: "bandpass",
        filterFreq: 720 * p,
        filterQ: 2.0
      });
      tone(ctx, {
        type: "triangle",
        freqStart: 310 * p,
        freqEnd: 690 * p,
        start: 0.036,
        dur: 0.1,
        gain: 0.5,
        filterFreq: 2600
      });
    }
  };

  const SOUND_ALIASES = {
    token: "place",
    drop: "place",
    stone: "place",
    piece: "place",
    move: "place",
    board: "place",
    reversi: "flip",
    turn: "flip",
    card: "flip",
    capture: "flip",
    cascade: "flip",
    whoosh: "dash",
    swoosh: "dash",
    dodge: "dash",
    evade: "dash",
    squash: "stomp",
    bop: "stomp",
    headstomp: "stomp",
    leap: "boost",
    vault: "boost",
    turbo: "boost",
    checkpoint: "boost",
    powerup: "boost",
    unlock: "boost",
    gate: "boost",
    shield: "boost",
    combo: "boost",
    levelup: "win",
    fanfare: "win",
    yay: "win",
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

  function runSynthSafe(ctx, synth, pitchMult, volMult = 1, panOffset = 0) {
    const prevVol = activeVolMult;
    const prevPan = activePanOffset;
    activeVolMult = volMult;
    activePanOffset = panOffset;
    try {
      synth(ctx, pitchMult);
    } catch {
      // Never break gameplay on audio hiccups
    } finally {
      activeVolMult = prevVol;
      activePanOffset = prevPan;
    }
  }

  const api = {
    get muted() {
      return muted;
    },
    set muted(val) {
      api.setMuted(val);
    },
    isMuted() {
      return muted;
    },
    toggleMute() {
      return api.setMuted(!muted);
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
      return muted;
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
      const debounce = SOUND_DEBOUNCE_MS[key] ?? DEBOUNCE_MS;
      if (lastPlayed[key] && now - lastPlayed[key] < debounce) return;
      lastPlayed[key] = now;
      const pitchMult = resolvePitch(opts);
      const volMult = resolveVolume(opts);
      if (volMult <= 0) return;
      const panOffset = resolvePan(opts);
      const ctx = ensureContext();
      if (!ctx) return;
      if (ctx.state === "running") {
        runSynthSafe(ctx, synth, pitchMult, volMult, panOffset);
      } else if (typeof ctx.resume === "function") {
        const requestedAt = now;
        ctx
          .resume()
          .then(() => {
            if (!muted && ctx.state === "running" && nowMs() - requestedAt < RESUME_PLAY_WINDOW_MS) {
              runSynthSafe(ctx, synth, pitchMult, volMult, panOffset);
            }
          })
          .catch(() => {});
      }
    }
  };

  global.SketchSFX = api;
})(window);
