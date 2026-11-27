# Sketch-to-Play — Audience Research (2025–2026)

> **Target audience:** Kids aged 7–14 who like to draw (India & worldwide), parents/teachers who approve or share games with them, and hackathon judges evaluating fun, polish, and Gemini 4 usage.  
> **Method:** Gemini Deep Research (`deep-research-preview-04-2026`, archived in [deep-research-raw.md](./deep-research-raw.md)) cross-checked with independent 2025–2026 web sources.

---

## 1. What Kids Aged 7–14 Play Most (2025–2026)

Gaming is the #1 free-time activity for school-age kids: in the UK, **88% of 3–17-year-olds** game, peaking at **96% among ages 10–12** ([Ofcom 2025/26](https://www.ofcom.org.uk/siteassets/resources/documents/research-and-data/media-literacy-research/children/2026-children-and-parents-report/children-and-parents-media-use-and-attitudes-report-2025-6.pdf?v=418231)). Globally, the games market reached ~$201.6B in 2025 and is projected at ~$213.9B in 2026 ([Newzoo 2026](https://newzoo.com/reports/newzoo-s-global-games-market-report-2026)).

| Market | Dominant Platforms | Most-Played Titles & Portals (2025–26) | Key Behavioural Shift |
| :--- | :--- | :--- | :--- |
| **Worldwide** | Mobile, Web Browsers (Chromebooks/tablets), Consoles (Switch) | **UGC / Sandbox:** Roblox (~120–144M DAU; ~35% verified under-13), Minecraft (~212–225M MAU). **Mobile:** *Block Blast!*, *Subway Surfers*, *Brawl Stars*, *Stumble Guys*. **Browser:** [Poki](https://www.pocketgamer.biz/inside-pokis-vision-for-the-future-of-browser-gaming/) (**100M MAU**, 1B+ plays/month), [CrazyGames](https://en.wikipedia.org/wiki/CrazyGames) (31–60M+ MAU), MIT Scratch. **Console:** *Fortnite* (incl. LEGO/rhythm modes), *Mario Kart*, *Super Mario Maker*. | Kids split time between big UGC sandboxes and **instant-play browser micro-sessions (3–8 min)** with zero downloads or installs. |
| **India** | **Android-first** (~85–95% of mobile installs; PC/console ~1%); ~591M total gamers, 66% non-metro ([Lumikai / Business Standard](https://www.business-standard.com/industry/news/gaming-market-to-grow-at-25-to-9-2-bn-by-fy29-despite-gst-burden-report-124111100496_1.html)) | **Casual:** *Ludo King* (1.25B+ global downloads), *Subway Surfers*, *Block Blast!*, *Hill Climb Racing*. **Mid-core / Youth:** *Free Fire MAX*, *BGMI* ([Sensor Tower](https://sensortower.com/blog/top-10-worldwide-mobile-games-by-revenue-and-downloads-in-october-2025)). **Growing Urban UGC:** *Roblox*, *Minecraft* (creator-driven via YouTube), *Stumble Guys*. | Budget Android storage and daily data caps favour **lightweight / browser-instant games**. India's 2025 regulatory crackdown on real-money gaming accelerated the shift toward casual, puzzle, and family play ([The Hindu](https://www.thehindu.com/sci-tech/technology/where-does-indias-gaming-industry-stand-without-real-money-games/article69967703.ece)). |

---

## 2. Core Genres & Mechanics (<15-Second Time-to-Grasp)

Kids abandon apps that force menus, logins, or long tutorials before play. Winning 2025–26 youth formats pass the **"15-second grasp test"** with self-evident visual goals and zero reading required:

- **Obstacle-Course Parkour ("Obby"):** Jump from A to B across clear platforms with frequent mid-run checkpoints; hugely popular on both UGC platforms and browser portals because zero language translation is needed.
- **Cozy "Grow & Collect" Sims:** Low-stress collecting, nurturing, and upgrading loops surged massively in 2025–26 (exemplified by viral garden-growing sims on Roblox; [Roblox Replay 2025](https://about.roblox.com/en-au/newsroom/2025/12/roblox-replay-decoded-search-style)).
- **Endless Runners & Knockout Party Rounds:** 30–120 second high-energy bursts (lane dodging, drift racing, chaotic obstacle dashes) that invite "just one more try."
- **Physics & Draw-to-Solve Puzzles:** Drawing paths, bouncing objects, or watching ragdoll/cartoon physics react hilariously turns failure into comedy rather than frustration.
- **Friendly Cartoon Blasters & Arcade Classics:** High-clarity dodging, aiming, and wave-clearing without realistic violence.

---

## 3. What Makes Kids Come Back (Without Accounts, Chat, or Servers)

Industry benchmarks show brutal baseline retention on mobile/web (median Day-1 ~14–22%, Day-30 <1%). Without cloud logins or live servers, top kid-friendly web games retain and grow via five proven loops:

1. **Avatar & Hero Self-Expression:** Customising how your character looks is the #1 identity driver for ages 7–14 ([Roblox Replay 2025](https://about.roblox.com/en-au/newsroom/2025/12/roblox-replay-decoded-search-style)). Turning a child's own drawing into the playable hero taps directly into this.
2. **Instant Create → Play → Remix Iteration:** Kids love fixing a jump that was too hard or adding more coins and re-testing immediately — turning frustration into creative agency.
3. **Ultra-Short Rounds + "Juicy" First-60-Second Feedback:** Rising-pitch coin combos, confetti, screen shake, playful defeat animations, and beating a local personal-best time or ghost run fuel rapid replays.
4. **Account-Free Local Progress & Daily Prompts:** Storing stars, best times, and unlockable stickers in `localStorage`, paired with a deterministic **Daily Sketch Challenge** prompt, creates a healthy return loop with zero PII.
5. **In-Person QR "Challenge a Friend" Sharing:** Scanning a friend's or sibling's QR code to immediately play and remix their drawn level on any phone browser creates an organic playground/classroom viral loop without chat rooms.

---

## 4. What Parents & Teachers Care About (2025–2026)

Gatekeeper scrutiny is at an all-time high — and Sketch-to-Play's **no-login, no-ads, no-chat** architecture is a major competitive strength:

- **Strict Child-Privacy Laws (India & US):**
  - **India DPDP Act 2023 / Rules 2025:** Defines a child as **under 18**, mandates verifiable parental consent before processing personal data, and bans behavioral tracking and targeted ads for minors ([PIB India](https://www.pib.gov.in/PressReleasePage.aspx?PRID=2190014)).
  - **US FTC COPPA 2025 Amendments (effective June 2025):** Requires separate opt-in parental consent for third-party targeted ads and bans indefinite retention of kids' data ([FTC 2025](https://www.ftc.gov/news-events/news/press-releases/2025/01/ftc-finalizes-changes-childrens-privacy-rule-limiting-companies-ability-monetize-kids-data)).
  - *Takeaway:* Collecting zero PII and storing no accounts makes Sketch-to-Play structurally privacy-safe for homes and schools.
- **Zero Stranger Chat & Zero Dark Patterns:** 91% of UK gaming parents enforce rules, and unmoderated chat, loot boxes, and manipulative ads are top fears ([Ofcom 2025/26](https://www.ofcom.org.uk/siteassets/resources/documents/research-and-data/media-literacy-research/children/2026-children-and-parents-report/children-and-parents-media-use-and-attitudes-report-2025-6.pdf?v=418231); [Common Sense Media](https://about.commonsensemedia.org/research)).
- **Healthy Screen-Time & STEM Spatial Value:** 56% of parents already believe gaming's benefits outweigh risks when content is constructive ([Ofcom 2025/26](https://www.ofcom.org.uk/siteassets/resources/documents/research-and-data/media-literacy-research/children/2026-children-and-parents-report/children-and-parents-media-use-and-attitudes-report-2025-6.pdf?v=418231)). Drawing a level on paper naturally breaks continuous screen staring ("phygital" play) while training spatial reasoning, geometry, and cause-and-effect debugging.

---

## 5. Trending Visual Styles (2025–2026)

Youth design in 2025–26 is moving away from harsh, eye-fatiguing "neon-on-black" arcades toward **"Cozy Culture" and tactile playsets** ([The Toy Association](https://www.toyassociation.org/ta/toys/research-and-data/reports/trend-spotting.aspx)):

- **Muted, Low-Glare Pastels & Earth Tones:** Soft lavender, warm cream, sage, and coastal hues reduce visual fatigue and signal a calm, parent-approved creative studio.
- **Tactile Paper & "Doodle-Comes-Alive":** Notebook grids, crayon/marker texture, and hand-drawn sprites make the bridge from sketchbook to live game feel authentic.
- **Chunky Toy-Like 2.5D / Diorama Depth:** Rounded blocks with lit top faces, soft drop shadows, and gentle parallax give 2D levels tangible, toy-box weight while staying fast on budget Android phones.
- **Expressive Kawaii Mascots:** A friendly cat/companion mascot anchors onboarding and celebration without walls of tutorial text.

---

## Key Implications for Sketch-to-Play

1. **Zero-install web + Android speed is a superpower** for India (92%+ Android, storage-conscious) and school Chromebooks globally.
2. **No accounts, no ads, no chat** is a feature to *showcase* explicitly to parents, teachers, and judges (DPDP & COPPA aligned).
3. **Our current direction is spot-on** (muted pastel studio, 2.5D depth, doodle hero cutout, QR sharing, kawaii mascot) — the biggest remaining wins are **account-free replay hooks** (daily prompt, local stickers/best times, checkpoints, ghost lap, combo audio) and **trending kid genres** (obby, endless runner, cozy collector, one-tap physics).
