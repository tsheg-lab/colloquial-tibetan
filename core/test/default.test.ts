import { describe, expect, it } from "vitest";
import { lexicon, variants } from "../src/data.js";
import {
  createNormalizer,
  createPronouncer,
  joinSyllables,
  normalizeUnicode,
  splitSyllables,
} from "../src/index.js";
import {
  defaultDictionary,
  defaultNormalizer,
  defaultPronouncer,
  normalize,
  normalizeWithReport,
} from "../src/default.js";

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

describe("default dictionary and pronouncer (bundled data)", () => {
  const key = (w: string): string => joinSyllables(splitSyllables(normalizeUnicode(w)));

  it("holds lexicon words, every standard and every default-applied variant of the table", () => {
    const dict = defaultDictionary();
    expect(lexicon.length).toBeGreaterThan(0);
    for (const e of lexicon) expect(dict.has(key(e.word)), e.word).toBe(true);
    for (const r of variants) {
      expect(dict.has(key(r.standard)), r.standard).toBe(true);
      if (!/^(AMBIGUOUS|DISPUTED):/.test(r.note)) {
        expect(dict.has(key(r.variant)), r.variant).toBe(true);
      }
    }
  });

  it("leaves out variants of flagged rows (they mislead segmentation)", () => {
    // v0003-style collision: ཡོད་རེ is a flagged variant, so ཡོད་རེ་རེ must not segment as ཡོད་རེ + རེ.
    const dict = defaultDictionary();
    const flagged = variants.filter(
      (r) => /^(AMBIGUOUS|DISPUTED):/.test(r.note) && !dict.has(key(r.variant)),
    );
    expect(flagged.length).toBeGreaterThan(0);
  });

  it("includes standards of flagged (AMBIGUOUS:/DISPUTED:) rows too", () => {
    const flagged = variants.filter((r) => /^(AMBIGUOUS|DISPUTED):/.test(r.note));
    expect(flagged.length).toBeGreaterThan(0);
    for (const r of flagged)
      expect(defaultDictionary().has(key(r.standard)), r.standard).toBe(true);
  });

  it("is built once", () => {
    expect(defaultDictionary()).toBe(defaultDictionary());
    expect(defaultPronouncer()).toBe(defaultPronouncer());
  });

  it("segments running text with the words it knows and pronounces lexicon words", () => {
    const segs = defaultPronouncer().pronounceText("ལྔ་བཅུ་དང་བཞི་བཅུ།");
    const words = segs.filter((s) => s.segment.type === "word");
    expect(words.map((s) => s.segment.syllables.join("་"))).toEqual(["ལྔ་བཅུ", "དང", "བཞི་བཅུ"]);
    // lexicon words come from the entry (which a contribution may have verified or corrected),
    // the rest from the rules
    for (const w of words) {
      const word = w.segment.syllables.join("་");
      const entry = lexicon.find((e) => e.word === word);
      expect(w.g2p?.method, word).toBe(entry ? "lexicon" : "rules");
      if (entry) expect(w.g2p?.thl, word).toBe(entry.pronunciation.thl);
    }
    expect(words[0]?.g2p?.method).toBe("lexicon");
    if (!lexicon.some((e) => e.word === "དང")) expect(words[1]?.g2p?.thl).toBe("dang");
  });

  it("ཆུ་བོ་ཆེན་པོ་འདུག: known words stay together, unknown ones fall apart into syllables", () => {
    // A small dictionary of its own: whether ཆུ་བོ is in the bundled lexicon depends on which
    // contributions have been merged, but the mechanism is the same.
    const text = "ཆུ་བོ་ཆེན་པོ་འདུག";
    const dict = new Set(["ཆེན་པོ", "འདུག"]);
    const segs = createPronouncer({ dict }).pronounceText(text);
    expect(segs.map((s) => s.segment.text).join("")).toBe(text);
    const words = segs.map((s) => [s.segment.syllables.join("་"), s.segment.inDict]);
    // ཆུ་བོ is not in the dictionary, so it is cut into ཆུ and བོ, and the b → w compound rule
    // never sees them together (the documented limitation)
    expect(words).toEqual([
      ["ཆུ", false],
      ["བོ", false],
      ["ཆེན་པོ", true],
      ["འདུག", true],
    ]);
    expect(segs.map((s) => s.g2p?.thl)).toEqual(["chu", "bo", "chenpo", "duk"]);
    // once the word is in the dictionary the compound rule applies
    const withWord = createPronouncer({ dict: new Set([...dict, "ཆུ་བོ"]) });
    expect(withWord.pronounceText(text).map((s) => s.g2p?.thl)).toEqual(["chuwo", "chenpo", "duk"]);
  });

  it("segments un-normalized (variant) spellings because variants are in the dictionary", () => {
    const variant = variants.find(
      (r) => r.variant.includes("་") && !/^(AMBIGUOUS|DISPUTED)/.test(r.note),
    );
    expect(variant).toBeDefined();
    const segs = defaultPronouncer().pronounceText(variant?.variant ?? "");
    expect(segs).toHaveLength(1);
    expect(segs[0]?.segment.inDict).toBe(true);
  });
});
