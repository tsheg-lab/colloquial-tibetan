import {
  MAX_PASSES,
  appliedRows,
  createNormalizer,
  findChains,
  rowFlags,
  variantKey,
  type NormalizerOptions,
} from "./normalize.js";
import { joinSyllables, splitSyllables } from "./syllables.js";
import { forbiddenMarkProblem, loneSurrogate } from "./text.js";
import {
  REVIEWER_VARIETIES,
  STATUSES,
  VERIFYING_VARIETIES,
  type LexiconEntry,
  type SourceInfo,
  type VariantRow,
} from "./types.js";

export interface ValidationIssue {
  file: string;
  id: string;
  message: string;
  /** Errors fail `pnpm data:check`/`data:build`; warnings are only printed. */
  severity: "error" | "warning";
}

/** An error issue. */
function err(file: string, id: string, message: string): ValidationIssue {
  return { file, id, message, severity: "error" };
}

/** A warning issue. */
function warn(file: string, id: string, message: string): ValidationIssue {
  return { file, id, message, severity: "warning" };
}

/** Sources written by the project's AI/rule-based tooling: never `seed` or `native-verified`. */
const MACHINE_SOURCE = /^ct-(draft|g2p)/;

const TIBETAN = /[ༀ-࿿]/;

/** Id of a variant row: "v" and four digits. */
const VARIANT_ID = /^v\d{4}$/;
/** Id of a lexicon entry: lowercase dialect-like prefix, hyphen, six digits. */
const LEXICON_ID = /^[a-z]+-\d{6}$/;
/** Category names: lowercase words joined by hyphens (digits allowed after the first letter). */
const KIND = /^[a-z][a-z0-9]*(-[a-z0-9]+)*$/;

function checkCommon(
  file: string,
  id: string,
  idPattern: RegExp,
  row: { source: string; license: string; status: string; dialect: string },
  sources: Map<string, SourceInfo>,
  issues: ValidationIssue[],
): void {
  if (!id) issues.push(err(file, id, "missing id"));
  else if (!idPattern.test(id)) {
    issues.push(err(file, id, `id "${id}" does not match ${idPattern}`));
  }
  if (!row.dialect) issues.push(err(file, id, "missing dialect"));
  if (!(STATUSES as readonly string[]).includes(row.status)) {
    issues.push(err(file, id, `invalid status "${row.status}"`));
  }
  const src = sources.get(row.source);
  if (!src) {
    issues.push(err(file, id, `unknown source "${row.source}" (register it in data/sources.tsv)`));
  } else if (src.license !== row.license) {
    issues.push(
      err(
        file,
        id,
        `license "${row.license}" does not match source "${row.source}" license "${src.license}"`,
      ),
    );
  }
  if (
    MACHINE_SOURCE.test(row.source) &&
    (row.status === "seed" || row.status === "native-verified")
  ) {
    issues.push(
      err(
        file,
        id,
        `status "${row.status}" is not allowed for machine-written source "${row.source}"; use auto or needs-native-review`,
      ),
    );
  }
}

function checkTibetan(
  file: string,
  id: string,
  field: string,
  value: string,
  issues: ValidationIssue[],
): void {
  if (!value) {
    issues.push(err(file, id, `empty ${field}`));
    return;
  }
  if (value.normalize("NFC") !== value) issues.push(err(file, id, `${field} is not NFC`));
  if (!TIBETAN.test(value)) issues.push(err(file, id, `${field} contains no Tibetan`));
}

/** At least one Chinese (Han) character. */
const HAN = /\p{Script=Han}/u;

/**
 * `gloss_zh` is optional: empty (or absent) is fine. When it has text it must be NFC, a single
 * line (no tab, newline or carriage return) and contain Chinese characters, so an English
 * sentence or a pasted pinyin string cannot end up in the Chinese column.
 */
function checkGlossZh(file: string, id: string, value: unknown, issues: ValidationIssue[]): void {
  if (value === undefined || value === "") return;
  if (typeof value !== "string") {
    issues.push(err(file, id, "gloss_zh must be a string"));
    return;
  }
  if (value.normalize("NFC") !== value) issues.push(err(file, id, "gloss_zh is not NFC"));
  if (/[\t\n\r]/.test(value)) {
    issues.push(err(file, id, "gloss_zh contains a tab or a line break"));
  }
  if (!HAN.test(value)) issues.push(err(file, id, "gloss_zh contains no Chinese characters"));
}

