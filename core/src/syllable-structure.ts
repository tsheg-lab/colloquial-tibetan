/**
 * Tibetan syllable structure analysis.
 *
 * `analyzeSyllable` splits one NFC syllable (as returned by `splitSyllables`) into its
 * orthographic parts: prefix, superscript, root, subscript, vowel, suffix, second suffix and an
 * optionally affixed particle (འི འོ འུ འམ འང).
 *
 * Everything here is written from the standard description of Tibetan spelling (the five
 * prefixes, three superscripts, four subscripts, ten suffixes, two second suffixes and the
 * prefix/root combination rules found in any grammar of Classical Tibetan). No code or tables
 * were copied from other projects. All letters in the result are written as base (non-subjoined)
 * letters, e.g. the stack རྒྱ gives superscript "ར", root "ག", subscript "ཡ".
 */

export interface SyllableParts {
  /** The analysed syllable, as given. */
  syllable: string;
  /** Prefix letter: one of ག ད བ མ འ. */
  prefix?: string;
  /** Superscript letter: one of ར ལ ས. */
  superscript?: string;
  /** Root letter. Always present. */
  root: string;
  /** Subscript letter (as a base letter): one of ཡ ར ལ ཝ. */
  subscript?: string;
  /** Vowel sign(s) as written on the root stack, e.g. "ི". Undefined means the inherent vowel a. */
  vowel?: string;
  /** First suffix letter (ག ང ད ན བ མ འ ར ལ ས). */
  suffix?: string;
  /** Second suffix letter (ས or ད). */
  suffix2?: string;
  /** Affixed particle written into the syllable: "འི" "འོ" "འུ" "འམ" or "འང". */
  particle?: string;
  /**
   * True if the syllable uses letter stacks, vowel signs or signs that Tibetan orthography does
   * not use (Sanskrit transliteration: retroflexes, aspirated stops, long vowels, anusvara ...).
   */
  sanskrit: boolean;
  /** True if the parse only succeeded in lenient mode (prefix/root or second-suffix rule broken). */
  nonstandard?: boolean;
}

export interface AnalyzeOptions {
  /**
   * Accept prefix/root combinations and second suffixes that standard spelling does not allow.
   * The default (strict) returns null for them.
   */
  lenient?: boolean;
}

/** The five prefix letters. */
export const PREFIX_LETTERS = "གདབམའ";
/** The ten suffix letters. */
export const SUFFIX_LETTERS = "གངདནབམའརལས";

/** Roots that each prefix may stand before (plain roots, no superscript). */
const PREFIX_ROOTS: Readonly<Record<string, string>> = {
  ག: "ཅཉཏདནཙཞཟཡཤས",
  ད: "ཀགངཔབམ",
  བ: "ཀགཅཏདཙཞཟཤས",
  མ: "ཁགངཆཇཉཏདནཙཚཛ",
  འ: "ཁགཆཇཐདཕབཚཛ",
};

/** Superscripted roots that the prefix བ may stand before, by superscript. */
const BA_PREFIX_SUPER_ROOTS: Readonly<Record<string, string>> = {
  ར: "ཀགངཇཉཏདནཙཛ",
  ལ: "ཏད",
  ས: "ཀགངཉཏདནཙ",
};

/** Which roots each superscript may sit above. */
const SUPERSCRIPT_ROOTS: Readonly<Record<string, string>> = {
  ར: "ཀགངཇཉཏདནབམཙཛལ",
  ལ: "ཀགངཅཇཏདཔབཧ",
  ས: "ཀགངཉཏདནཔབམཙ",
};

/** Which roots each subscript may sit under. */
const SUBSCRIPT_ROOTS: Readonly<Record<string, string>> = {
  ཡ: "ཀཁགཔཕབམ",
  ར: "ཀཁགཏཐདཔཕབམཤསཧ",
  ལ: "ཀགབཟརས",
  ཝ: "ཀཁགཅཉཏདཙཚཞཟརལཤསཧ",
};

