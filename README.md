<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/banner-dark.svg" />
  <img src="docs/images/banner-light.svg" alt="Sketch-to-Play — Draw on notebook paper, snap a photo, play inside a painted 3D world in seconds" width="100%" />
</picture>

<p>
  <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/btn-play-live.svg" alt="Play It Live on Cloud Run" height="46" /></a>&nbsp;&nbsp;<a href="DEMO.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/btn-demo-dark.svg" /><img src="docs/images/btn-demo.svg" alt="2.5-Min Demo Script" height="40" /></picture></a>&nbsp;&nbsp;<a href="https://sketch-to-play-1097141934092.asia-south1.run.app/print.html"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/btn-grid-dark.svg" /><img src="docs/images/btn-grid.svg" alt="Printable Grid Sheet" height="40" /></picture></a>&nbsp;&nbsp;<a href="research/AUDIENCE.md"><picture><source media="(prefers-color-scheme: dark)" srcset="docs/images/btn-research-dark.svg" /><img src="docs/images/btn-research.svg" alt="2025-26 Youth Study" height="40" /></picture></a>
</p>

<sub>
  <a href="#-60-second-judge-test-drive">⚡ 60s Judge Test Drive</a> &nbsp;·&nbsp;
  <a href="#-8-playable-game-modes--14-instant-worlds">🎮 8 Game Modes</a> &nbsp;·&nbsp;
  <a href="#-how-it-uses-gemini-4">🧠 Gemini 4 Model Matrix</a> &nbsp;·&nbsp;
  <a href="#️-how-it-works--architecture">🏗️ Architecture</a> &nbsp;·&nbsp;
  <a href="#-run-locally--deploy">🚀 Run &amp; Deploy</a> &nbsp;·&nbsp;
  <a href="#-audience-research-20252026">📊 Audience Research</a>
</sub>

<br/><br/>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/stats-dark.svg" />
  <img src="docs/images/stats-light.svg" alt="9 Gemini Models · 100% Solvable · 0 ms Added Wait · Zero Accounts" width="100%" />
</picture>

<img src="docs/images/hero-flow.webp" alt="1. Hand-Drawn Sketch to 2. Gemini 4 Vision + Solver to 3. Playable 3D Game in Seconds" width="100%" />

</div>

---

## ✨ Built for a 9-Year-Old's Notebook — With Human Control First

<table>
  <tr>
    <td width="46%" align="center" valign="middle">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app">
        <img src="docs/images/hero-living-notebook.gif" alt="Gemini Omni 1.2 Flash looping intro: a hand-drawn notebook sketch coming alive as a miniature 3D world" width="100%" />
      </a>
      <sub><strong>Notebook → Living World</strong> · Pre-rendered with <code>gemini-omni-1.2-flash</code> so the Home Studio opens with zero wait.</sub>
    </td>
    <td width="54%" align="center" valign="middle">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app">
        <img src="docs/images/review-live.webp" alt="Gemini's View human-in-the-loop review screen with Kid-safe badge, Solver proof, Remix chips, and Tap-to-Fix grid" width="100%" />
      </a>
      <sub><strong>Gemini's View (Human-in-the-Loop)</strong> · Kid-safe gate, calibrated confidence, creative twist, solver proof, 1-tap Remix chips, photo-trace slider &amp; Tap-to-Fix tiles.</sub>
    </td>
  </tr>
</table>

<p align="center">
  <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/home-midnight-dark.webp" alt="Sketch-to-Play home screen in the Midnight Dark theme" width="100%" /></a>
  <sub><strong>Midnight Dark theme</strong> · tap the dark swatch in the top bar; the choice is remembered on the device.</sub>
</p>

**Sketch-to-Play** is designed for a specific player: **a 9-year-old who doodles mazes, race tracks, and monster castles in a school notebook** and wants to play, hear, remix, and share them with friends on a phone or laptop in seconds — **with zero coding, zero accounts, zero ads, and zero chat with strangers**.

