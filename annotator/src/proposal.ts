/**
 * G2P proposal for a word, from the pronouncer over the bundled lexicon (`defaultPronouncer`, one
 * shared index), so reviewed words override the rules.
 */
import { toneCountWarning, type G2PResult } from "@colloquial-tibetan/core";
import { defaultPronouncer } from "@colloquial-tibetan/core/default";

const cache = new Map<string, G2PResult>();

export function proposalFor(word: string): G2PResult {
  let r = cache.get(word);
  if (!r) {
    r = defaultPronouncer().g2p(word);
    cache.set(word, r);
  }
  return r;
}

/** Warning if the proposal has another number of tones than the word has written syllables. */
export function proposalToneWarning(word: string): string | null {
  return toneCountWarning(word, proposalFor(word).tones.length);
}
