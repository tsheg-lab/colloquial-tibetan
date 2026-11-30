/**
 * Segment a text and pronounce each Tibetan word: `segment` + `g2pWord`.
 */
import { g2pWord, indexLexicon, type G2PResult } from "./g2p.js";
import { segment, toWordSet, type Segment, type SegmentOptions } from "./segment.js";
import { joinSyllables } from "./syllables.js";
import type { LexiconEntry } from "./types.js";

export interface PronounceOptions extends SegmentOptions {
  /** Words (normalized, syllables joined by tsheg) used for segmentation. Optional. */
  dict?: Iterable<string> | Set<string>;
  /**
   * Pronunciation lexicon. Its words are also used for segmentation, so lexicon words are kept
   * together, and its entries override the rules.
   */
  lexicon?: ReadonlyMap<string, LexiconEntry> | readonly LexiconEntry[];
  /** Dialect of the lexicon entries to use. Default "lhasa". */
  dialect?: string;
}

export interface PronouncedSegment {
  segment: Segment;
  /** Only for segments of type "word". */
  g2p?: G2PResult;
}

/**
 * Segment `text` (normalize it first; offsets refer to it) and add a G2P result to every word
 * segment. Non-word segments (punctuation, spaces, other text) have no `g2p`.
 */
export function pronounceText(text: string, opts: PronounceOptions = {}): PronouncedSegment[] {
  const index = opts.lexicon ? indexLexicon(opts.lexicon, opts.dialect) : undefined;
  const words = new Set(toWordSet(opts.dict ?? []));
  if (index) for (const w of index.keys()) words.add(w);
  const segOpts: SegmentOptions = opts.maxSyllables ? { maxSyllables: opts.maxSyllables } : {};
  return segment(text, words, segOpts).map((seg) => {
    if (seg.type !== "word") return { segment: seg };
    const g2p = g2pWord(
      joinSyllables(seg.syllables),
      index ? { lexicon: index, ...(opts.dialect ? { dialect: opts.dialect } : {}) } : {},
    );
    return { segment: seg, g2p };
  });
}
