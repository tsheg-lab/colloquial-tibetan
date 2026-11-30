// Page-load cost of the content script on a page with no Tibetan text, from a Chromium trace
// (EvaluateScript, v8.compile and v8.run events of content.js on the main thread).
//
//   node extension/test/perf.mjs [--launches 8] [--dist <folder>]
//
// "cold" = the first load in a fresh browser profile (no V8 code cache yet); "warm" = later
// reloads. Needs Playwright (see README, "End-to-end test"). Prints two lines; writes nothing.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const distArg = process.argv.indexOf("--dist");
const dist =
  distArg > 0
    ? process.argv[distArg + 1]
    : join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
if (!existsSync(join(dist, "content.js"))) {
  console.error("dist/ not found. Build first.");
  process.exit(2);
}
const arg = process.argv.indexOf("--launches");
const launches = arg > 0 ? Number(process.argv[arg + 1]) : 8;
const PORT = 9333;

const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Plain page</title></head>
<body><h1>An ordinary page</h1>${"<p>Some English text with no Tibetan in it at all.</p>".repeat(50)}</body></html>`;
const server = createServer((_, res) =>
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(html),
);
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const url = `http://127.0.0.1:${server.address().port}/`;

/** ms spent by content.js in one traced page load. */
async function traced(browser, page) {
  await browser.startTracing(page, { categories: ["devtools.timeline", "v8"] });
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(400);
  const events = JSON.parse((await browser.stopTracing()).toString("utf8")).traceEvents;
  const out = { evaluate: 0, compile: 0, run: 0 };
  for (const e of events) {
    if (e.ph !== "X" || typeof e.dur !== "number") continue;
    if (!String(e.args?.data?.url ?? e.args?.fileName ?? "").endsWith("/content.js")) continue;
    if (e.name === "EvaluateScript") out.evaluate += e.dur / 1000;
    else if (e.name === "v8.compile") out.compile += e.dur / 1000;
    else if (e.name === "v8.run") out.run += e.dur / 1000;
  }
  return out;
}

const cold = [];
const warm = [];
for (let i = 0; i < launches; i++) {
  const dir = mkdtempSync(join(tmpdir(), "ct-perf-"));
  const ctx = await chromium.launchPersistentContext(dir, {
    headless: true,
    channel: "chromium",
    args: [
      "--headless=new",
      `--disable-extensions-except=${dist}`,
      `--load-extension=${dist}`,
      "--no-sandbox",
      `--remote-debugging-port=${PORT}`,
    ],
  });
  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${PORT}`);
  const page = browser.contexts()[0].pages()[0] ?? (await browser.contexts()[0].newPage());
  await page.waitForTimeout(500);
  cold.push(await traced(browser, page));
  for (let j = 0; j < 3; j++) warm.push(await traced(browser, page));
  await browser.close().catch(() => {});
  await ctx.close().catch(() => {});
  rmSync(dir, { recursive: true, force: true });
}
server.close();

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const line = (name, rows) =>
  `${name.padEnd(5)} (${rows.length} loads, median): EvaluateScript ${median(rows.map((r) => r.evaluate)).toFixed(2)} ms` +
  ` = compile ${median(rows.map((r) => r.compile)).toFixed(2)} + run ${median(rows.map((r) => r.run)).toFixed(2)}`;
console.log(`content.js on a non-Tibetan page:\n${line("cold", cold)}\n${line("warm", warm)}`);
process.exit(0);
