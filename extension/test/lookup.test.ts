import { describe, expect, it } from "vitest";
import type { LexiconEntry, SourceInfo, VariantRow } from "@colloquial-tibetan/core";
import {
  LABEL_DRAFT_GLOSS,
  LABEL_UNREVIEWED,
  LABEL_VERIFIED,
  LABEL_VERIFIED_GLOSS,
  MAX_SYLLABLES,
  capTibetan,
  chooseGloss,
  createLookupEngine,
  getEngine,
  licenseLabel,
  statusLabel,
} from "../src/lookup";
import { engineWithLexicon, rulesEngine } from "./rules-engine";

const SRC: SourceInfo[] = [
  { id: "ct-draft", name: "draft", license: "CC-BY-SA-4.0", url: "", note: "" },
  { id: "rev", name: "reviewed source", license: "CC-BY-SA-4.0", url: "", note: "" },
];

function row(
  over: Partial<VariantRow> & Pick<VariantRow, "id" | "variant" | "standard">,
): VariantRow {
  return {
    dialect: "lhasa",
    kind: "auxiliary",
    gloss_en: "",
    gloss_zh: "",
    note: "",
    source: "ct-draft",
    license: "CC-BY-SA-4.0",
    status: "auto",
    ...over,
  };
}

function entry(over: Partial<LexiconEntry> & Pick<LexiconEntry, "id" | "word">): LexiconEntry {
  return {
    dialect: "lhasa",
    pronunciation: { thl: "x", tones: ["L"] },
    gloss_en: "",
    source: "ct-draft",
    license: "CC-BY-SA-4.0",
    status: "auto",
    ...over,
  };
}

const tableRows: VariantRow[] = [
  row({
    id: "t1",
    variant: "ཡོ་རེ",
    standard: "ཡོད་རེད",
    gloss_en: "there is (factual)",
    status: "auto",
  }),
  row({
    id: "t2",
    variant: "ཡིན་པ་རེ",
    standard: "ཡིན་པ་རེད",
    gloss_en: "is (factual)",
    status: "needs-native-review",
  }),
  row({ id: "t3", variant: "ཐུགས་རྗེ་ཆེ", standard: "ཐུགས་རྗེ་ཆེ", gloss_en: "" }),
];

const small = createLookupEngine({ variants: tableRows, lexicon: [], sources: SRC });

describe("lookup: normalization", () => {
  it("reports a changed spelling with the status of the table row", () => {
    const r = small.lookup("ཁོང་ཡོ་རེ།");
    expect(r.hasTibetan).toBe(true);
    expect(r.unchanged).toBe(false);
    expect(r.normalized).toBe("ཁོང་ཡོད་རེད།");
    expect(r.changes).toHaveLength(1);
    expect(r.changes[0]).toMatchObject({
      from: "ཡོ་རེ",
      to: "ཡོད་རེད",
      rowId: "t1",
      status: "auto",
    });
  });

  it("carries needs-native-review through to the change badge", () => {
    const r = small.lookup("ཡིན་པ་རེ");
    expect(r.changes[0]?.status).toBe("needs-native-review");
  });

  it("is unchanged for standard text", () => {
    const r = small.lookup("ཡོད་རེད");
    expect(r.unchanged).toBe(true);
    expect(r.changes).toEqual([]);
  });

  it("cleans up Unicode (repeated tsheg) without table changes", () => {
    const r = small.lookup("ཆུ་་བོ");
    expect(r.unchanged).toBe(false);
    expect(r.normalized).toBe("ཆུ་བོ");
    expect(r.changes).toEqual([]);
  });

  it("works with the bundled table: ཡོ་རེ becomes ཡོད་རེད", () => {
    const r = getEngine().lookup("ཡོ་རེ");
    expect(r.normalized).toBe("ཡོད་རེད");
    expect(r.changes[0]?.status).toBe("auto");
  });

  it("returns an empty result without Tibetan", () => {
    const r = small.lookup("hello world 123");
    expect(r.hasTibetan).toBe(false);
    expect(r.words).toEqual([]);
  });

  it("drops English around the Tibetan part", () => {
    const r = small.lookup("see ཆུ་བོ here");
    expect(r.input).toBe("ཆུ་བོ");
  });
});

