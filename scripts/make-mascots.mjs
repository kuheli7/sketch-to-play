import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { chromium } from "playwright-core";
import { safeErrorMessage } from "../lib/gemini.js";

// Enforce AI Studio API key only (never Vertex AI) per AGENTS.md
delete process.env.GOOGLE_GENAI_USE_VERTEXAI;
delete process.env.GOOGLE_GENAI_USE_ENTERPRISE;
delete process.env.GOOGLE_CLOUD_PROJECT;

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const REF_MASCOT = path.join(ROOT, "docs", "design", "mascot-laptop.png");
const OUT_DIR = path.join(ROOT, "public", "img");

const POSES = [
  {
    name: "cheering",
    desc: "jumping happily and cheering in celebration with both front paws raised high in the air, joyful sparkling curved happy eyes, wide happy cat smile, lilac fairy wings fluttering out, and two small golden four-point stars floating near its paws"
  },
  {
    name: "thinking",
    desc: "standing full-body in a cute thoughtful thinking pose (complete body down to tiny rounded feet, NOT cropped at the bottom), head gently tilted to one side, one paw resting on its chin while thinking of a clever game idea, curious cute eyes looking slightly upward, lilac fairy wings visible, and one small golden sparkle near the top right"
  },
  {
    name: "waving",
    desc: "standing cheerfully and waving hello with one raised paw toward the viewer, warm welcoming cat smile, bright dark-purple oval eyes, rosy pink cheeks, lilac fairy wings behind its back, and one small golden four-point sparkle floating beside it"
  },
  {
    name: "sad",
    desc: "standing full-body (complete body down to tiny rounded feet, NOT cropped at the bottom) in a super adorable sad-but-cute retry pose, ears slightly drooping outward, big shiny pleading puppy-cat eyes, tiny wobbly cat frown, front paws held gently together in front of its tummy, lilac fairy wings drooping softly behind its back, still sweet and encouraging for kids"
  },
  {
    name: "pencil",
    desc: "standing full-body (complete body down to tiny rounded feet, NOT cropped at the bottom) happily hugging and holding a chunky purple-and-gold drawing pencil in both paws ready to sketch a game, enthusiastic bright smile, rosy pink cheeks, lilac fairy wings on its back, and tiny golden sparkle lines near the pencil tip"
  }
];

function parseArgs(argv) {
  const args = { force: false, only: null };
  for (const raw of argv) {
    if (raw === "--force") args.force = true;
    else if (raw.startsWith("--only=")) args.only = raw.split("=")[1] || null;
  }
  return args;
}

