import { describe, expect, it } from "vitest";
import {
  validateLexicon,
  validateVariantInteractions,
  validateVariants,
  type LexiconEntry,
  type SourceInfo,
  type VariantRow,
} from "../src/index.js";

const sources: SourceInfo[] = [
  { id: "ct-draft", name: "draft", license: "CC-BY-SA-4.0", url: "", note: "" },
  { id: "ct-g2p", name: "g2p", license: "CC-BY-SA-4.0", url: "", note: "" },
  { id: "ct-annotation", name: "annotation", license: "CC-BY-SA-4.0", url: "", note: "" },
  { id: "other", name: "other", license: "CC-BY-SA-4.0", url: "", note: "" },
];

function row(
  id: string,
  variant: string,
  standard: string,
  extra: Partial<VariantRow> = {},
): VariantRow {
  return {
    id,
    variant,
    standard,
    dialect: "lhasa",
    kind: "test",
    gloss_en: "",
    gloss_zh: "",
    note: "",
    source: "ct-draft",
    license: "CC-BY-SA-4.0",
    status: "auto",
    ...extra,
  };
}

const errors = (rows: VariantRow[]) =>
  validateVariants(rows, sources).filter((i) => i.severity === "error");
const warnings = (rows: VariantRow[]) =>
  validateVariants(rows, sources).filter((i) => i.severity === "warning");

describe("validateVariants: row checks", () => {
  it("accepts a clean table", () => {
    expect(
      validateVariants([row("v0001", "ཡོ་རེ", "ཡོད་རེད"), row("v0002", "དུག", "འདུག")], sources),
    ).toEqual([]);
  });

  it("detects duplicates on normalized keys, not raw strings", () => {
    const issues = errors([row("v0001", "ཡོ་རེ", "ཡོད་རེད"), row("v0002", "ཡོ་༌རེ", "ཡོད་རེད")]);
    expect(issues.some((i) => i.id === "v0002" && /duplicate variant/.test(i.message))).toBe(true);
    // Decomposed vs composed form of the same syllable.
    const nfc = errors([row("v0001", "ཀཱི", "ཁ"), row("v0002", "ཀཱི", "ག")]);
    expect(nfc.some((i) => i.id === "v0002" && /duplicate variant/.test(i.message))).toBe(true);
  });

  it("allows the same variant in different dialects", () => {
    expect(errors([row("v0001", "ཀ", "ཁ"), row("v0002", "ཀ", "ག", { dialect: "amdo" })])).toEqual(
      [],
    );
  });

  it("rejects trailing tsheg and shad", () => {
    for (const bad of ["ཀ་", "ཀ།", "ཀ་།", "ཀ༎", "ཀ༌"]) {
      expect(
        errors([row("v0001", bad, "ཁ")]).some((i) => /ends in a tsheg or shad/.test(i.message)),
        bad,
      ).toBe(true);
      expect(
        errors([row("v0001", "ཁ", bad)]).some((i) => /ends in a tsheg or shad/.test(i.message)),
        bad,
      ).toBe(true);
    }
  });

  it("rejects whitespace anywhere in a Tibetan cell", () => {
    for (const bad of ["ཀ ཁ", "ཀ་ཁ ", " ཀ་ཁ", "ཀ ཁ", "ཀ\tཁ", "ཀ​ཁ"]) {
      const issues = errors([row("v0001", bad, "ཁ་ག")]);
      expect(
        issues.some((i) => /whitespace/.test(i.message)),
        JSON.stringify(bad),
      ).toBe(true);
    }
  });

  it("rejects variant equal to standard, also after normalization", () => {
    expect(
      errors([row("v0001", "ཀ་ཁ", "ཀ་ཁ")]).some((i) => /equals standard/.test(i.message)),
    ).toBe(true);
    expect(
      errors([row("v0001", "ཀ་ཁ", "ཀ༌ཁ")]).some((i) => /equals standard/.test(i.message)),
    ).toBe(true);
  });

  it("rejects seed and native-verified for ct-draft and ct-g2p sources", () => {
    for (const source of ["ct-draft", "ct-g2p"]) {
      for (const status of ["seed", "native-verified"] as const) {
        const issues = errors([row("v0001", "ཀ", "ཁ", { source, status })]);
        expect(
          issues.some((i) => /machine-written/.test(i.message)),
          `${source} ${status}`,
        ).toBe(true);
      }
      for (const status of ["auto", "needs-native-review"] as const) {
        expect(errors([row("v0001", "ཀ", "ཁ", { source, status })])).toEqual([]);
      }
    }
    expect(errors([row("v0001", "ཀ", "ཁ", { source: "other", status: "seed" })])).toEqual([]);
  });

  it("applies the machine-source rule to lexicon entries", () => {
    const entry: LexiconEntry = {
      id: "lhasa-000001",
      word: "ཀ",
      dialect: "lhasa",
      pronunciation: { thl: "ka", tones: ["H"] },
      gloss_en: "",
      source: "ct-g2p",
      license: "CC-BY-SA-4.0",
      status: "seed",
    };
    expect(validateLexicon("lexicon/x.jsonl", [entry], sources).map((i) => i.severity)).toEqual([
      "error",
    ]);
    expect(validateLexicon("lexicon/x.jsonl", [{ ...entry, status: "auto" }], sources)).toEqual([]);
  });
});

