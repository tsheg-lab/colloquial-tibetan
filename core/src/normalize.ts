/**
 * Text normalization for Tibetan.
 *
 * - `normalizeUnicode`: clean-up of Tibetan text (NFC, zero-width characters, tsheg, shad,
 *   whitespace near Tibetan). Idempotent. See its comment for the exact rules. A space after a
 *   tsheg ("ཡ་ ཚན་རིག") is kept as one space and read as a phrase boundary: chat writers type it
 *   instead of a shad. Variant matching never crosses a space, so two short sentences are not
 *   glued into one match. (The alternative, removing the space and remembering where it was only
 *   during the first normalization, is not idempotent: the second call would no longer see the
 *   boundary and could match across it.)
 * - `createNormalizer`: `normalizeUnicode` plus replacement of variant spellings by the standard
 *   spelling, using rows of the variant table (data/orthography/variants.tsv), repeated until
 *   the text stops changing (idempotent as well). If the replacements cycle, the result is the
 *   lexicographically smallest state of the cycle and a warning is reported, which keeps
 *   `normalize` idempotent even for a table that is not safe.
 * - `rowFlags`: the AMBIGUOUS:/DISPUTED: note prefixes, which make a row opt-in.
 * - `findChains`: table validation helper for rows whose standard would be rewritten again.
 *
 * Opt-in rows (`includeAmbiguous` / `includeDisputed`) are for SUGGESTIONS ONLY. Rows flagged
 * AMBIGUOUS: or DISPUTED: are skipped by default because they are known to rewrite correct text.
 * A normalizer that includes them is not validated for idempotency or safety: `pnpm data:check`
 * only prints a count of unsafe interactions for that row set (as a warning), its output can be
 * wrong, and it must not be used to rewrite text without a human looking at each change.
 *
 * This file has no dependency on the bundled data; see `default.ts` for a ready-made `normalize`.
 */
import {
  SYLLABLE_CHARS,
  joinSyllables,
  splitSyllables,
  tokenize,
  type Token,
} from "./syllables.js";
import type { Status, VariantRow } from "./types.js";

const TSHEG = "་";
const NGA = "ང";

const S = `[${SYLLABLE_CHARS}]`;
/** Shad family handled by the shad rules: U+0F0D (།), U+0F0E (༎) and U+0F11 (༑). */
const SH = "[\\u0F0D\\u0F0E\\u0F11]";
/** Blanks removed inside Tibetan phrases: space, tab and NBSP. */
const B = "[ \\t\\u00A0]";

const RE = {
  /** A run of zero-width characters: ZWSP, ZWNJ, ZWJ, word joiner, BOM. */
  zeroWidthRun: /[\u200B-\u200D\u2060\uFEFF]+/g,
  nbTsheg: /༌/g,
  /** Blanks between a syllable (or tsheg) and a following tsheg. */
  blankBeforeTsheg: new RegExp(`(?<=${S}|${TSHEG})${B}+(?=${TSHEG})`, "g"),
  tshegRun: new RegExp(`${TSHEG}{2,}`, "g"),
  /** Blanks between "syllable + tsheg" and the next syllable: a phrase boundary, kept as one space. */
  blankAfterTsheg: new RegExp(`(?<=${S}${TSHEG})${B}+(?=${S})`, "g"),
  blankBeforeShad: new RegExp(`(?<=${S}|${TSHEG})${B}+(?=${SH})`, "g"),
  /** A tsheg between a syllable not ending in ང and a shad. */
  tshegBeforeShad: new RegExp(`(?<=${S})(?<!${NGA})${TSHEG}(?=${SH})`, "g"),
  /** A syllable ending in ང directly followed by a shad. */
  ngaShad: new RegExp(`(?<=${NGA})(?=${SH})`, "g"),
  /** Runs of space/tab that touch a Tibetan character on at least one side. */
  blanksNearTibetan: /(?<=[ༀ-࿿])[ \t]+|[ \t]+(?=[ༀ-࿿])/g,
  tibetanChar: /[ༀ-࿿]/,
  tibetanDigit: /[\u0F20-\u0F33]/,
  /** A character that can begin a syllable: U+0F00 or a base letter U+0F40-U+0F6C. */
  syllableStart: /[ༀཀ-ཬ]/,
  syllableChar: new RegExp(S),
  pictoBefore: /\p{Extended_Pictographic}$/u,
  pictoAfter: /^\p{Extended_Pictographic}/u,
};

