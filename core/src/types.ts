/**
 * Shared data model for colloquial-tibetan.
 * The on-disk formats are documented in docs/DATA-FORMAT.md.
 */

/** Review status. Only a human reviewer's annotation may produce "native-verified". */
export type Status = "seed" | "auto" | "needs-native-review" | "native-verified";

export const STATUSES: readonly Status[] = [
  "seed",
  "auto",
  "needs-native-review",
  "native-verified",
] as const;

/** Dialect tag. v1 only ships Lhasa data; the field exists so Amdo and Kham can be added later. */
export type Dialect = "lhasa" | "amdo" | "kham" | (string & {});

/** One row of the variant → standard orthography table (data/orthography/variants.tsv). */
export interface VariantRow {
  id: string;
  /** Spelling as found in the wild (NFC). */
  variant: string;
  /** Spelling recommended by the convention (NFC). */
  standard: string;
  dialect: Dialect;
  /** Category of variation, see docs/DATA-FORMAT.md. */
  kind: string;
  gloss_en: string;
  note: string;
  /** Id of an entry in data/sources.tsv. */
  source: string;
  /** SPDX license identifier of the source. */
  license: string;
  status: Status;
}

/** Lhasa register tone of one syllable: H = high, L = low. */
export type Tone = "H" | "L";

export interface Pronunciation {
  /** THL Simplified Phonetic Transcription written as one word, e.g. "kangyur". */
  thl: string;
  /** One tone per spoken syllable. */
  tones: Tone[];
  /** Optional broad IPA. */
  ipa?: string;
}

/** One entry of the pronunciation lexicon (data/lexicon/*.jsonl, one JSON object per line). */
export interface LexiconEntry {
  id: string;
  /** Tibetan word in standard spelling (NFC, syllables joined by tsheg, no trailing tsheg). */
  word: string;
  dialect: Dialect;
  pronunciation: Pronunciation;
  /** English gloss, only from openly licensed sources; empty string if none. */
  gloss_en: string;
  source: string;
  license: string;
  status: Status;
  /** Free-form reviewer handle (e.g. GitHub username) for native-verified entries. */
  reviewer?: string;
  /** ISO date of the review. */
  reviewed_at?: string;
  note?: string;
}

/** A registered data source (data/sources.tsv). */
export interface SourceInfo {
  id: string;
  name: string;
  license: string;
  url: string;
  note: string;
}
