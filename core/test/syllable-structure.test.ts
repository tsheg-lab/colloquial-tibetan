import { describe, expect, it } from "vitest";
import { analyzeSyllable, vowelQuality, type SyllableParts } from "../src/index.js";

function parts(syl: string, lenient = false): Omit<SyllableParts, "syllable"> | null {
  const p = analyzeSyllable(syl, { lenient });
  if (!p) return null;
  const { syllable, ...rest } = p;
  expect(syllable).toBe(syl);
  return rest;
}

describe("analyzeSyllable: plain syllables", () => {
  it("parses a single letter with the inherent vowel", () => {
    expect(parts("ཀ")).toEqual({ root: "ཀ", sanskrit: false });
    expect(parts("ང")).toEqual({ root: "ང", sanskrit: false });
    expect(parts("འ")).toEqual({ root: "འ", sanskrit: false });
  });

  it("parses vowel signs", () => {
    expect(parts("ཀི")).toEqual({ root: "ཀ", vowel: "ི", sanskrit: false });
    expect(parts("ཀུ")).toEqual({ root: "ཀ", vowel: "ུ", sanskrit: false });
    expect(parts("ཀེ")).toEqual({ root: "ཀ", vowel: "ེ", sanskrit: false });
    expect(parts("ཀོ")).toEqual({ root: "ཀ", vowel: "ོ", sanskrit: false });
    expect(parts("ཨོ")).toEqual({ root: "ཨ", vowel: "ོ", sanskrit: false });
  });

  it("parses every first suffix", () => {
    for (const s of "གངདནབམའརལས") {
      expect(parts("ཀ" + s)).toEqual({ root: "ཀ", suffix: s, sanskrit: false });
    }
  });

  it("parses vowel + suffix", () => {
    expect(parts("ཡོད")).toEqual({ root: "ཡ", vowel: "ོ", suffix: "ད", sanskrit: false });
    expect(parts("ཆོས")).toEqual({ root: "ཆ", vowel: "ོ", suffix: "ས", sanskrit: false });
  });
});

describe("analyzeSyllable: vowelless ambiguities", () => {
  it("two letters: root + suffix (དག, དམ)", () => {
    expect(parts("དག")).toEqual({ root: "ད", suffix: "ག", sanskrit: false });
    expect(parts("དམ")).toEqual({ root: "ད", suffix: "མ", sanskrit: false });
    expect(parts("གས")).toEqual({ root: "ག", suffix: "ས", sanskrit: false });
  });

  it("three letters: prefix + root + suffix (མདའ, བཀའ)", () => {
    expect(parts("མདའ")).toEqual({ prefix: "མ", root: "ད", suffix: "འ", sanskrit: false });
    expect(parts("བཀའ")).toEqual({ prefix: "བ", root: "ཀ", suffix: "འ", sanskrit: false });
    expect(parts("མཁའ")).toEqual({ prefix: "མ", root: "ཁ", suffix: "འ", sanskrit: false });
  });

  it("three letters ending in ས: prefix reading when the prefix is valid (དགས, བགས, གནས)", () => {
    expect(parts("དགས")).toEqual({ prefix: "ད", root: "ག", suffix: "ས", sanskrit: false });
    expect(parts("བགས")).toEqual({ prefix: "བ", root: "ག", suffix: "ས", sanskrit: false });
    expect(parts("གནས")).toEqual({ prefix: "ག", root: "ན", suffix: "ས", sanskrit: false });
  });

  it("three letters ending in ས: root + suffix + second suffix otherwise", () => {
    expect(parts("ལགས")).toEqual({ root: "ལ", suffix: "ག", suffix2: "ས", sanskrit: false });
    expect(parts("ཐབས")).toEqual({ root: "ཐ", suffix: "བ", suffix2: "ས", sanskrit: false });
    // ག is not a prefix for ང, so this is root ག + ངས
    expect(parts("གངས")).toEqual({ root: "ག", suffix: "ང", suffix2: "ས", sanskrit: false });
    expect(parts("ཡངས")).toEqual({ root: "ཡ", suffix: "ང", suffix2: "ས", sanskrit: false });
  });

  it("four letters: prefix + root + suffix + second suffix", () => {
    expect(parts("བསགས")).toEqual({
      prefix: "བ",
      root: "ས",
      suffix: "ག",
      suffix2: "ས",
      sanskrit: false,
    });
  });

  it("archaic second suffix ད after ན ར ལ", () => {
    expect(parts("ཀནད")).toEqual({ root: "ཀ", suffix: "ན", suffix2: "ད", sanskrit: false });
  });
});

