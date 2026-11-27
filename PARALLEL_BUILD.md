# Parallel Build Sync Contract (`Sketch-to-Play`)

This document keeps **two simultaneous Antigravity chats** aligned without overwriting each other's files.

> **For the UI Chat:** Read this entire file before editing `public/index.html`, `public/style.css`, or integrating `ui-preview/` into `public/`.  
> **For the Core Chat:** Never modify, move, or delete anything inside `ui-preview/`. Keep all HTTP contracts and `window.SketchAPI` / `window.SketchGame` interfaces backward-compatible and documented here.

---

## 1. Folder & File Ownership

| Path | Owner | Purpose |
|---|---|---|
| `server.js`, `config.js`, `lib/grid.js`, `lib/gemini.js` | **Core Chat** | Express server, Gemini 4 Hydrogen Multimodal & Coach calls, 0-1 BFS grid repair, rate limiting |
| `public/api.js` | **Core Chat** | `window.SketchAPI` client wrapper (`downscaleImage`, `buildLevel`, `adaptLevel`, `transcribeVoice`, URL-hash share) |
| `public/game.js` | **Core Chat** | `window.SketchGame` 2.5D HTML5 `<canvas>` game loop supporting all 4 modes (`quest`, `treasure`, `chase`, `rush`) |
| `public/print.html` | **Shared** | Printable blank kid-friendly sketch sheet |
| `GOOGLE_STACK_IDEAS.md` | **Shared** | Prioritized menu of Google / Gemini 4 models, APIs, Chrome/PWA & Cloud Run features + session ownership |
| `public/index.html`, `public/style.css`, `public/app.js` | **Core Chat (baseline) → UI Chat (final merge)** | Currently a complete, testable baseline UI using the Pastel Studio palette. The UI Chat can replace/upgrade `public/index.html`, `public/style.css`, and `public/app.js` while calling `window.SketchAPI` and `window.SketchGame`! |
| `ui-preview/*` | **UI Chat ONLY** | Experimental UI prototypes (`ui-preview/` is in `.gitignore` & `.gcloudignore`) |
| `scripts/*`, `samples/*` | **Core Chat** | Synthetic kid-sketch PNG generator and automated end-to-end verification tests |

---

## 2. Backend HTTP API Contracts

### `GET /healthz`
- Returns `200 OK` plain text `"ok"`.

### `GET /api/samples`
- Returns `{ samples: SampleLevel[] }` (4 kid-sketch sample levels across all 4 game modes).

