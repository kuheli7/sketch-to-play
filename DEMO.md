# Sketch-to-Play — 2.5-Minute Live Demo Script

**Live URL:** https://sketch-to-play-1097141934092.asia-south1.run.app  
**Target Time:** `2:30` (hard cap: under `3:00` with live input, sound ON)

## Before You Walk Up (30-second pre-flight)
- Open the live URL on your laptop (`1280×800` or projector) with **system volume ON** (confirm the top-right speaker icon is unmuted).
- Keep a thick dark marker + one sheet of notebook paper (or the 4-guide [Grid Sheet](https://sketch-to-play-1097141934092.asia-south1.run.app/print.html)) beside the laptop — **or** stay ready to tap **Draw here** (full-screen notebook SketchPad with tracing stencils) if venue lighting/camera is tricky.
- Keep `samples/2-kid-rough-doodle.png` handy on the desktop as an instant file-upload backup if camera or mic permissions fail.

---

## Story Frame (0:00–0:15)
> *"Meet Maya — she's 9 years old. She doodles mazes, race tracks, and monster castles in her school notebook, and she wants to play, hear, and remix her own drawings in seconds — with zero coding, zero accounts, and zero ads."*

Show the Home Studio (**Draw. Generate. Play.**) — point out the looping Omni living-notebook intro clip, mascot presenter, **Today's Sketch Challenge**, and the 4 non-maze worlds (**Drift Racer**, **Platformer**, **Space Blaster**, **Flappy Arcade**) + `View All (11) →`.

---

## Beat 1 — Draw or Snap a Rough Doodle + Speak an Idea (0:15–0:45)
1. Click **+ Create a Game** (or **Draw here** / **Upload photo** directly from Home).
   - **Primary path (Camera / Paper):** Snap Maya's hand-drawn notebook sketch (thick walls, `P` start + a little doodle character beside `P`, `F` goal flag, circles `o` for coins/boosts, `X` for a foe) via **Upload photo** (`capture="environment"` on phone, file picker on laptop).
   - **Zero-risk backup (No camera needed):** Click **Draw here** to open the full-screen lavender **SketchPad** (pick a faint non-exported guide like `Track`, `Ledges`, `Space`, or `Maze`), sketch walls + `P` + `F` + `o` + `x` in 8 seconds, and tap **Done**.
2. Tap the **Microphone** button next to *"Describe your game idea"* and say:
   > *"Turn my notebook sketch into a lava island treasure quest with golden keys!"*  
   *(If the venue is noisy, type the prompt instead.)*
3. Click **Generate Game** — point out the animated 3-step checklist (*Reading your sketch → Checking it's solvable → Building the game*).

**What to call out while Gemini works (~8–15s):**
- **`gemini-decision-1`** runs first in ~500 ms (`0` output tokens) to score **kid-safety**, **photo quality**, **best engine** across all 8 modes, and **confidence**.
- Low-confidence (`< 0.75`) or complex sketches **auto-escalate to `gemini-4-neon`**, extract `heroBox` so Maya's own doodle becomes a die-cut hero sticker, and run a **20-frame `node:vm` pre-flight** if building custom `ArcadeSDK` JS.

---

## Beat 2 — Gemini's View & Human-in-the-Loop Control (0:45–1:20)
Screen 2 (**Gemini's View**) opens automatically with **▶ Play Game** pinned above the fold:
1. Point to **Gemini's Decision** on the left:
   - **`✓ Kid-safe`** badge + chosen engine & calibrated confidence (plus **`⚡ Escalated to Gemini 4 Neon`** when triggered)
   - **Creative twist** sentence + muted WCAG-checked world palette
   - **`✓ Solver verified: N-step path · K walls opened`** (0-1 BFS / platformer `3-up × 4-across` jump proof, or 20-frame VM proof for custom games)
   - **`🎨 Custom Hero: On`** toggle on **Your Sketch**, showing Maya's hand-drawn hero cleanly cut out from lined/grid paper
2. Drag the **Photo trace overlay** slider so judges see Maya's original sketch aligned right underneath the digital grid, and point out the 1-tap **Remix my sketch** genre chips (`Race track`, `Platformer`, `Space blaster`, `Maze`, `Any game`).
3. **Demonstrate human control:** tap 1–2 cells in **Tap to Fix Tiles** (drop an extra coin or open/close a wall — `P` and `F` stay protected and `POST /api/validate` re-proves solvability live).
4. Click **▶ Play Game**.

---

## Beat 3 — Full-Screen 2.5D + 3D Stage With Sound & Narration (1:20–1:48)
1. **Full-Screen Game Stage** opens paused behind **"Tap or press any key to start"** (so kids never lose a life before touching controls), while `/api/art` + the Three.js **3D paper-craft diorama** fade a painted world in behind the board (`0 ms` added build wait!).
2. Click **`🔊`** on the Stage top bar (or Start card) for 3 seconds so judges hear **`gemini-3.8-flash-lite-tts`** narrate Maya's story aloud.
3. Press **Arrow keys / WASD** and **`Space`** (⚡ Dash / Turbo / Jump / Laser) for 10 seconds — let judges hear the zero-asset Web Audio pentatonic coin combos, see Maya's **cutout doodle hero** in action, and note **`R`** for instant retry.

---

## Beat 4 — Live Coach Adaptation Inside the Stage (1:48–2:12)
1. Click the **`✨` (Coach)** button on the top-right Stage toolbar to slide open the **AI Game Coach** drawer (or use `Make Easier` / `Make Harder` on Win/Defeat).
2. Type a natural kid request (or tap a 1-tap Coach chip):
   > *"Switch to icy snow, make my hero a dragon, and add two more coins!"*
3. Click **Ask** — `POST /api/adapt` uses `previous_interaction_id` to remember Maya's sketch, re-validates solvability, updates physics/theme/living sprites, and **cross-fades the painted 3D world in-place** with zero blank flash. Play 2–3 seconds to show the change live.

---

## Beat 5 — Scan & Play Together via Compressed QR Code (2:12–2:30)
1. Click the **`🔗` (Share)** button on the top-right Stage toolbar — the QR modal appears cleanly right over fullscreen using a `deflate-raw` compressed **`#lvlz=`** URL (fits full custom `ArcadeSDK` games with zero login or database).
2. Hold the screen for judges to scan on their phones:
   > *"Zero accounts, zero installs, zero chat — scan this QR code and you're playing Maya's exact game on a portrait-reframed 3D stage right now."*
3. *(Optional 10s bonus if time remains)*: Press `Esc` → **1 · Home** and tap **Drift Racer** or **Flappy Arcade** (or tap **🎬 Make a trailer** after winning to show an on-demand 5s `gemini-omni-1.2-flash` clip).

---

## Emergency Fallback Cheatsheet (Zero Panic)
| If this happens... | Do this (takes 2 seconds) |
|---|---|
| Venue lighting / camera fails | Click **Draw here** (full-screen SketchPad with stencils) or upload `samples/2-kid-rough-doodle.png` |
| Room too noisy for voice | Type the idea into *"Describe your game idea"* |
| Stage Coach drawer isn't open | Click the **`✨`** icon on the top-right Stage bar (or press `Esc` to use the non-stage Coach card) |
| Wi-Fi hiccups during build | Click **1 · Home** and launch **Drift Racer**, **Platformer**, **Space Blaster**, or **Flappy Arcade** — all 11 worlds + QR codes work 100% locally |
| Lab API key quota / auth issue | Server automatically fails over in-process to `GEMINI_API_KEY_BACKUP` (`gemini-3.5-flash-lite`) or returns a verified playable fallback level |
