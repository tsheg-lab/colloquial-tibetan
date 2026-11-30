/**
 * Annotation export format of the pronunciation annotator, shared by the web app (export) and
 * the Node import script (`pnpm lexicon:import`). Documented in docs/DATA-FORMAT.md.
 *
 * - `toJson` / `toCsv` write an `AnnotationFile`.
 * - `parseAnnotationFile` reads JSON or CSV (auto-detected) and validates it, including the
 *   license and consent line.
 * - `annotationsToLexicon` merges a validated file into lexicon entries under the data honesty
 *   rules: only a native speaker with a reviewer handle can make an entry `native-verified`.
 *
 * No DOM or Node APIs are used here, so the module runs in the browser and in Node.
 */
import { normalizeUnicode } from "./normalize.js";
import { joinSyllables, splitSyllables } from "./syllables.js";
import { validateLexicon, type ValidationIssue } from "./validate.js";
import type { LexiconEntry, SourceInfo, Status, Tone } from "./types.js";

export const ANNOTATION_FORMAT = "colloquial-tibetan-annotations";
export const ANNOTATION_VERSION = 1;
export const ANNOTATION_LICENSE = "CC-BY-SA-4.0";
/** The exact consent line the annotator shows and every export carries. */
export const CONSENT_LINE = "My annotations are released under CC BY-SA 4.0.";
/** Id of the entry in data/sources.tsv for entries that come from annotator files. */
export const ANNOTATION_SOURCE = "ct-annotation";

export type Verdict = "right" | "wrong" | "skip";
export const VERDICTS: readonly Verdict[] = ["right", "wrong", "skip"] as const;

export interface AnnotationPronunciation {
  /** THL Simplified Phonetic Transcription written as one word. */
  thl: string;
  /** One H/L register tone per spoken syllable. */
  tones: Tone[];
}

export interface AnnotationItem {
  /** Standard spelling: NFC, syllables joined by tsheg, no trailing tsheg or shad. */
  word: string;
  /** The spelling the word came from, only if it differs from `word`. */
  input?: string;
  /** What the G2P proposed. */
  proposed: AnnotationPronunciation;
  verdict: Verdict;
  /** The reviewer's pronunciation; only with verdict "wrong" (and then not always). */
  corrected: AnnotationPronunciation | null;
  note: string;
  /** ISO 8601 timestamp of the review. */
  reviewed_at: string;
}

export interface AnnotationFile {
  format: typeof ANNOTATION_FORMAT;
  version: typeof ANNOTATION_VERSION;
  license: typeof ANNOTATION_LICENSE;
  consent: typeof CONSENT_LINE;
  dialect: string;
  /** Optional reviewer handle (for example a GitHub username); "" if none. */
  reviewer: string;
  native_speaker: boolean;
  /** ISO 8601 timestamp. */
  exported_at: string;
  /** For example "annotator 0.1.0". */
  tool: string;
  items: AnnotationItem[];
}

/** Thrown for files that are not valid annotation exports. `issues` lists every problem found. */
export class AnnotationError extends Error {
  readonly issues: string[];
  constructor(issues: string[]) {
    const shown = issues.slice(0, 10);
    const more = issues.length > shown.length ? `; and ${issues.length - shown.length} more` : "";
    super(`invalid annotation file: ${shown.join("; ")}${more}`);
    this.name = "AnnotationError";
    this.issues = issues;
  }
}

// ---------------------------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------------------------

