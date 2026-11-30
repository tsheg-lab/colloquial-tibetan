import { describe, expect, it } from "vitest";
import { createLookupEngine } from "../src/lookup";
import { confidenceClass, reviewClass, statusClass, summarize } from "../src/render";
import { getEngine } from "../src/lookup";

describe("badge styles: only native-verified looks verified", () => {
  it("uses the verified style for native-verified and for nothing else", () => {
    expect(statusClass("native-verified")).toContain("ct-b-verified");
    for (const s of ["seed", "auto", "needs-native-review"]) {
      expect(statusClass(s)).not.toContain("ct-b-verified");
    }
    expect(reviewClass(true)).toContain("ct-b-verified");
    expect(reviewClass(false)).not.toContain("ct-b-verified");
  });

  it("keeps confidence neutral (low is a warning); never green or verified", () => {
    for (const c of ["high", "medium"]) {
      expect(confidenceClass(c)).toBe("ct-b ct-b-neutral");
    }
    expect(confidenceClass("low")).toBe("ct-b ct-b-warn");
  });
});

describe("summarize (screen-reader text)", () => {
  it("lists words and the review label", () => {
    const r = getEngine().lookup("ཆུ་བོ་དང་ཆོས");
    const text = summarize(r);
    expect(text).toMatch(/^Colloquial Tibetan: \d words?:/);
    expect(text).toContain("Machine-generated, not reviewed.");
  });
  it("says so when there is no Tibetan", () => {
    expect(
      summarize(createLookupEngine({ variants: [], lexicon: [], sources: [] }).lookup("abc")),
    ).toBe("Colloquial Tibetan: no Tibetan text found.");
  });
});
