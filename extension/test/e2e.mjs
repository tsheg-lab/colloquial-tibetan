/* global chrome */
// End-to-end test: loads dist/ as an unpacked extension in Chromium and checks the behaviour on a
// local page and (if the network allows) on a real Tibetan page, with the network switched off.
//
//   pnpm --filter @colloquial-tibetan/extension build
//   node extension/test/e2e.mjs            # headless (--headless=new)
//   node extension/test/e2e.mjs --headed   # headed; use `xvfb-run -a node ...` on a server
//   node extension/test/e2e.mjs --no-real  # skip the real-page attempt
//   node extension/test/e2e.mjs --font <noto-serif-tibetan-tibetan-400-normal.woff2>
//                                          # screenshot with a real Tibetan font (test page only)
//   node extension/test/e2e.mjs --update-screenshot --font <file>
//                                          # also overwrite docs/images/extension.png
//
// The screenshot goes to a temp folder unless --update-screenshot is given, so a normal run never
// changes files in the repository.
//
// Needs Playwright with Chromium (`npx playwright install chromium`); it is not a repo dependency.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
let chromium;
try {
  ({ chromium } = require("playwright"));
} catch {
  console.error(
    "Playwright is not installed. Run: npm i -g playwright && npx playwright install chromium",
  );
  process.exit(2);
}

const here = dirname(fileURLToPath(import.meta.url));
const dist = join(here, "..", "dist");
const fixtures = join(here, "fixtures");
const repoShot = join(here, "..", "..", "docs", "images", "extension.png");
const headed = process.argv.includes("--headed");
const tryReal = !process.argv.includes("--no-real");
const updateShot = process.argv.includes("--update-screenshot");
const fontIdx = process.argv.indexOf("--font");
const fontFile = fontIdx > 0 ? process.argv[fontIdx + 1] : undefined;
if (updateShot && !(fontFile && existsSync(fontFile))) {
  console.error(
    "--update-screenshot needs --font <Noto Serif Tibetan .woff2>: without a Tibetan font the " +
      "screenshot would show fallback glyphs.",
  );
  process.exit(2);
}
const shotDir = mkdtempSync(join(tmpdir(), "ct-e2e-shot-"));
const shotPath = updateShot ? repoShot : join(shotDir, "extension.png");
const REAL_URL = "https://bo.wikipedia.org/wiki/" + encodeURIComponent("ལྷ་ས");

if (!existsSync(join(dist, "manifest.json"))) {
  console.error("dist/ not found. Run `pnpm --filter @colloquial-tibetan/extension build` first.");
  process.exit(2);
}

// -- the bundled lexicon ----------------------------------------------------------------------
// A merged contribution (`pnpm lexicon:import`) may add or correct a pronunciation, verify an
// entry or give it a gloss. This test therefore never hard-codes what the data says: it reads the
// bundled lexicon the extension was built from and expects exactly that, and for a word without an
// entry it expects the rule output (code, not data).
const bundledLexicon = JSON.parse(
  readFileSync(join(here, "..", "..", "core", "src", "generated", "lexicon.json"), "utf8"),
);
const lexEntry = (word) => bundledLexicon.find((e) => e.word === word);
/** THL the card must show for `word`: its lexicon entry if there is one, else the rule output. */
const thlOf = (word, byRules) => lexEntry(word)?.pronunciation.thl ?? byRules;
/** Review label the card must show for `word`. */
const reviewOf = (word) =>
  lexEntry(word)?.status === "native-verified"
    ? "native-verified"
    : "machine-generated, not reviewed";
/** Does every word of `words` have a non-empty gloss in the lexicon itself? */
const allGlossedInLexicon = (words) =>
  words.every((w) => (lexEntry(w)?.gloss_en ?? "").trim() !== "");

/** The URL the Dharma Treasure link must have for `word` (see src/dharma.ts; the owner's example). */
const dtUrl = (word) =>
  `https://dict.dharma-treasure.org/entry/23/${encodeURIComponent(word)}/${encodeURIComponent(word)}`;
const DT_HOST = "dict.dharma-treasure.org";
/** The bundled Chinese gloss of a word (lexicon entry first, then a variant-table row), or "". */
const bundledVariants = JSON.parse(
  readFileSync(join(here, "..", "..", "core", "src", "generated", "variants.json"), "utf8"),
);
const glossZhOf = (word) =>
  (lexEntry(word)?.gloss_zh ?? "").trim() ||
  (bundledVariants.find((v) => v.standard === word && (v.gloss_zh ?? "").trim() !== "")?.gloss_zh ??
    "");

let failures = 0;
function check(name, ok, detail = "") {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok || !detail ? "" : `\n      ${detail}`}`);
  if (!ok) failures++;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// -- local server ------------------------------------------------------------------------------
const server = createServer((req, res) => {
  const name = (req.url ?? "/").split("?")[0].replace(/^\/+/, "") || "sample-page.html";
  const file = join(fixtures, name.replace(/\.\./g, ""));
  if (!existsSync(file)) {
    res.writeHead(404).end("not found");
    return;
  }
  res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(readFileSync(file));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}`;

// -- browser -----------------------------------------------------------------------------------
const userDataDir = mkdtempSync(join(tmpdir(), "ct-e2e-"));
const proxy = process.env.HTTPS_PROXY || process.env.https_proxy;
const context = await chromium.launchPersistentContext(userDataDir, {
  permissions: ["clipboard-read", "clipboard-write"],
  headless: !headed,
  channel: headed ? undefined : "chromium",
  args: [
    ...(headed ? [] : ["--headless=new"]),
    `--disable-extensions-except=${dist}`,
    `--load-extension=${dist}`,
    "--no-sandbox",
  ],
  viewport: { width: 900, height: 700 },
  deviceScaleFactor: 2,
  ...(proxy ? { proxy: { server: proxy, bypass: "127.0.0.1,localhost" } } : {}),
});

// Every request the browser makes, in the whole context (pages, popup, extension). The Dharma Treasure
// site is answered by a stub here, so the test never reaches the real site: what matters is that
// the extension makes no request to it by itself, and that the link navigates there only on a click.
const allRequests = [];
context.on("request", (r) =>
  allRequests.push({ url: r.url(), nav: r.isNavigationRequest(), type: r.resourceType() }),
);
const dtHits = [];
await context.route(`https://${DT_HOST}/**`, (route) => {
  dtHits.push(route.request().url());
  return route.fulfill({
    status: 200,
    contentType: "text/html; charset=utf-8",
    body: "<!doctype html><title>stub</title><p>stub of the external site</p>",
  });
});
const isLocalUrl = (u) => /^(http:\/\/127\.0\.0\.1|chrome-extension:|data:|blob:|about:)/.test(u);