const MAX_ITEMS = 100_000;
const MAX_TONES = 16;
const MAX_NOTE = 2000;
/** THL letters (with diacritics), apostrophe and hyphen. No spaces, digits or "?". */
const THL_RE = /^[\p{L}\p{M}'’-]+$/u;

// eslint-disable-next-line no-control-regex
const HANDLE_JUNK = /[\s;,"'<>\u0000-\u001f\u007f]+/g;

/** NFC word with syllables joined by single tshegs, no trailing tsheg or shad; "" if no Tibetan. */
export function canonicalWord(word: string): string {
  return joinSyllables(splitSyllables(normalizeUnicode(word)));
}

/**
 * Clean a reviewer handle: NFC, no leading "@", no whitespace, quotes, commas, semicolons, angle
 * brackets or control characters, at most 64 characters. Returns "" for nothing usable.
 */
export function sanitizeHandle(handle: string): string {
  return handle.normalize("NFC").trim().replace(/^@+/, "").replace(HANDLE_JUNK, "").slice(0, 64);
}

/** "HL" for ["H", "L"]. */
export function tonesToString(tones: readonly Tone[]): string {
  return tones.join("");
}

/** Inverse of `tonesToString`; null if the text has anything but H and L. */
export function parseTones(text: string): Tone[] | null {
  const t = text.trim().toUpperCase();
  if (!/^[HL]*$/.test(t)) return null;
  return [...t] as Tone[];
}

export function samePronunciation(a: AnnotationPronunciation, b: AnnotationPronunciation): boolean {
  return a.thl === b.thl && tonesToString(a.tones) === tonesToString(b.tones);
}

/** Explains why a pronunciation cannot go into the lexicon; null if it can. */
export function pronunciationProblem(p: AnnotationPronunciation): string | null {
  if (!THL_RE.test(p.thl)) return `THL "${p.thl}" must be letters only (no spaces, digits or "?")`;
  if (p.tones.length === 0) return "no tones";
  return null;
}

// ---------------------------------------------------------------------------------------------
// CSV primitives
// ---------------------------------------------------------------------------------------------

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** RFC 4180 style: fields with comma, quote or line break are quoted; rows end with LF. */
export function formatCsvRows(rows: readonly (readonly string[])[]): string {
  return rows.map((r) => r.map(csvField).join(",") + "\n").join("");
}

/** Parse CSV text into rows of fields. Understands quotes, doubled quotes, CRLF, LF, CR. */
export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let inQuotes = false;
  let quoted = false;
  let i = 0;
  const endField = (): void => {
    row.push(field);
    field = "";
    quoted = false;
  };
  const endRow = (): void => {
    const wasQuoted = quoted;
    endField();
    // A line with a single empty, unquoted field is a blank line.
    if (!(row.length === 1 && row[0] === "" && !wasQuoted)) rows.push(row);
    row = [];
  };
  while (i < text.length) {
    const c = text.charAt(i);
    if (inQuotes) {
      if (c === '"') {
        if (text.charAt(i + 1) === '"') {
          field += '"';
          i += 2;
          continue;
        }
        inQuotes = false;
      } else {
        field += c;
      }
      i++;
      continue;
    }
    if (c === '"' && field === "" && !quoted) {
      inQuotes = true;
      quoted = true;
    } else if (c === ",") {
      endField();
    } else if (c === "\n") {
      endRow();
    } else if (c === "\r") {
      endRow();
      if (text.charAt(i + 1) === "\n") i++;
    } else {
      field += c;
    }
    i++;
  }
  if (inQuotes) throw new AnnotationError(["CSV has an unterminated quote"]);
  if (field !== "" || row.length > 0 || quoted) endRow();
  return rows;
}

// ---------------------------------------------------------------------------------------------
// Serializers
// ---------------------------------------------------------------------------------------------

export const CSV_COLUMNS = [
  "word",
  "input",
  "proposed_thl",
  "proposed_tones",
  "verdict",
  "corrected_thl",
  "corrected_tones",
  "note",
  "reviewed_at",
] as const;

/** Pretty JSON (2 spaces, trailing newline) with a stable key order. */
export function toJson(file: AnnotationFile): string {
  const ordered = {
    format: file.format,
    version: file.version,
    license: file.license,
    consent: file.consent,
    dialect: file.dialect,
    reviewer: file.reviewer,
    native_speaker: file.native_speaker,
    exported_at: file.exported_at,
    tool: file.tool,
    items: file.items.map((it) => ({
      word: it.word,
      ...(it.input ? { input: it.input } : {}),
      proposed: { thl: it.proposed.thl, tones: it.proposed.tones },
      verdict: it.verdict,
      corrected: it.corrected ? { thl: it.corrected.thl, tones: it.corrected.tones } : null,
      note: it.note,
      reviewed_at: it.reviewed_at,
    })),
  };
  // Keep each tones array on one line: ["H", "L"].
  return (
    JSON.stringify(ordered, null, 2).replace(
      /"tones": \[([^\]]*)\]/g,
      (_m, inner: string) =>
        `"tones": [${inner
          .split(",")
          .map((t) => t.trim())
          .join(", ")}]`,
    ) + "\n"
  );
}