- **Paper-first & venue-proof:** Snap a live camera photo (`capture="environment"`), pick an existing photo from your **Phone Gallery**, print our 4-guide [grid sheet](https://sketch-to-play-1097141934092.asia-south1.run.app/print.html) (`Grid`, `Race Track`, `Sky Ledges`, `Freehand`), or draw directly in the built-in **SketchPad** with optional non-exported tracing stencils — paired with a spoken or typed game idea.
- **People stay in control:** Before play starts, **Gemini's View** displays the full **Gemini's Decision** card (`✓ Kid-safe` gate, calibrated `gemini-decision-1` confidence, `⚡ Escalated to Gemini 4 Neon` badge when `< 78%` confident or high-complexity, creative twist, and formal solver / 20-frame VM proof), overlays the digital grid onto your photo while preserving your exact drawn coin/enemy counts, protects `P` and `F` while you tap to edit tiles (`POST /api/validate`), and lets you switch between **Cute Kawaii Hero presets**, **live AI-generated character sprites (`POST /api/art/character` + 1-tap reroll)**, and your **die-cut hand-drawn sketch cutout**.
- **Full-Screen 2.5D + 3D Game Stage:** Opens into an atmospheric 60 fps world with zero-asset Web Audio pentatonic SFX, async Gemini storybook backdrops + a lazy Three.js 3D paper-craft diorama (**0 ms added build wait**), a stateful **AI Game Coach**, local best-time & sticker album (`localStorage`), and compressed `#lvlz=` QR codes to challenge a friend.

---

## ⚡ 60-Second Judge Test Drive

> [!TIP]
> **Open [sketch-to-play-1097141934092.asia-south1.run.app](https://sketch-to-play-1097141934092.asia-south1.run.app) (with sound on!) and try these 3 flows in under a minute:**
> 1. **Sketch → Cutout Hero + Solver Proof:** Tap **Draw here** (or upload any paper sketch with a little doodle character beside `P`) → inspect **Gemini's View** (`✓ Kid-safe`, `✓ Solver verified`, photo-trace slider, and 1-tap **Remix my sketch** chips) → hit **Play Game**.
> 2. **Any-Game Sandbox + Async Painted 3D World:** Tap **Create a Game** and type *"gully cricket super sixes"* or *"mini GTA pizza delivery chase"* → `gemini-4-hydrogen` builds a kid-friendly 60 fps `ArcadeSDK` mini-game verified across **20 server VM frames**, while `/api/art` + Three.js fade in a custom painted world behind you.
> 3. **Talk to Coach + Scan QR on Your Phone:** Inside the Stage, tap **`✨` Coach** and ask *"switch to icy snow and make me faster"*, tap **`🔊 Listen`** for Gemini TTS story narration, then tap **Share** to scan the `#lvlz=` QR code on a phone!
>
> *(Full timed 2.5-minute walkthrough & fallback cheatsheet: **[DEMO.md](DEMO.md)**)*

| Paper Symbol | Meaning Across Genres | Controls (Desktop & Mobile) |
| :--- | :--- | :--- |
| `⬛` `#` **Wall / Track / Ledge** | Maze blocks, kerbed track borders, platform ledges, or asteroid cover | <kbd>W</kbd><kbd>A</kbd><kbd>S</kbd><kbd>D</kbd> or <kbd>▲</kbd><kbd>◀</kbd><kbd>▼</kbd><kbd>▶</kbd> — Steer / Move / Jump |
| `⬜` `.` **Open Space** | Walkable floor, asphalt road, or open sky | <kbd>Space</kbd> — Dash / Turbo / Jump / Laser / Flap |
| `⭕` `o` **Pickup / Boost** | Gold coins, Nitro pads, Platformer stars, or Triple-Laser cells | <kbd>R</kbd> — Instant Retry &nbsp;·&nbsp; <kbd>Esc</kbd> — Exit Full-Screen Stage |
| `❌` `x` **Hazard / Foe** | Patrol foes, Oil slicks (360° spin), Stompable critters, or UFO waves | **Touch:** Translucent D-Pad + Cooldown Action Pill |
| `🅿️` `P` **Start** &nbsp;·&nbsp; `🚩` `F` **Goal** | Hero spawn (cuts out your drawn hero!) &amp; finish flag / warp gate | **Share:** 1-tap QR Modal (`#lvlz=` deflate-raw URL) |

---

## 🎮 8 Playable Game Modes & 14 Instant Worlds

Every sketch or idea routes automatically to the best-fitting engine — or remixes across genres in one tap on **Gemini's View**:

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/mode-racer.webp" alt="Drift Racer full-screen stage" width="100%" /></a><br/>
      <strong>🏎️ Drift Racer (<code>racer</code>)</strong><br/>
      <sub>2.5D kerbed asphalt circuit on mowed turf, 3-2-1 Rocket Start, dual-BFS checkpoints, 2-tier Drift Mini-Turbo, session <code>★ BEST</code> pace ghost &amp; speedometer.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/mode-platformer.webp" alt="Side Platformer full-screen stage" width="100%" /></a><br/>
      <strong>🍄 Side Platformer (<code>platformer</code>)</strong><br/>
      <sub>Border-free 2.5D ledges, coyote time + jump buffering + double-jump flip (guaranteed 3-up / 4-across reach), recessed lava/water basins, obby checkpoints &amp; head stomps.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/mode-blaster.webp" alt="Space Blaster full-screen stage" width="100%" /></a><br/>
      <strong>🚀 Space Blaster (<code>blaster</code>)</strong><br/>
      <sub>Deep-space starfield &amp; cratered 2.5D asteroids (plus sunlit water-balloon/snow arenas), 2-wave UFOs + Commander boss, sightline aim-assist &amp; Triple-Laser cells.</sub>
    </td>
  </tr>
  <tr>
    <td width="33%" align="center" valign="top">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/mode-custom.webp" alt="Custom Any-Game Sandbox Candy Castle" width="100%" /></a><br/>
      <strong>🪄 Any-Game Sandbox · Arcade</strong><br/>
      <sub>Gemini writes bespoke 60 fps <code>ArcadeSDK</code> games (<em>Flappy</em>, <em>Brick Breaker</em>, <em>Fruit Catcher</em>, <em>Cricket</em>) in a CSP-locked iframe with 50,000-turn loop guards.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/mode-detective.webp" alt="Lantern Manor Clues 3D Diorama" width="100%" /></a><br/>
      <strong>🕵️ Any-Game Sandbox · 3D Worlds</strong><br/>
      <sub><em>Lantern Manor Clues</em> &amp; <em>Sunstone Runner</em> framed by async Gemini storybook paintings and sculptural Three.js paper-craft dioramas.</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/mode-maze.webp" alt="4 Distinct 2.5D Maze Modes" width="100%" /></a><br/>
      <strong>🚩 4 Distinct 2.5D Maze Modes</strong><br/>
      <sub><strong>Maze Quest</strong>, <strong>Treasure Lock</strong> (keys + padlock), <strong>Monster Tag</strong> (BFS chasers), and <strong>Time Dash</strong> (+3s coins) with 2-tile ⚡ Dash &amp; combo pitch.</sub>
    </td>
  </tr>
</table>

### 📱 Portrait Phone 3D Cyclorama & Home Studio

<table>
  <tr>
    <td width="52%" align="center" valign="middle">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/home-desktop.webp" alt="Home Studio on Desktop" width="100%" /></a><br/>
      <sub><strong>Desktop Home Studio (<code>1280×800</code>)</strong> · Looping Omni video, mascot presenter, Today's Sketch Challenge, 0/5 local sticker album &amp; Parent/Teacher trust badge.</sub>
    </td>
    <td width="24%" align="center" valign="middle">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/home-phone.webp" alt="Home Studio on 390px Phone" width="100%" /></a><br/>
      <sub><strong>Phone Home (<code>390×844</code>)</strong></sub>
    </td>
    <td width="24%" align="center" valign="middle">
      <a href="https://sketch-to-play-1097141934092.asia-south1.run.app"><img src="docs/images/mode-phone-3d.webp" alt="Portrait-reframed 3D cyclorama on 390px phone" width="100%" /></a><br/>
      <sub><strong>Portrait 3D Stage (<code>390×844</code>)</strong></sub>
    </td>
  </tr>
</table>

---

## 🧠 How It Uses Gemini 4

> [!NOTE]
> **Live demo after the event (29-11-2026):** the temporary Gemini 4 lab keys have been retired, so the public Cloud Run URL now runs on `gemini-3.5-flash-lite` through a personal AI Studio key (`GEMINI_API_KEY_BACKUP`). The code paths are the same; the Gemini 4 models below are used whenever a key with access is set. Demo video: [Google Drive folder](https://drive.google.com/drive/folders/1p_ofTq21ihtRLtgmB4t3vLVX9TkrpCPk).

Every model in the stack serves a distinct, verifiable job — keeping the critical build path fast while enriching the world asynchronously:

| Stage | Gemini Model / Agent | Live Role in Sketch-to-Play | Real Latency & Guardrail |
| :--- | :--- | :--- | :--- |
| **1. Calibrated Gate** | `gemini-decision-1` (`v1beta` Decisions API) | Scores `is_kid_safe`, `photo_quality` (`usable`/`blank`/`blurry`/`dark`), `complexity`, and `best_engine` across sketches, text, audio &amp; Coach | **~400–1,600 ms** · `0` output tokens · parallelized when mode is chosen |
| **2. Primary Builder** | `gemini-4-hydrogen` | High-res (`resolution: "high"`) sketch-to-JSON (`title`, `story`, `twist`, WCAG `palette`, `grid`, doodle `heroBox`/`goalBox`) + 60 fps `ArcadeSDK` JS | **~6–14 s** · strict JSON schema + kid-friendly remixing of famous IPs |
| **3. Smart Escalation** | `gemini-4-neon` | Takes over automatically when `gemini-decision-1` reports `confidence < 0.78` or `complexityScore >= 1.15` | Surfaces prominent **`⚡ Escalated to Gemini 4 Neon`** badge on **Gemini's Decision** card |
| **4. Self-Healing & Coach** | `gemini-4-hydrogen` + `previous_interaction_id` | Stateful `/api/adapt` Coach (tunes grid, physics, 20+ themes, living sprites, custom JS) + automatic 1-turn repair if custom JS fails VM check | **20-frame `node:vm` Chrome-parity pre-flight** + `≤ 34s` wall-clock cap + `fallbackGenre` safety |
| **5. Voice Input** | `gemini-3.5-transcribe` | Transcribes spoken kid game ideas (`POST /api/voice` &amp; multimodal `/api/level`) | Max 3 MB clip · skipped automatically if browser speech text already exists |
| **6. Story Narration** | `gemini-3.8-flash-lite-tts` (→ `3.8-flash-tts`) | Reads level stories &amp; twists aloud via **`🔊 Listen`** (`POST /api/tts`, `Kore` voice) | **~3.6 s** first call · **0 ms** on repeat via 24-entry server LRU WAV cache |
| **7. Painted Worlds & Cute Heroes** | `gemini-3.1-flash-lite-image` (→ `nano-banana-2.1`) | Paints soft 16:9 storybook backdrops (`POST /api/art`) + bespoke kawaii 2.5D hero sprites (`POST /api/art/character`) *after* build completes, plus 6 instant kawaii goggle-cat/dragon/rocket presets &amp; 6 mascot poses | **~3.5–6.8 s** · **0 ms added build wait** · edge flood-fill sprite cutout |
| **8. Living Video** | `gemini-omni-1.2-flash` | Generated the looping Home Studio intro (`public/media/hero.mp4`) + stateless on-demand 5 s trailers (`POST /api/trailer`) | Multi-instance Cloud Run stateless polling · hard-capped (20/hr, button-only) |
| **9. Youth Research** | `deep-research-preview-04-2026` | Grounded our 2025–26 India &amp; global youth gaming report ([`research/AUDIENCE.md`](research/AUDIENCE.md)) | Cross-checked against Ofcom 2025/26, Newzoo 2026, Lumikai, COPPA &amp; India DPDP |

> [!IMPORTANT]
> **Zero-Breakage Resilience & Post-Hackathon Key Failover (`GEMINI_API_KEY_BACKUP`):**
> - **Proof-carrying grids (`lib/grid.js`):** Every AI or player-edited grid passes rectangularity, single `P`/`F`, 0-1 BFS minimal wall-opening, blaster/chase anti-soft-lock, and platformer `3-up / 4-across` jump-arc reachability checks — returning `{ solvable, pathLength, wallsOpened, checks }`.
> - **Post-hackathon continuity:** API keys stay strictly server-side (with automatic key redaction in logs). If `GEMINI_API_KEY` ever hits `401`/`403`/`API_KEY_INVALID`/`PERMISSION_DENIED` (or the empty-body `400` a deleted key returns) after the temporary hackathon lab key expires and `GEMINI_API_KEY_BACKUP` is set, `lib/gemini.js` permanently fails over in-process to `gemini-3.5-flash-lite` / `gemini-3.1-flash-lite` + deterministic kid-safety checks so the live URL keeps working for asynchronous judging.

---

## 🏗️ How It Works & Architecture

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'primaryColor': '#F3ECFF', 'primaryTextColor': '#2C1A57', 'primaryBorderColor': '#8B5CF6', 'lineColor': '#6B36D6', 'secondaryColor': '#E6F8EE', 'tertiaryColor': '#FFF5DC', 'fontFamily': 'Segoe UI, system-ui, sans-serif'}}}%%
flowchart TB
  U["✏️ 1. Paper Photo, Built-in SketchPad, or Voice Idea"] --> API["POST /api/level · Express on Cloud Run"]
  API --> D1["🎯 gemini-decision-1 (v1beta)<br/>Kid-Safe · Photo Quality · Engine · Confidence"]
  D1 -->|"Confidence ≥ 0.75"| H["⚡ gemini-4-hydrogen<br/>High-Res Vision + Structured JSON + ArcadeSDK JS"]
  D1 -->|"Confidence < 0.75 or Complex"| N["🧠 gemini-4-neon<br/>Escalated Multimodal Reasoning"]
  H --> V["🛡️ lib/grid.js + node:vm Pre-Flight<br/>0-1 BFS · Platformer 3×4 Reach · 20-Frame Sandbox Check"]
  N --> V
  V -->|"Self-heal retry via previous_interaction_id if VM fails"| H
  V --> R["🔍 2. Gemini's View (Human Control)<br/>Decision Card · Remix Chips · Photo Overlay · Tap-to-Fix (/api/validate)"]
  R --> P["🎮 3. Full-Screen 60fps Game Stage<br/>2.5D Canvas / CSP Sandbox iframe + Cutout Hero + Web Audio SFX"]
  P <-->|"Stats or free-text request"| C["✨ Stateful AI Coach · POST /api/adapt<br/>(previous_interaction_id)"]
  P --> TTS["🔊 Story Narration · POST /api/tts<br/>(gemini-3.8-flash-lite-tts)"]
  P -.->|"Async after Play starts (0 ms build wait)"| M["🎨 Painted Worlds & 3D Diorama<br/>POST /api/art · Three.js Cyclorama · Optional /api/trailer"]
