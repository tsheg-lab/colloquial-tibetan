import { describe, expect, it } from "vitest";
import {
  analyzeSyllable,
  g2pSyllable,
  g2pWord,
  indexLexicon,
  type LexiconEntry,
  type Tone,
} from "../src/index.js";

const thl = (w: string): string => g2pWord(w).thl;

describe("g2pWord: required cases", () => {
  it.each([
    ["བཀའ་འགྱུར", "kangyur"],
    ["དགེ་འདུན", "gendün"],
    ["ཨ་མདོ", "amdo"],
    ["ཆུ་བོ", "chuwo"],
    ["སྐད་ཆ", "kecha"],
    ["ཆོས", "chö"],
  ])("%s → %s", (tib, expected) => {
    expect(thl(tib)).toBe(expected);
  });
});

describe("g2pWord: single syllables", () => {
  it.each([
    ["བོད", "bö"],
    ["སྐད", "ke"],
    ["ཕྱག", "chak"],
    ["བྱང", "jang"],
    ["རྒྱ", "gya"],
    ["གྲོང", "drong"],
    ["ང", "nga"],
    ["ཡིན", "yin"],
    ["མིན", "min"],
    ["ཡུལ", "yül"],
    ["ཡོད", "yö"],
    ["གནས", "ne"],
    ["དགོས", "gö"],
    ["བཞི", "zhi"],
    ["ཁྱོད", "khyö"],
    ["ཤེས", "she"],
    ["ནང", "nang"],
    ["ཀླུ", "lu"],
    ["ཟླ", "da"],
    ["ལྷ", "lha"],
    ["ཆུ", "chu"],
    ["ཁྲག", "trak"],
    ["ལས", "le"],
    ["དཀར", "kar"],
    ["བཀའ", "ka"],
    ["མཁའ", "kha"],
    ["རྣམ", "nam"],
    ["དབུས", "ü"],
    ["དབང", "wang"],
    ["ཐབས", "tap"],
    ["ལགས", "lak"],
    ["སྒྲུབ", "drup"],
    ["མཚན", "tsen"],
    ["ཁའི", "khe"],
    ["པའི", "pe"],
    ["བོདའི", "bö"],
  ])("%s → %s", (tib, expected) => {
    expect(thl(tib)).toBe(expected);
  });
});

