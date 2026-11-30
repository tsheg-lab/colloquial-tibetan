/**
 * Rule-based grapheme-to-phoneme for Lhasa Tibetan: THL Simplified Phonetic Transcription plus a
 * register tone (H or L) per syllable.
 *
 * The rules are written from the general description of Lhasa phonology (initial and final
 * correspondences, register tone, umlaut, compound nasalization); no code or data tables were
 * copied from other projects (see core/NOTICE.md). The output is a proposal, not an authority:
 * every word it produces should be reviewed by a native speaker (status "auto" at best).
 * Irregular words (རྡོ་རྗེ dorje, ལྔ་བཅུ ngapchu ...) are deliberately not special-cased here; they
 * belong in the pronunciation lexicon, which overrides the rules for whole words.
 *
 * Confidence is deliberately modest. Rule output is at most "medium" (the rules found nothing
 * wrong, nothing more) and "low" for Sanskrit, nonstandard or unparsable syllables; "high" is
 * reserved for native-verified lexicon entries. A phrase of several words is at most "medium".
 *
 * THL Simplified conventions that we follow
 * - One Latin string per word; syllables are joined without hyphens or spaces (kangyur).
 * - Vowels a e i o u, plus the umlauts ö and ü (written as NFC letters).
 * - Aspiration of ཁ is kh, of ཆ ch and of ཚ ts; ཐ and ཕ are written t and p (THL writes Tupten,
 *   Püntsok, not Thupten, Phüntsok). Hence ཁྲ ཐྲ ཕྲ and ཀྲ ཏྲ པྲ are all tr, and གྲ དྲ བྲ are dr.
 * - ཅ and ཆ are both ch, ཙ and ཚ are both ts (Chenrezik, Tsering, Tsongkhapa): the contrast is not
 *   made in Lhasa, and THL Simplified writes them alike.
 * - ཕྱ and པྱ are ch, བྱ is j, ཀྱ ky, གྱ gy, ཁྱ khy.
 * - ང ng, ཉ ny, ཞ zh, ཟ z, ཛ dz, ཤ sh, ལྷ lh, ཟླ d, དབ + vowel w or silent (དབུས ü).
 * - Finals ག k, ང ng, བ p, ན n, མ m, ར r, ལ l; ད ས འ are silent and ད ས ན ལ front the vowel
 *   (a→e, o→ö, u→ü).
 * - The affixed particle འི fronts the vowel (མདའི de); འོ འུ add o u after the vowel; འམ འང add
 *   m ng.
 * - Compounds: after an open syllable a prefix འ or མ nasalizes it (བཀའ་འགྱུར kangyur), and a
 *   non-initial unprefixed, unsuperscripted བ is read w after an open syllable (ཆུ་བོ chuwo) or,
 *   for the vowels a and o only, after the finals ང ར ལ (གསང་བ sangwa, རྒྱལ་བ gyelwa, སེར་བོ
 *   serwo). བུ བི བེ stay b after a consonant (ནོར་བུ norbu, དྲིལ་བུ drilbu), as does every བ
 *   after the other finals (ག བ ད ན མ ས).
 * - Wa-zur (a subjoined ཝ after any stack) is silent: གྲྭ dra, རྩྭ tsa.
 *
 * Where we deviate from THL Simplified (on purpose, for v1)
 * - No acute accent: THL's é (the open-syllable e) is written plain e.
 * - No tone marks and no word-internal capital letters; tone is a separate H/L list.
 * - Output is lower case; proper-name capitalization and syllable-internal hyphens are not added.
 * - Sanskrit letters and signs are approximated by the nearest Tibetan sound, with a warning and
 *   low confidence; syllables that cannot be analysed get an empty thl, never a placeholder.
 *
 * Input is one word. Spaces, shad, other punctuation and non-Tibetan text split the input into
 * separate words, which are pronounced independently (no compound rules across the gap) and
 * joined with a single space in the result, with a warning.
 */

import { analyzeSyllable, vowelQuality, type SyllableParts } from "./syllable-structure.js";
import { joinSyllables, splitSyllables, tokenize } from "./syllables.js";
import { normalizeUnicode } from "./normalize.js";
import type { LexiconEntry, Status, Tone } from "./types.js";

// ---------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------

