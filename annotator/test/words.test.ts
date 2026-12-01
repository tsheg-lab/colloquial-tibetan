import { describe, expect, it } from "vitest";
import { variants } from "@colloquial-tibetan/core/data";
import {
  EXTRA_WORDS,
  MAX_INPUT_LINES,
  builtinWords,
  dictionary,
  mergeWords,
  standardForm,
  tableStandards,
  wordsFromFile,
  wordsFromLine,
  wordsFromText,
  wordsFromTextReport,
} from "../src/words";

describe("built-in list", () => {
  const list = builtinWords().map((w) => w.word);

  it("is the unique table standards plus the six extra words", () => {
    const standards = new Set(variants.filter((v) => v.dialect === "lhasa").map((v) => v.standard));
    expect(tableStandards().length).toBe(standards.size);
    expect(new Set(list).size).toBe(list.length);
    for (const s of standards) expect(list).toContain(s);
    for (const w of ["བཀའ་འགྱུར", "དགེ་འདུན", "ཨ་མདོ", "ཆུ་བོ", "སྐད་ཆ", "ཆོས"]) {
      expect(list).toContain(w);
    }
    expect(EXTRA_WORDS).toHaveLength(6);
    expect(list.length).toBeGreaterThanOrEqual(50);
  });

  it("holds clean NFC words without trailing tsheg or shad", () => {
    for (const w of list) {
      expect(w).toBe(w.normalize("NFC"));
      expect(w).not.toMatch(/[་།\s]$/);
      expect(w).toMatch(/[ཀ-ྼ]/);
    }
  });

  it("has no input spellings", () => {
    expect(builtinWords().every((w) => w.input === undefined)).toBe(true);
  });
});

describe("wordsFromText", () => {
  it("segments with the dictionary and dedupes", () => {
    const words = wordsFromText("བཀའ་འགྱུར། ཆུ་བོ ཆོས་། བཀའ་འགྱུར").map((w) => w.word);
    expect(words).toEqual(["བཀའ་འགྱུར", "ཆུ་བོ", "ཆོས"]);
  });

  it("normalizes variants to their standard and remembers the input spelling", () => {
    const words = wordsFromText("ཁོ་ཡོ་རེ།");
    const yo = words.find((w) => w.word === "ཡོད་རེད");
    expect(yo).toBeDefined();
    expect(yo?.input).toBe("ཡོ་རེ");
  });

  it("applies the Unicode clean-up (NFC, stray tsheg and spaces)", () => {
    expect(wordsFromText("ཆོས་ ཆོས​").map((w) => w.word)).toEqual(["ཆོས"]);
  });

  it("includeUnknown=false drops single syllables outside the dictionary", () => {
    const text = "ཆུ་བོ ཀཁག";
    expect(wordsFromText(text).map((w) => w.word)).toEqual(["ཆུ་བོ", "ཀཁག"]);
    expect(wordsFromText(text, { includeUnknown: false }).map((w) => w.word)).toEqual(["ཆུ་བོ"]);
  });

  it("ignores non-Tibetan text and returns nothing for empty input", () => {
    expect(wordsFromText("hello 你好 123")).toEqual([]);
    expect(wordsFromText("")).toEqual([]);
  });

  it("uses dictionary words for longest match", () => {
    expect(dictionary().has("བཀའ་འགྱུར")).toBe(true);
    expect(wordsFromText("དགེ་འདུན་ཨ་མདོ").map((w) => w.word)).toEqual(["དགེ་འདུན", "ཨ་མདོ"]);
  });
});

