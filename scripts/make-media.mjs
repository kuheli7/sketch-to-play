import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { safeErrorMessage } from "../lib/gemini.js";

// Enforce AI Studio API key only (never Vertex AI) per AGENTS.md
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const MEDIA_DIR = path.join(ROOT, "public", "media");
const WORLDS_DIR = path.join(MEDIA_DIR, "worlds");
const HERO_JPG = path.join(MEDIA_DIR, "hero.jpg");
const HERO_MP4 = path.join(MEDIA_DIR, "hero.mp4");

const MAX_VIDEO_BYTES = 3 * 1024 * 1024; // 3 MB strict cap

const SHOWCASE_WORLDS = [
  {
    id: "turbo-drift",
    dark: false,
    palette: { bg: "#F5ECE6", surface: "#FCF8F5", accent: "#B86B4B" },
    scene:
      "warm sunlit terracotta desert mesas, soft dusty peach cliffs, tiny distant cypress trees, and wispy cream watercolor clouds tucked gently along the far left, right, and bottom outer corners"
  },
  {
    id: "sky-jumper",
    dark: false,
    palette: { bg: "#EDF2EC", surface: "#F8FAF7", accent: "#5D8768" },
    scene:
      "soft rolling sage-green meadow hills, gentle botanical watercolor leaves, tiny wildflower tufts, and fluffy morning clouds framing only the outer edges and corners"
  },
  {
    id: "star-blaster",
    dark: true,
    palette: { bg: "#1D2436", surface: "#283148", accent: "#7F95C9" },
    scene:
      "soft dusty deep-indigo space nebula clouds, tiny twinkling warm-gold stars, and one faint ringed pastel planet tucked gently near the outer corners"
  },
  {
    id: "flappy-dragon",
    dark: false,
    palette: { bg: "#F7EFF3", surface: "#FFF9FB", accent: "#B87393" },
    scene:
      "dreamy high-altitude pastel rose and cotton-candy clouds with faint distant fairytale tower silhouettes tucked gently along the far left and right outer margins"
  },
  {
    id: "manor-detective",
    dark: true,
    palette: { bg: "#26232E", surface: "#332F3D", accent: "#C9965B" },
    scene:
      "cozy muted storybook noir parlor silhouettes, soft arched bookshelf shadows, and warm diffused golden lantern light glowing gently around the outer corners"
  },
  {
    id: "sunlit-courtyard",
    dark: false,
    palette: { bg: "#F4F0FA", surface: "#FFFFFF", accent: "#7C5CBF" },
    scene:
      "cozy dreamy lavender storybook garden courtyard with soft rounded stone arches, pastel lilac blossoms, and airy morning mist tucked around the outer perimeter"
  },
  {
    id: "pearl-reef",
    dark: false,
    palette: { bg: "#EAF1F5", surface: "#F7FAFC", accent: "#4E8399" },
    scene:
      "gentle underwater sea-glass watercolor glow with swaying muted teal kelp, soft coral silhouettes, and delicate rising pearl bubbles tucked around the outer corners"
  }
];

const POSTER_PROMPT = [
  "A cozy, dreamy storybook gouache and watercolor illustration in 16:9 widescreen.",
  "In the foreground, an open cream grid-paper sketchbook rests on a soft warm studio surface.",
  "A charming hand-drawn dark-pencil doodle maze and tiny cute woodland adventure character are gently lifting off the page,",
  "blooming into a soft miniature painted pastel world of muted lavender stone paths, sage hills, tiny glowing golden star coins, and puffy watercolor clouds.",
  "Soft diffused morning light, muted low-saturation palette (soft lavender, warm cream, dusty sage, pale peach, gentle dusk purple).",
  "Calm, cohesive, cozy indie picture-book aesthetic. Strictly NO text, NO letters, NO numbers, NO UI, NO logos, NO watermarks."
].join(" ");

const VIDEO_PROMPT = [
  "Single unbroken continuous shot, no scene cuts, gentle slow push-in camera movement over this painted open sketchbook.",
  "Bring the scene vividly to life: the little backpack badger hops cheerfully up the purple stone steps while the golden star coins bob, spin, and shimmer with tiny floating sparkles;",
  "the little squirrel waves happily at the foot of the hill; the soft lavender and peach watercolor clouds drift steadily across the sky;",
  "and faint glowing sparkles rise from the hand-drawn pencil maze on the left notebook page as the paper doodles gently wiggle with magic.",
  "Keep the muted low-saturation watercolor and gouache storybook colors, warm soft morning light, kid-friendly and charming.",
  "Strictly NO text, NO letters, NO numbers, NO logos, NO dialogue."
].join(" ");