/**
 * Zero-width run handling, called with the run and its position in the text.
 * Only runs touching Tibetan (U+0F00-U+0FFF) on at least one side are changed; others (Thai,
 * Khmer, emoji sequences, ...) are returned as they are.
 */
function zeroWidthReplacer(run: string, offset: number, text: string): string {
  const before = text.slice(Math.max(0, offset - 2), offset);
  const after = text.slice(offset + run.length, offset + run.length + 2);
  const prev = before.slice(-1);
  const next = after.slice(0, 1);
  const prevTib = RE.tibetanChar.test(prev);
  const nextTib = RE.tibetanChar.test(next);
  if (!prevTib && !nextTib) return run;
  // A ZWSP between two Tibetan digits separates two numbers; removing it would merge them.
  if (run.includes("\u200B") && RE.tibetanDigit.test(prev) && RE.tibetanDigit.test(next)) {
    return run;
  }
  // A ZWJ/ZWNJ between Tibetan and an emoji may be part of an emoji sequence.
  if (!/\u200B|\u2060|\uFEFF/.test(run)) {
    if ((prevTib && RE.pictoAfter.test(after)) || (nextTib && RE.pictoBefore.test(before))) {
      return run;
    }
  }
  // ZWSP as the only word separator between two syllables: it stands for a tsheg.
  if (run.includes("\u200B") && RE.syllableChar.test(prev) && RE.syllableStart.test(next)) {
    return TSHEG;
  }
  return "";
}

/**
 * Clean up Tibetan text. The result is idempotent: `f(f(x)) === f(x)`.
 *
 * Scope: every rule below acts only on Tibetan (U+0F00-U+0FFF) or on whitespace/zero-width
 * characters that touch Tibetan. Text without Tibetan passes through unchanged apart from NFC.
 * The whole string is never trimmed, and indentation or runs of blanks between non-Tibetan
 * characters are left alone.
 *
 * 1. Zero-width characters (U+200B, U+200C, U+200D, U+2060, U+FEFF). A run of them is removed
 *    if the character just before or just after it is Tibetan; otherwise it is kept (so ZWSP in
 *    Thai or Khmer, ZWJ in emoji, and a BOM before Latin text survive). If the run contains a
 *    ZWSP and sits between a Tibetan syllable character and a base letter (a missing tsheg, e.g.
 *    "ཀ" ZWSP "ཁ"), it becomes a tsheg U+0F0B instead of merging the syllables. A ZWJ/ZWNJ-only
 *    run between Tibetan and an emoji is kept. A run containing a ZWSP between two Tibetan digits
 *    (U+0F20-U+0F33) is kept as it is: removing it would merge "༡" and "༢" into the number "༡༢".
 * 2. Map deprecated U+0F77 and U+0F79 to their recommended canonical sequences, then apply NFC
 *    (to the whole text). NFC decomposes these composition exclusions and singletons, which is
 *    expected: U+0F43, 0F4D, 0F52, 0F57, 0F5C, 0F69, 0F73, 0F75, 0F76, 0F78, 0F81, 0F93, 0F9D,
 *    0FA2, 0FA7, 0FAC, 0FB9 (this is the complete list for U+0F00-U+0FFF; the test suite
 *    checks it against `String.prototype.normalize`).
 * 3. Non-breaking tsheg U+0F0C becomes U+0F0B.
 * 4. Collapse tsheg runs; remove blanks (space, tab, NBSP U+00A0) between a syllable or tsheg and
 *    a following tsheg ("ཀ ་ཁ" becomes "ཀ་ཁ"; "ཀ\u00A0་" becomes "ཀ་"). A run of blanks between
 *    "syllable + tsheg" and the next syllable is NOT removed but becomes one space: "tsheg +
 *    space" is a phrase boundary ("ཡ་ ཚན་རིག", chat style: a space where a shad belongs), and
 *    `createNormalizer` never matches a variant across it. Keeping the space is what makes the
 *    whole pipeline idempotent: deleting it would join the two phrases, and the next call
 *    could then match a variant across them.
 * 5. Shad (U+0F0D །, U+0F0E ༎, U+0F11 ༑): blanks directly after a syllable or tsheg and before
 *    the shad are removed; a tsheg before it is removed except after ང, and ང directly followed
 *    by shad gets its tsheg ("ཀ་།" → "ཀ།", "ང།" → "ང་།", "ང༎" → "ང་༎"). Other punctuation
 *    (double shad, ༄༅ ...) is left alone; a blank between two shads is kept.
 * 6. Runs of space/tab that touch a Tibetan character are collapsed to one space. A tab there
 *    becomes a space. Newlines and NBSP elsewhere are kept; nothing is trimmed.
 */
