import { describe, expect, it } from "vitest";
import {
  analyzeSyllable,
  g2pSyllable,
  g2pWord,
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
    ["ཁྲག", "thrak"],
    ["ལས", "le"],
    ["དཀར", "kar"],
    ["བཀའ", "ka"],
    ["མཁའ", "kha"],
    ["རྣམ", "nam"],
    ["དབུས", "ü"],
    ["དབང", "wang"],
    ["ཐབས", "thap"],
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
    ["ཐུགས་རྗེ་ཆེ", "thukjeche"],
    ["ཟླ་བ", "dawa"],
    ["སྒྲོལ་མ", "drölma"],
    ["ཁ་ལག", "khalak"],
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
  ])("%s → %s", (tib, expected) => {
    expect(thl(tib)).toBe(expected);
  });

  it("keeps བ after a closed syllable but turns it into w after an open one", () => {
    expect(thl("ཁང་བ")).toBe("khangba");
    expect(thl("ཁ་བ")).toBe("khawa");
    expect(thl("ཁ་པ")).toBe("khapa"); // པ is never lenited
    expect(thl("ཁ་བཟང")).toBe("khazang"); // prefixed བ is silent
  });

  it("nasalizes before prefix འ and མ only after open syllables", () => {
    expect(thl("ཁ་འབུམ")).toBe("khambum"); // m before b
    expect(thl("ཁ་འཕགས")).toBe("khamphak"); // m before ph-initial
    expect(thl("ཁ་འཕྲུལ")).toBe("khanthrül"); // thr is not a labial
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
    expect(thl("ཐུའི")).toBe("thü");
    expect(thl("ཁོའི")).toBe("khö");
    expect(thl("ཁིའི")).toBe("khi");
  });

  it("འོ འུ འམ འང are approximated and flagged", () => {
    const o = g2pWord("ཀའོ");
    expect(o.thl).toBe("ko");
    expect(o.warnings.join()).toContain("approximated");
    expect(o.confidence).toBe("medium");
    expect(thl("ཀའང")).toBe("kang");
    expect(thl("ཀའམ")).toBe("kam");
    expect(thl("ཀའུ")).toBe("ku");
  });

  it("a closing particle keeps the following བ a plain b", () => {
    expect(thl("ཀའང་བ")).toBe("kangba");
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
    expect(g2pWord(" ཆུ་ བོ ").thl).toBe("chuwo");
    expect(g2pWord("ཆུ་བོ།  ").thl).toBe("chuwo");
  });

  it("handles empty and non-Tibetan input", () => {
    const e = g2pWord("");
    expect(e).toMatchObject({ thl: "", tones: [], syllables: [], confidence: "low" });
    expect(e.warnings.length).toBeGreaterThan(0);
    expect(g2pWord("abc").syllables).toEqual([]);
  });
});

describe("g2pWord: confidence", () => {
  it("high for a single regular syllable", () => {
    expect(g2pWord("ཆོས").confidence).toBe("high");
    expect(g2pWord("དགེ").confidence).toBe("high");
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

  it("low for unparsable syllables, with a warning and a placeholder", () => {
    const r = g2pWord("ཀཁ་ཀ");
    expect(r.confidence).toBe("low");
    expect(r.syllables[0]).toMatchObject({ tibetan: "ཀཁ", thl: "?" });
    expect(r.thl).toBe("?ka");
    expect(r.warnings.join()).toContain("ཀཁ");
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
    expect(r.compoundRule).toBe(true);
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

  it("applies to any status; needs-native-review gets low confidence", () => {
    for (const status of ["seed", "auto", "native-verified"] as const) {
      const r = g2pWord("བཀྲ་ཤིས", { lexicon: [entry({ word: "བཀྲ་ཤིས", status })] });
      expect(r.method).toBe("lexicon");
      expect(r.confidence).toBe("high");
    }
    const r = g2pWord("བཀྲ་ཤིས", {
      lexicon: [entry({ word: "བཀྲ་ཤིས", status: "needs-native-review" })],
    });
    expect(r.method).toBe("lexicon");
    expect(r.confidence).toBe("low");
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