describe("gloss_zh", () => {
  const entry: LexiconEntry = {
    id: "lhasa-000001",
    word: "ཀ",
    dialect: "lhasa",
    pronunciation: { thl: "ka", tones: ["H"] },
    gloss_en: "",
    source: "ct-draft",
    license: "CC-BY-SA-4.0",
    status: "auto",
  };
  const lexErrors = (gloss_zh: unknown): string[] =>
    validateLexicon("lexicon/x.jsonl", [{ ...entry, gloss_zh } as LexiconEntry], sources).map(
      (i) => i.message,
    );
  const varErrors = (gloss_zh: string): string[] =>
    errors([row("v0001", "ཀ", "ཁ", { gloss_zh })]).map((i) => i.message);

  it("is optional: empty or absent is fine in the table and the lexicon", () => {
    expect(varErrors("")).toEqual([]);
    expect(lexErrors("")).toEqual([]);
    expect(validateLexicon("lexicon/x.jsonl", [entry], sources)).toEqual([]);
  });

  it("accepts a Chinese gloss", () => {
    expect(varErrors("有；在（亲见）")).toEqual([]);
    expect(lexErrors("水")).toEqual([]);
  });

  it("rejects text with no Chinese characters", () => {
    expect(varErrors("there is")).toEqual(["gloss_zh contains no Chinese characters"]);
    expect(lexErrors("shui")).toEqual(["gloss_zh contains no Chinese characters"]);
  });

  it("rejects non-NFC text, tabs and line breaks", () => {
    // U+2F8D2 is a compatibility ideograph whose NFC form is another character.
    expect(varErrors("\u{2F8D2}").join()).toMatch(/not NFC/);
    expect(lexErrors("水\tx")).toEqual(["gloss_zh contains a tab or a line break"]);
    expect(lexErrors("水\nx")).toEqual(["gloss_zh contains a tab or a line break"]);
    expect(lexErrors(5)).toEqual(["gloss_zh must be a string"]);
  });
});

describe("gloss provenance (gloss_source, gloss_license, gloss_status)", () => {
  const entry: LexiconEntry = {
    id: "lhasa-000001",
    word: "ཀ",
    dialect: "lhasa",
    pronunciation: { thl: "ka", tones: ["H"] },
    gloss_en: "vajra",
    source: "ct-annotation",
    license: "CC-BY-SA-4.0",
    status: "native-verified",
    reviewer: "r",
    reviewed_at: "2026-01-01",
    reviewer_variety: "lhasa",
  };
  const msgs = (patch: Partial<LexiconEntry>, srcs = sources): string[] =>
    validateLexicon("lexicon/x.jsonl", [{ ...entry, ...patch }], srcs).map((i) => i.message);
  const ok = {
    gloss_source: "ct-draft",
    gloss_license: "CC-BY-SA-4.0",
    gloss_status: "needs-native-review",
  } as const;

  it("accepts a verified pronunciation with a draft gloss of its own source", () => {
    expect(msgs(ok)).toEqual([]);
  });

  it("requires gloss_status on a ct-annotation entry with a gloss, in either language", () => {
    expect(msgs({}).join()).toMatch(/no gloss_status/);
    expect(msgs({ gloss_en: "", gloss_zh: "金刚" }).join()).toMatch(/no gloss_status/);
    expect(msgs({ gloss_en: "" })).toEqual([]);
  });

  it("rejects gloss_status native-verified", () => {
    expect(msgs({ ...ok, gloss_status: "native-verified" }).join()).toMatch(
      /gloss_status "native-verified" is not allowed/,
    );
  });

  it("rejects an invalid gloss_status, an unknown gloss_source and a mismatched gloss_license", () => {
    expect(msgs({ ...ok, gloss_status: "bogus" as never }).join()).toMatch(/invalid gloss_status/);
    expect(msgs({ ...ok, gloss_source: "nope" }).join()).toMatch(/unknown gloss_source "nope"/);
    const other: SourceInfo[] = [
      ...sources,
      { id: "mit-src", name: "m", license: "MIT", url: "", note: "" },
    ];
    expect(msgs({ ...ok, gloss_source: "mit-src" }, other).join()).toMatch(
      /gloss_license "CC-BY-SA-4.0" does not match source "mit-src" license "MIT"/,
    );
  });

  it("applies the machine-source rule to the gloss", () => {
    expect(msgs({ ...ok, gloss_status: "seed" }).join()).toMatch(/machine-written source/);
  });

  it("falls back to the entry's own provenance when a gloss_* field is absent", () => {
    // gloss_source absent: the entry's source (ct-annotation) is used, which is registered.
    expect(msgs({ gloss_status: "needs-native-review" })).toEqual([]);
  });

  it("rejects gloss_* fields on an entry without a gloss", () => {
    expect(msgs({ ...ok, gloss_en: "" }).join()).toMatch(/without a gloss/);
  });
});