export function normalizeUnicode(text: string): string {
  let t = text.replace(RE.zeroWidthRun, zeroWidthReplacer);
  t = t.replace(/ཷ/g, "ྲཱྀ").replace(/ཹ/g, "ླཱྀ");
  t = t.normalize("NFC");
  t = t.replace(RE.nbTsheg, TSHEG);
  t = t
    .replace(RE.blankBeforeTsheg, "")
    .replace(RE.tshegRun, TSHEG)
    .replace(RE.blankAfterTsheg, " ");
  t = t.replace(RE.blankBeforeShad, "").replace(RE.tshegBeforeShad, "").replace(RE.ngaShad, TSHEG);
  return t.replace(RE.blanksNearTibetan, " ");
}

/** The most passes of the variant replacement that `normalize` applies (see `Normalizer`). */
export const MAX_PASSES = 4;

/**
 * Passes after which the search for a repeating text is given up. Past `MAX_PASSES` passes the
 * result is fixed, but the normalizer keeps looking for a cycle up to this many passes, because a
 * cycle with a short lead-in would otherwise return a state that is not stable under `normalize`.
 */
const CYCLE_SEARCH_PASSES = 32;

/** One replacement made by a normalizer. */
export interface Change {
  from: string;
  to: string;
  rowId: string;
  status: Status;
  /** 1-based number of the replacement pass in which this change was made. */
  pass: number;
  /**
   * Start offset (inclusive) of `from` in the text that pass scanned. For pass 1 that is the
   * unicode-normalized input; for later passes it is the unicode-normalized output of the
   * previous pass. Offsets of different passes therefore refer to different texts.
   */
  start: number;
  /** End offset (exclusive), same text as `start`. */
  end: number;
}

export interface NormalizeReport {
  /**
   * The normalized text. It is a fixpoint: normalizing it again changes nothing. The exception
   * is a text that did not settle (see `warnings`) and was cut off at `MAX_PASSES`.
   */
  text: string;
  /**
   * All replacements of all passes, in pass order and then text order. If the text cycled, the
   * replacements made until the repeat was noticed; `text` is then not the result of replaying
   * them.
   */
  changes: Change[];
  /** Number of passes that changed something (0 if the table matched nothing). */
  passes: number;
  /**
   * Set if the text did not settle, which means the table is unsafe for this text:
   * - a cycle (the text returned to an earlier state): `text` is the lexicographically smallest
   *   (by UTF-16 code units) state of the cycle, so that normalizing it again returns it;
   * - still changing after `MAX_PASSES` passes: `text` is the result of pass `MAX_PASSES`, which
   *   is not a fixpoint.
   */
  warnings: string[];
}

export interface NormalizerOptions {
  /** Only rows of this dialect are used. Default "lhasa". */
  dialect?: string;
  /**
   * Also use rows whose note starts with "AMBIGUOUS:". Default false.
   *
   * For suggestions only: such rows rewrite correct text, and a normalizer that uses them is not
   * validated for idempotency or safety (see the header of this file).
   */
  includeAmbiguous?: boolean;
  /**
   * Also use rows whose note starts with "DISPUTED:". Default false.
   *
   * For suggestions only: the standard choice of these rows is open, and a normalizer that uses
   * them is not validated for idempotency or safety (see the header of this file).
   */
  includeDisputed?: boolean;
}

export interface Normalizer {
  normalize(text: string): string;
  normalizeWithReport(text: string): NormalizeReport;
  /**
   * `normalizeWithReport` for text that `normalizeUnicode` would leave unchanged, which skips the
   * first clean-up. Meant for the data validator, which probes millions of strings made of
   * normalized table cells. For any other text the result may differ from `normalizeWithReport`.
   */
  normalizeCleanWithReport(text: string): NormalizeReport;
}

const DEFAULT_DIALECT = "lhasa";

/** Flags carried in the `note` column: a note starting with "AMBIGUOUS:" or "DISPUTED:". */
export function rowFlags(row: Pick<VariantRow, "note">): { ambiguous: boolean; disputed: boolean } {
  return {
    ambiguous: row.note.startsWith("AMBIGUOUS:"),
    disputed: row.note.startsWith("DISPUTED:"),
  };
}