/**
 * Initial consonant of each root letter (before subscripts are applied). THL Simplified does not
 * write aspiration on ཐ and ཕ: t and p.
 */
const ROOT_THL: Readonly<Record<string, string>> = {
  ཀ: "k",
  ཁ: "kh",
  ག: "g",
  ང: "ng",
  ཅ: "ch",
  ཆ: "ch",
  ཇ: "j",
  ཉ: "ny",
  ཏ: "t",
  ཐ: "t",
  ད: "d",
  ན: "n",
  པ: "p",
  ཕ: "p",
  བ: "b",
  མ: "m",
  ཙ: "ts",
  ཚ: "ts",
  ཛ: "dz",
  ཝ: "w",
  ཞ: "zh",
  ཟ: "z",
  འ: "",
  ཡ: "y",
  ར: "r",
  ལ: "l",
  ཤ: "sh",
  ས: "s",
  ཧ: "h",
  ཨ: "",
  // Sanskrit letters, approximated by their nearest Tibetan sound
  ཊ: "t",
  ཋ: "t",
  ཌ: "d",
  ཎ: "n",
  ཥ: "sh",
  ཪ: "r",
};

/** Initial of root + subscript ཡ (ya-btags). */
const YA_SUB_THL: Readonly<Record<string, string>> = {
  ཀ: "ky",
  ཁ: "khy",
  ག: "gy",
  པ: "ch",
  ཕ: "ch",
  བ: "j",
  མ: "ny",
};

/** Initial of root + subscript ར (ra-btags). */
const RA_SUB_THL: Readonly<Record<string, string>> = {
  ཀ: "tr",
  ཏ: "tr",
  པ: "tr",
  ཁ: "tr",
  ཐ: "tr",
  ཕ: "tr",
  ག: "dr",
  ད: "dr",
  བ: "dr",
  མ: "m",
  ས: "s",
  ཤ: "sh",
  ཧ: "hr",
};

/** Initial of root + subscript ལ (la-btags). Everything but ཟླ is a plain l. */
const LA_SUB_THL: Readonly<Record<string, string>> = {
  ཀ: "l",
  ག: "l",
  བ: "l",
  ར: "l",
  ས: "l",
  ཟ: "d",
};

/** Final consonant (first suffix). ད and ས are silent, འ is a glottal that is not written. */
const SUFFIX_THL: Readonly<Record<string, string>> = {
  ག: "k",
  ང: "ng",
  ད: "",
  ན: "n",
  བ: "p",
  མ: "m",
  འ: "",
  ར: "r",
  ལ: "l",
  ས: "",
};

/** Suffixes that front the vowel (a→e, o→ö, u→ü). */
const UMLAUT_SUFFIXES = "དསནལ";

const UMLAUT: Readonly<Record<string, string>> = { a: "e", o: "ö", u: "ü" };

/** Root letters with high register. */
const HIGH_ROOTS = "ཀཁཅཆཏཐཔཕཙཚཤསཧཨ";
/** Sonorant roots: high register only with a prefix or superscript. */
const SONORANT_ROOTS = "ངཉནམཡརལཝ";

const NASAL_PREFIXES = "འམ";

/** Aspirated roots: nasalization before them is uncertain (ཆུ་འཁོར, ཡ་མཚན). */
const ASPIRATED_ROOTS = "ཁཆཐཕཚ";

/** Syllables that are not Tibetan spelling but are common enough to be built in. */
const BUILT_IN_SYLLABLES: Readonly<Record<string, { thl: string; tone: Tone }>> = {
  ༀ: { thl: "om", tone: "H" },
};

// ---------------------------------------------------------------------------------------------
// Syllable level
// ---------------------------------------------------------------------------------------------

export interface SyllableContext {
  /** Position of the syllable in its word (0 = first). Default 0. */
  index?: number;
  /** True if the previous syllable of the word is open (no suffix, or suffix འ). */
  prevOpen?: boolean;
  /** The sounded coda of the previous syllable (e.g. "ng", "r", ""). */
  prevCoda?: string;
}

export interface SyllableG2P {
  /** onset + nucleus + coda. */
  thl: string;
  onset: string;
  nucleus: string;
  coda: string;
  tone: Tone;
  /** No suffix or suffix འ (and no particle ending in a consonant). */
  open: boolean;
  /** Names of the context rules that changed this syllable (here only "b-to-w"). */
  rules: string[];
  warnings: string[];
}

