import { describe, expect, it } from "vitest";
import { lexicon, sources, variants } from "@colloquial-tibetan/core/data";
import { loadBundledData } from "../src/data";

describe("bundled data (JSON strings parsed on demand)", () => {
  it("equals what @colloquial-tibetan/core/data exports", () => {
    const d = loadBundledData();
    expect(d.variants).toEqual(variants);
    expect(d.lexicon).toEqual(lexicon);
    expect(d.sources).toEqual(sources);
    expect(d.variants.length).toBeGreaterThan(200);
  });

  it("parses fast (it happens once, on the first Tibetan selection or hover)", () => {
    const t = performance.now();
    loadBundledData();
    const ms = performance.now() - t;
    console.log(`loadBundledData: ${ms.toFixed(2)} ms`);
    expect(ms).toBeLessThan(100);
  });
});
