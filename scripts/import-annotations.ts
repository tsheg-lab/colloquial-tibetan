/**
 * Merge annotator export files into the pronunciation lexicon.
 *
 *   pnpm lexicon:import <file...> [--dry-run] [--no-build] [--lexicon-dir <dir>]
 *
 * Each file is an export of the annotator (JSON or CSV, see docs/DATA-FORMAT.md). All files are
 * parsed and merged first; only if every file is valid is anything written. The lexicon files
 * (data/lexicon/<dialect>.jsonl, sorted by id) are then rewritten and `pnpm data:build`
 * regenerates core/src/generated/*.json. Exit code 1 for invalid files or invalid merge results.
 *
 * Data honesty: entries become native-verified only as decided by `annotationsToLexicon`
 * (native_speaker true + reviewer handle + right/corrected verdict). See core/src/annotations.ts.
 */
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { basename, dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import {
  AnnotationError,
  annotationsToLexicon,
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

export function formatReport(r: FileResult, dryRun = false): string {
  const name = basename(r.file);
  if (!r.report) return `${name}: INVALID\n  ${r.error}`;
  const rep = r.report;
  const who = `${r.reviewer || "(no reviewer)"}, native speaker: ${r.nativeSpeaker ? "yes" : "no"}`;
  const lines = [
    `${name}: ${r.items} items from ${who}`,
    `  added ${rep.added.length}, updated ${rep.updated.length}, unchanged ${rep.unchanged.length}, ` +
      `conflicts ${rep.conflicts.length}, skipped ${rep.skipped.length}; ` +
      `native-verified ${rep.verified}`,
  ];
  const claimed = r.nativeSpeaker === true && Boolean(r.reviewer);
  const claimWarning = claimed ? nativeClaimWarning(r.reviewer as string) : "";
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
  for (const c of rep.conflicts) lines.push(`  conflict ${c.word} [${c.id}]: ${c.message}`);
  for (const s of rep.skipped.filter((s) => s.message !== "verdict skip")) {
    lines.push(`  skipped ${s.word}: ${s.message}`);
  }
  if (r.error) lines.push(`  INVALID: ${r.error}`);
  return lines.join("\n");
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
      console.error(`unknown option ${a}`);
      return 2;
    } else files.push(a);
  }
  if (files.length === 0) {
    console.error(
      "usage: pnpm lexicon:import <file...> [--dry-run] [--no-build] [--lexicon-dir <dir>]",
    );
    return 2;
  }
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
  if (build && !lexiconDir) {
    const r = spawnSync("pnpm", ["data:build"], {
      cwd: root,
      stdio: "inherit",
      shell: process.platform === "win32",
    });
    if (r.status !== 0) return r.status ?? 1;
  }
  return 0;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  process.exit(main(process.argv));
}