/**
 * The optional provenance of a lexicon entry's glosses (`gloss_source`, `gloss_license`,
 * `gloss_status`): checked like the main ones (registered source, matching license, valid
 * status, no seed/native-verified for machine sources). `gloss_status: native-verified` is
 * rejected because no tool produces it yet. An entry written by the annotation import
 * (`ct-annotation`) that has a gloss must say the gloss's status: the gloss is not the
 * reviewer's work.
 */
function checkGlossProvenance(
  file: string,
  e: LexiconEntry,
  sources: Map<string, SourceInfo>,
  issues: ValidationIssue[],
): void {
  const id = e.id;
  const hasGloss = [e.gloss_en, e.gloss_zh].some((g) => typeof g === "string" && g.trim() !== "");
  const has = (v: unknown): boolean => v !== undefined;
  if (hasGloss && e.source === "ct-annotation" && !has(e.gloss_status)) {
    issues.push(
      err(
        file,
        id,
        'entry from source "ct-annotation" has a gloss but no gloss_status (a review of the pronunciation is not a review of the gloss)',
      ),
    );
  }
  if (!has(e.gloss_source) && !has(e.gloss_license) && !has(e.gloss_status)) return;
  if (!hasGloss) {
    issues.push(err(file, id, "gloss_source, gloss_license or gloss_status without a gloss"));
  }
  const source = e.gloss_source ?? e.source;
  const license = e.gloss_license ?? e.license;
  const status = e.gloss_status ?? e.status;
  if (has(e.gloss_status) && !(STATUSES as readonly string[]).includes(e.gloss_status as string)) {
    issues.push(err(file, id, `invalid gloss_status "${String(e.gloss_status)}"`));
    return;
  }
  if (e.gloss_status === "native-verified") {
    issues.push(
      err(
        file,
        id,
        'gloss_status "native-verified" is not allowed: no tool produces a verified gloss yet',
      ),
    );
  }
  const src = sources.get(source);
  if (!src) {
    issues.push(
      err(file, id, `unknown gloss_source "${source}" (register it in data/sources.tsv)`),
    );
  } else if (src.license !== license) {
    issues.push(
      err(
        file,
        id,
        `gloss_license "${license}" does not match source "${source}" license "${src.license}"`,
      ),
    );
  }
  if (MACHINE_SOURCE.test(source) && (status === "seed" || status === "native-verified")) {
    if (e.gloss_status !== "native-verified") {
      issues.push(
        err(
          file,
          id,
          `gloss status "${status}" is not allowed for machine-written source "${source}"; use auto or needs-native-review`,
        ),
      );
    }
  }
}

/** Whitespace or zero-width characters anywhere in a table cell. */
const CELL_BLANK = /[\s\u200B-\u200D\u2060\uFEFF]/;
/** Trailing tsheg (U+0F0B, U+0F0C) or any shad-like mark (U+0F0D-U+0F12). */
const TRAILING_SEPARATOR = /[\u0F0B-\u0F12]$/;
/** A shad-like mark (U+0F0D-U+0F12) that is not the last character. */
const INNER_SHAD = /[\u0F0D-\u0F12](?!$)/;
const LATIN_OR_DIGIT = /[\p{Script=Latin}0-9]/u;

/**
 * Cells of the variant table are bare syllable sequences: syllables joined by single tshegs, with
 * no leading or trailing tsheg, no shad, no U+0F0C, no Latin letters or digits, and no
 * whitespace or zero-width characters.
 */
