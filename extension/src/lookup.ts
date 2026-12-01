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
 *   unless its own status (`gloss_status`, else the row's `status`) is `native-verified`; the
 *   pronunciation's review does not carry over. Otherwise there is none (the UI says "No open
 *   dictionary entry yet"). Nothing is ever invented.
 * - glosses are kept per language (`glosses.en`, `glosses.zh`); `chooseGloss` picks the one to show
 *   for the reader's language, falling back to the other language (and saying so).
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
import { LANGS, t, type Lang } from "./i18n";

/** Longest selection handled, in Tibetan syllables. The rest is cut and the result says so. */
export const MAX_SYLLABLES = 200;
/** Raw characters looked at before tokenizing at all (guards against selecting a whole book). */
const MAX_CHARS = 20000;

/** The six words every G2P must get right (see the project spec). Always in the dictionary. */
const TEST_WORDS: readonly string[] = ["བཀའ་འགྱུར", "དགེ་འདུན", "ཨ་མདོ", "ཆུ་བོ", "སྐད་ཆ", "ཆོས"];

// The English labels, from the catalog (src/i18n.ts), which is the one place the texts live.
export const LABEL_UNREVIEWED = t("en", "review.unreviewed");
export const LABEL_VERIFIED = t("en", "review.verified");
export const LABEL_DRAFT_GLOSS = t("en", "gloss.draft");
export const LABEL_VERIFIED_GLOSS = t("en", "gloss.verified");
export const LABEL_NO_GLOSS = t("en", "gloss.none");
export const FOOTER = t("en", "footer");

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
  /** Language of `text`. */
  lang: Lang;
  /** English label: "draft gloss (unreviewed)" unless native-verified (the UI translates it). */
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
  /** The meanings bundled open data has for this word, by language; empty if none. */
  glosses: Partial<Record<Lang, GlossView>>;
}

/** The gloss to show for a reader of `preferred`, and whether it is in the other language. */
export interface ChosenGloss {
  gloss: GlossView;
  /** True when there is none in `preferred` and the gloss of the other language is shown. */
  fallback: boolean;
}

/**
 * Pick the gloss in the reader's language; if there is none, the one in the other language
 * (`fallback: true`, so the UI can label it); if there is none at all, undefined.
 */
export function chooseGloss(
  glosses: Partial<Record<Lang, GlossView>>,
  preferred: Lang,
): ChosenGloss | undefined {
  const own = glosses[preferred];
  if (own) return { gloss: own, fallback: false };
  for (const lang of LANGS) {
    const other = glosses[lang];
    if (lang !== preferred && other) return { gloss: other, fallback: true };
  }
  return undefined;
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

/** The trimmed gloss of a table row in `lang` ("" if none; tolerates data built before gloss_zh). */
function rowGloss(row: VariantRow, lang: Lang): string {
  return ((lang === "zh" ? row.gloss_zh : row.gloss_en) ?? "").trim();
}

/** The trimmed gloss of a lexicon entry in `lang` ("" if none). */
function entryGloss(entry: LexiconEntry, lang: Lang): string {
  return ((lang === "zh" ? entry.gloss_zh : entry.gloss_en) ?? "").trim();
}

/** Build a lookup engine over `data`. Everything heavy is built on first use, once. */
export function createLookupEngine(data: LookupData): LookupEngine {
  let normalizer: Normalizer | undefined;
  let pronouncer: Pronouncer | undefined;
  let rawDict: Set<string> | undefined;
  let rawMax = 6;
  let rowsById: Map<string, VariantRow> | undefined;
  const glossByWord: Record<Lang, Map<string, VariantRow>> = { en: new Map(), zh: new Map() };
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
    for (const row of lhasa()) {
      const std = canonicalWord(row.standard);
      if (std === "") continue;
      standards.add(std);
      // Variants of flagged (AMBIGUOUS:/DISPUTED:) rows are often real words or cross word
      // boundaries, so they are left out of segmentation, as in core's defaultDictionary().
      const v = canonicalWord(row.variant);
      if (v !== "" && !/^(AMBIGUOUS|DISPUTED):/.test(row.note)) variantWords.add(v);
      for (const lang of LANGS) {
        if (rowGloss(row, lang) === "") continue;
        const prev = glossByWord[lang].get(std);
        if (!prev || STATUS_RANK[row.status] < STATUS_RANK[prev.status]) {
          glossByWord[lang].set(std, row);
        }
      }
    }
    pronouncer = createPronouncer({ dict: standards, lexicon: data.lexicon });
    rawDict = new Set([...standards, ...variantWords]);
    for (const w of rawDict) rawMax = Math.max(rawMax, w.split("་").length);
  }

  /** The gloss of `word` in `lang`: its lexicon entry's, else the best table row's. */
  function glossFor(word: string, lang: Lang): GlossView | undefined {
    const entry = lexIndex?.get(word);
    if (entry && entryGloss(entry, lang) !== "") {
      return makeGloss(
        entryGloss(entry, lang),
        lang,
        // The gloss has its own provenance when the pronunciation was reviewed later.
        entry.gloss_status ?? entry.status,
        "lexicon",
        entry.gloss_source ?? entry.source,
        entry.gloss_license ?? entry.license,
      );
    }
    const row = glossByWord[lang].get(word);
    if (row) {
      return makeGloss(
        rowGloss(row, lang),
        lang,
        row.status,
        "variant-table",
        row.source,
        row.license,
      );
    }
    return undefined;
  }

  function glossesFor(word: string): Partial<Record<Lang, GlossView>> {
    const out: Partial<Record<Lang, GlossView>> = {};
    for (const lang of LANGS) {
      const g = glossFor(word, lang);
      if (g) out[lang] = g;
    }
    return out;
  }

  function makeGloss(
    text: string,
    lang: Lang,
    status: Status,
    origin: GlossView["origin"],
    source: string,
    license: string,
  ): GlossView {
    const verified = isVerified(status);
    return {
      text: text.trim(),
      lang,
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
        glosses: glossesFor(g.word),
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
