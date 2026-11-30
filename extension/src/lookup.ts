/**
 * Pure lookup logic shared by the page popover and the toolbar popup: turn a string into a
 * `LookupResult` (normalized spelling, per-word pronunciation, honest gloss). No DOM, no
 * `chrome.*`, so it is tested with vitest.
 *
 * Everything comes from data bundled in `@colloquial-tibetan/core` (CC BY-SA 4.0 data, MIT code).
 * Nothing here touches the network.
 *
 * Honesty rules the result carries:
 * - a word is "machine-generated, not reviewed" unless its lexicon entry is `native-verified`;
 * - a gloss is only shown when a bundled row has one, and is labelled "draft gloss (unreviewed)"
 *   unless that row is `native-verified`; otherwise `gloss` is undefined (the UI says
 *   "No open dictionary entry yet"). Nothing is ever invented.
 */
import {
  canonicalWord,
  createNormalizer,
  createPronouncer,
  hasTibetan,
  indexLexicon,
  segment,
  tokenize,
  type LexiconEntry,
  type Normalizer,
  type Pronouncer,
  type Segment,
  type SourceInfo,
  type Status,
  type Tone,
  type VariantRow,
} from "@colloquial-tibetan/core";
import { loadBundledData } from "./data";

/** Longest selection handled, in Tibetan syllables. The rest is cut and the result says so. */
export const MAX_SYLLABLES = 200;
/** Raw characters looked at before tokenizing at all (guards against selecting a whole book). */
const MAX_CHARS = 20000;

/** The six words every G2P must get right (see the project spec). Always in the dictionary. */
const TEST_WORDS: readonly string[] = ["བཀའ་འགྱུར", "དགེ་འདུན", "ཨ་མདོ", "ཆུ་བོ", "སྐད་ཆ", "ཆོས"];

export const LABEL_UNREVIEWED = "machine-generated, not reviewed";
export const LABEL_VERIFIED = "native-verified";
export const LABEL_DRAFT_GLOSS = "draft gloss (unreviewed)";
export const LABEL_VERIFIED_GLOSS = "gloss (native-verified)";
export const LABEL_NO_GLOSS = "No open dictionary entry yet";
export const FOOTER = "Data CC BY-SA 4.0 · colloquial-tibetan";

export interface LookupData {
  variants: readonly VariantRow[];
  lexicon: readonly LexiconEntry[];
  sources: readonly SourceInfo[];
}

/** One spelling change made by the normalizer, with the status of the table row behind it. */
export interface ChangeView {
  from: string;
  to: string;
  rowId: string;
  /** Status of the variant-table row: auto and needs-native-review are the common ones. */
  status: Status;
  /** Category of variation (e.g. "auxiliary"), from the table row. */
  kind: string;
  /** Note of the table row, if any. */
  note: string;
}

export interface GlossView {
  text: string;
  /** "draft gloss (unreviewed)" unless native-verified. */
  label: string;
  status: Status;
  verified: boolean;
  /** "variant-table" (data/orthography) or "lexicon" (data/lexicon). */
  origin: "variant-table" | "lexicon";
  /** Source id, source name and SPDX license of the row the gloss comes from. */
  source: string;
  sourceName: string;
  license: string;
}

export interface SyllableView {
  tibetan: string;
  thl: string;
  tone: Tone;
}

export interface WordView {
  /** The word in standard spelling (NFC, no trailing tsheg). */
  tibetan: string;
  thl: string;
  tones: Tone[];
  syllables: SyllableView[];
  confidence: "high" | "medium" | "low";
  method: "lexicon" | "rules";
  /** Status of the lexicon entry (method "lexicon" only). */
  status?: Status;
  /** True only for a native-verified lexicon entry. */
  verified: boolean;
  /** "machine-generated, not reviewed" or "native-verified". */
  reviewLabel: string;
  /** In the segmentation dictionary (a known word) rather than a lone syllable. */
  known: boolean;
  warnings: string[];
  /** Absent when no bundled open data has a meaning for this word. */
  gloss?: GlossView;
}

