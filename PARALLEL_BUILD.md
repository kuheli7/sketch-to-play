# Parallel Build Sync Contract (`Sketch-to-Play`)

This document keeps **two simultaneous Antigravity chats** aligned without overwriting each other's files.

> **For the UI Chat:** Read this entire file before editing `public/index.html`, `public/style.css`, or integrating `ui-preview/` into `public/`.  
> **For the Core Chat:** Never modify, move, or delete anything inside `ui-preview/`. Keep all HTTP contracts and `window.SketchAPI` / `window.SketchGame` interfaces backward-compatible and documented here.

---

## 1. Folder & File Ownership

| Path | Owner | Purpose |
|---|---|---|
| `server.js`, `config.js`, `lib/grid.js`, `lib/gemini.js` | **Core Chat** | Express server, `gemini-decision-1` router, `gemini-4-hydrogen` & `gemini-4-neon` multimodal/custom-code calls, `gemini-3.5-transcribe`, 0-1 BFS grid repair, rate limiting |
| `public/api.js` | **Core Chat** | `window.SketchAPI` client wrapper (`downscaleImage`, `buildLevel`, `adaptLevel`, `transcribeVoice`, URL-hash share) |
| `public/arcade.js` | **Core Chat** | `window.SketchArcade` sandboxed `<iframe sandbox="allow-scripts">` runner for `"custom"` Any-Game `setup(sdk)/tick(dt,input,sdk)` code |
| `public/game.js` | **Core Chat** | `window.SketchGame` multi-genre HTML5 `<canvas>` engine (`quest`, `treasure`, `chase`, `rush`, `racer`, `platformer`, `blaster`, plus `custom` delegation) |
| `public/print.html` | **Shared** | Printable blank kid-friendly sketch sheet |
| `GOOGLE_STACK_IDEAS.md` | **Shared** | Prioritized menu of Google / Gemini 4 models, APIs, Chrome/PWA & Cloud Run features + session ownership |
| `public/index.html`, `public/style.css`, `public/app.js` | **Core Chat (baseline) → UI Chat (final merge)** | Currently a complete, testable baseline UI using the Pastel Studio palette. When merging `ui-preview/`, include `<script src="/arcade.js"></script>` before `/game.js`, `#actionBtn`, and all 8 `gameMode` options while calling `window.SketchAPI` and `window.SketchGame`! |
| `ui-preview/*` | **UI Chat ONLY** | Experimental UI prototypes (`ui-preview/` is in `.gitignore` & `.gcloudignore`) |
| `scripts/*`, `samples/*` | **Core Chat** | Synthetic kid-sketch PNG generator and automated end-to-end verification tests |

---

## 2. Backend HTTP API Contracts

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
  "decision": { "kidSafe": true, "bestEngine": "racer", "confidence": 0.92, "complexityScore": 0.6, "source": "gemini-decision-1" },
  "interactionId": "int_...",
  "stats": { "rows": 9, "cols": 16, "coins": 3, "enemies": 3, "shortestPathLen": 18 },
  "source": "gemini",
  "model": "gemini-4-hydrogen",
  "buildMs": 3120,
  "note": null
}
```
> Note: When `gameMode === "custom"`, `customGame` contains `{ genreLabel, controlsHint, code }`. On any Gemini/syntax error, falls back gracefully to a built-in engine or sample level so the frontend never crashes.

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
  "gameMode": "racer",
  "title": "Turbo Paper Speedway",
  "previousInteractionId": "int_...",
  "physics": { "speed": 1.12, "drift": 0.92, "gravity": 1, "jumpForce": 1, "fireRate": 1, "laps": 2 },
  "customGame": null
}
```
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

---

## 3. Frontend JS Hooks (for UI Integration)

When the UI Chat merges `ui-preview/*` into `public/`, load `/api.js`, `/arcade.js`, `/game.js`, then `/app.js`.

### `window.SketchAPI` (`public/api.js`)
- `SketchAPI.downscaleImage(file, maxDim = 1280)` → `Promise<{ blob, dataUrl }>`
- `SketchAPI.buildLevel({ file, imageDataUrl, prompt, audioBlob, preferredMode })` → `Promise<LevelPayload>`
- `SketchAPI.adaptLevel({ grid, deaths, timeSec, coins, totalCoins, won, requestedMode, gameMode, title, previousInteractionId, physics, customGame })` → `Promise<AdaptPayload>`
- `SketchAPI.transcribeVoice(audioBlob)` → `Promise<{ text, source }>`
- `SketchAPI.fetchSamples()` → `Promise<SampleLevel[]>`
- `SketchAPI.encodeShareHash(levelObj)` / `SketchAPI.decodeShareHash()` → URL-safe base64 hash sharing (`#lvl=...`)

### `window.SketchGame` (`public/game.js`)
```js
const game = window.SketchGame.mount(canvasEl, {
  onHudUpdate: ({ coinsGot, coinsTotal, deaths, timeSec, timeLeftSec, mode, locked, lap, lapsTotal, foesRemaining }) => {},
  onWin: ({ coinsGot, coinsTotal, deaths, timeSec, stars, mode }) => {},
  onLoss: ({ reason, deaths, coinsGot, coinsTotal, timeSec, mode }) => {},
  onDeath: ({ deaths }) => {}
});

game.loadLevel(levelObj);          // supports all 8 modes including 'custom' via SketchArcade
game.step(dx, dy);                 // discrete maze step (or tap nudge)
game.setInput(name, down);         // 'left' | 'right' | 'up' | 'down' | 'action', boolean
game.triggerAction();              // single-tap Turbo / Jump / Fire / Action
game.setMode(mode);                // switch live between any built-in mode
game.restart();
game.destroy();
```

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
- *(Add UI Chat or user notes below here)*
