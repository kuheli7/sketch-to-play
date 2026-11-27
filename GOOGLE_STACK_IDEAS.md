# Google & Gemini 4 Tech Stack Ideas — Sketch-to-Play

> **Shared Cross-Session Reference** (Core Backend Chat & UI Chat)  
> Follow ownership rules in [AGENTS.md](./AGENTS.md) and [PARALLEL_BUILD.md](./PARALLEL_BUILD.md):  
> - **Core Chat** owns `server.js`, `config.js`, `lib/*`, `public/api.js`, `public/game.js`.  
> - **UI Chat** owns `ui-preview/*` and final `public/index.html`, `public/style.css`, `public/app.js` polish.  
> - Keep all `GEMINI_API_KEY` usage strictly **server-side** via `@google/genai` (AI Studio key only — never Vertex AI).

This document catalogs verified Google & Gemini 4 capabilities available for **Sketch-to-Play**, ranked by **judge impact vs. implementation risk** ahead of tonight's **9:30 PM feature freeze** and **11:59 PM submission**.

---

## 0. Current Baseline Already Wired Up

| Component | Model / Service | Where Used | Status |
|---|---|---|---|
| Sketch + Text/Voice → Level JSON | `gemini-4-hydrogen` (`@google/genai` Interactions API, Structured Output) | `lib/gemini.js` → `POST /api/level` | Live |
| Adaptive Maze Coach + Hints | `gemini-4-hydrogen` (`thinking_level: "low"`) | `lib/gemini.js` → `POST /api/adapt` | Live |
| Spoken Idea Transcription | `gemini-3.5-transcribe` (`v1beta`, `en-IN` / `en-US`) | `lib/gemini.js` → `POST /api/voice` | Live |
| Serverless Hosting & Build | Google Cloud Run (`asia-south1`) + Cloud Buildpacks | `gcloud run deploy --source .` | Live |
| Typography | Google Fonts (`Fraunces`, `DM Sans`) | `public/index.html` | Live |

> **Action Item for Core Chat (`config.js`):**  
> `FALLBACK_MODELS` currently lists `"gemini-3.8-flash"`, which is marked legacy in `gemini-api-dev/references/migration.md`. Replace it with `["gemini-4-neon", "gemini-3.5-flash-lite"]` so every fallback uses current Gemini 4 / 3.5-Lite models.

---

## 1. Tier 1 — Highest-ROI Additions Before 9:30 PM Feature Freeze

*Low implementation risk, strong live-demo impact, and directly aligned with the official Hackathon Builder Guide's winning multi-model pattern.*

### 1.1 Gemini Decisions API Pre-Gate & Mode Confidence (`gemini-decision-1`)
- **Surface:** `v1beta` (`ai.decisions.create({ model: "gemini-decision-1", ... })` in `@google/genai >= 3.2.0`).
- **Why judges love it:** Runs in **~150–250 ms with 0 output tokens billed**, evaluating multiple calibrated questions in one forward pass before committing to full level generation.
- **Questions to run in one pass on `[sketch image + userPrompt]`:**
  1. `is_valid_sketch` (`type: "noul"`): Rejects accidental/blank/blurry camera captures cleanly with a helpful retake prompt instead of hallucinating a maze.
  2. `is_kid_safe` (`type: "noul"`): Guards handwritten text/spoken prompts for kid-safe stories and themes.
  3. `sketch_complexity` (`type: "score"` ordered rubric): Scores neat grid vs. messy freehand doodle vs. unreadable.
  4. `recommended_mode` (`type: "choice"` over `quest`, `treasure`, `chase`, `rush`, `other`): Returns per-mode probabilities and a `0–1` `confidence` score.
- **UI hook (UI Chat):** Display a compact **"Confidence: 94%"** / mode rationale badge in Screen 2 (*"Gemini's View"*).

### 1.2 Smart Multi-Model Escalation (`gemini-4-hydrogen` → `gemini-4-neon`)
- **Pattern:** Use `gemini-4-hydrogen` (`thinking_level: "medium"`) as the fast default (~2–3s). If `gemini-decision-1` reports low confidence (`< 0.75`), high sketch messiness, or `validateGrid` requires heavy repairs, automatically escalate to **`gemini-4-neon`** (`thinking_level: "high"`) for stronger spatial layout reasoning.
- **Judge pitch:** Text-book 3-model orchestration (`Decision 1` gate → `Hydrogen` workhorse → `Neon` precision escalation).