describe("analyzeSyllable: stacks", () => {
  it("superscripts", () => {
    expect(parts("སྐད")).toEqual({ superscript: "ས", root: "ཀ", suffix: "ད", sanskrit: false });
    expect(parts("རྒ")).toEqual({ superscript: "ར", root: "ག", sanskrit: false });
    expect(parts("ལྟ")).toEqual({ superscript: "ལ", root: "ཏ", sanskrit: false });
    expect(parts("སྣ")).toEqual({ superscript: "ས", root: "ན", sanskrit: false });
    expect(parts("ལྷ")).toEqual({ superscript: "ལ", root: "ཧ", sanskrit: false });
    expect(parts("རླུང")).toEqual({
      superscript: "ར",
      root: "ལ",
      vowel: "ུ",
      suffix: "ང",
      sanskrit: false,
    });
  });

  it("subscripts", () => {
    expect(parts("ཀྱི")).toEqual({ root: "ཀ", subscript: "ཡ", vowel: "ི", sanskrit: false });
    expect(parts("གྲོང")).toEqual({
      root: "ག",
      subscript: "ར",
      vowel: "ོ",
      suffix: "ང",
      sanskrit: false,
    });
    expect(parts("ཟླ")).toEqual({ root: "ཟ", subscript: "ལ", sanskrit: false });
    expect(parts("བླ")).toEqual({ root: "བ", subscript: "ལ", sanskrit: false });
    expect(parts("ཀྭ")).toEqual({ root: "ཀ", subscript: "ཝ", sanskrit: false });
    expect(parts("སྲ")).toEqual({ root: "ས", subscript: "ར", sanskrit: false });
  });

  it("three-letter stacks", () => {
    expect(parts("རྒྱ")).toEqual({
      superscript: "ར",
      root: "ག",
      subscript: "ཡ",
      sanskrit: false,
    });
    expect(parts("སྒྲ")).toEqual({
      superscript: "ས",
      root: "ག",
      subscript: "ར",
      sanskrit: false,
    });
    expect(parts("སྐྱ")).toMatchObject({ superscript: "ས", root: "ཀ", subscript: "ཡ" });
  });
});

describe("analyzeSyllable: prefixes", () => {
  it("prefix + root with vowel and suffix", () => {
    expect(parts("འགྱུར")).toEqual({
      prefix: "འ",
      root: "ག",
      subscript: "ཡ",
      vowel: "ུ",
      suffix: "ར",
      sanskrit: false,
    });
    expect(parts("དགེ")).toEqual({ prefix: "ད", root: "ག", vowel: "ེ", sanskrit: false });
    expect(parts("བཀྲ")).toEqual({ prefix: "བ", root: "ཀ", subscript: "ར", sanskrit: false });
    expect(parts("གཡག")).toEqual({ prefix: "ག", root: "ཡ", suffix: "ག", sanskrit: false });
    expect(parts("དབུས")).toEqual({
      prefix: "ད",
      root: "བ",
      vowel: "ུ",
      suffix: "ས",
      sanskrit: false,
    });
  });

  it("prefix བ with superscripted roots, with second suffix", () => {
    expect(parts("བསྒྲུབས")).toEqual({
      prefix: "བ",
      superscript: "ས",
      root: "ག",
      subscript: "ར",
      vowel: "ུ",
      suffix: "བ",
      suffix2: "ས",
      sanskrit: false,
    });
    expect(parts("བརྒྱ")).toMatchObject({ prefix: "བ", superscript: "ར", root: "ག" });
    expect(parts("བསྟན")).toEqual({
      prefix: "བ",
      superscript: "ས",
      root: "ཏ",
      suffix: "ན",
      sanskrit: false,
    });
  });

  it("accepts each prefix with a valid root", () => {
    const valid: Record<string, string> = {
      ག: "ཅཉཏདནཙཞཟཡཤས",
      ད: "ཀགངཔབམ",
      བ: "ཀགཅཏདཙཞཟཤས",
      མ: "ཁགངཆཇཉཏདནཙཚཛ",
      འ: "ཁགཆཇཐདཕབཚཛ",
    };
    for (const [prefix, roots] of Object.entries(valid)) {
      for (const root of roots) {
        const p = analyzeSyllable(prefix + root + "ོ");
        expect(p, prefix + root).toMatchObject({ prefix, root });
      }
    }
  });

  it("rejects invalid prefix + root pairs in strict mode", () => {
    expect(analyzeSyllable("གཀོ")).toBeNull();
    expect(analyzeSyllable("འཀོ")).toBeNull();
    expect(analyzeSyllable("མཐོ")).toBeNull();
    expect(analyzeSyllable("དརྒོ")).toBeNull(); // only བ takes superscripted roots
    expect(analyzeSyllable("བཔོ")).toBeNull();
  });

  it("lenient mode accepts them and marks the parse nonstandard", () => {
    expect(parts("གཀོ", true)).toEqual({
      prefix: "ག",
      root: "ཀ",
      vowel: "ོ",
      sanskrit: false,
      nonstandard: true,
    });
    expect(analyzeSyllable("གཀོ", { lenient: true })?.nonstandard).toBe(true);
    expect(analyzeSyllable("དགོ", { lenient: true })?.nonstandard).toBeUndefined();
  });

  it("rejects an invalid second suffix in strict mode only", () => {
    expect(analyzeSyllable("ཀགད")).toBeNull();
    expect(parts("ཀགད", true)).toMatchObject({ root: "ཀ", suffix: "ག", suffix2: "ད" });
  });
});