export interface LookupResult {
  /** At least one Tibetan character in the input. */
  hasTibetan: boolean;
  /** The text that was analysed: the Tibetan part of the input, cut at MAX_SYLLABLES. */
  input: string;
  /** Unicode clean-up and variant replacement of `input`. */
  normalized: string;
  /** `normalized === input`. */
  unchanged: boolean;
  changes: ChangeView[];
  warnings: string[];
  words: WordView[];
  /** Syllables in the (uncut) Tibetan part of the input. */
  totalSyllables: number;
  /** The input was longer than `maxSyllables`; only the first part is shown. */
  truncated: boolean;
  maxSyllables: number;
}

export interface LookupOptions {
  maxSyllables?: number;
}

export interface LookupEngine {
  lookup(text: string, opts?: LookupOptions): LookupResult;
  /**
   * Segment `text` exactly as given (no normalization, offsets stay valid in the page text).
   * The dictionary includes variant spellings, so a colloquial word such as ཡོ་རེ stays together.
   */
  segmentRaw(text: string): Segment[];
}

const STATUS_RANK: Record<Status, number> = {
  "native-verified": 0,
  seed: 1,
  auto: 2,
  "needs-native-review": 3,
};

const LICENSE_LABELS: Readonly<Record<string, string>> = {
  "CC-BY-SA-4.0": "CC BY-SA 4.0",
  "CC-BY-4.0": "CC BY 4.0",
  CC0: "CC0",
  "CC0-1.0": "CC0 1.0",
  MIT: "MIT",
};

/** "CC-BY-SA-4.0" → "CC BY-SA 4.0". Unknown ids are shown as they are. */
export function licenseLabel(spdx: string): string {
  return LICENSE_LABELS[spdx] ?? spdx;
}

const STATUS_LABELS: Readonly<Record<Status, string>> = {
  seed: "seed",
  auto: "auto",
  "needs-native-review": "needs native review",
  "native-verified": "native-verified",
};

/** Human-readable status, e.g. "needs native review". */
export function statusLabel(status: Status): string {
  return STATUS_LABELS[status] ?? status;
}

/** True for a status that only a native speaker's review can produce. */
export function isVerified(status: Status | undefined): boolean {
  return status === "native-verified";
}

/**
 * The Tibetan part of `text` (from the first to the last Tibetan character, so surrounding
 * English is dropped), cut after `max` syllables. Also reports how many syllables there were.
 */
export function capTibetan(
  text: string,
  max: number,
): { text: string; totalSyllables: number; truncated: boolean } {
  const first = text.search(/[ༀ-࿿]/);
  if (first < 0) return { text: "", totalSyllables: 0, truncated: false };
  let s = text.slice(first, first + MAX_CHARS);
  const charsCut = text.length - first > MAX_CHARS;
  const tokens = tokenize(s);
  let total = 0;
  let cutAt = -1;
  for (const tok of tokens) {
    if (tok.type !== "syllable") continue;
    total++;
    if (total === max) cutAt = tok.end;
  }
  const truncated = total > max || charsCut;
  if (total > max && cutAt >= 0) s = s.slice(0, cutAt);
  // Trim trailing non-Tibetan text (English after the last Tibetan character).
  let end = s.length;
  while (end > 0 && !/[ༀ-࿿]/.test(s.charAt(end - 1))) end--;
  s = s.slice(0, end);
  return { text: s, totalSyllables: total, truncated };
}

