import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const iconsDir = join(process.cwd(), "public", "icons");
mkdirSync(iconsDir, { recursive: true });

// SVG for standard icons
const standardSvg = `
<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" rx="112" fill="#0F1412"/>
  <circle cx="256" cy="256" r="180" fill="url(#paint0_linear)" fill-opacity="0.15"/>
  <circle cx="256" cy="256" r="140" stroke="url(#paint1_linear)" stroke-width="8" stroke-dasharray="16 8"/>
  
  <!-- Calendar Base -->
  <rect x="146" y="156" width="220" height="200" rx="32" fill="#1B221E" stroke="#007AFF" stroke-width="8"/>
  <path d="M146 216H366" stroke="#007AFF" stroke-width="6"/>
  
  <!-- Calendar Rings -->
  <rect x="196" y="132" width="16" height="40" rx="8" fill="#007AFF"/>
  <rect x="300" y="132" width="16" height="40" rx="8" fill="#007AFF"/>
  
  <!-- Aura Spark / Spend Glyph -->
  <circle cx="216" cy="276" r="14" fill="#30D158"/>
  <circle cx="296" cy="276" r="14" fill="#007AFF"/>
  <circle cx="256" cy="316" r="14" fill="#BF5AF2"/>
  <circle cx="256" cy="276" r="10" fill="#FF9F0A"/>
  
  <defs>
    <linearGradient id="paint0_linear" x1="76" y1="76" x2="436" y2="436" gradientUnits="userSpaceOnUse">
      <stop stop-color="#007AFF"/>
      <stop offset="0.5" stop-color="#30D158"/>
      <stop offset="1" stop-color="#BF5AF2"/>
    </linearGradient>
    <linearGradient id="paint1_linear" x1="116" y1="116" x2="396" y2="396" gradientUnits="userSpaceOnUse">
      <stop stop-color="#007AFF"/>
      <stop offset="1" stop-color="#30D158"/>
    </linearGradient>
  </defs>
</svg>
`;

// SVG for maskable icons (full bleed with safe zone padding)
const maskableSvg = `
<svg width="512" height="512" viewBox="0 0 512 512" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect width="512" height="512" fill="#0F1412"/>
  <circle cx="256" cy="256" r="150" fill="url(#paint0_linear)" fill-opacity="0.15"/>
  <circle cx="256" cy="256" r="120" stroke="url(#paint1_linear)" stroke-width="6" stroke-dasharray="14 7"/>
  
  <!-- Calendar Base in safe zone -->
  <rect x="166" y="176" width="180" height="160" rx="26" fill="#1B221E" stroke="#007AFF" stroke-width="7"/>
  <path d="M166 226H346" stroke="#007AFF" stroke-width="5"/>
  
  <!-- Calendar Rings -->
  <rect x="206" y="156" width="14" height="32" rx="7" fill="#007AFF"/>
  <rect x="292" y="156" width="14" height="32" rx="7" fill="#007AFF"/>
  
  <!-- Aura Spark / Spend Glyph -->
  <circle cx="224" cy="274" r="11" fill="#30D158"/>
  <circle cx="288" cy="274" r="11" fill="#007AFF"/>
  <circle cx="256" cy="306" r="11" fill="#BF5AF2"/>
  <circle cx="256" cy="274" r="8" fill="#FF9F0A"/>
  
  <defs>
    <linearGradient id="paint0_linear" x1="106" y1="106" x2="406" y2="406" gradientUnits="userSpaceOnUse">
      <stop stop-color="#007AFF"/>
      <stop offset="0.5" stop-color="#30D158"/>
      <stop offset="1" stop-color="#BF5AF2"/>
    </linearGradient>
    <linearGradient id="paint1_linear" x1="136" y1="136" x2="376" y2="376" gradientUnits="userSpaceOnUse">
      <stop stop-color="#007AFF"/>
      <stop offset="1" stop-color="#30D158"/>
    </linearGradient>
  </defs>
</svg>
`;

writeFileSync(join(iconsDir, "icon.svg"), standardSvg.trim());

async function generate() {
  const stdBuf = Buffer.from(standardSvg);
  const maskBuf = Buffer.from(maskableSvg);

  await sharp(stdBuf).resize(512, 512).png().toFile(join(iconsDir, "icon-512.png"));
  await sharp(stdBuf).resize(192, 192).png().toFile(join(iconsDir, "icon-192.png"));
  await sharp(stdBuf).resize(180, 180).png().toFile(join(iconsDir, "apple-touch-icon.png"));

  await sharp(maskBuf).resize(512, 512).png().toFile(join(iconsDir, "icon-maskable-512.png"));
  await sharp(maskBuf).resize(192, 192).png().toFile(join(iconsDir, "icon-maskable-192.png"));

  console.log("Icons generated successfully in public/icons/");
}

generate().catch(console.error);
