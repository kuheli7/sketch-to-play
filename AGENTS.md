# Sketch-to-Play – project rules

Gemini 4 Sprints hackathon. Submission due **10:00 PM IST on 28-11-2026**: public Cloud Run URL, source repo, architecture overview (README). Working software only, no mockups.

## What we're building
The player draws a maze on grid paper, uploads a photo, Gemini turns it into a level, and they play it in the browser.
Symbols: `#` wall, `.` floor, `o` coin, `x` enemy, `P` start, `F` finish.

## Stack (keep it simple)
- One Node.js + Express server that serves a plain HTML/JS frontend (HTML canvas, no framework, no build step).
- Gemini via `@google/genai` with the **AI Studio API key** in env var `GEMINI_API_KEY`. Never use Vertex AI / `GOOGLE_GENAI_USE_ENTERPRISE`.
- The API key stays **server-side only**. The browser calls our own `/api/*` routes, never Gemini directly. Never commit the key; keep `.env` in `.gitignore`.
- Use the `gemini-api-dev` skill. Read its Structured Output and Image Understanding docs pages before writing Gemini code. Model: `gemini-4-hydrogen`.

## API
- `POST /api/level`: takes the image and returns `{ title, story, grid: string[] }` using structured JSON output.
- `POST /api/adapt`: takes `{ grid, deaths, timeSec, coins }` and returns `{ grid, hint }`, making the level easier or harder.
- Validate every grid on the server: make it rectangular and only the allowed symbols, with exactly one `P` and one `F`. If Gemini fails, fall back to a built-in sample level so the demo never breaks.

## Frontend
- Upload control: `<input type="file" accept="image/*" capture="environment">`, so it works with a phone camera.
- Arrow keys/WASD plus on-screen buttons for touch. Show title, story, coins, deaths and the coach hint.

## Cloud Run
- **IMPORTANT — Final Deployment Must Be on Personal Google Account:** The temporary hackathon lab account (`devstar3942@gcplab.me` / `geminisprints26blr-3942`) and its Cloud Run service are deleted after the hackathon. **The final submitted Cloud Run deployment MUST run on the user's personal Google Cloud account** (linked to **`GDP Event Credit: Gemini 4 Sprints`**).
  - You can keep the temporary Sprints key as `GEMINI_API_KEY` in `env.yaml` (so live Gemini 4 Hydrogen / Neon / Decision 1 / Image / Omni / TTS work during the event) **and** set a personal AI Studio key as `GEMINI_API_KEY_BACKUP` in `env.yaml` so `lib/gemini.js` automatically fails over once the temporary lab key is deleted.
- Listen on `process.env.PORT` (default 8080).
- Deploy: `gcloud run deploy sketch-to-play --source . --region asia-south1 --allow-unauthenticated --env-vars-file env.yaml` (or use Secret Manager).
- **Billing & Updates:** On your personal Google account (outside the temporary lab project), link the Cloud project to the **`GDP Event Credit: Gemini 4 Sprints`** billing account in the Google account where the credit was claimed. Note that `git push` alone does not redeploy Cloud Run unless GitHub Continuous Deployment is enabled — otherwise re-run `gcloud run deploy` after changes.
- **Only Session 8 (the main folder, branch `main`) deploys or pushes.** Every other session must never run `gcloud` or `git push`.

## Working style
- Get the full end-to-end flow working first (upload → level → play → adapt), then polish.
- Small commits. No AI co-author or "generated with" lines in commit messages.

## Parallel Chat Coordination
- **8-session build is active: read [SESSIONS.md](./SESSIONS.md) first. Its ownership table overrides the two-chat rules below.**
- Two Antigravity chats may work on this repo simultaneously (UI polish in `ui-preview/` vs. core backend & game engine).
- **Read [PARALLEL_BUILD.md](./PARALLEL_BUILD.md) and [GAME_SCOPE.md](./GAME_SCOPE.md) first** before editing `public/`, `ui-preview/`, or `/api/*` contracts so both chats stay synchronized.
- Never modify `ui-preview/` from the core build chat, and never modify `server.js` or `lib/` from the UI chat without updating `PARALLEL_BUILD.md`.

## Scheduled Plan: Continuous Deployment (After 11:00 AM on 2026-11-28)
- Check `<ADDITIONAL_METADATA>` local time: **only if current local time is on or after `2026-11-28T11:00:00+05:30`** AND `Status` is still `PENDING` in [POST_HACKATHON_CD_SETUP.md](./POST_HACKATHON_CD_SETUP.md), proceed to set up GitHub → Cloud Run Continuous Deployment following [POST_HACKATHON_CD_SETUP.md](./POST_HACKATHON_CD_SETUP.md).
- Before `2026-11-28T11:00:00+05:30`, don't set up Continuous Deployment. This rule is only about the CD setup: the normal `gcloud run deploy` by Session 8 during the 8-chat build (see SESSIONS.md) is allowed.
