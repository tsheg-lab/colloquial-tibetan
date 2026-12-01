/**
 * An engine over the bundled variant table and sources but NO lexicon, so every pronunciation
 * comes from the rules (code) and no test depends on what the pronunciation lexicon holds.
 *
 * The bundled lexicon grows with every merged contribution (`pnpm lexicon:import`), and a native
 * speaker may correct the pronunciation, status or gloss of a common word such as ཆོས. Tests that
 * assert exact pronunciations or labels therefore use this engine (rules) or an explicit fixture
 * lexicon; tests that use `getEngine()` may only assert properties that hold for any lexicon.
 */
import { loadBundledData } from "../src/data";
import { createLookupEngine, type LookupEngine } from "../src/lookup";
import type { LexiconEntry } from "@colloquial-tibetan/core";

let cached: LookupEngine | undefined;

/** Bundled variants and sources, empty lexicon (rules only). Built once. */
export function rulesEngine(): LookupEngine {
  cached ??= createLookupEngine({ ...loadBundledData(), lexicon: [] });
  return cached;
}

/** Bundled variants and sources with the given fixture lexicon. */
export function engineWithLexicon(lexicon: LexiconEntry[]): LookupEngine {
  return createLookupEngine({ ...loadBundledData(), lexicon });
}