/** Text, class names and attributes of the popover. It has a closed shadow root, so ask CDP. */
async function popoverState(page) {
  const cdp = await context.newCDPSession(page);
  try {
    const { root } = await cdp.send("DOM.getDocument", { depth: -1, pierce: true });
    const find = (n) => {
      if (n.nodeName === "COLLOQUIAL-TIBETAN-POPOVER") return n;
      for (const c of [
        ...(n.children ?? []),
        ...(n.shadowRoots ?? []),
        ...(n.contentDocument ? [n.contentDocument] : []),
      ]) {
        const f = find(c);
        if (f) return f;
      }
      return null;
    };
    const host = find(root);
    if (!host)
      return {
        open: false,
        text: "",
        classes: new Set(),
        dialog: null,
        mode: null,
        nodeId: null,
        links: [],
      };
    const text = [];
    const classes = new Set();
    let dialog = null;
    let popNode = null;
    const anchorNodes = [];
    const walk = (n) => {
      if (n.nodeType === 3) text.push(n.nodeValue);
      if (n.nodeName === "A") anchorNodes.push(n);
      const a = n.attributes ?? [];
      for (let i = 0; i < a.length; i += 2) {
        if (a[i] === "class") a[i + 1].split(/\s+/).forEach((c) => classes.add(c));
        if (a[i] === "role" && a[i + 1] === "dialog") {
          dialog = { label: a[a.indexOf("aria-label") + 1] ?? "" };
          popNode = n;
        }
      }
      for (const c of [...(n.shadowRoots ?? []), ...(n.children ?? [])]) walk(c);
    };
    for (const sr of host.shadowRoots ?? []) walk(sr);
    let box = null;
    if (popNode) {
      try {
        const { model } = await cdp.send("DOM.getBoxModel", { nodeId: popNode.nodeId });
        const xs = model.border.filter((_, i) => i % 2 === 0);
        const ys = model.border.filter((_, i) => i % 2 === 1);
        box = {
          x: Math.min(...xs),
          y: Math.min(...ys),
          width: Math.max(...xs) - Math.min(...xs),
          height: Math.max(...ys) - Math.min(...ys),
        };
      } catch {
        // not laid out
      }
    }
    const links = [];
    for (const n of anchorNodes) {
      const attrs = {};
      for (let i = 0; i < (n.attributes ?? []).length; i += 2)
        attrs[n.attributes[i]] = n.attributes[i + 1];
      let center = null;
      try {
        const { model } = await cdp.send("DOM.getBoxModel", { nodeId: n.nodeId });
        const xs = model.border.filter((_, i) => i % 2 === 0);
        const ys = model.border.filter((_, i) => i % 2 === 1);
        center = {
          x: (Math.min(...xs) + Math.max(...xs)) / 2,
          y: (Math.min(...ys) + Math.max(...ys)) / 2,
        };
      } catch {
        // not laid out
      }
      links.push({ ...attrs, center });
    }
    const mode = (host.shadowRoots ?? [])[0]?.shadowRootType ?? null;
    return {
      links,
      open: popNode !== null,
      text: text.join(" ").replace(/\s+/g, " "),
      classes,
      dialog,
      mode,
      box,
    };
  } finally {
    await cdp.detach().catch(() => {});
  }
}

async function waitPopover(page, pred = () => true, ms = 3000) {
  const end = Date.now() + ms;
  let s;
  while (Date.now() < end) {
    s = await popoverState(page);
    if (s.open && pred(s)) return s;
    await sleep(100);
  }
  return s ?? (await popoverState(page));
}

/**
 * Ctrl+A, then wait until the keyboard-opened card has focus. (A plain wait for "a popover is
 * open" can be satisfied by a leftover mouse-opened one while the keyboard one is still coming,
 * which then shows up later and gets in the way of the next step.)
 */
async function selectAllAndWait(page, ms = 4000) {
  await page.keyboard.press("Control+A");
  const end = Date.now() + ms;
  let st;
  while (Date.now() < end) {
    st = await popoverState(page);
    const focused = await page.evaluate(
      () => document.activeElement?.localName === "colloquial-tibetan-popover",
    );
    st.focused = focused;
    if (st.open && st.box && focused) return st;
    await sleep(100);
  }
  return st ?? (await popoverState(page));
}

const VIEW = { width: 900, height: 700 };
/** True if the box (CSS px, viewport coordinates) lies completely inside the viewport. */
function inView(b, view = VIEW) {
  return (
    !!b &&
    b.x >= -0.5 &&
    b.y >= -0.5 &&
    b.x + b.width <= view.width + 0.5 &&
    b.y + b.height <= view.height + 0.5
  );
}
const boxStr = (st) => JSON.stringify(st?.box);

/** Viewport rect of the first occurrence of `str` inside the element with id `id`. */
function rectOf(page, id, str) {
  return page.evaluate(locateRange, [id, str]);
}

async function dragSelect(page, rect, clearAt = [870, 650]) {
  // Clear any old selection first: pressing on selected text would start a drag-and-drop instead.
  await page.mouse.click(clearAt[0], clearAt[1]);
  const y = rect.top + rect.height / 2;
  await page.mouse.move(rect.left + 1, y);
  await page.mouse.down();
  await page.mouse.move((rect.left + rect.right) / 2, y, { steps: 5 });
  await page.mouse.move(rect.right - 1, y, { steps: 5 });
  await page.mouse.up();
}

function locateRange([id, str]) {
  const el = document.getElementById(id);
  const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) {
    const i = n.data.indexOf(str);
    if (i < 0) continue;
    const r = document.createRange();
    r.setStart(n, i);
    r.setEnd(n, i + str.length);
    const b = r.getBoundingClientRect();
    return {
      left: b.left,
      right: b.right,
      top: b.top,
      bottom: b.bottom,
      width: b.width,
      height: b.height,
    };
  }
  return null;
}

