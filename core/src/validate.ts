import { createNormalizer, appliedRows, findChains, variantKey, MAX_PASSES } from "./normalize.js";
import { STATUSES, type LexiconEntry, type SourceInfo, type VariantRow } from "./types.js";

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

function checkCommon(
  file: string,
  id: string,
  row: { source: string; license: string; status: string; dialect: string },
  sources: Map<string, SourceInfo>,
  issues: ValidationIssue[],
): void {
  if (!id) issues.push(err(file, id, "missing id"));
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

/** Whitespace or zero-width characters anywhere in a table cell. */
const CELL_BLANK = /[\s\u200B-\u200D\u2060\uFEFF]/;
/** Trailing tsheg (U+0F0B, U+0F0C) or any shad-like mark (U+0F0D-U+0F12). */
const TRAILING_SEPARATOR = /[\u0F0B-\u0F12]$/;

/** Cells of the variant table are bare syllable sequences: no whitespace, no trailing tsheg/shad. */
function checkCellShape(
  file: string,
  id: string,
  field: string,
  value: string,
  issues: ValidationIssue[],
): void {
  if (CELL_BLANK.test(value)) {
    issues.push(err(file, id, `${field} "${value}" contains whitespace or a zero-width character`));
  }
  if (TRAILING_SEPARATOR.test(value)) {
    issues.push(err(file, id, `${field} "${value}" ends in a tsheg or shad`));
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
  /** Run the pairwise concatenation stability check (slow on big tables). Default true. */
  pairwise?: boolean;
}

/** Longest list of examples quoted in an aggregated warning/error message. */
const EXAMPLES = 8;

/**
 * Checks of how rows interact, for the rows that the default normalizer applies (per dialect):
 *
 * - `findChains`: a standard that is exactly another row's variant is an error; one that only
 *   contains it (at syllable boundaries) is a warning.
 * - Pairwise concatenation: for every ordered pair (A, B) of distinct table strings (variants and
 *   standards of applied rows, unicode-normalized), normalize `A + tsheg + B`. Needing more than
 *   one replacement pass is a warning (aggregated, with the rows that fire in later passes);
 *   not reaching a fixpoint within `MAX_PASSES`, or a result that changes under another
 *   `normalize()`, is an error.
 *
 * Cost is quadratic in the number of distinct strings (about 0.5 million pairs for 400 rows).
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

    const nz = createNormalizer(rows, { dialect });
    const strings = [
      ...new Set(applied.flatMap((r) => [variantKey(r.variant), variantKey(r.standard)])),
    ].filter((x) => x !== "");
    const multi: string[] = [];
    const multiRows = new Set<string>();
    const failed: string[] = [];
    const failedRows = new Set<string>();
    const unstable: string[] = [];
    for (const a of strings) {
      for (const b of strings) {
        const x = `${a}\u0F0B${b}`;
        const r = nz.normalizeWithReport(x);
        if (r.warnings.length > 0) {
          failed.push(x);
          for (const c of r.changes) if (c.pass > 1) failedRows.add(c.rowId);
        } else if (nz.normalize(r.text) !== r.text) {
          unstable.push(x);
        } else if (r.passes > 1) {
          multi.push(x);
          for (const c of r.changes) if (c.pass > 1) multiRows.add(c.rowId);
        }
      }
    }
    const quote = (xs: string[]): string =>
      xs
        .slice(0, EXAMPLES)
        .map((x) => `${x} -> ${nz.normalize(x)}`)
        .join("; ") + (xs.length > EXAMPLES ? `; ... (${xs.length} in total)` : "");
    if (failed.length > 0) {
      issues.push(
        err(
          file,
          `(${dialect} pairs)`,
          `${failed.length} concatenation(s) of two table strings do not reach a fixpoint within ${MAX_PASSES} passes (rows firing in later passes: ${[...failedRows].sort().join(", ")}): ${quote(failed)}`,
        ),
      );
    }
    if (unstable.length > 0) {
      issues.push(
        err(
          file,
          `(${dialect} pairs)`,
          `${unstable.length} concatenation(s) change under a second normalize(): ${quote(unstable)}`,
        ),
      );
    }
    if (multi.length > 0) {
      issues.push(
        warn(
          file,
          `(${dialect} pairs)`,
          `${multi.length} concatenation(s) of two table strings need more than one pass (rows firing in a later pass: ${[...multiRows].sort().join(", ")}); examples: ${quote(multi)}`,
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
    checkCommon(file, r.id, r, srcMap, issues);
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
    checkCommon(file, e.id, e, srcMap, issues);
    checkTibetan(file, e.id, "word", e.word, issues);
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
  }
  return issues;
}
