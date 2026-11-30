import { describe, expect, it } from "vitest";
import { segment, segmentWords, pronounceText, type LexiconEntry } from "../src/index.js";

const texts = (segs: { text: string }[]): string[] => segs.map((s) => s.text);

describe("segment", () => {
  it("finds a compound as one word", () => {
    const segs = segment("བཀའ་འགྱུར", ["བཀའ་འགྱུར"]);
    expect(segs).toHaveLength(1);
    expect(segs[0]).toEqual({
      text: "བཀའ་འགྱུར",
      syllables: ["བཀའ", "འགྱུར"],
      start: 0,
      end: 9,
      inDict: true,
      type: "word",
    });
  });

  it("prefers the longest match", () => {
    const dict = ["བཀྲ", "བཀྲ་ཤིས", "ཤིས", "བདེ་ལེགས"];
    expect(segmentWords("བཀྲ་ཤིས་བདེ་ལེགས", dict)).toEqual(["བཀྲ་ཤིས", "བདེ་ལེགས"]);
    // with the longer word available, it wins over the shorter ones
    expect(segmentWords("བཀྲ་ཤིས་བདེ་ལེགས", [...dict, "བཀྲ་ཤིས་བདེ་ལེགས"])).toEqual([
      "བཀྲ་ཤིས་བདེ་ལེགས",
    ]);
  });

  it("is greedy, not optimal", () => {
    // ཀ་ཁ + ག is chosen although ཀ + ཁ་ག would also cover the text
    expect(segmentWords("ཀ་ཁ་ག", ["ཀ་ཁ", "ཁ་ག", "ཀ", "ག"])).toEqual(["ཀ་ཁ", "ག"]);
  });

  it("marks unknown syllables as single-syllable words with inDict false", () => {
    const segs = segment("ཁོ་ཡོད་རེད", ["ཡོད་རེད"]);
    expect(segs.map((s) => [s.syllables, s.inDict])).toEqual([
      [["ཁོ"], false],
      [["ཡོད", "རེད"], true],
    ]);
  });

  it("a one-syllable dictionary word is inDict", () => {
    const segs = segment("ཁོ་ཡོད", ["ཁོ"]);
    expect(segs.map((s) => s.inDict)).toEqual([true, false]);
  });

  it("splits runs at punctuation, spaces and other text", () => {
    const text = "ཀ་ཁ། ཀ་ཁ abc ཀ་ཁ";
    const segs = segment(text, ["ཀ་ཁ"]);
    expect(segs.map((s) => [s.type, s.text])).toEqual([
      ["word", "ཀ་ཁ"],
      ["punct", "།"],
      ["space", " "],
      ["word", "ཀ་ཁ"],
      ["space", " "],
      ["other", "abc"],
      ["space", " "],
      ["word", "ཀ་ཁ"],
    ]);
    // a word never spans a shad
    expect(segment("ཀ།ཁ", ["ཀ་ཁ"]).map((s) => s.inDict)).toEqual([false, false, false]);
  });

  it("never matches across a space", () => {
    expect(segment("ཀ་ ཁ", ["ཀ་ཁ"]).filter((s) => s.type === "word")).toHaveLength(2);
  });

  it("gives offsets into the original text and covers it exactly", () => {
    const text = "ab ཆུ་བོ་ཡོད། ཆོས་ ཁ";
    const segs = segment(text, ["ཆུ་བོ", "ཆོས"]);
    expect(texts(segs).join("")).toBe(text);
    for (const s of segs) expect(text.slice(s.start, s.end)).toBe(s.text);
    for (let i = 1; i < segs.length; i++) {
      expect((segs[i] as { start: number }).start).toBe((segs[i - 1] as { end: number }).end);
    }
    const chubo = segs.find((s) => s.syllables.join("་") === "ཆུ་བོ");
    expect(chubo).toMatchObject({ start: 3, inDict: true });
  });

  it("keeps the tsheg after a word in that word's text but not in its syllables", () => {
    const segs = segment("ཆུ་བོ་ཡོད།", ["ཆུ་བོ"]);
    expect(segs[0]).toMatchObject({ text: "ཆུ་བོ་", syllables: ["ཆུ", "བོ"], start: 0, end: 6 });
    expect(segs[1]).toMatchObject({ text: "ཡོད", syllables: ["ཡོད"], inDict: false });
    expect(segs[2]).toMatchObject({ text: "།", type: "punct" });
  });

  it("treats stray tshegs and shad runs as punctuation", () => {
    const segs = segment("ཀ་་ཁ །།", []);
    expect(segs.map((s) => [s.type, s.text])).toEqual([
      ["word", "ཀ་"],
      ["punct", "་"],
      ["word", "ཁ"],
      ["space", " "],
      ["punct", "།།"],
    ]);
  });

  it("respects maxSyllables (default 6)", () => {
    const long = "ཀ་ཁ་ག་ང་ཅ་ཆ་ཇ"; // 7 syllables
    expect(segment(long, [long]).every((s) => !s.inDict || s.syllables.length <= 6)).toBe(true);
    expect(segment(long, [long], { maxSyllables: 7 })).toHaveLength(1);
    expect(segment("ཀ་ཁ་ག", ["ཀ་ཁ་ག"], { maxSyllables: 2 }).map((s) => s.inDict)).toEqual([
      false,
      false,
      false,
    ]);
  });

  it("accepts a Set, an array or any iterable", () => {
    const expected = ["ཁང་པ"];
    expect(segmentWords("ཁང་པ", new Set(["ཁང་པ"]))).toEqual(expected);
    expect(segmentWords("ཁང་པ", ["ཁང་པ"])).toEqual(expected);
    expect(
      segmentWords(
        "ཁང་པ",
        (function* () {
          yield "ཁང་པ";
        })(),
      ),
    ).toEqual(expected);
  });

  it("normalizes non-Set dictionary entries", () => {
    expect(segmentWords("ཁང་པ", ["ཁང་པ་"])).toEqual(["ཁང་པ"]);
  });

  it("returns an empty list for empty text", () => {
    expect(segment("", [])).toEqual([]);
  });

  it("segmentWords returns only the words", () => {
    expect(segmentWords("ཁོ། abc ཡོད", [])).toEqual(["ཁོ", "ཡོད"]);
  });
});