```

```mermaid
%%{init: {'theme': 'base', 'themeVariables': { 'primaryColor': '#FAF7FF', 'primaryTextColor': '#2C1A57', 'primaryBorderColor': '#9D7DF2', 'lineColor': '#7D4CE0', 'fontFamily': 'Segoe UI, system-ui, sans-serif'}}}%%
flowchart TB
  subgraph Browser["Browser Client · Vanilla HTML5 Canvas + Web Audio (Zero Build Step)"]
    UI["public/app.js + index.html + style.css<br/>Home · Create · Gemini's View · Full-Screen Stage"]
    ENG["public/game.js + modes/{maze,racer,platformer,blaster}.js<br/>High-DPI 60fps Engine · SketchSFX · SketchDoodle · SketchPad"]
    ARC["public/arcade.js + api.js<br/>CSP Sandboxed ArcadeSDK iframe · 50k Loop Guards · #lvlz= QR"]
    MED["public/media.js + scene3d.js + vendor/three.module.min.js<br/>Async Backdrop/Trailer Client &amp; Portrait-Aware 3D Diorama"]
  end

  subgraph CloudRun["Node.js + Express Server · Google Cloud Run (asia-south1)"]
    SRV["server.js + config.js<br/>/api/level · /api/adapt · /api/validate · /api/voice · /api/tts · /health"]
    GEM["lib/gemini.js + lib/arcade-prompt.js<br/>Decision 1 · Hydrogen · Neon · 20-Frame VM · Backup Key Failover"]
    GRD["lib/grid.js<br/>0-1 BFS Solver · Platformer 3×4 Repair · 11 Built-In Worlds"]
    MLA["lib/media.js<br/>/api/art (12 MB LRU) · /api/trailer (Stateless Poll + Range Stream)"]
  end

  UI --> ENG
  UI --> ARC
  UI -.-> MED
  ARC -->|"JSON / Multipart"| SRV
  MED -->|"Fail-soft Async"| MLA
  SRV --> GEM
  SRV --> GRD
  SRV --> MLA
