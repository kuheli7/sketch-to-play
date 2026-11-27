# Parallel Build Sync Contract (`Sketch-to-Play`)

This document tracks the shared HTTP APIs, frontend JS interfaces, and module boundaries across parallel Antigravity chats.

> **8-chat overnight build is active:** See [SESSIONS.md](./SESSIONS.md) for the authoritative file-ownership table, branch map (`s1-engine` … `s7-ui`, `main`), and safety rules. This file records all shared contracts (including additive 8-chat contracts) so every chat codes against the same interfaces.

---

## 1. Folder & File Ownership

| Path | Owner | Purpose |
|---|---|---|
| `public/game.js`, `public/modes/maze.js`, `public/sfx.js` | **Chat 1 (`s1-engine`)** | Shared canvas core (`window.SketchGame`), maze modes (`quest`, `treasure`, `chase`, `rush`), Web Audio synth (`window.SketchSFX`) |
| `public/modes/racer.js` | **Chat 2 (`s2-racer`)** | 60fps Drift Racer mode (`racer`) |
| `public/modes/platformer.js` | **Chat 3 (`s3-platformer`)** | 60fps Side-View Platformer mode (`platformer`) |
| `public/sketchpad.js`, `public/doodle.js`, `public/modes/blaster.js` | **Chat 4 (`s4-blaster`)** | Full-screen notebook drawing pad (`window.SketchPad`), doodle hero cutout (`window.SketchDoodle`), 60fps Space Blaster mode (`blaster`) |
| `public/arcade.js`, `public/api.js`, `lib/arcade-prompt.js` | **Chat 5 (`s5-arcade`)** | Sandboxed `ArcadeSDK` iframe host (`window.SketchArcade`), client API & compressed share links (`window.SketchAPI`), `ArcadeSDK` Gemini prompt spec |
| `lib/` (except `lib/arcade-prompt.js`), `server.js`, `config.js` | **Chat 6 (`s6-gemini`)** | Express server, `gemini-decision-1` router, `gemini-4-hydrogen` & `gemini-4-neon` calls, backup API key failover, `gemini-3.5-transcribe`, 0-1 BFS & platformer validator, `/api/validate` |
| `public/index.html`, `public/app.js`, `public/style.css`, `public/print.html` | **Chat 7 (`s7-ui`)** | Full UI matching `docs/design/`, Screen 2 tap-to-fix editor, Decision/Verification card, Coach panel, voice/pad wiring |
| `README.md`, `DEMO.md`, `docs/`, `scripts/`, `package.json`, `.gitignore`, `SESSIONS.md`, `PARALLEL_BUILD.md`, `AGENTS.md` | **Chat 8 (`main`)** | Smoke suite (`scripts/smoke.mjs`), integration merges, pushing, Cloud Run deployment, docs |
| `reports/chat-N.md` | **Each Chat N** | Persistent per-chat progress, decisions, cross-chat requests, and open bugs |
| `ui-preview/*` | **Legacy / Ignored** | Untracked experimental prototypes (`ui-preview/` is in `.gitignore` & `.gcloudignore`) |

---

## 2. Backend HTTP API Contracts

All API updates are **additive only** (new optional fields; never rename or remove existing fields).

### `GET /healthz`
- Returns `200 OK` plain text `"ok"`.

### `GET /api/samples`
- Returns `{ samples: SampleLevel[] }` (8 instant-play showcase levels across `racer`, `platformer`, `blaster`, `custom`, `quest`, `treasure`, `chase`, `rush`).

