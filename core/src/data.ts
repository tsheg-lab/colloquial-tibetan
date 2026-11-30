/**
 * Bundled data, compiled from data/ by `pnpm data:build`.
 * Data is licensed CC BY-SA 4.0 (see data/LICENSE); this loader is MIT.
 */
import type { LexiconEntry, SourceInfo, VariantRow } from "./types.js";
import variantsJson from "./generated/variants.json";
import lexiconJson from "./generated/lexicon.json";
import sourcesJson from "./generated/sources.json";

export const variants = variantsJson as VariantRow[];
export const lexicon = lexiconJson as LexiconEntry[];
export const sources = sourcesJson as SourceInfo[];
