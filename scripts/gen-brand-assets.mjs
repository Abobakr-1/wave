// Generate the WAVE brand assets from the master artwork.
//
// Source of truth: the transparent PNG master. Everything under public/ is
// derived, so this script can be re-run whenever the artwork changes:
//
//   npm run brand:assets
//
// Outputs (public/):
//   logo.png        trimmed, transparent, wide — used in the site chrome
//   favicon.ico     16/32/48 navy tiles for browser tabs
//   icon-32.png     small navy tile
//   icon-192.png    PWA / Android home screen
//   icon-512.png    PWA / maskable
//   apple-icon.png  180x180 opaque navy for iOS
//   og-image.png    1200x630 social card
//   site.webmanifest app manifest referencing the tiles above

import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";

const SRC = process.env.WAVE_LOGO_SRC ??
  "D:/booka/AAST/AAST Semster 5/Graduation project/logo-transparent.png";
const OUT = path.join(process.cwd(), "public");

const NAVY = "#0a1225";
const CYAN = "#22d3ee";
const TILE_RADIUS = 0.23; // fraction of the tile side

if (!fs.existsSync(SRC)) {
  console.error(`Master artwork not found: ${SRC}`);
  console.error("Set WAVE_LOGO_SRC to the path of the transparent logo PNG.");
  process.exit(1);
}

// Trimming once keeps every derivative tight to the artwork, so the mark is
// centred without eyeballed padding values.
const master = await sharp(SRC).trim({ threshold: 1 }).png().toBuffer();
const masterMeta = await sharp(master).metadata();

/** Rounded navy tile with the mark centred at `inset` of the tile side. */
async function tile(size, inset = 0.84, rounded = true) {
  const inner = Math.max(1, Math.round(size * inset));
  const resized = await sharp(master)
    .resize(inner, inner, { fit: "inside" })
    .png()
    .toBuffer();
  const { width, height } = await sharp(resized).metadata();

  const radius = rounded ? (size * TILE_RADIUS).toFixed(2) : "0";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}">
      <rect width="${size}" height="${size}" rx="${radius}" fill="${NAVY}"/>
    </svg>`;

  return sharp(Buffer.from(svg))
    .composite([
      {
        input: resized,
        left: Math.round((size - width) / 2),
        top: Math.round((size - height) / 2),
      },
    ])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

/** Pack PNG buffers into a multi-resolution .ico (PNG-compressed entries). */
function buildIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(entries.length, 4);

  const directory = Buffer.alloc(16 * entries.length);
  let offset = header.length + directory.length;

  entries.forEach(({ size, data }, i) => {
    const at = i * 16;
    directory.writeUInt8(size >= 256 ? 0 : size, at + 0); // width
    directory.writeUInt8(size >= 256 ? 0 : size, at + 1); // height
    directory.writeUInt8(0, at + 2); // palette count
    directory.writeUInt8(0, at + 3); // reserved
    directory.writeUInt16LE(1, at + 4); // colour planes
    directory.writeUInt16LE(32, at + 6); // bits per pixel
    directory.writeUInt32LE(data.length, at + 8);
    directory.writeUInt32LE(offset, at + 12);
    offset += data.length;
  });

  return Buffer.concat([header, directory, ...entries.map((e) => e.data)]);
}

const written = [];
async function write(name, buffer) {
  const file = path.join(OUT, name);
  await fs.promises.writeFile(file, buffer);
  written.push([name, buffer.length]);
}

// --- Wordmark for the site chrome -------------------------------------------
// 1024px wide covers a 2x display at the largest on-page use (40px tall).
await write(
  "logo.png",
  await sharp(master)
    .resize({ width: 1024 })
    .png({ compressionLevel: 9, palette: true, quality: 92, effort: 10 })
    .toBuffer(),
);

// --- App icons ---------------------------------------------------------------
await write("icon-512.png", await tile(512));
await write("icon-192.png", await tile(192));
await write("icon-32.png", await tile(32));
// iOS applies its own mask, so the apple icon is a full-bleed opaque square.
await write("apple-icon.png", await tile(180, 0.78, false));

// --- Favicon -----------------------------------------------------------------
await write(
  "favicon.ico",
  buildIco([
    { size: 16, data: await tile(16, 0.86) },
    { size: 32, data: await tile(32, 0.86) },
    { size: 48, data: await tile(48, 0.86) },
  ]),
);

// --- Social card -------------------------------------------------------------
const ogMark = await sharp(master)
  .resize({ height: 300, fit: "inside" })
  .png()
  .toBuffer();
const { width: ogW } = await sharp(ogMark).metadata();

const ogSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630">
  <defs>
    <linearGradient id="glow" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${CYAN}" stop-opacity="0.20"/>
      <stop offset="100%" stop-color="${CYAN}" stop-opacity="0"/>
    </linearGradient>
  </defs>
  <rect width="1200" height="630" fill="${NAVY}"/>
  <circle cx="1010" cy="120" r="380" fill="url(#glow)"/>
  <text x="600" y="520" text-anchor="middle" font-family="Segoe UI, Segoe UI Variable, Arial, sans-serif"
        font-size="62" font-weight="600" fill="#ffffff" letter-spacing="1">WAVE</text>
  <text x="600" y="570" text-anchor="middle" font-family="Segoe UI, Segoe UI Variable, Arial, sans-serif"
        font-size="22" fill="#8ea3c8" letter-spacing="5">WORKPLACE ACTIVITY VISION &amp; EVALUATION</text>
</svg>`;

await write(
  "og-image.png",
  await sharp(Buffer.from(ogSvg))
    .composite([{ input: ogMark, left: Math.round((1200 - ogW) / 2), top: 90 }])
    .png({ compressionLevel: 9 })
    .toBuffer(),
);

// --- Manifest ----------------------------------------------------------------
await write(
  "site.webmanifest",
  Buffer.from(
    JSON.stringify(
      {
        name: "WAVE — Workplace Activity Vision & Evaluation",
        short_name: "WAVE",
        description:
          "Camera and sensor signals turned into clear workplace activity insight: presence detection, activity classification and operational analytics in one secure dashboard.",
        start_url: "/dashboard",
        scope: "/",
        display: "standalone",
        background_color: NAVY,
        theme_color: "#121c36",
        icons: [
          { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
          { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      null,
      2,
    ) + "\n",
  ),
);

console.log(`source: ${SRC}`);
console.log(`trimmed master: ${masterMeta.width}x${masterMeta.height}`);
for (const [name, size] of written) {
  console.log(`  ${name.padEnd(18)} ${size.toLocaleString().padStart(10)} bytes`);
}