/** Three-letter stacks (superscript, root, subscript) used in Tibetan spelling. */
const THREE_STACKS: ReadonlySet<string> = new Set([
  "རཀཡ",
  "རགཡ",
  "རམཡ",
  "སཀཡ",
  "སགཡ",
  "སཔཡ",
  "སབཡ",
  "སམཡ",
  "སཀར",
  "སགར",
  "སནར",
  "སཔར",
  "སབར",
  "སམར",
]);

/** Letters used for Sanskrit only (retroflexes and ཀྵ ཪ). */
const SANSKRIT_LETTERS = "ཊཋཌཎཥཪ";

const STANDARD_VOWEL_SIGNS = "ིེོུ"; // i u e o

/** Second suffix → first suffixes after which it is allowed. */
const SUFFIX2_AFTER: Readonly<Record<string, string>> = {
  ས: "གངབམ",
  ད: "ནརལ",
};

interface Stack {
  base: string;
  /** Subjoined letters as base letters. */
  subs: string[];
  /** Vowel and other signs after the letters. */
  signs: string[];
  /** The stack contains a character that only Sanskrit uses. */
  odd: boolean;
}

interface StackInfo {
  superscript?: string;
  root: string;
  subscript?: string;
  sanskrit: boolean;
}

function parseStacks(syl: string): Stack[] | null {
  const stacks: Stack[] = [];
  let cur: Stack | undefined;
  for (const ch of syl) {
    const cp = ch.codePointAt(0) as number;
    if (cp >= 0x0f40 && cp <= 0x0f6c) {
      if (cp === 0x0f69) {
        // ཀྵ, normally decomposed by NFC
        cur = { base: "ཀ", subs: ["ཥ"], signs: [], odd: true };
      } else {
        cur = { base: ch, subs: [], signs: [], odd: false };
      }
      stacks.push(cur);
    } else if ((cp >= 0x0f90 && cp <= 0x0fb8) || (cp >= 0x0fba && cp <= 0x0fbc) || cp === 0x0fb9) {
      if (!cur || cur.signs.length > 0) return null;
      if (cp === 0x0fb9) {
        cur.subs.push("ཀ", "ཥ");
        cur.odd = true;
      } else if (cp === 0x0fba) {
        cur.subs.push("ཝ");
      } else if (cp === 0x0fbb) {
        cur.subs.push("ཡ");
      } else if (cp === 0x0fbc) {
        cur.subs.push("ར");
      } else {
        cur.subs.push(String.fromCodePoint(cp - 0x50));
      }
    } else if ((cp >= 0x0f71 && cp <= 0x0f84) || cp === 0x0f86 || cp === 0x0f87) {
      if (!cur) return null;
      cur.signs.push(ch);
    } else if (cp === 0x0f35 || cp === 0x0f37 || cp === 0x0f39) {
      // marks that do not change the structure
      if (!cur) return null;
    } else {
      return null;
    }
  }
  return stacks.length > 0 ? stacks : null;
}

function isSimple(s: Stack): boolean {
  return s.subs.length === 0 && s.signs.length === 0;
}

/** Classify the letters of one stack as (superscript, root, subscript). */
function classifyStack(st: Stack): StackInfo {
  const odd = st.odd || SANSKRIT_LETTERS.includes(st.base);
  const b = st.base;
  const subs = st.subs;
  if (subs.length === 0) return { root: b, sanskrit: odd };
  const s0 = subs[0] as string;
  if (subs.length === 1) {
    if ((SUPERSCRIPT_ROOTS[b] ?? "").includes(s0)) {
      return { superscript: b, root: s0, sanskrit: odd };
    }
    if ((SUBSCRIPT_ROOTS[s0] ?? "").includes(b)) {
      return { root: b, subscript: s0, sanskrit: odd };
    }
    const sub = "ཡརལཝ".includes(s0) ? s0 : undefined;
    return { root: b, ...(sub ? { subscript: sub } : {}), sanskrit: true };
  }
  if (subs.length === 2) {
    const s1 = subs[1] as string;
    if (THREE_STACKS.has(b + s0 + s1)) {
      return { superscript: b, root: s0, subscript: s1, sanskrit: odd };
    }
  }
  const last = subs[subs.length - 1] as string;
  const sub = "ཡརལཝ".includes(last) ? last : undefined;
  return { root: b, ...(sub ? { subscript: sub } : {}), sanskrit: true };
}