/** Register tone of a parsed syllable. */
export function toneOf(parts: SyllableParts): Tone {
  const { prefix, superscript, root, subscript } = parts;
  if (root === "ཧ" && superscript === "ལ") return "H"; // ལྷ
  if (prefix === "ད" && root === "བ") return "H"; // དབ: reads as a w / glide with high tone
  if (HIGH_ROOTS.includes(root)) return "H";
  if (SONORANT_ROOTS.includes(root)) return prefix || superscript ? "H" : "L";
  // ཀླ གླ བླ སླ: a lateral l with high register (ཟླ is the low exception, handled by its root)
  if (subscript === "ལ" && "ཀགབས".includes(root)) return "H";
  return "L";
}

/**
 * Is a following བ read w? After an open syllable always (ཆུ་བོ chuwo, ཆུ་བུ chuwu); after the
 * sounded finals ང ར ལ only before the vowels a and o (གསང་བ sangwa, རྒྱལ་བ gyelwa, but ནོར་བུ
 * norbu, དྲིལ་བུ drilbu; བི and བེ are kept b there too, since lenition is not attested for them).
 */
function lenitesBa(ctx: SyllableContext, vowel: string): boolean {
  if (!ctx.index) return false;
  if (ctx.prevOpen === true) return true;
  return /(?:ng|r|l)$/.test(ctx.prevCoda ?? "") && (vowel === "a" || vowel === "o");
}

/** The onset consonant(s) of a parsed syllable. */
function onsetOf(parts: SyllableParts, ctx: SyllableContext, warnings: string[]): string {
  const { prefix, superscript, root, subscript } = parts;
  if (root === "ཧ" && superscript === "ལ") return "lh";
  if (prefix === "ད" && root === "བ") {
    // དབུས ü, དབང wang, དབྱངས yang
    if (subscript === "ཡ") return "y";
    return vowelQuality(parts) === "a" ? "w" : "";
  }
  if (
    !subscript &&
    root === "བ" &&
    !prefix &&
    !superscript &&
    lenitesBa(ctx, vowelQuality(parts))
  ) {
    return "w";
  }
  if (subscript === "ཡ" && YA_SUB_THL[root] !== undefined) return YA_SUB_THL[root] as string;
  if (subscript === "ར" && RA_SUB_THL[root] !== undefined) return RA_SUB_THL[root] as string;
  if (subscript === "ལ" && LA_SUB_THL[root] !== undefined) return LA_SUB_THL[root] as string;
  const base = ROOT_THL[root];
  if (base === undefined) {
    warnings.push(`unknown root letter ${root}`);
    return "";
  }
  return base;
}

/** Pronounce one parsed syllable in isolation, given its position in the word. */
export function g2pSyllable(parts: SyllableParts, ctx: SyllableContext = {}): SyllableG2P {
  const warnings: string[] = [];
  const onset = onsetOf(parts, ctx, warnings);
  const rules =
    onset === "w" && parts.root === "བ" && !parts.prefix && !parts.superscript && !parts.subscript
      ? ["b-to-w"]
      : [];

  let v: string = vowelQuality(parts);
  let coda = parts.suffix ? (SUFFIX_THL[parts.suffix] ?? "") : "";
  const umlaut = parts.suffix !== undefined && UMLAUT_SUFFIXES.includes(parts.suffix);
  if (umlaut) v = UMLAUT[v] ?? v;

  // Sanskrit nasal signs: anusvara / candrabindu read as m
  if (parts.vowel && /[ཾྂྃ]/.test(parts.vowel) && coda === "") coda = "m";
  if (parts.sanskrit) warnings.push("Sanskrit letters or signs: pronunciation approximated");
  if (parts.nonstandard) warnings.push("nonstandard spelling: analysed leniently");
  if (parts.ambiguous) warnings.push("ambiguous parse: another valid reading exists");

  let open = parts.suffix === undefined || parts.suffix === "འ";
  switch (parts.particle) {
    case "འི":
      // fronts the vowel unless a sounded final consonant intervenes
      if (!umlaut && coda === "") v = UMLAUT[v] ?? v;
      break;
    case "འོ":
    case "འུ": {
      // the particle vowel is added to the syllable's vowel: ལེའུ leu, ཀའོ kao (not doubled)
      const added = parts.particle === "འོ" ? "o" : "u";
      if (coda === "") {
        if (!v.endsWith(added) && !v.endsWith(UMLAUT[added] ?? added)) v += added;
      } else {
        coda += added;
      }
      warnings.push(`affixed particle ${parts.particle} approximated`);
      break;
    }
    case "འམ":
    case "འང": {
      const added = parts.particle === "འམ" ? "m" : "ng";
      coda = coda === "" ? added : coda + "a" + added;
      open = false;
      warnings.push(`affixed particle ${parts.particle} approximated`);
      break;
    }
    default:
      break;
  }

  return {
    thl: onset + v + coda,
    onset,
    nucleus: v,
    coda,
    tone: toneOf(parts),
    open,
    rules,
    warnings,
  };
}

