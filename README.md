# Sketch-to-Play

**Draw ANY game on paper. Snap a photo (plus an optional typed or spoken idea). Play it in seconds.**

Built for the **Gemini 4 Sprints** hackathon (Gaming theme). Sketch-to-Play turns hand-drawn paper sketches into playable **Drift Racers**, **Side-View Platformers**, **Space Blasters**, **Classic Mazes**, or **Custom Any-Game Arcade Remixes** (like Flappy Bird or Brick Breaker) in seconds — complete with calibrated routing, an AI story, and an adaptive AI Game Coach.

- **Live Public Demo (Cloud Run `asia-south1`):** https://sketch-to-play-rjbvglni7q-el.a.run.app

---

## How to Play (Drawing Legend)

Draw on our [printable grid sheet](/print.html) or any blank/lined notebook paper:

| Paper Symbol | Game Element | Meaning Across Genres |
|---|---|---|
| `⬛` Shaded block / thick line | `#` Wall / Track / Ledge | Maze walls, racetrack borders, platform ledges, or blaster cover |
| *(blank space)* | `.` Open Space / Road | Walkable floor, race road, or sky |
| `⭕` Circle / dot | `o` Pickup / Boost | Coins, Racer Nitro Pads, Platformer Stars, or Blaster Rapid-Fire |
| `❌` X / monster doodle | `x` Hazard / Enemy | Patrol foes, Racer Oil Slicks, Stompable Slimes, or UFOs |
| `🅿️` `P` / smiley | `P` Start | Where your hero, car, or spaceship spawns |
| `🚩` `F` / flag | `F` Goal | Finish line, summit flag, or warp gate |

---

## 8 Playable Game Modes (Hybrid Any-Game Studio)

1. **🏎️ Drift Racer (`racer`)** — 60fps smooth steering, tire skid-marks, turbo boost (`Space`/Action), nitro pads (`o`), oil slick spinouts (`x`), and multi-lap checkpoints.
2. **🍄 Side Platformer (`platformer`)** — 60fps gravity, coyote time, double-jump, floating paper ledges, and Mario-style enemy head-stomping.
3. **🚀 Space Blaster (`blaster`)** — 60fps 8-way arena shooter with laser fire (`Space`/click to aim), rapid-fire pickups, and warp gate unlock.
4. **🪄 Custom Any-Game Sandbox (`custom`)** — `gemini-4-neon` writes a bespoke 60fps `ArcadeSDK` mini-game (Flappy Dragon, Brick Breaker, Pong, etc.) tailored to the sketch inside an isolated `<iframe sandbox="allow-scripts">` with strict CSP.
5. **🚩 Maze Quest (`quest`)** — Classic adventure maze with 2-axis patrolling foes and 3-star coin ratings.
6. **🔑 Treasure Lock (`treasure`)** — Finish stays padlocked until every collectible is gathered.
7. **👾 Monster Tag (`chase`)** — Foes actively track and chase your footsteps.
8. **⏱️ Time Dash (`rush`)** — Race a dynamic BFS-calibrated countdown (`+3s` per coin, `-2s` on hit).

---

## Architecture Overview

```mermaid
flowchart LR
  B[Player Browser<br/>Camera + Voice + 60fps Canvas & ArcadeSDK] -->|POST /api/level| S[Express Server<br/>Cloud Run]
  B -->|POST /api/adapt<br/>stats + previousInteractionId| S
  S -->|v1beta Decisions API| D[Gemini Decision 1<br/>Safety + Genre + Complexity Gate]
  D -->|Fast build| H[Gemini 4 Hydrogen<br/>Structured JSON + high-res Vision]
  D -->|Custom / Complex escalation| N[Gemini 4 Neon<br/>High thinking + ArcadeSDK code]
  S -->|0-1 BFS + node:vm syntax check| V[Validator & Sandbox<br/>lib/grid.js]
  V -->|Validated Game + Fallback| B
```

- **Browser (`public/`)**: Downscales photos to <=1280px JPEG, supports text or voice ideas, offers *"Gemini's View"* tap-to-fix editing, runs 60fps Canvas engines (`public/game.js`) + sandboxed `ArcadeSDK` iframe (`public/arcade.js`), and shares games via URL hash + QR code.
- **Express Server (`server.js`)**: Keeps `GEMINI_API_KEY` strictly server-side, clamps physics, enforces upload & rate limits, and emits Cloud Run structured JSON logs.
- **Gemini Layer (`lib/gemini.js`)**: Combines **`gemini-decision-1`** (fast ~200ms multimodal router), **`gemini-4-hydrogen`** (`resolution: "high"`), **`gemini-4-neon`** (custom Any-Game JS generation & complex sketch escalation), **`gemini-3.5-transcribe`** (voice clips), and stateful `previous_interaction_id` Coach memory.
- **Robustness (`lib/grid.js`)**: 0-1 BFS minimal wall opening, genre-specific clearance checks, `node:vm` syntax validation (never executes generated code on the server), and automatic fallback to built-in 60fps engines or 8 sample games.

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

> [!IMPORTANT]
> **Billing Account Setup (`GDP Event Credit: Gemini 4 Sprints`):**
> When deploying on your personal Google account (e.g., after the temporary hackathon lab project `geminisprints26blr-3942` expires), make sure your Google Cloud project is linked to the **`GDP Event Credit: Gemini 4 Sprints`** billing account in the Google account where you claimed the credit (Google Cloud Console → **Billing → Account Management / My Projects**, or `gcloud billing projects link YOUR_PROJECT_ID --billing-account=BILLING_ACCOUNT_ID`), and set `GEMINI_API_KEY` from AI Studio for that project inside your untracked `env.yaml`.

```bash
gcloud config set project geminisprints26blr-3942   # or your billed project ID
gcloud run deploy sketch-to-play \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --env-vars-file env.yaml
```

> **Updating after deploy:** Pushing to GitHub alone does **not** update the live Cloud Run URL unless you enable **Continuous Deployment from GitHub** in the Cloud Run service's **"Edit & Deploy New Revision" / "Set up continuous deployment"** settings. Otherwise, re-run `gcloud run deploy sketch-to-play --source . ...` after editing code.

## Parallel UI Collaboration

See [PARALLEL_BUILD.md](./PARALLEL_BUILD.md), [GAME_SCOPE.md](./GAME_SCOPE.md), and [GOOGLE_STACK_IDEAS.md](./GOOGLE_STACK_IDEAS.md) for API contracts, shared design tokens, and cross-session coordination.