```

| File / Path | Responsibility |
| :--- | :--- |
| [`server.js`](server.js), [`config.js`](config.js) | Express server, upload &amp; rate limits, `/api/level`, `/api/adapt`, `/api/validate`, `/api/voice`, `/api/tts`, `/api/samples`, `/health`, structured Cloud Run JSON logs. |
| [`lib/gemini.js`](lib/gemini.js) | `@google/genai` layer: `gemini-decision-1`, `gemini-4-hydrogen`, `gemini-4-neon` escalation, 20-frame `node:vm` custom code pre-flight, living-hero sanitizer, `gemini-3.5-transcribe`, `gemini-3.8-flash-lite-tts`, `GEMINI_API_KEY_BACKUP` failover, WCAG palette sanitizer. |
| [`lib/grid.js`](lib/grid.js) | Grid validation, 0-1 BFS solver &amp; verification proof, blaster/chase anti-soft-lock unsealing, platformer `3×4` jump-arc &amp; lava-basin repair, `modeDefaults`, local Coach fallback, and 11 showcase worlds. |
| [`lib/arcade-prompt.js`](lib/arcade-prompt.js) | `ARCADE_SDK_SPEC` prompt contract for Gemini-generated 60 fps custom mini-games (muted palette, 2.5D `drawBlock3D`/`shadow`, kid-genre recipes, no-sketch wall guard). |
| [`lib/media.js`](lib/media.js) | Fail-soft async `POST /api/art` (20-theme world-cue prompts + 12 MB LRU cache) and stateless `POST /api/trailer` + `GET /api/trailer/:id[/video]` (`Range` &amp; `HEAD` streaming). |
| [`public/game.js`](public/game.js), [`public/modes/`](public/modes/) | High-DPI `SketchGame` core (`resize`, `setBackdrop`, `pause`/`resume`, `setHeroImage`, `R` retry) + modular 2.5D `maze.js`, `racer.js`, `platformer.js`, `blaster.js`. |
| [`public/arcade.js`](public/arcade.js), [`public/api.js`](public/api.js) | CSP-isolated `<iframe sandbox="allow-scripts">` runner with tokenizer loop-guard instrumentation + compressed `#lvlz=` (`deflate-raw`) QR share links. |
| [`public/sketchpad.js`](public/sketchpad.js), [`public/doodle.js`](public/doodle.js), [`public/sfx.js`](public/sfx.js) | Lavender notebook SketchPad (with tracing stencils), graph-paper-resistant doodle cutout (`<= 128px`), and zero-asset Web Audio synth with pentatonic combo streaks. |
| [`public/media.js`](public/media.js), [`public/scene3d.js`](public/scene3d.js), [`public/media/`](public/media/) | Browser media client, lazy Three.js 3D paper-craft diorama (`public/vendor/three.module.min.js`) with portrait cyclorama framing &amp; dual-mesh cross-fades, `hero.mp4`, 7 showcase backdrops, and 6 transparent mascot PNGs. |
| [`public/app.js`](public/app.js), [`public/index.html`](public/index.html), [`public/style.css`](public/style.css), [`public/print.html`](public/print.html) | Studio UI, Create flow, Gemini's View editor, Full-Screen Game Stage, Coach drawer, local sticker album, TTS Listen, QR modal, and 4-guide printable worksheet. |