/** Does `prefix` standardly occur before this stack? */
function prefixFits(prefix: string, info: StackInfo): boolean {
  if (info.superscript) {
    if (prefix !== "བ") return false;
    return (BA_PREFIX_SUPER_ROOTS[info.superscript] ?? "").includes(info.root);
  }
  return (PREFIX_ROOTS[prefix] ?? "").includes(info.root);
}

function suffix2Fits(suffix: string, suffix2: string): boolean {
  return (SUFFIX2_AFTER[suffix2] ?? "").includes(suffix);
}

/** The affixed particle at the end of the stack list, removed from `stacks` if found. */
function takeParticle(stacks: Stack[]): string | undefined {
  const n = stacks.length;
  if (n >= 2) {
    const last = stacks[n - 1] as Stack;
    if (
      last.base === "འ" &&
      last.subs.length === 0 &&
      last.signs.length === 1 &&
      (last.signs[0] === "ི" || last.signs[0] === "ོ" || last.signs[0] === "ུ")
    ) {
      stacks.pop();
      return "འ" + (last.signs[0] as string);
    }
  }
  if (n >= 3) {
    const a = stacks[n - 2] as Stack;
    const b = stacks[n - 1] as Stack;
    if (a.base === "འ" && isSimple(a) && isSimple(b) && (b.base === "ང" || b.base === "མ")) {
      stacks.splice(n - 2, 2);
      return "འ" + b.base;
    }
  }
  return undefined;
}

/**
 * Analyse one syllable. Returns null if the syllable cannot be parsed as a Tibetan syllable (in
 * strict mode this includes prefix/root pairs and second suffixes that standard spelling does
 * not allow).
 *
 * Ambiguity rules, applied to syllables without a vowel sign (inherent a):
 * - two stacks: root + suffix when the second is a suffix letter (དག: root ད, suffix ག; དམ: root
 *   ད, suffix མ), otherwise prefix + root;
 * - three stacks: prefix + root + suffix when the first letter is a valid prefix for the second
 *   (མདའ; བཀའ; དགས: prefix ད, root ག, suffix ས; གནས: prefix ག, root ན), otherwise root +
 *   suffix + second suffix (ལགས, ཐབས, གངས: root ག, suffix ང, second suffix ས);
 * - four stacks: prefix + root + suffix + second suffix (བསགས).
 */
