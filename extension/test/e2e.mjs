/* global chrome */
// End-to-end test: loads dist/ as an unpacked extension in Chromium and checks the behaviour on a
// local page and (if the network allows) on a real Tibetan page, with the network switched off.
//
//   pnpm --filter @colloquial-tibetan/extension build
//   node extension/test/e2e.mjs            # headless (--headless=new)
//   node extension/test/e2e.mjs --headed   # headed; use `xvfb-run -a node ...` on a server
//   node extension/test/e2e.mjs --no-real  # skip the real-page attempt
//
// Needs Playwright with Chromium (`npx playwright install chromium`); it is not a repo dependency.
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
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
const shotPath = join(here, "..", "..", "docs", "images", "extension.png");
const headed = process.argv.includes("--headed");
const tryReal = !process.argv.includes("--no-real");
const REAL_URL = "https://bo.wikipedia.org/wiki/" + encodeURIComponent("ལྷ་ས");

if (!existsSync(join(dist, "manifest.json"))) {
  console.error("dist/ not found. Run `pnpm --filter @colloquial-tibetan/extension build` first.");
  process.exit(2);
}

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
      return { open: false, text: "", classes: new Set(), dialog: null, mode: null, nodeId: null };
    const text = [];
    const classes = new Set();
    let dialog = null;
    let popNode = null;
    const walk = (n) => {
      if (n.nodeType === 3) text.push(n.nodeValue);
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
    const mode = (host.shadowRoots ?? [])[0]?.shadowRootType ?? null;
    return {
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

/** Viewport rect of the first occurrence of `str` inside the element with id `id`. */
function rectOf(page, id, str) {
  return page.evaluate(locateRange, [id, str]);
}

async function dragSelect(page, rect) {
  // Clear any old selection first: pressing on selected text would start a drag-and-drop instead.
  await page.mouse.click(870, 650);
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
  check("THL pronunciation is shown", /dpe/.test(s.text) || /yö/.test(s.text), s.text);
  check("tone chips are shown", s.classes.has("ct-chip-H") || s.classes.has("ct-chip-L"));
  check(
    "'machine-generated, not reviewed' label",
    s.text.includes("machine-generated, not reviewed"),
  );
  check(
    "draft gloss is labelled unreviewed",
    s.text.includes("draft gloss (unreviewed)") && s.text.includes("there is"),
    s.text,
  );
  check("footer licence line", s.text.includes("Data CC BY-SA 4.0 · colloquial-tibetan"));
  check(
    "popover is inside the viewport",
    s.box !== null && s.box.x >= 0 && s.box.y >= 0 && s.box.x + s.box.width <= 900 + 1,
    JSON.stringify(s.box),
  );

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
  await dragSelect(page, phrase);
  await waitPopover(page);
  // (Playwright's synthetic wheel does not scroll the page in headless Chromium; scrollBy fires the same scroll event.)
  await page.evaluate(() => window.scrollBy(0, 300));
  await sleep(400);
  check("scrolling closes the popover", !(await popoverState(page)).open);
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(200);

  // 4. Hover with Alt shows one word; hover without Alt does not.
  const word = await rectOf(page, "word", "ཡིན་པ་རེ");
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
    s.open && s.text.includes("ཡིན་པ་རེད") && /yinpare/.test(s.text),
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
    s.open && /chuwo/.test(s.text) && /chö/.test(s.text) && /kecha/.test(s.text),
    s.text,
  );
  check(
    "words without bundled data say so (no invented meaning)",
    s.text.includes("No open dictionary entry yet"),
    s.text,
  );
  await page.keyboard.press("Escape");
  await page.mouse.click(850, 400);

  check(
    "no network request was made after going offline",
    requests.length === loadedRequests,
    requests.slice(loadedRequests).join(", "),
  );

  // 8. Screenshot (retina) of the popover on the sample page.
  await page.setViewportSize({ width: 900, height: 900 });
  await page.evaluate(() => window.scrollTo(0, 0));
  await sleep(200);
  const shotRect = await rectOf(page, "demo", "ཁྱེད་རང་ལ་དཔེ་ཆ་ཡོ་རེ།");
  await dragSelect(page, shotRect);
  s = await waitPopover(page, (st) => st.text.includes("Data CC BY-SA"));
  await sleep(200);
  if (s.open && s.box) {
    mkdirSync(dirname(shotPath), { recursive: true });
    const top = Math.max(0, Math.min(shotRect.top, s.box.y) - 24);
    const bottom = Math.min(900, Math.max(shotRect.bottom, s.box.y + s.box.height) + 24);
    await page.screenshot({
      path: shotPath,
      clip: { x: 60, y: top, width: 780, height: bottom - top },
    });
    console.log(`INFO  screenshot saved: ${shotPath}`);
  }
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
  await pop.locator("#try").fill("ཁོང་ཡོ་རེ");
  await pop
    .waitForFunction(() => document.getElementById("out")?.textContent?.includes("yöre"), null, {
      timeout: 3000,
    })
    .catch(() => {});
  const out = (await pop.locator("#out").innerText()).replace(/\s+/g, " ");
  check(
    "popup text box shows normalized spelling, THL and honesty labels offline",
    out.includes("ཡོད་རེད") &&
      out.includes("yöre") &&
      out.includes("machine-generated, not reviewed"),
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
  const w2 = await rectOf(page, "word", "ཡིན་པ་རེ");
  await page.mouse.move(20, 20);
  await page.mouse.move((w2.left + w2.right) / 2 - 2, (w2.top + w2.bottom) / 2, { steps: 3 });
  await page.mouse.move((w2.left + w2.right) / 2, (w2.top + w2.bottom) / 2);
  s = await waitPopover(page);
  check(
    "hover without Alt works after switching the modifier to none",
    s.open && s.text.includes("yinpare"),
    s.text,
  );
  await page.keyboard.press("Escape");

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
  await pop.close();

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
}

console.log(failures === 0 ? "\nE2E OK" : `\nE2E FAILED (${failures})`);
process.exit(failures === 0 ? 0 : 1);