describe("validateVariants: stricter row rules", () => {
  const hasError = (rows: VariantRow[], re: RegExp): boolean =>
    errors(rows).some((i) => re.test(i.message));

  it("requires needs-native-review for AMBIGUOUS: and DISPUTED: rows", () => {
    for (const prefix of ["AMBIGUOUS:", "DISPUTED:"]) {
      for (const status of ["auto", "seed"] as const) {
        const rows = [row("v0001", "ཀ", "ཁ", { note: `${prefix} x`, status })];
        expect(hasError(rows, /must be needs-native-review/), `${prefix} ${status}`).toBe(true);
      }
      const ok = [row("v0001", "ཀ", "ཁ", { note: `${prefix} x`, status: "needs-native-review" })];
      expect(errors(ok)).toEqual([]);
    }
    // Only a prefix counts.
    expect(errors([row("v0001", "ཀ", "ཁ", { note: "not AMBIGUOUS: here" })])).toEqual([]);
  });

  it("does not treat ordinary labelled notes as flags", () => {
    for (const note of ["Note: x", "irregular: x", "Example: x", "attestation: x"]) {
      expect(errors([row("v0001", "ཀ", "ཁ", { note })]), note).toEqual([]);
    }
  });

  it("rejects notes that look like a flag but are not exactly a prefix", () => {
    for (const note of [
      "Ambiguous: x",
      "ambiguous - x",
      "DISPUTED x",
      " Disputed: x",
      "AMBIGOUS: x",
      "DISPUTD: x",
      "ambigous: x",
      "Disputd: x",
    ]) {
      const rows = [row("v0001", "ཀ", "ཁ", { note, status: "needs-native-review" })];
      expect(hasError(rows, /looks like a flag/), note).toBe(true);
    }
  });

  it("rejects leading tsheg, double tsheg, shad, U+0F0C, Latin and digits in Tibetan cells", () => {
    const cases: [string, RegExp][] = [
      ["་ཀ", /starts with a tsheg/],
      ["ཀ་་ཁ", /double tsheg/],
      ["ཀ་༌ཁ", /double tsheg/],
      ["ཀ།ཁ", /contains a shad/],
      ["ཀ༎ཁ", /contains a shad/],
      ["ཀ༑ཁ", /contains a shad/],
      ["ཀ༌ཁ", /U\+0F0C/],
      ["ཀa", /Latin letters or digits/],
      ["ཀ་X", /Latin letters or digits/],
      ["ཀ1", /Latin letters or digits/],
      ["ཀ ཁ", /whitespace/],
    ];
    for (const [bad, re] of cases) {
      expect(hasError([row("v0001", bad, "ཁ་ག")], re), `variant ${JSON.stringify(bad)}`).toBe(true);
      expect(hasError([row("v0001", "ཁ་ག", bad)], re), `standard ${JSON.stringify(bad)}`).toBe(
        true,
      );
    }
    expect(errors([row("v0001", "ཀ་ཁ", "ཁ་ག")])).toEqual([]);
  });

  it("names the row and the cell in the message", () => {
    const i = errors([row("v0007", "་ཀ", "ཁ")]).find((x) => /starts with a tsheg/.test(x.message));
    expect(i).toMatchObject({ id: "v0007" });
    expect(i?.message).toContain("variant");
  });

  it("requires a lowercase-hyphenated kind", () => {
    for (const kind of ["", "Phonetic", "phonetic_respelling", "a--b", "-a", "a-", "a b"]) {
      expect(hasError([row("v0001", "ཀ", "ཁ", { kind })], /kind|empty kind/), kind).toBe(true);
    }
    expect(hasError([row("v0001", "ཀ", "ཁ", { kind: "" })], /empty kind/)).toBe(true);
    for (const kind of ["auxiliary", "phonetic-respelling", "common-word", "a-b-c"]) {
      expect(errors([row("v0001", "ཀ", "ཁ", { kind })]), kind).toEqual([]);
    }
  });

  it("requires ids like v0001 for variants", () => {
    for (const id of ["a", "v001", "v00001", "V0001", "x0001", "v0001 "]) {
      expect(hasError([row(id, "ཀ", "ཁ")], /does not match/), id).toBe(true);
    }
    expect(errors([row("v0123", "ཀ", "ཁ")])).toEqual([]);
  });

  it("requires ids like lhasa-000001 for lexicon entries and checks the word cell", () => {
    const entry: LexiconEntry = {
      id: "lhasa-000001",
      word: "ཀ་ཁ",
      dialect: "lhasa",
      pronunciation: { thl: "ka", tones: ["H"] },
      gloss_en: "",
      source: "ct-g2p",
      license: "CC-BY-SA-4.0",
      status: "auto",
    };
    const check = (e: LexiconEntry) => validateLexicon("lexicon/x.jsonl", [e], sources);
    expect(check(entry)).toEqual([]);
    for (const id of ["l1", "lhasa-1", "lhasa-0000001", "Lhasa-000001", "lhasa000001"]) {
      expect(
        check({ ...entry, id }).some((i) => /does not match/.test(i.message)),
        id,
      ).toBe(true);
    }
    expect(check({ ...entry, word: "ཀ་" }).some((i) => /ends in a tsheg/.test(i.message))).toBe(
      true,
    );
  });
});