describe("g2pWord: words", () => {
  it.each([
    ["ལྷ་ས", "lhasa"],
    ["བཀྲ་ཤིས", "trashi"],
    ["བདེ་ལེགས", "delek"],
    ["བཀྲ་ཤིས་བདེ་ལེགས", "trashidelek"],
    ["ཐུགས་རྗེ་ཆེ", "tukjeche"],
    ["ཟླ་བ", "dawa"],
    ["སྒྲོལ་མ", "drölma"],
    ["ཁ་ལག", "khalak"],
    ["ཐང་ཀ", "tangka"],
    ["ཐུབ་བསྟན", "tupten"],
    ["ཕུན་ཚོགས", "püntsok"],
    ["ཁྲི་སྲོང", "trisong"],
    ["ཕྲ་མོ", "tramo"],
    ["ཐང་ཐོང", "tangtong"],
    ["དཀར་པོ", "karpo"],
    ["ཡག་པོ", "yakpo"],
    ["ཁྱེད་རང", "khyerang"],
    ["སྐུ་འབུམ", "kumbum"],
    ["མཁའ་འགྲོ", "khandro"],
    ["དགེ་བ", "gewa"],
    ["ཁང་པ", "khangpa"],
    ["ཡོད་རེད", "yöre"],
    ["བསྟན་འཛིན", "tendzin"],
    ["སངས་རྒྱས", "sanggye"],
    ["དབང་ཕྱུག", "wangchuk"],
    ["འཇིག་རྟེན", "jikten"],
    ["བླ་མ", "lama"],
    ["མཚན་མོ", "tsenmo"],
    ["ཨ་མ", "ama"],
    ["ཡི་གེ", "yige"],
    ["བོད་ཡིག", "böyik"],
    ["ཆུ་ཚོད", "chutsö"],
    ["དགེ་བཤེས", "geshe"],
    ["ཆོས་ཁང", "chökhang"],
    ["མཐོ", "to"],
    ["མཐའ", "ta"],
    ["མཐུན་པོ", "tünpo"],
    ["མཐོང", "tong"],
    ["སློབ་གྲྭ", "lopdra"],
    ["གྲྭ་པ", "drapa"],
    ["དྲྭ་བ", "drawa"],
    ["རྩྭ", "tsa"],
    ["ཕྱྭ", "cha"],
    ["ཞྭ", "zha"],
    ["མདའི", "de"],
    ["དགའི", "ge"],
    ["བཀའི", "ke"],
    ["དགའོ", "gao"],
    ["དགའམ", "gam"],
    ["བརྒྱའི", "gye"],
    ["ལེའུ", "leu"],
  ])("%s → %s", (tib, expected) => {
    expect(thl(tib)).toBe(expected);
  });

  it("THL Simplified initials: no aspiration mark on ཐ ཕ, tr for the ra-btags of ཀ ཁ ཐ ཏ པ ཕ", () => {
    expect(thl("ཐ")).toBe("ta");
    expect(thl("ཕ")).toBe("pa");
    expect(thl("ཁ")).toBe("kha");
    expect(thl("ཆ")).toBe("cha");
    expect(thl("ཚ")).toBe("tsa");
    expect(thl("ཅ")).toBe("cha");
    for (const s of ["ཁྲ", "ཐྲ", "ཕྲ", "ཀྲ", "ཏྲ", "པྲ"]) expect(thl(s), s).toBe("tra");
    for (const s of ["གྲ", "དྲ", "བྲ"]) expect(thl(s), s).toBe("dra");
    expect(thl("ཕྱ")).toBe("cha");
    expect(thl("པྱ")).toBe("cha");
  });

  it("reads བ as w after an open syllable and (a, o only) after ng, r, l; otherwise it stays b", () => {
    expect(thl("རྒྱལ་བ")).toBe("gyelwa");
    expect(thl("གསང་བ")).toBe("sangwa");
    expect(thl("སེར་བ")).toBe("serwa");
    expect(thl("སྐྱོང་བ")).toBe("kyongwa");
    expect(thl("ཁང་བ")).toBe("khangwa");
    expect(thl("ཁང་པ")).toBe("khangpa"); // པ is never lenited
    expect(thl("ཁ་བ")).toBe("khawa");
    // other finals keep b: k p m n and the silent ད ས
    expect(thl("ཁག་བ")).toBe("khakba");
    expect(thl("ཁབ་བ")).toBe("khapba");
    expect(thl("ཁམ་བ")).toBe("khamba");
    expect(thl("ཁན་བ")).toBe("khenba");
    expect(thl("ཁད་བ")).toBe("kheba");
    expect(thl("ཁས་བ")).toBe("kheba");
    expect(thl("ཁ་པ")).toBe("khapa"); // པ is never lenited
    expect(thl("ཁ་བཟང")).toBe("khazang"); // prefixed བ is silent
  });

  it("keeps b in བུ after ng, r, l (norbu, drilbu); བེ and བི keep b there too", () => {
    expect(thl("ནོར་བུ")).toBe("norbu");
    expect(thl("དྲིལ་བུ")).toBe("drilbu");
    expect(thl("གསང་བུ")).toBe("sangbu");
    expect(thl("གསང་བི")).toBe("sangbi");
    expect(thl("གསང་བེ")).toBe("sangbe");
    expect(g2pWord("ནོར་བུ").rules).toEqual([]);
    // བོ and བ are still lenited there, and བུ after an open syllable too
    expect(thl("གསང་བོ")).toBe("sangwo");
    expect(thl("ཆེར་བོ")).toBe("cherwo");
    expect(thl("ཆུ་བུ")).toBe("chuwu");
    expect(g2pWord("གསང་བ").rules).toEqual(["b-to-w:1"]);
  });

  it("nasalizes before prefix འ and མ only after open syllables", () => {
    expect(thl("ཁ་འབུམ")).toBe("khambum"); // m before b
    expect(thl("ཁ་འཕགས")).toBe("khampak"); // m before p-initial
    expect(thl("ཁ་འཕྲུལ")).toBe("khantrül"); // tr is not a labial
    expect(thl("ཁ་འགྲོ")).toBe("khandro");
    expect(thl("ཁང་འགྲོ")).toBe("khangdro"); // closed: no nasal
    expect(thl("ཁ་མཆོད")).toBe("khamchö"); // prefix མ always m
    expect(thl("སྐུ་མཁའ")).toBe("kumkha");
  });

  it("does not nasalize for prefixes ག ད བ or for the first syllable", () => {
    expect(thl("ཁ་བཀའ")).toBe("khaka");
    expect(thl("ཁ་དགེ")).toBe("khage");
    expect(thl("འགྱུར")).toBe("gyur");
    expect(thl("མདོ")).toBe("do");
  });

  it("joins syllables without spaces or hyphens", () => {
    const r = g2pWord("བཀྲ་ཤིས་བདེ་ལེགས");
    expect(r.thl).toBe(r.syllables.map((s) => s.thl).join(""));
    expect(r.thl).not.toMatch(/[\s-]/);
  });

  it("only produces ASCII letters, ö and ü in NFC", () => {
    for (const w of ["དགེ་འདུན", "ཆོས", "བཀའ་འགྱུར", "སྒྲོལ་མ", "ཡུལ", "བོདའི"]) {
      const out = thl(w);
      expect(out).toBe(out.normalize("NFC"));
      expect(out).toMatch(/^[a-zöü]+$/);
    }
  });
});