/** Syllable-sequence key of a spelling: syllables joined by tsheg. Used for matching and dedup. */
export function variantKey(spelling: string): string {
  return joinSyllables(splitSyllables(normalizeUnicode(spelling)));
}

interface UsableRow {
  row: VariantRow;
  key: string;
  to: string;
}

/**
 * The rows a normalizer built with `opts` would use, in table order: of the right dialect, not
 * flagged (unless included), with a non-empty key that differs from the standard. If two rows
 * have the same variant key, the first wins.
 */
function selectRows(rows: readonly VariantRow[], opts: NormalizerOptions): UsableRow[] {
  const dialect = opts.dialect ?? DEFAULT_DIALECT;
  const seen = new Set<string>();
  const out: UsableRow[] = [];
  for (const row of rows) {
    if (row.dialect !== dialect) continue;
    const flags = rowFlags(row);
    if (flags.ambiguous && !opts.includeAmbiguous) continue;
    if (flags.disputed && !opts.includeDisputed) continue;
    const key = variantKey(row.variant);
    const to = normalizeUnicode(row.standard);
    if (key === "" || key === to || seen.has(key)) continue;
    seen.add(key);
    out.push({ row, key, to });
  }
  return out;
}

/** Rows that `createNormalizer(rows, opts)` would apply (same filtering, same first-wins). */
export function appliedRows(
  rows: readonly VariantRow[],
  opts: NormalizerOptions = {},
): VariantRow[] {
  return selectRows(rows, opts).map((u) => u.row);
}

/**
 * Build a normalizer from variant rows.
 *
 * Text is first passed through `normalizeUnicode`. Then variants are replaced by standards in
 * passes. Within one pass, replacement is one left-to-right scan, longest match first, where a
 * match is a sequence of whole syllables joined by single tshegs. Matches never start or end
 * inside a syllable and never span punctuation, spaces (including "tsheg + space", which stays in
 * the text) or other text. Output of a pass is not
 * rescanned within that pass, but the next pass scans it again (after `normalizeUnicode`), until
 * a pass changes nothing. This makes `normalize` idempotent even when a standard is the variant
 * of another row, or when a replacement creates a new match across a row boundary. At most
 * `MAX_PASSES` passes are applied; if the text would still change, the result of the last pass is
 * returned and `normalizeWithReport` adds a warning. Every intermediate text is remembered: if one
 * comes back (rows that undo each other), the result is the lexicographically smallest text of
 * the cycle, with a warning. Normalizing that text starts inside the same cycle and returns it
 * again, so `normalize` stays idempotent for cycles of any length.
 *
 * Rows of another dialect are skipped, as are rows flagged "AMBIGUOUS:" or "DISPUTED:" in the
 * note (unless `includeAmbiguous` / `includeDisputed`) and rows whose variant equals their
 * standard. If two usable rows have the same variant, the first wins.
 */