### `POST /api/level`
Accepts **either**:
- `multipart/form-data`:
  - `image` (file, image/*, max 10 MB) — optional ONLY if `imageDataUrl` or text `prompt` is given; normally required for sketch-to-play
  - `audio` (file, audio/*, max 3 MB) — optional spoken idea clip
  - `prompt` (string, max 500 chars) — optional child description (e.g., `"underwater shark cave with pearls"`)
  - `preferredMode` (`"auto" | "quest" | "treasure" | "chase" | "rush"`) — optional
- OR `application/json`:
  - `{ imageDataUrl?, audioDataUrl?, prompt?, preferredMode? }`

**Response (`200 OK`):**
```json
{
  "title": "Pearl Reef Escape",
  "story": "Splash through the coral tunnels...",
  "theme": "pastel",
  "gameMode": "treasure",
  "sprites": {
    "hero": "🐠",
    "coin": "🫧",
    "foe": "🦈",
    "goal": "🐚",
    "coinLabel": "Pearls",
    "foeLabel": "Sharks"
  },
  "grid": ["############", "#P..o...x.F#", "..."],
  "fixes": ["Opened 1 wall tile so Goal is reachable"],
  "sketchNotes": "Detected curved coral walls and 3 circle pearls.",
  "voiceSummary": "Underwater shark cave with pearls",
  "stats": { "rows": 8, "cols": 12, "coins": 3, "enemies": 1, "shortestPathLen": 14 },
  "source": "gemini",
  "model": "gemini-4-hydrogen",
  "buildMs": 3120,
  "note": null
}
```
> Note: On any Gemini error/timeout, returns a valid fallback level with `source: "sample"` and a friendly `note`. The frontend will never crash.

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
  "gameMode": "quest",
  "title": "Sunlit Courtyard"
}
```
- `requestedMode` can be `"auto"` (based on `deaths`/`won`), `"easier"`, or `"harder"`.

**Response (`200 OK`):**
```json
{
  "grid": ["############", "..."],
  "hint": "I opened a side tunnel so you can slip past the middle guard!",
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

When the UI Chat merges `ui-preview/sketch-to-play-ui.html` into `public/`:

### `window.SketchAPI` (`public/api.js`)
- `SketchAPI.downscaleImage(file, maxDim = 1280)` → `Promise<Blob>` (JPEG `0.85` for fast upload)
- `SketchAPI.buildLevel({ file, imageDataUrl, prompt, audioBlob, preferredMode })` → `Promise<LevelPayload>`
- `SketchAPI.adaptLevel({ grid, deaths, timeSec, coins, totalCoins, won, requestedMode, gameMode, title })` → `Promise<AdaptPayload>`
- `SketchAPI.transcribeVoice(audioBlob)` → `Promise<{ text, source }>`
- `SketchAPI.fetchSamples()` → `Promise<SampleLevel[]>`
- `SketchAPI.encodeShareHash(levelObj)` / `SketchAPI.decodeShareHash()` → URL-safe base64 hash sharing (`#lvl=...`)

### `window.SketchGame` (`public/game.js`)
Create or control the 2.5D Canvas game cleanly:
```js
const game = window.SketchGame.mount(canvasEl, {
  onHudUpdate: ({ coinsGot, coinsTotal, deaths, timeSec, timeLeftSec, mode, locked }) => {},
  onWin: ({ coinsGot, coinsTotal, deaths, timeSec, stars, mode }) => {},
  onLoss: ({ reason, deaths, coinsGot, coinsTotal, timeSec, mode }) => {},
  onDeath: ({ deaths }) => {}
});

game.loadLevel(levelObj); // { grid, gameMode, theme, sprites }
game.step(dx, dy);        // e.g. D-pad button press
game.setMode(mode);       // switch live between 'quest' | 'treasure' | 'chase' | 'rush'
game.restart();
game.destroy();
```

---

## 4. Shared Design Tokens & Palettes

Default theme is **`pastel`** (inspired by Kuheli's Data Visualization Visual Profile — soft lavender-mist canvas, crisp white cards, periwinkle walls, sky-teal hero, warm amber coins, coral-berry foes, mint-sage goal). Also supports `terracotta`, `moss`, `coastal`, `lantern`, `space`, `jungle`, `ocean`, `castle`, `candy`, `lava` via `body[data-swatch="..."]`.

Key CSS variables read live by `window.SketchGame` from `getComputedStyle(document.body)`:
- `--wall-top`, `--wall-front`
- `--floor-a`, `--floor-b`
- `--hero`, `--foe`, `--gold`, `--sage`
- `--ink`, `--paper`

---

## 5. Language Strategy
- Current active language: **English (`en`)** across UI, prompts, stories, and coach hints.
- All UI strings in `public/app.js` live under a single `STRINGS.en` dictionary so adding Hindi (`STRINGS.hi`) later is a one-object addition.

---

## 6. Notes Between Chats
- **2026-11-27 (Core Chat):** Initialized backend, `lib/grid.js` (0-1 BFS minimal wall-breach repair + 4 game modes), `lib/gemini.js` (`gemini-4-hydrogen` multimodal sketch+text+voice + `gemini-3.5-transcribe`), `server.js`, `public/api.js`, `public/game.js`, and testable baseline `public/index.html`. Left `ui-preview/` completely untouched.
- **2026-11-27 (Shared):** Added [GOOGLE_STACK_IDEAS.md](./GOOGLE_STACK_IDEAS.md) documenting prioritized Google & Gemini 4 feature ideas (`gemini-decision-1`, `gemini-4-neon` escalation, `media_resolution: "high"`, stateful `previous_interaction_id` coach memory, `gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts`, Indic speech, SSE `thought_summary`, `gemini-nano-banana-2.1`, `lyria-3-clip-preview`, PWA/Web Share/Cloud Logging) and strict hackathon guardrails for both sessions.
- **2026-11-27 (Core Chat):** Live Cloud Run URL deployed and verified at `https://sketch-to-play-232627067329.asia-south1.run.app` (and running locally at `http://localhost:8080`). Note: Google Cloud Run Frontend reserves `/healthz`, so verify live Cloud Run health via `/` or `/api/samples` (local `/healthz` returns `ok`).
- *(Add UI Chat or user notes below here)*