describe("lookup: segmentation and pronunciation", () => {
  // The rules alone (no lexicon): a native speaker's correction of a common word in the bundled
  // lexicon must not turn these red, so the engine here is `rulesEngine()`, not `getEngine()`.
  it("segments into words and pronounces each by the rules (spec test words)", () => {
    const e = rulesEngine();
    const thl = (t: string): string | undefined => e.lookup(t).words[0]?.thl;
    expect(thl("བཀའ་འགྱུར")).toBe("kangyur");
    expect(thl("དགེ་འདུན")).toBe("gendün");
    expect(thl("ཨ་མདོ")).toBe("amdo");
    expect(thl("ཆུ་བོ")).toBe("chuwo");
    expect(thl("སྐད་ཆ")).toBe("kecha");
    expect(thl("ཆོས")).toBe("chö");
  });

  it("gives one tone per syllable as H or L", () => {
    const w = rulesEngine().lookup("བཀའ་འགྱུར").words[0];
    expect(w?.tones).toEqual(["H", "L"]);
    expect(w?.syllables.map((s) => s.tibetan)).toEqual(["བཀའ", "འགྱུར"]);
  });

  it("pronounces the normalized spelling, not the variant", () => {
    const r = small.lookup("ཡོ་རེ");
    expect(r.words.map((w) => w.tibetan)).toEqual(["ཡོད་རེད"]);
  });

  it("marks rule output as machine-generated, not reviewed", () => {
    const w = rulesEngine().lookup("ཆུ་བོ").words[0];
    expect(w?.method).toBe("rules");
    expect(w?.verified).toBe(false);
    expect(w?.reviewLabel).toBe(LABEL_UNREVIEWED);
  });

  it("skips shad, spaces and non-Tibetan text between words", () => {
    const r = rulesEngine().lookup("ཆུ་བོ། ཆོས");
    expect(r.words.map((w) => w.tibetan)).toEqual(["ཆུ་བོ", "ཆོས"]);
  });
});

describe("lookup: lexicon entries and honesty labels", () => {
  const lex = [
    entry({
      id: "l1",
      word: "ཆུ་བོ",
      pronunciation: { thl: "chuwo", tones: ["H", "L"] },
      status: "native-verified",
      gloss_en: "river",
      source: "rev",
    }),
    entry({
      id: "l2",
      word: "སྐད་ཆ",
      pronunciation: { thl: "kecha", tones: ["H", "H"] },
      status: "needs-native-review",
    }),
  ];
  const e = createLookupEngine({ variants: tableRows, lexicon: lex, sources: SRC });

  it("calls a native-verified lexicon entry native-verified", () => {
    const w = e.lookup("ཆུ་བོ").words[0];
    expect(w?.method).toBe("lexicon");
    expect(w?.verified).toBe(true);
    expect(w?.reviewLabel).toBe(LABEL_VERIFIED);
  });

  it("keeps lexicon entries that are not native-verified labelled as unreviewed", () => {
    const w = e.lookup("སྐད་ཆ").words[0];
    expect(w?.method).toBe("lexicon");
    expect(w?.status).toBe("needs-native-review");
    expect(w?.verified).toBe(false);
    expect(w?.reviewLabel).toBe(LABEL_UNREVIEWED);
  });

  it("labels a native-verified lexicon gloss as verified, with its source", () => {
    const g = e.lookup("ཆུ་བོ").words[0]?.glosses.en;
    expect(g).toMatchObject({
      text: "river",
      label: LABEL_VERIFIED_GLOSS,
      verified: true,
      origin: "lexicon",
      source: "rev",
      sourceName: "reviewed source",
    });
  });
});

