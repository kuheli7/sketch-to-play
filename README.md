# Sketch-to-Play

**Draw a game level on paper. Snap a photo (plus an optional typed or spoken idea). Play it in seconds.**

- **Live Cloud Run URL:** https://sketch-to-play-232627067329.asia-south1.run.app

Built for the **Gemini 4 Sprints** hackathon (Gaming theme). Sketch-to-Play turns both neat grid-paper mazes and rough kid notebook doodles into playable 2D games in the browser, complete with an AI story, 4 live game modes, and an adaptive AI Maze Coach.

---

## How to Play (Drawing Legend)

Draw on our [printable grid sheet](/print.html) or any blank/lined notebook paper:

| Paper Symbol | Game Element | Meaning |
|---|---|---|
| `⬛` Shaded block / thick line | `#` Wall | Solid obstacle blocking movement |
| *(blank space)* | `.` Floor | Walkable path |
| `⭕` Circle / dot | `o` Coin | Collectible (bonus stars, unlocks goal in Treasure Lock, or `+3s` in Time Dash) |
| `❌` X / monster doodle | `x` Foe | Moving hazard (2-axis patrol or active chaser) |
| `🅿️` `P` / smiley | `P` Start | Where your hero spawns (1 per level) |
| `🚩` `F` / flag | `F` Goal | Finish point (1 per level) |

---

## 4 Playable Game Modes (Same 6-Symbol Grid!)

1. **Maze Quest (`quest`)** — Classic adventure maze with 2-axis patrolling foes and 3-star coin ratings.
2. **Treasure Lock (`treasure`)** — The finish flag is padlocked until you collect **every** coin/pearl on the map.
3. **Monster Tag (`chase`)** — Foes actively track and follow your footsteps around corners.
4. **Time Dash (`rush`)** — Race a dynamic countdown timer computed from the BFS shortest path (`+3s` per coin, `-2s` on hit).

---

## Architecture Overview

```mermaid
flowchart LR
  B[Player Browser<br/>Camera + Text/Voice + Canvas 2.5D] -->|POST /api/level<br/>multipart image + prompt + audio| S[Express Server<br/>Cloud Run]
  B -->|POST /api/adapt<br/>deaths, timeSec, coins, won| S
  S -->|Interactions API<br/>Structured JSON| G[Gemini 4 Hydrogen<br/>+ 3.8 Flash fallback]
  S -->|0-1 BFS Repair| V[Grid Validator<br/>lib/grid.js]
  V -->|Validated JSON Level| B
```

- **Browser (`public/`)**: Downscales photos to <=1280px JPEG, supports optional English text or Web Speech / `MediaRecorder` voice ideas, provides "Gemini's View" tap-to-fix grid editing, runs the 2.5D HTML5 `<canvas>` engine, and encodes levels into shareable URLs + QR codes.
- **Express Server (`server.js`)**: Keeps `GEMINI_API_KEY` strictly server-side, enforces upload & rate limits, and serves static assets.
- **Gemini Layer (`lib/gemini.js`)**: Uses `@google/genai` Interactions API (`gemini-4-hydrogen` primary, `gemini-3.8-flash` & `gemini-3.5-flash-lite` fallbacks, `gemini-3.5-transcribe` for voice clips) with strict JSON schemas.
- **Grid Robustness (`lib/grid.js`)**: Normalizes symbols, pads/clamps dimensions (`5x5` to `25x25`), adds safe walls without erasing edge markers, uses **0-1 BFS** to open the fewest possible wall tiles if a child's doodle sealed off the goal, and falls back to built-in samples if Gemini times out.

---

## Running Locally

```bash
npm install
cp .env.example .env   # add your AI Studio GEMINI_API_KEY
npm start              # http://localhost:8080
```

Run automated unit + live Gemini verification:

```bash
node scripts/make-test-sketches.js
npm test
```

## Deploying to Google Cloud Run

```bash
gcloud config set project geminisprints26blr-3942
gcloud run deploy sketch-to-play \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars GEMINI_API_KEY=your-ai-studio-key
```

## Parallel UI Collaboration

See [PARALLEL_BUILD.md](./PARALLEL_BUILD.md) and [GAME_SCOPE.md](./GAME_SCOPE.md) for API contracts, shared design tokens, and game-mode design details.
