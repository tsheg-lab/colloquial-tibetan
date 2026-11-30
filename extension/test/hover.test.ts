import { describe, expect, it } from "vitest";
import { wordAt } from "../src/hover";
import { getEngine } from "../src/lookup";

const seg = (run: string) => getEngine().segmentRaw(run);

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