function parseArgs(argv) {
  const args = {
    force: false,
    posterOnly: false,
    videoOnly: false,
    worldsOnly: false,
    onlyWorld: null,
    duration: "6s",
    resolution: "360p"
  };
  for (const raw of argv) {
    if (raw === "--force") args.force = true;
    else if (raw === "--poster-only") args.posterOnly = true;
    else if (raw === "--video-only") args.videoOnly = true;
    else if (raw === "--worlds") args.worldsOnly = true;
    else if (raw.startsWith("--only=")) args.onlyWorld = raw.split("=")[1] || null;
    else if (raw.startsWith("--duration=")) args.duration = raw.split("=")[1] || "6s";
    else if (raw.startsWith("--resolution=")) args.resolution = raw.split("=")[1] || "360p";
  }
  return args;
}

function getClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not set in environment.");
  }
  return new GoogleGenAI({ apiKey, apiVersion: "v1beta" });
}

function extractImage(interaction) {
  if (interaction?.output_image?.data) return interaction.output_image;
  for (const step of [...(interaction?.steps || [])].reverse()) {
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      const found = [...step.content].reverse().find(c => c?.type === "image" && c.data);
      if (found) return found;
    }
  }
  return null;
}

function extractVideo(interaction) {
  if (interaction?.output_video?.data || interaction?.output_video?.uri) {
    return interaction.output_video;
  }
  for (const step of [...(interaction?.steps || [])].reverse()) {
    if (step?.type === "model_output" && Array.isArray(step.content)) {
      const found = [...step.content].reverse().find(c => c?.type === "video" && (c.data || c.uri));
      if (found) return found;
    }
  }
  return null;
}

async function generatePoster(ai) {
  const models = ["gemini-nano-banana-2.1", "gemini-3.1-flash-lite-image"];
  let lastErr = null;
  for (const model of models) {
    const t0 = Date.now();
    console.log(`[make-media] Generating poster hero.jpg with ${model}...`);
    try {
      const interaction = await ai.interactions.create({
        model,
        input: POSTER_PROMPT,
        response_format: {
          type: "image",
          mime_type: "image/jpeg",
          aspect_ratio: "16:9",
          image_size: "1K"
        },
        store: false
      });
      const img = extractImage(interaction);
      if (!img?.data) {
        throw new Error(`No image output from ${model}`);
      }
      const buf = Buffer.from(img.data, "base64");
      fs.writeFileSync(HERO_JPG, buf);
      console.log(
        `[make-media] Saved public/media/hero.jpg (${(buf.length / 1024).toFixed(1)} KB, ${img.mime_type || "image/jpeg"}) in ${Date.now() - t0}ms`
      );
      return buf;
    } catch (err) {
      lastErr = err;
      console.warn(`[make-media] Poster attempt (${model}) failed: ${safeErrorMessage(err)}`);
    }
  }
  throw lastErr || new Error("Poster generation failed");
}

async function generateHeroVideo(ai, { duration = "6s", resolution = "360p" } = {}) {
  const t0 = Date.now();
  const hasPoster = fs.existsSync(HERO_JPG);
  const input = hasPoster
    ? [
        {
          type: "image",
          mime_type: "image/jpeg",
          data: fs.readFileSync(HERO_JPG).toString("base64")
        },
        { type: "text", text: VIDEO_PROMPT }
      ]
    : VIDEO_PROMPT;

  console.log(
    `[make-media] Generating hero.mp4 with gemini-omni-1.2-flash (duration=${duration}, resolution=${resolution}, refPoster=${hasPoster})...`
  );

  const interaction = await ai.interactions.create({
    model: "gemini-omni-1.2-flash",
    input,
    response_format: {
      type: "video",
      aspect_ratio: "16:9",
      duration,
      resolution
    },
    store: false
  });

  const video = extractVideo(interaction);
  if (!video) {
    throw new Error("No video returned by gemini-omni-1.2-flash");
  }

  let buf = null;
  if (video.data) {
    buf = Buffer.from(video.data, "base64");
  } else if (video.uri) {
    const fileId = video.uri.match(/files\/([a-zA-Z0-9_-]+)/)?.[1];
    if (!fileId) throw new Error("Could not parse video file URI");
    const name = `files/${fileId}`;
    while (true) {
      const fInfo = await ai.files.get({ name });
      if (fInfo.state === "ACTIVE") break;
      if (fInfo.state === "FAILED") throw new Error("Omni video file processing failed");
      await new Promise(r => setTimeout(r, 3000));
    }
    await ai.files.download({ file: name, downloadPath: HERO_MP4 });
    buf = fs.readFileSync(HERO_MP4);
  }

  if (!buf || buf.length === 0) {
    throw new Error("Empty video buffer returned");
  }

  fs.writeFileSync(HERO_MP4, buf);
  const mb = (buf.length / (1024 * 1024)).toFixed(2);
  console.log(
    `[make-media] Saved public/media/hero.mp4 (${mb} MB, ${buf.length} bytes) in ${((Date.now() - t0) / 1000).toFixed(1)}s`
  );
  if (buf.length > MAX_VIDEO_BYTES) {
    console.warn(
      `[make-media] WARNING: hero.mp4 is ${mb} MB (> 3.00 MB target). Re-run with --resolution=360p --force to shrink.`
    );
  }
  return buf;
}

