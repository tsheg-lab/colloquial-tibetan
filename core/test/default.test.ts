import { describe, expect, it } from "vitest";
import { variants } from "../src/data.js";
import { createNormalizer, normalizeUnicode } from "../src/index.js";
import { defaultNormalizer, normalize, normalizeWithReport } from "../src/default.js";

describe("default normalizer (bundled data)", () => {
  it("behaves like a normalizer built from the bundled table", () => {
    const sample = "ཁོ་ ཡོ་རེ་། ང། abc";
    expect(normalize(sample)).toBe(createNormalizer(variants).normalize(sample));
    expect(normalizeWithReport(sample).text).toBe(normalize(sample));
  });

  it("always applies the unicode clean-up", () => {
    expect(normalize("ཀ་ ཁ་། ང།").startsWith("ཀ་ཁ།")).toBe(true);
    expect(normalize("你好  abc")).toBe(normalizeUnicode("你好  abc"));
  });

  it("builds the normalizer once", () => {
    expect(defaultNormalizer()).toBe(defaultNormalizer());
  });

  it("is idempotent", () => {
    for (const x of ["ཁོ་ཡོ་རེ། ང།", "ཡིན་བ་མ་རེ", "ཡོ་རེ་པེ་ཅིན", "ཁོ་ཡིན་བ་མ་རེ། ང།"]) {
      const once = normalize(x);
      expect(normalize(once), x).toBe(once);
    }
  });

  it("reports the number of passes and warnings", () => {
    const r = normalizeWithReport("ཁོ་ཡོ་རེ");
    expect(r.passes).toBeGreaterThanOrEqual(1);
    expect(r.warnings).toEqual([]);
    expect(r.changes.every((c) => c.pass >= 1 && c.pass <= r.passes)).toBe(true);
  });

  it("leaves approximate number ranges and fixed expressions alone", () => {
    for (const x of ["ལོ་བཅུ་དྲུག་བཅུ་བདུན", "བཅོ་བརྒྱད་བཅུ་དགུ", "ཚེས་བཅུ་གུ་རུ"]) {
      expect(normalize(x), x).toBe(x);
      expect(normalizeWithReport(x).changes, x).toEqual([]);
    }
  });
});