// ---------------------------------------------------------------------------------------------
// Word level
// ---------------------------------------------------------------------------------------------

export interface G2PSyllable {
  tibetan: string;
  /** THL for this syllable; empty if the syllable could not be analysed (`unparsed`). */
  thl: string;
  tone: Tone;
  /** True if the syllable could not be analysed; its `thl` is empty and the word has a warning. */
  unparsed?: true;
}

export interface G2PResult {
  /** The word as analysed: NFC, syllables joined by tsheg, no trailing tsheg or shad. */
  word: string;
  /** THL Simplified Phonetic Transcription, syllables joined without separator. */
  thl: string;
  tones: Tone[];
  syllables: G2PSyllable[];
  method: "lexicon" | "rules";
  /** For method "lexicon": the status of the entry. */
  status?: Status;
  /**
   * Lexicon: native-verified → high, seed → medium, auto and needs-native-review → low.
   * Rules: never above medium (low for Sanskrit, nonstandard or unparsable syllables). A phrase of
   * several words is never above medium. See `g2pWord`.
   */
  confidence: "high" | "medium" | "low";
  /** Context rules that fired, e.g. "b-to-w:1" (syllable 1 read w), "nasalization:0". */
  rules: string[];
  warnings: string[];
}

/** Lexicon entries by normalized word (syllables joined by tsheg, no trailing tsheg). */
export type LexiconIndex = ReadonlyMap<string, LexiconEntry>;

export interface G2POptions {
  /**
   * Entries that override the rules for whole words. A `Map` is taken as an already built index
   * (keys are normalized words, as made by `indexLexicon`) and is used as is, so lookups are O(1).
   * An array is indexed on every call (O(lexicon)): build the index once with `indexLexicon` or
   * use `createPronouncer`.
   */
  lexicon?: LexiconIndex | readonly LexiconEntry[];
  /** Only lexicon entries of this dialect are used. Default "lhasa". */
  dialect?: string;
}

function isIndex(lex: LexiconIndex | readonly LexiconEntry[]): lex is LexiconIndex {
  return !Array.isArray(lex);
}

/**
 * Build the word → entry map used for lexicon lookups: keys are normalized words, the first entry
 * per word wins, entries of other dialects are dropped. A `Map` is returned unchanged (it is taken
 * to be an index already; its keys are used as they are).
 */
export function indexLexicon(
  lexicon: LexiconIndex | readonly LexiconEntry[],
  dialect = "lhasa",
): LexiconIndex {
  if (isIndex(lexicon)) return lexicon;
  const out = new Map<string, LexiconEntry>();
  for (const e of lexicon) {
    if (e.dialect !== dialect) continue;
    const key = joinSyllables(splitSyllables(normalizeUnicode(e.word)));
    if (key !== "" && !out.has(key)) out.set(key, e);
  }
  return out;
}

function lookupEntry(opts: G2POptions, key: string): LexiconEntry | undefined {
  if (!opts.lexicon) return undefined;
  const dialect = opts.dialect ?? "lhasa";
  const entry = indexLexicon(opts.lexicon, dialect).get(key);
  return entry && entry.dialect === dialect ? entry : undefined;
}

/** Nasalization at a compound boundary: which nasal to add after the previous syllable. */
function nasalFor(next: SyllableG2P, prefix: string): string {
  if (prefix === "མ") return "m";
  return /^[bp]/.test(next.onset) ? "m" : "n";
}