describe("lookup: a lexicon entry overrides the rules (whatever the data says)", () => {
  // Deliberately not the rule output, for words a contributor might correct.
  const words = ["བཀའ་འགྱུར", "དགེ་འདུན", "ཨ་མདོ", "ཆུ་བོ", "སྐད་ཆ", "ཆོས", "ཡོད་རེད", "འདུག"];
  const lex = words.map((word, i) =>
    entry({
      id: `o${i}`,
      word,
      pronunciation: { thl: `zz${i}`, tones: word.split("་").map(() => "H" as const) },
      status: "native-verified",
      source: "rev",
    }),
  );
  const e = engineWithLexicon(lex);

  it.each(words.map((w, i) => [w, i] as const))("%s: the entry wins over the rules", (word, i) => {
    const byRules = rulesEngine().lookup(word).words[0];
    const w = e.lookup(word).words[0];
    expect(byRules?.method).toBe("rules");
    expect(w?.method).toBe("lexicon");
    expect(w?.thl).toBe(`zz${i}`);
    expect(w?.thl).not.toBe(byRules?.thl);
    expect(w?.tones).toEqual(lex[i]?.pronunciation.tones);
    expect(w?.verified).toBe(true);
    expect(w?.reviewLabel).toBe(LABEL_VERIFIED);
  });

  it("only the corrected word changes; its neighbours keep the rule output", () => {
    const text = "ཆུ་བོ་དང་ཆོས";
    const before = rulesEngine().lookup(text).words;
    const after = e.lookup(text).words;
    expect(after.map((w) => w.tibetan)).toEqual(before.map((w) => w.tibetan));
    for (const [i, w] of after.entries()) {
      if (words.includes(w.tibetan)) expect(w.method).toBe("lexicon");
      else expect(w).toMatchObject({ method: "rules", thl: before[i]?.thl });
    }
  });
});

describe("lookup: gloss honesty", () => {
  it("shows the variant-table gloss as an unreviewed draft", () => {
    const g = small.lookup("ཡོད་རེད").words[0]?.glosses.en;
    expect(g).toMatchObject({
      text: "there is (factual)",
      label: LABEL_DRAFT_GLOSS,
      verified: false,
      origin: "variant-table",
      status: "auto",
      source: "ct-draft",
      license: "CC-BY-SA-4.0",
    });
  });

  it("finds the gloss for a variant through its normalized standard", () => {
    expect(small.lookup("ཡོ་རེ").words[0]?.glosses.en?.text).toBe("there is (factual)");
  });

  it("has no gloss when no bundled row has one (never invents a meaning)", () => {
    expect(small.lookup("ཐུགས་རྗེ་ཆེ").words[0]?.glosses.en).toBeUndefined();
    expect(rulesEngine().lookup("ཆུ་བོ").words[0]?.glosses.en).toBeUndefined();
  });

  it("ignores empty or blank glosses", () => {
    const e = createLookupEngine({
      variants: [row({ id: "b", variant: "ཀ་ཁ", standard: "ཀ་ཁ་ག", gloss_en: "   " })],
      lexicon: [entry({ id: "l", word: "ཀ་ཁ་ག", gloss_en: "" })],
      sources: SRC,
    });
    expect(e.lookup("ཀ་ཁ་ག").words[0]?.glosses.en).toBeUndefined();
  });

  it("prefers the most reliable row when several rows share a standard", () => {
    const e = createLookupEngine({
      variants: [
        row({
          id: "a",
          variant: "ཡོ་རེ",
          standard: "ཡོད་རེད",
          gloss_en: "draft one",
          status: "needs-native-review",
        }),
        row({
          id: "b",
          variant: "ཡོ་རེད",
          standard: "ཡོད་རེད",
          gloss_en: "better one",
          status: "auto",
        }),
      ],
      lexicon: [],
      sources: SRC,
    });
    expect(e.lookup("ཡོད་རེད").words[0]?.glosses.en?.text).toBe("better one");
  });

  it("uses no gloss from other dialects", () => {
    const e = createLookupEngine({
      variants: [
        row({ id: "k", variant: "ཡོ་རེ", standard: "ཡོད་རེད", gloss_en: "x", dialect: "kham" }),
      ],
      lexicon: [],
      sources: SRC,
    });
    expect(e.lookup("ཡོད་རེད").words[0]?.glosses.en).toBeUndefined();
  });

  it("every bundled gloss is an unreviewed draft unless its row is native-verified", () => {
    const r = getEngine().lookup("ཡོ་རེ ཡིན་པ་རེ དེ་རིང");
    for (const w of r.words) {
      for (const g of Object.values(w.glosses)) {
        expect(g.label).toBe(g.verified ? LABEL_VERIFIED_GLOSS : LABEL_DRAFT_GLOSS);
      }
    }
    expect(r.words.some((w) => w.glosses.en)).toBe(true);
  });
});

