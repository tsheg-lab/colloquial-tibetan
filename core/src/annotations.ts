/**
 * Annotation export format of the pronunciation annotator, shared by the web app (export) and
 * the Node import script (`pnpm lexicon:import`). Documented in docs/DATA-FORMAT.md.
 *
 * - `toJson` / `toCsv` write an `AnnotationFile`.
 * - `parseAnnotationFile` reads JSON or CSV (auto-detected) and validates it, including the
 *   license and consent line.
 * - `annotationsToLexicon` merges a validated file into lexicon entries under the data honesty
 *   rules: only a native speaker with a reviewer handle and a Lhasa or Lhasa-based accent
 *   (`reviewer_variety`) can make an entry `native-verified`.
 *
 * No DOM or Node APIs are used here, so the module runs in the browser and in Node.
 */
import { normalizeUnicode } from "./normalize.js";
import { joinSyllables, splitSyllables } from "./syllables.js";
import { validateLexicon, type ValidationIssue } from "./validate.js";
import {
  MAX_VARIETY_NOTE,
  REVIEWER_VARIETIES,
  VERIFYING_VARIETIES,
  type LexiconEntry,
  type ReviewerVariety,
  type SourceInfo,
  type Status,
  type Tone,
} from "./types.js";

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
  /** Self-declared accent (one of `REVIEWER_VARIETIES`), "" if not given. Never a place. */
  reviewer_variety: ReviewerVariety | "";
  /** Optional short note about the accent (at most `MAX_VARIETY_NOTE` characters), "" if none. */
  reviewer_variety_note: string;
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
    // Issues often quote values from the file: make them safe to print in a terminal.
    issues = issues.map((i) => escapeForDisplay(i, 400));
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
/** Most tones (spoken syllables) of a pronunciation that can enter the lexicon. */
export const MAX_TONES = 12;
/** Looser bound for the machine proposal of a verdict that does not use it. */
const MAX_PROPOSED_TONES = 32;
const MAX_NOTE = 2000;
/** The dialects the tool and the lexicon support. v1 is Lhasa only. */
export const SUPPORTED_DIALECTS: readonly string[] = ["lhasa"];
/**
 * THL as the lexicon accepts it: lowercase Latin letters a-z and ö, ü (NFC), written as one word.
 * An apostrophe is allowed between letters. No spaces, digits, hyphens or other scripts.
 */
const THL_RE = /^[a-zöü]+(?:'[a-zöü]+)*$/;
/** A word the import accepts: Tibetan block characters only, no whitespace. */
const PURE_TIBETAN_RE = /^[\u0F00-\u0FFF]+$/;
/** An email address, also without a top-level domain ("jane@example"). */
const EMAIL_RE = /[^\s@<>()]+@[^\s@<>()]+/;
/** Seven or more digits of any script (Tibetan, full-width, ...) with ordinary separators. */
const PHONE_RE = /\p{Nd}(?:[\s().\u2010-\u2015-]?\p{Nd}){6,}/u;
/** "name [at] domain", "name (at) domain", "name{@}domain". */
const OBFUSCATED_AT_RE = /[\p{L}\p{N}._+-]+\s*[[({<]\s*(?:at|@)\s*[\])}>]\s*[\p{L}\p{N}-]+/iu;
/** "name at domain dot com", "name at domain (dot) com": both words are needed,
 * and a short top-level domain ("dot com", not "dot marks"). */
const SPELLED_EMAIL_RE =
  /[\p{L}\p{N}._+-]+\s+at\s+[\p{L}\p{N}-]+(?:\s+dot\s+|\s*[[({<]\s*dot\s*[\])}>]\s*)\p{L}{2,4}(?![\p{L}\p{N}-])/iu;
const ISO_DATE_RE =
  /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,9})?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
/** A CSV field that spreadsheets may run as a formula (OWASP "CSV injection"). */
const FORMULA_START_RE = /^[=+\-@\t\r]/;
/** What `escapeCsvField` escapes: the trigger characters, also behind apostrophes. */
const NEEDS_ESCAPE_RE = /^'*[=+\-@\t\r]/;