export function createNormalizer(
  rows: readonly VariantRow[],
  opts: NormalizerOptions = {},
): Normalizer {
  const index = new Map<string, UsableRow>();
  let maxLen = 0;
  for (const u of selectRows(rows, opts)) {
    index.set(u.key, u);
    maxLen = Math.max(maxLen, splitSyllables(u.key).length);
  }

  /** One replacement pass over already unicode-normalized text. */
  function scan(text: string, pass: number): { text: string; changes: Change[] } {
    const changes: Change[] = [];
    let out = "";
    let copied = 0;
    for (const run of syllableRuns(tokenize(text))) {
      let i = 0;
      while (i < run.length) {
        const first = run[i] as Token;
        let matched = false;
        for (let len = Math.min(maxLen, run.length - i); len >= 1; len--) {
          const start = first.start;
          const end = (run[i + len - 1] as Token).end;
          const hit = index.get(text.slice(start, end));
          if (!hit) continue;
          out += text.slice(copied, start) + hit.to;
          copied = end;
          changes.push({
            from: text.slice(start, end),
            to: hit.to,
            rowId: hit.row.id,
            status: hit.row.status,
            pass,
            start,
            end,
          });
          i += len;
          matched = true;
          break;
        }
        if (!matched) i++;
      }
    }
    return { text: out + text.slice(copied), changes };
  }

  function normalizeWithReport(input: string): NormalizeReport {
    return normalizeCleanWithReport(normalizeUnicode(input));
  }

  function normalizeCleanWithReport(start: string): NormalizeReport {
    const changes: Change[] = [];
    const warnings: string[] = [];
    let passes = 0;
    if (index.size === 0) return { text: start, changes, passes, warnings };
    /** Texts after 0, 1, 2, ... passes. */
    const states = [start];
    let current = start;
    /** Rows that changed text in the first pass past `MAX_PASSES`. */
    let capRows: string[] | undefined;
    let cycle: string[] | undefined;
    for (let pass = 1; pass <= CYCLE_SEARCH_PASSES; pass++) {
      const result = scan(current, pass);
      if (result.changes.length === 0) break;
      if (pass <= MAX_PASSES) {
        changes.push(...result.changes);
        passes = pass;
      } else if (pass === MAX_PASSES + 1) {
        capRows = [...new Set(result.changes.map((c) => c.rowId))];
      }
      current = normalizeUnicode(result.text);
      const seen = states.indexOf(current);
      if (seen >= 0) {
        cycle = states.slice(seen);
        break;
      }
      states.push(current);
    }
    if (cycle) {
      const rows = [...new Set(changes.map((c) => c.rowId))];
      const smallest = cycle.reduce((a, b) => (b < a ? b : a));
      warnings.push(
        `text cycles through ${cycle.length} state(s) (rows ${rows.join(", ")}); the result is the smallest of them`,
      );
      return { text: smallest, changes, passes, warnings };
    }
    if (capRows) {
      warnings.push(
        `text still changed after ${MAX_PASSES} passes (rows ${capRows.join(", ")}); result is not a fixpoint`,
      );
      return { text: states[MAX_PASSES] as string, changes, passes, warnings };
    }
    return { text: current, changes, passes, warnings };
  }

  return {
    normalize: (text) => normalizeWithReport(text).text,
    normalizeWithReport,
    normalizeCleanWithReport,
  };
}

/**
 * Group tokens into runs of syllables separated by exactly one tsheg each, e.g. "ཁོ་ཡོ་རེ" is one
 * run of three syllables. Anything else (shad, space, other text, a double tsheg) ends a run.
 * A tsheg after the last syllable of a run is not part of the run.
 */
function syllableRuns(tokens: readonly Token[]): Token[][] {
  const runs: Token[][] = [];
  let run: Token[] = [];
  for (let k = 0; k < tokens.length; k++) {
    const tok = tokens[k] as Token;
    if (tok.type === "syllable") {
      run.push(tok);
      continue;
    }
    const next = tokens[k + 1];
    if (tok.type === "tsheg" && run.length > 0 && next?.type === "syllable") continue;
    if (run.length > 0) runs.push(run);
    run = [];
  }
  if (run.length > 0) runs.push(run);
  return runs;
}

/** A row whose standard spelling would be rewritten again by another (or the same) row. */
export interface Chain {
  row: VariantRow;
  /** The row whose variant occurs in `row.standard`. */
  via: VariantRow;
  /** True if `row.standard` is exactly `via.variant`; false if it only contains it. */
  exact: boolean;
}

/**
 * Report rows whose standard is, or contains (at syllable boundaries), the variant of another row
 * of the same dialect, or of the row itself. Such rows make normalization depend on the order of
 * application and can break idempotency. Rows with variant equal to standard are ignored.
 */
export function findChains(rows: readonly VariantRow[]): Chain[] {
  const byVariant = new Map<string, VariantRow>();
  let maxLen = 0;
  const live = rows.filter((r) => variantKey(r.variant) !== variantKey(r.standard));
  for (const r of live) {
    const id = `${r.dialect}\u0000${variantKey(r.variant)}`;
    if (!byVariant.has(id)) byVariant.set(id, r);
    maxLen = Math.max(maxLen, splitSyllables(r.variant).length);
  }
  const chains: Chain[] = [];
  for (const row of live) {
    const sylls = splitSyllables(normalizeUnicode(row.standard));
    const seen = new Set<VariantRow>();
    for (let i = 0; i < sylls.length; i++) {
      for (let len = 1; len <= Math.min(maxLen, sylls.length - i); len++) {
        const via = byVariant.get(`${row.dialect}\u0000${joinSyllables(sylls.slice(i, i + len))}`);
        if (!via || seen.has(via)) continue;
        seen.add(via);
        chains.push({ row, via, exact: len === sylls.length });
      }
    }
  }
  return chains;
}
