/**
 * Sketch-to-Play Web Audio Sound Effects Synthesizer (window.SketchSFX)
 * Zero external files, zero dependencies. Unlocks after first user gesture,
 * keeps output gentle, and persists mute state in localStorage.
 */
(function (global) {
  const STORAGE_KEY = "sketch-to-play:muted";
  const MASTER_GAIN = 0.18;
  const DEBOUNCE_MS = 55;

  let audioCtx = null;
  let masterNode = null;
  let unlocked = false;
  let muted = false;
  const lastPlayed = Object.create(null);

  try {
    muted = global.localStorage?.getItem(STORAGE_KEY) === "1";
  } catch {
    muted = false;
  }

  function ensureContext() {
    if (audioCtx) {
      if (audioCtx.state === "suspended" && unlocked) {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    }
    const Ctor = global.AudioContext || global.webkitAudioContext;
    if (!Ctor) return null;
    try {
      audioCtx = new Ctor();
      masterNode = audioCtx.createGain();
      masterNode.gain.value = muted ? 0 : MASTER_GAIN;
      masterNode.connect(audioCtx.destination);
      if (audioCtx.state === "suspended") {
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
    if (ctx && ctx.state === "suspended") {
      ctx.resume().catch(() => {});
    }
  }

  if (global.addEventListener) {
    const opts = { capture: true, passive: true };
    const onFirstGesture = () => {
      unlockFromGesture();
      global.removeEventListener("pointerdown", onFirstGesture, opts);
      global.removeEventListener("keydown", onFirstGesture, opts);
      global.removeEventListener("touchstart", onFirstGesture, opts);
    };
    global.addEventListener("pointerdown", onFirstGesture, opts);
    global.addEventListener("keydown", onFirstGesture, opts);
    global.addEventListener("touchstart", onFirstGesture, opts);
  }

  function tone(ctx, { type = "sine", freqStart, freqEnd, start = 0, dur = 0.12, gain = 0.8 }) {
    const t0 = ctx.currentTime + start;
    const t1 = t0 + dur;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freqStart), t0);
    if (freqEnd && freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, freqEnd), t1);
    }
    env.gain.setValueAtTime(0.0001, t0);
    env.gain.linearRampToValueAtTime(gain, t0 + Math.min(0.015, dur * 0.25));
    env.gain.exponentialRampToValueAtTime(0.0001, t1);
    osc.connect(env);
    env.connect(masterNode);
    osc.start(t0);
    osc.stop(t1 + 0.01);
  }

  const SOUNDS = {
    coin(ctx) {
      tone(ctx, { type: "triangle", freqStart: 987.77, freqEnd: 987.77, start: 0, dur: 0.08, gain: 0.75 });
      tone(ctx, { type: "sine", freqStart: 1318.51, freqEnd: 1318.51, start: 0.065, dur: 0.16, gain: 0.85 });
    },
    jump(ctx) {
      tone(ctx, { type: "triangle", freqStart: 230, freqEnd: 540, start: 0, dur: 0.14, gain: 0.8 });
    },
    laser(ctx) {
      tone(ctx, { type: "sawtooth", freqStart: 880, freqEnd: 210, start: 0, dur: 0.1, gain: 0.45 });
      tone(ctx, { type: "sine", freqStart: 640, freqEnd: 180, start: 0.01, dur: 0.09, gain: 0.4 });
    },
    hurt(ctx) {
      tone(ctx, { type: "sawtooth", freqStart: 250, freqEnd: 105, start: 0, dur: 0.16, gain: 0.5 });
      tone(ctx, { type: "triangle", freqStart: 180, freqEnd: 82, start: 0.04, dur: 0.18, gain: 0.65 });
    },
    boost(ctx) {
      tone(ctx, { type: "triangle", freqStart: 320, freqEnd: 760, start: 0, dur: 0.16, gain: 0.65 });
      tone(ctx, { type: "sine", freqStart: 480, freqEnd: 1020, start: 0.04, dur: 0.18, gain: 0.55 });
    },
    win(ctx) {
      const notes = [523.25, 659.25, 783.99, 1046.5];
      notes.forEach((f, i) => {
        tone(ctx, { type: "triangle", freqStart: f, freqEnd: f, start: i * 0.09, dur: i === 3 ? 0.28 : 0.12, gain: 0.75 });
      });
      tone(ctx, { type: "sine", freqStart: 783.99, freqEnd: 1046.5, start: 0.27, dur: 0.26, gain: 0.45 });
    },
    click(ctx) {
      tone(ctx, { type: "sine", freqStart: 560, freqEnd: 340, start: 0, dur: 0.04, gain: 0.45 });
    }
  };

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
      if (masterNode && audioCtx) {
        try {
          masterNode.gain.setValueAtTime(muted ? 0 : MASTER_GAIN, audioCtx.currentTime);
        } catch {
          masterNode.gain.value = muted ? 0 : MASTER_GAIN;
        }
      }
    },
    play(name) {
      if (muted || !unlocked) return;
      const synth = SOUNDS[name];
      if (!synth) return;
      const now = performance.now();
      if (lastPlayed[name] && now - lastPlayed[name] < DEBOUNCE_MS) return;
      lastPlayed[name] = now;
      const ctx = ensureContext();
      if (!ctx || ctx.state !== "running") return;
      try {
        synth(ctx);
      } catch {
        // Never break gameplay on audio hiccups
      }
    }
  };

  global.SketchSFX = api;
})(window);
