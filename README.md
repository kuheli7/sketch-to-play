# Sketch-to-Play

Draw a game level on paper, snap a photo, and play it in your browser.

Built solo for the Gemini 4 Sprints hackathon (29 Nov 2026).

> [!NOTE]
> The live demo ran on Google Cloud Run with hackathon credits and is offline now. The demo video is in the [Google Drive folder](https://drive.google.com/drive/folders/1p_ofTq21ihtRLtgmB4t3vLVX9TkrpCPk). The hackathon's Gemini 4 lab models were retired after the event, so without a key that can reach them the app falls back to `gemini-3.5-flash-lite`, and the image, video and voice extras depend on which models your key can reach.

<img src="docs/images/hero-flow.webp" alt="Three-step flow: hand-drawn sketch on lined paper, Gemini review grid and solver check, and playable browser game" width="100%" />

## What it does

I built Sketch-to-Play for kids who doodle levels in notebooks and want to play them in the browser.

- Draw on paper, use the built-in SketchPad, or describe a game by voice or text.
- Gemini reads the drawing into a grid of walls, open space, coins, hazards, start and finish.
- A solver checks that the level can actually be finished and opens a path if it cannot.
- **Review before you play:** see what Gemini saw, overlay your photo under the grid, switch modes, and tap to fix tiles before starting.
- Play the level as a maze, racer, platformer or space blaster, or let Gemini write a small arcade game that runs in a sandboxed iframe.
- Extras include an in-game coach you can ask to change the level, read-aloud story narration, painted backgrounds and a QR code to share a level.

## Screenshots

<table>
  <tr>
    <td width="50%" align="center" valign="top">
      <img src="docs/images/review-live.webp" alt="Review screen showing what Gemini saw, the solver check, and tap-to-fix grid tiles" width="100%" /><br/>
      <sub>Review screen: what Gemini saw, the solver check, and tap-to-fix tiles</sub>
    </td>
    <td width="50%" align="center" valign="top">
      <img src="docs/images/home-desktop.webp" alt="Home screen with sketch input options and playable sample worlds" width="100%" /><br/>
      <sub>Home screen</sub>
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-racer.webp" alt="Drift Racer stage with kerbed track, boost pads and oil slicks" width="100%" /><br/>
      <sub>Drift Racer: top-down circuit with boost pads and oil slicks</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-platformer.webp" alt="Side Platformer stage with ledges, enemies and pickups" width="100%" /><br/>
      <sub>Side Platformer: floating ledges, patrol foes and pickups</sub>
    </td>
    <td width="33%" align="center" valign="top">
      <img src="docs/images/mode-blaster.webp" alt="Space Blaster stage with asteroid cover, UFO waves and power cells" width="100%" /><br/>
      <sub>Space Blaster: asteroid cover, UFO waves and power cells</sub>
    </td>
  </tr>
</table>

## Drawing symbols

| Symbol | Meaning |
| :--- | :--- |
| `#` **Wall** | Maze walls, track borders, platform ledges, or asteroid cover |
| `.` **Open space** | Walkable floor, race track road, or open sky |
| `o` **Pickup** | Coins, boost pads, platformer stars, or weapon cells |
| `x` **Hazard** | Patrol foes, oil slicks, platform enemies, or space targets |
| `P` / `F` **Start / Goal** | Player spawn point and finish flag or exit gate |

Controls: Arrow keys or WASD to move, Space for action (dash, turbo, jump or laser), R to restart, Esc to exit, or use the on-screen touch pad.

## How it works

```mermaid
flowchart TD
  A["Photo or idea"] --> B["Safety and quality check (gemini-decision-1)"]
  B -->|"confidence >= 0.78 and simple"| C["Level builder (gemini-4-hydrogen)"]
  B -->|"confidence < 0.78 or complex"| D["Escalation builder (gemini-4-neon)"]
  C --> E["Solver check (lib/grid.js)"]
  D --> E
  E --> F["Review and tap-to-fix"]
  F --> G["Game"]
```

**Why the solver matters:** A model can return a level that cannot be finished, so every AI-made or player-edited grid is checked in code before it is played. It enforces one start and one finish, runs a breadth-first search to find the fewest walls to open, and runs jump-reach checks (3 tiles up, 4 across) for platformer levels. Generated arcade code is test-run for 20 frames in a `node:vm` sandbox before the browser gets it.

| Model ID | Job |
| :--- | :--- |
| `gemini-decision-1` | Checks kid safety and photo quality, picks the mode, and scores complexity |
| `gemini-4-hydrogen` | Primary level builder, custom arcade code writer, and in-game coach |
| `gemini-4-neon` | Escalation builder when confidence is below 0.78 or the sketch is complex |
| `gemini-3.5-flash-lite` | Fallback level builder (with `gemini-3.1-flash-lite`) when primary models or keys fail |
| `gemini-3.5-transcribe` | Transcribes spoken game ideas into text |
| `gemini-3.8-flash-lite-tts` | Reads level stories aloud (falls back to `gemini-3.8-flash-tts`) |
| `gemini-3.1-flash-lite-image` | Paints level backgrounds and hero sprites (falls back to `gemini-nano-banana-2.1`) |
| `gemini-omni-1.2-flash` | Rendered the home intro clip and builds optional 5-second trailers |

## Run it locally

```bash
npm install
cp .env.example .env   # set GEMINI_API_KEY (optional GEMINI_API_KEY_BACKUP)
npm start              # http://localhost:8080
```

**Tests:**

- `npm run test:unit`: solver, sandbox and failover unit tests, no key needed.
- `npm test`: unit tests plus a core check that calls Gemini, so it needs a key.
- `npm run smoke -- --port 8088`: browser checks across desktop and phone viewports.

**Deploy to Cloud Run:**

```bash
gcloud run deploy sketch-to-play \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --env-vars-file env.yaml
```

Keep your keys in an untracked local `env.yaml` file.

## Project layout

| Path | Role |
| :--- | :--- |
| [`server.js`](server.js), [`config.js`](config.js) | Express server, API routes, rate limits, and model config. |
| [`lib/gemini.js`](lib/gemini.js) | Gemini routing, escalation, `node:vm` sandbox check, speech, and key failover. |
| [`lib/grid.js`](lib/grid.js) | Grid validation, 0-1 BFS solver, platformer jump check, and sample worlds. |
| [`lib/arcade-prompt.js`](lib/arcade-prompt.js) | Prompt spec for Gemini-generated custom arcade games. |
| [`lib/media.js`](lib/media.js) | Async painted backdrops, character sprites, and trailer streaming routes. |
| [`public/app.js`](public/app.js), [`public/index.html`](public/index.html), [`public/style.css`](public/style.css) | Browser UI, review editor, game stage, coach drawer, and [`public/print.html`](public/print.html). |
| [`public/game.js`](public/game.js), [`public/modes/`](public/modes/), [`public/arcade.js`](public/arcade.js), [`public/api.js`](public/api.js) | 2.5D game modes, sandboxed iframe runner, API client, and QR share links. |
| [`public/sketchpad.js`](public/sketchpad.js), [`public/doodle.js`](public/doodle.js), [`public/sfx.js`](public/sfx.js), [`public/media.js`](public/media.js), [`public/scene3d.js`](public/scene3d.js) | Drawing pad, doodle cutout, Web Audio synth, and 3D diorama background. |

## Notes

- [`research/AUDIENCE.md`](research/AUDIENCE.md) is background reading generated with Gemini Deep Research and then spot-checked.
- No accounts, ads or chat are used, and nothing personal is stored.
- Credits: vendored Three.js (MIT) powers the 3D backdrop layer.
