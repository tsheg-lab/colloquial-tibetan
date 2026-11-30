// Generates public/icons/icon-{16,32,48,128}.png from an original SVG (no fonts, no third-party art):
// a rounded blue square with a white Tibetan-style headline bar, two letter-like strokes below it
// and a gold tsheg dot between them. Needs Playwright (see README, "End-to-end test").
// Run: node scripts/make-icons.mjs
import { createRequire } from "node:module";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const here = dirname(fileURLToPath(import.meta.url));
const outDir = join(here, "..", "public", "icons");

const SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128" width="128" height="128">
  <rect width="128" height="128" rx="28" fill="#1d4e89"/>
  <rect x="20" y="30" width="88" height="12" rx="6" fill="#ffffff"/>
  <rect x="30" y="42" width="14" height="52" rx="7" fill="#ffffff"/>
  <path d="M30 94 C30 74 70 74 70 94" fill="none" stroke="#ffffff" stroke-width="14" stroke-linecap="round"/>
  <circle cx="86" cy="76" r="9" fill="#f2b84b"/>
</svg>`;

mkdirSync(outDir, { recursive: true });
const browser = await chromium.launch();
try {
  for (const size of [16, 32, 48, 128]) {
    const page = await browser.newPage({ viewport: { width: size, height: size } });
    await page.setContent(
      `<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${SVG}`,
    );
    const png = await page.screenshot({
      omitBackground: true,
      clip: { x: 0, y: 0, width: size, height: size },
    });
    writeFileSync(join(outDir, `icon-${size}.png`), png);
    await page.close();
  }
} finally {
  await browser.close();
}
console.log("icons written to", outDir);