function headerValue(v: string): string {
  return v.replace(/[\r\n;]+/g, " ").trim();
}

/**
 * CSV with one comment line first, then a header row and one row per item:
 *
 *     # license: CC-BY-SA-4.0; consent: My annotations ...; dialect: lhasa; reviewer: x; ...
 *     word,input,proposed_thl,proposed_tones,verdict,corrected_thl,corrected_tones,note,reviewed_at
 */
export function toCsv(file: AnnotationFile): string {
  const meta = [
    ["license", file.license],
    ["consent", file.consent],
    ["dialect", file.dialect],
    ["reviewer", file.reviewer],
    ["native_speaker", String(file.native_speaker)],
    ["exported_at", file.exported_at],
    ["tool", file.tool],
  ]
    .map(([k, v]) => `${k}: ${headerValue(v as string)}`)
    .join("; ");
  const rows: string[][] = [[...CSV_COLUMNS]];
  for (const it of file.items) {
    rows.push([
      it.word,
      it.input ?? "",
      it.proposed.thl,
      tonesToString(it.proposed.tones),
      it.verdict,
      it.corrected?.thl ?? "",
      it.corrected ? tonesToString(it.corrected.tones) : "",
      it.note,
      it.reviewed_at,
    ]);
  }
  return `# ${meta}\n${formatCsvRows(rows)}`;
}

// ---------------------------------------------------------------------------------------------
// Parsing and validation
// ---------------------------------------------------------------------------------------------

type Raw = Record<string, unknown>;