function checkCellShape(
  file: string,
  id: string,
  field: string,
  value: string,
  issues: ValidationIssue[],
): void {
  const bad = (what: string): void => {
    issues.push(err(file, id, `${field} "${value}" ${what}`));
  };
  if (CELL_BLANK.test(value)) bad("contains whitespace or a zero-width character");
  if (/^[\u0F0B\u0F0C]/.test(value)) bad("starts with a tsheg");
  if (TRAILING_SEPARATOR.test(value)) bad("ends in a tsheg or shad");
  if (/[\u0F0B\u0F0C]{2}/.test(value)) bad("contains a double tsheg");
  if (INNER_SHAD.test(value)) bad("contains a shad; cells hold syllables only");
  if (value.includes("\u0F0C")) {
    bad("contains the non-breaking tsheg U+0F0C; use the ordinary tsheg U+0F0B");
  }
  if (LATIN_OR_DIGIT.test(value)) bad("contains Latin letters or digits");
  const mark = forbiddenMarkProblem(value);
  if (mark) bad(mark);
}

/**
 * Every text field of a table row must be well-formed UTF-16 (no lone surrogate): such a string
 * is not valid Unicode text, and tools disagree on what to do with it. Nested objects (the
 * pronunciation of a lexicon entry) are checked too.
 */
function checkWellFormed(
  file: string,
  id: string,
  row: object,
  issues: ValidationIssue[],
  prefix = "",
): void {
  for (const [key, value] of Object.entries(row)) {
    if (typeof value === "string") {
      const bad = loneSurrogate(value);
      if (bad) {
        issues.push(
          err(
            file,
            id,
            `${prefix}${key} is not well-formed UTF-16 (lone surrogate ${bad}); remove or replace it`,
          ),
        );
      }
    } else if (key === "pronunciation" && typeof value === "object" && value !== null) {
      checkWellFormed(file, id, value, issues, `${prefix}${key}.`);
    }
  }
}