### 1.3 High Visual Token Detail on Sketches (`media_resolution: "high"`)
- **Pattern:** Gemini 4 supports per-content-item `media_resolution` (`"low" | "medium" | "high" | "ultra_high"`) on image inputs.
- **Why it helps:** Setting `media_resolution: "high"` on the uploaded sketch image block sharpens recognition of faint pencil grid lines, small `P`/`F`/`o`/`x` letters, and light notebook sketches without slowing down text/JSON decoding.

### 1.4 Stateful Maze Coach Memory (`store: true` + `previous_interaction_id`)
- **Pattern:** Currently `lib/gemini.js` sets `store: false`. Enabling `store: true` on `/api/level` and passing `previous_interaction_id` into `/api/adapt` lets the Maze Coach remember the player's **original hand-drawn photo**, spoken idea, and previous adaptation rounds across turns—without re-uploading image bytes.
- **Payload addition (`PARALLEL_BUILD.md`):** Return optional `interactionId` from `/api/level` and accept optional `previousInteractionId` on `/api/adapt` (statelessly falling back to grid-only adaptation if omitted/expired).

### 1.5 Expressive Narrator & Multi-Speaker Coach Voice (`gemini-3.8-flash-lite-tts` / `gemini-3.8-flash-tts`)
- **Pattern:** Add an on-demand `POST /api/speak` endpoint triggered **only** when the player taps a **🔊 Listen** button (never auto-played on load, protecting quota).
- **Capabilities in Gemini 3.8 TTS:**
  - Unary responses return ready-to-play **`audio/wav`** natively (no manual WAV header wrapping needed).
  - Supports **Voice Design** personas (`client.voices.create()` → reusable `voice_...` ID) for a cheerful Arcade Coach voice.
  - Supports multi-speaker `speech_metadata` annotations (`[{ type: "speech_metadata", speaker: "Narrator", style: "warm, excited" }, ...]`) and inline vocal cues like `<laugh>` or `<short pause>` for story + coach banter.

---

## 2. Tier 2 — Standout Creative & Local-Context Ideas (Medium Effort)

### 2.1 Multilingual & Indic Spoken Ideas (`gemini-3.5-transcribe` + `gemini-3.8-flash-tts`)
- **Why it shines in Bengaluru (`asia-south1`):** `gemini-3.5-transcribe` supports **70+ languages** including `en-IN`, `hi-IN`, `kn-IN`, `ta-IN`, and `ml-IN`, and `gemini-3.8-flash-tts` supports 130 languages.
- **Experience:** A child or judge can tap **Speak Idea** in Hindi, Kannada, Hinglish, or English (*"एक समुद्री गुफा बनाओ जहाँ शार्क मोती की रखवाली करें"*), and Gemini fuses that meaning into the level, story, and optional spoken audio. (`PARALLEL_BUILD.md` already has `STRINGS.en` ready for a `STRINGS.hi` dictionary.)

### 2.2 Live Build Progress & "Gemini's Thinking" Badge (`stream: true` + `thought_summary`)
- **Pattern:** Pass `stream: true` to `client.interactions.create()` and forward `step.start` / `step.delta` (`thought_summary` and `text`) over Server-Sent Events (SSE) on an optional `/api/level/stream` route (keeping `POST /api/level` intact).
- **UI hook (UI Chat):** Replace the static spinner with live stage pills (*"Inspecting sketch…" → "Tracing walls…" → "Writing story…"*) and a collapsible 1-line *"What Gemini noticed"* chip in Screen 2.

### 2.3 "✨ Illustrate My World" Postcard Banner (`gemini-nano-banana-2.1` / `gemini-3.1-flash-lite-image`)
- **Pattern:** User-clicked **"✨ Illustrate My World"** button (`POST /api/illustrate`) passes the player's paper sketch as a reference image to generate a stylized title postcard/backdrop matching the detected `theme`, while keeping actual gameplay fast and deterministic on the HTML5 `<canvas>`.
- **Rule:** On-click only (never automatically on every level build). Use `gemini-3.1-flash-lite-image` for ultra-fast ~2s demo generation or `gemini-nano-banana-2.1` for highest-fidelity multi-reference character/world art.

### 2.4 Theme-Matched 30-Second Game Loops (`lyria-3-clip-preview` / `lyria-3.5`)
- **Pattern:** Generate a 30-second seamless instrumental background loop (`lyria-3-clip-preview`) keyed to the level's `theme` (`space`, `ocean`, `castle`, `candy`, `lava`, `pastel`, etc.).
- **Quota protection:** Cache generated audio buffers in memory on the Express server by `theme` (max 1 generation per theme per server instance) and toggle via a **🎵 Music** button.

