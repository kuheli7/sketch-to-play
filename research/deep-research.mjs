import "dotenv/config";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

// Enforce AI Studio API key only (never Vertex AI)
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUTPUT_PATH = path.join(__dirname, "deep-research-raw.md");

const AGENT_ID = "deep-research-preview-04-2026";
const POLL_INTERVAL_MS = 10_000;
const MAX_WAIT_MS = 20 * 60 * 1000;

function redactSecrets(text) {
  let s = String(text ?? "");
  const primary = (process.env.GEMINI_API_KEY || "").trim();
  const backup = (process.env.GEMINI_API_KEY_BACKUP || "").trim();
  if (primary) s = s.split(primary).join("[REDACTED]");
  if (backup) s = s.split(backup).join("[REDACTED]");
  s = s.replace(/AIza[0-9A-Za-z_-]{10,}/g, "[REDACTED]");
  return s;
}

function extractReportText(interaction) {
  const steps = Array.isArray(interaction?.steps) ? interaction.steps : [];
  const parts = [];
  for (const step of steps) {
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content) {
        if (block?.type === "text" && typeof block.text === "string" && block.text.trim()) {
          parts.push(block.text.trim());
        }
      }
    }
  }
  if (parts.length > 0) {
    return parts.join("\n\n").trim();
  }
  if (typeof interaction?.output_text === "string" && interaction.output_text.trim()) {
    return interaction.output_text.trim();
  }
  return "";
}

const RESEARCH_PROMPT = `Conduct an evidence-backed audience research report (2025–2026 data preferred; explicitly state if a 2026 figure is unavailable or projected rather than estimating) for a kid-friendly browser/mobile creative game app called Sketch-to-Play, where kids aged 7–14 draw a game level on paper or a touch canvas, snap a photo or add an idea, and immediately play and remix it in the browser with no accounts or coding.

Cover both India and worldwide markets, with concrete source URLs and publication years for every major claim. Answer these five questions clearly and concisely:

1. **Top games kids aged 7–14 play most in 2025–2026 (worldwide and in India)** across mobile (Android/iOS), browser (Chromebooks, school/home PCs, web game portals like Poki/CrazyGames/Scratch), and consoles/PC. Highlight differences in India (e.g., Android-first mobile share, lightweight games, popular titles in India vs US/UK/global).
2. **Core genres and mechanics driving engagement** in this age group: obby/parkour, endless runners, sandbox/builders, tycoon/idle, party/knockout games, rhythm, cartoon/friendly blasters, physics puzzles, hidden-object/detective, racing/drift, and user-generated mini-games. Which mechanics are easiest to grasp in under 15 seconds?
3. **Retention and replay loops (what makes kids come back)** — specifically including loops that work *without* accounts, chat, or multiplayer servers (e.g., ultra-short rounds, avatar/hero customisation, collecting/stars/stickers/streaks, instant remixing & making their own levels / UGC, sharing playable links/QR codes with friends or siblings, daily/seeded challenges, juicy feedback).
4. **What parents and teachers care about in 2025–2026** when approving or sharing a game for ages 7–14 (especially in India and globally): online safety, zero stranger chat, no manipulative ads/dark patterns/loot boxes, privacy/no logins (COPPA / DPDP India awareness), screen-time boundaries, and creative/STEM/spatial-thinking learning value.
5. **Trending visual styles and aesthetic preferences for ages 7–14 in 2025–2026**: e.g., cozy pastel / soft-3D / diorama, chunky toy-like 2.5D / voxel / blocky, tactile paper/doodle-comes-alive, bold cartoon / kawaii / expressive mascots, low-glare palettes vs neon arcade.

Format as clean Markdown with clear section headings, bullet points, specific data points with years, and clickable inline Markdown source links.`;

async function main() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    console.error("GEMINI_API_KEY is not set in environment or .env");
    process.exit(1);
  }

  const client = new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
  const startedAt = Date.now();

  const fetchIdx = process.argv.indexOf("--fetch");
  const existingId = fetchIdx !== -1 ? process.argv[fetchIdx + 1] : null;

  let interactionId = existingId;
  let lastStatus = "fetched";

  if (existingId) {
    console.log(`Fetching existing Deep Research interaction: ${existingId}`);
  } else {
    console.log(`Starting Gemini Deep Research (${AGENT_ID})...`);
    let interaction;
    try {
      interaction = await client.interactions.create({
        agent: AGENT_ID,
        input: RESEARCH_PROMPT,
        agent_config: {
          type: "deep-research",
          thinking_summaries: "auto"
        },
        background: true
      });
    } catch (err) {
      console.error("Failed to create Deep Research interaction:", redactSecrets(err?.message || err));
      process.exit(1);
    }

    interactionId = interaction?.id;
    if (!interactionId) {
      console.error("No interaction ID returned.");
      process.exit(1);
    }
    console.log(`Interaction started: ${interactionId}`);
    lastStatus = interaction.status || "created";
  }

  let firstPoll = Boolean(existingId);
  while (Date.now() - startedAt < MAX_WAIT_MS) {
    if (!firstPoll) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL_MS));
    }
    firstPoll = false;
    let current;
    try {
      current = await client.interactions.get(interactionId);
    } catch (err) {
      console.warn("Transient poll error:", redactSecrets(err?.message || err));
      continue;
    }

    const elapsedSec = Math.round((Date.now() - startedAt) / 1000);
    if (current.status !== lastStatus || elapsedSec % 30 < 10) {
      console.log(`[${elapsedSec}s] status=${current.status}`);
      lastStatus = current.status;
    }

    if (current.status === "completed") {
      const reportText = extractReportText(current);
      if (!reportText) {
        console.error("Completed interaction contained no output text.");
        process.exit(1);
      }
      const header = [
        "<!-- Generated by research/deep-research.mjs -->",
        `<!-- Agent: ${AGENT_ID} -->`,
        `<!-- Interaction ID: ${interactionId} -->`,
        `<!-- Generated At: ${new Date().toISOString()} -->`,
        `<!-- Duration: ${elapsedSec}s -->`,
        ""
      ].join("\n");

      await fs.writeFile(OUTPUT_PATH, header + redactSecrets(reportText) + "\n", "utf8");
      console.log(`Saved Deep Research report (${reportText.length} chars) to ${path.basename(OUTPUT_PATH)}`);
      return;
    }

    if (["failed", "cancelled", "incomplete"].includes(current.status)) {
      const errDetail = redactSecrets(JSON.stringify(current.errors || current.error || current.status));
      console.error(`Deep Research ended with status=${current.status}: ${errDetail}`);
      process.exit(1);
    }
  }

  console.error("Timed out waiting for Deep Research to complete.");
  process.exit(1);
}

main().catch((err) => {
  console.error("Unexpected error:", redactSecrets(err?.message || err));
  process.exit(1);
});
