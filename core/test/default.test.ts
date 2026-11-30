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
    expect(normalize("ཀ་ ཁ་། ང།").startsWith("ཀ་ ཁ།")).toBe(true);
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

  it("does not match across tsheg + space, even with the flagged rows switched on", () => {
    const all = createNormalizer(variants, { includeAmbiguous: true, includeDisputed: true });
    // chat style: a space instead of a shad between two short sentences
    for (const x of ["ཡ་ ཚན་རིག་གི་དཔེ་ཆ", "ཡ་ ཚན་རིག་གི་དཔེ་ཆ་ཉོས་པ་ཡིན།", "ད་ ཏ་ལའི་བླ་མ"]) {
      expect(all.normalize(x), x).toBe(x);
      expect(all.normalizeWithReport(x).changes, x).toEqual([]);
      expect(all.normalize(all.normalize(x)), x).toBe(all.normalize(x));
    }
    // a match may still start at the boundary: the second phrase is itself a variant
    const t = all.normalizeWithReport("ད་ ཏ་ཤི་དེ་ལེ");
    expect(t.text).toBe("ད་ བཀྲ་ཤིས་བདེ་ལེགས");
    expect(t.changes.map((c) => c.from)).toEqual(["ཏ་ཤི་དེ་ལེ"]);
    expect(all.normalize(t.text)).toBe(t.text);
    // without the space the rows still match, which is why they are flagged
    expect(all.normalize("ཡ་ཚན")).toBe("ཡ་མཚན");
    expect(all.normalize("ད་ཏ")).toBe("ད་ལྟ");
  });
});