export function analyzeSyllable(syl: string, opts: AnalyzeOptions = {}): SyllableParts | null {
  const lenient = opts.lenient === true;
  const all = parseStacks(syl);
  if (!all) return null;
  const stacks = [...all];
  const particle = takeParticle(stacks);
  if (stacks.length === 0) return null;

  let nonstandard = false;
  const fits = (prefix: string, info: StackInfo): boolean => {
    if (prefixFits(prefix, info)) return true;
    if (lenient) {
      nonstandard = true;
      return true;
    }
    return false;
  };

  let prefixStack: Stack | undefined;
  let rootStack: Stack;
  let suffixStacks: Stack[] = [];

  const vIdx = stacks.findIndex((s) => s.signs.length > 0);
  if (vIdx >= 0) {
    if (vIdx > 1) return null;
    if (stacks.some((s, i) => i !== vIdx && s.signs.length > 0)) return null;
    rootStack = stacks[vIdx] as Stack;
    if (vIdx === 1) prefixStack = stacks[0] as Stack;
    suffixStacks = stacks.slice(vIdx + 1);
    if (prefixStack) {
      if (!isSimple(prefixStack) || !PREFIX_LETTERS.includes(prefixStack.base)) return null;
      if (!fits(prefixStack.base, classifyStack(rootStack))) return null;
    }
    if (suffixStacks.length > 2) return null;
  } else {
    const k = stacks.length;
    const isSuffixStack = (s: Stack | undefined): s is Stack =>
      s !== undefined && isSimple(s) && SUFFIX_LETTERS.includes(s.base);
    const canPrefix = (p: Stack | undefined, r: Stack | undefined): boolean =>
      p !== undefined &&
      r !== undefined &&
      isSimple(p) &&
      PREFIX_LETTERS.includes(p.base) &&
      prefixFits(p.base, classifyStack(r));
    const s = stacks as [Stack, Stack, Stack, Stack];
    if (k === 1) {
      rootStack = s[0];
    } else if (k === 2) {
      if (isSuffixStack(s[1])) {
        rootStack = s[0];
        suffixStacks = [s[1]];
      } else if (
        canPrefix(s[0], s[1]) ||
        (lenient && isSimple(s[0]) && PREFIX_LETTERS.includes(s[0].base))
      ) {
        if (!canPrefix(s[0], s[1])) nonstandard = true;
        prefixStack = s[0];
        rootStack = s[1];
      } else {
        return null;
      }
    } else if (k === 3) {
      const [a, b, c] = s;
      const secondOk = (suffix: string, second: string): boolean =>
        SUFFIX2_AFTER[second] !== undefined && (suffix2Fits(suffix, second) || lenient);
      if (canPrefix(a, b) && isSuffixStack(c)) {
        prefixStack = a;
        rootStack = b;
        suffixStacks = [c];
      } else if (isSuffixStack(b) && isSimple(c) && secondOk(b.base, c.base)) {
        if (!suffix2Fits(b.base, c.base)) nonstandard = true;
        rootStack = a;
        suffixStacks = [b, c];
      } else if (lenient && isSimple(a) && PREFIX_LETTERS.includes(a.base) && isSuffixStack(c)) {
        nonstandard = true;
        prefixStack = a;
        rootStack = b;
        suffixStacks = [c];
      } else {
        return null;
      }
    } else if (k === 4) {
      const [a, b, c, d] = s;
      if (!isSuffixStack(c) || !isSimple(d) || SUFFIX2_AFTER[d.base] === undefined) return null;
      if (!suffix2Fits(c.base, d.base)) {
        if (!lenient) return null;
        nonstandard = true;
      }
      if (!canPrefix(a, b)) {
        if (!(lenient && isSimple(a) && PREFIX_LETTERS.includes(a.base))) return null;
        nonstandard = true;
      }
      prefixStack = a;
      rootStack = b;
      suffixStacks = [c, d];
    } else {
      return null;
    }
  }

  // suffixes (shared checks)
  const suffix = suffixStacks[0];
  const suffix2 = suffixStacks[1];
  if (suffix && (!isSimple(suffix) || !SUFFIX_LETTERS.includes(suffix.base))) return null;
  if (suffix2) {
    if (!isSimple(suffix2) || SUFFIX2_AFTER[suffix2.base] === undefined) return null;
    if (!suffix2Fits((suffix as Stack).base, suffix2.base)) {
      if (!lenient) return null;
      nonstandard = true;
    }
  }

  const info = classifyStack(rootStack);
  const signs = rootStack.signs;
  const standardVowel =
    signs.length === 0 || (signs.length === 1 && STANDARD_VOWEL_SIGNS.includes(signs[0] as string));
  const parts: SyllableParts = {
    syllable: syl,
    root: info.root,
    sanskrit: info.sanskrit || !standardVowel,
  };
  if (prefixStack) parts.prefix = prefixStack.base;
  if (info.superscript) parts.superscript = info.superscript;
  if (info.subscript) parts.subscript = info.subscript;
  if (signs.length > 0) parts.vowel = signs.join("");
  if (suffix) parts.suffix = suffix.base;
  if (suffix2) parts.suffix2 = suffix2.base;
  if (particle) parts.particle = particle;
  if (nonstandard) parts.nonstandard = true;
  return parts;
}

export type VowelQuality = "a" | "i" | "u" | "e" | "o";

/**
 * The vowel of a parsed syllable as a Latin letter. No vowel sign means the inherent a. For
 * Sanskrit signs the nearest Tibetan vowel is used (ཱ → a, ཻ → e, ཽ → o, ྀ → i).
 */
export function vowelQuality(parts: Pick<SyllableParts, "vowel">): VowelQuality {
  const v = parts.vowel ?? "";
  if (v.includes("ི") || v.includes("ྀ")) return "i";
  if (v.includes("ུ")) return "u";
  if (v.includes("ེ") || v.includes("ཻ")) return "e";
  if (v.includes("ོ") || v.includes("ཽ")) return "o";
  return "a";
}