function getClient() {
  const apiKey = (process.env.GEMINI_API_KEY || "").trim();
  if (!apiKey) throw new Error("GEMINI_API_KEY is not set in environment.");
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

function buildPosePrompt(poseDesc) {
  return [
    "Create a cute kawaii 2D flat vector sticker illustration of the EXACT SAME fairy-cat mascot character from the reference image.",
    "Character consistency (strict): keep the exact same cream-white round kitty head and body, pink inner ears, rosy pink cheek blushes, dark-purple oval eyes, tiny ':3' cat mouth, two whiskers on the cheek, lilac-pink fairy wings on the back, and thick smooth deep-purple (#361A6D) closed outlines around every single shape.",
    `Pose & expression: Draw this exact fairy-cat mascot ${poseDesc}.`,
    "Do NOT include the laptop or desk from the reference image.",
    "Composition & background (strict):",
    "- Centered complete full-body sticker from ears to tiny rounded feet (NEVER cut off at the bottom edge) with generous white margin on all four sides.",
    "- Completely flat, uniform, pure solid #FFFFFF white background with NO floor shadow, NO gradient, NO checkerboard, NO border box, and NO background shapes.",
    "- Every exterior contour of the mascot (including the bottom of its body and paws) and any prop must have a clean closed thick deep-purple outline so it separates cleanly from the pure white background.",
    "- Strictly NO text, NO letters, NO numbers, NO watermarks."
  ].join("\n");
}

async function generateRawPose(ai, refBase64, pose) {
  const models = ["gemini-nano-banana-2.1", "gemini-3.1-flash-lite-image"];
  let lastErr = null;
  for (const model of models) {
    const t0 = Date.now();
    console.log(`[make-mascots] Generating mascot-${pose.name} with ${model}...`);
    try {
      const interaction = await ai.interactions.create({
        model,
        input: [
          { type: "image", mime_type: "image/png", data: refBase64 },
          { type: "text", text: buildPosePrompt(pose.desc) }
        ],
        response_format: {
          type: "image",
          mime_type: "image/jpeg",
          aspect_ratio: "1:1",
          image_size: "1K"
        },
        store: false
      });
      const img = extractImage(interaction);
      if (!img?.data) throw new Error(`No image returned by ${model}`);
      console.log(`[make-mascots] Generated mascot-${pose.name} in ${Date.now() - t0}ms`);
      return `data:${img.mime_type || "image/png"};base64,${img.data}`;
    } catch (err) {
      lastErr = err;
      console.warn(`[make-mascots] Attempt (${model}) failed: ${safeErrorMessage(err)}`);
    }
  }
  throw lastErr || new Error(`Failed to generate mascot-${pose.name}`);
}

/**
 * Flood-fills connected near-white exterior pixels from image edges to transparent,
 * softens 1px edge halos against the white background, trims empty space, and scales
 * down cleanly to <= 384px PNG so files are small and crisp on any background.
 */
async function cutoutAndShrink(page, rawDataUrl, maxDim = 384) {
  return await page.evaluate(
    async ({ src, maxDim }) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const w = img.naturalWidth;
      const h = img.naturalHeight;

      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d", { willReadFrequently: true });
      ctx.drawImage(img, 0, 0);

      const imgData = ctx.getImageData(0, 0, w, h);
      const d = imgData.data;

      // Sample corner color to confirm bright uniform background
      const isBgColor = idx => {
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const a = d[idx + 3];
        if (a < 10) return true;
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        // Pure neutral white background only (never touches warm cream #FFF8F0 fur)
        return minC >= 242 && maxC - minC <= 14;
      };

      const visited = new Uint8Array(w * h);
      const bgMask = new Uint8Array(w * h);
      const queue = new Int32Array(w * h);
      let head = 0;
      let tail = 0;

      const pushIfBg = (x, y) => {
        const pos = y * w + x;
        if (visited[pos]) return;
        if (isBgColor(pos * 4)) {
          visited[pos] = 1;
          bgMask[pos] = 1;
          queue[tail++] = pos;
        }
      };

      // Seed from all 4 edges
      for (let x = 0; x < w; x++) {
        pushIfBg(x, 0);
        pushIfBg(x, h - 1);
      }
      for (let y = 0; y < h; y++) {
        pushIfBg(0, y);
        pushIfBg(w - 1, y);
      }

      while (head < tail) {
        const pos = queue[head++];
        const x = pos % w;
        const y = (pos - x) / w;
        if (x > 0) pushIfBg(x - 1, y);
        if (x + 1 < w) pushIfBg(x + 1, y);
        if (y > 0) pushIfBg(x, y - 1);
        if (y + 1 < h) pushIfBg(x, y + 1);
      }

      // Clear background pixels
      for (let pos = 0; pos < w * h; pos++) {
        if (bgMask[pos]) {
          d[pos * 4 + 3] = 0;
        }
      }

      // Gentle 1px anti-alias fringe softening on pixels directly adjacent to removed bg
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const pos = y * w + x;
          if (bgMask[pos]) continue;
          const touchesBg =
            bgMask[pos - 1] || bgMask[pos + 1] || bgMask[pos - w] || bgMask[pos + w];
          if (!touchesBg) continue;
          const idx = pos * 4;
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          const lum = 0.299 * r + 0.587 * g + 0.114 * b;
          const sat = Math.max(r, g, b) - Math.min(r, g, b);
          // Only soften very pale white-blended anti-alias fringe outside the dark outline
          if (lum > 185 && sat < 38) {
            const factor = Math.max(0, Math.min(1, (240 - lum) / 70));
            d[idx + 3] = Math.round(d[idx + 3] * factor);
          }
        }
      }

      ctx.putImageData(imgData, 0, 0);

      // Find opaque bounding box
      let minX = w;
      let minY = h;
      let maxX = 0;
      let maxY = 0;
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if (d[(y * w + x) * 4 + 3] > 20) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (maxX <= minX || maxY <= minY) {
        minX = 0;
        minY = 0;
        maxX = w - 1;
        maxY = h - 1;
      }

      const pad = 12;
      const sx = Math.max(0, minX - pad);
      const sy = Math.max(0, minY - pad);
      const sw = Math.min(w - sx, maxX - minX + 1 + pad * 2);
      const sh = Math.min(h - sy, maxY - minY + 1 + pad * 2);

      const scale = Math.min(1, maxDim / Math.max(sw, sh));
      const ow = Math.max(64, Math.round(sw * scale));
      const oh = Math.max(64, Math.round(sh * scale));

      const out = document.createElement("canvas");
      out.width = ow;
      out.height = oh;
      const octx = out.getContext("2d");
      octx.imageSmoothingEnabled = true;
      octx.imageSmoothingQuality = "high";
      octx.drawImage(c, sx, sy, sw, sh, 0, 0, ow, oh);
      return {
        dataUrl: out.toDataURL("image/png"),
        width: ow,
        height: oh
      };
    },
    { src: rawDataUrl, maxDim }
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (!fs.existsSync(REF_MASCOT)) {
    throw new Error(`Reference mascot not found at ${REF_MASCOT}`);
  }
  fs.mkdirSync(OUT_DIR, { recursive: true });

  const refBase64 = fs.readFileSync(REF_MASCOT).toString("base64");
  const ai = getClient();
  const targets = args.only ? POSES.filter(p => p.name === args.only) : POSES;

  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage();
    for (const pose of targets) {
      const outPath = path.join(OUT_DIR, `mascot-${pose.name}.png`);
      if (!args.force && fs.existsSync(outPath)) {
        console.log(`[make-mascots] public/img/mascot-${pose.name}.png already exists (use --force)`);
        continue;
      }
      const rawDataUrl = await generateRawPose(ai, refBase64, pose);
      const processed = await cutoutAndShrink(page, rawDataUrl, 384);
      const buf = Buffer.from(processed.dataUrl.split(",")[1], "base64");
      fs.writeFileSync(outPath, buf);
      console.log(
        `[make-mascots] Saved public/img/mascot-${pose.name}.png (${(buf.length / 1024).toFixed(1)} KB, ${processed.width}x${processed.height})`
      );
    }
  } finally {
    await browser.close();
  }
}

main().catch(err => {
  console.error(`[make-mascots] Failed: ${safeErrorMessage(err)}`);
  process.exit(1);
});
