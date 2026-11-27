# Sketch-to-Play — 2.5-Minute Live Demo Script

**Live URL:** https://sketch-to-play-232627067329.asia-south1.run.app  
**Target Time:** `2:30` (hard cap: under `3:00` with live input, sound ON)

## Before You Walk Up (30-second pre-flight)
- Open the live URL on your laptop (1280×800 or projector) with **system volume ON** (check the top-right mute icon is unmuted).
- Keep a thick dark marker + one sheet of notebook paper (or [Grid Sheet](/print.html)) beside the laptop — **or** stay ready to tap **Draw here** (full-screen notebook SketchPad) if venue lighting/camera is tricky.
- Have a backup tab or `samples/2-kid-rough-doodle.png` ready on the desktop in case camera permissions or mic permissions fail.

---

## Story Frame (0:00–0:15)
> *"Meet Maya — she's 9 years old. She loves drawing mazes, race tracks, and monster castles in her school notebook, and she wants to play and remix her own drawings in seconds without writing a single line of code."*

Show the Home screen (**Draw. Generate. Play.**) — point out the clean 3-step flow and instant templates underneath.

---

## Beat 1 — Draw or Snap a Rough Doodle + Speak an Idea (0:15–0:45)
1. Click **+ Create a Game** (or **Draw here** / **Upload photo** directly from Home).
   - **Primary path (Camera / Paper):** Snap a photo of Maya's quick hand-drawn notebook sketch (thick walls, `P` start, `F` flag, circles for coins, `X` for a monster) using **Upload a Sketch** (`capture="environment"` on mobile, file picker on laptop).
   - **Zero-risk backup (No camera needed):** Click **Draw a Sketch** to open the full-screen notebook **SketchPad**, sketch two walls + `P` + `F` + 2 circles + `X` in 8 seconds, and tap **Generate Game ✨**.
2. Tap the **Microphone** button next to *"Describe your idea"* and say:
   > *"Turn my notebook maze into a spooky treasure quest with golden keys!"*  
   *(If the room is noisy, type the sentence instead.)*
3. Click **Generate Game** — point out the live 3-step progress checklist (*Reading your sketch → Checking it's solvable → Building the game*).

**What to call out while Gemini works (~10–15s):**
- **`gemini-decision-1`** runs first in ~500 ms with 0 output tokens to check **kid-safety**, **photo quality**, **best engine** across 8 modes, and **confidence**.
- If the doodle is rough or confidence is below `0.75`, the backend **automatically escalates to Gemini 4 Neon** (`thinking_level` enabled) and extracts `heroBox` so Maya's own drawing becomes her player sprite.

---

## Beat 2 — Gemini's Decision Card & Tap-to-Fix Control (0:45–1:20)
Screen 2 (**Gemini's View**) opens automatically:
1. Point to the **Gemini's Decision** card on the left:
   - **`✓ Kid-safe`** safety gate
   - Chosen engine + calibrated confidence (e.g., `Treasure Lock · 53% confidence`)
   - **`⚡ Escalated to Gemini 4 Neon`** badge (when confidence < 0.75 or high complexity) + actual model & build time
   - **`✓ Solver verified: N-step path · 0 walls opened`** (our server-side 0-1 BFS / platformer reachability solver proves the level can always be finished)
   - **`🎨 Custom Hero`** badge on **Your Sketch** showing Maya's hand-drawn `P`/hero was cut out automatically
2. Drag the **Photo trace overlay** slider slightly so judges see Maya's original notebook drawing aligned underneath the digital tiles.
3. **Demonstrate human control:** tap 1–2 tiles on **Tap to Fix Tiles** (for example, drop an extra gold coin or close a shortcut wall — notice `P` and `F` stay protected and `POST /api/validate` re-verifies solvability live).
4. Click **▶ Play Game**.

---

## Beat 3 — Play Live for 10–15 Seconds With Sound (1:20–1:45)
1. Move with **Arrow keys / WASD** (or touch D-pad) — **let judges hear the Web Audio sound effects** (coins, boost/dash, hurt, win).
2. Point out Maya's **cutout doodle hero** moving inside the purple-block notebook world, plus the **⚡ Dash** button (`Space`) with its 2-tile burst and 3-second cooldown.
3. Grab a coin/key or bump a foe to trigger screen shake, color flash, and floating popups.

---

## Beat 4 — Coach Adapt With Natural Language (1:45–2:10)
1. In the **✨ Coach** panel on the right, type a kid-style tweak into **"Ask Coach"** — for example:
   > *"Switch to a lava world and add two more coins!"*  
   *(Or click **Make Easier** / **Make Harder** for a 1-tap demo.)*
2. Click **Ask** — Gemini uses `previous_interaction_id` to remember Maya's original sketch and returns an updated level, theme, physics, and encouraging Coach hint in seconds.
3. Play 2–3 seconds of the adapted lava level so judges see the live transformation immediately.

---

## Beat 5 — Scan & Play Together via QR Code (2:10–2:30)
1. Click **Share** on the Play toolbar to open the **QR Code** modal (URL-encoded `#lvlz=` compressed share link — no login or database required).
2. Invite the judges to scan the QR code on their phones:
   > *"Zero accounts, zero installs — scan this QR code and you're playing Maya's exact notebook game on your phone right now. And if she asks for Flappy Bird or Brick Breaker, Gemini 4 writes a custom 60fps mini-game inside a loop-guarded sandbox iframe."*
3. *(Optional 10s bonus if judges ask about Any-Game)*: Click **1 · Home → Flappy Arcade** and press `Space` immediately to show the sandboxed `ArcadeSDK` running live.

---

## Emergency Fallback Cheatsheet (Zero Panic)
| If this happens... | Do this (takes 2 seconds) |
|---|---|
| Venue lighting / camera fails | Click **Draw here** (full-screen notebook SketchPad) or upload `samples/2-kid-rough-doodle.png` |
| Room too noisy for voice | Type the idea into the *"Describe your idea"* box |
| Wi-Fi hiccups during build | Click **1 · Home** and open **Sunny Maze**, **Drift Racer**, **Platformer**, or **Flappy Arcade** — all 8 modes run 100% locally in-browser |
| Lab API key quota / auth issue | Server automatically fails over to `GEMINI_API_KEY_BACKUP` if configured, or falls back to a guaranteed playable level |