/** Everything but printable ASCII without space, plus characters that break CSV or HTML. */
const HANDLE_JUNK = /[^\x21-\x7E]|[;,"'<>]/g;
/** In a handle, anything but printable ASCII and the space: controls, bidi controls, non-ASCII. */
const HANDLE_BAD_CHAR = /[^\x20-\x7E]/u;
/** GitHub user names: 1 to 39 letters, digits and single hyphens, not starting or ending in one. */
const GITHUB_HANDLE_RE = /^[A-Za-z0-9](?:-?[A-Za-z0-9]){0,38}$/;
/** Control characters (tab and line breaks are fine) and bidi controls: not allowed in a note. */
const NOTE_BAD_CHAR_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u200e\u200f\u202a-\u202e\u2066-\u2069]/;
/** Characters that must never reach a terminal or a lexicon note as they are. */
const UNSAFE_CHAR_RE =
  // eslint-disable-next-line no-control-regex
  /[\u0000-\u001f\u007f-\u009f\u00ad\u061c\u180e\u200b-\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb]/gu;

/** NFC word with syllables joined by single tshegs, no trailing tsheg or shad; "" if no Tibetan. */
export function canonicalWord(word: string): string {
  return joinSyllables(splitSyllables(normalizeUnicode(word)));
}

/**
 * Show `value` safely in a terminal or log: control characters, bidi controls, zero-width and
 * other invisible characters become `\\uXXXX`, and a long value is cut after `max` characters
 * (default 80) with the number of characters left out.
 */
export function escapeForDisplay(value: string, max = 80): string {
  const cut = value.length > max ? value.slice(0, max) : value;
  const text = cut.replace(
    UNSAFE_CHAR_RE,
    (c) => `\\u${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`,
  );
  return value.length > max ? `${text}... (${value.length - max} more characters)` : text;
}

/**
 * Clean a reviewer handle: no leading "@", only printable ASCII without spaces, quotes, commas,
 * semicolons or angle brackets, at most 64 characters. Returns "" for nothing usable. This only
 * makes a string safe; `handleProblem` says whether the handle is acceptable as it was typed.
 */
export function sanitizeHandle(handle: string): string {
  return handle.replace(/^[ ]+/, "").replace(/^@+/, "").replace(HANDLE_JUNK, "").slice(0, 64);
}

/**
 * Explains why a handle is not acceptable as typed; null if it is (an empty handle is fine).
 * The handle is checked as given (ends trimmed, leading "@" removed), never silently repaired:
 *
 * - in all cases: printable ASCII only. Control characters, bidi controls (U+202A-U+202E,
 *   U+2066-U+2069, U+200E/F) and any non-ASCII character are rejected, because the handle is
 *   what a maintainer compares with the GitHub author by eye;
 * - for a native speaker: a GitHub user name (letters, digits and single hyphens, 1 to 39
 *   characters, not starting or ending with a hyphen).
 */
