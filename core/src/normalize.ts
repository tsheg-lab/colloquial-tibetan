/**
 * Text normalization for Tibetan.
 *
 * - `normalizeUnicode`: language-independent clean-up (NFC, zero-width characters, tsheg, shad,
 *   whitespace). Idempotent.
 * - `createNormalizer`: `normalizeUnicode` plus replacement of variant spellings by the standard
 *   spelling, using rows of the variant table (data/orthography/variants.tsv).
 * - `findChains`: table validation helper for rows whose standard would be rewritten again.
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

const TSHEG = "\u0F0B";
const SHAD = "\u0F0D";
const NGA = "\u0F44";

const S = `[${SYLLABLE_CHARS}]`;

const RE = {
  /** Zero-width characters removed everywhere. */
  zeroWidth: /[\u200B\uFEFF\u2060]/g,
  /** ZWNJ/ZWJ runs next to Tibetan (kept elsewhere, e.g. in emoji sequences). */
  joinersNearTibetan: /(?<=[\u0F00-\u0FFF])[\u200C\u200D]+|[\u200C\u200D]+(?=[\u0F00-\u0FFF])/g,
  nbTsheg: /\u0F0C/g,
  /** Blanks between a syllable (or tsheg) and a following tsheg. */
  blankBeforeTsheg: new RegExp(`(?<=${S}|${TSHEG})[ \\t]+(?=${TSHEG})`, "g"),
  tshegRun: new RegExp(`${TSHEG}{2,}`, "g"),
  /** Blanks between "syllable + tsheg" and the next syllable. */
  blankInsidePhrase: new RegExp(`(?<=${S}${TSHEG})[ \\t]+(?=${S})`, "g"),
  blankBeforeShad: new RegExp(`(?<=${S}|${TSHEG})[ \\t]+(?=${SHAD})`, "g"),
  /** A tsheg between a syllable not ending in ང and a shad. */
  tshegBeforeShad: new RegExp(`(?<=${S})(?<!${NGA})${TSHEG}(?=${SHAD})`, "g"),
  /** A syllable ending in ང directly followed by a shad. */
  ngaShad: new RegExp(`(?<=${NGA})(?=${SHAD})`, "g"),
  blanks: /[ \t]+/g,
  lineEdges: /^[ \t]+|[ \t]+(?=\r?$)/gm,
};

/**
 * Clean up Tibetan text. The result is idempotent: `f(f(x)) === f(x)`.
 *
 * 1. Remove U+200B, U+FEFF, U+2060 everywhere; remove U+200C/U+200D next to Tibetan characters.
 * 2. Map deprecated U+0F77 and U+0F79 to their recommended canonical sequences, then apply NFC.
 *    Note that NFC decomposes the composition exclusions U+0F43, U+0F4D, U+0F52, U+0F57, U+0F5C,
 *    U+0F69, U+0F73, U+0F75 and U+0F81; this is expected.
 * 3. Non-breaking tsheg U+0F0C becomes U+0F0B.
 * 4. Collapse tsheg runs; remove blanks before a tsheg and between "syllable + tsheg" and the
 *    next syllable ("ཀ་ ཁ" becomes "ཀ་ཁ").
 * 5. Shad (U+0F0D): no blank before it; a tsheg before it is removed except after ང, and ང
 *    directly followed by shad gets its tsheg ("ཀ་།" → "ཀ།", "ང།" → "ང་།"). Other punctuation
 *    (double shad, ༄༅ ...) is left alone.
 * 6. Blanks (space, tab) are collapsed to one space and trimmed at line edges. Newlines are kept.
 *
 * Non-Tibetan text passes through unchanged apart from NFC and the blank handling.
 */
export function normalizeUnicode(text: string): string {
  let t = text.replace(RE.zeroWidth, "").replace(RE.joinersNearTibetan, "");
  t = t.replace(/\u0F77/g, "\u0FB2\u0F71\u0F80").replace(/\u0F79/g, "\u0FB3\u0F71\u0F80");
  t = t.normalize("NFC");
  t = t.replace(RE.nbTsheg, TSHEG);
  t = t
    .replace(RE.blankBeforeTsheg, "")
    .replace(RE.tshegRun, TSHEG)
    .replace(RE.blankInsidePhrase, "");
  t = t.replace(RE.blankBeforeShad, "").replace(RE.tshegBeforeShad, "").replace(RE.ngaShad, TSHEG);
  return t.replace(RE.blanks, " ").replace(RE.lineEdges, "");
}

/** One replacement made by a normalizer. Offsets refer to the unicode-normalized input. */
export interface Change {
  from: string;
  to: string;
  rowId: string;
  status: Status;
  /** Start offset (inclusive) of `from` in the unicode-normalized input. */
  start: number;
  /** End offset (exclusive). */
  end: number;
}

export interface NormalizerOptions {
  /** Only rows of this dialect are used. Default "lhasa". */
  dialect?: string;
  /** Also use rows whose note starts with "AMBIGUOUS:". Default false. */
  includeAmbiguous?: boolean;
}

export interface Normalizer {
  normalize(text: string): string;
  normalizeWithReport(text: string): { text: string; changes: Change[] };
}

const DEFAULT_DIALECT = "lhasa";

function isAmbiguous(row: VariantRow): boolean {
  return row.note.startsWith("AMBIGUOUS:");
}

/** Syllable-sequence key of a spelling: syllables joined by tsheg. */
function keyOf(spelling: string): string {
  return joinSyllables(splitSyllables(normalizeUnicode(spelling)));
}

/**
 * Build a normalizer from variant rows.
 *
 * Text is first passed through `normalizeUnicode`. Then variants are replaced in one left-to-right
 * pass, longest match first, where a match is a sequence of whole syllables joined by single
 * tshegs. Matches never start or end inside a syllable and never span punctuation, spaces or
 * other text. Replaced output is not rescanned.
 *
 * Rows of another dialect are skipped, as are rows whose note starts with "AMBIGUOUS:" (unless
 * `includeAmbiguous`) and rows whose variant equals their standard. If two usable rows have the
 * same variant, the first wins.
 */
export function createNormalizer(
  rows: readonly VariantRow[],
  opts: NormalizerOptions = {},
): Normalizer {
  const dialect = opts.dialect ?? DEFAULT_DIALECT;
  const index = new Map<string, { row: VariantRow; to: string }>();
  let maxLen = 0;
  for (const row of rows) {
    if (row.dialect !== dialect) continue;
    if (!opts.includeAmbiguous && isAmbiguous(row)) continue;
    const key = keyOf(row.variant);
    const to = normalizeUnicode(row.standard);
    if (key === "" || key === to || index.has(key)) continue;
    index.set(key, { row, to });
    maxLen = Math.max(maxLen, splitSyllables(key).length);
  }

  function normalizeWithReport(input: string): { text: string; changes: Change[] } {
    const text = normalizeUnicode(input);
    if (index.size === 0) return { text, changes: [] };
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

  return {
    normalize: (text) => normalizeWithReport(text).text,
    normalizeWithReport,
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
  const live = rows.filter((r) => keyOf(r.variant) !== keyOf(r.standard));
  for (const r of live) {
    const id = `${r.dialect}\u0000${keyOf(r.variant)}`;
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
