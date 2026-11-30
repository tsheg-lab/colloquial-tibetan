/**
 * Merge annotator export files into the pronunciation lexicon.
 *
 *   pnpm lexicon:import <file...> [--dry-run] [--no-build] [--lexicon-dir <dir>]
 *
 * Each file is an export of the annotator (JSON or CSV, see docs/DATA-FORMAT.md). All files are
 * parsed and merged first; only if every file is valid is anything written. The lexicon files
 * (data/lexicon/<dialect>.jsonl, sorted by id) are then rewritten, `pnpm data:build` regenerates
 * core/src/generated/*.json and `pnpm annotator:release` rebuilds the committed
 * annotator/annotator.html (it bundles the lexicon, so CI's `pnpm annotator:check` would fail
 * otherwise). The files that changed are listed at the end. Exit code 1 for invalid files or
 * invalid merge results, or when one of the rebuild steps fails.
 *
 * Data honesty: entries become native-verified only as decided by `annotationsToLexicon`
 * (native_speaker true + reviewer handle + accent lhasa or lhasa-diaspora + right/corrected
 * verdict). See core/src/annotations.ts.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AnnotationError,
  annotationsToLexicon,
  escapeForDisplay,
  nativeClaimWarning,
  parseAnnotationFile,
  type ImportReport,
  type LexiconEntry,
  type SourceInfo,
} from "../core/src/index.js";
import { normalize } from "../core/src/default.js";
import { loadLexiconFile, loadSources } from "./build-data.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_LEXICON_DIR = join(root, "data/lexicon");
export const REPO_ROOT = root;

/** Largest annotation file the import reads; real exports are a few hundred kilobytes. */
export const MAX_FILE_BYTES = 20 * 1024 * 1024;

export interface ImportOptions {
  /** Directory with <dialect>.jsonl files. Default: data/lexicon. */
  lexiconDir?: string;
  /** Source registry. Default: data/sources.tsv. */
  sources?: SourceInfo[];
  /** Merge and report, but write nothing. */
  dryRun?: boolean;
}

export interface FileResult {
  file: string;
  ok: boolean;
  /** Parse error message when `ok` is false. */
  error?: string;
  dialect?: string;
  reviewer?: string;
  nativeSpeaker?: boolean;
  /** Declared accent id, "" if not given. */
  variety?: string;
  items?: number;
  report?: ImportReport;
}

export interface ImportResult {
  ok: boolean;
  files: FileResult[];
  /** Lexicon files written (empty on failure or dry run). */
  written: string[];
}

export function lexiconPath(dir: string, dialect: string): string {
  return join(dir, `${dialect}.jsonl`);
}

export function serializeLexicon(entries: readonly LexiconEntry[]): string {
  return entries.map((e) => JSON.stringify(e) + "\n").join("");
}

/** Merge export files into the lexicon files of `opts.lexiconDir`. Nothing is written on error. */
export function importAnnotationFiles(files: string[], opts: ImportOptions = {}): ImportResult {
  const dir = opts.lexiconDir ?? DEFAULT_LEXICON_DIR;
  const sources = opts.sources ?? loadSources();
  const lexicons = new Map<string, LexiconEntry[]>();
  const results: FileResult[] = [];
  let ok = true;

  for (const file of files) {
    let text: string;
    try {
      const size = statSync(file).size;
      if (size > MAX_FILE_BYTES) {
        results.push({
          file,
          ok: false,
          error: `file is too large (${size} bytes; the limit is ${MAX_FILE_BYTES})`,
        });
        ok = false;
        continue;
      }
      text = readFileSync(file, "utf8");
    } catch (e) {
      results.push({ file, ok: false, error: `cannot read file: ${(e as Error).message}` });
      ok = false;
      continue;
    }
    let parsed;
    try {
      parsed = parseAnnotationFile(text, { normalize });
    } catch (e) {
      const msg = e instanceof AnnotationError ? e.message : (e as Error).message;
      results.push({ file, ok: false, error: msg });
      ok = false;
      continue;
    }
    let current = lexicons.get(parsed.dialect);
    if (!current) {
      const path = lexiconPath(dir, parsed.dialect);
      current = existsSync(path) ? loadLexiconFile(path) : [];
    }
    const { entries, report } = annotationsToLexicon(parsed, current, { sources });
    lexicons.set(parsed.dialect, entries);
    if (report.issues.length) ok = false;
    results.push({
      file,
      ok: report.issues.length === 0,
      ...(report.issues.length
        ? { error: report.issues.map((i) => `[${i.id}] ${i.message}`).join("; ") }
        : {}),
      dialect: parsed.dialect,
      reviewer: parsed.reviewer,
      nativeSpeaker: parsed.native_speaker,
      variety: parsed.reviewer_variety,
      items: parsed.items.length,
      report,
    });
  }

  const written: string[] = [];
  if (ok && !opts.dryRun) {
    mkdirSync(dir, { recursive: true });
    for (const [dialect, entries] of lexicons) {
      const path = lexiconPath(dir, dialect);
      writeFileSync(path, serializeLexicon(entries));
      written.push(path);
    }
  }
  return { ok, files: results, written };
}