describe("analyzeSyllable: affixed particles", () => {
  it("འི after an open syllable", () => {
    expect(parts("པའི")).toEqual({ root: "པ", particle: "འི", sanskrit: false });
    expect(parts("མའི")).toEqual({ root: "མ", particle: "འི", sanskrit: false });
  });

  it("འི after a suffix", () => {
    expect(parts("བོདའི")).toEqual({
      root: "བ",
      vowel: "ོ",
      suffix: "ད",
      particle: "འི",
      sanskrit: false,
    });
  });

  it("འོ འུ འམ འང", () => {
    expect(parts("ཀའོ")).toEqual({ root: "ཀ", particle: "འོ", sanskrit: false });
    expect(parts("ཀའུ")).toEqual({ root: "ཀ", particle: "འུ", sanskrit: false });
    expect(parts("ཀའམ")).toEqual({ root: "ཀ", particle: "འམ", sanskrit: false });
    expect(parts("ཀའང")).toEqual({ root: "ཀ", particle: "འང", sanskrit: false });
  });

  it("a lone འི is a syllable with root འ, not a particle", () => {
    expect(parts("འི")).toEqual({ root: "འ", vowel: "ི", sanskrit: false });
  });

  it("འ as a plain suffix is not a particle", () => {
    expect(parts("ཀའ")).toEqual({ root: "ཀ", suffix: "འ", sanskrit: false });
  });
});

describe("analyzeSyllable: Sanskrit and invalid input", () => {
  it("marks Sanskrit letters, stacks and signs", () => {
    expect(analyzeSyllable("ཧཱུྃ")).toMatchObject({ root: "ཧ", sanskrit: true });
    expect(analyzeSyllable("ཊ")).toMatchObject({ root: "ཊ", sanskrit: true });
    expect(analyzeSyllable("ཀྵ")).toMatchObject({ sanskrit: true }); // NFC: ཀ + ྵ
    expect(analyzeSyllable("གྷ")).toMatchObject({ root: "ག", sanskrit: true });
    expect(analyzeSyllable("ཏྱ")).toMatchObject({ root: "ཏ", subscript: "ཡ", sanskrit: true });
    expect(analyzeSyllable("ཀྲྱ")).toMatchObject({ sanskrit: true });
    expect(analyzeSyllable("ཀཻ")).toMatchObject({ root: "ཀ", sanskrit: true });
  });

  it("does not mark ordinary syllables as Sanskrit", () => {
    for (const s of ["ཀ", "སྐད", "རྒྱ", "བསྒྲུབས", "འགྱུར", "ལྷ", "ཟླ", "ཀྭ"]) {
      expect(analyzeSyllable(s)?.sanskrit, s).toBe(false);
    }
  });

  it("returns null for unparsable input", () => {
    expect(analyzeSyllable("")).toBeNull();
    expect(analyzeSyllable("abc")).toBeNull();
    expect(analyzeSyllable("ཀཁ")).toBeNull(); // ཁ is not a suffix
    expect(analyzeSyllable("ི")).toBeNull(); // vowel sign without a letter
    expect(analyzeSyllable("ཀིཀི")).toBeNull();
    expect(analyzeSyllable("བེཀ")).toBeNull();
    expect(analyzeSyllable("ཀ་ཁ")).toBeNull(); // tsheg is not part of a syllable
    expect(analyzeSyllable("ༀ")).toBeNull();
  });
});

describe("vowelQuality", () => {
  it("maps signs to Latin vowels", () => {
    expect(vowelQuality({})).toBe("a");
    expect(vowelQuality({ vowel: "ི" })).toBe("i");
    expect(vowelQuality({ vowel: "ུ" })).toBe("u");
    expect(vowelQuality({ vowel: "ེ" })).toBe("e");
    expect(vowelQuality({ vowel: "ོ" })).toBe("o");
  });
});