describe("g2pWord: particles", () => {
  it("འི fronts the vowel when no consonant is sounded", () => {
    expect(thl("ཁའི")).toBe("khe");
    expect(thl("ཐུའི")).toBe("tü");
    expect(thl("ཁོའི")).toBe("khö");
    expect(thl("ཁིའི")).toBe("khi");
  });

  it("འོ འུ add their vowel, འམ འང add a nasal; all are approximated and flagged", () => {
    const o = g2pWord("ཀའོ");
    expect(o.thl).toBe("kao");
    expect(o.warnings.join()).toContain("approximated");
    expect(o.confidence).toBe("medium");
    expect(thl("ཀའང")).toBe("kang");
    expect(thl("ཀའམ")).toBe("kam");
    expect(thl("ཀའུ")).toBe("kau");
    expect(thl("ཀོའོ")).toBe("ko"); // identical vowel is not doubled
    expect(thl("ལེའུ")).toBe("leu");
    expect(thl("ཀེའུ")).toBe("keu");
  });

  it("a particle on a prefix + root + འ syllable shares the suffix འ", () => {
    expect(thl("མདའི")).toBe("de");
    expect(g2pWord("མདའི").warnings).toEqual([]);
  });

  it("a closing particle འང ends the syllable in ng: a following བ is read w", () => {
    expect(thl("ཀའང་བ")).toBe("kangwa");
  });
});

describe("g2pWord: result shape", () => {
  it("returns per-syllable breakdown, tones, method and normalized word", () => {
    const r = g2pWord("བཀའ་འགྱུར་");
    expect(r).toMatchObject({
      word: "བཀའ་འགྱུར",
      thl: "kangyur",
      tones: ["H", "L"],
      method: "rules",
    });
    expect(r.syllables).toEqual([
      { tibetan: "བཀའ", thl: "kan", tone: "H" },
      { tibetan: "འགྱུར", thl: "gyur", tone: "L" },
    ]);
  });

  it("normalizes its input first (shad, spaces, decomposed letters)", () => {
    expect(g2pWord("ཆོས།").word).toBe("ཆོས");
    // "tsheg + space" is a phrase boundary since normalizeUnicode keeps it (see normalize.ts).
    expect(g2pWord(" ཆུ་ བོ ").thl).toBe("chu bo");
    expect(g2pWord(" ཆུ་བོ ").thl).toBe("chuwo");
    expect(g2pWord("ཆུ་བོ།  ").thl).toBe("chuwo");
  });

  it("pronounces the parts of a phrase separately: no compound rules across spaces or shad", () => {
    for (const input of ["ཆུ བོ", "ཆུ་།བོ", "ཆུ། བོ", "ཆུ abc བོ"]) {
      const r = g2pWord(input);
      expect(r.thl, input).toBe("chu bo");
      expect(r.word, input).toBe("ཆུ བོ");
      expect(r.syllables.map((s) => s.tibetan)).toEqual(["ཆུ", "བོ"]);
      expect(r.rules).toEqual([]);
      expect(r.warnings.join(), input).toContain("2 words");
    }
    expect(g2pWord("ཆུ་བོ").thl).toBe("chuwo");
    expect(g2pWord("ཆོས། ").warnings).toEqual([]);
  });

  it("handles empty and non-Tibetan input", () => {
    const e = g2pWord("");
    expect(e).toMatchObject({ thl: "", tones: [], syllables: [], confidence: "low" });
    expect(e.warnings.length).toBeGreaterThan(0);
    expect(g2pWord("abc").syllables).toEqual([]);
  });
});