### 2.5 Multi-Sheet "3-Level Story Campaign" (1M Context Multi-Image Input)
- **Pattern:** Leverage `gemini-4-hydrogen`'s 1M context window to let a player upload **2–3 paper sketches** at once. Gemini generates a connected Chapter 1 → Chapter 2 → Boss Finale arc sharing the same hero, villain, and escalating challenge.

---

## 3. Tier 3 — Stretch / Experimental Showcases (Only If Ahead of Schedule)

1. **Animated Victory Cutscene with Sound (`gemini-omni-1.2-flash`)**: Generate a 3–6 second celebratory victory clip with synchronized audio using the paper sketch as a reference image (`"3s"`–`"15s"` supported).
2. **Python Solver / Difficulty Verification (`code_execution` tool or `antigravity-preview-09-2026`)**: Run a sandboxed Python Monte-Carlo playtester on the generated grid to verify average win steps/enemy collision fairness alongside `lib/grid.js`'s deterministic 0-1 BFS repair.
3. **Export Offline Playable HTML Cartridge**: Package the level JSON + lightweight canvas engine into a single downloadable `.html` file so kids & judges can keep and replay their creation even after the temporary hackathon GCP project expires tomorrow.
4. **Multimodal Level Similarity & Micro-Quips (`gemini-embedding-2` + `gemma-4-26b-a4b-it`)**: Embed `[sketch + story]` with `gemini-embedding-2` to suggest similar sample levels, or call Apache 2.0 open-weight `gemma-4-26b-a4b-it` (MoE, 4B active params) for instant victory cheers / death quips.

---

## 4. Google Web, Chrome & Cloud Polish (By Session)

### UI Chat (`ui-preview/*` → `public/index.html`, `public/style.css`, `public/app.js`)
- **Google Material Symbols Rounded:** Load via Google Fonts CDN (`Material Symbols Rounded`) for crisp camera, mic, speaker, lock, and D-pad icons alongside `Fraunces` + `DM Sans`.
- **Installable Mobile PWA (`public/manifest.json`):** Lets judges "Add to Home Screen" from mobile Chrome during the live test.
- **Chrome Web Share API + Haptics:** Pair `navigator.share({ title, text, url })` alongside the QR code modal, and add subtle `navigator.vibrate(15)` / `[20, 30, 20]` feedback on coin pickup and enemy hits on mobile Chrome.
- **Ready-to-wire UI slots:**
  - Confidence & mode badge in Screen 2 (*"Gemini's View"*)
  - **🔊 Listen** button on Story card & Coach Hint banner
  - **✨ Illustrate** / **🎵 Music** optional buttons (hidden or graceful if backend endpoint is not active)

### Core Chat (`server.js`, `config.js`, `lib/gemini.js`)
- **Google Cloud Structured JSON Logging:** Emit single-line JSON logs (`{ severity: "INFO", event: "level_built", model, buildMs, fixesCount, source }`) so Cloud Run / Cloud Logging parses latency, fallbacks, and repair rates cleanly.
- **Google Cloud Secret Manager (Optional Security Polish):** Mount `GEMINI_API_KEY` via `--set-secrets=GEMINI_API_KEY=...` instead of plain env vars when deploying to Cloud Run so the key never appears in console screenshots.

---

## 5. Strict Hackathon Guardrails ("Do NOT Do Today")

- **No Vertex AI:** Never set `GOOGLE_GENAI_USE_VERTEXAI`, `GOOGLE_GENAI_USE_ENTERPRISE`, or `GOOGLE_CLOUD_PROJECT` for the Gemini client.
- **No deprecated SDKs or models:** Never use `@google/generative-ai`, `generateContent`, `gemini-2.5-*`, `gemini-2.0-*`, `gemini-1.5-*`, or `gemini-3.1-flash-image`.
- **No unsupported Gemini 4 params:** Never pass `temperature`, `top_p`, `top_k`, `thinking_budget`, or `thinking_level: "minimal"` to `gemini-4-hydrogen` or `gemini-4-neon` (both reject `"minimal"` with a validation error).
- **No manual context caching calls:** Gemini 4 runs 95% implicit caching automatically on prompts `>= 4,096` tokens.
- **No loops, timers, or auto-load AI calls:** Voice TTS, image illustration, music, and video must **only** run on explicit user clicks to avoid rate-limit (`429`) or organizer abuse flags.
- **No databases / Firebase / Auth today:** The hackathon GCP project (`geminisprints26blr-3942`) is deleted tomorrow. Stateless URL-hash (`#lvl=...`) + QR code sharing requires zero database and keeps levels alive forever.
