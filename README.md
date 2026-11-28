<div align="center">

# Sketch-to-Play

**Draw a game on notebook paper. Snap a photo. Play, tweak, and share it in seconds — no coding, no login.**

[![Play Live Demo](https://img.shields.io/badge/▶_Play_Live-Cloud_Run_asia--south1-6B36D6?style=for-the-badge)](https://sketch-to-play-232627067329.asia-south1.run.app)
[![Gemini 4](https://img.shields.io/badge/Powered_by-Gemini_4-4285F4?style=for-the-badge)](https://ai.google.dev/)
[![Zero Login](https://img.shields.io/badge/Kids_&_Classrooms-No_Login_·_No_Ads_·_No_Chat-2E8B57?style=for-the-badge)](#audience-research)

### [▶ Play it live now on Google Cloud Run](https://sketch-to-play-232627067329.asia-south1.run.app)

<img src="docs/images/hero-flow.webp" alt="Hand-drawn paper sketch transformed by Gemini 4 Vision and Solver into a playable browser game" width="100%" />

</div>

---

## Who It's For

Sketch-to-Play is built for a **9-year-old who draws game levels in a school notebook** and wants to play, hear, tweak, and share them with friends on a phone or laptop in seconds — with **zero coding, zero accounts, zero ads, and zero chat with strangers**.

- **Paper-first & camera-ready:** Snap any notebook sketch (`capture="environment"`), print our multi-template [grid sheet](https://sketch-to-play-232627067329.asia-south1.run.app/print.html) (`Grid`, `Race Track`, `Sky Ledges`, `Freehand`), or draw right on screen with the built-in **SketchPad** (with faint optional tracing stencils and symbol hints) — paired with a spoken or typed game idea.
- **Kid stays in control:** Every AI conversion opens in **Gemini's View** with a tap-to-fix tile editor, a live photo-trace overlay slider, instant **"Remix my sketch"** chips (turn one drawing into a Racer, Platformer, Space Blaster, Maze, or Custom game), a 1-tap `Custom Hero: On/Off` toggle, and a solver/sandbox verification badge before Play starts.
- **Play anywhere:** Launches into an atmospheric **Full-Screen Game Stage** backed by async Gemini painted worlds (including 7 instant pre-rendered showcase worlds) and a lazy-loaded Three.js 3D paper-craft diorama adapted for both desktop widescreen and portrait phones, running at 60 fps with Web Audio pentatonic sound effects, touch D-pad controls, local best-time & sticker album (`localStorage`), and compressed QR links (`#lvlz=`) to challenge a friend.

---

## How It Works

```mermaid
flowchart LR
  U["1. Paper Photo, SketchPad<br/>or Voice Idea"] --> API["POST /api/level<br/>(Express on Cloud Run)"]
  API --> D1["gemini-decision-1<br/>Kid-Safe · Photo Quality · Engine"]
  D1 -->|Standard & Custom| H["gemini-4-hydrogen<br/>High-Res Vision + Structured JSON"]
  D1 -->|Confidence < 0.75 or Complex| N["gemini-4-neon<br/>Escalated Reasoning"]
  H --> V["lib/grid.js Solver<br/>0-1 BFS · Platformer 3x4 · vm Check"]
  N --> V
  V --> R["2. Gemini's View<br/>Decision Card · Remix Chips · Tap-to-Fix<br/>(POST /api/validate)"]
  R --> P["3. Full-Screen Game Stage<br/>2.5D 60fps Canvas / Sandboxed ArcadeSDK<br/>+ Doodle Hero + Web Audio SFX"]
  P <--> C["AI Game Coach<br/>POST /api/adapt<br/>(previous_interaction_id)"]
  P --> TTS["🔊 Story Narration<br/>POST /api/tts<br/>(gemini-3.8-flash-lite-tts)"]
  P -.->|Async painted world + 3D diorama<br/>zero added build time| M["lib/media.js + scene3d.js<br/>POST /api/art · POST /api/trailer<br/>hero.mp4 · Three.js Diorama"]
```

---

## 8 Playable Game Modes & 11 Instant Worlds

Every sketch or idea routes automatically to the best-fitting engine — or can be remixed across modes in one tap on **Gemini's View**:

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-racer.webp" alt="Drift Racer full-screen stage" width="100%" /><br/>
      <strong>🏎️ Drift Racer</strong><br/>
      <sub>2.5D kerbed asphalt circuit, mowed stadium turf, forward-flow BFS checkpoints, 2-tier Super Drift, session best-lap ghost, skid marks, and speedometer.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-platformer.webp" alt="Side Platformer full-screen stage" width="100%" /><br/>
      <strong>🍄 Side Platformer</strong><br/>
      <sub>Open sky, 2.5D top-left-lit ledges, coyote time &amp; jump buffering (guaranteed 3-up / 4-across reach), foe-free obby checkpoints, super stomp bounce, and scrolling camera.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-blaster.webp" alt="Space Blaster full-screen stage" width="100%" /><br/>
      <strong>🚀 Space Blaster</strong><br/>
      <sub>Deep-space starfield with ringed planet &amp; 2.5D cratered asteroids, 2-wave UFO battles with Commander boss, dodgeable plasma shots, and Triple-Laser power-ups.</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-custom.webp" alt="Custom Any-Game Sandbox Flappy Arcade" width="100%" /><br/>
      <strong>🪄 Custom Any-Game Sandbox</strong><br/>
      <sub>Gemini 4 writes bespoke 60fps <code>ArcadeSDK</code> mini-games (Flappy, Fruit Catcher, Manor Detective, Sunstone Runner, Brick Breaker, Cricket) inside a CSP-locked iframe with 20-frame server VM pre-flight &amp; 50,000-turn loop guards.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-maze.webp" alt="Maze Modes with Dash" width="100%" /><br/>
      <strong>🚩 4 Distinct Maze Modes</strong><br/>
      <sub><strong>Maze Quest</strong>, <strong>Treasure Lock</strong>, <strong>Monster Tag</strong> (BFS chasers), and <strong>Time Dash</strong> (+3s coins) with 2.5D lit blocks, 2-tile ⚡ Dash, rising pentatonic coin combos, and <code>R</code> instant retry.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-phone.webp" alt="Mobile Phone Full-Screen Stage" width="100%" /><br/>
      <strong>📱 Phone Stage &amp; 3D Diorama</strong><br/>
      <sub>Full-screen Game Stage on 390px phones with async Gemini painted worlds, lazy Three.js 3D diorama, floating HUD pills, touch D-pad + Action, slide-up Coach drawer, and QR sharing.</sub>
    </td>
  </tr>
</table>

<details>
<summary><strong>More screenshots: Home Studio (Desktop &amp; Phone) and Gemini's View Review</strong></summary>
<br/>
<table>
  <tr>
    <td width="42%" align="center" valign="top">
      <img src="docs/images/home-desktop.webp" alt="Home screen on desktop" width="100%" /><br/>
      <sub><strong>Home Studio (Desktop)</strong> — Looping Gemini Omni intro clip with mascot badge, Today's Sketch Challenge, 0/5 local sticker album, and real gameplay genre cards.</sub>
    </td>
    <td width="42%" align="center" valign="top">
      <img src="docs/images/review-live.webp" alt="Gemini's View live review screen" width="100%" /><br/>
      <sub><strong>Gemini's View (Live Upload)</strong> — Kid-safe badge, engine confidence, creative twist, solver proof, instant Remix chips, photo-trace slider, and Custom Hero toggle.</sub>
    </td>
    <td width="16%" align="center" valign="top">
      <img src="docs/images/home-phone.webp" alt="Home screen on 390px phone" width="100%" /><br/>
      <sub><strong>Phone (390px)</strong></sub>
    </td>
  </tr>
</table>
</details>

---

## How It Uses Gemini 4

Designed around real, verifiable Gemini 4 capabilities with zero mockups and automatic fallback:

<table>
  <tr>
    <td width="50%" valign="top">
      <strong>1. Calibrated Routing &amp; Kid-Safety Gate (<code>gemini-decision-1</code>)</strong><br/>
      Multimodal Decisions API (~400–1,600 ms) classifies <code>best_engine</code>, <code>complexity</code>, <code>photo_quality</code> (returning friendly <code>photoTip</code> on blank/dark/blurry photos), and <code>is_kid_safe</code> across sketches, text, voice clips, and Coach requests. Runs in parallel when a player selects a mode.
    </td>
    <td width="50%" valign="top">
      <strong>2. High-Res Vision, Twist &amp; Structured Output (<code>gemini-4-hydrogen</code>)</strong><br/>
      Single-pass <code>resolution: "high"</code> vision converts paper sketches into schema-validated JSON: <code>{ title, story, twist, palette, grid, heroBox, goalBox }</code>, plus custom 60fps <code>ArcadeSDK</code> JavaScript — turning famous-game ideas into original kid-friendly remixes (e.g., pizza-delivery chases, water-balloon arenas).
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>3. Automatic Escalation (<code>gemini-4-neon</code>)</strong><br/>
      Whenever <code>gemini-decision-1</code> reports <code>confidence &lt; 0.75</code> or <code>complexityScore &gt;= 1.5</code>, level generation automatically escalates to <code>gemini-4-neon</code> and surfaces the exact model &amp; escalation badge on Gemini's View.
    </td>
    <td width="50%" valign="top">
      <strong>4. Solver Proof, 20-Frame VM Pre-Flight &amp; Safe Sandbox</strong><br/>
      <code>lib/grid.js</code> proves every grid is solvable (0-1 BFS minimal wall-opening, zero soft-lock blaster/chase checks, platformer 3-up/4-across jump-arc &amp; lava-basin solver) and <code>lib/gemini.js</code> runs custom JS through a 20-frame isolated <code>node:vm</code> pre-flight with Chrome Canvas 2D parity (catching syntax, <code>NaN</code>, blank canvas, runaway hurt, or frozen-timer bugs) with <code>previous_interaction_id</code> self-healing before running in a CSP-locked <code>&lt;iframe sandbox="allow-scripts"&gt;</code> with 50,000-turn loop guards.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <strong>5. Stateful AI Game Coach &amp; Voice/TTS</strong><br/>
      <code>POST /api/adapt</code> remembers the level via <code>previous_interaction_id</code> and tunes grids, physics, themes (20+ worlds), living-character sprites, or muted palettes from gameplay stats or free-text requests (<em>"add lava and make me faster"</em>). <code>gemini-3.5-transcribe</code> transcribes voice ideas, and <code>POST /api/tts</code> (<code>gemini-3.8-flash-lite-tts</code>) narrates stories aloud via 🔊 Listen.
    </td>
    <td width="50%" valign="top">
      <strong>6. Painted Game Worlds, Mascots, Omni Video &amp; Deep Research</strong><br/>
      <code>POST /api/art</code> (<code>gemini-3.1-flash-lite-image</code> → <code>gemini-nano-banana-2.1</code>) paints soft, low-contrast 16:9 storybook backdrops asynchronously after Play starts (&lt;250 KB, &lt;20 s, zero added build latency — paired with 7 instant pre-rendered showcase worlds, zero-flash dual-mesh cross-fades, and a lazy Three.js 3D paper-craft diorama adapted for desktop &amp; portrait phones) and rendered 5 transparent mascot poses; <code>gemini-omni-1.2-flash</code> powers the looping Home intro clip (<code>public/media/hero.mp4</code>) and stateless on-demand 5 s trailers (<code>POST /api/trailer</code>); <code>deep-research-preview-04-2026</code> grounded our <a href="research/AUDIENCE.md">2025–26 audience research</a>.
    </td>
  </tr>
</table>

> **Resilience & Post-Hackathon Continuity (`GEMINI_API_KEY_BACKUP`):**
> The API key stays strictly server-side. If `GEMINI_API_KEY` fails with an auth/disabled-key error (`401`/`403`/`API_KEY_INVALID`/`PERMISSION_DENIED`) and an optional `GEMINI_API_KEY_BACKUP` is configured, `lib/gemini.js` permanently fails over in-process to the backup key using standard models (`gemini-3.8-flash` → `gemini-3.5-flash-lite`), surfacing `decision.keySlot` and `decision.modelUsed` cleanly. If Gemini is unreachable, built-in validated samples ensure the demo never breaks.

---

## Architecture Overview

```mermaid
flowchart TB
  subgraph Browser["Browser Client (HTML5 Canvas · Vanilla JS · Zero Build Step)"]
    UI["app.js + index.html + style.css<br/>Home · Create · Gemini's View · Full-Screen Stage"]
    ENG["game.js + modes/{maze,racer,platformer,blaster}.js<br/>High-DPI 60fps Engine · SketchSFX · SketchDoodle · SketchPad"]
    ARC["arcade.js + api.js<br/>Sandboxed ArcadeSDK iframe · Loop Guards · #lvlz= QR Share"]
    MED["media.js + scene3d.js + vendor/three.module.min.js<br/>Async Backdrop / Trailer Client &amp; Lazy 3D Diorama"]
  end

  subgraph Server["Node.js + Express Server (Google Cloud Run · asia-south1)"]
    SRV["server.js<br/>/api/level · /api/adapt · /api/validate · /api/voice · /api/tts · /health"]
    GEM["lib/gemini.js + lib/arcade-prompt.js<br/>Decision 1 · Hydrogen · Neon · Transcribe · TTS · Key Failover"]
    GRD["lib/grid.js<br/>0-1 BFS Solver · Platformer Reach · 11 Samples"]
    MLA["lib/media.js<br/>/api/art (LRU cache) · /api/trailer (Stateless Poll + Range Stream)"]
  end

  UI --> ENG
  UI --> ARC
  UI -.-> MED
  ARC -->|REST JSON / Multipart| SRV
  MED -->|Async Media Calls| MLA
  SRV --> GEM
  SRV --> GRD
  SRV --> MLA
```

| File / Folder | Responsibility |
| :--- | :--- |
| [`server.js`](server.js) | Express server, upload/rate limits, `/api/level`, `/api/adapt`, `/api/validate`, `/api/voice`, `/api/tts`, `/api/samples`, `/health`, structured Cloud Run JSON logs. |
| [`lib/gemini.js`](lib/gemini.js) | `@google/genai` integration: `gemini-decision-1`, `gemini-4-hydrogen`, `gemini-4-neon` escalation, 20-frame `node:vm` custom code pre-flight, living-hero emoji sanitizer, `gemini-3.5-transcribe`, `gemini-3.8-flash-lite-tts`, `GEMINI_API_KEY_BACKUP` failover, muted WCAG palette sanitizer. |
| [`lib/grid.js`](lib/grid.js) | Grid validation, 0-1 BFS solver & verification stats, zero soft-lock blaster/chase unsealing, platformer 3-up/4-across repair, `modeDefaults` for instant remixes, local Coach fallback, and 11 built-in multi-genre samples. |
| [`lib/arcade-prompt.js`](lib/arcade-prompt.js) | `ARCADE_SDK_SPEC` prompt contract for Gemini-generated 60fps custom mini-games (muted palette, 2.5D `drawBlock3D`/`shadow`, 2025–26 kid-genre recipes, loop limits, kid-friendly remixes). |
| [`lib/media.js`](lib/media.js) | Fail-soft async `POST /api/art` (luminance-aware image generation + LRU cache) and stateless `POST /api/trailer` + `GET /api/trailer/:id[/video]` (`Range` & `HEAD` streaming). |
| [`public/game.js`](public/game.js) & [`public/modes/`](public/modes/) | High-DPI `SketchGame` core (`resize`, `setBackdrop`, `pause`/`resume`, `setHeroImage`, `R` instant retry) + modular 2.5D `maze.js`, `racer.js`, `platformer.js`, `blaster.js`. |
| [`public/arcade.js`](public/arcade.js) & [`public/api.js`](public/api.js) | CSP-isolated `<iframe sandbox="allow-scripts">` runner with tokenizer loop-guard instrumentation, Escape/R pass-through, + compressed `#lvlz=` (`deflate-raw`) share links. |
| [`public/sketchpad.js`](public/sketchpad.js), [`public/doodle.js`](public/doodle.js), [`public/sfx.js`](public/sfx.js) | Built-in notebook SketchPad (with non-exported tracing stencils), graph-paper-resistant doodle sprite cutter, and zero-asset Web Audio synth with pentatonic combo streaks. |
| [`public/media.js`](public/media.js), [`public/scene3d.js`](public/scene3d.js), [`public/media/`](public/media/) | Browser media client, lazy Three.js 3D storybook diorama (`public/vendor/three.module.min.js`) with in-place `setImage` cross-fades, pre-rendered looping `hero.mp4` + `hero.jpg`, and 6 transparent mascot PNGs. |
| [`public/app.js`](public/app.js), [`public/index.html`](public/index.html), [`public/style.css`](public/style.css) | Pastel studio UI, multimodal Idea+Sketch Create screen, Gemini's View Remix & tap-to-fix editor, Full-Screen Game Stage, slide-up Coach drawer, local sticker album, TTS Listen, and QR sharing modal. |

---

## How to Try It

1. **Try live in 30 seconds:** Open **[https://sketch-to-play-232627067329.asia-south1.run.app](https://sketch-to-play-232627067329.asia-south1.run.app)** on your phone or laptop.
2. **Draw or snap:** Tap **Draw here** (built-in SketchPad) or **Upload photo** of a paper maze (`#` walls, `o` coins, `x` enemy, `P` start, `F` finish), or type/speak an idea like *"a detective game where I find hidden clues"*.
3. **Review & Play:** Inspect **Gemini's Decision** + **Solver verified** badge, tap any tile to tweak, then hit **Play Game** to launch the full-screen stage with sound, your cutout doodle hero, AI **Coach**, and **Share QR**.
4. **Live demo script:** See [DEMO.md](DEMO.md) for a timed 2.5-minute judging walkthrough.

### Running Locally

```bash
npm install
cp .env.example .env      # add GEMINI_API_KEY (and optional GEMINI_API_KEY_BACKUP)
npm start                 # http://localhost:8080
```

Verification suites:

```bash
node lib/chat6-unit.test.js          # Unit, solver, sandbox security & backup-key failover tests
npm test                             # End-to-end live Gemini 4 + Decision 1 + Coach verification
npm run smoke -- --port 8088 --live  # Headless Chrome desktop (1280x800) + phone (390x844) + live upload
```

### Deploying to Google Cloud Run

```bash
gcloud run deploy sketch-to-play \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --env-vars-file env.yaml
```

> Put `GEMINI_API_KEY` (and optional `GEMINI_API_KEY_BACKUP`) in your untracked local `env.yaml` (never committed). On a personal Google Cloud project, link billing to your **`GDP Event Credit: Gemini 4 Sprints`** billing account.

---

## Audience Research

Backed by 2025–26 global and India youth-gaming research ([`research/AUDIENCE.md`](research/AUDIENCE.md), powered by **Gemini Deep Research** `deep-research-preview-04-2026` and cross-checked with Ofcom 2025/26, Newzoo 2026, Lumikai, FTC COPPA 2025, and India DPDP Rules 2025), focusing on instant <15-second browser play on budget Android phones, cozy tactile 2.5D visuals, custom hero expression, and zero-login privacy.

---

## Credits

Built for the **Gemini 4 Sprints** hackathon with Node.js, Express, vanilla HTML5 Canvas, `@google/genai`, Web Audio API, and vendored Three.js (MIT) — no frameworks, no build step, no user accounts.