function buildWorldPrompt(world) {
  const centerRule = world.dark
    ? `- Keep the entire middle 70% a deep, calm, misty twilight tone (${world.palette.bg} to ${world.palette.surface}) with very low contrast so bright game tiles and sprites drawn on top pop cleanly.`
    : `- Keep the entire middle 70% very calm, airy, hazy, and low-contrast pale pastel (${world.palette.bg} to ${world.palette.surface}) so a game board drawn on top stays crisp and easy to read.`;
  const lightingRule = world.dark
    ? `- Muted twilight storybook gouache & watercolor palette harmonizing with background ${world.palette.bg}, surface ${world.palette.surface}, accent ${world.palette.accent}; gentle diffused glow, no harsh black outlines.`
    : `- Muted, low-saturation picture-book gouache & watercolor palette harmonizing with background ${world.palette.bg}, surface ${world.palette.surface}, accent ${world.palette.accent}; soft diffused morning light, no harsh black outlines.`;
  return [
    "Paint a soft, muted, low-contrast gouache and watercolor storybook background illustration in 16:9 widescreen for a children's 2D browser game.",
    `Environment: ${world.scene}.`,
    "Composition rules (strict):",
    centerRule,
    "- Place gentle painterly scenery only around the outer perimeter and corners, leaving the central play area completely open and uncluttered.",
    lightingRule,
    "- Strictly NO text, NO letters, NO numbers, NO logos, NO UI boxes, NO grid lines, NO borders, and NO characters in the center.",
    "- Kid-friendly, warm, peaceful, and charming."
  ].join("\n");
}

async function generateWorldBackdrops(ai, { force = false, onlyWorld = null } = {}) {
  fs.mkdirSync(WORLDS_DIR, { recursive: true });
  const targets = onlyWorld
    ? SHOWCASE_WORLDS.filter(w => w.id === onlyWorld)
    : SHOWCASE_WORLDS;
  const models = [
    { name: "gemini-3.1-flash-lite-image", size: "512" },
    { name: "gemini-nano-banana-2.1", size: "1K" }
  ];

  for (const world of targets) {
    const outPath = path.join(WORLDS_DIR, `${world.id}.jpg`);
    if (!force && fs.existsSync(outPath)) {
      console.log(`[make-media] public/media/worlds/${world.id}.jpg already exists (use --force to regenerate)`);
      continue;
    }
    let saved = false;
    for (const { name: model, size } of models) {
      const t0 = Date.now();
      console.log(`[make-media] Generating world backdrop ${world.id}.jpg with ${model} (${size})...`);
      try {
        const interaction = await ai.interactions.create({
          model,
          input: buildWorldPrompt(world),
          response_format: {
            type: "image",
            mime_type: "image/jpeg",
            aspect_ratio: "16:9",
            image_size: size
          },
          store: false
        });
        const img = extractImage(interaction);
        if (!img?.data) throw new Error(`No image output from ${model}`);
        const buf = Buffer.from(img.data, "base64");
        fs.writeFileSync(outPath, buf);
        console.log(
          `[make-media] Saved public/media/worlds/${world.id}.jpg (${(buf.length / 1024).toFixed(1)} KB, ${img.mime_type || "image/jpeg"}) in ${Date.now() - t0}ms`
        );
        saved = true;
        break;
      } catch (err) {
        console.warn(`[make-media] World ${world.id} (${model}) failed: ${safeErrorMessage(err)}`);
      }
    }
    if (!saved) {
      throw new Error(`Failed to generate world backdrop ${world.id}`);
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  const ai = getClient();

  if (args.worldsOnly) {
    await generateWorldBackdrops(ai, { force: args.force, onlyWorld: args.onlyWorld });
    return;
  }

  if (!args.videoOnly) {
    if (args.force || !fs.existsSync(HERO_JPG)) {
      await generatePoster(ai);
    } else {
      console.log("[make-media] public/media/hero.jpg already exists (use --force to regenerate)");
    }
  }

  if (!args.posterOnly) {
    if (args.force || !fs.existsSync(HERO_MP4)) {
      await generateHeroVideo(ai, {
        duration: args.duration,
        resolution: args.resolution
      });
    } else {
      console.log("[make-media] public/media/hero.mp4 already exists (use --force to regenerate)");
    }
  }
}

main().catch(err => {
  console.error(`[make-media] Failed: ${safeErrorMessage(err)}`);
  process.exit(1);
});
