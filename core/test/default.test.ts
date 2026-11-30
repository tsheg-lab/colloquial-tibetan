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
    const once = normalize("ཁོ་ཡོ་རེ། ང།");
    expect(normalize(once)).toBe(once);
  });
});
