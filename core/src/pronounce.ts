/**
 * Segment a text and pronounce each Tibetan word: `segment` + `g2pWord`.
 *
 * For repeated use build a pronouncer once with `createPronouncer`: it indexes the lexicon and
 * builds the segmentation dictionary a single time. The plain `pronounceText` function does the
 * same on every call and is meant for one-off use.
 */
import { g2pWord, indexLexicon, type G2PResult, type LexiconIndex } from "./g2p.js";
import {
  segment,
  toWordSet,
  type Segment,
  type SegmentOptions,
  type WordDict,
  type WordLookup,
} from "./segment.js";
import { joinSyllables } from "./syllables.js";
import type { LexiconEntry } from "./types.js";

const DEFAULT_MAX_SYLLABLES = 6;
const TSHEG = "་";

export interface PronouncerOptions extends SegmentOptions {
  /**
   * Words (syllables joined by tsheg) used for segmentation. Optional. A `Set`, a `Map` keyed by
   * word or any other iterable of words also sets the default `maxSyllables`; a bare `WordLookup`
   * (only `has`) cannot be iterated, so pass `maxSyllables` yourself if it has words longer than 6.
   */
  dict?: WordDict;
  /**
   * Pronunciation lexicon. Its words are also used for segmentation, so lexicon words are kept
   * together, and its entries override the rules. A `Map` is taken as an index already built
   * (keys are normalized words, see `indexLexicon`).
   */
  lexicon?: LexiconIndex | readonly LexiconEntry[];
  /** Dialect of the lexicon entries to use. Default "lhasa". */
  dialect?: string;
}

export type PronounceOptions = PronouncerOptions;

export interface PronouncedSegment {
  segment: Segment;
  /** Only for segments of type "word". */
  g2p?: G2PResult;
}

export interface Pronouncer {
  /** `g2pWord` with the prebuilt lexicon index. */
  g2p(word: string): G2PResult;
  /**
   * Segment `text` and add a G2P result to every word segment. Non-word segments (punctuation,
   * spaces, other text) have no `g2p`. Offsets refer to `text` as passed in; normalize it first
   * if the text may contain zero-width characters, repeated tshegs or variant spellings, and see
   * the note in segment.ts about mapping offsets back to the original text.
   */
  pronounceText(text: string): PronouncedSegment[];
}

function syllableCount(word: string): number {
  let n = 1;
  for (let i = 0; i < word.length; i++) if (word[i] === TSHEG) n++;
  return n;
}

/**
 * Index the lexicon and build the segmentation dictionary once. `maxSyllables` defaults to the
 * larger of 6 and the longest lexicon or dictionary word (in syllables).
 */
export function createPronouncer(opts: PronouncerOptions = {}): Pronouncer {
  const index = opts.lexicon ? indexLexicon(opts.lexicon, opts.dialect) : undefined;
  const dict = opts.dict ? toWordSet(opts.dict) : undefined;

  let longest = DEFAULT_MAX_SYLLABLES;
  if (index) for (const w of index.keys()) longest = Math.max(longest, syllableCount(w));
  // A Set (the caller's own, or the copy toWordSet made of any other iterable) and a Map keyed by
  // word can be walked; a bare WordLookup cannot, so it needs an explicit `maxSyllables`.
  const listed: Iterable<string> | undefined =
    dict instanceof Set ? dict : dict instanceof Map ? dict.keys() : undefined;
  if (listed) for (const w of listed) longest = Math.max(longest, syllableCount(w));
  const maxSyllables = opts.maxSyllables ?? longest;

  const words: WordLookup =
    index && dict
      ? { has: (w) => index.has(w) || dict.has(w) }
      : (index ?? dict ?? new Set<string>());

  const g2pOpts = index
    ? { lexicon: index, ...(opts.dialect ? { dialect: opts.dialect } : {}) }
    : {};
  return {
    g2p: (word) => g2pWord(word, g2pOpts),
    pronounceText: (text) =>
      segment(text, words, { maxSyllables }).map((seg) =>
        seg.type === "word"
          ? { segment: seg, g2p: g2pWord(joinSyllables(seg.syllables), g2pOpts) }
          : { segment: seg },
      ),
  };
}

/**
 * Segment `text` (normalize it first; offsets refer to it) and add a G2P result to every word
 * segment. One-off convenience for `createPronouncer(opts).pronounceText(text)`; with an array
 * lexicon it indexes the lexicon on every call, so build a pronouncer for repeated use.
 */
export function pronounceText(text: string, opts: PronounceOptions = {}): PronouncedSegment[] {
  return createPronouncer(opts).pronounceText(text);
}