export function validateSources(rows: SourceInfo[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Set<string>();
  for (const s of rows) {
    if (seen.has(s.id)) issues.push(err("sources.tsv", s.id, "duplicate id"));
    seen.add(s.id);
    if (!s.license) issues.push(err("sources.tsv", s.id, "missing license"));
  }
  return issues;
}

/** Options of `validateVariants`. */
export interface ValidateVariantsOptions {
  /**
   * Run the interaction checks that normalize concatenations of table strings (the pairwise and
   * the substring-join check). Default true. Slow on big tables, about 3 s for 400 rows.
   */
  pairwise?: boolean;
  /**
   * In the concatenation check, also join every table string to every run of syllables taken from
   * inside a table string (both orders), not only to whole table strings. Default true.
   */
  deep?: boolean;
  /**
   * Also run the concatenation check for the opt-in rows (`includeAmbiguous` and
   * `includeDisputed`), reported as one warning with a count and never as an error. Default true.
   */
  optIn?: boolean;
}

/** Longest list of examples quoted in an aggregated warning/error message. */
const EXAMPLES = 8;

/** One concatenation that was normalized by the interaction check. */
interface Probe {
  input: string;
  output: string;
  /** Rows that made a replacement, in the order they fired. */
  rows: string[];
}

/** Outcome of `probeConcatenations`: counts, the first few examples and the rows involved. */
interface ProbeResult {
  inputs: number;
  /** Inputs that cycle or are still changing after `MAX_PASSES` passes. */
  failed: { count: number; examples: Probe[]; rows: Set<string> };
  /** Failed inputs whose returned text changes under another `normalize()`. */
  unstable: { count: number; examples: Probe[]; rows: Set<string> };
  /** Inputs that settle but need more passes than expected (see `probeConcatenations`). */
  slow: { count: number; examples: Probe[]; rows: Set<string> };
}

function bucket(): ProbeResult["failed"] {
  return { count: 0, examples: [], rows: new Set() };
}

function addTo(
  b: ProbeResult["failed"],
  probe: Probe,
  changes: readonly { rowId: string }[],
): void {
  b.count++;
  if (b.examples.length < EXAMPLES) b.examples.push(probe);
  for (const c of changes) b.rows.add(c.rowId);
}

/**
 * Normalize concatenations of table strings with the rows selected by `normOpts`:
 *
 * - every ordered pair (A, B) of distinct table strings (variants and standards of the applied
 *   rows, unicode-normalized) as `A + tsheg + B`; needing more than one pass is "slow";
 * - if `deep`: every table string joined, in both orders, to every contiguous run of syllables
 *   of every table string (duplicates removed); needing more than two passes is "slow". The
 *   pairs above are a subset of these inputs.
 *
 * An input that cycles or does not settle within `MAX_PASSES` passes is "failed".
 *
 * Cost is quadratic in the number of table strings (0.75 million inputs for 300 applied rows,
 * 1.1 million for 400). The inputs are built from normalized cells, so the normalizer skips its
 * first clean-up.
 */
function probeConcatenations(
  rows: readonly VariantRow[],
  normOpts: NormalizerOptions,
  deep: boolean,
): ProbeResult {
  const applied = appliedRows(rows, normOpts);
  const nz = createNormalizer(rows, normOpts);
  const strings = [
    ...new Set(applied.flatMap((r) => [variantKey(r.variant), variantKey(r.standard)])),
  ].filter((x) => x !== "");
  const whole = new Set(strings);
  const partners = new Set(strings);
  if (deep) {
    for (const str of strings) {
      const sylls = splitSyllables(str);
      for (let i = 0; i < sylls.length; i++) {
        for (let j = i + 1; j <= sylls.length; j++) partners.add(joinSyllables(sylls.slice(i, j)));
      }
    }
  }
  const out: ProbeResult = { inputs: 0, failed: bucket(), unstable: bucket(), slow: bucket() };
  const run = (input: string, slowFrom: number): void => {
    out.inputs++;
    const r = nz.normalizeCleanWithReport(input);
    if (r.warnings.length === 0 && r.passes <= slowFrom) return;
    const probe: Probe = {
      input,
      output: r.text,
      rows: [...new Set(r.changes.map((c) => c.rowId))],
    };
    if (r.warnings.length > 0) {
      addTo(out.failed, probe, r.changes);
      if (nz.normalize(r.text) !== r.text) addTo(out.unstable, probe, r.changes);
    } else {
      addTo(out.slow, probe, r.changes);
    }
  };
  for (const a of strings) {
    for (const b of partners) {
      if (whole.has(b)) {
        run(`${a}\u0F0B${b}`, 1);
      } else {
        run(`${a}\u0F0B${b}`, 2);
        run(`${b}\u0F0B${a}`, 2);
      }
    }
  }
  return out;
}

function quote(b: ProbeResult["failed"]): string {
  const shown = b.examples.map((p) => `${p.input} -> ${p.output} [${p.rows.join(", ")}]`);
  return shown.join("; ") + (b.count > shown.length ? `; ... (${b.count} in total)` : "");
}

const sorted = (s: Set<string>): string => [...s].sort().join(", ");

/**
 * Checks of how rows interact, for the rows that the default normalizer applies (per dialect):
 *
 * - `findChains`: a standard that is exactly another row's variant is an error; one that only
 *   contains it (at syllable boundaries) is a warning.
 * - Concatenations (see `ValidateVariantsOptions`): table strings joined by a tsheg to other table
 *   strings, and (deep) to runs of syllables from inside table strings, in both orders. An input
 *   that cycles or does not reach a fixpoint within `MAX_PASSES` passes is an error, quoted with
 *   the rows involved. A whole-string pair needing more than one pass, or a substring join
 *   needing more than two, is a warning (aggregated).
 * - The same concatenation check for the opt-in row set (`includeAmbiguous` + `includeDisputed`),
 *   reported as a single warning with the count of inputs that do not settle. That mode is for
 *   suggestions only and is never an error.
 */
export function validateVariantInteractions(
  rows: readonly VariantRow[],
  opts: ValidateVariantsOptions = {},
): ValidationIssue[] {
  const file = "orthography/variants.tsv";
  const issues: ValidationIssue[] = [];
  const dialects = [...new Set(rows.map((r) => r.dialect))];
  for (const dialect of dialects) {
    const applied = appliedRows(rows, { dialect });
    for (const c of findChains(applied)) {
      const msg = `standard "${c.row.standard}" ${
        c.exact ? "is" : "contains"
      } the variant "${c.via.variant}" of ${c.via === c.row ? "itself" : c.via.id}`;
      issues.push(c.exact ? err(file, c.row.id, msg) : warn(file, c.row.id, msg));
    }
    if (opts.pairwise === false) continue;
    const deep = opts.deep !== false;
    const what = deep
      ? "concatenation(s) of a table string and a table string or a run of syllables inside one"
      : "concatenation(s) of two table strings";
    const id = `(${dialect} ${deep ? "joins" : "pairs"})`;

    const res = probeConcatenations(rows, { dialect }, deep);
    if (res.failed.count > 0) {
      issues.push(
        err(
          file,
          id,
          `${res.failed.count} ${what} do not reach a fixpoint within ${MAX_PASSES} passes or cycle (rows involved: ${sorted(res.failed.rows)}): ${quote(res.failed)}`,
        ),
      );
    }
    if (res.unstable.count > 0) {
      issues.push(
        err(
          file,
          id,
          `${res.unstable.count} ${what} change under a second normalize(): ${quote(res.unstable)}`,
        ),
      );
    }
    if (res.slow.count > 0) {
      issues.push(
        warn(
          file,
          id,
          `${res.slow.count} ${what} need more passes than expected (more than one for two whole table strings, more than two for a join with a run of syllables; rows firing in a later pass: ${sorted(res.slow.rows)}); examples: ${quote(res.slow)}`,
        ),
      );
    }

    if (opts.optIn === false) continue;
    const optIn = { dialect, includeAmbiguous: true, includeDisputed: true };
    if (appliedRows(rows, optIn).length === applied.length) continue;
    const extra = probeConcatenations(rows, optIn, deep);
    if (extra.failed.count > 0 || extra.slow.count > 0) {
      issues.push(
        warn(
          file,
          `(${dialect} opt-in rows)`,
          `with includeAmbiguous and includeDisputed (suggestions only, not validated), ${extra.failed.count} of ${extra.inputs} ${what} do not settle and ${extra.slow.count} need more passes than expected; examples: ${quote(extra.failed.count > 0 ? extra.failed : extra.slow)}`,
        ),
      );
    }
  }
  return issues;
}

export function validateVariants(
  rows: VariantRow[],
  sources: SourceInfo[],
  opts: ValidateVariantsOptions = {},
): ValidationIssue[] {
  const file = "orthography/variants.tsv";
  const srcMap = new Map(sources.map((s) => [s.id, s]));
  const issues: ValidationIssue[] = [];
  const ids = new Set<string>();
  const pairs = new Map<string, string>();
  for (const r of rows) {
    if (ids.has(r.id)) issues.push(err(file, r.id, "duplicate id"));
    ids.add(r.id);
    const key = `${r.dialect}\u0000${variantKey(r.variant)}`;
    const first = pairs.get(key);
    if (first !== undefined) {
      issues.push(
        err(file, r.id, `duplicate variant "${r.variant}" (same as ${first} after normalization)`),
      );
    } else {
      pairs.set(key, r.id);
    }
    checkCommon(file, r.id, VARIANT_ID, r, srcMap, issues);
    checkWellFormed(file, r.id, r, issues);
    checkGlossZh(file, r.id, r.gloss_zh, issues);
    if (!KIND.test(r.kind)) {
      issues.push(
        err(
          file,
          r.id,
          r.kind === ""
            ? "empty kind"
            : `kind "${r.kind}" must be lowercase words joined by hyphens (e.g. "phonetic-respelling")`,
        ),
      );
    }
    const flags = rowFlags(r);
    if ((flags.ambiguous || flags.disputed) && r.status !== "needs-native-review") {
      issues.push(
        err(
          file,
          r.id,
          `note starts with ${flags.ambiguous ? "AMBIGUOUS:" : "DISPUTED:"} but status is "${r.status}"; flagged rows must be needs-native-review`,
        ),
      );
    }
    // Catch near-miss flags: wrong case ("Ambiguous:"), missing colon, or a misspelled prefix in
    // any case ("AMBIGOUS:", "disputd:"). Any of these would silently apply the row by default.
    if (!flags.ambiguous && !flags.disputed && looksLikeFlag(r.note)) {
      issues.push(
        err(
          file,
          r.id,
          `note looks like a flag but does not start with exactly "AMBIGUOUS:" or "DISPUTED:"; the row would be applied by default`,
        ),
      );
    }
    checkTibetan(file, r.id, "variant", r.variant, issues);
    checkTibetan(file, r.id, "standard", r.standard, issues);
    checkCellShape(file, r.id, "variant", r.variant, issues);
    checkCellShape(file, r.id, "standard", r.standard, issues);
    if (r.variant && r.standard && variantKey(r.variant) === variantKey(r.standard)) {
      issues.push(err(file, r.id, `variant equals standard ("${r.variant}")`));
    }
    if (r.status === "native-verified") {
      issues.push(
        err(
          file,
          r.id,
          "variants.tsv rows cannot be native-verified without a reviewer column; use the review workflow",
        ),
      );
    }
  }
  issues.push(...validateVariantInteractions(rows, opts));
  return issues;
}

export function validateLexicon(
  file: string,
  entries: LexiconEntry[],
  sources: SourceInfo[],
): ValidationIssue[] {
  const srcMap = new Map(sources.map((s) => [s.id, s]));
  const issues: ValidationIssue[] = [];
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.id)) issues.push(err(file, e.id, "duplicate id"));
    ids.add(e.id);
    checkCommon(file, e.id, LEXICON_ID, e, srcMap, issues);
    checkWellFormed(file, e.id, e, issues);
    checkGlossZh(file, e.id, e.gloss_zh, issues);
    checkGlossProvenance(file, e, srcMap, issues);
    checkTibetan(file, e.id, "word", e.word, issues);
    checkCellShape(file, e.id, "word", e.word, issues);
    if (!e.pronunciation || typeof e.pronunciation.thl !== "string" || !e.pronunciation.thl) {
      issues.push(err(file, e.id, "missing pronunciation.thl"));
    } else if (
      !Array.isArray(e.pronunciation.tones) ||
      e.pronunciation.tones.some((t) => t !== "H" && t !== "L")
    ) {
      issues.push(err(file, e.id, "pronunciation.tones must be an array of H/L"));
    }
    if (e.status === "native-verified" && (!e.reviewer || !e.reviewed_at)) {
      issues.push(err(file, e.id, "native-verified entries need reviewer and reviewed_at"));
    }
    if (e.reviewer_variety !== undefined) {
      if (!(REVIEWER_VARIETIES as readonly string[]).includes(e.reviewer_variety)) {
        issues.push(
          err(
            file,
            e.id,
            `invalid reviewer_variety "${String(e.reviewer_variety)}" (one of: ${REVIEWER_VARIETIES.join(", ")})`,
          ),
        );
      }
    }
    if (
      e.status === "native-verified" &&
      (e.reviewer_variety === undefined ||
        (REVIEWER_VARIETIES as readonly string[]).includes(e.reviewer_variety)) &&
      !(VERIFYING_VARIETIES as readonly string[]).includes(e.reviewer_variety as string)
    ) {
      issues.push(
        err(
          file,
          e.id,
          e.reviewer_variety === undefined
            ? `native-verified entries need a reviewer_variety of ${VERIFYING_VARIETIES.join(" or ")}`
            : `native-verified entries need a reviewer_variety of ${VERIFYING_VARIETIES.join(" or ")}, not "${String(e.reviewer_variety)}"`,
        ),
      );
    }
    if ("reviewer_variety_note" in e) {
      issues.push(err(file, e.id, "reviewer_variety_note was removed (privacy): delete the field"));
    }
  }
  return issues;
}

/** Edit distance (Levenshtein), small inputs only. */
function editDistance(a: string, b: string): number {
  const prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = prev[0]!;
    prev[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = prev[j]!;
      prev[j] = Math.min(prev[j]! + 1, prev[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = tmp;
    }
  }
  return prev[b.length]!;
}

/**
 * True if a note starts with something that looks like an AMBIGUOUS:/DISPUTED: flag but is not
 * exactly one: a different case, a missing colon, or a word within edit distance 2 of a flag.
 */
export function looksLikeFlag(note: string): boolean {
  if (/^\s*(ambiguous|disputed)\b/i.test(note)) return true;
  const m = /^\s*([A-Za-z]{5,12})\s*:/.exec(note);
  if (!m) return false;
  const word = m[1]!.toUpperCase();
  return ["AMBIGUOUS", "DISPUTED"].some((f) => editDistance(word, f) <= 2);
}