describe("lookup: truncation", () => {
  const unit = "ཡོད་རེད་ཆུ་བོ་སྐད་ཆ་ཆོས་";
  const long = unit.repeat(60); // 7 syllables * 60 = 420 syllables
  it("caps at 200 syllables and says so", () => {
    const r = getEngine().lookup(long);
    expect(MAX_SYLLABLES).toBe(200);
    expect(r.truncated).toBe(true);
    expect(r.totalSyllables).toBe(420);
    const shown = r.words.reduce((n, w) => n + w.syllables.length, 0);
    expect(shown).toBeLessThanOrEqual(200);
    expect(shown).toBeGreaterThan(190);
  });

  it("does not truncate at exactly the cap", () => {
    const r = getEngine().lookup("ཀ་".repeat(200));
    expect(r.truncated).toBe(false);
    expect(r.totalSyllables).toBe(200);
  });

  it("honours a custom cap", () => {
    const r = getEngine().lookup("ཆུ་བོ་ཆོས་སྐད་ཆ", { maxSyllables: 3 });
    expect(r.truncated).toBe(true);
    expect(r.maxSyllables).toBe(3);
    expect(r.words.reduce((n, w) => n + w.syllables.length, 0)).toBeLessThanOrEqual(3);
  });

  it("is fast for 200 syllables once the engine is built", () => {
    const e = getEngine();
    e.lookup("ཆོས"); // warm up (lazy init)
    const t0 = performance.now();
    e.lookup(long);
    expect(performance.now() - t0).toBeLessThan(50);
  });

  it("capTibetan cuts after the n-th syllable", () => {
    expect(capTibetan("ཀ་ཁ་ག་ང", 2)).toEqual({ text: "ཀ་ཁ", totalSyllables: 4, truncated: true });
    expect(capTibetan("abc", 2).text).toBe("");
  });
});

describe("lookup: labels", () => {
  it("formats licenses and statuses", () => {
    expect(licenseLabel("CC-BY-SA-4.0")).toBe("CC BY-SA 4.0");
    expect(licenseLabel("X-1")).toBe("X-1");
    expect(statusLabel("needs-native-review")).toBe("needs native review");
  });
});