### `POST /api/level`
Accepts **either**:
- `multipart/form-data`:
  - `image` (file, image/*, max 10 MB) — optional ONLY if `imageDataUrl` or text/audio idea is given
  - `audio` (file, audio/*, max 3 MB) — optional spoken idea clip
  - `prompt` (string, max 500 chars) — optional description (e.g., `"F1 drift track"` or `"Brick Breaker"`)
  - `preferredMode` (`"auto" | "racer" | "platformer" | "blaster" | "custom" | "quest" | "treasure" | "chase" | "rush"`) — optional
- OR `application/json`:
  - `{ imageDataUrl?, audioDataUrl?, prompt?, preferredMode? }`

**Response (`200 OK`):**
```json
{
  "title": "Turbo Paper Speedway",
  "story": "Rev your pencil racer around the hairpin circuit...",
  "theme": "terracotta",
  "gameMode": "racer",
  "fallbackGenre": "racer",
  "physics": { "speed": 1.12, "drift": 0.92, "gravity": 1, "jumpForce": 1, "fireRate": 1, "laps": 2 },
  "sprites": {
    "hero": "🏎️",
    "coin": "⚡",
    "foe": "🛢️",
    "goal": "🏁",
    "coinLabel": "Nitro Pads",
    "foeLabel": "Oil Slicks"
  },
  "grid": ["################", "#P..o......o...#", "..."],
  "fixes": [],
  "sketchNotes": "Detected a looped paper track with 3 boost pads.",
  "voiceSummary": "F1 drift track",
  "customGame": null,
  "heroBox": [420, 110, 560, 240],
  "goalBox": [180, 760, 310, 890],
  "decision": {
    "kidSafe": true,
    "bestEngine": "racer",
    "confidence": 0.92,
    "complexityScore": 0.6,
    "escalated": false,
    "unusablePhoto": false,
    "photoTip": null,
    "keySlot": "primary",
    "modelUsed": "gemini-4-hydrogen",
    "source": "gemini-decision-1"
  },
  "verification": {
    "solvable": true,
    "pathLength": 18,
    "wallsOpened": 0,
    "checks": ["rectangular", "single-P-and-F", "bfs-solvable"]
  },
  "interactionId": "int_...",
  "stats": { "rows": 9, "cols": 16, "coins": 3, "enemies": 3, "shortestPathLen": 18 },
  "source": "gemini",
  "model": "gemini-4-hydrogen",
  "buildMs": 3120,
  "note": null
}
```
> Notes:
> - When `gameMode === "custom"`, `customGame` contains `{ genreLabel, controlsHint, code }`. On any Gemini/syntax error, the server retries once with `previous_interaction_id` and otherwise falls back gracefully to a built-in engine or sample level.
> - **New optional fields on `/api/level`:**
>   - `heroBox`, `goalBox`: optional `[ymin, xmin, ymax, xmax]` normalized bounding boxes in `0..1000` (for `SketchDoodle.cutout`).
>   - `decision.escalated` (`boolean`): `true` when escalated to `gemini-4-neon` (e.g., `complexityScore >= 1.5` or `confidence < 0.75`).
>   - `decision.unusablePhoto` (`boolean`) and `decision.photoTip` (`string | null`): set when a photo is blank, blurry, or too dark.
>   - `decision.keySlot` (`"primary" | "backup"`) and actual model run: reports backup API key failover (`GEMINI_API_KEY_BACKUP` using fallback models) without ever exposing any key.
>   - `verification`: `{ solvable: boolean, pathLength: number, wallsOpened: number, checks: string[] }`.

### `POST /api/validate` *(New — Screen 2 Tap-to-Fix Editor)*
Runs the same server grid & reachability validator (`lib/grid.js`) after the player edits tiles or switches mode on Screen 2.

**Request JSON:**
```json
{
  "grid": ["############", "..."],
  "mode": "platformer"
}
```
**Response (`200 OK`):**
```json
{
  "grid": ["############", "..."],
  "verification": {
    "solvable": true,
    "pathLength": 14,
    "wallsOpened": 1,
    "checks": ["rectangular", "single-P-and-F", "platformer-floor", "platformer-reachable"]
  },
  "changed": true
}
```

### `POST /api/adapt`
**Request JSON:**
```json
{
  "grid": ["############", "..."],
  "deaths": 3,
  "timeSec": 28,
  "coins": 1,
  "totalCoins": 4,
  "won": false,
  "requestedMode": "auto",
  "request": "add lava and make me faster",
  "gameMode": "racer",
  "title": "Turbo Paper Speedway",
  "previousInteractionId": "int_...",
  "physics": { "speed": 1.12, "drift": 0.92, "gravity": 1, "jumpForce": 1, "fireRate": 1, "laps": 2 },
  "customGame": null
}
```
> **New optional field:** `request` (`string`, optional free-text player instruction applied using the stored interaction).

**Response (`200 OK`):**
```json
{
  "grid": ["############", "..."],
  "physics": { "speed": 1.0, "drift": 1.05, "gravity": 1, "jumpForce": 1, "fireRate": 1, "laps": 2 },
  "customGame": null,
  "difficultyScale": 0.8,
  "interactionId": "int_...",
  "hint": "I widened the hairpin turn so you can drift cleanly!",
  "difficultyChange": "easier",
  "fixes": [],
  "source": "gemini",
  "model": "gemini-4-hydrogen",
  "buildMs": 1980
}
```

### `POST /api/voice`
- Accepts `multipart/form-data` (`audio` file, max 3 MB) or JSON `{ audioDataUrl }`.
- Uses `gemini-3.5-transcribe` (with `gemini-4-hydrogen` fallback) to return `{ text: string, source: "gemini" | "fallback" }`.

### `POST /api/tts` *(Optional)*
- Optional endpoint (Chat 6 stretch item) for a `🔊 Listen` button that narrates the level story/hint using the Gemini TTS model from `gemini-api-dev`.

---

## 3. Frontend JS Hooks & Shared Contracts

### Script Load Order (`public/index.html`)
Load scripts in this exact order:
1. `/api.js`
2. `/sfx.js`
3. `/doodle.js`
4. `/sketchpad.js`
5. `/arcade.js`
6. `/game.js`
7. `/modes/maze.js`
8. `/modes/racer.js`
9. `/modes/platformer.js`
10. `/modes/blaster.js`
11. `/app.js`

### `window.SketchAPI` (`public/api.js`)
- `SketchAPI.downscaleImage(file, maxDim = 1280)` → `Promise<{ blob, dataUrl }>`
- `SketchAPI.buildLevel({ file, imageDataUrl, prompt, audioBlob, preferredMode })` → `Promise<LevelPayload>`
- `SketchAPI.adaptLevel({ grid, deaths, timeSec, coins, totalCoins, won, requestedMode, request, gameMode, title, previousInteractionId, physics, customGame })` → `Promise<AdaptPayload>`
- `SketchAPI.transcribeVoice(audioBlob)` → `Promise<{ text, source }>`
- `SketchAPI.fetchSamples()` → `Promise<SampleLevel[]>`
- `SketchAPI.encodeShareHash(levelObj)` / `SketchAPI.decodeShareHash()` → URL-safe hash sharing (`#lvl=...`); Chat 5 adds `CompressionStream("deflate-raw")` + base64url compression for large custom games while preserving backward compatibility with legacy hashes and falling back cleanly when `CompressionStream` is unavailable.

### `window.SketchSFX` (`public/sfx.js`)
- `SketchSFX.play(name)` — valid names: `"coin" | "jump" | "laser" | "hurt" | "boost" | "win" | "click"`.
- `SketchSFX.setMuted(bool)` — toggles mute and persists in `localStorage`.
- `SketchSFX.muted` — current boolean mute flag.

### `window.SketchPad` (`public/sketchpad.js`)
- `SketchPad.open(onDone)` — opens a full-screen touch/mouse notebook drawing pad (thick dark marker, eraser, undo, clear, grid toggle, symbol legend, Done / Cancel). Calls `onDone(pngBlob)` (white paper background, dark strokes) on Done, or `onDone(null)` on Cancel.

### `window.SketchDoodle` (`public/doodle.js`)
- `SketchDoodle.cutout(imageFileOrUrl, box)` → `Promise<HTMLCanvasElement | null>`
  - `box`: `[ymin, xmin, ymax, xmax]` in `0..1000`.
  - Crops the photo to `box`, removes light/white paper background, trims empty edges, and returns a transparent canvas (`<= 128px`) or `null`.

### `window.SketchGame` (`public/game.js`) & `window.SketchModes` (`public/modes/*.js`)
```js
const game = window.SketchGame.mount(canvasEl, {
  onHudUpdate: ({ coinsGot, coinsTotal, deaths, timeSec, timeLeftSec, mode, locked, lap, lapsTotal, foesRemaining, actionReady }) => {},
  onWin: ({ coinsGot, coinsTotal, deaths, timeSec, stars, mode }) => {},
  onLoss: ({ reason, deaths, coinsGot, coinsTotal, timeSec, mode }) => {},
  onDeath: ({ deaths }) => {}
});

game.loadLevel(levelObj);          // supports all 8 modes including 'custom' via SketchArcade
game.step(dx, dy);                 // discrete maze step (or tap nudge)
game.setInput(name, down);         // 'left' | 'right' | 'up' | 'down' | 'action', boolean
game.triggerAction();              // single-tap Dash / Turbo / Jump / Fire / Action
game.setMode(mode);                // switch live between any built-in mode
game.pause();                      // pauses timer & foe loop (e.g. off Play screen or win sheet open)
game.resume();                     // resumes timer & foe loop
game.setHeroImage(canvasOrNull);   // uses kid's doodle cutout in api.drawHero across all modes
game.restart();
game.getStats();
game.destroy();
```

**Mode plugin interface (`window.SketchModes[modeName]`):**
- Optional flags: `isDiscreteMaze`, `keepFoeTiles`
- Lifecycle & loop hooks: `init(S, api, spawnedFoes)`, `update(S, api, dt)`, `step(S, api, dx, dy)`, `tickFoes(S, api)`, `onAction(S, api)`, `onPointerDown(S, api, info)`, `onDeath(S, api, respawn)`, `isGoalLocked(S)`, `getHudExtras(S)`, `getHeroPos(S)`
- Render hooks: `drawBackground(...)`, `drawUnderTiles(...)`, `drawTile(...)`, `drawActors(S, api, ctx, layout, colors, ts)`
- Shared `api` helpers passed to every mode:
  - `api.shake(strength)` — screen shake impulse
  - `api.flash(color)` — brief canvas flash overlay
  - `api.pop(gx, gy, text)` — floating score/feedback popup at grid coordinates
  - `api.drawHero(x, y, size, angle)` — renders `heroImage` (if set via `game.setHeroImage`) or the mode's hero emoji, rotated by `angle`
  - Core helpers: `api.getLayout()`, `api.burst(gx, gy, color)`, `api.addPopup(gx, gy, text, color)`, `api.emitHud()`, `api.triggerWin()`, `api.triggerLoss(reason)`, `api.triggerDeath(respawn)`, `api.drawEmoji(...)`, `api.isGoalLocked()`

### `window.SketchArcade` (`public/arcade.js`)
- Sandboxed `<iframe sandbox="allow-scripts">` host for `mode === "custom"`.
- Chat 5 extensions: loop-counter instrumentation (~50,000 iterations guard), 1-frame smoke test, automatic `fallbackGenre` recovery on repeated `tick` errors, iframe keyboard focus handling, and richer SDK helpers (`sdk.rect`, `sdk.circle`, `sdk.text`, `sdk.sfx(name)` forwarded to `window.SketchSFX`, shake, particles) documented in `lib/arcade-prompt.js`.

### Cross-Chat Invariants
- **Platformer reach:** The player can always jump at least **3 tiles up** and **4 tiles across**. Chat 3 maintains physics at least this strong; Chat 6 validates/repairs platformer levels against these bounds.
- **Smoke test `data-testid` contract:** Keep existing `data-testid` attributes working (`upload-btn`, `upload-input`, `sample-card`, `more-modes`, `play-level`, `play-canvas`, `action-btn`, `coach-auto`, `coach-easier`, `coach-harder`, `coach-win-adapt`) so `npm run smoke` passes across desktop (`1280x800`) and phone (`390x844`).

---

## 4. Shared Design Tokens & Palettes

Default theme is **`pastel`**. Also supports `terracotta`, `moss`, `coastal`, `lantern`, `space`, `jungle`, `ocean`, `castle`, `candy`, `lava` via `body[data-swatch="..."]`.

Key CSS variables read live by `window.SketchGame` from `getComputedStyle(document.body)`:
- `--wall-top`, `--wall-front`, `--floor-a`, `--floor-b`, `--hero`, `--foe`, `--gold`, `--sage`, `--ink`, `--paper`.

---

## 5. Language Strategy
- Active language: **English (`en`)** across UI, prompts, stories, and coach hints (`STRINGS.en` in `public/app.js`).

---

## 6. Notes Between Chats
- **2026-11-27 (Core Chat):** Initialized backend, `lib/grid.js`, `lib/gemini.js`, `server.js`, `public/api.js`, `public/game.js`, and testable baseline `public/index.html`. Left `ui-preview/` completely untouched.
- **2026-11-27 (Shared):** Added [GOOGLE_STACK_IDEAS.md](./GOOGLE_STACK_IDEAS.md).
- **2026-11-27 (Core Chat — Hybrid Any-Game Studio):** Upgraded backend & engine to **8 game modes**: `racer` (60fps Drift Racer), `platformer` (60fps Side-View Gravity Platformer), `blaster` (60fps Laser Arena), `custom` (`gemini-4-neon` + `public/arcade.js` `ArcadeSDK` sandboxed iframe with automatic fallback), plus the 4 maze modes. Wired `gemini-decision-1` calibrated routing, `resolution: "high"` on sketches, and stateful `previousInteractionId` Coach memory. Remember to include `<script src="/arcade.js"></script>` and `#actionBtn` when merging `ui-preview/`! Live Cloud Run URL: `https://sketch-to-play-rjbvglni7q-el.a.run.app`.
- **2026-11-27 (Core Chat — Billing & Redeploy Note):** Added billing & redeploy notes to [README.md](./README.md) and [AGENTS.md](./AGENTS.md): when deploying on the user's personal Google account, link the GCP project to the **`GDP Event Credit: Gemini 4 Sprints`** billing account where it was claimed; `git push` alone does not update Cloud Run unless Continuous Deployment from GitHub is configured (otherwise re-run `gcloud run deploy`).
- **2026-11-27 (Core Chat — Post-11AM CD Plan):** Added [POST_HACKATHON_CD_SETUP.md](./POST_HACKATHON_CD_SETUP.md) + `AGENTS.md` time-gate rule to set up GitHub → Cloud Run Continuous Deployment anytime on or after `2026-11-28 11:00 AM IST`.
- **2026-11-28 01:10 (Chat 8 — Round 1 Contracts Sync):** Updated Sections 1–3 to reflect the active 8-chat ownership table ([SESSIONS.md](./SESSIONS.md)), script load order, `window.SketchModes` / `api` helpers, `window.SketchSFX`, `window.SketchPad`, `window.SketchDoodle`, `window.SketchArcade` extensions, `POST /api/validate`, additive `/api/level` & `/api/adapt` fields (`heroBox`, `goalBox`, `decision.escalated`, `decision.unusablePhoto`, `decision.photoTip`, `decision.keySlot`, `verification`, `request`), platformer reach bounds, and `data-testid` smoke invariants.
- *(Add UI Chat or user notes below here)*
