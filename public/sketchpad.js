/**
 * Sketch-to-Play Full-Screen Drawing Pad (window.SketchPad)
 * Matches Screen 3 ("Sketch Your Game") of docs/design/3-sketch.png.
 * Works with mouse, stylus, and touch; exports a white-paper PNG Blob with dark strokes.
 */
(function (global) {
  const LOGICAL_W = 960;
  const LOGICAL_H = 720; // Exact 4:3 notebook proportion (matches 3-sketch.png & grid aspect)
  const DEFAULT_INK = "#2A214A";
  const COIN_INK = "#D48A18";
  const PEN_WIDTH = 16;
  const PEN_FINE_WIDTH = 8;
  const RECT_WIDTH = 16;
  const CIRCLE_WIDTH = 10;
  const COIN_STAMP_RADIUS = 18;
  const COIN_STAMP_WIDTH = 7.5;
  const MAX_CIRCLE_RADIUS = 260;
  const LINE_HV_ASSIST_RAD = 0.087; // ~5 deg magnetic H/V trackpad assist
  const ERASER_WIDTH = 40;
  const MARGIN_X_RATIO = 0.118;

  let activeSession = null;

  function playClick() {
    try {
      global.SketchSFX?.play?.("click");
    } catch {}
  }

  function injectStyles() {
    if (document.getElementById("sketchpad-styles")) return;
    const style = document.createElement("style");
    style.id = "sketchpad-styles";
    style.textContent = `
      .sp-overlay,
      .sp-overlay * {
        box-sizing: border-box;
      }

      .sp-overlay {
        position: fixed;
        inset: 0;
        z-index: 9999;
        outline: none;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: flex-start;
        background:
          radial-gradient(circle at 88% 10%, rgba(213, 197, 248, 0.50), transparent 34%),
          radial-gradient(ellipse 46% 18% at 14% 98%, rgba(206, 224, 250, 0.72), transparent 72%),
          radial-gradient(ellipse 48% 18% at 54% 99%, rgba(250, 214, 226, 0.68), transparent 72%),
          radial-gradient(ellipse 44% 18% at 90% 98%, rgba(252, 232, 198, 0.72), transparent 72%),
          linear-gradient(180deg, #FAF7FF 0%, #F4EEFB 64%, #EFE8FA 100%);
        color: #291B54;
        font-family: "DM Sans", system-ui, -apple-system, sans-serif;
        padding: max(8px, env(safe-area-inset-top, 8px)) 14px max(12px, env(safe-area-inset-bottom, 12px));
        overflow-y: auto;
        overscroll-behavior: contain;
        -webkit-user-select: none;
        user-select: none;
        animation: spFadeIn 0.16s ease;
      }

      @keyframes spFadeIn {
        from { opacity: 0; transform: translateY(6px); }
        to { opacity: 1; transform: translateY(0); }
      }

      @keyframes spShake {
        0%, 100% { transform: translateX(0); }
        25% { transform: translateX(-5px); }
        55% { transform: translateX(5px); }
        80% { transform: translateX(-3px); }
      }

      @media (prefers-reduced-motion: reduce) {
        .sp-overlay,
        .sp-paper-card.sp-warn {
          animation: none !important;
        }
      }

      .sp-shell {
        width: 100%;
        max-width: 660px;
        min-height: 100%;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 9px;
        padding: 2px 0 6px;
      }

      .sp-topbar {
        width: 100%;
        display: grid;
        grid-template-columns: 44px 1fr 44px;
        align-items: center;
      }

      .sp-back-btn {
        width: 40px;
        height: 40px;
        border: none;
        border-radius: 14px;
        background: rgba(255, 255, 255, 0.76);
        color: #291B54;
        display: grid;
        place-items: center;
        cursor: pointer;
        box-shadow: 0 4px 12px rgba(60, 38, 120, 0.08);
        transition: transform 0.12s ease, background 0.15s ease;
      }
      .sp-back-btn:hover { background: #FFFFFF; }
      .sp-back-btn:active { transform: scale(0.94); }

      .sp-brand {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        font-family: "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif;
        font-weight: 800;
        font-size: 1.08rem;
        color: #291B54;
        letter-spacing: -0.02em;
      }

      .sp-mascot-badge {
        width: 42px;
        height: 42px;
        justify-self: end;
        object-fit: contain;
        filter: drop-shadow(0 4px 8px rgba(60, 38, 120, 0.14));
        pointer-events: none;
        user-select: none;
      }

      .sp-header {
        text-align: center;
        margin-top: -2px;
      }

      .sp-title-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        justify-content: center;
      }

      .sp-title {
        margin: 0;
        font-family: "Plus Jakarta Sans", "DM Sans", system-ui, sans-serif;
        font-weight: 800;
        font-size: clamp(1.5rem, 4.8vw, 1.98rem);
        line-height: 1.1;
        color: #291B54;
        letter-spacing: -0.025em;
      }

      .sp-sparkle {
        position: absolute;
        right: -28px;
        top: -10px;
        width: 24px;
        height: 24px;
        pointer-events: none;
      }

      .sp-subtitle {
        margin: 4px 0 0;
        font-size: 0.89rem;
        font-weight: 600;
        color: #4D3F78;
      }

      .sp-legend {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 4px 6px;
        padding: 4px 8px;
        border-radius: 999px;
        background: rgba(255, 255, 255, 0.82);
        border: 1px solid rgba(114, 88, 179, 0.14);
        box-shadow: 0 4px 12px rgba(67, 45, 128, 0.06);
      }

      .sp-legend-btn {
        border: 1.5px solid transparent;
        background: transparent;
        border-radius: 999px;
        padding: 3px 8px;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        white-space: nowrap;
        font-family: inherit;
        font-size: 0.74rem;
        font-weight: 700;
        color: #3E3068;
        cursor: pointer;
        transition: background 0.14s ease, border-color 0.14s ease, transform 0.1s ease;
      }

      .sp-legend-btn:not(.active):hover {
        background: rgba(124, 92, 198, 0.09);
      }

      .sp-legend-btn:active {
        transform: scale(0.95);
      }

      .sp-legend-btn.active,
      .sp-legend-btn.active:hover {
        background: rgba(124, 92, 198, 0.14);
        border-color: var(--swatch-col, rgba(107, 63, 184, 0.42));
        color: #291B54;
        box-shadow: 0 2px 8px -3px rgba(67, 45, 128, 0.24);
      }

      .sp-legend-swatch {
        display: inline-block;
        width: 11px;
        height: 11px;
        border-radius: 3px;
        background: #2A214A;
      }

      .sp-legend-coin {
        display: inline-block;
        width: 11px;
        height: 11px;
        border-radius: 999px;
        border: 2.5px solid #D48A18;
      }

      /* Constrain card width by BOTH available width and viewport height so 4:3 stage never stretches */
      .sp-paper-card {
        width: min(100%, calc(46vh * 4 / 3), 560px);
        background: #FFFFFF;
        border-radius: 24px;
        padding: 8px;
        border: 1px solid rgba(114, 88, 179, 0.14);
        box-shadow:
          0 16px 38px -16px rgba(67, 45, 128, 0.24),
          0 3px 10px rgba(67, 45, 128, 0.06);
        transition: box-shadow 0.2s ease, border-color 0.2s ease;
      }

      .sp-paper-card.sp-warn {
        border-color: #DE6B7D;
        box-shadow: 0 0 0 3px rgba(222, 107, 125, 0.28), 0 12px 28px rgba(67, 45, 128, 0.16);
        animation: spShake 0.26s ease;
      }

      .sp-stage {
        position: relative;
        width: 100%;
        aspect-ratio: 4 / 3;
        border-radius: 17px;
        overflow: hidden;
        background: #FFFFFF;
        border: 1px solid rgba(124, 116, 189, 0.15);
        touch-action: none;
        cursor: crosshair;
      }

      .sp-stage.sp-cursor-eraser {
        cursor: none;
      }

      .sp-canvas {
        position: absolute;
        inset: 0;
        width: 100%;
        height: 100%;
        display: block;
      }

      .sp-bg-canvas,
      .sp-preview-canvas {
        pointer-events: none;
      }

      .sp-draw-canvas {
        touch-action: none;
      }

      .sp-notice {
        min-height: 18px;
        font-size: 0.78rem;
        font-weight: 700;
        color: #B73E56;
        text-align: center;
        line-height: 1.25;
      }

      .sp-notice.sp-info {
        color: #552D9C;
      }

      .sp-notice.sp-tip {
        color: #675498;
        font-weight: 600;
      }

      .sp-tools-row {
        width: 100%;
        max-width: 540px;
        display: grid;
        grid-template-columns: repeat(6, minmax(0, 1fr));
        gap: 7px;
      }

      .sp-tool-btn {
        height: 54px;
        min-width: 0;
        padding: 0 2px;
        border-radius: 18px;
        border: 1px solid rgba(114, 88, 179, 0.14);
        background: rgba(255, 255, 255, 0.94);
        color: #291B54;
        display: inline-flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 2px;
        cursor: pointer;
        box-shadow: 0 8px 18px -10px rgba(67, 45, 128, 0.28), 0 1px 3px rgba(67, 45, 128, 0.06);
        transition: transform 0.12s ease, background 0.15s ease, color 0.15s ease, box-shadow 0.15s ease;
        font-family: inherit;
      }

      .sp-tool-btn:not(.active):hover:not(:disabled) {
        background: #FFFFFF;
        transform: translateY(-1px);
      }

      .sp-tool-btn:active:not(:disabled) {
        transform: translateY(1px) scale(0.97);
      }

      .sp-tool-btn:disabled {
        opacity: 0.42;
        cursor: not-allowed;
      }

      .sp-tool-btn.active,
      .sp-tool-btn.active:hover:not(:disabled) {
        background-color: #6B36D6;
        background-image: linear-gradient(180deg, #835AC0 0%, #5B3596 100%);
        border-color: #542F8C;
        color: #FFFFFF;
        box-shadow: 0 10px 22px -8px rgba(91, 53, 150, 0.55);
      }

      /* Midnight Dark Theme support for SketchPad chrome (keeps paper canvas crisp white for Vision) */
      body[data-swatch="lantern"] .sp-overlay {
        background:
          radial-gradient(circle at 88% 10%, rgba(139, 92, 246, 0.22), transparent 36%),
          radial-gradient(ellipse 48% 20% at 18% 96%, rgba(56, 189, 248, 0.14), transparent 72%),
          linear-gradient(180deg, #0E0C1A 0%, #141126 64%, #0F0D1E 100%);
        color: #F4F1FF;
      }
      body[data-swatch="lantern"] .sp-brand,
      body[data-swatch="lantern"] .sp-title {
        color: #F4F1FF;
      }
      body[data-swatch="lantern"] .sp-subtitle {
        color: #B5ABD6;
      }
      body[data-swatch="lantern"] .sp-back-btn,
      body[data-swatch="lantern"] .sp-legend,
      body[data-swatch="lantern"] .sp-tool-btn:not(.active),
      body[data-swatch="lantern"] .sp-pill-btn:not(.active) {
        background: rgba(34, 29, 58, 0.9);
        border: 1px solid rgba(168, 144, 244, 0.22);
        color: #F4F1FF;
      }
      body[data-swatch="lantern"] .sp-back-btn:hover,
      body[data-swatch="lantern"] .sp-tool-btn:not(.active):hover:not(:disabled),
      body[data-swatch="lantern"] .sp-pill-btn:not(.active):hover:not(:disabled) {
        background: rgba(155, 114, 255, 0.24);
      }
      body[data-swatch="lantern"] .sp-pill-btn.active,
      body[data-swatch="lantern"] .sp-pill-btn.active:hover:not(:disabled) {
        background: rgba(155, 114, 255, 0.28);
        border: 1px solid rgba(196, 181, 253, 0.45);
        color: #FFFFFF;
      }
      body[data-swatch="lantern"] .sp-legend-swatch {
        background: #9B72FF;
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.35);
      }
      body[data-swatch="lantern"] .sp-legend-btn {
        color: #DDD6FE;
      }
      body[data-swatch="lantern"] .sp-legend-btn.active,
      body[data-swatch="lantern"] .sp-legend-btn.active:hover {
        background: rgba(155, 114, 255, 0.26);
        color: #FFFFFF;
      }
      body[data-swatch="lantern"] .sp-paper-card {
        background: #231E3C;
        border-color: rgba(168, 144, 244, 0.28);
        box-shadow: 0 20px 44px -16px rgba(0, 0, 0, 0.72);
      }
      body[data-swatch="lantern"] .sp-notice.sp-info {
        color: #C4B5FD;
      }
      body[data-swatch="lantern"] .sp-notice.sp-tip {
        color: #B5ABD6;
      }

      .sp-tool-btn.active:hover:not(:disabled) {
        filter: brightness(1.04);
        transform: translateY(-1px);
      }

      .sp-tool-lbl {
        font-size: 0.66rem;
        font-weight: 700;
        letter-spacing: 0.01em;
        opacity: 0.92;
      }

      .sp-secondary-row {
        width: 100%;
        max-width: 540px;
        display: grid;
        grid-template-columns: 0.85fr 0.8fr 1.35fr;
        gap: 8px;
      }

      .sp-pill-btn {
        height: 46px;
        padding: 0 10px;
        border-radius: 999px;
        border: 1px solid rgba(114, 88, 179, 0.15);
        background: rgba(255, 255, 255, 0.94);
        color: #291B54;
        font-family: inherit;
        font-size: 0.86rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 6px;
        white-space: nowrap;
        cursor: pointer;
        box-shadow: 0 8px 18px -12px rgba(67, 45, 128, 0.28);
        transition: transform 0.12s ease, background 0.15s ease, border-color 0.15s ease;
      }

      .sp-pill-btn:not(.active):hover:not(:disabled) { background: #FFFFFF; }
      .sp-pill-btn:active:not(:disabled) { transform: scale(0.98); }
      .sp-pill-btn:disabled { opacity: 0.45; cursor: not-allowed; }

      .sp-back-btn:focus-visible,
      .sp-legend-btn:focus-visible,
      .sp-tool-btn:focus-visible,
      .sp-pill-btn:focus-visible,
      .sp-done-btn:focus-visible {
        outline: 3px solid #8A61C8;
        outline-offset: 2px;
      }

      .sp-ink-dot {
        position: absolute;
        top: 6px;
        right: 7px;
        width: 10px;
        height: 10px;
        border-radius: 999px;
        border: 2px solid #FFFFFF;
        box-shadow: 0 1px 4px rgba(41, 27, 84, 0.4);
        pointer-events: none;
        transition: transform 0.14s ease;
      }

      .sp-ink-dot.sp-fine {
        transform: scale(0.68);
      }

      .sp-tool-btn {
        position: relative;
      }

      .sp-pill-btn.active,
      .sp-pill-btn.active:hover:not(:disabled) {
        background: #EAE0FA;
        border-color: rgba(107, 63, 184, 0.34);
        color: #5A2FA6;
      }

      .sp-done-btn {
        width: 100%;
        max-width: 440px;
        height: 54px;
        border: none;
        border-radius: 999px;
        background: linear-gradient(180deg, #8A61C8 0%, #593395 100%);
        color: #FFFFFF;
        font-family: inherit;
        font-size: 1.04rem;
        font-weight: 700;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
        box-shadow:
          0 14px 28px -10px rgba(89, 51, 149, 0.58),
          0 3px 0 #422274;
        transition: transform 0.12s ease, filter 0.15s ease;
      }

      .sp-done-btn:hover:not(:disabled) { filter: brightness(1.04); }
      .sp-done-btn:active:not(:disabled) { transform: translateY(2px); }
      .sp-done-btn:disabled { opacity: 0.72; cursor: wait; }

      @media (max-width: 480px) {
        .sp-shell { justify-content: flex-start; gap: 8px; }
        .sp-paper-card { width: min(100%, calc(48vh * 4 / 3)); }
        .sp-legend { padding: 3px 6px; gap: 2px 3px; }
        .sp-legend-btn { font-size: 0.68rem; padding: 2px 6px; }
        .sp-tools-row { gap: 5px; }
        .sp-tool-btn { height: 48px; border-radius: 14px; }
        .sp-tool-btn svg { width: 19px; height: 19px; }
        .sp-tool-lbl { font-size: 0.62rem; }
        .sp-ink-dot { top: 5px; right: 5px; width: 9px; height: 9px; }
        .sp-pill-btn { height: 43px; font-size: 0.78rem; padding: 0 7px; gap: 5px; }
        .sp-done-btn { height: 52px; font-size: 1rem; }
      }

      @media (max-height: 700px) {
        .sp-shell { gap: 6px; padding: 0 0 4px; }
        .sp-paper-card { width: min(100%, calc(42vh * 4 / 3), 500px); padding: 6px; }
        .sp-subtitle { margin-top: 2px; font-size: 0.82rem; }
        .sp-notice { min-height: 14px; font-size: 0.74rem; }
        .sp-tool-btn { height: 46px; }
        .sp-pill-btn { height: 40px; }
        .sp-done-btn { height: 48px; }
      }

      /* Landscape phone layout (e.g. 844x390): paper on the left, compact tools & Generate CTA on the right */
      @media (max-height: 520px) and (min-width: 560px) {
        .sp-overlay { padding: 6px 12px; }
        .sp-shell {
          max-width: 920px;
          display: grid;
          grid-template-columns: minmax(260px, 1.15fr) minmax(240px, 0.85fr);
          grid-template-rows: auto auto auto auto auto auto;
          column-gap: 14px;
          row-gap: 6px;
          align-items: center;
          align-content: center;
        }
        .sp-topbar { grid-column: 1 / -1; grid-row: 1; }
        .sp-header { display: none; }
        .sp-paper-card {
          grid-column: 1;
          grid-row: 2 / 7;
          width: min(100%, calc(78vh * 4 / 3), 480px);
          justify-self: center;
          padding: 6px;
          border-radius: 18px;
        }
        .sp-legend { grid-column: 2; grid-row: 2; justify-self: stretch; padding: 3px 6px; gap: 2px 3px; }
        .sp-legend-btn { font-size: 0.68rem; padding: 2px 6px; }
        .sp-tools-row { grid-column: 2; grid-row: 3; max-width: none; gap: 5px; }
        .sp-tool-btn { height: 44px; border-radius: 13px; }
        .sp-tool-btn svg { width: 18px; height: 18px; }
        .sp-tool-lbl { font-size: 0.6rem; }
        .sp-secondary-row { grid-column: 2; grid-row: 4; max-width: none; gap: 6px; }
        .sp-pill-btn { height: 38px; font-size: 0.75rem; padding: 0 7px; gap: 4px; }
        .sp-done-btn { grid-column: 2; grid-row: 5; max-width: none; height: 46px; font-size: 0.94rem; }
        .sp-notice {
          grid-column: 2;
          grid-row: 6;
          min-height: 16px;
          font-size: 0.72rem;
          text-align: center;
        }
      }
    `;
    document.head.appendChild(style);
  }

  function catLogoSvg() {
    return `<svg width="28" height="24" viewBox="0 0 36 30" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M6 12L4.5 4.2C4.3 3.1 5.5 2.4 6.4 3L12.8 7.4C14.4 6.9 16.2 6.7 18 6.7C19.8 6.7 21.6 6.9 23.2 7.4L29.6 3C30.5 2.4 31.7 3.1 31.5 4.2L30 12C31.2 13.8 31.8 15.9 31.8 18C31.8 23.9 25.6 27.8 18 27.8C10.4 27.8 4.2 23.9 4.2 18C4.2 15.9 4.8 13.8 6 12Z" fill="#FFFFFF" stroke="#291B54" stroke-width="2.4" stroke-linejoin="round"/>
      <circle cx="12.8" cy="17.2" r="1.6" fill="#291B54"/>
      <circle cx="23.2" cy="17.2" r="1.6" fill="#291B54"/>
      <path d="M16.2 19.8L18 21.2L19.8 19.8" stroke="#291B54" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M15.4 22.3C16.2 23.2 17.3 23.2 18 22.2C18.7 23.2 19.8 23.2 20.6 22.3" stroke="#291B54" stroke-width="1.7" stroke-linecap="round"/>
    </svg>`;
  }

  function sparkleSvg() {
    return `<svg class="sp-sparkle" viewBox="0 0 28 28" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <path d="M6 12L10 4" stroke="#F4B63D" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M13 15L22 9" stroke="#F4B63D" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M15 21L24 20" stroke="#F4B63D" stroke-width="3.2" stroke-linecap="round"/>
    </svg>`;
  }

  const HERO_TIP = "Tip: doodle your own hero next to P!";
  const INK_HINTS = {
    "#2A214A": "Walls ink — draw walls, ledges, or track edges!",
    "#D48A18": "Coins ink — draw circles (O) for coins!",
    "#D93E53": "Foe ink — draw X for enemies!",
    "#1877B5": "Start ink — write P & doodle your hero next to it!",
    "#268757": "Goal ink — write F where players win!"
  };
  const STENCIL_GUIDES = [
    { key: "blank", label: "Blank", hint: "" },
    { key: "board3", label: "Board 3x3", hint: "Trace guide: 3x3 Strategy Grid — use Line & Coin tools! (stays off final photo)" },
    { key: "board6", label: "Board 6x6", hint: "Trace guide: 6x6 Territory / Drop Board — trace lines & stamp tokens! (stays off final photo)" },
    { key: "track", label: "Track", hint: "Trace guide: Race Track (stays off your final photo)" },
    { key: "ledges", label: "Ledges", hint: "Trace guide: Jump Ledges (stays off your final photo)" },
    { key: "space", label: "Space", hint: "Trace guide: Space Arena (stays off your final photo)" },
    { key: "maze", label: "Maze", hint: "Trace guide: Maze Path (stays off your final photo)" }
  ];

  function drawGuideStamp(ctx, type, x, y) {
    ctx.save();
    ctx.setLineDash([]);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (type === "P") {
      ctx.fillStyle = "rgba(24, 119, 181, 0.34)";
      ctx.font = "800 34px 'Plus Jakarta Sans', 'DM Sans', sans-serif";
      ctx.fillText("P", x, y);
      // Tiny cute dotted hero-face doodle cue next to P to encourage custom hero cutouts
      ctx.strokeStyle = "rgba(24, 119, 181, 0.28)";
      ctx.lineWidth = 2.6;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(x + 42, y - 2, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "rgba(24, 119, 181, 0.30)";
      ctx.beginPath();
      ctx.arc(x + 37, y - 5, 2.2, 0, Math.PI * 2);
      ctx.arc(x + 47, y - 5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(x + 42, y, 6, 0.2, Math.PI - 0.2);
      ctx.stroke();
    } else if (type === "F") {
      ctx.fillStyle = "rgba(38, 135, 87, 0.34)";
      ctx.font = "800 34px 'Plus Jakarta Sans', 'DM Sans', sans-serif";
      ctx.fillText("F", x, y);
    } else if (type === "o") {
      ctx.strokeStyle = "rgba(212, 138, 24, 0.36)";
      ctx.lineWidth = 4.5;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(x, y, 16, 0, Math.PI * 2);
      ctx.stroke();
    } else if (type === "x") {
      ctx.strokeStyle = "rgba(217, 62, 83, 0.34)";
      ctx.lineWidth = 5;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 13);
      ctx.lineTo(x + 13, y + 13);
      ctx.moveTo(x + 13, y - 13);
      ctx.lineTo(x - 13, y + 13);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStarterStencil(ctx, guideKey) {
    if (!guideKey || guideKey === "blank") return;
    ctx.save();
    ctx.strokeStyle = "rgba(104, 78, 174, 0.25)";
    ctx.lineWidth = 10;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.setLineDash([14, 12]);

    if (guideKey === "board3") {
      // Centered 3x3 strategy board frame (360x360 at 348,180; 120px cells) right of pink margin
      ctx.beginPath();
      ctx.roundRect(348, 180, 360, 360, 18);
      ctx.stroke();
      ctx.lineWidth = 7;
      ctx.setLineDash([12, 10]);
      ctx.beginPath();
      ctx.moveTo(468, 180);
      ctx.lineTo(468, 540);
      ctx.moveTo(588, 180);
      ctx.lineTo(588, 540);
      ctx.moveTo(348, 300);
      ctx.lineTo(708, 300);
      ctx.moveTo(348, 420);
      ctx.lineTo(708, 420);
      ctx.stroke();
      drawGuideStamp(ctx, "P", 408, 240);
      drawGuideStamp(ctx, "o", 528, 360);
      drawGuideStamp(ctx, "x", 648, 240);
      drawGuideStamp(ctx, "F", 648, 480);
    } else if (guideKey === "board6") {
      // Centered 6x6 territory / Reversi board frame (432x432 at 312,144; 72px cells = 1.5x notebook grid)
      ctx.beginPath();
      ctx.roundRect(312, 144, 432, 432, 18);
      ctx.stroke();
      ctx.lineWidth = 6;
      ctx.setLineDash([10, 9]);
      ctx.beginPath();
      for (let i = 1; i < 6; i++) {
        const gx = 312 + i * 72;
        const gy = 144 + i * 72;
        ctx.moveTo(gx, 144);
        ctx.lineTo(gx, 576);
        ctx.moveTo(312, gy);
        ctx.lineTo(744, gy);
      }
      ctx.stroke();
      drawGuideStamp(ctx, "P", 348, 180);
      drawGuideStamp(ctx, "o", 492, 324);
      drawGuideStamp(ctx, "x", 564, 324);
      drawGuideStamp(ctx, "x", 492, 396);
      drawGuideStamp(ctx, "o", 564, 396);
      drawGuideStamp(ctx, "F", 708, 540);
    } else if (guideKey === "track") {
      // Wide oval race circuit with an inner island and smooth corners
      ctx.beginPath();
      ctx.roundRect(168, 86, 720, 548, 148);
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(334, 240, 388, 240, 88);
      ctx.stroke();
      drawGuideStamp(ctx, "P", 244, 520);
      drawGuideStamp(ctx, "F", 528, 560);
      drawGuideStamp(ctx, "o", 268, 200);
      drawGuideStamp(ctx, "o", 528, 160);
      drawGuideStamp(ctx, "o", 790, 210);
      drawGuideStamp(ctx, "x", 792, 456);
    } else if (guideKey === "ledges") {
      // Side-view platformer: solid ground floor + stepped floating ledges (within 3-up / 4-across reach)
      ctx.beginPath();
      // Ground floor
      ctx.moveTo(164, 608);
      ctx.lineTo(892, 608);
      // Stepped floating ledges climbing left -> right
      ctx.moveTo(270, 492);
      ctx.lineTo(445, 492);
      ctx.moveTo(475, 378);
      ctx.lineTo(665, 378);
      ctx.moveTo(240, 272);
      ctx.lineTo(420, 272);
      ctx.moveTo(645, 256);
      ctx.lineTo(868, 256);
      ctx.stroke();
      drawGuideStamp(ctx, "P", 210, 558);
      drawGuideStamp(ctx, "F", 815, 206);
      drawGuideStamp(ctx, "o", 358, 444);
      drawGuideStamp(ctx, "o", 570, 330);
      drawGuideStamp(ctx, "o", 330, 224);
      drawGuideStamp(ctx, "x", 640, 562);
    } else if (guideKey === "space") {
      // Open space arena with 4 asteroid cover clusters (no boxed maze corridors)
      const rocks = [
        [360, 248, 48],
        [680, 248, 52],
        [360, 480, 52],
        [680, 480, 48]
      ];
      for (const [rx, ry, rr] of rocks) {
        ctx.beginPath();
        ctx.arc(rx, ry, rr, 0, Math.PI * 2);
        ctx.stroke();
      }
      drawGuideStamp(ctx, "P", 218, 360);
      drawGuideStamp(ctx, "F", 834, 360);
      drawGuideStamp(ctx, "o", 520, 152);
      drawGuideStamp(ctx, "o", 520, 568);
      drawGuideStamp(ctx, "x", 520, 360);
      drawGuideStamp(ctx, "x", 760, 170);
      drawGuideStamp(ctx, "x", 760, 550);
    } else if (guideKey === "maze") {
      // Classic winding maze outline with clear open pathways
      ctx.beginPath();
      ctx.roundRect(172, 92, 712, 536, 18);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(392, 92);
      ctx.lineTo(392, 420);
      ctx.lineTo(540, 420);
      ctx.moveTo(656, 628);
      ctx.lineTo(656, 268);
      ctx.lineTo(516, 268);
      ctx.stroke();
      drawGuideStamp(ctx, "P", 242, 182);
      drawGuideStamp(ctx, "F", 796, 542);
      drawGuideStamp(ctx, "o", 526, 180);
      drawGuideStamp(ctx, "o", 282, 530);
      drawGuideStamp(ctx, "x", 526, 528);
    }
    ctx.restore();
  }

  function drawNotebookPaper(ctx, showGrid, guideKey) {
    ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Faint square notebook grid (exact squares: 48x48 on 960x720 = 20x15 cells)
    if (showGrid) {
      const step = 48;
      ctx.save();
      ctx.strokeStyle = "rgba(130, 120, 196, 0.16)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = step; x < LOGICAL_W; x += step) {
        ctx.moveTo(x + 0.5, 0);
        ctx.lineTo(x + 0.5, LOGICAL_H);
      }
      for (let y = step; y < LOGICAL_H; y += step) {
        ctx.moveTo(0, y + 0.5);
        ctx.lineTo(LOGICAL_W, y + 0.5);
      }
      ctx.stroke();
      ctx.restore();
    }

    // Pink notebook margin line
    const marginX = Math.round(LOGICAL_W * MARGIN_X_RATIO);
    ctx.save();
    ctx.strokeStyle = "#F08C99";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(marginX + 0.5, 0);
    ctx.lineTo(marginX + 0.5, LOGICAL_H);
    ctx.stroke();

    // Punched binder holes along the left margin
    const holeX = Math.round(marginX * 0.48);
    const holeCount = 9;
    const topPad = 48;
    const holeGap = (LOGICAL_H - topPad * 2) / (holeCount - 1);
    for (let i = 0; i < holeCount; i++) {
      const hy = topPad + i * holeGap;
      ctx.fillStyle = "#EDE6F9";
      ctx.strokeStyle = "rgba(128, 112, 184, 0.44)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(holeX, hy, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    drawStarterStencil(ctx, guideKey);
  }

  function renderStroke(ctx, stroke, forExport) {
    if (!stroke || stroke.tool === "clear") return;
    ctx.save();
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (stroke.tool === "eraser") {
      if (forExport) {
        ctx.globalCompositeOperation = "source-over";
        ctx.strokeStyle = "#FFFFFF";
        ctx.fillStyle = "#FFFFFF";
      } else {
        ctx.globalCompositeOperation = "destination-out";
        ctx.strokeStyle = "rgba(0,0,0,1)";
        ctx.fillStyle = "rgba(0,0,0,1)";
      }
      ctx.lineWidth = stroke.width;
      drawPolyline(ctx, stroke.points, stroke.width);
      ctx.restore();
      return;
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = stroke.color || DEFAULT_INK;
    ctx.fillStyle = stroke.color || DEFAULT_INK;
    ctx.lineWidth = stroke.width;

    if (stroke.tool === "rect") {
      const x = Math.min(stroke.x0, stroke.x1);
      const y = Math.min(stroke.y0, stroke.y1);
      const w = Math.abs(stroke.x1 - stroke.x0);
      const h = Math.abs(stroke.y1 - stroke.y0);
      if (w < 8 && h < 8) {
        ctx.beginPath();
        ctx.roundRect(x - 16, y - 16, 32, 32, 6);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.roundRect(x, y, w, h, 8);
        ctx.stroke();
      }
    } else if (stroke.tool === "line") {
      const dist = Math.hypot(stroke.x1 - stroke.x0, stroke.y1 - stroke.y0);
      if (dist < 4) {
        ctx.beginPath();
        ctx.arc(stroke.x0, stroke.y0, stroke.width * 0.5, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(stroke.x0, stroke.y0);
        ctx.lineTo(stroke.x1, stroke.y1);
        ctx.stroke();
      }
    } else if (stroke.tool === "circle") {
      const isStamp = (stroke.r || 0) < 8;
      const radius = isStamp ? COIN_STAMP_RADIUS : Math.min(MAX_CIRCLE_RADIUS, stroke.r);
      ctx.lineWidth = isStamp
        ? COIN_STAMP_WIDTH
        : stroke.color === DEFAULT_INK
          ? RECT_WIDTH
          : stroke.width || CIRCLE_WIDTH;
      ctx.beginPath();
      ctx.arc(stroke.cx, stroke.cy, radius, 0, Math.PI * 2);
      ctx.stroke();
    } else {
      drawPolyline(ctx, stroke.points, stroke.width);
    }
    ctx.restore();
  }

  function drawPolyline(ctx, pts, width) {
    if (!pts || pts.length === 0) return;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(pts[0].x, pts[0].y, width * 0.5, 0, Math.PI * 2);
      ctx.fill();
      return;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x, pts[0].y);
    if (pts.length === 2) {
      ctx.lineTo(pts[1].x, pts[1].y);
    } else {
      for (let i = 1; i < pts.length - 1; i++) {
        const midX = (pts[i].x + pts[i + 1].x) * 0.5;
        const midY = (pts[i].y + pts[i + 1].y) * 0.5;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
      }
      const last = pts[pts.length - 1];
      ctx.lineTo(last.x, last.y);
    }
    ctx.stroke();
  }

  function getActiveStrokes(allStrokes) {
    for (let i = allStrokes.length - 1; i >= 0; i--) {
      if (allStrokes[i].tool === "clear") {
        return allStrokes.slice(i + 1);
      }
    }
    return allStrokes;
  }

  function hasVisibleInk(drawCanvas) {
    const ctx = drawCanvas.getContext("2d", { willReadFrequently: true });
    const data = ctx.getImageData(0, 0, drawCanvas.width, drawCanvas.height).data;
    let count = 0;
    // Prime pixel stride (7px, coprime to 960px width) samples every column diagonally with zero blind spots
    for (let i = 3; i < data.length; i += 28) {
      if (data[i] > 40) {
        count++;
        if (count >= 6) return true;
      }
    }
    return false;
  }

  function close() {
    if (!activeSession) return;
    const session = activeSession;
    activeSession = null;
    session.cleanup();
  }

  function open(onDone) {
    if (activeSession) {
      const prevCb = activeSession.onDone;
      close();
      if (typeof prevCb === "function") prevCb(null);
    }

    injectStyles();

    let tool = "pen";
    let finePen = false;
    let inkColor = DEFAULT_INK;
    let showGrid = true;
    let guideIdx = 0;
    let strokes = [];
    let redoStack = [];
    let currentStroke = null;
    let activePointerId = null;
    let lastHoverPt = null;
    let settled = false;
    let noticeTimer = null;

    const getPenWidth = () => (finePen ? PEN_FINE_WIDTH : PEN_WIDTH);

    const prevOverflow = document.body.style.overflow;
    const prevFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    document.body.style.overflow = "hidden";

    const overlay = document.createElement("div");
    overlay.className = "sp-overlay";
    overlay.tabIndex = -1;
    overlay.setAttribute("role", "dialog");
    overlay.setAttribute("aria-modal", "true");
    overlay.setAttribute("aria-label", "Sketch Your Game drawing pad");
    overlay.dataset.testid = "sketchpad-overlay";

    const mascotUrl = global.SketchMedia?.mascots?.pencil || "/img/mascot-pencil.png";
    const activeIdea = (document.getElementById("ideaInput")?.value || "").trim();
    const subtitleText = activeIdea
      ? `Idea: “${activeIdea.length > 52 ? activeIdea.slice(0, 51).trimEnd() + "…" : activeIdea}”`
      : "Draw a board, track, ledges, space arena, or maze.";
    overlay.innerHTML = `
      <div class="sp-shell">
        <div class="sp-topbar">
          <button type="button" class="sp-back-btn" data-action="cancel" data-testid="sketchpad-cancel" aria-label="Cancel and go back" title="Cancel (Esc)">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
          <div class="sp-brand">
            ${catLogoSvg()}
            <span>Sketch-to-Play</span>
          </div>
          <img class="sp-mascot-badge" src="${mascotUrl}" alt="" aria-hidden="true" onerror="this.style.display='none'">
        </div>

        <div class="sp-header">
          <div class="sp-title-wrap">
            <h2 class="sp-title">Sketch Your Game</h2>
            ${sparkleSvg()}
          </div>
          <p class="sp-subtitle" data-role="subtitle"></p>
        </div>

        <div class="sp-legend" aria-label="Symbol guide and marker ink colors">
          <button type="button" class="sp-legend-btn active" data-ink="#2A214A" style="--swatch-col:#6B3FB8" aria-pressed="true" title="Dark marker for walls &amp; outlines (1)">
            <span class="sp-legend-swatch"></span> Walls
          </button>
          <button type="button" class="sp-legend-btn" data-ink="#D48A18" style="--swatch-col:#D48A18" aria-pressed="false" title="Gold marker for coins (2)">
            <span class="sp-legend-coin"></span> Coins
          </button>
          <button type="button" class="sp-legend-btn" data-ink="#D93E53" style="--swatch-col:#D93E53" aria-pressed="false" title="Red marker for foes (3)">
            <svg width="11" height="11" viewBox="0 0 14 14" fill="none" stroke="#D93E53" stroke-width="2.6" stroke-linecap="round" aria-hidden="true"><path d="M2.5 2.5l9 9M11.5 2.5l-9 9"/></svg> Foe
          </button>
          <button type="button" class="sp-legend-btn" data-ink="#1877B5" style="--swatch-col:#1877B5" aria-pressed="false" title="Blue marker for P start (4)">
            <strong style="color:#1877B5">P</strong> Start
          </button>
          <button type="button" class="sp-legend-btn" data-ink="#268757" style="--swatch-col:#268757" aria-pressed="false" title="Green marker for F goal (5)">
            <strong style="color:#268757">F</strong> Goal
          </button>
        </div>

        <div class="sp-paper-card" data-role="paper-card">
          <div class="sp-stage" data-role="stage">
            <canvas class="sp-canvas sp-bg-canvas" width="${LOGICAL_W}" height="${LOGICAL_H}"></canvas>
            <canvas class="sp-canvas sp-draw-canvas" width="${LOGICAL_W}" height="${LOGICAL_H}" data-testid="sketchpad-canvas"></canvas>
            <canvas class="sp-canvas sp-preview-canvas" width="${LOGICAL_W}" height="${LOGICAL_H}"></canvas>
          </div>
        </div>

        <div class="sp-notice sp-tip" data-role="notice" aria-live="polite">${HERO_TIP}</div>

        <div class="sp-tools-row" role="toolbar" aria-label="Drawing tools">
          <button type="button" class="sp-tool-btn active" data-tool="pen" data-testid="sketchpad-tool-pen" aria-label="Marker pen (tap again for fine detail tip)" aria-pressed="true" title="Pen (P) · Tap again or [ / ] for Fine/Bold">
            <span class="sp-ink-dot" data-role="ink-dot" style="background:${DEFAULT_INK}"></span>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M17 3a2.85 2.85 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5Z"/><path d="m15 5 4 4"/></svg>
            <span class="sp-tool-lbl" data-role="pen-label">Pen</span>
          </button>
          <button type="button" class="sp-tool-btn" data-tool="line" data-testid="sketchpad-tool-line" aria-label="Straight line tool" aria-pressed="false" title="Straight Line (L) · Hold Shift for 45° snap">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="19" x2="19" y2="5"/><circle cx="5" cy="19" r="2.1" fill="currentColor" stroke="none"/><circle cx="19" cy="5" r="2.1" fill="currentColor" stroke="none"/></svg>
            <span class="sp-tool-lbl">Line</span>
          </button>
          <button type="button" class="sp-tool-btn" data-tool="rect" data-testid="sketchpad-tool-rect" aria-label="Wall box tool" aria-pressed="false" title="Wall Box (B) · Hold Shift for square">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="4"/><circle cx="16.2" cy="16.2" r="1.2" fill="currentColor" stroke="none"/></svg>
            <span class="sp-tool-lbl">Wall</span>
          </button>
          <button type="button" class="sp-tool-btn" data-tool="circle" data-testid="sketchpad-tool-circle" aria-label="Coin and circle stamp tool" aria-pressed="false" title="Coin / Circle (C) · Click to stamp coin, drag to size">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="8"/><circle cx="9.5" cy="9.5" r="1.3" fill="currentColor" stroke="none"/></svg>
            <span class="sp-tool-lbl">Coin</span>
          </button>
          <button type="button" class="sp-tool-btn" data-tool="eraser" data-testid="sketchpad-tool-eraser" aria-label="Eraser" aria-pressed="false" title="Eraser (E)">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m7 21-4.3-4.3c-1-1-1-2.5 0-3.4l9.6-9.6c1-1 2.5-1 3.4 0l5.6 5.6c1 1 1 2.5 0 3.4L13 21"/><path d="M22 21H7"/><path d="m5 11 9 9"/></svg>
            <span class="sp-tool-lbl">Erase</span>
          </button>
          <button type="button" class="sp-tool-btn" data-action="undo" data-testid="sketchpad-undo" aria-label="Undo last stroke" title="Undo (Ctrl+Z)" disabled>
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 14 4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/></svg>
            <span class="sp-tool-lbl">Undo</span>
          </button>
        </div>

        <div class="sp-secondary-row">
          <button type="button" class="sp-pill-btn" data-action="clear" data-testid="sketchpad-clear" disabled>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>
            <span>Clear</span>
          </button>
          <button type="button" class="sp-pill-btn active" data-action="grid" data-testid="sketchpad-grid" aria-pressed="true">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 12h18"/><path d="M12 3v18"/></svg>
            <span>Grid</span>
          </button>
          <button type="button" class="sp-pill-btn" data-action="guide" data-testid="sketchpad-guide" aria-pressed="false" title="Cycle faint tracing guide (T)">
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z"/></svg>
            <span data-role="guide-label">Guide: Blank</span>
          </button>
        </div>

        <button type="button" class="sp-done-btn" data-action="done" data-testid="sketchpad-done">
          <span>Generate Game</span>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3Z" fill="rgba(255,244,194,0.35)"/><path d="M19 16l.9 2.1L22 19l-2.1.9L19 22l-.9-2.1L16 19l2.1-.9L19 16Z"/></svg>
        </button>
      </div>
    `;

    document.body.appendChild(overlay);

    const paperCard = overlay.querySelector('[data-role="paper-card"]');
    const stage = overlay.querySelector('[data-role="stage"]');
    const subtitleEl = overlay.querySelector('[data-role="subtitle"]');
    if (subtitleEl) subtitleEl.textContent = subtitleText;
    const noticeEl = overlay.querySelector('[data-role="notice"]');
    const bgCanvas = overlay.querySelector(".sp-bg-canvas");
    const drawCanvas = overlay.querySelector(".sp-draw-canvas");
    const previewCanvas = overlay.querySelector(".sp-preview-canvas");
    const bgCtx = bgCanvas.getContext("2d");
    const drawCtx = drawCanvas.getContext("2d", { willReadFrequently: true });
    const previewCtx = previewCanvas.getContext("2d");
    const undoBtn = overlay.querySelector('[data-action="undo"]');
    const clearBtn = overlay.querySelector('[data-action="clear"]');
    const gridBtn = overlay.querySelector('[data-action="grid"]');
    const guideBtn = overlay.querySelector('[data-action="guide"]');
    const guideLabelEl = overlay.querySelector('[data-role="guide-label"]');
    const doneBtn = overlay.querySelector('[data-action="done"]');
    const inkDotEl = overlay.querySelector('[data-role="ink-dot"]');
    const penLabelEl = overlay.querySelector('[data-role="pen-label"]');
    const toolBtns = Array.from(overlay.querySelectorAll("[data-tool]"));
    const legendBtns = Array.from(overlay.querySelectorAll("[data-ink]"));

    function syncActionStates() {
      undoBtn.disabled = strokes.length === 0;
      clearBtn.disabled = getActiveStrokes(strokes).length === 0;
    }

    function cancelInFlightStroke() {
      if (!currentStroke) return;
      const wasEraser = currentStroke.tool === "eraser";
      currentStroke = null;
      activePointerId = null;
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (wasEraser) {
        // Eraser writes directly to drawCtx during drag; resync drawCanvas to committed strokes on cancel
        redrawAllStrokes();
      }
    }

    function setNotice(msg, isInfo = false) {
      if (noticeTimer) {
        clearTimeout(noticeTimer);
        noticeTimer = null;
      }
      if (!msg) {
        noticeEl.textContent = HERO_TIP;
        noticeEl.classList.remove("sp-info");
        noticeEl.classList.add("sp-tip");
        paperCard.classList.remove("sp-warn");
        return;
      }
      noticeEl.textContent = msg;
      noticeEl.classList.remove("sp-tip");
      noticeEl.classList.toggle("sp-info", Boolean(isInfo));
      paperCard.classList.remove("sp-warn");
      if (!isInfo) {
        // Force reflow so repeated empty-canvas taps replay the gentle shake feedback
        void paperCard.offsetWidth;
        paperCard.classList.add("sp-warn");
      }
      if (isInfo) {
        noticeTimer = setTimeout(() => {
          noticeEl.textContent = HERO_TIP;
          noticeEl.classList.remove("sp-info");
          noticeEl.classList.add("sp-tip");
        }, 3200);
      }
    }

    function redrawPaper() {
      drawNotebookPaper(bgCtx, showGrid, STENCIL_GUIDES[guideIdx].key);
    }

    function redrawAllStrokes() {
      drawCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      const visible = getActiveStrokes(strokes);
      for (const s of visible) {
        renderStroke(drawCtx, s, false);
      }
      syncActionStates();
    }

    function syncPenSizeUi() {
      if (inkDotEl) {
        inkDotEl.classList.toggle("sp-fine", finePen);
      }
      if (penLabelEl) {
        penLabelEl.textContent = finePen ? "Fine" : "Pen";
      }
    }

    function syncInkUi() {
      legendBtns.forEach(btn => {
        const isActive = btn.dataset.ink === inkColor;
        btn.classList.toggle("active", isActive);
        btn.setAttribute("aria-pressed", String(isActive));
      });
      if (inkDotEl) {
        inkDotEl.style.background = inkColor;
      }
    }

    function refreshHoverCursor() {
      if (currentStroke || !lastHoverPt) {
        previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
        return;
      }
      if (tool === "eraser") drawEraserRing(lastHoverPt);
      else if (tool === "pen") drawPenCursor(lastHoverPt);
      else if (tool === "circle") drawCircleHoverRing(lastHoverPt);
      else previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
    }

    function setFinePen(nextFine) {
      finePen = Boolean(nextFine);
      syncPenSizeUi();
      setNotice(
        finePen ? "Fine pen — great for doodling your hero!" : "Bold pen — great for walls & symbols!",
        true
      );
      if (tool !== "pen") {
        setTool("pen");
      } else {
        refreshHoverCursor();
        playClick();
      }
    }

    function setTool(nextTool) {
      cancelInFlightStroke();
      tool = nextTool;
      // Wall Box tool always uses crisp dark wall ink so kids tapping Coins -> Wall still draw walls
      if (tool === "rect" && inkColor !== DEFAULT_INK) {
        inkColor = DEFAULT_INK;
        syncInkUi();
      } else if (tool === "circle" && inkColor === DEFAULT_INK) {
        inkColor = COIN_INK;
        syncInkUi();
        setNotice(
          "Coin / Circle — click to stamp a coin, or drag to size! (Tap Walls for round obstacles)",
          true
        );
      } else if (tool === "circle") {
        setNotice("Coin / Circle — click to stamp a token, or drag to size!", true);
      } else if (tool === "line") {
        setNotice("Straight Line — drag for ledges & board dividers! (Hold Shift for 45° angles)", true);
      }
      toolBtns.forEach(btn => {
        const isActive = btn.dataset.tool === tool;
        btn.classList.toggle("active", isActive);
        btn.setAttribute("aria-pressed", String(isActive));
      });
      stage.classList.toggle("sp-cursor-eraser", tool === "eraser");
      refreshHoverCursor();
      playClick();
    }

    function setInkColor(color) {
      cancelInFlightStroke();
      inkColor = color || DEFAULT_INK;
      syncInkUi();
      if (tool === "circle" && inkColor === DEFAULT_INK) {
        setNotice("Walls ink + Circle — click or drag dark round obstacles & tokens!", true);
      } else if (tool === "circle" && inkColor === COIN_INK) {
        setNotice("Coins ink + Circle — click to stamp a coin, or drag to size!", true);
      } else if (INK_HINTS[inkColor]) {
        setNotice(INK_HINTS[inkColor], true);
      }
      // Keep circle & line active across Walls/Coins/any color; only eraser (or rect on non-wall ink,
      // or circle when switching to X/P/F letter/cross symbols) switches to Pen.
      const isLetterOrCrossInk =
        inkColor !== DEFAULT_INK && inkColor !== COIN_INK;
      if (
        tool === "eraser" ||
        (tool === "rect" && inkColor !== DEFAULT_INK) ||
        (tool === "circle" && isLetterOrCrossInk)
      ) {
        setTool("pen");
      } else {
        refreshHoverCursor();
        playClick();
      }
    }

    function clientToLogical(clientX, clientY) {
      const rect = drawCanvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / Math.max(1, rect.width)) * LOGICAL_W;
      const y = ((clientY - rect.top) / Math.max(1, rect.height)) * LOGICAL_H;
      return {
        x: Math.max(0, Math.min(LOGICAL_W, x)),
        y: Math.max(0, Math.min(LOGICAL_H, y))
      };
    }

    function drawPenCursor(pt) {
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (!pt || tool !== "pen") return;
      const w = getPenWidth();
      previewCtx.save();
      previewCtx.fillStyle = inkColor || DEFAULT_INK;
      previewCtx.globalAlpha = 0.28;
      previewCtx.beginPath();
      previewCtx.arc(pt.x, pt.y, w * 0.5, 0, Math.PI * 2);
      previewCtx.fill();
      previewCtx.globalAlpha = 0.82;
      previewCtx.strokeStyle = inkColor || DEFAULT_INK;
      previewCtx.lineWidth = 2;
      previewCtx.beginPath();
      previewCtx.arc(pt.x, pt.y, w * 0.5 + 1.5, 0, Math.PI * 2);
      previewCtx.stroke();
      previewCtx.restore();
    }

    function drawEraserRing(pt) {
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (!pt || tool !== "eraser") return;
      previewCtx.save();
      previewCtx.strokeStyle = "rgba(89, 51, 149, 0.72)";
      previewCtx.fillStyle = "rgba(255, 255, 255, 0.42)";
      previewCtx.lineWidth = 2.5;
      previewCtx.setLineDash([7, 5]);
      previewCtx.beginPath();
      previewCtx.arc(pt.x, pt.y, ERASER_WIDTH * 0.5, 0, Math.PI * 2);
      previewCtx.fill();
      previewCtx.stroke();
      previewCtx.restore();
    }

    function eraseSegmentLive(p0, p1) {
      drawCtx.save();
      drawCtx.globalCompositeOperation = "destination-out";
      drawCtx.lineCap = "round";
      drawCtx.lineJoin = "round";
      drawCtx.lineWidth = ERASER_WIDTH;
      drawCtx.strokeStyle = "rgba(0,0,0,1)";
      drawCtx.fillStyle = "rgba(0,0,0,1)";
      if (!p1 || (p0.x === p1.x && p0.y === p1.y)) {
        drawCtx.beginPath();
        drawCtx.arc(p0.x, p0.y, ERASER_WIDTH * 0.5, 0, Math.PI * 2);
        drawCtx.fill();
      } else {
        drawCtx.beginPath();
        drawCtx.moveTo(p0.x, p0.y);
        drawCtx.lineTo(p1.x, p1.y);
        drawCtx.stroke();
      }
      drawCtx.restore();
    }

    function drawCircleHoverRing(pt) {
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (!pt || tool !== "circle") return;
      previewCtx.save();
      previewCtx.strokeStyle = inkColor || COIN_INK;
      previewCtx.globalAlpha = 0.36;
      previewCtx.lineWidth = 3;
      previewCtx.setLineDash([6, 5]);
      previewCtx.beginPath();
      previewCtx.arc(pt.x, pt.y, COIN_STAMP_RADIUS, 0, Math.PI * 2);
      previewCtx.stroke();
      previewCtx.restore();
    }

    function computeLineEndpoint(x0, y0, pt, shiftKey) {
      const dx = pt.x - x0;
      const dy = pt.y - y0;
      const dist = Math.hypot(dx, dy);
      if (dist < 4) return { x: pt.x, y: pt.y };

      let snapAng = null;
      if (shiftKey) {
        // Hold Shift to snap to exact 45-degree increments
        const ang = Math.atan2(dy, dx);
        snapAng = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
      } else if (dist >= 14) {
        // Subtle +/-5 deg magnetic H/V trackpad assist toward 0 / 90 / 180 / -90 deg
        const ang = Math.atan2(dy, dx);
        const hvAng = Math.round(ang / (Math.PI / 2)) * (Math.PI / 2);
        const diff = Math.abs(Math.atan2(Math.sin(ang - hvAng), Math.cos(ang - hvAng)));
        if (diff <= LINE_HV_ASSIST_RAD) {
          snapAng = hvAng;
        }
      }

      if (snapAng === null) {
        return { x: pt.x, y: pt.y };
      }

      const cosA = Math.cos(snapAng);
      const sinA = Math.sin(snapAng);
      let clampedDist = dist;
      if (cosA > 1e-6) clampedDist = Math.min(clampedDist, (LOGICAL_W - x0) / cosA);
      else if (cosA < -1e-6) clampedDist = Math.min(clampedDist, -x0 / cosA);
      if (sinA > 1e-6) clampedDist = Math.min(clampedDist, (LOGICAL_H - y0) / sinA);
      else if (sinA < -1e-6) clampedDist = Math.min(clampedDist, -y0 / sinA);
      clampedDist = Math.max(0, clampedDist);

      return {
        x: Math.max(0, Math.min(LOGICAL_W, x0 + cosA * clampedDist)),
        y: Math.max(0, Math.min(LOGICAL_H, y0 + sinA * clampedDist))
      };
    }

    function drawLinePreview(st) {
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (!st) return;
      previewCtx.save();
      const col = st.color || DEFAULT_INK;
      const w = st.width || PEN_WIDTH;
      const dist = Math.hypot(st.x1 - st.x0, st.y1 - st.y0);
      previewCtx.strokeStyle = col;
      previewCtx.fillStyle = col;
      previewCtx.lineCap = "round";
      previewCtx.lineJoin = "round";
      if (dist < 4) {
        previewCtx.globalAlpha = 0.65;
        previewCtx.beginPath();
        previewCtx.arc(st.x0, st.y0, w * 0.5, 0, Math.PI * 2);
        previewCtx.fill();
      } else {
        previewCtx.globalAlpha = 0.78;
        previewCtx.lineWidth = w;
        previewCtx.setLineDash([16, 11]);
        previewCtx.beginPath();
        previewCtx.moveTo(st.x0, st.y0);
        previewCtx.lineTo(st.x1, st.y1);
        previewCtx.stroke();
        previewCtx.setLineDash([]);
        previewCtx.globalAlpha = 0.95;
        const dotR = Math.max(4.5, w * 0.36);
        previewCtx.beginPath();
        previewCtx.arc(st.x0, st.y0, dotR, 0, Math.PI * 2);
        previewCtx.arc(st.x1, st.y1, dotR, 0, Math.PI * 2);
        previewCtx.fill();
      }
      previewCtx.restore();
    }

    function drawCirclePreview(st) {
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (!st) return;
      previewCtx.save();
      const col = st.color || DEFAULT_INK;
      const isStamp = (st.r || 0) < 8;
      const radius = isStamp ? COIN_STAMP_RADIUS : Math.min(MAX_CIRCLE_RADIUS, st.r);
      const lw = isStamp
        ? COIN_STAMP_WIDTH
        : st.color === DEFAULT_INK
          ? RECT_WIDTH
          : st.width || CIRCLE_WIDTH;
      previewCtx.strokeStyle = col;
      previewCtx.fillStyle = col;
      previewCtx.lineWidth = lw;
      previewCtx.lineCap = "round";
      if (isStamp) {
        previewCtx.globalAlpha = 0.68;
        previewCtx.beginPath();
        previewCtx.arc(st.cx, st.cy, radius, 0, Math.PI * 2);
        previewCtx.stroke();
      } else {
        previewCtx.globalAlpha = 0.82;
        previewCtx.setLineDash([14, 9]);
        previewCtx.beginPath();
        previewCtx.arc(st.cx, st.cy, radius, 0, Math.PI * 2);
        previewCtx.stroke();
        previewCtx.setLineDash([]);
        previewCtx.globalAlpha = 0.55;
        previewCtx.beginPath();
        previewCtx.arc(st.cx, st.cy, 3.5, 0, Math.PI * 2);
        previewCtx.fill();
      }
      previewCtx.restore();
    }

    function drawRectPreview(st) {
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      if (!st) return;
      previewCtx.save();
      const col = st.color || DEFAULT_INK;
      previewCtx.strokeStyle = col;
      previewCtx.fillStyle = col;
      previewCtx.lineWidth = RECT_WIDTH;
      previewCtx.lineJoin = "round";
      const x = Math.min(st.x0, st.x1);
      const y = Math.min(st.y0, st.y1);
      const w = Math.abs(st.x1 - st.x0);
      const h = Math.abs(st.y1 - st.y0);
      if (w < 8 && h < 8) {
        // Match renderStroke's 32x32 solid wall-block tap stamp so quick taps preview accurately
        previewCtx.globalAlpha = 0.55;
        previewCtx.beginPath();
        previewCtx.roundRect(x - 16, y - 16, 32, 32, 6);
        previewCtx.fill();
      } else {
        previewCtx.setLineDash([16, 10]);
        previewCtx.beginPath();
        previewCtx.roundRect(x, y, w, h, 8);
        previewCtx.stroke();
      }
      previewCtx.restore();
    }

    function onPointerDown(e) {
      if (settled || doneBtn.disabled) return;
      if (e.button !== undefined && e.button !== 0) return;
      // Palm / multi-touch rejection: ignore secondary touches while a stroke is active
      if (activePointerId !== null) return;
      e.preventDefault();
      // Return focus to modal shell when drawing so Space/Enter can't re-trigger the last clicked toolbar button
      if (document.activeElement && document.activeElement !== overlay && overlay.contains(document.activeElement)) {
        try {
          overlay.focus({ preventScroll: true });
        } catch {}
      }
      setNotice("");
      activePointerId = e.pointerId;
      try {
        drawCanvas.setPointerCapture(e.pointerId);
      } catch {}

      const pt = clientToLogical(e.clientX, e.clientY);
      if (tool === "rect") {
        currentStroke = {
          tool: "rect",
          color: inkColor,
          width: RECT_WIDTH,
          x0: pt.x,
          y0: pt.y,
          x1: pt.x,
          y1: pt.y
        };
        drawRectPreview(currentStroke);
      } else if (tool === "line") {
        currentStroke = {
          tool: "line",
          color: inkColor,
          width: getPenWidth(),
          x0: pt.x,
          y0: pt.y,
          x1: pt.x,
          y1: pt.y
        };
        drawLinePreview(currentStroke);
      } else if (tool === "circle") {
        currentStroke = {
          tool: "circle",
          color: inkColor,
          width: inkColor === DEFAULT_INK ? RECT_WIDTH : CIRCLE_WIDTH,
          cx: pt.x,
          cy: pt.y,
          r: 0
        };
        drawCirclePreview(currentStroke);
      } else if (tool === "eraser") {
        currentStroke = {
          tool: "eraser",
          width: ERASER_WIDTH,
          points: [pt]
        };
        eraseSegmentLive(pt, null);
        drawEraserRing(pt);
      } else {
        currentStroke = {
          tool: "pen",
          color: inkColor,
          width: getPenWidth(),
          points: [pt]
        };
        previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
        renderStroke(previewCtx, currentStroke, false);
      }
    }

    function onPointerMove(e) {
      const pt = clientToLogical(e.clientX, e.clientY);
      if (e.pointerType !== "touch") {
        lastHoverPt = pt;
      } else {
        lastHoverPt = null;
      }
      if (!currentStroke) {
        if (e.pointerType !== "touch") {
          if (tool === "eraser") drawEraserRing(pt);
          else if (tool === "pen") drawPenCursor(pt);
          else if (tool === "circle") drawCircleHoverRing(pt);
        }
        return;
      }
      if (e.pointerId !== activePointerId) return;
      e.preventDefault();

      if (currentStroke.tool === "rect") {
        if (e.shiftKey) {
          // Hold Shift while dragging Box to snap to a crisp perfect square
          const dx = pt.x - currentStroke.x0;
          const dy = pt.y - currentStroke.y0;
          const side = Math.min(Math.abs(dx), Math.abs(dy));
          currentStroke.x1 = Math.max(0, Math.min(LOGICAL_W, currentStroke.x0 + (dx >= 0 ? side : -side)));
          currentStroke.y1 = Math.max(0, Math.min(LOGICAL_H, currentStroke.y0 + (dy >= 0 ? side : -side)));
        } else {
          currentStroke.x1 = pt.x;
          currentStroke.y1 = pt.y;
        }
        drawRectPreview(currentStroke);
      } else if (currentStroke.tool === "line") {
        const endPt = computeLineEndpoint(currentStroke.x0, currentStroke.y0, pt, Boolean(e.shiftKey));
        currentStroke.x1 = endPt.x;
        currentStroke.y1 = endPt.y;
        drawLinePreview(currentStroke);
      } else if (currentStroke.tool === "circle") {
        currentStroke.r = Math.min(
          MAX_CIRCLE_RADIUS,
          Math.hypot(pt.x - currentStroke.cx, pt.y - currentStroke.cy)
        );
        drawCirclePreview(currentStroke);
      } else if (currentStroke.tool === "pen" && e.shiftKey) {
        // Hold Shift on desktop to draw crisp straight walls, ledges, or corridors (snaps near H/V/45deg)
        const start = currentStroke.points[0];
        const dx = pt.x - start.x;
        const dy = pt.y - start.y;
        const dist = Math.hypot(dx, dy);
        let endPt = pt;
        if (dist >= 6) {
          const ang = Math.atan2(dy, dx);
          const snapAng = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
          if (Math.abs(ang - snapAng) <= 0.16) {
            endPt = {
              x: Math.max(0, Math.min(LOGICAL_W, start.x + Math.cos(snapAng) * dist)),
              y: Math.max(0, Math.min(LOGICAL_H, start.y + Math.sin(snapAng) * dist))
            };
          }
        }
        currentStroke.points = [start, endPt];
        previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
        renderStroke(previewCtx, currentStroke, false);
      } else {
        const samples = typeof e.getCoalescedEvents === "function" ? e.getCoalescedEvents() : null;
        const events = samples && samples.length > 0 ? samples : [e];
        let added = false;
        let lastPt = pt;
        for (const ev of events) {
          const sp = clientToLogical(ev.clientX, ev.clientY);
          const pts = currentStroke.points;
          const prev = pts[pts.length - 1];
          if (Math.hypot(sp.x - prev.x, sp.y - prev.y) < 2.2) continue;
          pts.push(sp);
          added = true;
          lastPt = sp;
          if (currentStroke.tool === "eraser") {
            eraseSegmentLive(prev, sp);
          }
        }
        if (currentStroke.tool === "eraser") {
          drawEraserRing(lastPt);
        } else if (added) {
          // Zero-lag live stroke preview on separate overlay canvas (never replays full history per frame)
          previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
          renderStroke(previewCtx, currentStroke, false);
        }
      }
    }

    function onPointerLeave() {
      lastHoverPt = null;
      if (!currentStroke) {
        previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      }
    }

    function finishStroke(e) {
      if (settled || doneBtn.disabled) return;
      if (!currentStroke || (e && e.pointerId !== activePointerId)) return;
      if (e) {
        try {
          drawCanvas.releasePointerCapture(e.pointerId);
        } catch {}
      }
      previewCtx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
      // Discard accidental 1-point palm taps interrupted by OS pointercancel gestures across all tools
      if (e?.type === "pointercancel") {
        const isTinyPenOrEraser =
          (currentStroke.tool === "pen" || currentStroke.tool === "eraser") &&
          (currentStroke.points?.length || 0) <= 1;
        const isTinyRectOrLine =
          (currentStroke.tool === "rect" || currentStroke.tool === "line") &&
          Math.hypot(currentStroke.x1 - currentStroke.x0, currentStroke.y1 - currentStroke.y0) < 6;
        const isTinyCircle = currentStroke.tool === "circle" && (currentStroke.r || 0) < 6;
        if (isTinyPenOrEraser || isTinyRectOrLine || isTinyCircle) {
          cancelInFlightStroke();
          return;
        }
      }
      strokes.push(currentStroke);
      redoStack = [];
      if (currentStroke.tool !== "eraser") {
        renderStroke(drawCtx, currentStroke, false);
      }
      currentStroke = null;
      activePointerId = null;
      syncActionStates();
      refreshHoverCursor();
    }

    function handleUndo() {
      cancelInFlightStroke();
      if (strokes.length === 0) return;
      const removed = strokes.pop();
      redoStack.push(removed);
      setNotice(removed.tool === "clear" ? "Drawing restored!" : "", true);
      redrawAllStrokes();
      playClick();
    }

    function handleRedo() {
      cancelInFlightStroke();
      if (redoStack.length === 0) return;
      const restored = redoStack.pop();
      strokes.push(restored);
      setNotice("", true);
      redrawAllStrokes();
      playClick();
    }

    function handleClear() {
      cancelInFlightStroke();
      const visible = getActiveStrokes(strokes);
      if (visible.length === 0) return;
      strokes.push({ tool: "clear" });
      redoStack = [];
      redrawAllStrokes();
      setNotice("Cleared — tap Undo to bring it back", true);
      playClick();
    }

    function handleToggleGrid() {
      showGrid = !showGrid;
      gridBtn.classList.toggle("active", showGrid);
      gridBtn.setAttribute("aria-pressed", String(showGrid));
      redrawPaper();
      playClick();
    }

    function handleCycleGuide() {
      guideIdx = (guideIdx + 1) % STENCIL_GUIDES.length;
      const g = STENCIL_GUIDES[guideIdx];
      const isActive = g.key !== "blank";
      guideBtn.classList.toggle("active", isActive);
      guideBtn.setAttribute("aria-pressed", String(isActive));
      if (guideLabelEl) {
        guideLabelEl.textContent = `Guide: ${g.label}`;
      }
      redrawPaper();
      setNotice(g.hint || "", true);
      playClick();
    }

    function finishWithResult(blob) {
      if (settled) return;
      settled = true;
      close();
      if (typeof onDone === "function") {
        onDone(blob);
      }
    }

    function handleDone() {
      if (settled || doneBtn.disabled) return;
      cancelInFlightStroke();
      const visible = getActiveStrokes(strokes);
      if (visible.length === 0 || !hasVisibleInk(drawCanvas)) {
        setNotice("Draw your walls, coins, P, and F first!", false);
        return;
      }
      playClick();
      doneBtn.disabled = true;

      // Export clean white paper + crisp dark/colored strokes PNG for maximum Gemini vision clarity
      const exp = document.createElement("canvas");
      exp.width = LOGICAL_W;
      exp.height = LOGICAL_H;
      const ectx = exp.getContext("2d");
      ectx.fillStyle = "#FFFFFF";
      ectx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);
      for (const s of visible) {
        renderStroke(ectx, s, true);
      }

      const exportViaDataUrl = () => {
        try {
          const dataUrl = exp.toDataURL("image/png");
          const bin = atob(dataUrl.split(",")[1]);
          const arr = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
          return new Blob([arr], { type: "image/png" });
        } catch {
          return null;
        }
      };

      if (typeof exp.toBlob === "function") {
        try {
          exp.toBlob(blob => {
            finishWithResult(blob || exportViaDataUrl());
          }, "image/png");
        } catch {
          finishWithResult(exportViaDataUrl());
        }
      } else {
        finishWithResult(exportViaDataUrl());
      }
    }

    function onKeyDown(e) {
      // Isolate SketchPad from any background game keyboard listeners; block all shortcuts while export is in flight
      if (settled || doneBtn.disabled) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        playClick();
        finishWithResult(null);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        e.stopPropagation();
        if (e.shiftKey) handleRedo();
        else handleUndo();
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        e.stopPropagation();
        handleRedo();
      } else if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        handleDone();
      } else if (!e.ctrlKey && !e.metaKey && !e.altKey) {
        const k = e.key.toLowerCase();
        if (k === "1" || k === "2" || k === "3" || k === "4" || k === "5") {
          const btn = legendBtns[Number(k) - 1];
          if (btn?.dataset?.ink) {
            e.stopPropagation();
            setInkColor(btn.dataset.ink);
          }
        } else if (k === "g") {
          e.stopPropagation();
          handleToggleGrid();
        } else if (k === "t") {
          e.stopPropagation();
          handleCycleGuide();
        } else if (k === "p") {
          e.stopPropagation();
          setTool("pen");
        } else if (k === "[") {
          e.stopPropagation();
          setFinePen(true);
        } else if (k === "]") {
          e.stopPropagation();
          setFinePen(false);
        } else if (k === "e") {
          e.stopPropagation();
          setTool("eraser");
        } else if (k === "b") {
          e.stopPropagation();
          setTool("rect");
        } else if (k === "l") {
          e.stopPropagation();
          setTool("line");
        } else if (k === "c") {
          e.stopPropagation();
          setTool("circle");
        } else if (
          e.key === " " ||
          e.key === "ArrowUp" ||
          e.key === "ArrowDown" ||
          e.key === "ArrowLeft" ||
          e.key === "ArrowRight" ||
          k === "w" ||
          k === "a" ||
          k === "s" ||
          k === "d" ||
          k === "r"
        ) {
          const activeEl = document.activeElement;
          const isOwnButton = activeEl && overlay.contains(activeEl) && activeEl.tagName === "BUTTON";
          if (e.key === " " ? !isOwnButton : e.key.startsWith("Arrow")) {
            e.preventDefault();
          }
          e.stopPropagation();
        }
      }
    }

    function onWindowBlur() {
      if (currentStroke) finishStroke(null);
    }

    drawCanvas.addEventListener("pointerdown", onPointerDown);
    drawCanvas.addEventListener("pointermove", onPointerMove);
    drawCanvas.addEventListener("pointerleave", onPointerLeave);
    drawCanvas.addEventListener("pointerup", finishStroke);
    drawCanvas.addEventListener("pointercancel", finishStroke);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("blur", onWindowBlur);

    toolBtns.forEach(btn => {
      btn.addEventListener("click", () => {
        if (btn.dataset.tool === "pen" && tool === "pen") {
          setFinePen(!finePen);
        } else {
          setTool(btn.dataset.tool);
        }
      });
    });
    legendBtns.forEach(btn => {
      btn.addEventListener("click", () => setInkColor(btn.dataset.ink));
    });
    undoBtn.addEventListener("click", handleUndo);
    clearBtn.addEventListener("click", handleClear);
    gridBtn.addEventListener("click", handleToggleGrid);
    guideBtn.addEventListener("click", handleCycleGuide);
    doneBtn.addEventListener("click", handleDone);
    overlay.querySelector('[data-action="cancel"]').addEventListener("click", () => {
      if (settled || doneBtn.disabled) return;
      playClick();
      finishWithResult(null);
    });

    redrawPaper();
    redrawAllStrokes();

    // Move keyboard focus inside the modal so Space/Enter can never re-trigger background buttons
    try {
      overlay.focus({ preventScroll: true });
    } catch {}

    activeSession = {
      onDone,
      cleanup() {
        if (noticeTimer) clearTimeout(noticeTimer);
        drawCanvas.removeEventListener("pointerdown", onPointerDown);
        drawCanvas.removeEventListener("pointermove", onPointerMove);
        drawCanvas.removeEventListener("pointerleave", onPointerLeave);
        drawCanvas.removeEventListener("pointerup", finishStroke);
        drawCanvas.removeEventListener("pointercancel", finishStroke);
        window.removeEventListener("keydown", onKeyDown, true);
        window.removeEventListener("blur", onWindowBlur);
        document.body.style.overflow = prevOverflow;
        overlay.remove();
        if (prevFocus && typeof prevFocus.focus === "function" && document.contains(prevFocus)) {
          try {
            prevFocus.focus({ preventScroll: true });
          } catch {}
        }
      }
    };
  }

  global.SketchPad = {
    open,
    close,
    isOpen: () => Boolean(activeSession)
  };
})(window);