describe("lookup: Chinese glosses and the language fallback", () => {
  const zhRows: VariantRow[] = [
    row({
      id: "z1",
      variant: "ཡོ་རེ",
      standard: "ཡོད་རེད",
      gloss_en: "there is (factual)",
      gloss_zh: "有；在（陈述事实）",
    }),
    row({ id: "z2", variant: "ཡིན་པ་རེ", standard: "ཡིན་པ་རེད", gloss_en: "is (factual)" }),
    row({ id: "z3", variant: "དེ་རིང་ཡིན", standard: "དེ་རིང", gloss_zh: "今天" }),
    row({ id: "z4", variant: "ཐུགས་རྗེ་ཆེ", standard: "ཐུགས་རྗེ་ཆེ" }),
  ];
  const engine = createLookupEngine({ variants: zhRows, lexicon: [], sources: SRC });

  it("keeps a gloss per language, each with its language", () => {
    const w = engine.lookup("ཡོད་རེད").words[0];
    expect(w?.glosses.en).toMatchObject({ text: "there is (factual)", lang: "en" });
    expect(w?.glosses.zh).toMatchObject({
      text: "有；在（陈述事实）",
      lang: "zh",
      label: LABEL_DRAFT_GLOSS,
      status: "auto",
    });
  });

  it("a word with only one language has only that gloss; none means none", () => {
    expect(Object.keys(engine.lookup("ཡིན་པ་རེད").words[0]?.glosses ?? {})).toEqual(["en"]);
    expect(Object.keys(engine.lookup("དེ་རིང").words[0]?.glosses ?? {})).toEqual(["zh"]);
    expect(engine.lookup("ཐུགས་རྗེ་ཆེ").words[0]?.glosses).toEqual({});
  });

  it("a lexicon gloss_zh wins over the table, per language", () => {
    const e = createLookupEngine({
      variants: zhRows,
      lexicon: [
        entry({
          id: "l1",
          word: "ཡོད་རེད",
          gloss_zh: "有",
          status: "native-verified",
          source: "rev",
        }),
      ],
      sources: SRC,
    });
    const w = e.lookup("ཡོད་རེད").words[0];
    expect(w?.glosses.zh).toMatchObject({ text: "有", verified: true, origin: "lexicon" });
    expect(w?.glosses.en).toMatchObject({ origin: "variant-table", text: "there is (factual)" });
  });

  it("a verified pronunciation does not verify the gloss: the gloss keeps its own provenance", () => {
    const verifiedByAnnotation = entry({
      id: "l2",
      word: "རྡོ་རྗེ",
      pronunciation: { thl: "dorje", tones: ["L", "L"] },
      gloss_en: "vajra",
      gloss_zh: "金刚；金刚杵",
      source: "ct-annotation",
      status: "native-verified",
      gloss_source: "ct-draft",
      gloss_license: "CC-BY-SA-4.0",
      gloss_status: "needs-native-review",
    });
    const e = createLookupEngine({
      variants: [],
      lexicon: [verifiedByAnnotation],
      sources: [
        ...SRC,
        { id: "ct-annotation", name: "annotation", license: "CC-BY-SA-4.0", url: "", note: "" },
      ],
    });
    const w = e.lookup("རྡོ་རྗེ").words[0];
    expect(w?.verified).toBe(true);
    expect(w?.status).toBe("native-verified");
    for (const lang of ["en", "zh"] as const) {
      expect(w?.glosses[lang]).toMatchObject({
        verified: false,
        label: LABEL_DRAFT_GLOSS,
        status: "needs-native-review",
        source: "ct-draft",
        sourceName: "draft",
        origin: "lexicon",
      });
    }
  });

  it("a lexicon gloss without gloss_* fields takes the entry's own provenance", () => {
    const e = createLookupEngine({
      variants: [],
      lexicon: [
        entry({
          id: "l3",
          word: "ཆུ་བོ",
          gloss_en: "river",
          source: "rev",
          status: "native-verified",
        }),
      ],
      sources: SRC,
    });
    expect(e.lookup("ཆུ་བོ").words[0]?.glosses.en).toMatchObject({
      verified: true,
      source: "rev",
    });
  });

  it("chooseGloss: the reader's language first, else the other one, flagged as a fallback", () => {
    const both = engine.lookup("ཡོད་རེད").words[0]?.glosses ?? {};
    expect(chooseGloss(both, "zh")).toMatchObject({ fallback: false, gloss: { lang: "zh" } });
    expect(chooseGloss(both, "en")).toMatchObject({ fallback: false, gloss: { lang: "en" } });
    const onlyEn = engine.lookup("ཡིན་པ་རེད").words[0]?.glosses ?? {};
    expect(chooseGloss(onlyEn, "zh")).toMatchObject({ fallback: true, gloss: { lang: "en" } });
    expect(chooseGloss(onlyEn, "en")).toMatchObject({ fallback: false, gloss: { lang: "en" } });
    const onlyZh = engine.lookup("དེ་རིང").words[0]?.glosses ?? {};
    expect(chooseGloss(onlyZh, "en")).toMatchObject({ fallback: true, gloss: { lang: "zh" } });
    expect(chooseGloss({}, "zh")).toBeUndefined();
    expect(chooseGloss({}, "en")).toBeUndefined();
  });

  it("tolerates rows without a gloss_zh field (older data)", () => {
    const old = { ...zhRows[0] } as Partial<VariantRow>;
    delete old.gloss_zh;
    const e = createLookupEngine({ variants: [old as VariantRow], lexicon: [], sources: SRC });
    expect(e.lookup("ཡོད་རེད").words[0]?.glosses.zh).toBeUndefined();
  });
});
