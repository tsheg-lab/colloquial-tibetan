/** G2P proposal for a word, using the bundled lexicon (so reviewed words override the rules). */
import { g2pWord, type G2PResult } from "@colloquial-tibetan/core";
import { lexicon } from "@colloquial-tibetan/core/data";

const cache = new Map<string, G2PResult>();

export function proposalFor(word: string): G2PResult {
  let r = cache.get(word);
  if (!r) {
    r = g2pWord(word, { lexicon });
    cache.set(word, r);
  }
  return r;
}