const LEXICON_CONFIDENCE: Readonly<Record<Status, G2PResult["confidence"]>> = {
  "native-verified": "high",
  seed: "medium",
  auto: "low",
  "needs-native-review": "low",
};

interface RuleRun {
  syllables: G2PSyllable[];
  rules: string[];
  warnings: string[];
  confidence: G2PResult["confidence"];
}

/** Run the syllable and compound rules over the syllables of one word. */
function runRules(sylls: readonly string[]): RuleRun {
  const warnings: string[] = [];
  const rules: string[] = [];
  const parsed: (SyllableParts | null)[] = [];
  const results: (SyllableG2P | null)[] = [];
  let low = false;

  sylls.forEach((syl, i) => {
    const builtIn = BUILT_IN_SYLLABLES[syl];
    if (builtIn) {
      parsed.push(null);
      results.push({
        thl: builtIn.thl,
        onset: "",
        nucleus: builtIn.thl.slice(0, 1),
        coda: builtIn.thl.slice(1),
        tone: builtIn.tone,
        open: false,
        rules: [],
        warnings: [],
      });
      low = true;
      warnings.push(`${syl}: Sanskrit syllable: pronunciation approximated`);
      return;
    }
    const parts = analyzeSyllable(syl) ?? analyzeSyllable(syl, { lenient: true });
    parsed.push(parts);
    if (!parts) {
      results.push(null);
      low = true;
      warnings.push(`cannot analyse syllable ${syl}`);
      return;
    }
    const prev = i > 0 ? results[i - 1] : null;
    const r = g2pSyllable(parts, {
      index: i,
      prevOpen: prev?.open ?? false,
      prevCoda: prev?.coda ?? "",
    });
    for (const name of r.rules) rules.push(`${name}:${i}`);
    if (parts.sanskrit || parts.nonstandard) low = true;
    for (const w of r.warnings) warnings.push(`${syl}: ${w}`);
    results.push(r);
  });

  // nasalization
  for (let i = 1; i < results.length; i++) {
    const cur = results[i];
    const prev = results[i - 1];
    const curParts = parsed[i];
    if (!cur || !prev || !curParts?.prefix || !NASAL_PREFIXES.includes(curParts.prefix)) continue;
    if (!prev.open) continue;
    prev.coda += nasalFor(cur, curParts.prefix);
    prev.thl = prev.onset + prev.nucleus + prev.coda;
    prev.open = false;
    rules.push(`nasalization:${i - 1}`);
    if (ASPIRATED_ROOTS.includes(curParts.root)) {
      warnings.push(`${sylls[i]}: nasalization before an aspirated initial is uncertain`);
    }
  }

  const syllables: G2PSyllable[] = sylls.map((tibetan, i) => {
    const r = results[i];
    return r
      ? { tibetan, thl: r.thl, tone: r.tone }
      : { tibetan, thl: "", tone: "L" as Tone, unparsed: true as const };
  });

  // Rules never earn "high": that level is for native-verified lexicon entries.
  const confidence: G2PResult["confidence"] = low ? "low" : "medium";
  return { syllables, rules, warnings, confidence };
}

function emptyResult(): G2PResult {
  return {
    word: "",
    thl: "",
    tones: [],
    syllables: [],
    method: "rules",
    confidence: "low",
    rules: [],
    warnings: ["no Tibetan syllables in input"],
  };
}

/** Pronounce the syllables of one word (no separators inside). */
function g2pPiece(sylls: readonly string[], opts: G2POptions): G2PResult {
  const key = joinSyllables(sylls);

  // The lexicon comes first: an entry wins over the rules. On a hit the rules only supply the
  // per-syllable split of the transcription; they never change the entry.
  const entry = lookupEntry(opts, key);
  const run = runRules(sylls);
  if (entry) {
    const rulesThl = run.syllables.map((s) => s.thl).join("");
    const tones = entry.pronunciation.tones;
    const sameCount = tones.length === sylls.length;
    const useRuleBreakdown = rulesThl === entry.pronunciation.thl && run.confidence !== "low";
    return {
      word: key,
      thl: entry.pronunciation.thl,
      tones: [...tones],
      syllables: sylls.map((tibetan, i) => ({
        tibetan,
        thl: useRuleBreakdown ? (run.syllables[i] as G2PSyllable).thl : "",
        tone: sameCount ? (tones[i] as Tone) : (run.syllables[i] as G2PSyllable).tone,
      })),
      method: "lexicon",
      status: entry.status,
      confidence: LEXICON_CONFIDENCE[entry.status],
      rules: [],
      warnings: sameCount
        ? []
        : [
            `lexicon has ${tones.length} tone(s) for ${sylls.length} written syllable(s): per-syllable tones are approximate`,
          ],
    };
  }

  return {
    word: key,
    thl: run.syllables.map((s) => s.thl).join(""),
    tones: run.syllables.map((s) => s.tone),
    syllables: run.syllables,
    method: "rules",
    confidence: run.confidence,
    rules: run.rules,
    warnings: run.warnings,
  };
}