function isObject(v: unknown): v is Raw {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function checkPronunciation(
  v: unknown,
  where: string,
  issues: string[],
): AnnotationPronunciation | null {
  if (!isObject(v)) {
    issues.push(`${where}: must be an object with thl and tones`);
    return null;
  }
  let ok = true;
  const thl = typeof v.thl === "string" ? v.thl.normalize("NFC").trim() : "";
  if (thl === "" || thl.length > 100) {
    issues.push(`${where}.thl: must be a non-empty string (at most 100 characters)`);
    ok = false;
  }
  const tones = v.tones;
  if (
    !Array.isArray(tones) ||
    tones.length > MAX_TONES ||
    tones.some((t) => t !== "H" && t !== "L")
  ) {
    issues.push(`${where}.tones: must be an array of "H" or "L" (at most ${MAX_TONES})`);
    ok = false;
  }
  return ok ? { thl, tones: [...(tones as Tone[])] } : null;
}

function checkItem(v: unknown, n: number, issues: string[]): AnnotationItem | null {
  const where = `items[${n}]`;
  const before = issues.length;
  if (!isObject(v)) {
    issues.push(`${where}: must be an object`);
    return null;
  }
  const word = typeof v.word === "string" ? canonicalWord(v.word) : "";
  if (word === "") issues.push(`${where}.word: must be Tibetan text`);
  let input: string | undefined;
  if (v.input !== undefined && v.input !== null && v.input !== "") {
    if (typeof v.input !== "string") issues.push(`${where}.input: must be a string`);
    else input = v.input.normalize("NFC");
  }
  const proposed = checkPronunciation(v.proposed, `${where}.proposed`, issues);
  const verdict = v.verdict;
  if (typeof verdict !== "string" || !(VERDICTS as readonly string[]).includes(verdict)) {
    issues.push(`${where}.verdict: must be "right", "wrong" or "skip"`);
  }
  let corrected: AnnotationPronunciation | null = null;
  if (v.corrected !== undefined && v.corrected !== null) {
    corrected = checkPronunciation(v.corrected, `${where}.corrected`, issues);
    if (verdict !== "wrong") {
      issues.push(`${where}.corrected: only allowed when verdict is "wrong"`);
    }
  }
  let note = "";
  if (v.note !== undefined && v.note !== null) {
    if (typeof v.note !== "string" || v.note.length > MAX_NOTE) {
      issues.push(`${where}.note: must be a string of at most ${MAX_NOTE} characters`);
    } else note = v.note;
  }
  const at = v.reviewed_at;
  if (typeof at !== "string" || !/^\d{4}-\d{2}-\d{2}/.test(at) || Number.isNaN(Date.parse(at))) {
    issues.push(`${where}.reviewed_at: must be an ISO 8601 date or timestamp`);
  }
  if (issues.length > before || !proposed) return null;
  return {
    word,
    ...(input && input !== word ? { input } : {}),
    proposed,
    verdict: verdict as Verdict,
    corrected,
    note,
    reviewed_at: at as string,
  };
}

/**
 * Check an already parsed export (from JSON, or built from CSV) and return it with cleaned
 * fields (NFC, canonical words). Throws `AnnotationError` listing all problems.
 */
export function validateAnnotationFile(raw: unknown): AnnotationFile {
  const issues: string[] = [];
  if (!isObject(raw)) throw new AnnotationError(["the file is not an annotation export"]);
  if (raw.format !== ANNOTATION_FORMAT) {
    issues.push(`format must be "${ANNOTATION_FORMAT}"`);
  }
  if (raw.version !== ANNOTATION_VERSION) issues.push(`version must be ${ANNOTATION_VERSION}`);
  if (raw.license !== ANNOTATION_LICENSE) issues.push(`license must be "${ANNOTATION_LICENSE}"`);
  if (raw.consent !== CONSENT_LINE) {
    issues.push(`consent must be exactly: "${CONSENT_LINE}"`);
  }
  const dialect = typeof raw.dialect === "string" ? raw.dialect.trim() : "";
  if (!/^[a-z][a-z0-9-]*$/.test(dialect))
    issues.push("dialect must be a lowercase tag, e.g. lhasa");
  let reviewer = "";
  if (raw.reviewer !== undefined && raw.reviewer !== null) {
    if (typeof raw.reviewer !== "string") issues.push("reviewer must be a string");
    else reviewer = sanitizeHandle(raw.reviewer);
  }
  let nativeSpeaker = false;
  if (raw.native_speaker !== undefined) {
    if (typeof raw.native_speaker !== "boolean")
      issues.push("native_speaker must be true or false");
    else nativeSpeaker = raw.native_speaker;
  }
  const exportedAt = typeof raw.exported_at === "string" ? raw.exported_at : "";
  const tool = typeof raw.tool === "string" ? raw.tool : "";
  const items: AnnotationItem[] = [];
  if (!Array.isArray(raw.items)) issues.push("items must be an array");
  else if (raw.items.length > MAX_ITEMS) issues.push(`too many items (maximum ${MAX_ITEMS})`);
  else {
    raw.items.forEach((v, n) => {
      const item = checkItem(v, n, issues);
      if (item) items.push(item);
    });
  }
  if (issues.length) throw new AnnotationError(issues);
  return {
    format: ANNOTATION_FORMAT,
    version: ANNOTATION_VERSION,
    license: ANNOTATION_LICENSE,
    consent: CONSENT_LINE,
    dialect,
    reviewer,
    native_speaker: nativeSpeaker,
    exported_at: exportedAt,
    tool,
    items,
  };
}

const META_KEYS = [
  "license",
  "consent",
  "dialect",
  "reviewer",
  "native_speaker",
  "exported_at",
  "tool",
];

/** Read "key: value; key: value" metadata from the CSV comment line. */
function parseCsvMeta(line: string): Raw {
  const body = line.replace(/^#\s*/, "");
  const keyRe = new RegExp(`(?:^|;\\s*)(${META_KEYS.join("|")}):\\s?`, "g");
  const marks: { key: string; start: number; end: number }[] = [];
  for (const m of body.matchAll(keyRe)) {
    marks.push({ key: m[1] as string, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  const out: Raw = {};
  marks.forEach((m, i) => {
    const next = marks[i + 1];
    out[m.key] = body.slice(m.end, next ? next.start : body.length).trim();
  });
  return out;
}

/** Parse and validate an annotation CSV (see `toCsv`). */
export function parseCsv(text: string): AnnotationFile {
  let rest = text.replace(/^\uFEFF/, "");
  const meta: Raw = {};
  while (rest.startsWith("#")) {
    const nl = rest.search(/\r\n|\n|\r/);
    const line = nl === -1 ? rest : rest.slice(0, nl);
    Object.assign(meta, parseCsvMeta(line));
    rest = nl === -1 ? "" : rest.slice(nl).replace(/^(\r\n|\n|\r)/, "");
  }
  const rows = parseCsvRows(rest);
  const header = rows[0]?.map((h) => h.trim().toLowerCase());
  if (!header || CSV_COLUMNS.some((c, i) => header[i] !== c)) {
    throw new AnnotationError([`CSV header must be: ${CSV_COLUMNS.join(",")}`]);
  }
  const issues: string[] = [];
  const items: unknown[] = [];
  rows.slice(1).forEach((r, n) => {
    const where = `row ${n + 2}`;
    if (r.length !== CSV_COLUMNS.length) {
      issues.push(`${where}: expected ${CSV_COLUMNS.length} columns, found ${r.length}`);
      return;
    }
    const f = (i: number): string => r[i] ?? "";
    const word = f(0);
    const input = f(1);
    const pThl = f(2);
    const pTones = f(3);
    const verdict = f(4);
    const cThl = f(5);
    const cTones = f(6);
    const note = f(7);
    const at = f(8);
    const pt = parseTones(pTones);
    const ct = parseTones(cTones);
    if (!pt) issues.push(`${where}: proposed_tones must be letters H and L only`);
    if (!ct) issues.push(`${where}: corrected_tones must be letters H and L only`);
    const hasCorrection = cThl.trim() !== "" || cTones.trim() !== "";
    items.push({
      word,
      input,
      proposed: { thl: pThl, tones: pt ?? [] },
      verdict: verdict.trim().toLowerCase(),
      corrected: hasCorrection ? { thl: cThl, tones: ct ?? [] } : null,
      note,
      reviewed_at: at.trim(),
    });
  });
  if (issues.length) throw new AnnotationError(issues);
  const nativeText = typeof meta.native_speaker === "string" ? meta.native_speaker : "false";
  const native = nativeText.toLowerCase();
  return validateAnnotationFile({
    format: ANNOTATION_FORMAT,
    version: ANNOTATION_VERSION,
    license: meta.license,
    consent: meta.consent,
    dialect: meta.dialect,
    reviewer: meta.reviewer ?? "",
    native_speaker: native === "true" ? true : native === "false" ? false : nativeText,
    exported_at: meta.exported_at ?? "",
    tool: meta.tool ?? "",
    items,
  });
}

/** Parse an annotation file: JSON if it starts with "{", else CSV. Validates everything. */
export function parseAnnotationFile(text: string): AnnotationFile {
  const t = text.replace(/^\uFEFF/, "");
  if (t.trimStart().startsWith("{")) {
    let raw: unknown;
    try {
      raw = JSON.parse(t);
    } catch (e) {
      throw new AnnotationError([`invalid JSON: ${(e as Error).message}`]);
    }
    return validateAnnotationFile(raw);
  }
  return parseCsv(t);
}

// ---------------------------------------------------------------------------------------------
// Conversion to lexicon entries
// ---------------------------------------------------------------------------------------------

export interface ToLexiconOptions {
  /** The source registry (data/sources.tsv); used to validate the merged lexicon. */
  sources: readonly SourceInfo[];
  /** Source id for entries written by the merge. Default "ct-annotation". */
  sourceId?: string;
}

export interface ReportRow {
  word: string;
  /** Lexicon entry id, "" if none. */
  id: string;
  status: Status | "";
  message: string;
}

export interface ImportReport {
  added: ReportRow[];
  /** Existing entries replaced or upgraded. */
  updated: ReportRow[];
  /** Annotations that agree with, or are weaker than, what the lexicon already has. */
  unchanged: ReportRow[];
  /** Annotations that disagree with an entry the merge refused to overwrite. */
  conflicts: ReportRow[];
  /** Items that produced nothing: skip verdicts, missing corrections, bad pronunciations. */
  skipped: ReportRow[];
  /** Problems with the whole file, e.g. a native speaker claim without a reviewer handle. */
  warnings: string[];
  /** Validation problems of the merged lexicon (empty if all is well). */
  issues: ValidationIssue[];
  /** Number of entries made or upgraded to native-verified. */
  verified: number;
}

export interface ToLexiconResult {
  /** The whole merged lexicon, sorted by id. `existing` is not modified. */
  entries: LexiconEntry[];
  report: ImportReport;
}

function entryKey(dialect: string, word: string): string {
  return `${dialect}\u0000${word}`;
}

function idNumber(id: string, dialect: string): number {
  const m = new RegExp(`^${dialect}-(\\d+)$`).exec(id);
  return m ? Number(m[1]) : 0;
}

function describe(e: LexiconEntry): string {
  return `${e.pronunciation.thl} ${tonesToString(e.pronunciation.tones)} (${e.status})`;
}

/**
 * Merge an annotation file into a lexicon.
 *
 * Status rule (data honesty): an item becomes `native-verified` only if the file says
 * `native_speaker: true`, has a non-empty reviewer handle, and the verdict is "right" or "wrong"
 * with a correction. Otherwise a usable item becomes `needs-native-review`. "skip" items and
 * "wrong" items without a correction are ignored.
 *
 * Merge rules, key = dialect + word:
 * - No entry yet: add one (next id `<dialect>-NNNNNN`).
 * - A native-verified annotation replaces an existing entry that is not native-verified (same
 *   id). If the existing entry is native-verified with a different pronunciation, nothing is
 *   changed and a conflict is reported; with the same pronunciation nothing changes.
 * - A non-verified annotation only replaces an existing `auto` entry whose pronunciation it
 *   contradicts (result: needs-native-review). It never touches `seed`, `needs-native-review`
 *   or `native-verified` entries; if it disagrees with them, a conflict is reported.
 *
 * Within one file, later items see the result of earlier ones. The merged lexicon is validated
 * with `validateLexicon`; problems are listed in `report.issues`.
 */
export function annotationsToLexicon(
  file: AnnotationFile,
  existing: readonly LexiconEntry[],
  opts: ToLexiconOptions,
): ToLexiconResult {
  const sourceId = opts.sourceId ?? ANNOTATION_SOURCE;
  const dialect = file.dialect;
  const entries: LexiconEntry[] = existing.map((e) => ({
    ...e,
    pronunciation: { ...e.pronunciation, tones: [...e.pronunciation.tones] },
  }));
  const byKey = new Map<string, number>();
  let maxId = 0;
  entries.forEach((e, i) => {
    maxId = Math.max(maxId, idNumber(e.id, dialect));
    const key = entryKey(e.dialect, canonicalWord(e.word));
    if (!byKey.has(key)) byKey.set(key, i);
  });

  const report: ImportReport = {
    added: [],
    updated: [],
    unchanged: [],
    conflicts: [],
    skipped: [],
    warnings: [],
    issues: [],
    verified: 0,
  };
  if (file.native_speaker && file.reviewer === "") {
    report.warnings.push(
      "native_speaker is true but reviewer is empty: nothing can be native-verified",
    );
  }
  const canVerify = file.native_speaker && file.reviewer !== "";

  for (const item of file.items) {
    const row = (id: string, status: Status | "", message: string): ReportRow => ({
      word: item.word,
      id,
      status,
      message,
    });
    if (item.verdict === "skip") {
      report.skipped.push(row("", "", "verdict skip"));
      continue;
    }
    const pron = item.verdict === "right" ? item.proposed : item.corrected;
    if (!pron) {
      report.skipped.push(row("", "", "marked wrong without a correction"));
      continue;
    }
    const problem = pronunciationProblem(pron);
    if (problem) {
      report.skipped.push(row("", "", `unusable pronunciation: ${problem}`));
      continue;
    }

    const status: Status = canVerify ? "native-verified" : "needs-native-review";
    const note = item.note.replace(/\s+/g, " ").trim();
    const date = item.reviewed_at.slice(0, 10);
    const key = entryKey(dialect, item.word);
    const at = byKey.get(key);
    const old = at === undefined ? undefined : (entries[at] as LexiconEntry);

    const build = (id: string, previous?: LexiconEntry): LexiconEntry => {
      const notes: string[] = [];
      if (note) notes.push(note);
      if (previous?.gloss_en && previous.source !== sourceId) {
        notes.push(`gloss_en from source ${previous.source}`);
      }
      const keepIpa = previous?.pronunciation.ipa && previous.pronunciation.thl === pron.thl;
      return {
        id,
        word: item.word,
        dialect,
        pronunciation: {
          thl: pron.thl,
          tones: [...pron.tones],
          ...(keepIpa ? { ipa: previous?.pronunciation.ipa as string } : {}),
        },
        gloss_en: previous?.gloss_en ?? "",
        source: sourceId,
        license: ANNOTATION_LICENSE,
        status,
        ...(canVerify ? { reviewer: file.reviewer, reviewed_at: date } : {}),
        ...(notes.length ? { note: notes.join("; ") } : {}),
      };
    };

    if (!old || at === undefined) {
      maxId += 1;
      const id = `${dialect}-${String(maxId).padStart(6, "0")}`;
      entries.push(build(id));
      byKey.set(key, entries.length - 1);
      report.added.push(row(id, status, ""));
      if (canVerify) report.verified++;
      continue;
    }

    const same = samePronunciation(pron, old.pronunciation);
    if (old.status === "native-verified") {
      if (same) {
        report.unchanged.push(
          row(old.id, old.status, "already native-verified, same pronunciation"),
        );
      } else {
        report.conflicts.push(
          row(
            old.id,
            old.status,
            `existing native-verified ${describe(old)} kept; annotation says ${pron.thl} ${tonesToString(pron.tones)}${canVerify ? "" : " (not native-verified)"}`,
          ),
        );
      }
      continue;
    }

    if (canVerify) {
      entries[at] = build(old.id, old);
      report.updated.push(
        row(old.id, status, same ? `verified (was ${old.status})` : `replaced ${describe(old)}`),
      );
      report.verified++;
      continue;
    }

    // Non-verified annotation over a non-verified entry.
    if (same) {
      report.unchanged.push(row(old.id, old.status, "same pronunciation as existing entry"));
    } else if (old.status === "auto") {
      entries[at] = build(old.id, old);
      report.updated.push(row(old.id, status, `replaced auto ${describe(old)}`));
    } else {
      report.conflicts.push(
        row(
          old.id,
          old.status,
          `existing ${describe(old)} kept; non-native annotation says ${pron.thl} ${tonesToString(pron.tones)}`,
        ),
      );
    }
  }

  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  report.issues = validateLexicon("lexicon", entries, [...opts.sources]);
  return { entries, report };
}
