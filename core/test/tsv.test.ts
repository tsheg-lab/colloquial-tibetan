import { describe, expect, it } from "vitest";
import { DataFileError, parseTsv } from "../src/index.js";

describe("parseTsv", () => {
  it("reads rows by header and skips comments and blank lines", () => {
    expect(parseTsv("# c\nid\tname\n\nv1\tx\nv2\ty\n")).toEqual([
      { id: "v1", name: "x" },
      { id: "v2", name: "y" },
    ]);
  });

  it("reports file and line for a row with too few columns", () => {
    const text = "id\tname\tkind\nv1\tx\tk\nv2\tx\n";
    try {
      parseTsv(text, "data/orthography/variants.tsv");
      expect.unreachable();
    } catch (e) {
      expect(e).toBeInstanceOf(DataFileError);
      const err = e as DataFileError;
      expect(err.file).toBe("data/orthography/variants.tsv");
      expect(err.line).toBe(3);
      expect(err.message).toMatch(/^data\/orthography\/variants\.tsv:3: expected 3 /);
      expect(err.message).toContain("got 2");
    }
  });

  it("reports file and line for a row with too many columns", () => {
    expect(() => parseTsv("id\tname\nv1\tx\ty\n", "f.tsv")).toThrow(/^f\.tsv:2: .*got 3/);
  });

  it("counts comment and blank lines in the line number", () => {
    expect(() => parseTsv("# c\n\nid\tname\n\nv1\n", "f.tsv")).toThrow(/^f\.tsv:5:/);
  });
});
