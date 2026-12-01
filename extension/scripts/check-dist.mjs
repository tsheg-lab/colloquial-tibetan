// Sanity checks on dist/ after a build: the manifest is minimal, every referenced file exists,
// the content script is a classic script (no import/export), and no bundle can reach the network.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { gzipSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const problems = [];
const fail = (msg) => problems.push(msg);

const manifest = JSON.parse(readFileSync(join(dist, "manifest.json"), "utf8"));
const pkg = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));

if (manifest.manifest_version !== 3) fail("manifest_version must be 3");
if (manifest.version !== pkg.version)
  fail(`manifest version ${manifest.version} != package ${pkg.version}`);
if (JSON.stringify(manifest.permissions) !== '["storage"]')
  fail("permissions must be exactly [storage]");
for (const key of [
  "host_permissions",
  "optional_permissions",
  "optional_host_permissions",
  "background",
  "content_security_policy",
  "web_accessible_resources",
  "externally_connectable",
]) {
  if (key in manifest) fail(`manifest must not have ${key}`);
}
const cs = manifest.content_scripts ?? [];
if (cs.length !== 1) fail("expected exactly one content script entry");
for (const c of cs) {
  if (JSON.stringify(c.matches) !== '["<all_urls>"]')
    fail("content script matches must be <all_urls>");
  if (c.all_frames !== false) fail("all_frames must be false");
  if (c.run_at !== "document_idle") fail("run_at must be document_idle");
}

const files = [
  ...Object.values(manifest.icons ?? {}),
  ...Object.values(manifest.action?.default_icon ?? {}),
  manifest.action?.default_popup,
  ...cs.flatMap((c) => c.js ?? []),
].filter(Boolean);
for (const f of files)
  if (!existsSync(join(dist, f))) fail(`missing file referenced by manifest: ${f}`);

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const FORBIDDEN = [
  [/\bfetch\s*\(/, "fetch()"],
  [/XMLHttpRequest/, "XMLHttpRequest"],
  [/\bWebSocket\b/, "WebSocket"],
  [/\bsendBeacon\b/, "sendBeacon"],
  [/\beval\s*\(/, "eval()"],
  [/new Function\s*\(/, "new Function()"],
  [/\bimportScripts\b/, "importScripts"],
];
// The only web addresses that may appear in the bundles: the project's own repository link and
// the Dharma Treasure link (a plain <a href>, never fetched; see src/dharma.ts).
const ALLOWED_URLS = [
  "https://github.com/tsheg-lab/colloquial-tibetan",
  "https://dict.dharma-treasure.org/",
];
const code = walk(dist).filter((p) => /\.(js|html|css)$/.test(p));
for (const p of code) {
  const text = readFileSync(p, "utf8");
  for (const [re, name] of FORBIDDEN)
    if (re.test(text)) fail(`${p.slice(dist.length + 1)} uses ${name}`);
  if (!p.endsWith(".css")) {
    for (const m of text.matchAll(/https?:\/\/[^\s"'`)<>\\]+/g)) {
      if (!ALLOWED_URLS.some((u) => m[0].startsWith(u)))
        fail(
          `${p.slice(dist.length + 1)} contains an unexpected web address: ${m[0]} (the extension must not reach the network; add it to ALLOWED_URLS only if it is inert data, not a link or a request)`,
        );
    }
  }
  if (p.endsWith(".html")) {
    for (const m of text.matchAll(/(?:src|href)="(https?:)?\/\/[^"]+"/g)) {
      if (!m[0].includes("github.com/tsheg-lab/colloquial-tibetan"))
        fail(`${p} references a remote URL: ${m[0]}`);
    }
  }
}

const content = readFileSync(join(dist, "content.js"), "utf8");
if (
  /^\s*(import|export)\s/m.test(content) ||
  /\bimport\s*\(/.test(content) ||
  /import\.meta/.test(content)
) {
  fail("content.js must be a classic script (found import/export/import.meta)");
}

if (problems.length > 0) {
  console.error("dist check FAILED:\n - " + problems.join("\n - "));
  process.exit(1);
}
// Sizes in kB = 1000 bytes with two decimals, as Vite prints them. Vite counts characters, not
// bytes, so for a file with Tibetan text its number is smaller than the size on disk: show both.
const kB = (n) => `${(n / 1000).toFixed(2)} kB`;
const onDisk = Buffer.from(content, "utf8");
console.log(
  `dist check OK (${code.length} code files; content.js ${kB(content.length)} as Vite counts it, ` +
    `${kB(onDisk.length)} on disk, ${kB(gzipSync(onDisk).length)} gzipped)`,
);