describe("g2pWord: confidence", () => {
  it("rules never give high: a single regular syllable is medium", () => {
    expect(g2pWord("ཆོས").confidence).toBe("medium");
    expect(g2pWord("དགེ").confidence).toBe("medium");
    expect(g2pWord("གནས").confidence).toBe("medium");
  });

  it("a phrase with the 'pronounced separately' warning is at most medium, even from native-verified entries", () => {
    const r = g2pWord("ཆུ བོ");
    expect(r.warnings.join()).toContain("pronounced separately");
    expect(r.confidence).toBe("medium");
    const verified = (word: string): LexiconEntry => ({
      id: "lhasa-000001",
      word,
      dialect: "lhasa",
      pronunciation: { thl: "x", tones: ["H"] },
      gloss_en: "",
      source: "test",
      license: "CC-BY-SA-4.0",
      status: "native-verified",
    });
    const lexicon = [verified("ཆུ"), verified("བོ")];
    expect(g2pWord("ཆུ", { lexicon }).confidence).toBe("high");
    expect(g2pWord("ཆུ བོ", { lexicon }).confidence).toBe("medium");
  });

  it("medium for multisyllabic words and compound rules", () => {
    expect(g2pWord("ཁང་པ").confidence).toBe("medium");
    expect(g2pWord("ཆུ་བོ").confidence).toBe("medium");
    expect(g2pWord("བཀའ་འགྱུར").confidence).toBe("medium");
  });

  it("low for Sanskrit syllables", () => {
    const r = g2pWord("ཧཱུྃ");
    expect(r.confidence).toBe("low");
    expect(r.thl).toBe("hum");
    expect(r.warnings.join()).toContain("Sanskrit");
    expect(g2pWord("ཨོཾ་མ").confidence).toBe("low");
  });

  it("low for unparsable syllables: empty thl, unparsed flag, warning, no placeholder", () => {
    const r = g2pWord("ཀཁ་ཀ");
    expect(r.confidence).toBe("low");
    expect(r.syllables[0]).toEqual({ tibetan: "ཀཁ", thl: "", tone: "L", unparsed: true });
    expect(r.syllables[1]).toEqual({ tibetan: "ཀ", thl: "ka", tone: "H" });
    expect(r.thl).toBe("ka");
    expect(r.thl).not.toContain("?");
    expect(r.warnings.join()).toContain("ཀཁ");
  });

  it("པདྨ is unparsable: warning, empty thl, low confidence", () => {
    const r = g2pWord("པདྨ");
    expect(r.thl).toBe("");
    expect(r.confidence).toBe("low");
    expect(r.syllables[0]?.unparsed).toBe(true);
    expect(r.warnings.length).toBeGreaterThan(0);
  });

  it("ༀ is built in as om (low confidence: Sanskrit)", () => {
    const r = g2pWord("ༀ");
    expect(r.thl).toBe("om");
    expect(r.tones).toEqual(["H"]);
    expect(r.confidence).toBe("low");
    expect(r.warnings.join()).toContain("Sanskrit");
    expect(g2pWord("ༀ་མ་ཎི").thl.startsWith("om")).toBe(true);
  });

  it("ambiguous parses get a warning and at most medium confidence", () => {
    for (const w of ["དངས", "མངས"]) {
      const r = g2pWord(w);
      expect(r.thl, w).toBe("nge");
      expect(r.confidence, w).toBe("medium");
      expect(r.warnings.join(), w).toContain("ambiguous");
    }
    const r = g2pWord("དགའོ");
    expect(r.confidence).toBe("medium");
    expect(r.warnings.join()).toContain("ambiguous");
  });

  it("notes nasalization before an aspirated initial as uncertain", () => {
    const r = g2pWord("ཆུ་འཁོར");
    expect(r.thl).toBe("chunkhor");
    expect(r.warnings.join()).toContain("aspirated");
    expect(g2pWord("ཁ་འབུམ").warnings).toEqual([]);
  });

  it("lists the compound rules that fired", () => {
    expect(g2pWord("ཆུ་བོ").rules).toEqual(["b-to-w:1"]);
    expect(g2pWord("བཀའ་འགྱུར").rules).toEqual(["nasalization:0"]);
    expect(g2pWord("ཆོས").rules).toEqual([]);
  });

  it("low and flagged for nonstandard prefix/root combinations", () => {
    const r = g2pWord("གཀོ");
    expect(r.confidence).toBe("low");
    expect(r.thl).toBe("ko");
    expect(r.warnings.join()).toContain("nonstandard");
  });
});