/** Print-safe text: values from a file may hold terminal escape sequences or bidi controls. */
const safe = (text: string): string => escapeForDisplay(text, 600);

export function formatReport(r: FileResult, dryRun = false): string {
  const name = basename(r.file);
  if (!r.report) return [`${name}: INVALID`, `  ${r.error}`].map(safe).join("\n");
  const rep = r.report;
  const who = `${r.reviewer || "(no reviewer)"}, native speaker: ${r.nativeSpeaker ? "yes" : "no"}, accent: ${r.variety || "not given"}`;
  const lines = [
    `${name}: ${r.items} items from ${who}`,
    `  added ${rep.added.length}, updated ${rep.updated.length}, unchanged ${rep.unchanged.length}, ` +
      `conflicts ${rep.conflicts.length}, skipped ${rep.skipped.length}; ` +
      `native-verified ${rep.verified}`,
  ];
  const claimed = r.nativeSpeaker === true && Boolean(r.reviewer);
  const claimWarning = claimed ? nativeClaimWarning(r.reviewer as string, r.variety ?? "") : "";
  if (claimed) {
    const added = rep.added.filter((x) => x.status === "native-verified").length;
    const upgraded = rep.updated.filter((x) => x.status === "native-verified").length;
    lines.push(
      "  " + "!".repeat(70),
      `  WARNING: ${claimWarning}`,
      `  ${rep.verified} ${rep.verified === 1 ? "entry" : "entries"} ${dryRun ? "would become" : "become"} native-verified ` +
        `(${added} added, ${upgraded} updated).`,
      "  " + "!".repeat(70),
    );
  }
  for (const w of rep.warnings) if (w !== claimWarning) lines.push(`  warning: ${w}`);
  for (const row of [...rep.added, ...rep.updated, ...rep.unchanged, ...rep.conflicts]) {
    if (row.warning) lines.push(`  warning ${row.word}: ${row.warning}`);
  }
  for (const c of rep.conflicts) lines.push(`  conflict ${c.word} [${c.id}]: ${c.message}`);
  for (const s of rep.skipped.filter((s) => s.message !== "verdict skip")) {
    lines.push(`  skipped ${s.word}: ${s.message}`);
  }
  if (r.error) lines.push(`  INVALID: ${r.error}`);
  return lines.map((l) => safe(l)).join("\n");
}

// ---------------------------------------------------------------------------------------------
// Rebuild of the files that depend on the lexicon
// ---------------------------------------------------------------------------------------------

/** Files that `pnpm data:build` and `pnpm annotator:release` write, relative to the root. */
function derivedFiles(rootDir: string): string[] {
  const generated = join(rootDir, "core/src/generated");
  const names = existsSync(generated)
    ? readdirSync(generated)
        .filter((f) => f.endsWith(".json"))
        .map((f) => join("core/src/generated", f))
    : [];
  return [...names, "annotator/annotator.html"].sort();
}

function snapshot(rootDir: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const f of derivedFiles(rootDir)) {
    const path = join(rootDir, f);
    out.set(
      f,
      existsSync(path) ? createHash("sha256").update(readFileSync(path)).digest("hex") : "",
    );
  }
  return out;
}

function lexiconSnapshot(dir: string): Map<string, string> {
  const out = new Map<string, string>();
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir).filter((n) => n.endsWith(".jsonl"))) {
    out.set(
      join(dir, f),
      createHash("sha256")
        .update(readFileSync(join(dir, f)))
        .digest("hex"),
    );
  }
  return out;
}