describe("validateVariants: chains", () => {
  it("makes an exact chain an error", () => {
    const issues = errors([row("v0001", "ཀ", "ཁ"), row("v0002", "ཁ", "ག")]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ id: "v0001" });
    expect(issues[0]!.message).toContain("is the variant");
  });

  it("makes a containment chain a warning that does not fail", () => {
    const rows = [row("v0001", "ཀ", "ཁ་ག"), row("v0002", "ག", "ང")];
    expect(errors(rows).filter((i) => i.id === "v0001")).toEqual([]);
    const w = warnings(rows);
    expect(w.some((i) => i.id === "v0001" && i.message.includes("contains"))).toBe(true);
  });

  it("ignores chains through skipped (AMBIGUOUS:/DISPUTED:/other dialect) rows", () => {
    expect(
      errors([
        row("v0001", "ཀ", "ཁ"),
        row("v0002", "ཁ", "ག", { note: "AMBIGUOUS: x", status: "needs-native-review" }),
      ]),
    ).toEqual([]);
    expect(
      errors([
        row("v0001", "ཀ", "ཁ"),
        row("v0002", "ཁ", "ག", { note: "DISPUTED: x", status: "needs-native-review" }),
      ]),
    ).toEqual([]);
    expect(errors([row("v0001", "ཀ", "ཁ"), row("v0002", "ཁ", "ག", { dialect: "amdo" })])).toEqual(
      [],
    );
  });
});

describe("validateVariantInteractions: pairwise concatenation", () => {
  it("warns about pairs that need more than one pass", () => {
    // "ཀ་ཏ" -> "ག་ཁ" (pass 1) -> "ཅ" (pass 2): the replacement of a creates a match for b.
    const rows = [row("v0001", "ཀ", "ག"), row("v0002", "ག་ཁ", "ཅ"), row("v0003", "ཏ", "ཁ")];
    const issues = validateVariantInteractions(rows);
    expect(issues.every((i) => i.severity === "warning")).toBe(true);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain("more than one for two whole table strings");
    expect(issues[0]!.message).toContain("v0002");
    expect(issues[0]!.message).toContain("ཀ་ཏ -> ཅ");
  });

  it("is an error if a concatenation does not converge within the cap", () => {
    // Two rows that rewrite each other forever.
    const rows = [row("v0001", "ཀ་ཁ", "ག་ཀ"), row("v0002", "ག་ཀ", "ཀ་ཁ")];
    const issues = validateVariantInteractions(rows).filter((i) => i.severity === "error");
    expect(issues.some((i) => /fixpoint/.test(i.message))).toBe(true);
  });

  it("can be switched off", () => {
    const rows = [row("v0001", "ཀ", "ག"), row("v0002", "ག་ཁ", "ཅ"), row("v0003", "ཏ", "ཁ")];
    expect(validateVariantInteractions(rows, { pairwise: false })).toEqual([]);
  });

  it("stays quiet for a table without interactions", () => {
    expect(
      validateVariantInteractions([row("v0001", "ཡོ་རེ", "ཡོད་རེད"), row("v0002", "དུག", "འདུག")]),
    ).toEqual([]);
  });
});

