/**
 * Rule-based grapheme-to-phoneme for Lhasa Tibetan: THL Simplified Phonetic Transcription plus a
 * register tone (H or L) per syllable.
 *
 * The rules are written from the general description of Lhasa phonology (initial and final
 * correspondences, register tone, umlaut, compound nasalization); no code or data tables were
 * copied from other projects (see core/NOTICE.md). The output is a proposal, not an authority:
 * every word it produces should be reviewed by a native speaker (status "auto" at best).
 *
 * v1 output is ASCII plus ö and ü; the acute accent of THL is not used.
 */
import { analyzeSyllable, vowelQuality, type SyllableParts } from "./syllable-structure.js";
import { joinSyllables, splitSyllables } from "./syllables.js";
import { normalizeUnicode } from "./normalize.js";
import type { LexiconEntry, Tone } from "./types.js";

// ---------------------------------------------------------------------------------------------
// Tables
// ---------------------------------------------------------------------------------------------

/** Initial consonant of each root letter (before subscripts are applied). */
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
  ཐ: "th",
  ད: "d",
  ན: "n",
  པ: "p",
  ཕ: "ph",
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
  ཋ: "th",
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
  ཁ: "thr",
  ཐ: "thr",
  ཕ: "thr",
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

// ---------------------------------------------------------------------------------------------
// Syllable level
// ---------------------------------------------------------------------------------------------