describe("mixed Latin and Tibetan text", () => {
  it("never turns glued Latin and Tibetan into a different word", () => {
    expect(wordsFromText("abcཆུ")).toEqual([]);
    expect(wordsFromText("ཆུabc")).toEqual([]);
    expect(wordsFromText("ཆུ་བོhello")).toEqual([]);
    expect(wordsFromText("a1ཆུ་བོ")).toEqual([]);
  });

  it("keeps the pure Tibetan words around mixed pieces and counts the mixed ones", () => {
    const r = wordsFromTextReport("ཆོས abcཆུ xyz ཆུ་བོ 123 བཀའ་འགྱུར");
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས", "ཆུ་བོ", "བཀའ་འགྱུར"]);
    expect(r.mixed).toBe(1);
  });

  it("Latin text next to Tibetan, separated by a space or punctuation, is fine", () => {
    expect(wordsFromText("Tibetan: ཆོས (ཆུ་བོ)").map((w) => w.word)).toEqual(["ཆོས", "ཆུ་བོ"]);
    expect(wordsFromTextReport("hello ཆོས").mixed).toBe(0);
  });

  it("a file line with glued Latin is counted as mixed, not as a word", () => {
    const r = wordsFromFile("w.txt", "ཆོས\nabcཆུ\nhello\n");
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས"]);
    expect(r.mixed).toBe(1);
    expect(r.ignored).toBe(1);
  });
});

describe("standardForm", () => {
  it("returns the canonical, normalized key", () => {
    expect(standardForm("ཡོ་རེ")).toBe("ཡོད་རེད");
    expect(standardForm("ཆུ་བོ་།")).toBe("ཆུ་བོ");
    expect(standardForm(" ཆོས ")).toBe("ཆོས");
  });

  it("returns nothing for text that cannot be a key", () => {
    for (const t of ["", "hello", "abcཆུ", "ཆུ་བོ ཆོས".replace(" ", "x")]) {
      expect(standardForm(t)).toBe("");
    }
  });

  it("every word of the built-in list is its own standard form", () => {
    for (const w of builtinWords()) expect(standardForm(w.word)).toBe(w.word);
  });
});

describe("wordsFromLine", () => {
  it("takes a line as one word, cleaning trailing tsheg and shad", () => {
    expect(wordsFromLine("ཆུ་བོ་།")).toEqual([{ word: "ཆུ་བོ" }]);
    expect(wordsFromLine("  ཆོས  ")).toEqual([{ word: "ཆོས" }]);
  });

  it("maps a variant spelling to its standard", () => {
    expect(wordsFromLine("ཡོ་རེ")).toEqual([{ word: "ཡོད་རེད", input: "ཡོ་རེ" }]);
  });

  it("has nothing for lines without Tibetan", () => {
    expect(wordsFromLine("word")).toEqual([]);
    expect(wordsFromLine("")).toEqual([]);
  });

  it("a line with several words goes through the segmenter", () => {
    expect(wordsFromLine("ཆུ་བོ ཆོས").map((w) => w.word)).toEqual(["ཆུ་བོ", "ཆོས"]);
  });
});

describe("wordsFromFile", () => {
  it("reads one word per line from .txt, with CRLF, blanks and a BOM", () => {
    const r = wordsFromFile("w.txt", "﻿ཆོས\r\n\r\nཆུ་བོ\r\nhello\r\nཆོས\r\n");
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས", "ཆུ་བོ"]);
    expect(r.ignored).toBe(1);
    expect(r.truncated).toBe(false);
  });

  it("reads the first column of a .csv, including quoted cells and a header", () => {
    const csv = 'word,note\r\nཆོས,"a, b"\r\n"ཆུ་བོ",x\r\nཨ་མདོ\r\n';
    const r = wordsFromFile("list.CSV", csv);
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས", "ཆུ་བོ", "ཨ་མདོ"]);
    expect(r.ignored).toBe(1); // the header
  });

  it("a .txt line with several words is segmented, not parsed as CSV", () => {
    expect(wordsFromFile("w.txt", "ཆོས,ཆུ་བོ").words.map((w) => w.word)).toEqual(["ཆོས", "ཆུ་བོ"]);
  });

  it("cuts very long files", () => {
    const text = Array.from({ length: MAX_INPUT_LINES + 5 }, () => "ཆོས").join("\n");
    expect(wordsFromFile("big.txt", text).truncated).toBe(true);
  });

  it("an empty file gives no words", () => {
    expect(wordsFromFile("e.txt", "")).toEqual({
      words: [],
      ignored: 0,
      mixed: 0,
      marked: 0,
      truncated: false,
    });
  });
});

