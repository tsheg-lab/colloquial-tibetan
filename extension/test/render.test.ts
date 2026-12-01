import { describe, expect, it } from "vitest";
import { createLookupEngine } from "../src/lookup";
import type { LexiconEntry } from "@colloquial-tibetan/core";
import { engineWithLexicon, rulesEngine } from "./rules-engine";
import { confidenceClass, reviewClass, statusClass, summarize } from "../src/render";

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
    const r = rulesEngine().lookup("ཆུ་བོ་དང་ཆོས");
    const text = summarize(r);
    expect(text).toMatch(/^Colloquial Tibetan: \d words?:/);
    expect(text).toContain("Machine-generated, not reviewed.");
  });
  it("says Native-verified only when every word comes from a verified lexicon entry", () => {
    const verified = (word: string, thl: string): LexiconEntry => ({
      id: `lhasa-${String(word.length).padStart(6, "0")}`,
      word,
      dialect: "lhasa",
      pronunciation: { thl, tones: ["H"] },
      gloss_en: "",
      source: "ct-annotation",
      license: "CC-BY-SA-4.0",
      status: "native-verified",
      reviewer: "r",
      reviewed_at: "2026-01-01",
    });
    const all = engineWithLexicon([verified("ཆུ", "chu"), verified("ཆོས", "cho")]);
    expect(summarize(all.lookup("ཆུ་ཆོས"))).toMatch(/Native-verified\.$/);
    const some = engineWithLexicon([verified("ཆོས", "cho")]);
    expect(summarize(some.lookup("ཆུ་ཆོས"))).toMatch(/Machine-generated, not reviewed\.$/);
  });
  it("is also available in Chinese", () => {
    const r = rulesEngine().lookup("ཆུ་བོ་དང་ཆོས");
    expect(summarize(r, "zh")).toMatch(/^拉萨口语藏语：共 \d 个词：.*。机器生成，未经审核。$/);
    expect(summarize(rulesEngine().lookup("abc"), "zh")).toBe("拉萨口语藏语：未找到藏文。");
    expect(summarize(rulesEngine().lookup("ཆུ"), "en")).toMatch(/: 1 word: /);
  });
  it("says so when there is no Tibetan", () => {
    expect(
      summarize(createLookupEngine({ variants: [], lexicon: [], sources: [] }).lookup("abc")),
    ).toBe("Colloquial Tibetan: no Tibetan text found.");
  });
});