export interface SyllableContext {
  /** Position of the syllable in its word (0 = first). Default 0. */
  index?: number;
  /** True if the previous syllable of the word is open (no suffix, or suffix འ). */
  prevOpen?: boolean;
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
  /** A context rule (here: བ → w after an open syllable) changed this syllable. */
  compoundRule: boolean;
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

/** The onset consonant(s) of a parsed syllable. */
function onsetOf(parts: SyllableParts, ctx: SyllableContext, warnings: string[]): string {
  const { prefix, superscript, root, subscript } = parts;
  if (root === "ཧ" && superscript === "ལ") return "lh";
  if (prefix === "ད" && root === "བ") {
    // དབུས ü, དབང wang, དབྱངས yang
    if (subscript === "ཡ") return "y";
    return vowelQuality(parts) === "a" ? "w" : "";
  }
  if (!subscript && root === "བ" && !prefix && !superscript && ctx.index && ctx.prevOpen) {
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
  const compoundRule =
    onset === "w" && parts.root === "བ" && !parts.prefix && !parts.superscript && !parts.subscript;

  let v: string = vowelQuality(parts);
  let coda = parts.suffix ? (SUFFIX_THL[parts.suffix] ?? "") : "";
  const umlaut = parts.suffix !== undefined && UMLAUT_SUFFIXES.includes(parts.suffix);
  if (umlaut) v = UMLAUT[v] ?? v;

  // Sanskrit nasal signs: anusvara / candrabindu read as m
  if (parts.vowel && /[ཾྂྃ]/.test(parts.vowel) && coda === "") coda = "m";
  if (parts.sanskrit) warnings.push("Sanskrit letters or signs: pronunciation approximated");
  if (parts.nonstandard) warnings.push("nonstandard spelling: analysed leniently");

  let open = parts.suffix === undefined || parts.suffix === "འ";
  switch (parts.particle) {
    case "འི":
      // fronts the vowel unless a sounded final consonant intervenes
      if (!umlaut && coda === "") v = UMLAUT[v] ?? v;
      break;
    case "འོ":
    case "འུ": {
      const added = parts.particle === "འོ" ? "o" : "u";
      if (coda === "") v = added;
      else coda += added;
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
    compoundRule,
    warnings,
  };
}

// ---------------------------------------------------------------------------------------------
// Word level
// ---------------------------------------------------------------------------------------------

export interface G2PSyllable {
  tibetan: string;
  thl: string;
  tone: Tone;
}

export interface G2PResult {
  /** The word as analysed: NFC, syllables joined by tsheg, no trailing tsheg or shad. */
  word: string;
  /** THL Simplified Phonetic Transcription, syllables joined without separator. */
  thl: string;
  tones: Tone[];
  syllables: G2PSyllable[];
  method: "lexicon" | "rules";
  confidence: "high" | "medium" | "low";
  warnings: string[];
}

export interface G2POptions {
  /** Entries that override the rules for whole words. A Map is keyed by normalized word. */
  lexicon?: ReadonlyMap<string, LexiconEntry> | readonly LexiconEntry[];
  /** Only lexicon entries of this dialect are used. Default "lhasa". */
  dialect?: string;
}

/** Build the word → entry map used for lexicon lookups (first entry per word wins). */
export function indexLexicon(
  lexicon: ReadonlyMap<string, LexiconEntry> | readonly LexiconEntry[],
  dialect = "lhasa",
): Map<string, LexiconEntry> {
  const out = new Map<string, LexiconEntry>();
  const entries: Iterable<LexiconEntry> =
    lexicon instanceof Map ? lexicon.values() : (lexicon as readonly LexiconEntry[]);
  for (const e of entries) {
    if (e.dialect !== dialect) continue;
    const key = joinSyllables(splitSyllables(normalizeUnicode(e.word)));
    if (key !== "" && !out.has(key)) out.set(key, e);
  }
  return out;
}

/** Nasalization at a compound boundary: which nasal to add after the previous syllable. */
function nasalFor(next: SyllableG2P, prefix: string): string {
  if (prefix === "མ") return "m";
  return /^[bp]/.test(next.onset) ? "m" : "n";
}

function lexiconConfidence(entry: LexiconEntry): G2PResult["confidence"] {
  return entry.status === "needs-native-review" ? "low" : "high";
}

/**
 * Pronounce a word.
 *
 * 1. The input is normalized (`normalizeUnicode`) and split into syllables.
 * 2. If the whole word is in the lexicon, its entry is returned (method "lexicon").
 * 3. Otherwise each syllable is analysed and pronounced by rule, then compound rules run:
 *    - nasalization: a syllable with prefix འ or མ after an open syllable adds a nasal to the end
 *      of that syllable (m before b/p/ph or for prefix མ, otherwise n): བཀའ་འགྱུར kangyur;
 *    - a non-initial unprefixed བ after an open syllable is read w: ཆུ་བོ chuwo.
 *
 * Confidence: "low" if a syllable is Sanskrit, nonstandard or unparsable; "medium" if a compound
 * rule fired, a particle was approximated or the word has several syllables; "high" for a single
 * regular syllable.
 */
export function g2pWord(word: string, opts: G2POptions = {}): G2PResult {
  const normalized = normalizeUnicode(word);
  const sylls = splitSyllables(normalized);
  const key = joinSyllables(sylls);
  const warnings: string[] = [];

  if (sylls.length === 0) {
    return {
      word: key,
      thl: "",
      tones: [],
      syllables: [],
      method: "rules",
      confidence: "low",
      warnings: ["no Tibetan syllables in input"],
    };
  }

  const parsed = sylls.map((s) => {
    const strict = analyzeSyllable(s);
    return strict ?? analyzeSyllable(s, { lenient: true });
  });

  // --- rules ---
  const results: (SyllableG2P | null)[] = [];
  let compound = false;
  let low = false;
  parsed.forEach((parts, i) => {
    const syl = sylls[i] as string;
    if (!parts) {
      results.push(null);
      low = true;
      warnings.push(`cannot analyse syllable ${syl}`);
      return;
    }
    const prevParts = i > 0 ? parsed[i - 1] : null;
    const prevOpen = prevParts ? prevParts.suffix === undefined || prevParts.suffix === "འ" : false;
    const prevClosedByParticle = prevParts?.particle === "འམ" || prevParts?.particle === "འང";
    const r = g2pSyllable(parts, { index: i, prevOpen: prevOpen && !prevClosedByParticle });
    if (r.compoundRule) compound = true;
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
    compound = true;
  }

  const syllables: G2PSyllable[] = sylls.map((tibetan, i) => {
    const r = results[i];
    return { tibetan, thl: r ? r.thl : "?", tone: r ? r.tone : "L" };
  });

  // --- lexicon override ---
  if (opts.lexicon) {
    const index = indexLexicon(opts.lexicon, opts.dialect);
    const entry = index.get(key);
    if (entry) {
      const rulesThl = syllables.map((s) => s.thl).join("");
      const tones = entry.pronunciation.tones;
      const sameCount = tones.length === sylls.length;
      const useRuleBreakdown = rulesThl === entry.pronunciation.thl && !low;
      return {
        word: key,
        thl: entry.pronunciation.thl,
        tones: [...tones],
        syllables: sylls.map((tibetan, i) => ({
          tibetan,
          thl: useRuleBreakdown ? (syllables[i] as G2PSyllable).thl : "",
          tone: sameCount ? (tones[i] as Tone) : (syllables[i] as G2PSyllable).tone,
        })),
        method: "lexicon",
        confidence: lexiconConfidence(entry),
        warnings: sameCount ? [] : ["lexicon tones do not match the syllable count"],
      };
    }
  }

  const approximated = warnings.some((w) => w.includes("approximated") && !w.includes("Sanskrit"));
  const confidence: G2PResult["confidence"] = low
    ? "low"
    : compound || approximated || sylls.length > 1
      ? "medium"
      : "high";
  return {
    word: key,
    thl: syllables.map((s) => s.thl).join(""),
    tones: syllables.map((s) => s.tone),
    syllables,
    method: "rules",
    confidence,
    warnings,
  };
}
