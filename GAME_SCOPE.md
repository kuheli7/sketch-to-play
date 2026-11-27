# Sketch-to-Play — Game Scope & Kid-Sketch Intelligence

## 1. Making Rough Kid Sketches Work Reliably

Kids won't draw neat CAD grids with crisp `#`, `o`, `x`, `P`, `F` blocks. They draw:
- Thick marker squiggles or double-lined corridors on blank/lined notebook paper
- Stick figures, smiley faces, or arrows instead of `P`
- Flags, stars, houses, crowns, or hearts instead of `F`
- Simple circles, dots, or coins (`o`) and angry doodles / spikes / `X` (`x`)
- Very minimal 3-wall sketches accompanied by imagination (*"I drew a shark maze, let me collect pearls!"*)

### How our core pipeline solves this:
1. **Semantic Discretization Prompt (`lib/gemini.js`)**: Gemini 4 Hydrogen is explicitly instructed to understand **both** neat grid paper AND rough freehand notebook/blank-paper doodles, mapping visual shapes + optional text/voice context onto a clean `8–15 × 10–18` grid using the 6 canonical symbols (`# . o x P F`).
2. **Optional Text + Voice Idea Support**: A child (or judge) can type a 1-line idea or tap **Speak Idea** (`Web Speech API` + `MediaRecorder` → `gemini-4-hydrogen` / `gemini-3.5-transcribe`) right alongside the sketch photo. In **one** multimodal Gemini interaction call, Gemini fuses `[sketch image + voice/text idea]` into a tailored level, story, theme, and game mode.
3. **0-1 BFS Minimal-Breach Grid Repair (`lib/grid.js`)**: Instead of smashing an L-shaped tunnel across a child's drawing when a wall accidentally seals off `F`, `validateGrid` runs **0-1 BFS** (`0` cost on floor, `1` cost on interior walls) to find the path requiring the *fewest* wall openings—usually just 1–2 tiles—preserving the kid's original layout while guaranteeing 100% solvability.

---

## 2. Scope of Games Supported on the 6-Symbol Grid (`# . o x P F`)

Because `#`, `.`, `o`, `x`, `P`, `F` represent **Walls, Open Space, Collectibles, Hazards/Agents, Start, and Goal**, the exact same server-validated grid powers **4 distinct playable game genres today**:

| Mode Key | Mode Name | Core Loop | How `x` Behaves | How `o` & `F` Work | Best For Kids Drawing... |
|---|---|---|---|---|---|
| `quest` | **Maze Quest** | Classic adventure maze | Patrols back & forth along widest open axis (horizontal or vertical) | `o` = bonus score / 3-star rating; `F` = reach anytime to win | Classic winding mazes & obstacle courses |
| `treasure` | **Treasure Lock** | Collect-all-then-escape | Corridor guards patrolling lanes | `F` is **locked** until **every `o`** is collected! | Treasure hunts, pearl/gem caves, key quests |
| `chase` | **Monster Tag** | Survival / stealth chase | Actively stalks toward player every beat (smart Manhattan greedy step) | `o` = high-risk bonus points; `F` = safe exit | Monster dungeons, tag games, shark chases |
| `rush` | **Time Dash** | Speedrun against the clock | Patrolling hazards that cost `-2s` + reset to `P` | Dynamic countdown from BFS path length; each `o` gives **`+3s`** | Race tracks, volcano escapes, arcade runs |

All 4 modes are:
- **100% compatible** with `validateGrid` and `POST /api/adapt`
- **Switchable live** on the Play screen (or auto-selected by Gemini from the sketch + text/voice prompt)

---

## 3. Future Expansion Scope (Post-Hackathon)

Without changing the paper-sketch concept, adding 1–2 optional symbols or rules unlocks even more genres:
- **Sokoban Block Pusher**: add `B` (crate) & `T` (target pad) — kids draw boxes & X-targets on grid paper.
- **Ice Sliding Puzzle**: `~` slippery floor tiles where the hero slides until hitting `#`.
- **2D Side-View Platformer**: treat `#` as platforms/ground, `P` as jumper with gravity + spacebar jump, `o` as coins, `x` as ground patrols, `F` as flag.
- **Multi-Level Story Campaign**: draw 3 sheets of paper → Gemini links them into a 3-chapter adventure sharing a persistent hero and adaptive difficulty curve.