/** Syllables of the normalized input, grouped by the words they belong to. */
function splitWords(normalized: string): string[][] {
  const words: string[][] = [];
  let cur: string[] = [];
  const flush = (): void => {
    if (cur.length > 0) words.push(cur);
    cur = [];
  };
  for (const tok of tokenize(normalized)) {
    if (tok.type === "syllable") cur.push(tok.text);
    else if (tok.type !== "tsheg") flush(); // space, shad and other punctuation, foreign text
  }
  flush();
  return words;
}

const CONFIDENCE_ORDER: readonly G2PResult["confidence"][] = ["low", "medium", "high"];

/**
 * Pronounce a word.
 *
 * 1. The input is normalized (`normalizeUnicode`) and split into syllables.
 * 2. If the whole word is in the lexicon, its entry is returned (method "lexicon"); the rules do
 *    not decide anything then. Confidence follows the entry status: native-verified → high, seed →
 *    medium, auto and needs-native-review → low.
 * 3. Otherwise each syllable is analysed and pronounced by rule, then compound rules run:
 *    - nasalization: a syllable with prefix འ or མ after an open syllable adds a nasal to the end
 *      of that syllable (m before b/p or for prefix མ, otherwise n): བཀའ་འགྱུར kangyur;
 *    - a non-initial unprefixed བ is read w after an open syllable, and after the finals ང ར ལ
 *      only before the vowels a and o: ཆུ་བོ chuwo, གསང་བ sangwa, but ནོར་བུ norbu.
 *
 * Rule confidence: "low" if a syllable is Sanskrit, nonstandard or unparsable, otherwise "medium";
 * never "high" (that is for native-verified lexicon entries). Syllables that cannot be analysed
 * have an empty `thl` and `unparsed: true`.
 *
 * `word` is one word. If the input contains spaces, shad, other punctuation or non-Tibetan text
 * between syllables, each part is pronounced as its own word (compound rules and the lexicon do not
 * cross the gap), the results are joined with one space, and a warning is added. To pronounce
 * running text use `pronounceText`.
 *
 * The lexicon is looked up before anything else. Pass a prebuilt index (a `Map`, see
 * `indexLexicon` / `createPronouncer`) when calling often.
 */
export function g2pWord(word: string, opts: G2POptions = {}): G2PResult {
  const words = splitWords(normalizeUnicode(word));
  if (words.length === 0) return emptyResult();
  if (words.length === 1) return g2pPiece(words[0] as string[], opts);

  const parts = words.map((w) => g2pPiece(w, opts));
  // a phrase is never more certain than "medium", even if every part is
  const confidence = parts.reduce<G2PResult["confidence"]>(
    (acc, r) =>
      CONFIDENCE_ORDER.indexOf(r.confidence) < CONFIDENCE_ORDER.indexOf(acc) ? r.confidence : acc,
    "medium",
  );
  return {
    word: parts.map((r) => r.word).join(" "),
    thl: parts.map((r) => r.thl).join(" "),
    tones: parts.flatMap((r) => r.tones),
    syllables: parts.flatMap((r) => r.syllables),
    method: parts.every((r) => r.method === "lexicon") ? "lexicon" : "rules",
    confidence,
    rules: parts.flatMap((r) => r.rules),
    warnings: [
      `input contains ${words.length} words (separated by spaces or punctuation): pronounced separately`,
      ...parts.flatMap((r) => r.warnings),
    ],
  };
}
