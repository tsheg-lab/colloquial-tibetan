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
  /** Short English gloss, only from openly licensed sources; empty string if none. */
  gloss_en: string;
  /**
   * Short Chinese (Simplified) gloss; empty string if none. Same rules as `gloss_en`: only from
   * openly licensed sources or written for this project, never copied from a closed dictionary.
   */
  gloss_zh: string;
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

/**
 * The accent / variety a reviewer declares about themselves (a self-declaration, never checked,
 * and never a place: no birthplace or residence is asked for). Ids are stable; labels live in the
 * annotator.
 */
export const REVIEWER_VARIETIES = [
  "lhasa",
  "lhasa-diaspora",
  "tsang",
  "other-u-tsang",
  "kham",
  "amdo",
  "other",
] as const;

export type ReviewerVariety = (typeof REVIEWER_VARIETIES)[number];

/**
 * Varieties whose speakers can make an entry of the Lhasa lexicon `native-verified`. Everyone
 * else's judgments are kept as `needs-native-review`, with the variety recorded, for future
 * dialect support.
 */
export const VERIFYING_VARIETIES: readonly ReviewerVariety[] = ["lhasa", "lhasa-diaspora"];

/** One entry of the pronunciation lexicon (data/lexicon/*.jsonl, one JSON object per line). */
export interface LexiconEntry {
  id: string;
  /** Tibetan word in standard spelling (NFC, syllables joined by tsheg, no trailing tsheg). */
  word: string;
  dialect: Dialect;
  pronunciation: Pronunciation;
  /** English gloss, only from openly licensed sources; empty string if none. */
  gloss_en: string;
  /** Chinese (Simplified) gloss, same rules as `gloss_en`. Optional: absent means none. */
  gloss_zh?: string;
  /**
   * Provenance of `gloss_en` and `gloss_zh`, when it differs from the pronunciation's. A review
   * of the pronunciation says nothing about the gloss, so when an annotation replaces an entry
   * the gloss keeps its own source, license and status here. When a field is absent the entry's
   * own `source`, `license` or `status` apply (backward compatible). `gloss_status` is never
   * `native-verified` (no tool produces that yet).
   */
  gloss_source?: string;
  gloss_license?: string;
  gloss_status?: Status;
  source: string;
  license: string;
  status: Status;
  /** Free-form reviewer handle (e.g. GitHub username) for native-verified entries. */
  reviewer?: string;
  /** ISO date of the review. */
  reviewed_at?: string;
  /** Accent the reviewer declared (see `REVIEWER_VARIETIES`); only set by the annotation import. */
  reviewer_variety?: ReviewerVariety;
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