/** Runs `pnpm <args>` in `cwd`; returns the exit status. */
export type PnpmRunner = (args: string[], cwd: string) => number;

const runPnpm: PnpmRunner = (args, cwd) =>
  spawnSync("pnpm", args, { cwd, stdio: "inherit", shell: process.platform === "win32" }).status ??
  1;

export interface RebuildResult {
  ok: boolean;
  /** Derived files (relative to the root) that now differ from before the rebuild. */
  changed: string[];
  /** What to do by hand when `ok` is false. */
  instruction?: string;
}

/**
 * Regenerate everything that is derived from the lexicon: `pnpm data:build`, then
 * `pnpm annotator:release`. Stops at the first failure and says what to run by hand.
 */
export function rebuildDerivedFiles(
  rootDir: string = root,
  run: PnpmRunner = runPnpm,
): RebuildResult {
  const before = snapshot(rootDir);
  const steps: [string, string[]][] = [
    ["pnpm data:build", ["data:build"]],
    ["pnpm annotator:release", ["annotator:release"]],
  ];
  for (const [label, args] of steps) {
    if (run(args, rootDir) !== 0) {
      const after = snapshot(rootDir);
      return {
        ok: false,
        changed: [...after].filter(([f, h]) => before.get(f) !== h).map(([f]) => f),
        instruction:
          `${label} failed. The lexicon was written, but the generated files are out of date: ` +
          `fix the problem (is "pnpm install" done?), then run "pnpm data:build" and ` +
          `"pnpm annotator:release" by hand before committing.`,
      };
    }
  }
  const after = snapshot(rootDir);
  return {
    ok: true,
    changed: [...after].filter(([f, h]) => before.get(f) !== h).map(([f]) => f),
  };
}

function main(argv: string[]): number {
  const args = argv.slice(2);
  const files: string[] = [];
  let dryRun = false;
  let build = true;
  let lexiconDir: string | undefined;
  for (let i = 0; i < args.length; i++) {
    const a = args[i] as string;
    if (a === "--dry-run") dryRun = true;
    else if (a === "--no-build") build = false;
    else if (a === "--lexicon-dir") lexiconDir = resolve(args[++i] ?? "");
    else if (a.startsWith("--")) {
      console.error(`unknown option ${escapeForDisplay(a)}`);
      return 2;
    } else files.push(a);
  }
  if (files.length === 0) {
    console.error(
      "usage: pnpm lexicon:import <file...> [--dry-run] [--no-build] [--lexicon-dir <dir>]",
    );
    return 2;
  }
  const lexiconBefore = lexiconSnapshot(DEFAULT_LEXICON_DIR);
  const result = importAnnotationFiles(files, { dryRun, ...(lexiconDir ? { lexiconDir } : {}) });
  for (const f of result.files) console.log(formatReport(f, dryRun));
  if (!result.ok) {
    console.error("Import failed; nothing was written.");
    return 1;
  }
  if (dryRun) {
    console.log("Dry run; nothing was written.");
    return 0;
  }
  for (const w of result.written) console.log(`wrote ${w}`);
  if (!build && !lexiconDir) {
    console.log(
      'Not rebuilt (--no-build): run "pnpm data:build" and "pnpm annotator:release" before committing.',
    );
  }
  if (build && !lexiconDir) {
    const rebuilt = rebuildDerivedFiles();
    const lexiconAfter = lexiconSnapshot(DEFAULT_LEXICON_DIR);
    const changed = [
      ...[...lexiconAfter]
        .filter(([f, h]) => lexiconBefore.get(f) !== h)
        .map(([f]) => relative(root, f)),
      ...rebuilt.changed,
    ].sort();
    if (!rebuilt.ok) {
      console.error(rebuilt.instruction);
      if (rebuilt.changed.length) console.error(`Changed so far: ${rebuilt.changed.join(", ")}`);
      return 1;
    }
    console.log(
      changed.length
        ? `Files changed (commit all of them):\n${changed.map((f) => `  ${f}`).join("\n")}`
        : "No file changed.",
    );
    console.log(
      "Next: review `git diff`, then run `pnpm data:check && pnpm test && pnpm annotator:check`.",
    );
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(main(process.argv));
}