describe("tone", () => {
  const tone = (syl: string): Tone => {
    const p = analyzeSyllable(syl);
    if (!p) throw new Error(`cannot analyse ${syl}`);
    return g2pSyllable(p).tone;
  };

  it.each([
    ["ཀ", "H"],
    ["ག", "L"],
    ["སྣ", "H"],
    ["ན", "L"],
    ["ལྷ", "H"],
    ["ཟླ", "L"],
    ["དམར", "H"],
    ["བྱ", "L"],
    ["ཕྱ", "H"],
  ] as const)("%s → %s", (syl, expected) => {
    expect(tone(syl)).toBe(expected);
  });

  it.each("ཀཁཅཆཏཐཔཕཙཚཤསཧཨ".split(""))("high root %s", (c) => {
    expect(tone(c)).toBe("H");
  });

  it.each("གཇདབཛཞཟའ".split(""))("low root %s", (c) => {
    expect(tone(c)).toBe("L");
  });

  it.each("ངཉནམཡརལཝ".split(""))("unprefixed sonorant %s is low", (c) => {
    expect(tone(c)).toBe("L");
  });

  it("sonorants with a prefix or superscript are high", () => {
    for (const s of [
      "རྣ",
      "སྣ",
      "སྙ",
      "སྨ",
      "རྨ",
      "རྙ",
      "རླུང",
      "དམར",
      "གཉིས",
      "གནས",
      "མཉམ",
      "གཡག",
      "རྔ",
      "ལྔ",
    ]) {
      expect(tone(s), s).toBe("H");
    }
  });

  it("voiced obstruents stay low with a prefix or superscript", () => {
    for (const s of ["དགེ", "བརྒྱ", "སྒོ", "རྗེ", "བཟང", "གཟིགས", "འཛིན", "འབུམ", "སྡེ", "སྦ"]) {
      expect(tone(s), s).toBe("L");
    }
  });

  it("subscripts follow the root", () => {
    expect(tone("ཀྲ")).toBe("H");
    expect(tone("ཁྲ")).toBe("H");
    expect(tone("ཏྲ")).toBe("H");
    expect(tone("ཐྲ")).toBe("H");
    expect(tone("པྲ")).toBe("H");
    expect(tone("ཕྲ")).toBe("H");
    expect(tone("སྲ")).toBe("H");
    expect(tone("ཤྲ")).toBe("H");
    expect(tone("གྲ")).toBe("L");
    expect(tone("དྲ")).toBe("L");
    expect(tone("བྲ")).toBe("L");
    expect(tone("མྲ")).toBe("L");
    expect(tone("ཀྱ")).toBe("H");
    expect(tone("ཁྱ")).toBe("H");
    expect(tone("གྱ")).toBe("L");
    expect(tone("པྱ")).toBe("H");
    expect(tone("མྱ")).toBe("L");
    expect(tone("ཀྭ")).toBe("H");
  });

  it("lateral stacks are high except ཟླ", () => {
    for (const s of ["ཀླ", "གླ", "བླ", "སླ", "རླ"]) expect(tone(s), s).toBe("H");
    expect(tone("ཟླ")).toBe("L");
  });

  it("word tones list one tone per syllable", () => {
    expect(g2pWord("དགེ་འདུན").tones).toEqual(["L", "L"]);
    expect(g2pWord("ལྷ་ས").tones).toEqual(["H", "H"]);
    expect(g2pWord("ཁ་ལག").tones).toEqual(["H", "L"]);
  });
});

