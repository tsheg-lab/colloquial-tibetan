import { describe, expect, it } from "vitest";
import { wordAcross, wordAt, type Piece } from "../src/hover";
import { rulesEngine } from "./rules-engine";

// Segmentation over the variant table only: the pronunciation lexicon grows with every merged
// contribution, and hover behaviour must not depend on which words it holds.
const seg = (run: string) => rulesEngine().segmentRaw(run);

describe("wordAt", () => {
  const text = "hello ཁོང་ཡོ་རེ། ཆུ་བོ་ཆོས world";

  it("finds a table word (a variant spelling stays together)", () => {
    const at = text.indexOf("ཡོ་རེ") + 1;
    const w = wordAt(text, at, seg);
    expect(w?.text).toBe("ཡོ་རེ");
    expect(text.slice(w?.start, w?.end)).toBe("ཡོ་རེ");
  });

  it("finds a single syllable word", () => {
    const w = wordAt(text, text.indexOf("ཁོང"), seg);
    expect(w?.text).toBe("ཁོང");
  });

  it("does not cross a shad into the next phrase", () => {
    const w = wordAt(text, text.indexOf("ཆུ་བོ"), seg);
    expect(w?.text).toBe("ཆུ་བོ");
  });

  it("works when the caret is at the end of a word (before the tsheg or the shad)", () => {
    const end = text.indexOf("ཡོ་རེ") + "ཡོ་རེ".length;
    expect(wordAt(text, end, seg)?.text).toBe("ཡོ་རེ");
    const tsheg = text.indexOf("ཁོང་") + 3;
    expect(wordAt(text, tsheg, seg)?.text).toBe("ཁོང");
  });

  it("returns null on English, spaces and out-of-range offsets", () => {
    expect(wordAt(text, 2, seg)).toBeNull();
    expect(wordAt(text, text.indexOf(" ཆུ"), seg)).toBeNull();
    expect(wordAt(text, -1, seg)).toBeNull();
    expect(wordAt(text, text.length + 5, seg)).toBeNull();
    expect(wordAt("", 0, seg)).toBeNull();
  });

  it("uses offsets of the original text node", () => {
    const w = wordAt(text, text.indexOf("ཆོས"), seg);
    expect(w).not.toBeNull();
    expect(text.slice(w?.start, w?.end)).toBe(w?.text);
    expect(w?.text).toBe("ཆོས");
  });

  it("handles very long runs by looking at a window", () => {
    const long = "ཆུ་བོ་".repeat(500);
    const w = wordAt(long, 1500, seg);
    expect(w).not.toBeNull();
    expect(long.slice(w?.start, w?.end)).toBe(w?.text);
  });
});

describe("wordAt on huge text nodes", () => {
  // 158,000 characters of Tibetan, as in a big <pre> or a pasted book chapter.
  const unit = "ཁོང་ཡོ་རེ། ཆུ་བོ་དང་ཆོས་ཀྱི་སྐད་ཆ་འདུག ";
  const huge = unit.repeat(Math.ceil(158_000 / unit.length));
  const at = (i: number) => Math.floor(huge.length * i);

  it("finds the word anywhere in the node, with offsets of the whole node", () => {
    for (const f of [0, 0.001, 0.25, 0.5, 0.75, 0.999]) {
      const i = at(f);
      // move to the start of a "ཡོ་རེ" at or after i
      const k = huge.indexOf("ཡོ་རེ", i);
      const w = wordAt(huge, k + 1, seg);
      expect(w?.text, String(f)).toBe("ཡོ་རེ");
      expect(huge.slice(w?.start, w?.end)).toBe("ཡོ་རེ");
      expect(w?.start).toBe(k);
    }
  });

  it("is fast: under 10 ms per hover on a 158k-character node", () => {
    expect(huge.length).toBeGreaterThan(157_000);
    wordAt(huge, at(0.5), seg); // warm up: builds the engine once
    const N = 40;
    const t = performance.now();
    for (let i = 0; i < N; i++) wordAt(huge, at(0.1 + (i / N) * 0.8), seg);
    const per = (performance.now() - t) / N;
    console.log(`wordAt on ${huge.length} chars: ${per.toFixed(2)} ms per hover`);
    expect(per).toBeLessThan(10);
  });

  it("does not misread a window edge that falls inside a syllable", () => {
    // Hover far from the node start/end, with syllables of different lengths around the window edge.
    const text = "བསྒྲུབས་".repeat(300);
    const w = wordAt(text, 1000 + 3, seg);
    expect(w).not.toBeNull();
    expect(text.slice(w?.start, w?.end)).toBe(w?.text);
    expect(w?.text.split("་").every((s) => s === "བསྒྲུབས")).toBe(true);
  });
});

describe("wordAcross: words split over several text nodes", () => {
  const piece = (node: string, text: string, base = 0): Piece<string> => ({ node, base, text });

  it("joins <b>ཡོ</b>་རེ into one word, pointing at either part", () => {
    const pieces = [piece("b", "ཡོ"), piece("t", "་རེ། ཁོང")];
    for (const [idx, off] of [
      [0, 0],
      [0, 1],
      [0, 2],
      [1, 0],
      [1, 1],
      [1, 2],
    ] as const) {
      const w = wordAcross(pieces, idx, off, seg);
      expect(w?.text, `${idx}:${off}`).toBe("ཡོ་རེ");
      expect(w?.from).toEqual({ node: "b", offset: 0 });
      expect(w?.to).toEqual({ node: "t", offset: 3 });
    }
  });

  it("maps positions back into the original nodes when a piece is a slice of its node", () => {
    const pieces = [piece("a", "ཁོང་", 100), piece("b", "ཡོ", 0), piece("c", "་རེ", 0)];
    const w = wordAcross(pieces, 1, 1, seg);
    expect(w?.text).toBe("ཡོ་རེ");
    expect(w?.from).toEqual({ node: "b", offset: 0 });
    expect(w?.to).toEqual({ node: "c", offset: 3 });
    const k = wordAcross(pieces, 0, 100, seg);
    expect(k?.text).toBe("ཁོང");
    expect(k?.from).toEqual({ node: "a", offset: 100 });
  });

  it("gives the same answer as wordAt for a single piece", () => {
    const text = "hello ཁོང་ཡོ་རེ། ཆུ་བོ";
    const i = text.indexOf("ཡོ་རེ") + 2;
    const one = wordAt(text, i, seg);
    const across = wordAcross([piece("n", text)], 0, i, seg);
    expect(across?.text).toBe(one?.text);
    expect(across?.from.offset).toBe(one?.start);
    expect(across?.to.offset).toBe(one?.end);
  });

  it("returns null for an empty list, a bad index, or non-Tibetan text", () => {
    expect(wordAcross([], 0, 0, seg)).toBeNull();
    expect(wordAcross([piece("n", "abc")], 3, 0, seg)).toBeNull();
    expect(wordAcross([piece("n", "abc")], 0, 1, seg)).toBeNull();
  });
});