describe("mergeWords", () => {
  it("appends new words, skips duplicates, keeps order", () => {
    const r = mergeWords(
      [{ word: "ཆོས" }],
      [{ word: "ཆུ་བོ" }, { word: "ཆོས" }, { word: "ཨ་མདོ" }],
    );
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས", "ཆུ་བོ", "ཨ་མདོ"]);
    expect(r.added).toBe(2);
    expect(r.duplicates).toBe(1);
  });

  it("does not mutate its inputs", () => {
    const cur = [{ word: "ཆོས" }];
    mergeWords(cur, [{ word: "ཆུ་བོ" }]);
    expect(cur).toHaveLength(1);
  });
});

describe("Tibetan marks U+0F35, U+0F37 and U+0F39 (left out, never removed)", () => {
  const MARKS = ["\u0F35", "\u0F37", "\u0F39"];

  it.each(MARKS)("standardForm of a word with %j is empty", (mark) => {
    expect(standardForm(`ཆུ་བོ${mark}`)).toBe("");
    expect(standardForm(`ཆུ${mark}་བོ`)).toBe("");
    expect(standardForm("ཆུ་བོ")).toBe("ཆུ་བོ");
  });

  it.each(MARKS)("pasted text: the piece with %j is skipped and counted, not stripped", (mark) => {
    const r = wordsFromTextReport(`ཆོས ཆུ་བོ${mark} ཆུ་བོ`);
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས", "ཆུ་བོ"]);
    expect(r.marked).toBe(1);
    expect(r.mixed).toBe(0);
    // The plain word is not made from the marked one: no `input` carrying the mark.
    expect(
      r.words.every((w) => w.input === undefined || !/[\u0F35\u0F37\u0F39]/.test(w.input)),
    ).toBe(true);
  });

  it("a marked word is not cut into its unmarked syllables either", () => {
    const r = wordsFromTextReport("ཆུ་བོ\u0F37།");
    expect(r.words).toEqual([]);
    expect(r.marked).toBe(1);
  });

  it("counts every marked piece once; pieces are cut at spaces and shads", () => {
    const r = wordsFromTextReport("ཆུ་བོ\u0F35 ཆོས། ཆུ་བོ\u0F39། སྐད་ཆ\u0F37 ཆོས");
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས"]);
    expect(r.marked).toBe(3);
  });

  it("text without the marks is unchanged: marked is 0", () => {
    expect(wordsFromTextReport("ཆོས ཆུ་བོ").marked).toBe(0);
  });

  it("a list line with a mark gives no word and is counted as marked, not as ignored", () => {
    for (const mark of MARKS) {
      expect(wordsFromLine(`ཆུ་བོ${mark}`)).toEqual([]);
    }
    const r = wordsFromFile("w.txt", "ཆོས\nཆུ་བོ\u0F37\nheader\nསྐད་ཆ\u0F39།");
    expect(r.words.map((w) => w.word)).toEqual(["ཆོས"]);
    expect(r.marked).toBe(2);
    expect(r.ignored).toBe(1);
    const csv = wordsFromFile("w.csv", "word\nཆུ་བོ\u0F35,x\nཆོས,y\n");
    expect(csv.words.map((w) => w.word)).toEqual(["ཆོས"]);
    expect(csv.marked).toBe(1);
  });

  it("no word the annotator can produce carries one of the marks", () => {
    const text = MARKS.map((m) => `ཆུ་བོ${m} ཆོས${m}`).join(" ");
    for (const w of [...wordsFromText(text), ...wordsFromFile("x.txt", text).words]) {
      expect(w.word).not.toMatch(/[\u0F35\u0F37\u0F39]/);
    }
    for (const w of builtinWords()) expect(w.word).not.toMatch(/[\u0F35\u0F37\u0F39]/);
  });
});
