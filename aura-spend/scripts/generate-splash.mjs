import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

/**
 * P1-11 — PWA launch polish (F14 · I20).
 *
 * Generates static iOS launch splashes + manifest screenshots from the
 * existing `public/icons/icon.svg` (no new dependency — sharp is already
 * used by `scripts/generate-icons.mjs`).
 *
 * - `public/splash/splash-<W>x<H>.png`: Frost Light canvas (#F2F2F7, the
 *   manifest background_color per P0-10) with the app icon centred. Wired
 *   via `appleWebApp.startupImage` in `src/app/layout.tsx` and precached
 *   in `src/app/sw.ts` (I20: splash images precached).
 * - `public/screenshots/`: branded manifest screenshots (narrow + wide).
 *   These are launch placeholders — icon + wordmark on the app canvas, NOT
 *   real UI captures. Replace with real captures when available; the
 *   manifest `label` says so honestly.
 *
 * Re-run: `node scripts/generate-splash.mjs` (committed PNGs are the
 * build input; `output: export` serves `public/` verbatim offline).
 */

const ROOT = process.cwd();
const splashDir = join(ROOT, "public", "splash");
const shotsDir = join(ROOT, "public", "screenshots");
mkdirSync(splashDir, { recursive: true });
mkdirSync(shotsDir, { recursive: true });

const CANVAS = "#F2F2F7";
const iconSvg = readFileSync(join(ROOT, "public", "icons", "icon.svg"), "utf8");

/** iOS portrait startup sizes (device px). */
const SPLASHES = [
  { w: 1290, h: 2796 }, // iPhone 15/14 Pro Max (430x932 @3x)
  { w: 1179, h: 2556 }, // iPhone 15/15 Pro/14 Pro (393x852 @3x)
  { w: 1170, h: 2532 }, // iPhone 14/13/12 Pro (390x844 @3x)
  { w: 1125, h: 2436 }, // iPhone X/XS/11 Pro (375x812 @3x)
  { w: 1242, h: 2688 }, // iPhone 11 Pro Max/XS Max (414x896 @3x)
  { w: 828, h: 1792 }, // iPhone 11/XR (414x896 @2x)
  { w: 2048, h: 2732 }, // iPad Pro 12.9 (1024x1366 @2x)
  { w: 1668, h: 2388 }, // iPhone Pro 11/Air (834x1194 @2x)
];

/** Render the app icon SVG crisply at `px` square. */
async function renderIcon(px) {
  const density = Math.ceil((px / 512) * 72);
  return sharp(Buffer.from(iconSvg), { density }).resize(px, px).png().toBuffer();
}

async function generateSplash({ w, h }) {
  const iconPx = Math.round(Math.min(w, h) * 0.26);
  const icon = await renderIcon(iconPx);
  const out = join(splashDir, `splash-${w}x${h}.png`);
  await sharp({
    create: { width: w, height: h, channels: 3, background: CANVAS },
  })
    .composite([
      { input: icon, left: Math.round((w - iconPx) / 2), top: Math.round((h - iconPx) / 2) },
    ])
    .png()
    .toFile(out);
  console.log(`splash ${w}x${h}`);
}

/**
 * Branded placeholder screenshot: canvas + centred icon + wordmark.
 * `titlePx`/`subPx` scale with the canvas so narrow and wide share one path.
 */
async function generateScreenshot({ file, w, h, titlePx, subPx }) {
  const iconPx = Math.round(Math.min(w, h) * 0.22);
  const ix = Math.round((w - iconPx) / 2);
  // Icon sits slightly above centre; wordmark + tagline below it.
  const iy = Math.round(h / 2 - iconPx / 2 - titlePx);
  const nestedIcon = iconSvg.replace(
    "<svg ",
    `<svg x="${ix}" y="${iy}" width="${iconPx}" height="${iconPx}" `,
  );
  // Strip the fixed width/height the source file carries so the nested
  // <svg> honours the x/y/width/height above (viewBox still scales it).
  const sizedIcon = nestedIcon
    .replace('width="512" height="512"', "")
    .replace('width="512"', "");
  const titleY = iy + iconPx + Math.round(titlePx * 1.4);
  const subY = titleY + Math.round(subPx * 1.8);
  const svg =
    `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" xmlns="http://www.w3.org/2000/svg">` +
    `<rect width="${w}" height="${h}" fill="${CANVAS}"/>` +
    sizedIcon +
    `<text x="${w / 2}" y="${titleY}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="${titlePx}" font-weight="600" fill="#1B221E">AuraSpend</text>` +
    `<text x="${w / 2}" y="${subY}" text-anchor="middle" font-family="system-ui, -apple-system, sans-serif" font-size="${subPx}" fill="#6C6C70">Calendar-centric expenses · 100% offline</text>` +
    `</svg>`;
  await sharp(Buffer.from(svg)).png().toFile(join(shotsDir, file));
  console.log(`screenshot ${file}`);
}

async function generate() {
  for (const size of SPLASHES) await generateSplash(size);
  await generateScreenshot({
    file: "screenshot-narrow.png",
    w: 750,
    h: 1334,
    titlePx: 64,
    subPx: 28,
  });
  await generateScreenshot({
    file: "screenshot-wide.png",
    w: 1280,
    h: 800,
    titlePx: 72,
    subPx: 30,
  });
  console.log("Splash + screenshots generated in public/splash/ public/screenshots/");
}

generate().catch((err) => {
  console.error(err);
  process.exit(1);
});