export function handleProblem(handle: string, nativeSpeaker = false): string | null {
  const h = handle.replace(/^ +| +$/g, "").replace(/^@+/, "");
  if (h === "") return null;
  const bad = HANDLE_BAD_CHAR.exec(h);
  if (bad) {
    return `handle contains a character that is not allowed (${escapeForDisplay(bad[0])}); use only ASCII letters, digits, "-", "_" and "."`;
  }
  if (nativeSpeaker) {
    if (!GITHUB_HANDLE_RE.test(h)) {
      return `a native speaker's handle must be a GitHub user name (${escapeForDisplay(h)}): 1 to 39 letters, digits or single hyphens, not starting or ending with a hyphen`;
    }
  } else if (/\s/.test(h) || /[;,"'<>]/.test(h)) {
    return `handle ${escapeForDisplay(h)} must not contain spaces, quotes, commas, semicolons or angle brackets`;
  }
  return null;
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

/** Explains why a THL string cannot go into the lexicon; null if it can. */
export function thlProblem(thl: string): string | null {
  if (thl === "") return "THL must not be empty";
  if (!THL_RE.test(thl)) {
    return `THL "${escapeForDisplay(thl)}" must use only lowercase Latin letters a-z, ö and ü (as one word, no spaces, digits or other scripts); an apostrophe is allowed between letters`;
  }
  return null;
}

/** Explains why a pronunciation cannot go into the lexicon; null if it can. */
export function pronunciationProblem(p: AnnotationPronunciation): string | null {
  const thl = thlProblem(p.thl);
  if (thl) return thl;
  if (p.tones.length === 0) return "no tones";
  if (p.tones.length > MAX_TONES) return `at most ${MAX_TONES} tones`;
  if (p.tones.some((t) => t !== "H" && t !== "L")) return "tones must be H or L";
  return null;
}

/**
 * Explains why `word` cannot be a lexicon key; null if it can. A word is pure Tibetan script
 * (no spaces, Latin letters or digits), in canonical form (NFC, one tsheg between syllables, no
 * trailing tsheg or shad) and, if `normalize` is given, already in standard spelling.
 */
export function wordProblem(word: string, normalize?: (text: string) => string): string | null {
  if (word === "") return "must be Tibetan text";
  if (!PURE_TIBETAN_RE.test(word)) {
    return "must be pure Tibetan script (no spaces, Latin letters, digits or other characters)";
  }
  const canonical = canonicalWord(word);
  if (canonical === "") return "must contain Tibetan letters";
  if (canonical !== word) {
    return `is not in canonical form (NFC, one tsheg between syllables, no trailing tsheg or shad); the canonical form is "${escapeForDisplay(canonical)}"`;
  }
  if (normalize) {
    const standard = normalize(word);
    if (standard !== word) {
      return `is not in standard spelling; the normalized form is "${escapeForDisplay(standard)}"`;
    }
  }
  return null;
}

/**
 * Explains why a note cannot be published; null if it can. Notes are published with the lexicon,
 * so they may not hold personal data (an email address, also written out as "name at domain dot
 * com" or "name[at]domain"; a phone-number-like number, also in Tibetan or full-width digits) or
 * control characters. This is a heuristic: it cannot catch everything.
 */
export function noteProblem(note: string): string | null {
  if (NOTE_BAD_CHAR_RE.test(note)) return "contains control characters";
  // NFKC turns full-width letters, digits and "@" into plain ones.
  const text = note.normalize("NFKC");
  if (EMAIL_RE.test(text) || OBFUSCATED_AT_RE.test(text) || SPELLED_EMAIL_RE.test(text)) {
    return "contains an email address; notes are published, so remove it";
  }
  if (PHONE_RE.test(text.replace(/\b\d{4}-\d{2}-\d{2}\b/g, ""))) {
    return "contains a phone-number-like number; notes are published, so remove it";
  }
  return null;
}

/**
 * Explains why a note about the reviewer's accent cannot be published; null if it can. It is
 * a short single line (at most `MAX_VARIETY_NOTE` characters, no line break, tab or semicolon: it
 * also goes into the CSV comment line) and passes the same personal-data checks as a note.
 */
export function varietyNoteProblem(note: string): string | null {
  if (note.length > MAX_VARIETY_NOTE) {
    return `must be at most ${MAX_VARIETY_NOTE} characters`;
  }
  if (/[\r\n\t;]/.test(note)) return "must be one line without semicolons";
  return noteProblem(note);
}

/** Explains why `variety` is not a known accent id ("" is fine: not given); null if it is. */
export function varietyProblem(variety: unknown): string | null {
  if (variety === "" || variety === undefined || variety === null) return null;
  if (typeof variety !== "string" || !(REVIEWER_VARIETIES as readonly string[]).includes(variety)) {
    return `must be one of: ${REVIEWER_VARIETIES.join(", ")} (or empty)`;
  }
  return null;
}

/** True if a native speaker of this variety can make a Lhasa lexicon entry native-verified. */
export function canVerifyLhasa(variety: string): boolean {
  return (VERIFYING_VARIETIES as readonly string[]).includes(variety);
}

/**
 * The warning the import report prints for a file that claims native-speaker review. With the
 * reviewer's declared accent, it is printed next to the handle.
 */
export function nativeClaimWarning(handle: string, variety?: string): string {
  const accent = variety === undefined ? "" : ` (declared accent: ${variety || "not given"})`;
  return `This file claims native-speaker review by '${handle}'${accent}. Before committing, confirm the handle matches the GitHub author of the PR/issue.`;
}

/** Explains why `at` is not a valid, non-future ISO 8601 date or timestamp; null if it is. */
export function isoDateProblem(at: unknown, now: Date = new Date()): string | null {
  if (typeof at !== "string") return "must be an ISO 8601 date or timestamp";
  const m = ISO_DATE_RE.exec(at);
  if (!m) return "must be an ISO 8601 date (YYYY-MM-DD) or timestamp (YYYY-MM-DDTHH:MM:SSZ)";
  const [year, month, day] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(year, month - 1, day));
  if (d.getUTCFullYear() !== year || d.getUTCMonth() !== month - 1 || d.getUTCDate() !== day) {
    return "is not a real calendar date";
  }
  if (m[4] !== undefined && (Number(m[4]) > 23 || Number(m[5]) > 59 || Number(m[6] ?? 0) > 59)) {
    return "has an invalid time";
  }
  const time = Date.parse(at);
  if (Number.isNaN(time)) return "must be an ISO 8601 date or timestamp";
  // One day of slack for time zones.
  if (time > now.getTime() + 24 * 3600 * 1000) return "is in the future";
  return null;
}

// ---------------------------------------------------------------------------------------------
// CSV primitives
// ---------------------------------------------------------------------------------------------

function csvField(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/**
 * Guard a field against spreadsheet formula injection (OWASP): a field that starts with
 * `=`, `+`, `-`, `@`, tab or CR gets a leading apostrophe. A field that already starts with
 * apostrophes before such a character gets one more, so `unescapeCsvField` can undo it exactly.
 */
export function escapeCsvField(value: string): string {
  return NEEDS_ESCAPE_RE.test(value) ? `'${value}` : value;
}

/** Inverse of `escapeCsvField`. */
export function unescapeCsvField(value: string): string {
  return NEEDS_ESCAPE_RE.test(value) && value.startsWith("'") ? value.slice(1) : value;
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
    reviewer_variety: file.reviewer_variety,
    reviewer_variety_note: file.reviewer_variety_note,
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
    ["reviewer_variety", file.reviewer_variety],
    ["reviewer_variety_note", file.reviewer_variety_note],
    ["exported_at", file.exported_at],
    ["tool", file.tool],
  ]
    .map(([k, v]) => `${k}: ${headerValue(v as string)}`)
    .join("; ");
  const rows: string[][] = [[...CSV_COLUMNS]];
  for (const it of file.items) {
    rows.push(
      [
        it.word,
        it.input ?? "",
        it.proposed.thl,
        tonesToString(it.proposed.tones),
        it.verdict,
        it.corrected?.thl ?? "",
        it.corrected ? tonesToString(it.corrected.tones) : "",
        it.note,
        it.reviewed_at,
      ].map(escapeCsvField),
    );
  }
  return `# ${meta}\n${formatCsvRows(rows)}`;
}

// ---------------------------------------------------------------------------------------------
// Parsing and validation
// ---------------------------------------------------------------------------------------------

type Raw = Record<string, unknown>;

export interface ParseOptions {
  /**
   * Maps text to its standard spelling, normally `normalize` of `@colloquial-tibetan/core/default`.
   * When given, every `word` must already equal its normalized form. It is an option so that this
   * module does not depend on the generated variant table.
   */
  normalize?: (text: string) => string;
  /** The current time, for the "not in the future" check of dates. Default: now. */
  now?: Date;
}

function isObject(v: unknown): v is Raw {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

/**
 * Check one pronunciation. `strict` pronunciations can enter the lexicon (a correction, or the
 * proposal of a "right" verdict), so THL and tones must be valid; a proposal that nobody used
 * only has to be well-formed (and may have an empty THL, if the G2P could not analyse the word).
 */
function checkPronunciation(
  v: unknown,
  where: string,
  issues: string[],
  strict: boolean,
): AnnotationPronunciation | null {
  if (!isObject(v)) {
    issues.push(`${where}: must be an object with thl and tones`);
    return null;
  }
  let ok = true;
  const thl = typeof v.thl === "string" ? v.thl.normalize("NFC") : "";
  const tones = v.tones;
  if (strict) {
    const problem = thlProblem(thl);
    if (problem) {
      issues.push(`${where}.thl: ${problem}`);
      ok = false;
    }
    if (!Array.isArray(tones) || tones.length < 1 || tones.length > MAX_TONES) {
      issues.push(`${where}.tones: must be an array of 1 to ${MAX_TONES} tones`);
      ok = false;
    } else if (tones.some((t) => t !== "H" && t !== "L")) {
      issues.push(`${where}.tones: every tone must be "H" or "L"`);
      ok = false;
    }
  } else {
    // An empty THL is allowed: the G2P cannot analyse every syllable (for example པདྨེ in pasted
    // text), and a word the reviewer skipped or corrected still has to be exportable.
    if (typeof v.thl !== "string" || thl.length > 100) {
      issues.push(`${where}.thl: must be a string of at most 100 characters`);
      ok = false;
    }
    if (
      !Array.isArray(tones) ||
      tones.length > MAX_PROPOSED_TONES ||
      tones.some((t) => t !== "H" && t !== "L")
    ) {
      issues.push(`${where}.tones: must be an array of "H" or "L" (at most ${MAX_PROPOSED_TONES})`);
      ok = false;
    }
  }
  return ok ? { thl, tones: [...(tones as Tone[])] } : null;
}

function checkItem(
  v: unknown,
  n: number,
  issues: string[],
  opts: ParseOptions,
  now: Date,
): AnnotationItem | null {
  const where = `items[${n}]`;
  const before = issues.length;
  if (!isObject(v)) {
    issues.push(`${where}: must be an object`);
    return null;
  }
  // The word is a lexicon key: it is never silently cleaned up, only accepted or rejected.
  const word = typeof v.word === "string" ? v.word : "";
  const wp = wordProblem(word, opts.normalize);
  if (wp) issues.push(`${where}.word: "${escapeForDisplay(word)}" ${wp}`);
  let input: string | undefined;
  if (v.input !== undefined && v.input !== null && v.input !== "") {
    if (typeof v.input !== "string") issues.push(`${where}.input: must be a string`);
    else {
      input = v.input.normalize("NFC");
      if (input.length > 200 || !PURE_TIBETAN_RE.test(input)) {
        issues.push(`${where}.input: must be Tibetan text (at most 200 characters)`);
      }
    }
  }
  const verdict = v.verdict;
  if (typeof verdict !== "string" || !(VERDICTS as readonly string[]).includes(verdict)) {
    issues.push(`${where}.verdict: must be "right", "wrong" or "skip"`);
  }
  const proposed = checkPronunciation(v.proposed, `${where}.proposed`, issues, verdict === "right");
  let corrected: AnnotationPronunciation | null = null;
  if (v.corrected !== undefined && v.corrected !== null) {
    corrected = checkPronunciation(v.corrected, `${where}.corrected`, issues, true);
    if (verdict !== "wrong") {
      issues.push(`${where}.corrected: only allowed when verdict is "wrong"`);
    }
  }
  let note = "";
  if (v.note !== undefined && v.note !== null) {
    if (typeof v.note !== "string" || v.note.length > MAX_NOTE) {
      issues.push(`${where}.note: must be a string of at most ${MAX_NOTE} characters`);
    } else {
      const np = noteProblem(v.note);
      if (np) issues.push(`${where}.note: ${np}`);
      note = v.note;
    }
  }
  const at = v.reviewed_at;
  const ap = isoDateProblem(at, now);
  if (ap) issues.push(`${where}.reviewed_at: ${ap}`);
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
 * fields (NFC, sanitized handle). Throws `AnnotationError` listing all problems.
 */
export function validateAnnotationFile(raw: unknown, opts: ParseOptions = {}): AnnotationFile {
  const issues: string[] = [];
  const now = opts.now ?? new Date();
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
  if (!SUPPORTED_DIALECTS.includes(dialect)) {
    issues.push(`dialect must be one of: ${SUPPORTED_DIALECTS.join(", ")}`);
  }
  let nativeSpeaker = false;
  if (raw.native_speaker !== undefined) {
    if (typeof raw.native_speaker !== "boolean")
      issues.push("native_speaker must be true or false");
    else nativeSpeaker = raw.native_speaker;
  }
  let reviewer = "";
  if (raw.reviewer !== undefined && raw.reviewer !== null) {
    if (typeof raw.reviewer !== "string") issues.push("reviewer must be a string");
    else {
      // The handle is never silently repaired: it is what the maintainer compares by eye with
      // the GitHub author, so anything odd is rejected.
      const problem = handleProblem(raw.reviewer, nativeSpeaker);
      if (problem) issues.push(`reviewer: ${problem}`);
      else if (EMAIL_RE.test(raw.reviewer)) {
        issues.push("reviewer must be a handle, not an email address");
      } else reviewer = sanitizeHandle(raw.reviewer);
    }
  }
  let reviewerVariety: ReviewerVariety | "" = "";
  if (raw.reviewer_variety !== undefined && raw.reviewer_variety !== null) {
    const problem = varietyProblem(raw.reviewer_variety);
    if (problem) issues.push(`reviewer_variety ${problem}`);
    else reviewerVariety = raw.reviewer_variety as ReviewerVariety | "";
  }
  let varietyNote = "";
  if (raw.reviewer_variety_note !== undefined && raw.reviewer_variety_note !== null) {
    if (typeof raw.reviewer_variety_note !== "string") {
      issues.push("reviewer_variety_note must be a string");
    } else {
      const note = raw.reviewer_variety_note.normalize("NFC").trim();
      const problem = varietyNoteProblem(note);
      if (problem) issues.push(`reviewer_variety_note ${problem}`);
      else varietyNote = note;
    }
  }
  const exportedAt = typeof raw.exported_at === "string" ? raw.exported_at : "";
  if (exportedAt !== "") {
    const p = isoDateProblem(exportedAt, now);
    if (p) issues.push(`exported_at ${p}`);
  }
  const tool = typeof raw.tool === "string" ? raw.tool : "";
  const items: AnnotationItem[] = [];
  if (!Array.isArray(raw.items)) issues.push("items must be an array");
  else if (raw.items.length > MAX_ITEMS) issues.push(`too many items (maximum ${MAX_ITEMS})`);
  else {
    raw.items.forEach((v, n) => {
      const item = checkItem(v, n, issues, opts, now);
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
    reviewer_variety: reviewerVariety,
    reviewer_variety_note: varietyNote,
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
  "reviewer_variety",
  "reviewer_variety_note",
  "exported_at",
  "tool",
];

/** Read "key: value; key: value" metadata from the CSV comment line into `out`. */
function parseCsvMeta(line: string, out: Raw, issues: string[]): void {
  const body = line.replace(/^#\s*/, "");
  const keyRe = new RegExp(`(?:^|;\\s*)(${META_KEYS.join("|")}):\\s?`, "g");
  const marks: { key: string; start: number; end: number }[] = [];
  for (const m of body.matchAll(keyRe)) {
    marks.push({ key: m[1] as string, start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  marks.forEach((m, i) => {
    if (m.key in out) {
      issues.push(`duplicate metadata key "${m.key}" in the CSV comment line`);
      return;
    }
    const next = marks[i + 1];
    out[m.key] = body.slice(m.end, next ? next.start : body.length).trim();
  });
}

/** Parse and validate an annotation CSV (see `toCsv`). */
export function parseCsv(text: string, opts: ParseOptions = {}): AnnotationFile {
  let rest = text.replace(/^\uFEFF/, "");
  const meta: Raw = {};
  const issues: string[] = [];
  while (rest.startsWith("#")) {
    const nl = rest.search(/\r\n|\n|\r/);
    const line = nl === -1 ? rest : rest.slice(0, nl);
    parseCsvMeta(line, meta, issues);
    rest = nl === -1 ? "" : rest.slice(nl).replace(/^(\r\n|\n|\r)/, "");
  }
  if (issues.length) throw new AnnotationError(issues);
  const rows = parseCsvRows(rest);
  const header = rows[0]?.map((h) => h.trim().toLowerCase());
  if (!header || CSV_COLUMNS.some((c, i) => header[i] !== c)) {
    throw new AnnotationError([`CSV header must be: ${CSV_COLUMNS.join(",")}`]);
  }
  const items: unknown[] = [];
  rows.slice(1).forEach((r, n) => {
    const where = `row ${n + 2}`;
    if (r.length !== CSV_COLUMNS.length) {
      issues.push(`${where}: expected ${CSV_COLUMNS.length} columns, found ${r.length}`);
      return;
    }
    // Spreadsheet formula guard: a field that starts with = + - @ tab or CR must carry the
    // apostrophe the exporter adds. Only the note can hold such text; the apostrophe is removed.
    const f = (i: number): string => {
      const raw = r[i] ?? "";
      if (FORMULA_START_RE.test(raw)) {
        issues.push(
          `${where}: column ${CSV_COLUMNS[i]} starts with "${raw.charAt(0) === "\t" ? "a tab" : raw.charAt(0) === "\r" ? "a carriage return" : raw.charAt(0)}", which spreadsheets can run as a formula; prefix such text with an apostrophe (')`,
        );
        return "";
      }
      return i === 7 ? unescapeCsvField(raw) : raw;
    };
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
  return validateAnnotationFile(
    {
      format: ANNOTATION_FORMAT,
      version: ANNOTATION_VERSION,
      license: meta.license,
      consent: meta.consent,
      dialect: meta.dialect,
      reviewer: meta.reviewer ?? "",
      native_speaker: native === "true" ? true : native === "false" ? false : nativeText,
      reviewer_variety: meta.reviewer_variety ?? "",
      reviewer_variety_note: meta.reviewer_variety_note ?? "",
      exported_at: meta.exported_at ?? "",
      tool: meta.tool ?? "",
      items,
    },
    opts,
  );
}

/**
 * Find object keys that occur twice in the same JSON object. `JSON.parse` lets the last one win
 * silently, which would let a file show one value and import another. Call it on text that
 * `JSON.parse` accepts; keys are compared after unescaping (`"\\u006eative"` equals `"native"`).
 * Returns one message per duplicate, with the path of the object.
 */
export function findDuplicateJsonKeys(text: string): string[] {
  interface Frame {
    keys: Set<string> | null; // null for an array
    index: number; // array: index of the current element
    key: string; // object: the last key read
    expectKey: boolean;
  }
  const found: string[] = [];
  const stack: Frame[] = [];
  /** Where the current object sits: "items[3].proposed", or "the top level". */
  const pathOf = (): string => {
    let path = "";
    stack.forEach((f, n) => {
      if (n === stack.length - 1) return;
      path += f.keys ? (path === "" ? f.key : `.${f.key}`) : `[${f.index}]`;
    });
    return path === "" ? "the top level" : path;
  };
  let i = 0;
  while (i < text.length) {
    const c = text.charAt(i);
    if (c === '"') {
      let j = i + 1;
      while (j < text.length && text.charAt(j) !== '"') j += text.charAt(j) === "\\" ? 2 : 1;
      const top = stack[stack.length - 1];
      if (top?.keys && top.expectKey) {
        let key: string;
        try {
          key = JSON.parse(text.slice(i, j + 1)) as string;
        } catch {
          key = text.slice(i + 1, j);
        }
        if (top.keys.has(key)) {
          found.push(`duplicate key "${escapeForDisplay(key)}" in ${pathOf()}`);
        }
        top.keys.add(key);
        top.key = key;
        top.expectKey = false;
      }
      i = j + 1;
      continue;
    }
    if (c === "{") stack.push({ keys: new Set(), index: 0, key: "", expectKey: true });
    else if (c === "[") stack.push({ keys: null, index: 0, key: "", expectKey: false });
    else if (c === "}" || c === "]") stack.pop();
    else if (c === ",") {
      const top = stack[stack.length - 1];
      if (top?.keys) top.expectKey = true;
      else if (top) top.index++;
    }
    i++;
  }
  return found;
}

/** Parse an annotation file: JSON if it starts with "{", else CSV. Validates everything. */
export function parseAnnotationFile(text: string, opts: ParseOptions = {}): AnnotationFile {
  const t = text.replace(/^\uFEFF/, "");
  if (t.trimStart().startsWith("{")) {
    let raw: unknown;
    try {
      raw = JSON.parse(t);
    } catch (e) {
      throw new AnnotationError([`invalid JSON: ${(e as Error).message}`]);
    }
    const duplicates = findDuplicateJsonKeys(t);
    if (duplicates.length) throw new AnnotationError(duplicates);
    return validateAnnotationFile(raw, opts);
  }
  return parseCsv(t, opts);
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
  /**
   * Set when the pronunciation has a different number of tones than the word has written
   * syllables. Not an error: spoken syllables can differ (པདྨ is two syllables spoken).
   */
  warning?: string;
}

/** Warning for a pronunciation whose tone count differs from the written syllables; else null. */
export function toneCountWarning(word: string, toneCount: number): string | null {
  const written = splitSyllables(word).length;
  if (written === toneCount) return null;
  return `${toneCount} ${toneCount === 1 ? "tone" : "tones"} for ${written} written ${written === 1 ? "syllable" : "syllables"}; spoken syllables can differ, please check`;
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
 * `native_speaker: true`, has a non-empty reviewer handle, declares `reviewer_variety` "lhasa" or
 * "lhasa-diaspora", and the verdict is "right" or "wrong" with a correction. Otherwise a usable
 * item becomes `needs-native-review` (also for a native speaker of another or no declared
 * variety: the entry is still a Lhasa entry, and the declared variety is kept on it). "skip" items and
 * "wrong" items without a correction are ignored.
 *
 * Merge rules, key = dialect + word:
 * - No entry yet: add one (id `<dialect>-NNNNNN` with NNNNNN one more than the highest id in the
 *   lexicon; ids have gaps, so the count of entries is never used).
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
  // New ids continue after the highest id, never after the entry count: ids have gaps.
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
  if (file.native_speaker && file.reviewer !== "") {
    report.warnings.push(nativeClaimWarning(file.reviewer, file.reviewer_variety));
  }
  if (file.native_speaker && file.reviewer !== "" && !canVerifyLhasa(file.reviewer_variety)) {
    report.warnings.push(
      file.reviewer_variety === ""
        ? "native_speaker is true but reviewer_variety is not given: nothing can be native-verified"
        : `reviewer_variety is "${file.reviewer_variety}", not lhasa or lhasa-diaspora: nothing can be native-verified (kept as needs-native-review, with the variety recorded)`,
    );
  }
  const canVerify =
    file.native_speaker && file.reviewer !== "" && canVerifyLhasa(file.reviewer_variety);

  for (const item of file.items) {
    let warning: string | null = null;
    const row = (id: string, status: Status | "", message: string): ReportRow => ({
      word: item.word,
      id,
      status,
      message,
      ...(warning ? { warning } : {}),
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

    warning = toneCountWarning(item.word, pron.tones.length);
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
        ...(file.reviewer_variety ? { reviewer_variety: file.reviewer_variety } : {}),
        ...(file.reviewer_variety_note
          ? { reviewer_variety_note: file.reviewer_variety_note }
          : {}),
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
          `existing ${describe(old)} kept; non-verified annotation says ${pron.thl} ${tonesToString(pron.tones)}`,
        ),
      );
    }
  }

  entries.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  report.issues = validateLexicon("lexicon", entries, [...opts.sources]);
  return { entries, report };
}
