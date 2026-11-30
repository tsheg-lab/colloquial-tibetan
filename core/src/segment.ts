/**
 * Dictionary-based word segmentation for Tibetan text.
 *
 * The text is first cut into tokens by `tokenize` (see syllables.ts). Each run of syllables
 * joined by single tshegs is then segmented by greedy longest match against a dictionary of
 * words (syllables joined by tsheg). Syllables not covered by any dictionary word become
 * one-syllable words with `inDict: false`.
 *
 * The caller normalizes the text first (`normalizeUnicode` / `normalize`); offsets refer to the
 * string that is passed in, not to any earlier version of it. Normalization can delete or replace
 * characters (zero-width characters, blanks, repeated tshegs, variant spellings), so a caller that
 * must point back into the original page text (the browser extension) has to either segment the
 * text exactly as it is in the page (offsets are then valid in the page, but zero-width characters
 * and similar noise split words), or keep its own map from normalized to original offsets. The segments cover the input exactly: concatenating `text` of all
 * segments gives the input back. A tsheg that follows a word belongs to that word's `text`
 * (but not to its `syllables`).
 */
import { normalizeUnicode } from "./normalize.js";
import { joinSyllables, splitSyllables, tokenize, type Token } from "./syllables.js";

export type SegmentType = "word" | "punct" | "space" | "other";

export interface Segment {
  /** The exact slice of the input, `text.slice(start, end)`; for words including a trailing tsheg. */
  text: string;
  /** Syllables of a word segment (empty for other types). */
  syllables: string[];
  /** Start offset (inclusive). */
  start: number;
  /** End offset (exclusive). */
  end: number;
  /** True if the word was found in the dictionary (always false for non-words). */
  inDict: boolean;
  type: SegmentType;
}

export interface SegmentOptions {
  /** Longest dictionary word tried, in syllables. Default 6. */
  maxSyllables?: number;
}

const DEFAULT_MAX_SYLLABLES = 6;

/** Anything that can say whether a normalized word is in the dictionary (a Set, a Map keyed by word ...). */
export interface WordLookup {
  has(word: string): boolean;
}

/** A segmentation dictionary: a collection of normalized words, or a lookup object. */
export type WordDict = Iterable<string> | WordLookup;

/**
 * A lookup for a dictionary of normalized words (syllables joined by tsheg). A `Set`, a `Map`
 * keyed by word or any object with `has` is used as is and is NOT normalized: its words must
 * already be normalized (use `joinSyllables(splitSyllables(normalizeUnicode(w)))`). Any other
 * iterable of words is normalized and copied into a new Set.
 */
export function toWordSet(dict: WordDict): WordLookup {
  if (dict instanceof Set) return dict as ReadonlySet<string>;
  if (typeof (dict as WordLookup).has === "function") return dict as WordLookup;
  const out = new Set<string>();
  for (const w of dict as Iterable<string>) {
    const key = joinSyllables(splitSyllables(normalizeUnicode(w)));
    if (key !== "") out.add(key);
  }
  return out;
}

interface RunEntry {
  syl: Token;
  /** The tsheg directly after the syllable, if any. */
  tsheg?: Token;
}

/**
 * Cut text into word, punctuation, space and other segments. `dict` entries must be normalized
 * words; a `Set` (or any `WordLookup`, e.g. a lexicon index Map) is used as is, so pass one when
 * calling often; any other iterable is normalized and copied on every call.
 */
export function segment(text: string, dict: WordDict, opts: SegmentOptions = {}): Segment[] {
  const words = toWordSet(dict);
  const maxLen = Math.max(1, opts.maxSyllables ?? DEFAULT_MAX_SYLLABLES);
  const tokens = tokenize(text);
  const out: Segment[] = [];

  const pushOther = (type: SegmentType, start: number, end: number): void => {
    const prev = out[out.length - 1];
    if (type === "punct" && prev?.type === "punct" && prev.end === start) {
      prev.end = end;
      prev.text = text.slice(prev.start, end);
      return;
    }
    out.push({ text: text.slice(start, end), syllables: [], start, end, inDict: false, type });
  };

  const segmentRun = (run: RunEntry[]): void => {
    let i = 0;
    while (i < run.length) {
      let len = Math.min(maxLen, run.length - i);
      let inDict = false;
      for (; len >= 1; len--) {
        const key = joinSyllables(run.slice(i, i + len).map((e) => e.syl.text));
        if (words.has(key)) {
          inDict = true;
          break;
        }
      }
      if (!inDict) len = 1;
      const first = run[i] as RunEntry;
      const last = run[i + len - 1] as RunEntry;
      const start = first.syl.start;
      const end = (last.tsheg ?? last.syl).end;
      out.push({
        text: text.slice(start, end),
        syllables: run.slice(i, i + len).map((e) => e.syl.text),
        start,
        end,
        inDict,
        type: "word",
      });
      i += len;
    }
  };

  let k = 0;
  while (k < tokens.length) {
    const tok = tokens[k] as Token;
    if (tok.type === "syllable") {
      const run: RunEntry[] = [];
      let j = k;
      for (;;) {
        const entry: RunEntry = { syl: tokens[j] as Token };
        run.push(entry);
        const t1 = tokens[j + 1];
        if (t1?.type !== "tsheg") break;
        entry.tsheg = t1;
        if (tokens[j + 2]?.type === "syllable") {
          j += 2;
          continue;
        }
        j += 1;
        break;
      }
      segmentRun(run);
      k = j + 1;
    } else if (tok.type === "tsheg" || tok.type === "punct") {
      pushOther("punct", tok.start, tok.end);
      k++;
    } else {
      pushOther(tok.type, tok.start, tok.end);
      k++;
    }
  }
  return out;
}

/** The dictionary form (syllables joined by tsheg) of each word segment of the text. */
export function segmentWords(text: string, dict: WordDict): string[] {
  return segment(text, dict)
    .filter((s) => s.type === "word")
    .map((s) => joinSyllables(s.syllables));
}