---

## 🚀 Run Locally & Deploy

```bash
npm install
cp .env.example .env      # set your AI Studio GEMINI_API_KEY (and optional GEMINI_API_KEY_BACKUP)
npm start                 # http://localhost:8080
```

**Automated Verification Suites (0 console/page errors across Desktop `1280×800` & Phone `390×844`):**

```bash
node lib/chat6-unit.test.js          # Solver, 20-frame VM security, kid-safety & backup-key failover unit tests
npm test                             # Live Gemini 4 + Decision 1 + Custom Arcade + Coach end-to-end check
npm run smoke -- --port 8088 --live  # Real Chrome E2E across all 11 worlds (desktop + phone) + live sketch upload
```

**Deploy to Google Cloud Run (`asia-south1`):**

```bash
gcloud run deploy sketch-to-play \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --env-vars-file env.yaml
```

> Keep `GEMINI_API_KEY` (and optional `GEMINI_API_KEY_BACKUP`) inside your untracked local `env.yaml` — never committed. On a personal Google Cloud project, link billing to your **`GDP Event Credit: Gemini 4 Sprints`** billing account.

---

## 📊 Audience Research (2025–2026)

Grounded in [`research/AUDIENCE.md`](research/AUDIENCE.md) (generated with **Gemini Deep Research** `deep-research-preview-04-2026` across 56 sources and cross-verified with Ofcom 2025/26, Newzoo 2026, Lumikai, US FTC COPPA 2025, and India DPDP Rules 2025):

- **Instant browser play wins on real devices:** In India (~92%+ Android, storage-conscious) and school Chromebooks worldwide, `< 15-second` zero-install web games beat heavy app downloads.
- **Self-expression & cozy 2.5D worlds drive replay:** Turning a kid's own drawing into the playable hero (`SketchDoodle`), obby checkpoints, ghost laps, rising coin-combo audio, a daily sketch prompt, and local stickers drive retention without accounts.
- **Privacy by architecture:** Collecting zero PII with **No Login · No Ads · No Chat** aligns structurally with India DPDP and US COPPA requirements for parents and classrooms.

---

<div align="center">
  <sub>Built for the <strong>Gemini 4 Sprints</strong> hackathon with Node.js, Express, vanilla HTML5 Canvas, <code>@google/genai</code>, Web Audio API, and vendored Three.js (MIT) — no frameworks, no build step, no user accounts.</sub>
</div>