describe("g2pSyllable", () => {
  it("exposes onset, nucleus and coda", () => {
    const p = analyzeSyllable("ཁྱེད");
    expect(p).not.toBeNull();
    const r = g2pSyllable(p!);
    expect(r).toMatchObject({ onset: "khy", nucleus: "e", coda: "", thl: "khye", open: false });
  });

  it("applies the w rule only with context", () => {
    const p = analyzeSyllable("བོ")!;
    expect(g2pSyllable(p).thl).toBe("bo");
    expect(g2pSyllable(p, { index: 1, prevOpen: false }).thl).toBe("bo");
    const r = g2pSyllable(p, { index: 1, prevOpen: true });
    expect(r.thl).toBe("wo");
    expect(r.rules).toEqual(["b-to-w"]);
    expect(g2pSyllable(p, { index: 1, prevOpen: false, prevCoda: "ng" }).thl).toBe("wo");
    expect(g2pSyllable(p, { index: 1, prevOpen: false, prevCoda: "k" }).thl).toBe("bo");
    expect(g2pSyllable(p, { index: 1, prevOpen: false, prevCoda: "k" }).rules).toEqual([]);
    // བུ is lenited after an open syllable only
    const bu = analyzeSyllable("བུ")!;
    expect(g2pSyllable(bu, { index: 1, prevOpen: true }).thl).toBe("wu");
    expect(g2pSyllable(bu, { index: 1, prevOpen: false, prevCoda: "r" }).thl).toBe("bu");
  });

  it("umlauts a o u before ད ས ན ལ but not before other finals", () => {
    const t = (s: string) => g2pSyllable(analyzeSyllable(s)!).thl;
    expect(t("ཀད")).toBe("ke");
    expect(t("ཀོད")).toBe("kö");
    expect(t("ཀུད")).toBe("kü");
    expect(t("ཀུས")).toBe("kü");
    expect(t("ཀུན")).toBe("kün");
    expect(t("ཀུལ")).toBe("kül");
    expect(t("ཀིད")).toBe("ki");
    expect(t("ཀེད")).toBe("ke");
    expect(t("ཀུག")).toBe("kuk");
    expect(t("ཀུང")).toBe("kung");
    expect(t("ཀུབ")).toBe("kup");
    expect(t("ཀུམ")).toBe("kum");
    expect(t("ཀུར")).toBe("kur");
    expect(t("ཀུགས")).toBe("kuk");
  });
});

