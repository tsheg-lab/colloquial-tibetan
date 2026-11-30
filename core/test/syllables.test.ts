import { describe, expect, it } from "vitest";
import {
  hasTibetan,
  isTibetan,
  joinSyllables,
  splitSyllables,
  tokenize,
  type Token,
} from "../src/index.js";

const summary = (ts: Token[]): [string, string][] => ts.map((t) => [t.type, t.text]);

describe("tokenize", () => {
  it("splits syllables, tshegs and shad", () => {
    expect(summary(tokenize("བཀའ་འགྱུར།"))).toEqual([
      ["syllable", "བཀའ"],
      ["tsheg", "་"],
      ["syllable", "འགྱུར"],
      ["punct", "།"],
    ]);
  });

  it("gives correct offsets that cover the input exactly", () => {
    const text = "ཁོ་ཡོད།  ok 你好";
    const tokens = tokenize(text);
    expect(tokens.map((t) => t.text).join("")).toBe(text);
    for (const t of tokens) expect(text.slice(t.start, t.end)).toBe(t.text);
    expect(tokens[0]).toEqual({ type: "syllable", text: "ཁོ", start: 0, end: 2 });
    expect(tokens[1]).toEqual({ type: "tsheg", text: "་", start: 2, end: 3 });
    expect(tokens[2]).toMatchObject({ type: "syllable", text: "ཡོད", start: 3, end: 6 });
    expect(tokens[3]).toMatchObject({ type: "punct", start: 6, end: 7 });
    expect(tokens[4]).toMatchObject({ type: "space", text: "  ", start: 7, end: 9 });
    expect(tokens[5]).toMatchObject({ type: "other", text: "ok", start: 9, end: 11 });
  });

  it("keeps stacks, vowels, subjoined letters, anusvara and marks inside one syllable", () => {
    // བསྒྲུབས, ཧཱུྃ (hūṃ with U+0F71 and U+0F82-style marks), ༀ
    for (const s of [
      "བསྒ\u0FB2\u0F74བས",
      "ཧ\u0F71\u0F74\u0F83",
      "ཀྵ\u0F7A",
      "ༀ",
      "ཀ\u0F35",
      "ཀ\u0F7E",
      "ཀ\u0F83",
      "ཀ\u0F86",
    ]) {
      expect(summary(tokenize(s))).toEqual([["syllable", s]]);
    }
  });

  it("treats both tsheg characters as tsheg tokens, one per character", () => {
    expect(summary(tokenize("ཀ་་\u0F0Cཁ"))).toEqual([
      ["syllable", "ཀ"],
      ["tsheg", "་"],
      ["tsheg", "་"],
      ["tsheg", "\u0F0C"],
      ["syllable", "ཁ"],
    ]);
  });

  it("treats Tibetan punctuation as punct, one token per character", () => {
    expect(summary(tokenize("༄༅།།ཀ༔"))).toEqual([
      ["punct", "༄"],
      ["punct", "༅"],
      ["punct", "།"],
      ["punct", "།"],
      ["syllable", "ཀ"],
      ["punct", "༔"],
    ]);
    expect(summary(tokenize("(༺ཀ༻)"))[1]).toEqual(["punct", "༺"]);
  });

  it("treats Tibetan digits as other, merged with neighbouring foreign text", () => {
    expect(summary(tokenize("༡༢༣ abc ༤"))).toEqual([
      ["other", "༡༢༣"],
      ["space", " "],
      ["other", "abc"],
      ["space", " "],
      ["other", "༤"],
    ]);
  });

  it("treats non-Tibetan text and astral characters as other", () => {
    const text = "Hello 你好 😀!";
    const tokens = tokenize(text);
    expect(tokens.every((t) => t.type === "other" || t.type === "space")).toBe(true);
    expect(tokens.map((t) => t.text).join("")).toBe(text);
  });

  it("treats newlines and tabs as space", () => {
    expect(summary(tokenize("ཀ\n\tཁ"))).toEqual([
      ["syllable", "ཀ"],
      ["space", "\n\t"],
      ["syllable", "ཁ"],
    ]);
  });

  it("returns [] for the empty string", () => {
    expect(tokenize("")).toEqual([]);
  });

  it("does not make zero-width characters part of a syllable", () => {
    expect(summary(tokenize("ཀ\u200Bཁ"))).toEqual([
      ["syllable", "ཀ"],
      ["other", "\u200B"],
      ["syllable", "ཁ"],
    ]);
  });
});

describe("splitSyllables / joinSyllables", () => {
  it("splits a word", () => {
    expect(splitSyllables("བཀའ་འགྱུར")).toEqual(["བཀའ", "འགྱུར"]);
    expect(splitSyllables("ཁོ་ཡོད།")).toEqual(["ཁོ", "ཡོད"]);
    expect(splitSyllables("ཀ་ ཁ་")).toEqual(["ཀ", "ཁ"]);
    expect(splitSyllables("")).toEqual([]);
    expect(splitSyllables("abc")).toEqual([]);
  });

  it("joins with tsheg and no trailing tsheg", () => {
    expect(joinSyllables(["བཀའ", "འགྱུར"])).toBe("བཀའ་འགྱུར");
    expect(joinSyllables(["ཀ"])).toBe("ཀ");
    expect(joinSyllables([])).toBe("");
  });

  it("round-trips", () => {
    const w = "དགེ་འདུན";
    expect(joinSyllables(splitSyllables(w))).toBe(w);
  });
});

describe("isTibetan / hasTibetan", () => {
  it("hasTibetan detects any Tibetan character", () => {
    expect(hasTibetan("abc ཀ")).toBe(true);
    expect(hasTibetan("abc")).toBe(false);
    expect(hasTibetan("")).toBe(false);
  });

  it("isTibetan requires only Tibetan (and whitespace)", () => {
    expect(isTibetan("ཀ་ཁ།")).toBe(true);
    expect(isTibetan("ཀ་ ཁ\n")).toBe(true);
    expect(isTibetan("ཀ་ཁ abc")).toBe(false);
    expect(isTibetan("abc")).toBe(false);
    expect(isTibetan("")).toBe(false);
    expect(isTibetan("   ")).toBe(false);
  });
});