/** Build a lookup engine over `data`. Everything heavy is built on first use, once. */
export function createLookupEngine(data: LookupData): LookupEngine {
  let normalizer: Normalizer | undefined;
  let pronouncer: Pronouncer | undefined;
  let rawDict: Set<string> | undefined;
  let rawMax = 6;
  let rowsById: Map<string, VariantRow> | undefined;
  let glossByWord: Map<string, VariantRow> | undefined;
  let lexIndex: ReadonlyMap<string, LexiconEntry> | undefined;
  const sourceNames = new Map(data.sources.map((s) => [s.id, s.name]));

  const lhasa = (): VariantRow[] => data.variants.filter((v) => v.dialect === "lhasa");

  function init(): void {
    if (normalizer) return;
    normalizer = createNormalizer(data.variants);
    lexIndex = indexLexicon(data.lexicon);
    rowsById = new Map(data.variants.map((v) => [v.id, v]));

    const standards = new Set<string>(TEST_WORDS.map(canonicalWord));
    for (const e of data.lexicon) if (e.dialect === "lhasa") standards.add(canonicalWord(e.word));
    const variantWords = new Set<string>();
    glossByWord = new Map();
    for (const row of lhasa()) {
      const std = canonicalWord(row.standard);
      if (std === "") continue;
      standards.add(std);
      // Variants of flagged (AMBIGUOUS:/DISPUTED:) rows are often real words or cross word
      // boundaries, so they are left out of segmentation, as in core's defaultDictionary().
      const v = canonicalWord(row.variant);
      if (v !== "" && !/^(AMBIGUOUS|DISPUTED):/.test(row.note)) variantWords.add(v);
      if (row.gloss_en.trim() === "") continue;
      const prev = glossByWord.get(std);
      if (!prev || STATUS_RANK[row.status] < STATUS_RANK[prev.status]) glossByWord.set(std, row);
    }
    pronouncer = createPronouncer({ dict: standards, lexicon: data.lexicon });
    rawDict = new Set([...standards, ...variantWords]);
    for (const w of rawDict) rawMax = Math.max(rawMax, w.split("་").length);
  }

  function glossFor(word: string): GlossView | undefined {
    const entry = lexIndex?.get(word);
    if (entry && entry.gloss_en.trim() !== "") {
      return makeGloss(entry.gloss_en, entry.status, "lexicon", entry.source, entry.license);
    }
    const row = glossByWord?.get(word);
    if (row) return makeGloss(row.gloss_en, row.status, "variant-table", row.source, row.license);
    return undefined;
  }

  function makeGloss(
    text: string,
    status: Status,
    origin: GlossView["origin"],
    source: string,
    license: string,
  ): GlossView {
    const verified = isVerified(status);
    return {
      text: text.trim(),
      label: verified ? LABEL_VERIFIED_GLOSS : LABEL_DRAFT_GLOSS,
      status,
      verified,
      origin,
      source,
      sourceName: sourceNames.get(source) ?? source,
      license,
    };
  }

  function lookup(text: string, opts: LookupOptions = {}): LookupResult {
    const max = opts.maxSyllables ?? MAX_SYLLABLES;
    if (!hasTibetan(text)) {
      return {
        hasTibetan: false,
        input: "",
        normalized: "",
        unchanged: true,
        changes: [],
        warnings: [],
        words: [],
        totalSyllables: 0,
        truncated: false,
        maxSyllables: max,
      };
    }
    init();
    const capped = capTibetan(text, max);
    const report = (normalizer as Normalizer).normalizeWithReport(capped.text);
    const changes: ChangeView[] = report.changes.map((c) => {
      const row = rowsById?.get(c.rowId);
      return {
        from: c.from,
        to: c.to,
        rowId: c.rowId,
        status: c.status,
        kind: row?.kind ?? "",
        note: row?.note ?? "",
      };
    });
    const words: WordView[] = [];
    for (const p of (pronouncer as Pronouncer).pronounceText(report.text)) {
      if (p.segment.type !== "word" || !p.g2p) continue;
      const g = p.g2p;
      const verified = g.method === "lexicon" && isVerified(g.status);
      const gloss = glossFor(g.word);
      words.push({
        tibetan: g.word,
        thl: g.thl,
        tones: g.tones,
        syllables: g.syllables.map((s) => ({ tibetan: s.tibetan, thl: s.thl, tone: s.tone })),
        confidence: g.confidence,
        method: g.method,
        ...(g.status ? { status: g.status } : {}),
        verified,
        reviewLabel: verified ? LABEL_VERIFIED : LABEL_UNREVIEWED,
        known: p.segment.inDict,
        warnings: g.warnings,
        ...(gloss ? { gloss } : {}),
      });
    }
    return {
      hasTibetan: true,
      input: capped.text,
      normalized: report.text,
      unchanged: report.text === capped.text,
      changes,
      warnings: report.warnings,
      words,
      totalSyllables: capped.totalSyllables,
      truncated: capped.truncated,
      maxSyllables: max,
    };
  }

  function segmentRaw(text: string): Segment[] {
    init();
    return segment(text, rawDict as Set<string>, { maxSyllables: rawMax });
  }

  return { lookup, segmentRaw };
}

let shared: LookupEngine | undefined;

/**
 * The one engine per page / popup. Nothing is parsed or built until the first call, which happens
 * on the first Tibetan selection or hover (the bundled data stays an unparsed string until then).
 */
export function getEngine(): LookupEngine {
  shared ??= createLookupEngine(loadBundledData());
  return shared;
}
