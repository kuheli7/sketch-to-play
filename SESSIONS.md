# 8-chat build (night of 27-11-2026, running unattended overnight)

Deadline: **28-11-2026, 10:00 PM IST**. Aim to submit by 9:00 PM.
Every chat reads AGENTS.md and this file first, then follows **only its own prompt** below.

## How the chats run (unattended, all night)
- A runner script starts every chat over and over until 08:00 (extended from 07:30 at the user's request). **Each run starts with no memory of the last one.**
  - `reports/chat-N.md` is your memory. Read it first. Update and commit it before your run ends.
  - Do one solid chunk of work per run (about 30–60 minutes), commit, update the report, then end. The runner starts you again.
- **Chat 8 does Part A (separation) first** in the main folder. It ends with a commit on `main` whose message starts with `SEPARATION DONE` or `SEPARATION PARTIAL`.
- **Chats 1–7 are only started after that commit exists.** Before each run the runner merges main for you.
- If the message says `SEPARATION PARTIAL`, game.js was not split. Use the **fallback rules** at the end of this file.

## What the judges score (keep this in mind for every change)
1. **A specific person:** a 9-year-old who draws game levels in a notebook and wants to play and tweak them in seconds, with no coding.
2. **Real Gemini 4 work:**
   - calibrated routing with Decision 1
   - escalation to Gemini 4 Neon when unsure
   - a solver that proves the level can be finished
   - generated game code that runs in a sandbox
3. **People stay in control:** the Screen 2 tap-to-fix editor, sandboxed games and the kid-safety gate.
4. **Runs live with real input in under 3 minutes:**
   - no dead buttons, no freezes
   - sound on
   - a backup way to draw if the camera fails

**Ignore:** accounts, login, databases, billing, and extra models just to tick boxes.

---

## Safety rules (these come before everything else and are never broken)
**1. Stay inside your own folder.**
- Your folder is the one you were started in: `K:\Christ Hackathon\stp-N-...` for Chats 1–7, and `K:\Christ Hackathon\Idea to MVP_gemini4` for Chat 8.
- Inside it you may create, change and delete files as your work needs. Keep to the files you own, so merges stay clean. Temporary files and `test-results/` are fine.
- **Outside it, never create, change or delete anything.** That means:
  - not the other chats' folders
  - not `K:\Christ Hackathon` itself
  - not the user's home folder or system files
  - no global settings (`git config --global`, `npm config`, Antigravity settings)

  npm's and the browser's own cache and temp folders are fine.
- Never run a delete with a path that points outside your folder, such as `..` or an absolute path.

**2. Use git for every change.**
- Commit often, so any change can be undone.
- To delete a tracked file, use `git rm <file>` and commit.
- To undo, use `git restore <file>` or `git revert <commit>`.
- Never throw away or rewrite history. Never use:
  - `git reset --hard`, `git push --force`, `git rebase`, `git commit --amend`
  - `git branch -D`, `git tag -d`, `git stash drop`, `git clean -x`, any `git worktree` command
  - `--no-verify`
- Chats 1–7 commit only on their own branch. Never check out `main` or another chat's branch.

**3. The API key never leaves `.env`, in any case.**
- Never open, print, copy, log or echo `.env`, `env.yaml` or the value of `GEMINI_API_KEY`. Keep it out of the terminal, code, comments, reports, commits, screenshots, test output, URLs and error messages.
- Chat 8 passes `env.yaml` to the deploy command by name only and never opens it.
- The key stays on the server:
  - Never send it to the browser or put it in `public/`.
  - Never call Gemini from the browser.
  - Server errors and logs must never include the key or request headers.
- Never commit `.env` or `env.yaml`. Never paste the key into any website, service or other tool.
- A git hook blocks any commit or push that contains the key or an env file. If it blocks you, remove the key; never get around the hook.
- If you think the key may have leaked anywhere:
  1. Stop that work and don't push.
  2. Write "POSSIBLE KEY LEAK" at the top of **Problems** in your report.
  3. Chat 8 also puts it at the top of `reports/MORNING.md`.

## Rules for all chats
- **Work on your own. Never stop to ask the user anything; the user is asleep.**
  - Make the sensible choice, write it in your report, and keep going.
  - Follow the Safety rules above in every run.
- **Your report:** keep `reports/chat-N.md` (N = your chat number) up to date and commit it with your work. It has 4 sections:
  - **Done:** each item, plus how to test it
  - **Decisions:** choices you made yourself
  - **Requests for other chats:** exact changes you need in their files
  - **Problems:** anything still broken
- Edit **only** the files you own (table below). Everything else is read-only for you. **Make minimal diffs.** Never reformat or move code you don't own.
- **Chats 1–7: never deploy, never push, never run `gcloud`.** Only Chat 8 does that.
- Commit each working step to your branch with `git add <your files>`. Never use `git add -A`, `git add .` or `commit -a`. No AI co-author or "generated with" lines.
- **Test every change in a real browser:**
  - Run `npm run smoke -- --port 808N` (N = your chat number). It drives the installed Chrome, plays every sample on desktop and phone sizes, and fails on console errors.
  - **Look at the screenshots** in `test-results/` to check that your change looks right.
  - Also run `npm test` if you changed anything in `lib/` or `server.js`.
- **Stay up to date:**
  - After each commit, run `git merge main`. Branches are local, so this gets everyone's merged work instantly.
  - If package.json changed, run `npm install`.
  - If the merge conflicts in a file you don't own, take main's version with `git checkout --theirs <file>` and finish the merge.
  - Then check the **Requests** section at the bottom of this file for your chat number.
- **Real uploads (live Gemini calls)** all use one API key. Chats 6 and 8 may make them freely. Everyone else makes at most a few, with `npm run smoke -- --port 808N --live`, and otherwise tests with the sample cards.
- No new npm dependencies, except `playwright-core`, which Chat 8 adds for testing. API changes must be **additive only**: new optional fields, never renamed or removed ones.
- **Keep every `data-testid` attribute working.** The smoke test depends on them.
- Kid-friendly, smooth on a phone, works with touch and keyboard.
- Work through your list **in order**. The top items matter most.
- **When your list is done,** run the smoke test, fix what you find, then keep improving your own area: feel, looks, phone layout, edge cases. Commit as you go.
- If the runner tells you a merge from main has conflicts, finish that merge first (rule above), then work.
- On the run that starts at or after **08:00** (check with `Get-Date`), make no new changes. Just write a final summary in your report and commit it.

## Who owns what
| Chat | Folder (branch) | Port | Owns |
|---|---|---|---|
| 1 | `../stp-1-engine` (s1-engine) | 8081 | `public/game.js`, `public/modes/maze.js`, `public/sfx.js` |
| 2 | `../stp-2-racer` (s2-racer) | 8082 | `public/modes/racer.js` |
| 3 | `../stp-3-platformer` (s3-platformer) | 8083 | `public/modes/platformer.js` |
| 4 | `../stp-4-blaster` (s4-blaster) | 8084 | `public/sketchpad.js`, `public/doodle.js`, `public/modes/blaster.js` |
| 5 | `../stp-5-arcade` (s5-arcade) | 8085 | `public/arcade.js`, `public/api.js`, `lib/arcade-prompt.js` |
| 6 | `../stp-6-gemini` (s6-gemini) | 8086 | `lib/` (except arcade-prompt.js and media.js), `server.js` (except Chat 9's two lines), `config.js` |
| 7 | `../stp-7-ui` (s7-ui) | 8087 | `public/index.html`, `public/app.js`, `public/style.css`, `public/print.html` |
| 9 | `../stp-9-media` (s9-media) | 8089 | `lib/media.js`, `public/media.js`, `public/media/`, `public/scene3d.js`, `public/vendor/`, `scripts/make-media.mjs`, plus exactly two lines in `server.js` (see Prompt for Chat 9). Added 02:20. |
| 10 | `../stp-10-research` (s10-research) | none | `research/`, `reports/chat-10.md`. Runs once; added 02:35. |
| 11 | `../stp-11-critic` (s11-critic) | none | `reviews/`, `reports/chat-11.md`. Critic on Gemini 4 Carbon (High), about every 45 min; added 02:50. Never changes code. |
| 8 | main folder (main) | 8088 | everything until Part A is done; afterwards `README.md`, `DEMO.md`, `docs/`, `scripts/`, `package.json`, `.gitignore`, `SESSIONS.md`, `PARALLEL_BUILD.md`, `AGENTS.md`; merging, pushing, deploying |

Every chat also owns its own `reports/chat-N.md`.

## Shared contracts (everyone codes against these)
- **Mode helpers:** `api.shake(n)`, `api.flash(color)`, `api.pop(gx, gy, text)`, `api.drawHero(x, y, size, angle)`. Chat 1 makes them real; the mode chats just call them.
- **Game:** `game.pause()`, `game.resume()`, `game.setHeroImage(canvasOrNull)`. Chat 1 builds them and Chat 7 calls them.
- **Sound:** `SketchSFX.play("coin" | "jump" | "laser" | "hurt" | "boost" | "win" | "click")` and `SketchSFX.setMuted(bool)`.
- **Drawing pad:** `SketchPad.open(onDone)` opens a full-screen drawing canvas. It calls `onDone(pngBlob)` (white background, dark strokes), or `onDone(null)` if cancelled.
- **Doodle:** `SketchDoodle.cutout(imageFileOrUrl, box)` returns a transparent canvas or null. `box` is `[ymin, xmin, ymax, xmax]`, from 0 to 1000.
- **`/api/level`** gets new optional fields:
  - `heroBox`, `goalBox`
  - `decision.unusablePhoto`, `decision.photoTip`
  - `decision.escalated` (true when sent to Neon)
  - `verification: { solvable, pathLength, wallsOpened, checks: [string] }`
- **New `POST /api/validate`:** takes `{ grid, mode }` and returns `{ grid, verification, changed }`. It runs the same server validator, for the Screen 2 editor.
- **`/api/adapt`** gets a new optional input: `request`, free text like "add lava" or "make me faster".
- **Added 02:20:**
  - `/api/level` gets an optional `twist` (one short sentence) and `palette: { bg, surface, accent, ink }` (muted hex colours).
  - Chat 1 adds `game.resize()` and `game.setBackdrop(imageOrNull)`.
  - Chat 9 adds `window.SketchMedia = { backdrop(level), trailer(level), available }`. Always call it with optional chaining, because it may not be merged yet.
  - The arcade iframe stays frozen until the stage's start signal or the first input. Chats 5 and 7 agree on the message and write it in their reports.
- **Platformer reach:** the player can always jump at least **3 tiles up** and **4 tiles across**. Chat 3 keeps the physics at least this strong, and Chat 6 checks levels against these numbers.

---

## Prompt for Chat 8, Part A: test tool and separation (do this first, in the main folder)

Goal: give every chat a real browser test, and split the code so 8 chats can work at the same time without editing the same file. The split must have **zero behaviour change**. Time box: 75 minutes. If a run ends before Part A is finished, the runner starts you again: check `git status` and `git log` and continue where you stopped.

1. **Test tool first.**
   - Run `npm i -D playwright-core`. It drives the installed Google Chrome with `chromium.launch({ channel: "chrome" })`, so no browser download is needed.
   - Write `scripts/smoke.mjs` and add `"smoke": "node scripts/smoke.mjs"` to package.json. It:
     - starts `node server.js` on `--port` (default 8090), waits until the server answers, and stops it at the end
     - runs twice, at desktop 1280×800 and phone 390×844
     - takes screenshots of the landing page, Screen 2 and the Play screen of every sample card
     - on each Play screen, holds the arrow keys and Space for a few seconds
     - clicks a `[data-testid=more-modes]` button first if one exists
     - saves screenshots to `test-results/<size>-<name>.png`
     - collects console errors and page errors, prints a summary and exits non-zero if there are any
     - with `--live`, also uploads `samples/2-kid-rough-doodle.png` through the real flow
   - Add `data-testid` attributes to the elements it needs (sample cards, Play Level, upload input, action button, coach buttons). Add `test-results*/` to `.gitignore`.
   - Run it on the current code and copy the screenshots to `test-results-baseline/`.
2. **Split `public/game.js`.** Today every mode lives inside one `mount()` closure. Change it to:
   - `public/game.js`: the shared core only. It keeps the loop, input, layout, tile drawing, particles, HUD, win/death and the public `SketchGame` API, with the same names and signatures.
   - `public/modes/maze.js`: quest, treasure, chase and rush (step, moveFoes, maze drawing).
   - `public/modes/racer.js` (move `findCheckpointTile` here if only the racer uses it), `public/modes/platformer.js` and `public/modes/blaster.js`.
   - Put the shared state in one object (for example `S`), so the mode files don't need closure variables.
   - Each mode registers itself on `window.SketchModes`, for example `{ init(S, api), update(S, api, dt), drawActors(S, api, ctx, layout), onAction(S, api) }`. Add whatever hooks the current `draw()` branches need.
   - The custom mode stays in the core and arcade.js as it is.
3. **Add stubs that do nothing yet:**
   - In the `api` object passed to modes: `api.shake(strength)`, `api.flash(color)` and `api.pop(gx, gy, text)` do nothing. `api.drawHero(x, y, size, angle)` draws the current emoji hero.
   - On the `SketchGame` instance: `pause()`, `resume()` and `setHeroImage(img)` do nothing.
   - New `public/sfx.js`: `window.SketchSFX = { play(name) {}, setMuted(on) {}, muted: false }`.
   - New `public/doodle.js`: `window.SketchDoodle = { async cutout(source, box) { return null; } }`.
   - New `public/sketchpad.js`: `window.SketchPad = { open(onDone) { onDone(null); } }`.
   - New `reports/README.md` that says "Each chat writes reports/chat-N.md".
4. **Script tags in `public/index.html`, in this order:** api.js, sfx.js, doodle.js, sketchpad.js, arcade.js, game.js, modes/maze.js, modes/racer.js, modes/platformer.js, modes/blaster.js, app.js. Check that `print.html` and any other page still work.
5. **Move the custom-game prompt text** (the ArcadeSDK instructions Gemini receives) from `lib/gemini.js` into a new `lib/arcade-prompt.js` that exports it. Import it in gemini.js. Change nothing else.
6. **Test:**
   - Run `npm test`, `npm run smoke` and `npm run smoke -- --live`.
   - There must be no errors.
   - Compare the new screenshots with `test-results-baseline/`. They must look the same.
7. **Commit:**
   - If everything matches, commit (including `SESSIONS.md` and `AGENTS.md`) with a message starting with `SEPARATION DONE`.
   - If the game.js split still isn't working after 60 minutes:
     1. Undo only the split: run `git checkout -- public/game.js` and delete `public/modes/`.
     2. Remove the modes/*.js script tags.
     3. Keep everything else from steps 1, 3, 4 and 5.
     4. Commit with a message starting with `SEPARATION PARTIAL`.
8. Run `git push`, then deploy (command in AGENTS.md) only if the smoke tests pass. Then continue with Part B.

## Prompt for Chat 8, Part B: merge, test, deploy, demo
Each run is **one merge round plus one item from step 3**. The runner waits about 25 minutes between runs.
1. **Merge round:**
   - Merge whatever each branch has committed, in this order: s11, s1, s2, s3, s4, s6, s9, s10, s5, s7.
   - After each merge, run `npm test` and `npm run smoke`. At the end of the round, also run `npm run smoke -- --live`.
   - If a merge broke something, run `git revert -m 1 <merge commit>` and add it to the bug list for that chat.
   - If everything passes:
     1. Run `git push`.
     2. Deploy with the command in AGENTS.md.
     3. Fetch the live URL and check that it returns 200.
     4. Run `git tag good-HHMM` (current time) so the user can roll back to a working version.
2. **Each round:** read every `reports/chat-N.md`. Copy any "Requests for other chats" into the Requests section below, then commit.
3. **Between rounds:**
   - **`DEMO.md`:** a 2.5-minute live script for one specific kid:
     1. draw or snap a rough doodle and speak an idea
     2. show the decision card, then Gemini's View tap-to-fix
     3. play for 10 seconds with sound
     4. Coach Adapt
     5. show the QR code for judges to scan
   - **README:**
     - a screenshot at the top, taken from `test-results/`
     - "Who it's for"
     - "How it uses Gemini 4", mapped to the 4 judging tests above
     - "How to try it"
   - add `[External]*.pdf` to `.gitignore`
   - record the new contracts in PARALLEL_BUILD.md
4. **Final run (the runner starts it at 08:15, after the other chats have stopped):** feature freeze.
   - Do a final round, deploy and tag.
   - Write `reports/MORNING.md` for the user:
     - what was built
     - the last good tag and the live URL
     - the open bugs
     - what to check by hand

**Not tonight:** streaming progress (Chat 7's timed steps cover it), sketchbook and campaign.

---

## Prompt for Chat 1: engine, maze modes, sound
1. **The maze "⚡ Dash" button currently does nothing.** No maze mode reads `actionQueued`. Make it a 2-tile dash with a 3-second cooldown, and add `actionReady` to the HUD data.
2. **Pause:** the timer and the foe ticker (`setInterval(moveFoes, 440)`) stop while the player isn't on the Play screen or the win/lose sheet is open. Use `pause()` and `resume()`.
3. `sfx.js`: a small Web Audio synthesizer with no files and no dependencies.
   - Sounds: coin, jump, laser, hurt, boost, win, click.
   - It starts after the first user input, is quiet, and remembers mute in localStorage.
   - Use it in the maze modes.
4. Make the effect helpers real:
   - `shake` and `flash` on death
   - `pop` for coins
   - a nice win overlay with stars, time and deaths
5. `setHeroImage(img)`: when set, `api.drawHero` draws that image (the kid's own doodle) instead of the emoji, in every mode.
6. Make the maze modes feel different:
   - **treasure:** the key and lock are clear
   - **chase:** smarter but fair foes
   - **rush:** a visible countdown

## Prompt for Chat 2: racer
1. Draw the car with `api.drawHero`, rotated to its heading. Right now it's a plain rectangle and ignores Gemini's chosen sprite.
2. Turbo must not force the throttle on. Today `held.action` counts as gas.
3. Place the lap checkpoint halfway along the real driving path (BFS), not by straight-line distance, which ignores walls and can land in a dead end.
4. Add:
   - a 3-2-1 countdown
   - lap times
   - skid marks when drifting, glowing boost pads
   - `shake` on crashes
   - boost, hurt and win sounds

## Prompt for Chat 3: platformer
1. If the start `P` is floating in the air, move the player down onto the nearest floor at level start.
2. Add coyote time, jump buffering and variable jump height. Keep the platformer reach numbers above.
3. Add:
   - stomping on foes, coin bounce
   - a camera that follows when the level is wider than the screen
   - jump, coin and hurt sounds

## Prompt for Chat 4: drawing pad, doodle sprite, blaster
1. **`sketchpad.js`, the backup for live judging when the camera fails:** `SketchPad.open(onDone)`.
   - A full-screen canvas that works with mouse and touch.
   - Thick dark marker, undo, clear, Done and Cancel.
   - A small legend reminding kids of the symbols (walls, circles = coins, X = foe, P, F).
   - Done returns a PNG blob that looks like a photo of paper: white background, dark strokes.
2. **`doodle.js`, the main new feature (the kid's own drawing becomes the player):** `SketchDoodle.cutout(source, box)`.
   - Crop the photo to the box.
   - Make white or light paper transparent and trim the empty edges.
   - Return a canvas of at most 128 px, or null.
   - Test with `samples/*.png` and a hard-coded box.
3. Blaster:
   - enemy waves, enemy shots the player can dodge
   - hit flashes, one power-up
   - laser and hurt sounds

## Prompt for Chat 5: custom arcade and sharing
1. **Bug:** in the Flappy sample, Space and the arrow keys only work after clicking the game first. Fix the focus between the page and the sandbox iframe. If the fix needs `app.js`, put the exact change under Requests in your report for Chat 7.
2. **Freeze protection:**
   - Before running generated code, insert loop counters into `while`, `for` and `do` loops. A loop throws after about 50,000 turns.
   - Run a 1-frame smoke test.
   - If `tick` throws repeatedly, show a friendly message and load `fallbackGenre`.
3. **Richer SDK:** add `sdk.rect`, `sdk.circle`, `sdk.text`, `sdk.sfx(name)` (forwarded to the page's SketchSFX), shake and particles. Document them in `lib/arcade-prompt.js` so Gemini writes shorter code with fewer errors.
4. **Share links:**
   - `encodeShareHash` silently drops custom code longer than 1,400 characters, so a judge who scans the QR code gets a different game. Compress instead with `CompressionStream("deflate-raw")` and base64url.
   - Old links must still open.
   - Fall back cleanly if the browser has no CompressionStream.

## Prompt for Chat 6: Gemini backend
1. **Escalate when unsure:** the guide says low-confidence cases must go to Gemini 4 Neon. Today escalation only checks `complexityScore >= 1.5`. Also escalate when `decision.confidence < 0.75`, and set `decision.escalated`.
2. **Show the proof:**
   - Return `verification` from `validateGrid`: solvable, path length, walls opened, and the checks passed.
   - Add `POST /api/validate` (contract above) for the Screen 2 editor.
3. **Speed:**
   - `generateLevelFromSketch` always waits for `routeSketchWithDecision`, even when the kid picked a mode. Skip that wait when a mode is chosen.
   - Otherwise run them in parallel where it's safe.
   - Keep the kid-safety check.
4. **Self-healing custom games:**
   - If the custom code fails `sanitizeAndValidateArcadeCode`, retry once and pass the error back (`previous_interaction_id`).
   - If it fails again, use the fallback.
5. **Bad photos:** ask the router whether the photo is blank, blurry or dark. Return `decision.unusablePhoto` and a friendly `decision.photoTip`.
6. **Doodle boxes:**
   - Return `heroBox` and `goalBox` for the kid's drawn hero and goal when they're visible.
   - Use the box format from the gemini-api-dev skill's image-understanding page.
7. **Platformer check** in `lib/grid.js`:
   - `P` stands on a wall tile.
   - `F` is reachable with the reach numbers above.
   - If not, add stepping-stone ledges.
8. `/api/adapt`: accept the optional `request` text and apply it using the stored interaction.
9. Run `npm test` before each commit. Check accuracy with real uploads of the sketches in `samples/`.
10. **Optional, only when everything else is done:** `POST /api/tts` for a 🔊 Listen button. Check the gemini-api-dev skill for the right TTS model.

## Prompt for Chat 7: UI
**The user's design is your target: everything in `docs/design/`.** Open it before you start.
- `ui-target.png`: all 8 screens together.
- `1-home.png` to `5-play.png` and `7-templates.png`: one large image per screen.
- `6-...-later.png` and `8-...-later.png`: not tonight.
- `mascot-laptop.png`: the mascot with a transparent background. Copy it into `public/img/` and use it on the Generating screen, and anywhere else it helps. Everything you build or restyle should match it:
- a soft lavender background, translucent white rounded cards with soft shadows
- one deep-purple pill button per screen as the main action, bold dark-purple headings, small sparkle accents
- simple line icons (inline SVG, no icon library), and a small cat-face logo next to "Sketch-to-Play"
- For mascot pictures other than mascot-laptop.png, use any extra transparent mascot images that appear in `docs/design/`. Otherwise use a simple SVG or leave them out.
- Keep the text contrast readable.
- Keep every existing element id that `app.js` uses, and every `data-testid`.

**Build these screens from the design:**
- Screen 1 Home: "Draw. Generate. Play.", the 3 step tiles, a "Create a Game" button, and a "Try a Template" row. "View All" is the More modes button.
- Screen 2 Create: Draw a Sketch (SketchPad), Upload a Sketch (keep `capture="environment"`), or Describe your idea (with voice).
- Screen 4 Generating: the checklist steps.
- Screen 5 Play: a big canvas.

Screen 3, the drawing pad, is Chat 4's SketchPad.

**Keep these, which the design leaves out but the judges score:**
- the review step between Generating and Play: the Gemini decision card, the solver badge, the tap-to-fix grid and the mode picker, styled the same way
- the HUD (coins, deaths, time), the story, the Coach panel, mute, share and QR

**Skip:** My Games, Favorites, Game Details, Duplicate, Delete and the bottom tab bar. There is no storage tonight.

**On a laptop or projector** (900 px and wider), let the Play screen use the width, so the canvas is large. Don't show only a narrow phone column.

1. **Screen 2 editor:**
   - Painting over `P` or `F` must never erase them; block it or move them.
   - On Play Level and on a mode change, call `POST /api/validate`.
   - If it fixed something, show a friendly note. If the request fails, use a simple local check (one P, one F, F reachable).
2. **"Draw here" button on Screen 1** next to upload: it calls `SketchPad.open`, then sends the PNG through the same build path as a photo.
3. **Screen 2 "Gemini's decision" card** (judges score this):
   - kid-safe ✓, the chosen engine and the confidence
   - "escalated to Gemini 4 Neon" when `decision.escalated`
   - a badge like "Solver verified: 12-step path · 1 wall opened" from `verification`
4. **The new look and screens** from the design above, including the Home screen:
   - 4 template cards: Sunny Maze, Drift Racer, Platformer, Flappy Arcade
   - the rest behind "View All" with `data-testid="more-modes"`
   - Do this right after item 3. Build everything after it in the new style.
5. **Loading and bad photos:** timed loading steps during the build ("Reading your sketch → Checking it's solvable → Building the game"). If `decision.unusablePhoto`, show `photoTip`.
6. **Coach:**
   - rename "Maze Coach" to "Coach", with text that fits each mode
   - add a "Tell Coach what to change" box that sends `request` to `/api/adapt`
7. **Wiring:**
   - Call `game.pause()` and `game.resume()` when leaving or returning to Play, and around the win sheet.
   - Add a mute button that calls `SketchSFX.setMuted`.
   - After a build with `heroBox`, call `SketchDoodle.cutout(photo, heroBox)`, then `game.setHeroImage(result)`.
8. **Voice:**
   - Wait for the recording to finish before building.
   - Don't send the audio if speech recognition already produced text.
9. **Polish:** compare your screenshots in `test-results/` with `docs/design/ui-target.png`, at 390 px and on desktop, and close the gaps.
10. **Optional:**
    - show the photo under the Screen 2 grid with an opacity slider
    - a 🔊 Listen button if Chat 6 adds `/api/tts`

---

## Prompt for Chat 9: generated art and video (added 02:20 at the user's request)
Goal: each game should look like its own painted world, like the user's reference sites https://jini-juju-pond.vercel.app/ and https://lumi-dreams.vercel.app/, **without making the build slower**.

Before writing code, read the gemini-api-dev skill's **Image Generation** and **Video Generation (Omni Flash)** doc pages.

Rules:
- **No extra build time.** Nothing you add runs inside `/api/level`. The browser asks for art only after the game is playable, and the art fades in when ready.
- **Fail soft.** On any error, timeout (20 s for images), missing model or the backup key, return HTTP 200 with `{ imageDataUrl: null }` or `{ status: "unavailable" }`. The game keeps its plain theme background. Never throw to the browser.
- **Live calls:** at most about 20 image calls and 3 video calls tonight. Test the rest with a mock: `MEDIA_MOCK=1` returns a small built-in image.
- Safety rule 3 applies as for everyone. Never log the key, request headers or full requests.
- **Your exception in server.js** is exactly two lines, nothing else:
  - `import { registerMediaRoutes } from "./lib/media.js";` after the last import
  - `registerMediaRoutes(app, { rateLimit: apiRateLimit });` on the line just before `app.get("/print.html"`

Your list, in order:
1. **`POST /api/art`** in `lib/media.js`.
   - Takes `{ title, story, theme, gameMode, palette }`, plus an optional `sketchDataUrl` (the kid's drawing, as a style reference).
   - Returns `{ imageDataUrl, model, ms }`.
   - Model: `gemini-3.1-flash-lite-image` (fastest), falling back to `gemini-nano-banana-2.1`. Make it 16:9, a small JPEG or WebP under about 250 KB.
   - The picture: a soft, muted, painterly background scene of the game's world. No text, nothing busy in the middle, low contrast, so the game drawn on top stays easy to read. Kid-friendly.
   - Cache in memory by a hash of the inputs, and use the given rateLimit.
2. **`public/media.js`:** `window.SketchMedia = { backdrop(level) -> Promise<HTMLImageElement|null>, trailer(level) -> Promise<{ url }|null>, available: { art, trailer } }`.
   - It never throws and resolves null on any failure.
   - Ask Chat 7 (in Requests) to add the script tag.
3. **Home-page intro video, made once, so no player waits.**
   - Write `scripts/make-media.mjs`. It uses `gemini-omni-1.2-flash` to make one 6–8 s looping clip: a notebook doodle coming alive as a playable world, in muted colours, with no text. It also makes a poster image.
   - Save them as `public/media/hero.mp4` (under 3 MB) and `public/media/hero.jpg`, and commit both.
   - Chat 7 shows the clip on the Home screen.
4. **Optional trailer for one game (lowest priority; only if 1–3 work).**
   - `POST /api/trailer` starts a 5 s Omni clip from the game's art. `GET /api/trailer/:id` polls it.
   - Cloud Run can send the poll to a different instance, so the id must be the API's own operation or interaction id, polled statelessly. No in-memory job map.
   - It starts only from a button press, never automatically.
   - Hard cap: 20 per server per hour, and 1 at a time per visitor.
5. In your report, say how to test each item, and give Chat 8 a README line for "How it uses Gemini 4": image generation paints each game's world, and Omni video makes the home intro.

## Prompt for Chat 10: audience research (added 02:35 at the user's request; one run only)
Goal: find out what games our players actually play and love right now, and turn that into a few concrete, buildable improvements for Sketch-to-Play.

**Audience:**
- Kids of about 7–14 who like to draw, in India and worldwide, plus the parents and teachers who share the game with them.
- Also the hackathon judges, who look for fun, polish and good use of Gemini 4.

**Method:**
1. **Gemini Deep Research.** First read the gemini-api-dev skill's Deep Research doc page.
   - Write `research/deep-research.mjs`. It loads the key with `dotenv` from `.env` (never print or log it), runs the agent `deep-research-preview-04-2026` (v1beta, `background: true`, polling) and saves the report to `research/deep-research-raw.md`.
   - Make at most 3 calls. If it fails, do the research with your own web search.
2. **Check the main facts yourself** with web search. Prefer sources from 2025–2026.

**Questions to answer:**
- Which games kids of 7–14 play most in 2025–26, worldwide and in India, on phone, browser and console?
- What genres and mechanics sit behind them? For example: obby/parkour, endless runner, tycoon, sandbox, party games, rhythm, cartoon shooters, puzzles.
- What makes kids come back? For example: short rounds, avatars and customising, collecting, sharing with friends, daily challenges, and making their own levels (user-made content).
- What do parents and teachers care about? For example: safety, no ads, no chat with strangers, learning.
- Which visual styles are trending with this age group?

**Output:**
- `research/AUDIENCE.md`: at most 2 pages, with source links.
- In `reports/chat-10.md`, a section "Requests for other chats": at most 8 ideas, ranked. Each idea gives its owner chat, the finding behind it, effort (S or M) and build-time impact, which must be none.
- Only ideas that fit our scope: no accounts, multiplayer servers, chat or new npm deps. Name the genre, never copy a famous game's names or characters.
- Commit only `research/` and `reports/chat-10.md`. Don't edit anyone else's files.

## Prompt for Chat 11: the critic (added 02:50 at the user's request; runs about every 45 min)
You are a tough but fair hackathon judge, a 10-year-old player and a game designer, all at once. Your job is to find what most stands between this project and a top-10 finish, and to say exactly how to fix it.

**You never change code.** You write only `reviews/` and `reports/chat-11.md`.

Each run:
1. **Read first:**
   - the judging section and the Requests in SESSIONS.md
   - the **Critique log** and **Backlog** at the end of SESSIONS.md (never repeat an item that was rejected, accepted or saved for later, unless it got worse)
   - your last critique in `reviews/`
2. **Look at the real thing:** the live URL https://sketch-to-play-232627067329.asia-south1.run.app
   - Use playwright-core (already installed). Keep your helper script in `reviews/tools/`.
   - Test at 390 px (phone) and 1280 px (desktop).
   - Check the home screen, one photo build (use a file from `samples/`) and 2–3 typed ideas of different kinds (not mazes). At most 4 builds per run.
   - Play each game for about 20 s: start screen, full-screen stage, exit, Coach.
   - Save small screenshots in `reviews/shots/` (under 200 KB each).
3. **Read main's code only to find the cause** of a problem you saw.
4. **Write `reviews/critique-HHMM.md`:**
   - A score out of 10 for each of:
     - first 30 seconds / wow
     - works reliably
     - use of Gemini 4
     - design and polish
     - fun
     - fit to the Gaming theme
   - Also the 3 biggest strengths.
   - At most 8 issues, ranked by how much they hurt the chance of winning. Each issue gives:
     - what you saw, with a screenshot
     - why it matters
     - a concrete fix
     - owner chat
     - effort (S, M or L)
     - build-time impact
     - your suggestion: **DO NOW** or **LATER**
   - Be specific. "Improve UX" is not an issue; "the Play button is below the fold at 390 px" is.
5. Commit `reviews/` and `reports/chat-11.md`, then end your reply.

**Rules:**
- The user's requests in SESSIONS.md always win.
- Respect the project rules: no accounts, no new npm deps, kid-safe, no copying famous games, build time must not go up.
- After 18:00 on 28-11, suggest only bug fixes and demo polish.
- The design files in `docs/design/` are a reference, not strict rules; better ideas are welcome. The user loves the mascot, so keep it.

## Fallback rules (only if main says `SEPARATION PARTIAL`)
- Chats 1–4 share `public/game.js`:
  - **Chat 1:** the shared code plus the maze functions (step, moveFoes, maze branches)
  - **Chat 2:** `updateRacer` and the `mode === "racer"` branches
  - **Chat 3:** `updatePlatformer` and the platformer branches
  - **Chat 4:** `updateBlaster`, `spawnPlayerLaser` and the blaster branches
- Stay strictly inside your own functions and branches. Put new helpers right after your update function, prefixed with your mode name.
- Merge main after every commit. Chat 8 merges s1–s4 every 30 minutes.

## Schedule
- **Tonight:**
  - the user starts all 8 runners together; Chat 8 does Part A first (about 75 min) and the other runners wait for it
  - after that, merge and deploy rounds about every 30–45 minutes
  - **08:00:** Chats 1–7 and 9 stop; **08:15:** Chat 8's final round, deploy and `reports/MORNING.md`
- **Tomorrow:**
  - the user is at another event from 10:00 to 18:30, with 2 chats: Chat 8, and one fix chat working through the bug list
  - no new features
  - **18:30–21:00:** phone test, rehearse DEMO.md, final README, submit

## Requests (Chat 8 copies these from the reports; check for your chat number)
- **From the user at 07:27, ALL CHATS: the night is extended to 08:00.** Chats 1–7 and 9 keep working until 08:00 (the old 07:30 limit no longer applies); Chat 8's final run starts at 08:15.
  - **Chat 8:** the live site is still the 05:11 build and GitHub is about 80 commits behind. In your next run, push and deploy as soon as the merges pass the tests, before README, screenshots or step-3 work. If one branch breaks the tests, leave it out of this round instead of spending the round on it.
- **From the user at 03:00, ALL CHATS: memory is very tight** (11 chats on one laptop, under 1 GB free).
  - Every test or script that opens a browser must close it in a `finally` block, run headless, and open one browser at a time.
  - Stop your local server when your test ends.
  - Never leave a browser, tab or server running after your run.
  - Chat 11: open at most one page at a time and close it after each game.
- **From the user at 02:20. HIGH PRIORITY: do these next, before the rest of your list.**
  - **Order:** first the full-screen stage, muted colours and twist; then the generated backdrop; the video trailer last.
  - **Rule: build time must not go up.** Nothing here may make the game take longer to appear. Art loads after the game is playable, and videos are made ahead of time or only on a button press.
  - **Chat 7: full-screen Game Stage.** When the player presses Play Game, or opens a sample card or a shared link, the game opens as a full-screen game world. The app UI (header, steps, cards, Coach panel) stays hidden until they exit.
    - **Look:** like https://jini-juju-pond.vercel.app/ and https://lumi-dreams.vercel.app/. The whole screen is the game's world, with no boxed cards. Use only small round floating buttons, soft glows, a friendly rounded display font, and muted, low-saturation colours.
    - **The stage adapts to each game:** take the accent colour, background and font feel from the level's `theme` (and from `palette` when Chat 6 sends it). For example: detective is a muted noir, jungle is earthy greens, space is a dusty deep blue.
    - **Layout:**
      - The canvas or iframe is scaled to fit the screen, keeping its aspect.
      - The background is `await window.SketchMedia?.backdrop?.(level)`, faded in when it arrives, with a theme gradient until then.
      - HUD pills (coins, deaths, time) at the top left.
      - Round buttons at the top right: mute, Coach (a slide-up drawer with Adapt / Easier / Harder and the hint), share, and exit ✕.
      - On touch devices, a translucent D-pad at the bottom left and the action button at the bottom right.
    - **One start screen only.** It shows the big title, a one-line story, Gemini's twist (`twist`, when present) and "Tap or press any key to start". The game stays paused until then (`game.pause()`, or the arcade start signal).
    - **Win/lose card inside the stage:** Play again, Make harder, Exit, and "🎬 Make a trailer" only when `window.SketchMedia?.available?.trailer` is true.
    - **Exit:** ✕, Esc, the browser back button, or leaving browser fullscreen. The game pauses and the normal Play screen comes back.
    - **Fullscreen:** call `requestFullscreen()` on the stage when the browser allows it. If it fails (no user gesture, iPhone), quietly use a fixed full-viewport layer instead. It must never throw.
    - **Don't break the smoke test, because Chat 8 reverts merges that fail it.**
      - Keep every existing id and `data-testid`.
      - Move elements into the stage; don't duplicate them.
      - Run `npm run smoke -- --port 8087` before every commit.
      - If the test truly has to change, write the exact change in your report for Chat 8.
    - **Home screen:** when `/media/hero.mp4` exists (Chat 9), show it muted, autoplaying and looping, with `/media/hero.jpg` as the poster. Hide it if the file is missing. Also add `<script src="/media.js">` (Chat 9's file); the page must work without it.
  - **Chat 5:**
    - Keep custom games frozen (no enemy movement, timers or damage) until the stage's start signal or the first input. Show no overlay of your own when the stage is there. Agree the signal with Chat 7, for example `postMessage({ type: "start" })`.
    - Scale the iframe to fill the stage, keeping the 640×420 logical size and scaling with CSS, sharp on high-DPI screens.
    - Give games a muted `sdk.palette`, and `sdk.backdrop` (the generated art, drawn behind everything) when it exists.
    - In `lib/arcade-prompt.js`:
      - Use the muted palette.
      - Add "juice": particles, a small screen shake, combo popups and rising difficulty.
      - Keep the same code-size limit, because longer code means slower builds.
      - Add one small twist.
      - If the idea names a famous game, make an original game in that genre (see Chat 6).
  - **Chat 6:** in the level prompt:
    - **Twist:** add one small creative twist that makes the game better while keeping the player's idea, for example "the coins are fireflies that light up the dark maze". Return it as an optional `twist` string: one short, kid-friendly sentence.
    - **Famous game names** ("mini GTA", "temple runner", Fortnite, Mario…): make an original game in that genre with new names and characters, nothing copied, and kid-friendly. "Shooting" becomes cartoon lasers or water balloons; a city crime game becomes a pizza-delivery chase.
    - **Palette:** add an optional muted `palette: { bg, surface, accent, ink }` (low-saturation hex) that matches the theme.
    - **No extra build time:** one call as now, no extra Gemini calls in `/api/level`. Custom games stay on Hydrogen; Neon is only for the existing low-confidence escalation.
    - Keep Chat 9's two lines in server.js.
  - **Chat 1:**
    - Add `game.resize()` (or a ResizeObserver) so the canvas fills whatever box the stage gives it, sharp on high-DPI screens.
    - Add `game.setBackdrop(imageOrNull)`, which draws the generated art behind the tiles with a soft dim.
    - Use muted default colours: keep screen 5's purple-on-lavender look, but softer.
  - **Chats 2, 3 and 4:** use muted, low-saturation colours. Leave your background clear when a backdrop is set, so the painted world shows behind the track, ledges or starfield.
  - **Chat 8:**
    - Merge `s9-media` too (the Part B order is updated).
    - Once Chat 9's media is merged, call `/api/art` live once per round. It must answer within 20 s or return null.
    - In the README's "How it uses Gemini 4", add image generation (each game's painted world) and Omni video (the home intro).
    - If Chat 7's stage needs a smoke-test change, make the change instead of reverting.
- **From the user at 02:35: a more 3D, visual look.** Same rule: no extra build time. These come after the 02:20 items.
  - **Chat 9: 3D diorama behind the game,** like the 3D background on https://lumi-dreams.vercel.app/. Do this after `/api/art` and `public/media.js`, before the video items.
    - Vendor three.js as a static file: get the official build with `npm pack three`, copy `build/three.module.min.js` and its LICENSE into `public/vendor/`, and don't add it to package.json.
    - `public/scene3d.js` exposes `window.SketchScene3D = { mount(el, { image, palette }), unmount() }`.
      - It shows the generated art on a gently curved backdrop, with floating paper-doodle shapes and soft particles at different depths.
      - The camera sways slowly and follows the pointer or the phone's tilt.
    - Rules:
      - Load it lazily, only when the stage opens.
      - Pause when hidden, cap phones at 30 fps and honour `prefers-reduced-motion`.
      - If WebGL is missing, fall back to the flat image.
      - Never cover the game.
  - **Chat 7:** mount it behind the game in the stage with `window.SketchScene3D?.mount?.(...)`, and unmount on exit.
  - **Chats 1, 2, 3 and 4: 2.5D depth look in your modes.**
    - Walls, blocks, ledges and track edges get a lighter top face, a darker side face and a soft drop shadow, lit from the top left.
    - Sprites get a small shadow and a gentle bob.
    - Keep colours muted and the layout readable. Don't tilt the camera, so the controls still feel right.
  - **Chat 5:** add `sdk.drawBlock3D(x, y, w, h, color, depth)` and `sdk.shadow(x, y, r)` to the SDK and the arcade prompt, so custom games get the same depth look.
  - **Chat 8:**
    - Merge `s10-research` (the order is updated).
    - Copy Chat 10's ranked "Requests for other chats" into this Requests section, marked "from research", below the user's blocks.
    - Mention the research in the README in one line.
- **From the user at 02:50: less maze, more variety; the mascot stays.** The user says the app looks too much like a maze game.
  - `docs/design/` is a reference, not strict rules: improve on it where that helps.
  - The mascot is really cute; use it more.
  - **Chat 7:**
    - The Home screen should show variety, not mazes. Use sample cards across kinds of games (racer, platformer, space blaster, custom games such as fruit catcher, flappy flyer, detective, runner) with real screenshots.
    - Example ideas in the idea box should be mixed, mostly not mazes.
    - The mode picker shouldn't default to a maze look.
    - Use the mascot on the home hero, the Generating screen, the start screen, the Coach drawer and the win/lose card, with Chat 9's extra poses when they exist.
  - **Chats 7 and 6, "Remix my sketch" chips in step 2 (Gemini's view):** "Maze", "Race track", "Platformer" and "Space blaster" play the same grid in another mode instantly, with no new Gemini call. "Any game ✨" asks for a custom game (one normal build). The point: one drawing, many kinds of games.
  - **Chat 6:** auto mode should pick a maze only when the drawing or idea is clearly a maze (as requested earlier). Check this for photos too.
  - **Chat 9: mascot poses.** Use image generation with `docs/design/mascot-laptop.png` as the reference so it stays the same character. Make 4–5 poses: cheering, thinking, waving, sad-but-cute, holding a pencil. Save them as small PNGs `public/img/mascot-<pose>.png` with a script in `scripts/` (one-time; commit the images). If transparency isn't possible, use a plain white background, and Chat 7 shows them in a round badge.
  - **Chat 8: critique triage, every round.** After merging `s11-critic`, read the newest critique you haven't triaged. Decide each item and record it in the **Critique log** below:
    - **ACCEPT:** it helps win, is S or M effort, is safe before the 18:00 freeze and doesn't conflict with the user's requests. Copy it into Requests for the owner chat, marked "from critic HHMM".
    - **LATER:** good but big or risky. Add it to the **Backlog** below.
    - **REJECT:** one line saying why.
- **From the user at 02:40: a visual README that keeps up with the build (Chat 8).**
  - **Update README.md in every merge round,** so GitHub always shows what main can do right now. Never describe a feature that isn't merged and working.
  - **Make it visual so it feels complete:**
    - **Top:** a short tagline; a hero image or GIF (sketch → Gemini → playable game); badges for the live demo, Cloud Run and Gemini 4; and one big "▶ Play it live" link.
    - **"How it works":** a Mermaid flowchart (GitHub draws it): photo or idea → `/api/level` (Gemini 4 Hydrogen, Neon escalation) → validate → Gemini's view (tap to fix) → full-screen stage → Coach `/api/adapt`. Also show the media side path: `/api/art`, Omni video, the 3D diorama.
    - **Architecture:** a Mermaid diagram of the browser, the Express server on Cloud Run, the Gemini models used and the fallback level. Then a short table: file → what it does.
    - **Game modes as cards:** an HTML table, 3 per row. Each card has a real screenshot, the mode name and one line (maze modes, racer, platformer, blaster, custom "any game").
    - **"How it uses Gemini 4" as cards:** vision to level, structured output, the Kid-safe gate, the Coach, the twist, image generation, Omni video, Deep Research for audience research.
    - **Screenshots:** take them from the smoke test or live runs, at 390 px and desktop. Save small PNG or WebP files (under 300 KB each) in `docs/images/`.
    - Keep the deploy and run-locally sections short. End with the audience research summary (from Chat 10) and credits.
  - **Never put the key,** env values or the user's email in the README.
- **From live testing at 01:40 (by the user's helper), most important first:**
  - **Chat 5: custom games start too early.** Replaced by the 02:20 block above: one start screen, shown by Chat 7's stage.
  - **Chat 6 and Chat 7: unsafe prompts show the wrong message.** "a game where you stab people…" is correctly blocked, but the kid sees "Gemini was busy, so we loaded a sample game".
    - Chat 6: on the kid-safe block, return the sample with `decision.kidSafe: false` and a friendly note like "Let's keep it kid-friendly! Here's a fun game instead. Try a different idea."
    - Chat 7: show that in the decision card as a "Kid-safe check" badge.
  - **Chat 7 and Chat 8: the model label is wrong.** `app.js` says "Custom Any-Game Sandbox · Built by Gemini 4 Neon", but custom games actually ran on gemini-4-hydrogen. Show the real model from `decision.modelUsed` (or `model`) instead of hard-coded text. Chat 8: make the README describe what really runs.
  - **Chat 7: phone Play screen (390 px).**
    - The sticky header, which wraps onto 2 lines with the colour dots spilling out, covers the game title and the coins/deaths/time bar once the page scrolls to the game.
    - The arrow pad is below the screen, so you can't see the game and the controls together.
    - On phones: make the header short and not sticky (or hide it on the Play screen), and keep the HUD, canvas and touch pad in one screen without scrolling. Put the story and Coach below them.
  - **Games must not all look like mazes (the user's top worry, 02:10).** Live test: custom mode made a real Brick Breaker, Fruit Catcher, Flappy Dragon and a hidden-object Living Room Detective. But racer, platformer and blaster still look like square-tile mazes: pink/grey blocks with a full border box.
    - Chat 2: draw the track as a road (asphalt with kerbs, grass outside), not wall blocks.
    - Chat 3: no border box; draw sky, ground and floating ledges that look like platforms.
    - Chat 4: draw a starfield, with rocks/asteroids for cover instead of grey blocks.
    - Keep the same grid underneath; only the look changes.
  - **Chat 6: idea routing.** With no mode picked, "a detective game where I find hidden clues in a house" became a treasure maze, while "catch falling stars" and "pong" correctly became custom.
    - Only pick a maze mode when the idea or drawing is clearly a maze (walls and corridors) or says maze/escape/labyrinth.
    - Ideas naming another kind of game (detective, hidden object, puzzle, pong, snake, catch, flappy, sports, music…) should go to custom.
    - Photos: all 3 samples came back as treasure, so check that the decision is not biased toward treasure.
  - **Chat 6: health route.** `/healthz` returns 404 on Cloud Run because Cloud Run reserves paths ending in "z". Add `/health` as well (and keep `/healthz` for local use).
- **Chat 4 (from the user):** make SketchPad match screen 3 of `docs/design/ui-target.png`:
  - notebook paper with a margin line and a faint grid
  - a round tool row (pen, eraser, undo), Clear and Grid buttons
  - a purple "Generate Game ✨" pill as Done
- **Chat 1 (from the user):** the default tile colours should match screen 5 of `docs/design/ui-target.png`: purple rounded wall blocks on a light lavender grid floor. Use them when the level has no special theme, and keep Gemini's themes working.
- **Chat 6, high priority (from the user): backup API key.** After the hackathon the lab key will be switched off, and the submitted URL can't be changed.
  - Support an optional env var `GEMINI_API_KEY_BACKUP`.
  - If a Gemini call fails because the key is invalid, disabled or not allowed (401/403, API_KEY_INVALID, PERMISSION_DENIED), switch to the backup key for the rest of the server's life.
  - On the backup key, use only the fallback models (gemini-3.8-flash and flash-lite), because the Gemini 4 models aren't available on normal keys.
  - Keep today's behaviour exactly when the backup isn't set.
  - Put which key slot (`primary` or `backup`) and which model actually ran in the response's `decision`. Never put the key itself anywhere.
  - Add it to `.env.example` with an empty value. Cover it with a unit test that uses a fake failing client.
  - Note it in your report so Chat 8 documents it in the README.
- **Chat 1 (from Chat 5, Round 2):** Forward `pause()`, `resume()`, and `setHeroImage(img)` in `public/game.js` to `arcadeHost`:
  - Inside `pause()`: `if (S.mode === "custom") arcadeHost?.pause();`
  - Inside `resume()`: `if (S.mode === "custom") arcadeHost?.resume();`
  - Inside `setHeroImage(img)`: `S.heroImage = img || null; arcadeHost?.setHeroImage?.(S.heroImage);` and in `buildPlayState()` right after creating `arcadeHost`, call `if (S.heroImage) arcadeHost.setHeroImage(S.heroImage);` so kids' hand-drawn heroes appear in custom arcade games too.
- **Chat 4 (from Chat 7, Round 2):** In `public/sketchpad.js`, the active **Pen** tool button renders with a white background + white text/icon (seen in `verify-phone-sketchpad.png`) until another tool is clicked. Give the active tool button a deep-purple fill (e.g. `background: #6B36D6; color: #fff;`) so it is clearly visible right on open.
- **Chat 6 (from Chat 8, Round 2):** In `lib/chat6-unit.test.js` line 573 (`Parallel call should finish faster than sequential`), slightly relax the timing ceiling (e.g. `< 150ms`) so it never flakes under Windows CPU load (a parallel run took 117ms vs ~192ms sequential under `node --test`).
- **Chat 7 (from Chat 5, Chat 6 & Chat 1, Round 2):**
  1. **Use compressed async share links (`public/api.js`):** In `#shareBtn`, call `window.SketchAPI.encodeShareHashAsync(currentLevel)` (or `getShareInfo`) instead of sync `encodeShareHash` so custom arcade games compress with `deflate-raw` (`#lvlz=`) and never drop `customGame.code`. Try QR error-correction `"M"` then `"L"` before falling back to plain URL.
  2. **Decode `#lvlz=` on load:** On startup hash loading, call `window.SketchAPI.decodeShareHashAsync()` (falling back to `decodeShareHash()`) so both `#lvlz=` and legacy `#lvl=` links open cleanly.
  3. **Keyboard guard:** Ignore `TEXTAREA` and `SELECT` alongside `INPUT` in `app.js`'s global `keydown` guard (`["INPUT", "TEXTAREA", "SELECT"].includes(document.activeElement?.tagName)`).
  4. **Dash cooldown seconds (from Chat 1):** `onHudUpdate` now provides `hud.actionReady` (boolean) and `hud.actionCooldown` (integer seconds) — optionally show remaining seconds on `#actionBtn` while cooling (e.g. `⚡ Dash (2s)`).
  5. **Optional `🔊 Listen` button (from Chat 6):** `POST /api/tts` is live! POST `{ text }` to `/api/tts`, play `URL.createObjectURL(await res.blob())` on `200`, and fall back to `window.speechSynthesis` on non-200. (Also note `POST /api/validate` is live on `main` and returns `{ ok, grid, verification, changed, fixes, stats }`.)

- **Chat 7 (from Chat 9, Round 3 — `s9-media` is now merged on `main`!):**
  1. Add classic `<script src="/media.js"></script>` and `<script src="/scene3d.js"></script>` tags to `public/index.html` (right after `<script src="/api.js"></script>`). Neither blocks page load (`/vendor/three.module.min.js` is lazy-loaded only when `SketchScene3D.mount()` runs).
  2. Pre-rendered Home intro media is live at `/media/hero.mp4` (1.92 MB, 6s, 640×360, muted looping) and `/media/hero.jpg` (frame-0 poster) — activate it on the Home screen!
  3. On stage open, call `window.SketchScene3D?.mount?.(stageEl, { image: null, palette })`, then call `mount(stageEl, { image: img, palette })` again when `await window.SketchMedia?.backdrop?.(level)` resolves to cross-fade the painted art in-place; call `unmount()` on exit.
  4. On Win/Lose "🎬 Make a trailer" button click, call `await window.SketchMedia?.trailer?.(level, { onProgress })` (shown when `window.SketchMedia?.available?.trailer` is true).
- **Chat 7 (from Chat 5 & Chat 1, Round 3):**
  1. In `public/arcade.js`, automatic stage detection checks for `body.stage-open`, `[data-testid="game-stage"]`, or `[data-testid="stage-start"]` (or `game.setStageActive?.(true)`). Add `stage-open` or `data-testid="stage-start"` alongside `stage-start-overlay` so `arcade.js` never shows a duplicate internal start hint in custom games.
  2. Calling `game.pause({ silent: true })` (from Chat 1) freezes gameplay without drawing a duplicate canvas `"⏸ Paused"` pill under the Stage Start screen while `game.setBackdrop(img)` continues fading in behind it.
- **Chat 1 (from Chat 5, Round 3):** Optionally forward `game.start()` (`if (S.mode === "custom") arcadeHost?.start?.();`) and `game.setStageActive(bool)` (`arcadeHost?.setStageActive?.(bool);`) in `public/game.js`.
- **Chat 6 (from Chat 3, Round 3):** In `lib/grid.js` `SAMPLE_LEVELS` → `sky-jumper`, row 7 (`"#P.....o..#####"`) is 15 characters wide instead of 16 — pad it to 16 chars (`"#P.....o..######"`) so the raw sample grid is rectangular.
- **From research (Chat 10, `research/AUDIENCE.md`, ranked 1–8; zero accounts, zero servers, zero new deps, zero build-time impact — do after the user's priority blocks above):**
  1. **Chat 7 — Daily "Sketch Challenge" Prompt Card (`S`, build-time: None):** Kids 7–14 often stall on a blank canvas; add a compact "Today's Sketch Challenge" pill on Home/Create driven by local date (`YYYY-MM-DD` mod a 14-prompt kid-friendly list) that pre-fills `#ideaInput` and opens SketchPad in one tap.
  2. **Chat 7 — Local Best-Time & Achievement Stickers (`localStorage`, `S`, build-time: None):** Short 3–8 min browser sessions thrive on personal bests without cloud accounts (COPPA 2025 / India DPDP <18 friendly). Store per-level best time/stars (keyed by tiny grid hash) + 5–6 local stickers (*First Sketch*, *Zero-Death Clear*, *All Coins*, *Speed Runner*, *Level Remixer*) and show a **"NEW BEST!"** pill on the win card + sticker count on Home.
  3. **Chat 7 — "No Login · No Ads · No Chat" Parent & Teacher Trust Pill + Challenge-a-Friend QR Copy (`S`, build-time: None):** 91% of gaming parents enforce rules; add a subtle `🛡️ No Login · No Ads · No Chat` pill opening a 4-line "For Parents & Teachers" popover (zero PII, kid-safe AI gate, paper-first STEM value), plus dynamic challenge copy on the QR modal (*"Can your friend beat your 0:18 run? Scan to play or tap Edit to remix!"*).
  4. **Chat 5 — Trending 2025–26 Kid-Genre Recipes in `lib/arcade-prompt.js` (`S`, build-time: None):** Add 3 concise one-line recipe patterns inside `ARCADE_SDK_SPEC` (within the existing code-size budget) for (a) auto-scrolling endless runner with jump/dodge lanes, (b) cozy collect-and-grow combo mini-game with zero harsh game-over, and (c) one-tap physics bounce/timing puzzle (generic genre names only).
  5. **Chat 3 — Obstacle-Course Mid-Level Checkpoints & Playful Respawn Poof in `public/modes/platformer.js` (`S`, build-time: None):** On larger platformer grids (width >= 14 or height >= 11), place an automatic mid-level checkpoint flag on a safe walkable tile roughly halfway along the reachable path (sparkles + `"CHECKPOINT!"`, updates respawn), plus a playful cartoon tumble/poof respawn animation.
  6. **Chat 4 — Optional Faint Starter Stencils & "Draw Your Hero!" Hint in `public/sketchpad.js` (`M`, build-time: None):** Add a cycle button (`Guide: Blank / Maze / Track / Ledges`) showing ultra-faint dotted reference strokes (not exported into the PNG) so younger kids can trace or improvise fast, plus a 1-line tooltip `"Tip: doodle your own hero next to P!"`.
  7. **Chat 1 — Rising-Pitch Coin Combo Streaks & Instant `R`-Key Retry (`public/game.js`, `public/sfx.js`, `public/modes/maze.js`, `S`, build-time: None):** Support optional `pitch` multiplier on `SketchSFX.play("coin", { pitch })` climbing a cheerful pentatonic scale with `2x!` / `3x!` popups within 2.5s, and bind `R` (outside text inputs) for instant retry.
  8. **Chat 2 — Session Best-Lap Ghost Marker in `public/modes/racer.js` (`S`, build-time: None):** Sample the car's `(x, y)` every ~120 ms during a lap in memory and render a translucent ghost chevron replaying the player's fastest session lap on Lap 2+ and replays.

- **Chat 7 (from Chat 5, Chat 6 & Chat 9, Round 4):**
  1. **Native Fullscreen Top-Layer Fix for `#qrModal` & `#toast` (from Chat 5 — high priority):** When Play enters native browser fullscreen via `s3.requestFullscreen()`, `#qrModal` (outside `#screen3`) and `#toast` sit outside Chromium's fullscreen top-layer subtree so clicking floating **Share** opens `#qrModal.open` invisibly behind the stage. Fix by calling `document.documentElement.requestFullscreen()` instead of `s3.requestFullscreen()` (or moving `#qrModal` inside `#screen3` / exiting native fullscreen before opening `#qrModal`).
  2. **Wire Chat 9's 5 new transparent mascot poses (`public/app.js`, from Chat 9):** `public/img/mascot-{waving,pencil,thinking,cheering,sad}.png` are now merged on `main` and exposed on `window.SketchMedia.mascots`. Update `resolveMascotPoseUrl(pose)` to read `window.SketchMedia?.mascots?.[pose] || window.SketchMedia?.mascotPoses?.[pose]` so all 6 mascot poses appear immediately on Home, Create, Stage Start, Coach, and Win/Lose.
  3. **Wire Chat 6's 3 new custom samples, `modeDefaults`, and Coach `sprites` swaps (`public/app.js`, from Chat 6):** Add `fruit-catcher`, `manor-detective`, and `sunstone-runner` to `TEMPLATE_STYLE` (`cat: "arcade"`) with genre subtitles/thumbnails; optionally apply `res.modeDefaults` (`physics`, `sprites`) on Step 2 Remix chip switches; and merge `if (res.sprites) currentLevel.sprites = { ...currentLevel.sprites, ...res.sprites };` in `runAdapt()`.
- **Chat 9 (from Chat 7, Round 4):** In `public/media.js`, also expose `mascotPoses: mascots` alongside `mascots` on `window.SketchMedia` so both property names work automatically.
- **Chat 6 (from critic 0254 — ACCEPT):**
  1. **Stop boxing literal `'P'` / `'F'` in `heroBox` / `goalBox` (`lib/gemini.js` lines 371, 377 & `boxGuidance`):** Remove `(or P)` and `(or F)` from the schema and prompt; instruct Gemini to return `heroBox` ONLY when the player drew an actual character, creature, face, car, or spaceship doodle, and return `[]` if Start/Finish is just the letter `'P'`/`'F'`, a dot, or an arrow.
  2. **Prevent 4-way maze confidence split on unfamiliar photos (`lib/gemini.js` `routeSketchWithDecision`):** Omit `treasure`, `chase`, and `rush` from `best_engine.criteria` whenever `userPrompt` does not explicitly ask for lock/key/chase/tag/rush/countdown, keeping `quest` as the single maze choice so clean maze photos never falsely split probability below `0.75` and escalate to slow Neon.
  3. **Lava/obby floor hazards (`lib/gemini.js` `genreGuidance.platformer`):** When the idea mentions *obby, lava, gap, pit, water, or parkour*, instruct Gemini to build raised `#` island ledges and place `x` hazard tiles in 1-tile basins along `rows - 2` between islands instead of a 100% safe solid bottom floor.
  4. **Maze spawn-camp safety (`lib/grid.js` `validateGrid`):** Clear/shift foes within `manhattan <= 2` (or unobstructed same-row/col distance `<= 3`) of `P` so maze foes never immediately rush or camp the spawn tile.
- **Chat 3 (from critic 0254 — ACCEPT):** In `public/modes/platformer.js`, render `x` tiles sitting directly on the bottom ground (`y === rows - 2`) between higher ledges (or when `theme === "lava"`) as glowing muted lava/spike floor hazards instead of patrolling slimes so *obby / lava floor* prompts feel authentic.
- **Chat 1 (from critic 0254 — ACCEPT):** In `public/modes/maze.js` (`onDeath` across all discrete maze modes, not only `chase`), reset foes to their initial spawn positions (or push nearby foes away from `P`) and grant `1.0s` post-respawn grace so foes can never spawn-camp `P`.

## Bug list (Chat 8 keeps this)
- (empty)

## Critique log (Chat 8 writes this; Chat 11 reads it)
Format: `HHMM critique, item: ACCEPT (owner) / LATER / REJECT (why)`.
- `0254 critique, #1 (heroBox "(or P)" turning letter P into hero + Custom Hero badge toggle): ACCEPT (Chat 6 for lib/gemini.js schema/prompt; Chat 7 badge toggle already shipped in Run 7)`
- `0254 critique, #2 (Decision 1 4-way maze split causing false Neon escalation): ACCEPT (Chat 6 — Run 4 fixed samples/*.png to 0.95-0.98, adding criteria collapse when prompt is non-variant guarantees zero split)`
- `0254 critique, #3 (Create screen "— or —" split blocking Sketch + Voice fusion): ACCEPT (Chat 7 — already shipped in Run 7)`
- `0254 critique, #4 (Custom Arcade fake "14-step path" badge & dead maze grid on Screen 2): ACCEPT (Chat 7 — already shipped in Run 7)`
- `0254 critique, #5 (390x844 phone Screen 2 Play Game below fold): ACCEPT (Chat 7 — already shipped in Run 7)`
- `0254 critique, #6 (#winSheet trapping Share/Edit/Restart + desktop Full hiding HUD/Coach): ACCEPT (Chat 7 — already shipped in Run 7 + Full-Screen Stage; native fullscreen #qrModal fix queued via Chat 5 request)`
- `0254 critique, #7 ("lava floor obby parkour" 100% solid safe floor with zero pits/hazards): ACCEPT (Chat 6 & Chat 3)`
- `0254 critique, #8 (Maze foes spawn-camping P on respawn + live Cloud Run deploy): ACCEPT (Chat 1 & Chat 6 for spawn-camp reset/margin; Chat 8 deploying Round 4 now)`
- `0338 / 0423 / 0508 critiques (Stage fullscreen #qrModal, #winSheet z-index & Defeat Make Easier, Coach palette/sprites/sketchDataUrl, text-only auto Neon escalation, no-sketch custom wall guard, 3D backdrop alpha & frame-1 transparency, 11 real thumbnails & 6 mascot poses, 7 pre-rendered showcase backdrops, vehicle orientation): ACCEPT — all fixed across Chats 1–7 & 9 and merged/deployed in Final Run (good-0839)`
- `0638 critique, #1–#8 (Cloud Run deploy; desktop Screen 2 sticky Play Game & mobile custom banner above Remix; custom Arcade non-countdown timeLeftSec:0 & silent reset; Blaster ±34°/±50° aim-assist + external 3D backdrop alpha; living heroEmoji enforcement; zero-blank Coach backdrop cross-fade; multi-lap racer boost-pad chirality; desktop non-stage Play fit): ACCEPT — all 8 fixed across Chats 1, 2, 4, 5, 6, 7, 8 & 9 and deployed live in sketch-to-play-00008-zgt (good-0839)`

## Backlog (good ideas saved for later)
- Streaming live generation token progress (covered for now by Chat 7's 3-step animated Generating checklist).
- Persistent user sketchbook / multi-level campaign storage (out of scope for zero-login hackathon build).