describe("pronounceText", () => {
  const entry = (word: string, thl: string, tones: ("H" | "L")[]): LexiconEntry => ({
    id: "x",
    word,
    dialect: "lhasa",
    pronunciation: { thl, tones },
    gloss_en: "",
    source: "test",
    license: "CC-BY-SA-4.0",
    status: "auto",
  });

  it("adds g2p to word segments only", () => {
    const out = pronounceText("བཀའ་འགྱུར། abc", { dict: ["བཀའ་འགྱུར"] });
    expect(out.map((o) => o.segment.type)).toEqual(["word", "punct", "space", "other"]);
    expect(out[0]?.g2p?.thl).toBe("kangyur");
    expect(out[0]?.g2p?.method).toBe("rules");
    expect(out.slice(1).every((o) => o.g2p === undefined)).toBe(true);
  });

  it("segmentation changes the pronunciation: compound nasalization needs the word boundary", () => {
    const joined = pronounceText("ཨ་མདོ", { dict: ["ཨ་མདོ"] });
    expect(joined).toHaveLength(1);
    expect(joined[0]?.g2p?.thl).toBe("amdo");
    const split = pronounceText("ཨ་མདོ", {});
    expect(split.map((o) => o.g2p?.thl)).toEqual(["a", "do"]);
  });

  it("uses lexicon words for segmentation and as overrides", () => {
    const lexicon = [entry("བཀྲ་ཤིས", "tashi", ["H", "H"])];
    const out = pronounceText("བཀྲ་ཤིས་བདེ་ལེགས", { lexicon });
    expect(out[0]?.segment.syllables).toEqual(["བཀྲ", "ཤིས"]);
    expect(out[0]?.g2p).toMatchObject({ thl: "tashi", method: "lexicon" });
    expect(out[1]?.g2p?.method).toBe("rules");
  });

  it("accepts a Map lexicon and passes maxSyllables through", () => {
    const lexicon = new Map([["བཀྲ་ཤིས", entry("བཀྲ་ཤིས", "tashi", ["H", "H"])]]);
    const out = pronounceText("བཀྲ་ཤིས", { lexicon, maxSyllables: 1 });
    expect(out).toHaveLength(2);
    expect(out.every((o) => o.g2p?.method === "rules")).toBe(true);
  });

  it("returns segments with correct offsets", () => {
    const text = "ཁོ་ཡིན། ཆུ་བོ";
    const out = pronounceText(text, { dict: ["ཆུ་བོ"] });
    for (const o of out) expect(text.slice(o.segment.start, o.segment.end)).toBe(o.segment.text);
    expect(out.at(-1)?.g2p?.thl).toBe("chuwo");
  });
});