try {
  // The extension has no background page, so we cannot ask for its id; the first test is that it works.
  const page = await context.newPage();
  const requests = [];
  page.on("request", (r) => requests.push(r.url()));
  await page.goto(`${base}/sample-page.html`, { waitUntil: "load" });
  await page.waitForTimeout(500); // document_idle injection
  await page.evaluate(() => window.scrollTo(0, 0));
  const loadedRequests = requests.length;

  // ---- offline from here on ----
  await context.setOffline(true);

  // 1. Selection: the phrase ཡོ་རེ (a variant spelling) inside a sentence.
  await page.evaluate(() => document.fonts.ready);
  const phrase = await rectOf(page, "phrase", "དཔེ་ཆ་ཡོ་རེ");
  check("fixture phrase is laid out", phrase !== null && phrase.width > 10);
  await dragSelect(page, phrase);
  let s = await waitPopover(page);
  check("selecting Tibetan shows the popover", s.open);
  check("popover is in a closed shadow root", s.mode === "closed", String(s.mode));
  check(
    "popover has role=dialog and an aria-label",
    s.dialog !== null && s.dialog.label.length > 5,
  );
  check("normalized spelling ཡོད་རེད is shown", s.text.includes("ཡོད་རེད"), s.text);
  check(
    "variant change has an auto badge",
    s.classes.has("ct-b-auto") && /\bauto\b/.test(s.text),
    s.text,
  );
  check(
    "THL pronunciation is shown (the lexicon entry's if there is one)",
    s.classes.has("ct-thl") && s.text.includes(thlOf("ཡོད་རེད", "yöre")),
    s.text,
  );
  check("tone chips are shown", s.classes.has("ct-chip-H") || s.classes.has("ct-chip-L"));
  check(
    "each word carries its review label (machine-generated unless its lexicon entry is verified)",
    s.text.includes(reviewOf("དཔེ་ཆ")) && s.text.includes(reviewOf("ཡོད་རེད")),
    s.text,
  );
  // Only a gloss from the variant table is a draft; a lexicon gloss carries the entry's status.
  check(
    "gloss is labelled by where it comes from",
    lexEntry("ཡོད་རེད")?.gloss_en
      ? s.text.includes("gloss (native-verified)") || s.text.includes("draft gloss (unreviewed)")
      : s.text.includes("draft gloss (unreviewed)") && s.text.includes("there is"),
    s.text,
  );
  check("footer licence line", s.text.includes("Data CC BY-SA 4.0 · colloquial-tibetan"));
  {
    const dt = s.links.filter((l) => /\bct-dt-link\b/.test(l.class ?? ""));
    const want = dtUrl("ཡོད་རེད");
    const one = dt.find((l) => l.href === want);
    check(
      "each word has a Dharma Treasure link (href = the site's result URL for the word)",
      dt.length === 2 && one !== undefined,
      JSON.stringify(dt.map((l) => l.href)),
    );
    check(
      "the link opens a new tab with rel=noopener noreferrer",
      one?.target === "_blank" &&
        /noopener/.test(one?.rel ?? "") &&
        /noreferrer/.test(one?.rel ?? ""),
      JSON.stringify(one),
    );
    check(
      "the link says what it is, and the card says it is an external site, not copied, not affiliated",
      s.text.includes("Dharma Treasure ↗") &&
        /external website/.test(s.text) &&
        /does not copy or show its content/.test(s.text) &&
        /not affiliated/.test(s.text) &&
        /only when you click it/.test(s.text),
      s.text,
    );
    check(
      "no request to the Dharma Treasure site was made by showing the popover",
      dtHits.length === 0 && !allRequests.some((r) => r.url.includes(DT_HOST)),
      dtHits.join(", "),
    );
  }
  check("popover is inside the viewport", inView(s.box), boxStr(s));

  // 2. Esc dismisses.
  await page.keyboard.press("Escape");
  await sleep(150);
  check("Esc closes the popover", !(await popoverState(page)).open);

  // 3. Click outside dismisses; scroll dismisses.
  await dragSelect(page, phrase);
  s = await waitPopover(page);
  check("popover opens again", s.open);
  await page.mouse.click(850, 400);
  await sleep(200);
  check("click outside closes the popover", !(await popoverState(page)).open);
  // A short selection near the top (a small card, placed below it).
  const demoWord = await rectOf(page, "demo", "དཔེ་ཆ");
  await dragSelect(page, demoWord);
  s = await waitPopover(page);
  const y0 = s.box?.y ?? 0;
  // (Playwright's synthetic wheel does not scroll the page in headless Chromium; scrollBy fires the same scroll event.)
  await page.evaluate(() => window.scrollBy(0, 20));
  await sleep(400);
  s = await waitPopover(page);
  check(
    "a small scroll keeps the popover open and it follows the selected text",
    s.open && inView(s.box) && Math.abs((s.box?.y ?? 0) - (y0 - 20)) <= 3,
    `${boxStr(s)}, expected y about ${y0 - 20}`,
  );
  await page.evaluate(() => window.scrollBy(0, 1500));
  await sleep(500);
  check("scrolling the selection out of view closes the popover", !(await popoverState(page)).open);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(200);

  // 4. Hover with Alt shows one word; hover without Alt does not.
  const word = await rectOf(page, "word", "ཡོ་རེད");
  const cx = (word.left + word.right) / 2;
  const cy = (word.top + word.bottom) / 2;
  await page.mouse.move(20, 20);
  await page.mouse.move(cx - 3, cy);
  await page.mouse.move(cx, cy, { steps: 3 });
  await sleep(500);
  check("hover without Alt does nothing", !(await popoverState(page)).open);
  await page.keyboard.down("Alt");
  await page.mouse.move(cx + 1, cy);
  s = await waitPopover(page);
  await page.keyboard.up("Alt");
  check(
    "hover with Alt shows the word",
    s.open && s.text.includes("ཡོད་རེད") && s.text.includes(thlOf("ཡོད་རེད", "yöre")),
    s.text,
  );
  check("hover shows only the word under the pointer", !s.text.includes("དཔེ་ཆ"), s.text);
  await page.keyboard.press("Escape");
  await sleep(150);

  // 5. Form fields are ignored (selection and hover).
  const ta = await page.locator("#ta").boundingBox();
  await page.locator("#ta").selectText();
  await page.mouse.click(ta.x + 5, ta.y + ta.height - 3); // collapse
  await page.locator("#ta").selectText();
  await page.mouse.move(ta.x + 40, ta.y + 12);
  await page.mouse.up();
  await sleep(300);
  check("selection inside a textarea is ignored", !(await popoverState(page)).open);
  await page.keyboard.down("Alt");
  await page.mouse.move(ta.x + 20, ta.y + 14);
  await page.mouse.move(ta.x + 22, ta.y + 14);
  await sleep(500);
  await page.keyboard.up("Alt");
  check("hover inside a textarea is ignored", !(await popoverState(page)).open);
  await page.mouse.click(850, 400);

  // 6. English-only selection does nothing.
  const eng = await rectOf(page, "intro", "This page is a test fixture");
  await dragSelect(page, eng);
  await sleep(400);
  check("English-only selection shows nothing", !(await popoverState(page)).open);
  await page.mouse.click(850, 400);

  // 7. Mixed text selection: popover for the Tibetan part only; check a longer phrase.
  const mixed = await rectOf(page, "p3", "ཆུ་བོ་དང་ཆོས་ཀྱི་སྐད་ཆ");
  await dragSelect(page, mixed);
  s = await waitPopover(page);
  check(
    "selection with several words lists each word",
    s.open &&
      s.text.includes(thlOf("ཆུ་བོ", "chuwo")) &&
      s.text.includes(thlOf("ཆོས", "chö")) &&
      s.text.includes(thlOf("སྐད་ཆ", "kecha")),
    s.text,
  );
  check(
    "words without bundled data say so (no invented meaning)",
    s.text.includes("No open dictionary entry yet") ||
      allGlossedInLexicon(["ཆུ་བོ", "དང", "ཆོས", "ཀྱི", "སྐད་ཆ"]),
    s.text,
  );
  await page.keyboard.press("Escape");
  await page.mouse.click(850, 400);

  // 7b. Placement: the card is always completely inside the viewport (900x700), however big the
  // selection is and wherever it ends.
  const scrollTo = (y) => page.evaluate((v) => window.scrollTo(0, v), y);
  const selectionEndBelowFold = () =>
    page.evaluate(
      (h) =>
        window.getSelection().rangeCount
          ? window.getSelection().getRangeAt(0).getBoundingClientRect().bottom > h
          : false,
      VIEW.height,
    );
  await page.evaluate(() => {
    const el = document.getElementById("long");
    window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 330);
  });
  const lp = await page.evaluate(() => {
    const r = document.getElementById("long").getBoundingClientRect();
    return { left: r.left, top: r.top, bottom: r.bottom };
  });
  check(
    "fixture: the long paragraph runs far below the fold",
    lp.bottom > VIEW.height + 400,
    JSON.stringify(lp),
  );
  await page.mouse.click(870, 650);
  await page.mouse.click(lp.left + 120, lp.top + 60, { clickCount: 3 });
  s = await waitPopover(page);
  check("triple-click on a long paragraph selects past the fold", await selectionEndBelowFold());
  check(
    "triple-click on a long paragraph: the popover is inside the viewport",
    s.open && inView(s.box),
    boxStr(s),
  );
  check(
    "long selection says it shows only the first words",
    /Showing first \d+ words/.test(s.text),
    s.text.slice(0, 200),
  );
  await page.keyboard.press("Escape");
  await sleep(100);

  for (const [name, y] of [
    ["top of the page", 0],
    ["middle of a long page", 1100],
    ["bottom of the page", 99999],
  ]) {
    await scrollTo(y);
    await page.mouse.click(870, 300); // focus the page body, collapse selection
    s = await selectAllAndWait(page);
    check(
      `Ctrl+A at the ${name}: the popover is inside the viewport`,
      s.open && inView(s.box),
      `${boxStr(s)} open=${s.open} focused=${s.focused} ${s.text.slice(0, 60)}`,
    );
    await page.keyboard.press("Escape");
    await sleep(100);
  }
  await scrollTo(0);

  // Selections at each edge of the viewport (fixed-position phrases) and scrolled to the edges.
  await page.evaluate(() => {
    const spots = {
      tl: "top:0;left:0",
      tr: "top:0;right:0",
      bl: "bottom:0;left:0",
      br: "bottom:0;right:0",
      ml: "top:340px;left:0",
      mr: "top:340px;right:0",
    };
    for (const [k, pos] of Object.entries(spots)) {
      const d = document.createElement("div");
      d.id = `edge-${k}`;
      d.textContent = "ཡོ་རེ";
      d.style.cssText = `position:fixed;${pos};margin:0;padding:0;background:#fff;color:#000;font:18px/1.2 sans-serif;z-index:5`;
      document.body.append(d);
    }
  });
  for (const k of ["tl", "tr", "bl", "br", "ml", "mr"]) {
    const r = await rectOf(page, `edge-${k}`, "ཡོ་རེ");
    await dragSelect(page, r, [450, 300]);
    s = await waitPopover(page);
    check(
      `selection at the ${k} corner/edge of the viewport: popover inside`,
      s.open && inView(s.box),
      `${boxStr(s)} rect ${JSON.stringify(r)}`,
    );
    await page.keyboard.press("Escape");
    await sleep(100);
  }
  await page.evaluate(() => document.querySelectorAll('[id^="edge-"]').forEach((e) => e.remove()));
  for (const [name, align] of [
    ["top", (r) => r.top - 2],
    ["bottom", (r) => r.bottom - (VIEW.height - 3)],
  ]) {
    await scrollTo(0);
    const r0 = await rectOf(page, "phrase", "དཔེ་ཆ་ཡོ་རེ");
    await page.evaluate((dy) => window.scrollBy(0, dy), align(r0));
    await sleep(150);
    const r1 = await rectOf(page, "phrase", "དཔེ་ཆ་ཡོ་རེ");
    await dragSelect(page, r1);
    s = await waitPopover(page);
    check(
      `selection scrolled to the ${name} edge: popover inside`,
      s.open && inView(s.box),
      `${boxStr(s)} rect ${JSON.stringify(r1)}`,
    );
    await page.keyboard.press("Escape");
    await sleep(100);
  }
  await scrollTo(0);

  // 7c. Focus: opened from the keyboard, the card takes focus, Tab reaches the close button, and
  // closing gives focus back. Opened with the mouse, focus stays where it was.
  const activeTag = () =>
    page.evaluate(() => document.activeElement?.id || document.activeElement?.tagName);
  await page.focus("#focus-link");
  await page.keyboard.press("Control+A");
  s = await waitPopover(page, (st) => /Machine-generated, not reviewed\./.test(st.text), 4000);
  check("keyboard selection (Ctrl+A) opens the popover", s.open);
  check(
    "... and moves focus to the card",
    (await activeTag()) === "COLLOQUIAL-TIBETAN-POPOVER",
    await activeTag(),
  );
  check(
    "... which is announced through a live region (summary text)",
    /Colloquial Tibetan: \d+ words?: .*Machine-generated, not reviewed\./.test(s.text),
    s.text.slice(0, 300),
  );
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter"); // the close button
  await sleep(200);
  check("Tab reaches the close button; Enter closes the popover", !(await popoverState(page)).open);
  check(
    "... and focus returns to the element that had it",
    (await activeTag()) === "focus-link",
    await activeTag(),
  );
  s = await selectAllAndWait(page);
  check("Ctrl+A again opens it", s.open);
  await page.keyboard.press("Escape");
  await sleep(150);
  check(
    "Esc closes it and focus returns to the link",
    !(await popoverState(page)).open && (await activeTag()) === "focus-link",
    await activeTag(),
  );
  await scrollTo(0);
  await dragSelect(page, phrase);
  s = await waitPopover(page, (st) => /Colloquial Tibetan: \d+ words?/.test(st.text));
  check(
    "mouse selection opens the popover without taking focus",
    s.open && (await activeTag()) !== "COLLOQUIAL-TIBETAN-POPOVER",
    await activeTag(),
  );
  check(
    "... and announces it too",
    /Colloquial Tibetan: \d+ words?/.test(s.text),
    s.text.slice(0, 200),
  );
  await page.keyboard.press("Escape");
  await sleep(100);

  // Shift+Arrow extends a selection; the popover opens, takes focus, and the selection can still grow.
  await scrollTo(0);
  await page.evaluate(() => {
    const t = document.getElementById("p1").firstChild;
    const r = document.createRange();
    r.setStart(t, 0);
    r.setEnd(t, 3); // Chrome only extends an existing selection with Shift+Arrow
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(r);
  });
  for (let i = 0; i < 8; i++) {
    await page.keyboard.press("Shift+ArrowRight");
    await sleep(40);
  }
  s = await waitPopover(page, () => true, 3000);
  check(
    "extending a selection with Shift+Arrow opens the popover",
    s.open && /Normalized spelling/.test(s.text),
    s.text.slice(0, 200),
  );
  const len1 = await page.evaluate(() => window.getSelection().toString().length);
  check(
    "... and the card has focus now",
    (await activeTag()) === "COLLOQUIAL-TIBETAN-POPOVER",
    await activeTag(),
  );
  // While the card has focus, arrow keys go to the card, so the selection is extended after Esc
  // (which closes the card and gives focus back to the page).
  await page.keyboard.press("Escape");
  await sleep(100);
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("Shift+ArrowRight");
    await sleep(40);
  }
  const len2 = await page.evaluate(() => window.getSelection().toString().length);
  check("after Esc, Shift+Arrow extends the selection again", len2 > len1, `${len1} -> ${len2}`);
  s = await waitPopover(page, (st) => /Normalized spelling/.test(st.text), 3000);
  check("... and the popover follows the longer selection", s.open, s.text.slice(0, 100));
  await page.keyboard.press("Escape");
  await page.mouse.click(870, 650);

  // 7d. Right-click on a selection does not reopen the popover.
  await dragSelect(page, phrase);
  await waitPopover(page);
  await page.keyboard.press("Escape");
  await sleep(100);
  const mid = { x: (phrase.left + phrase.right) / 2, y: (phrase.top + phrase.bottom) / 2 };
  await page.mouse.click(mid.x, mid.y, { button: "right" });
  await sleep(500);
  check(
    "right-clicking the selection does not reopen the popover",
    !(await popoverState(page)).open,
  );
  await page.mouse.click(870, 650);

  // 7e. Hover across split markup: `<b>ཡོ</b>་རེ` is one word; across a block boundary it is not.
  await page.keyboard.down("Alt");
  for (const [what, id, str] of [
    ["the <b> part", "split-b", "ཡོ"],
    ["the text node after the <b>", "split", "་རེ"],
  ]) {
    await page.evaluate((i) => document.getElementById(i).scrollIntoView({ block: "center" }), id);
    await sleep(100);
    const r = await rectOf(page, id, str);
    const cx2 = (r.left + r.right) / 2;
    const cy2 = (r.top + r.bottom) / 2;
    await page.mouse.move(20, 20);
    await page.mouse.move(cx2 - 1, cy2);
    await page.mouse.move(cx2, cy2);
    s = await waitPopover(page, (st) => /ཡོ/.test(st.text), 3000);
    check(
      `hover on ${what} of <b>ཡོ</b>་རེ shows the whole word (ཡོད་རེད and its pronunciation)`,
      s.open && s.text.includes("ཡོད་རེད") && s.text.includes(thlOf("ཡོད་རེད", "yöre")),
      s.text.slice(0, 300),
    );
    await page.keyboard.up("Alt");
    await page.keyboard.press("Escape");
    await sleep(150);
    await page.keyboard.down("Alt");
  }
  {
    await page.evaluate(() =>
      document.getElementById("blocks").scrollIntoView({ block: "center" }),
    );
    await sleep(100);
    const r = await rectOf(page, "blocks", "ཡོ");
    const cx2 = (r.left + r.right) / 2;
    const cy2 = (r.top + r.bottom) / 2;
    await page.mouse.move(20, 20);
    await page.mouse.move(cx2 - 1, cy2);
    await page.mouse.move(cx2, cy2);
    s = await waitPopover(page, () => true, 3000);
    check(
      "hover does not merge text across a block boundary (only ཡོ is shown)",
      s.open && !s.text.includes("ཡོད་རེད") && s.text.includes(thlOf("ཡོ", "yo")),
      `open=${s.open} rect=${JSON.stringify(r)} scrollY=${await page.evaluate(() => window.scrollY)} ${s.text.slice(0, 300)}`,
    );
  }
  await page.keyboard.up("Alt");
  await page.keyboard.press("Escape");
  await sleep(150);

  // 7f. A huge text node (158k characters): hover finds the right word in the middle of it.
  await page.evaluate(() => {
    const unit = "ཁོང་ཡོ་རེ། ཆུ་བོ་དང་ཆོས་ཀྱི་སྐད་ཆ་འདུག ";
    const pre = document.createElement("pre");
    pre.id = "huge";
    pre.style.cssText = "white-space:pre-wrap;width:600px;font-size:18px;margin:0 auto";
    pre.textContent = unit.repeat(Math.ceil(158000 / unit.length));
    document.body.append(pre);
  });
  const hugeInfo = await page.evaluate(() => {
    const pre = document.getElementById("huge");
    const node = pre.firstChild;
    const i = node.data.indexOf("ཆུ་བོ", Math.floor(node.length * 0.5));
    const r = document.createRange();
    r.setStart(node, i);
    r.setEnd(node, i + 5);
    window.scrollTo(0, r.getBoundingClientRect().top + window.scrollY - 350);
    return { length: node.length };
  });
  check(
    "fixture: a text node of at least 158,000 characters",
    hugeInfo.length >= 158000,
    String(hugeInfo.length),
  );
  const hugeRect = await page.evaluate(() => {
    const node = document.getElementById("huge").firstChild;
    const i = node.data.indexOf("ཆུ་བོ", Math.floor(node.length * 0.5));
    const r = document.createRange();
    r.setStart(node, i);
    r.setEnd(node, i + 5);
    const b = r.getClientRects()[0];
    return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
  });
  await page.keyboard.down("Alt");
  await page.mouse.move(20, 20);
  await page.mouse.move(
    (hugeRect.left + hugeRect.right) / 2 - 1,
    (hugeRect.top + hugeRect.bottom) / 2,
  );
  await page.mouse.move((hugeRect.left + hugeRect.right) / 2, (hugeRect.top + hugeRect.bottom) / 2);
  s = await waitPopover(page, () => true, 3000);
  await page.keyboard.up("Alt");
  check(
    "hover in the middle of a 158k-character text node shows the word ཆུ་བོ",
    s.open && s.text.includes(thlOf("ཆུ་བོ", "chuwo")) && inView(s.box),
    `open=${s.open} rect=${JSON.stringify(hugeRect)} box=${boxStr(s)} ${s.text.slice(0, 200)}`,
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => document.getElementById("huge").remove());
  await scrollTo(0);
  await sleep(150);

  // 7g. Select all, then copy: the clipboard holds the page's text, never the popover's.
  await scrollTo(0);
  await page.mouse.click(870, 650);
  s = await selectAllAndWait(page);
  check("Ctrl+A with the card open: popover is shown", s.open);
  const pageSelection = await page.evaluate(() => window.getSelection().toString());
  await page.keyboard.press("Control+C");
  await sleep(300);
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  // Chrome also copies the value of the fixture's <textarea>, which `getSelection().toString()` leaves out.
  const taValue = await page.evaluate(() => document.getElementById("ta").value);
  const squeeze = (t) => t.replace(/\s+/g, "");
  const expected = squeeze(pageSelection);
  const copied = squeeze(clip).replace(squeeze(taValue), "");
  check(
    "Ctrl+A, Ctrl+C copies the page text without the popover's text",
    clip.length > 100 &&
      !/Machine-generated, not reviewed|Normalized spelling|Data CC BY-SA|Colloquial Tibetan:/i.test(
        clip,
      ) &&
      copied === expected,
    `clipboard ${clip.length} chars, selection ${pageSelection.length} chars (${copied.length} vs ${expected.length} without whitespace); has card text: ${/not reviewed/i.test(clip)}`,
  );
  await page.keyboard.press("Escape");
  await page.mouse.click(870, 650);

  // 7h. Hostile page CSS must not push the card out of the viewport or hide it.
  await page.addStyleTag({
    content:
      "* { transform: translateZ(0) !important; filter: blur(0px) !important; will-change: transform !important; contain: paint !important }" +
      "html { filter: brightness(1) !important; perspective: 100px !important; transform: scale(1) !important }" +
      "colloquial-tibetan-popover { transform: translateY(5000px) !important; display: none !important; opacity: 0 !important }",
  });
  await scrollTo(0);
  const hostile = await rectOf(page, "phrase", "དཔེ་ཆ་ཡོ་རེ");
  await dragSelect(page, hostile);
  s = await waitPopover(page);
  check(
    "hostile page CSS (transform/filter/contain on * and html): the popover is inside the viewport",
    s.open && inView(s.box),
    boxStr(s),
  );
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    // remove the hostile style tag added above (the last <style> of the document)
    const styles = document.querySelectorAll("style");
    styles[styles.length - 1]?.remove();
  });
  await sleep(100);

  // 7i. A narrow viewport (a small window, or 200 to 250 % page zoom): the card fits.
  await page.setViewportSize({ width: 320, height: 560 });
  await sleep(200);
  await page.evaluate(() => document.getElementById("phrase").scrollIntoView({ block: "center" }));
  await sleep(100);
  const narrow = await rectOf(page, "phrase", "དཔེ་ཆ་ཡོ་རེ");
  await dragSelect(page, narrow, [300, 20]);
  s = await waitPopover(page);
  check(
    "320 px wide viewport: the card fits inside it with a margin",
    s.open && inView(s.box, { width: 320, height: 560 }) && s.box.width <= 320 - 16 + 0.5,
    boxStr(s),
  );
  await page.keyboard.press("Escape");
  await page.mouse.click(300, 20);
  await page.setViewportSize({ width: 900, height: 700 });
  await sleep(200);

  // 7j. Esc: the page's handlers only see it when the card did not use it.
  await page.evaluate(() => {
    window.__esc = 0;
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") window.__esc++;
    });
  });
  await scrollTo(0);
  await dragSelect(page, phrase);
  s = await waitPopover(page);
  await page.keyboard.press("Escape");
  await sleep(150);
  const escWithCard = await page.evaluate(() => window.__esc);
  check(
    "Esc that closes the card does not reach the page's handlers",
    s.open && !(await popoverState(page)).open && escWithCard === 0,
    `open=${s.open} page saw Esc ${escWithCard} times`,
  );
  await page.keyboard.press("Escape");
  await sleep(100);
  check(
    "Esc with no card open still reaches the page",
    (await page.evaluate(() => window.__esc)) === 1,
  );

  // 7k. The page removes the popover element: the next selection shows it again.
  await dragSelect(page, phrase);
  s = await waitPopover(page);
  await page.evaluate(() => document.querySelector("colloquial-tibetan-popover")?.remove());
  await sleep(100);
  check("the page removed the popover element", !(await popoverState(page)).open);
  await dragSelect(page, phrase);
  s = await waitPopover(page);
  check("... and the next selection attaches it again", s.open && inView(s.box), boxStr(s));
  await page.keyboard.press("Escape");
  await sleep(100);

  // 7l. Hover exactly on a tsheg between two words shows the word before it.
  await page.evaluate(() => {
    const d = document.createElement("div");
    d.id = "tsheg";
    d.textContent = "ཁོང་ཡོ་རེ";
    d.style.cssText =
      "position:fixed;top:300px;left:100px;margin:0;padding:0;background:#fff;color:#000;font:48px/1.5 sans-serif;z-index:5";
    document.body.append(d);
  });
  {
    const t = await page.evaluate(() => {
      const n = document.getElementById("tsheg").firstChild;
      const r = document.createRange();
      r.setStart(n, 3);
      r.setEnd(n, 4); // the tsheg after ཁོང
      const b = r.getBoundingClientRect();
      return { left: b.left, right: b.right, top: b.top, bottom: b.bottom };
    });
    const ty = (t.top + t.bottom) / 2;
    await page.keyboard.down("Alt");
    for (const [name, tx] of [
      ["left half", t.left + (t.right - t.left) * 0.25],
      ["right half", t.left + (t.right - t.left) * 0.75],
    ]) {
      await page.mouse.move(20, 20);
      await page.mouse.move(tx - 1, ty);
      await page.mouse.move(tx, ty);
      s = await waitPopover(page, () => true, 3000);
      check(
        `hover on the ${name} of the tsheg after ཁོང shows ཁོང, not the next word`,
        s.open && s.text.includes("ཁོང") && !s.text.includes("ཡོད་རེད"),
        `tsheg ${JSON.stringify(t)} ${s.text.slice(0, 200)}`,
      );
      await page.keyboard.up("Alt");
      await page.keyboard.press("Escape");
      await sleep(150);
      await page.keyboard.down("Alt");
    }
    await page.keyboard.up("Alt");
  }
  await page.evaluate(() => document.getElementById("tsheg")?.remove());
  await page.mouse.click(870, 650);

  check(
    "no network request was made after going offline",
    requests.length === loadedRequests,
    requests.slice(loadedRequests).join(", "),
  );

  // 8. Screenshot (retina) of the popover on a tidy test page. A Tibetan font (given with --font)
  // is injected into this page only, as a page-level @font-face: the popover is in the same
  // document, so its "Noto Serif Tibetan" font-family picks it up. The extension ships no font.
  {
    const shotPage = await context.newPage();
    await shotPage.setViewportSize({ width: 900, height: 860 });
    await context.setOffline(false); // only to load the local test page; back offline right after
    await shotPage.goto(`${base}/screenshot.html`, { waitUntil: "load" });
    await context.setOffline(true);
    if (fontFile && existsSync(fontFile)) {
      const b64 = readFileSync(fontFile).toString("base64");
      await shotPage.addStyleTag({
        content: `@font-face{font-family:"Noto Serif Tibetan";font-weight:400;font-style:normal;src:url(data:font/woff2;base64,${b64}) format("woff2");}`,
      });
    }
    await shotPage.evaluate(() => document.fonts.ready);
    const fontOk = await shotPage.evaluate(() =>
      document.fonts.check('24px "Noto Serif Tibetan"', "ཡོ"),
    );
    if (fontFile) check("screenshot page: the Tibetan font is loaded", fontOk);
    await shotPage.waitForTimeout(300);
    const shotRect = await rectOf(shotPage, "shot", "ཁྱེད་རང་ལ་དཔེ་ཆ་ཡོ་རེ།");
    await dragSelect(shotPage, shotRect, [880, 520]);
    s = await waitPopover(shotPage, (st) => st.text.includes("Data CC BY-SA"));
    await sleep(300);
    check(
      "screenshot page: popover opens inside the viewport",
      s.open && inView(s.box, { width: 900, height: 860 }),
      boxStr(s),
    );
    if (s.open && s.box) {
      const bottom = Math.min(860, s.box.y + s.box.height + 28);
      await shotPage.screenshot({
        path: shotPath,
        clip: { x: 60, y: 0, width: 780, height: bottom },
      });
      console.log(
        `INFO  screenshot saved: ${shotPath}${fontFile ? "" : " (no --font: fallback glyphs)"}`,
      );
    }
    await shotPage.close();
  }

  await page.bringToFront();
  await page.keyboard.press("Escape");

  // ---- toolbar popup and settings ---------------------------------------------------------
  // An unpacked extension's id is derived from the path of its folder.
  const { createHash } = await import("node:crypto");
  const { realpathSync } = await import("node:fs");
  const extId = [...createHash("sha256").update(realpathSync(dist)).digest("hex").slice(0, 32)]
    .map((c) => String.fromCharCode("a".charCodeAt(0) + parseInt(c, 16)))
    .join("");
  const pop = await context.newPage();
  await pop.goto(`chrome-extension://${extId}/popup.html`);
  check("popup opens", (await pop.title()) === "Colloquial Tibetan");
  check(
    "popup defaults: enabled, hover on, Alt",
    (await pop.locator("#enabled").isChecked()) &&
      (await pop.locator("#hover").isChecked()) &&
      (await pop.locator("#modifier").inputValue()) === "alt",
  );
  check(
    "popup offers Alt, Shift, Ctrl and no key for hover",
    JSON.stringify(
      await pop.locator("#modifier option").evaluateAll((os) => os.map((o) => o.value)),
    ) === JSON.stringify(["alt", "shift", "ctrl", "none"]),
  );
  await pop.locator("#try").fill("ཁོང་ཡོ་རེ");
  await pop
    .waitForFunction(
      (thl) => document.getElementById("out")?.textContent?.includes(thl),
      thlOf("ཡོད་རེད", "yöre"),
      { timeout: 3000 },
    )
    .catch(() => {});
  const out = (await pop.locator("#out").innerText()).replace(/\s+/g, " ");
  check(
    "popup text box shows normalized spelling, THL and honesty labels offline",
    out.includes("ཡོད་རེད") &&
      out.includes(thlOf("ཡོད་རེད", "yöre")) &&
      out.includes(reviewOf("ཡོད་རེད")),
    out,
  );
  check(
    "popup About mentions draft data and non-native maintainers",
    /not yet verified by native speakers/.test(
      await pop
        .locator("#about")
        .innerText()
        .catch(() => ""),
    ) ||
      (await pop.locator("#about").evaluate((e) => e.textContent)).includes(
        "not yet verified by native speakers",
      ),
  );

  // Setting "no key needed" reaches the content script of the open page without a reload.
  await pop.locator("#modifier").selectOption("none");
  await sleep(400);
  const stored = await pop.evaluate(() => chrome.storage.sync.get(null));
  check(
    "settings are saved in chrome.storage.sync",
    stored.hoverModifier === "none",
    JSON.stringify(stored),
  );
  await page.bringToFront();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.click(870, 650);
  const w2 = await rectOf(page, "word", "ཡོ་རེད");
  await page.mouse.move(20, 20);
  await page.mouse.move((w2.left + w2.right) / 2 - 2, (w2.top + w2.bottom) / 2, { steps: 3 });
  await page.mouse.move((w2.left + w2.right) / 2, (w2.top + w2.bottom) / 2);
  s = await waitPopover(page);
  check(
    "hover without Alt works after switching the modifier to none",
    s.open && s.text.includes(thlOf("ཡོད་རེད", "yöre")),
    s.text,
  );
  await page.keyboard.press("Escape");

  // Hover with Shift instead of Alt.
  await pop.locator("#modifier").selectOption("shift");
  await sleep(400);
  await page.bringToFront();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.click(870, 650);
  const w3 = await rectOf(page, "word", "ཡོ་རེད");
  const cx3 = (w3.left + w3.right) / 2;
  const cy3 = (w3.top + w3.bottom) / 2;
  await page.mouse.move(20, 20);
  await page.keyboard.down("Alt");
  await page.mouse.move(cx3 - 2, cy3, { steps: 3 });
  await page.mouse.move(cx3, cy3);
  await sleep(500);
  await page.keyboard.up("Alt");
  check("with the hover key set to Shift, Alt does nothing", !(await popoverState(page)).open);
  await page.mouse.move(20, 20);
  await page.keyboard.down("Shift");
  await page.mouse.move(cx3 - 2, cy3, { steps: 3 });
  await page.mouse.move(cx3, cy3);
  s = await waitPopover(page);
  await page.keyboard.up("Shift");
  check(
    "... and holding Shift shows the word",
    s.open && s.text.includes(thlOf("ཡོད་རེད", "yöre")),
    s.text.slice(0, 200),
  );
  await page.keyboard.press("Escape");
  await sleep(100);

  // Turning the extension off silences the page.
  await pop.locator("#enabled").uncheck();
  await sleep(400);
  await page.bringToFront();
  const phrase2 = await rectOf(page, "phrase", "དཔེ་ཆ་ཡོ་རེ");
  await dragSelect(page, phrase2);
  await sleep(500);
  check("disabled extension shows nothing", !(await popoverState(page)).open);
  await pop.locator("#enabled").check();
  await pop.locator("#modifier").selectOption("alt");

  // ---- the Dharma Treasure link and the meaning language ------------------------------------
  check(
    "popup defaults: language follows the browser (auto), Dharma Treasure link on",
    (await pop.locator("#language").inputValue()) === "auto" &&
      (await pop.locator("#dharma").isChecked()),
  );
  check(
    "popup offers auto, English and Chinese",
    JSON.stringify(
      await pop.locator("#language option").evaluateAll((os) => os.map((o) => o.value)),
    ) === JSON.stringify(["auto", "en", "zh"]),
  );
  check(
    "the browser here is English, so the page shows the English interface by default",
    (await page.evaluate(() => navigator.language)).startsWith("en") &&
      (await pop.evaluate(() => document.documentElement.lang)) === "en",
  );

  // Clicking the link is the only thing that reaches the site: one user-initiated navigation.
  await page.bringToFront();
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.mouse.click(870, 650);
  await dragSelect(page, phrase2);
  s = await waitPopover(page, (st) => st.links.some((l) => (l.class ?? "").includes("ct-dt-link")));
  // The first word's link: it is in the visible part of the (scrollable) card.
  const clickWord = "དཔེ་ཆ";
  const wantUrl = dtUrl(clickWord);
  const link = s.links.find((l) => l.href === wantUrl);
  check("the link to click is shown with a position", !!link?.center, JSON.stringify(s.links));
  const hitsBefore = dtHits.length;
  const requestsBefore = allRequests.length;
  const newTab = context.waitForEvent("page", { timeout: 8000 }).catch(() => null);
  if (link?.center) await page.mouse.click(link.center.x, link.center.y);
  const dtPage = await newTab;
  check("clicking the link opens a new tab", dtPage !== null);
  if (dtPage) {
    await dtPage.waitForLoadState("domcontentloaded").catch(() => {});
    check("... on the exact result URL for the word", dtPage.url() === wantUrl, dtPage.url());
    check(
      "... which is the only request to that site, made by the click",
      dtHits.length === hitsBefore + 1 && dtHits[hitsBefore] === wantUrl,
      dtHits.join(", "),
    );
    const outside = allRequests
      .slice(requestsBefore)
      .filter((r) => !isLocalUrl(r.url))
      .map((r) => `${r.type} ${r.url}`);
    check(
      "... and nothing else left the machine (no request except that navigation)",
      outside.length === 1 && outside[0] === `document ${wantUrl}`,
      outside.join(" | "),
    );
    await dtPage.close();
  }
  await page.bringToFront();
  s = await waitPopover(page, (st) => /Word copied to the clipboard/.test(st.text), 3000);
  check(
    "the click shows a small 'word copied' toast",
    /Word copied to the clipboard/.test(s.text),
    s.text,
  );
  const clipText = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
  check("... and the word is on the clipboard", clipText === clickWord, clipText);
  check(
    "no request to the Dharma Treasure site happened before the click",
    !allRequests.slice(0, requestsBefore).some((r) => r.url.includes(DT_HOST)),
  );
  await page.keyboard.press("Escape");
  await sleep(100);

  // Meaning language: Chinese (the setting reaches the open page without a reload).
  await pop.locator("#language").selectOption("zh");
  await sleep(500);
  const storedZh = await pop.evaluate(() => chrome.storage.sync.get(null));
  check(
    "the meaning language is saved in chrome.storage.sync",
    storedZh.meaningLang === "zh",
    JSON.stringify(storedZh),
  );
  check(
    "the popup switches to Chinese, with the AI-drafted note in About",
    (await pop.locator("#h-settings").innerText()) === "设置" &&
      (await pop.evaluate(() => document.documentElement.lang)) === "zh-Hans" &&
      (await pop.locator("#about").evaluate((e) => e.textContent)).includes(
        "中文界面文字和中文释义均由 AI 草拟",
      ),
  );
  await page.bringToFront();
  await page.mouse.click(870, 650);
  await dragSelect(page, phrase2);
  s = await waitPopover(page, (st) => /规范拼写/.test(st.text));
  const zhGloss = glossZhOf("ཡོད་རེད");
  check(
    "Chinese: interface and honesty labels are in Chinese",
    s.open &&
      s.text.includes("读音（拉萨话）与释义") &&
      s.text.includes("机器生成，未经审核") &&
      s.text.includes("草稿释义（未审核）") &&
      s.text.includes("在 Dharma Treasure 词典查看 ↗") &&
      s.dialog?.label.includes("拉萨口语藏语") &&
      !s.text.includes("Pronunciation (Lhasa)"),
    s.text,
  );
  check(
    "Chinese: the gloss changes to the bundled Chinese one, with no fallback label (the fallback itself is checked on a fixture below)",
    zhGloss !== "" && s.text.includes(zhGloss) && !s.text.includes("仅有英文"),
    s.text,
  );
  check(
    "Chinese: the link goes to the same result URL and the note says external, not copied",
    s.links.some((l) => l.href === wantUrl && l.target === "_blank") &&
      /外部网站/.test(s.text) &&
      /不复制、不显示其内容/.test(s.text) &&
      /没有任何关联/.test(s.text),
    s.text,
  );
  await page.keyboard.press("Escape");

  // Back to English: the gloss text is the English one again.
  await pop.locator("#language").selectOption("en");
  await sleep(500);
  await page.bringToFront();
  await page.mouse.click(870, 650);
  await dragSelect(page, phrase2);
  s = await waitPopover(page, (st) => /Normalized spelling/.test(st.text));
  check(
    "English: English interface, English gloss, no fallback label",
    s.open &&
      s.text.includes("Pronunciation (Lhasa) and meaning") &&
      s.text.includes("draft gloss (unreviewed)") &&
      !s.text.includes("仅有") &&
      !/规范拼写/.test(s.text),
    s.text,
  );
  await page.keyboard.press("Escape");

  // "Show Dharma Treasure link" off: no link and no note.
  await pop.locator("#dharma").uncheck();
  await sleep(500);
  await page.bringToFront();
  await page.mouse.click(870, 650);
  await dragSelect(page, phrase2);
  s = await waitPopover(page, (st) => /Normalized spelling/.test(st.text));
  check(
    "with the link switched off the popover has no link and no mention of the site",
    s.open && s.links.length === 0 && !/Dharma Treasure/.test(s.text),
    s.text,
  );
  await page.keyboard.press("Escape");
  await pop.locator("#dharma").check();
  await pop.locator("#language").selectOption("auto");
  await sleep(400);
  check(
    "the extension itself made no other request to the site (only the one click)",
    dtHits.length === hitsBefore + 1,
    dtHits.join(", "),
  );
  await pop.close();

  // ---- fixture data through the real render code ---------------------------------------------
  // The bundled data has a gloss in both languages for every word, so the language fallback and
  // the provenance labels cannot be seen on it. This bundles src/lookup.ts and src/render.ts (the
  // code the extension ships) with a small fixture instead of the bundled data, in a plain page.
  {
    const viteRequire = createRequire(require.resolve("vite"));
    const esbuild = viteRequire("esbuild");
    const stubData = {
      name: "stub-bundled-data",
      setup(b) {
        b.onResolve({ filter: /\/data$/ }, (a) =>
          a.importer.endsWith("lookup.ts") ? { path: "stub", namespace: "stub" } : undefined,
        );
        b.onLoad({ filter: /.*/, namespace: "stub" }, () => ({
          contents: "export function loadBundledData(){return {variants:[],lexicon:[],sources:[]}}",
          loader: "js",
        }));
      },
    };
    const srcDir = join(here, "..", "src").replace(/\\/g, "/");
    const built = await esbuild.build({
      stdin: {
        contents: `
          import { createLookupEngine } from "${srcDir}/lookup.ts";
          import { renderResult } from "${srcDir}/render.ts";
          window.__render = (data, text, lang) =>
            renderResult(document, createLookupEngine(data).lookup(text), { lang, dharmaLink: false })
              .innerText;`,
        resolveDir: join(here, ".."),
        loader: "ts",
      },
      bundle: true,
      write: false,
      format: "iife",
      platform: "browser",
      plugins: [stubData],
      logLevel: "silent",
    });
    const fx = await context.newPage();
    await fx.setContent("<!doctype html><meta charset=utf-8><body></body>");
    await fx.addScriptTag({ content: built.outputFiles[0].text });
    const src = [
      { id: "ct-draft", name: "draft", license: "CC-BY-SA-4.0", url: "", note: "" },
      { id: "ct-annotation", name: "annotation", license: "CC-BY-SA-4.0", url: "", note: "" },
    ];
    const vrow = (id, variant, standard, over) => ({
      id,
      variant,
      standard,
      dialect: "lhasa",
      kind: "auxiliary",
      gloss_en: "",
      gloss_zh: "",
      note: "",
      source: "ct-draft",
      license: "CC-BY-SA-4.0",
      status: "needs-native-review",
      ...over,
    });
    const data = {
      sources: src,
      variants: [
        vrow("v0001", "ཡོ་རེ", "ཡོད་རེད", { gloss_en: "there is (factual)" }),
        vrow("v0002", "དེ་རིང་ཡིན", "དེ་རིང", { gloss_zh: "今天" }),
      ],
      lexicon: [
        {
          id: "lhasa-000001",
          word: "རྡོ་རྗེ",
          dialect: "lhasa",
          pronunciation: { thl: "dorje", tones: ["L", "L"] },
          gloss_en: "vajra",
          gloss_zh: "金刚；金刚杵",
          gloss_source: "ct-draft",
          gloss_license: "CC-BY-SA-4.0",
          gloss_status: "needs-native-review",
          source: "ct-annotation",
          license: "CC-BY-SA-4.0",
          status: "native-verified",
          reviewer: "r",
          reviewed_at: "2026-01-01",
          reviewer_variety: "lhasa",
        },
      ],
    };
    const render = (text, lang) =>
      fx.evaluate(([d, x, l]) => window.__render(d, x, l), [data, text, lang]);
    const onlyEn = await render("ཡོད་རེད", "zh");
    check(
      "fixture: a word with only an English gloss, read in Chinese, shows it with the label 仅有英文",
      onlyEn.includes("there is (factual)") &&
        onlyEn.includes("仅有英文") &&
        !onlyEn.includes("仅有中文"),
      onlyEn,
    );
    const onlyZh = await render("དེ་རིང", "en");
    check(
      "fixture: a word with only a Chinese gloss, read in English, shows it with the label Chinese only",
      onlyZh.includes("今天") &&
        onlyZh.includes("Chinese only") &&
        !onlyZh.includes("English only"),
      onlyZh,
    );
    const own = await render("དེ་རིང", "zh");
    check(
      "fixture: the gloss in the reader's language has no fallback label",
      own.includes("今天") && !/仅有/.test(own),
      own,
    );
    for (const lang of ["en", "zh"]) {
      const text = await render("རྡོ་རྗེ", lang);
      const draft = lang === "en" ? "draft gloss (unreviewed)" : "草稿释义（未审核）";
      check(
        `fixture (${lang}): a verified pronunciation does not make the gloss verified: draft label, ct-draft source`,
        text.includes(draft) &&
          !/gloss \(native-verified\)|释义（母语者已验证）/.test(text) &&
          /ct-draft/.test(text) &&
          /native-verified|母语者已验证/.test(text),
        text,
      );
    }
    await fx.close();
  }

  // ---- optional: a real Tibetan page --------------------------------------------------------
  if (tryReal) {
    await context.setOffline(false);
    const real = await context.newPage();
    let loaded = false;
    try {
      await real.goto(REAL_URL, { waitUntil: "load", timeout: 20000 });
      loaded = (await real.title()).length > 0 && !/ERR_/.test(real.url());
    } catch (e) {
      console.log(
        `INFO  real page not reachable (${String(e.message).split("\n")[0]}); relying on the local page`,
      );
    }
    if (loaded) {
      await real.waitForTimeout(800);
      await context.setOffline(true);
      const target = await real.evaluate(() => {
        const re = /[ༀ-࿿]{2,}[་ༀ-࿿]*/;
        const w = document.createTreeWalker(
          document.getElementById("mw-content-text") ?? document.body,
          NodeFilter.SHOW_TEXT,
        );
        for (let n = w.nextNode(); n; n = w.nextNode()) {
          const m = re.exec(n.data);
          if (!m || m[0].length < 6) continue;
          const el = n.parentElement;
          if (!el || el.closest("script,style,input,textarea")) continue;
          const r = document.createRange();
          r.setStart(n, m.index);
          r.setEnd(n, m.index + m[0].length);
          el.scrollIntoView({ block: "center" });
          const b = r.getBoundingClientRect();
          if (b.width < 8 || b.height < 4) continue;
          return { left: b.left, right: b.right, top: b.top, height: b.height };
        }
        return null;
      });
      check("real page has Tibetan text", target !== null);
      if (target) {
        await real.waitForTimeout(300);
        const t2 = await real.evaluate(() => null);
        void t2;
        await dragSelect(real, target);
        const rs = await waitPopover(real);
        check(
          "offline selection works on the real page",
          rs.open && /Normalized spelling/.test(rs.text),
          rs.text,
        );
      }
    } else {
      console.log(`SKIP  real page ${REAL_URL}: could not be loaded here`);
    }
    await real.close();
  }
} catch (e) {
  console.error("E2E crashed:", e);
  failures++;
} finally {
  await context.close().catch(() => {});
  server.close();
  rmSync(userDataDir, { recursive: true, force: true });
  if (updateShot) rmSync(shotDir, { recursive: true, force: true });
}

console.log(failures === 0 ? "\nE2E OK" : `\nE2E FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