describe("lexicon override", () => {
  const entry = (over: Partial<LexiconEntry> & { word: string }): LexiconEntry => ({
    id: "lhasa-000001",
    dialect: "lhasa",
    pronunciation: { thl: "tashi", tones: ["H", "H"] },
    gloss_en: "",
    source: "test",
    license: "CC-BY-SA-4.0",
    status: "native-verified",
    ...over,
  });

  it("uses a Map entry for the whole word", () => {
    const lex = new Map([["བཀྲ་ཤིས", entry({ word: "བཀྲ་ཤིས" })]]);
    const r = g2pWord("བཀྲ་ཤིས", { lexicon: lex });
    expect(r).toMatchObject({
      thl: "tashi",
      tones: ["H", "H"],
      method: "lexicon",
      confidence: "high",
      word: "བཀྲ་ཤིས",
    });
    expect(r.syllables.map((s) => s.tibetan)).toEqual(["བཀྲ", "ཤིས"]);
    expect(r.syllables.map((s) => s.tone)).toEqual(["H", "H"]);
  });

  it("accepts an array and matches the normalized word", () => {
    const r = g2pWord("བཀྲ་ཤིས་།", { lexicon: [entry({ word: "བཀྲ་ཤིས" })] });
    expect(r.method).toBe("lexicon");
    expect(r.thl).toBe("tashi");
  });

  it("falls back to rules for words that are not in the lexicon", () => {
    const r = g2pWord("ཆོས", { lexicon: [entry({ word: "བཀྲ་ཤིས" })] });
    expect(r.method).toBe("rules");
    expect(r.thl).toBe("chö");
  });

  it("confidence follows the entry status and the status is exposed", () => {
    const expected = {
      "native-verified": "high",
      seed: "medium",
      auto: "low",
      "needs-native-review": "low",
    } as const;
    for (const [status, confidence] of Object.entries(expected) as [
      keyof typeof expected,
      string,
    ][]) {
      const r = g2pWord("བཀྲ་ཤིས", { lexicon: [entry({ word: "བཀྲ་ཤིས", status })] });
      expect(r.method).toBe("lexicon");
      expect(r.confidence, status).toBe(confidence);
      expect(r.status).toBe(status);
    }
    expect(g2pWord("ཆོས").status).toBeUndefined();
  });

  it("an entry overrides the rules for irregular words (རྡོ་རྗེ dorje, ལྔ་བཅུ ngapchu)", () => {
    expect(g2pWord("རྡོ་རྗེ").thl).not.toBe("dorje"); // the rules do not know it
    const lexicon = [
      entry({ word: "རྡོ་རྗེ", pronunciation: { thl: "dorje", tones: ["H", "L"] } }),
      entry({ word: "ལྔ་བཅུ", pronunciation: { thl: "ngapchu", tones: ["H", "H"] } }),
    ];
    const r = g2pWord("རྡོ་རྗེ", { lexicon });
    expect(r).toMatchObject({ thl: "dorje", method: "lexicon", tones: ["H", "L"] });
    expect(g2pWord("ལྔ་བཅུ", { lexicon }).thl).toBe("ngapchu");
  });

  it("uses a prebuilt index (Map keyed by normalized word) without re-indexing it", () => {
    const e = entry({ word: "ignored" });
    // the key, not entry.word, decides: a Map is already an index
    const index = new Map([["བཀྲ་ཤིས", e]]);
    expect(g2pWord("བཀྲ་ཤིས", { lexicon: index }).thl).toBe("tashi");
    expect(g2pWord("ignored", { lexicon: index }).method).toBe("rules");
    const built = indexLexicon([entry({ word: "བཀྲ་ཤིས་" })]);
    expect([...built.keys()]).toEqual(["བཀྲ་ཤིས"]);
    expect(indexLexicon(built)).toBe(built);
  });

  it("checks the dialect on lookup even for an index", () => {
    const index = new Map([["བཀྲ་ཤིས", entry({ word: "བཀྲ་ཤིས", dialect: "amdo" })]]);
    expect(g2pWord("བཀྲ་ཤིས", { lexicon: index }).method).toBe("rules");
    expect(g2pWord("བཀྲ་ཤིས", { lexicon: index, dialect: "amdo" }).method).toBe("lexicon");
  });

  it("ignores entries of another dialect", () => {
    const r = g2pWord("བཀྲ་ཤིས", { lexicon: [entry({ word: "བཀྲ་ཤིས", dialect: "amdo" })] });
    expect(r.method).toBe("rules");
  });

  it("keeps the rule breakdown only when it agrees with the lexicon", () => {
    const agree = g2pWord("ཆོས", {
      lexicon: [entry({ word: "ཆོས", pronunciation: { thl: "chö", tones: ["H"] } })],
    });
    expect(agree.method).toBe("lexicon");
    expect(agree.syllables[0]).toEqual({ tibetan: "ཆོས", thl: "chö", tone: "H" });
    const differ = g2pWord("ཆོས", {
      lexicon: [entry({ word: "ཆོས", pronunciation: { thl: "chö'", tones: ["H"] } })],
    });
    expect(differ.thl).toBe("chö'");
    expect(differ.syllables[0]?.thl).toBe("");
  });

  it("warns if the lexicon tones do not match the syllable count", () => {
    const r = g2pWord("བཀྲ་ཤིས", {
      lexicon: [entry({ word: "བཀྲ་ཤིས", pronunciation: { thl: "tashi", tones: ["H"] } })],
    });
    expect(r.warnings.length).toBe(1);
    expect(r.syllables.map((s) => s.tone)).toEqual(["H", "H"]);
  });
});