describe("validateVariantInteractions: substring joins", () => {
  // "ཀ་ཁ" -> "ཀ་ག" and "ག་ང" -> "ཁ་ང" undo each other when they overlap by one syllable:
  // ཀ་ཁ་ང -> ཀ་ག་ང -> ཀ་ཁ་ང. No two whole table strings joined show it ("ཀ་ཁ" + "ང" needs the
  // fragment "ང" of "ག་ང").
  const cyc = [row("v0001", "ཀ་ཁ", "ཀ་ག"), row("v0002", "ག་ང", "ཁ་ང")];

  it("finds a cycle that no pair of whole table strings shows", () => {
    expect(validateVariantInteractions(cyc, { deep: false, optIn: false })).toEqual([]);
    const issues = validateVariantInteractions(cyc, { optIn: false });
    const errs = issues.filter((i) => i.severity === "error");
    expect(errs).toHaveLength(1);
    expect(errs[0]!.message).toContain("ཀ་ཁ་ང");
    expect(errs[0]!.message).toContain("v0001");
    expect(errs[0]!.message).toContain("v0002");
    expect(errs[0]!.message).toMatch(/cycle/);
  });

  it("fails validateVariants through the default options", () => {
    expect(errors(cyc).some((i) => i.message.includes("ཀ་ཁ་ང"))).toBe(true);
  });

  it("does not warn about a two-pass join with a run of syllables, but does about a whole pair", () => {
    // ཀ -> ག, ག་ཁ -> ཅ, ཏ -> ཁ་ང་ཚ. "ཀ་ཁ་ང" (fragment of a standard) needs 2 passes;
    // "ཀ་ཁ་ང་ཚ" (whole table string) needs 2 passes too.
    const rows = [row("v0001", "ཀ", "ག"), row("v0002", "ག་ཁ", "ཅ"), row("v0003", "ཏ", "ཁ་ང་ཚ")];
    const w = validateVariantInteractions(rows, { optIn: false }).filter(
      (i) => i.severity === "warning",
    );
    expect(w).toHaveLength(1);
    expect(w[0]!.message).toContain("ཀ་ཁ་ང་ཚ");
    expect(w[0]!.message).not.toContain("ཀ་ཁ་ང ");
    expect(w[0]!.message).not.toContain("ཀ་ཁ་ང ->");
  });

  it("warns about a join with a run of syllables that needs three passes", () => {
    // ཀ -> ག, ག་ཁ -> ཅ, ཅ་ང -> ཆ, ཏ -> ཁ་ང་ཚ: "ཀ་ཁ་ང" takes three passes.
    const rows = [
      row("v0001", "ཀ", "ག"),
      row("v0002", "ག་ཁ", "ཅ"),
      row("v0003", "ཅ་ང", "ཆ"),
      row("v0004", "ཏ", "ཁ་ང་ཚ"),
    ];
    const w = validateVariantInteractions(rows, { optIn: false }).filter(
      (i) => i.severity === "warning",
    );
    expect(w.some((i) => i.message.includes("ཀ་ཁ་ང -> ཆ"))).toBe(true);
    expect(
      validateVariantInteractions(rows, { optIn: false }).some((i) => i.severity === "error"),
    ).toBe(false);
  });
});

describe("validateVariantInteractions: opt-in rows", () => {
  const flagged = [
    row("v0001", "ཀ་ཁ", "ཀ་ག"),
    row("v0002", "ག་ང", "ཁ་ང", { note: "AMBIGUOUS: also a word", status: "needs-native-review" }),
  ];

  it("reports unsafe interactions of the opt-in set only as one warning with a count", () => {
    const issues = validateVariantInteractions(flagged);
    expect(issues.every((i) => i.severity === "warning")).toBe(true);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toMatch(/includeAmbiguous and includeDisputed/);
    expect(issues[0]!.message).toMatch(/\d+ of \d+ /);
    expect(issues[0]!.message).toContain("ཀ་ཁ་ང");
    expect(errors(flagged)).toEqual([]);
  });

  it("is skipped with optIn: false", () => {
    expect(validateVariantInteractions(flagged, { optIn: false })).toEqual([]);
  });

  it("is silent when the opt-in set is the default set", () => {
    expect(validateVariantInteractions([row("v0001", "ཀ", "ཁ")])).toEqual([]);
  });
});
