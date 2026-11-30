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
      validateVariants([row("a", "ཡོ་རེ", "ཡོད་རེད"), row("b", "དུག", "འདུག")], sources),
    ).toEqual([]);
  });

  it("detects duplicates on normalized keys, not raw strings", () => {
    const issues = errors([row("a", "ཡོ་རེ", "ཡོད་རེད"), row("b", "ཡོ་༌རེ", "ཡོད་རེད")]);
    expect(issues.some((i) => i.id === "b" && /duplicate variant/.test(i.message))).toBe(true);
    // Decomposed vs composed form of the same syllable.
    const nfc = errors([row("a", "ཀཱི", "ཁ"), row("b", "ཀཱི", "ག")]);
    expect(nfc.some((i) => i.id === "b" && /duplicate variant/.test(i.message))).toBe(true);
  });

  it("allows the same variant in different dialects", () => {
    expect(errors([row("a", "ཀ", "ཁ"), row("b", "ཀ", "ག", { dialect: "amdo" })])).toEqual([]);
  });

  it("rejects trailing tsheg and shad", () => {
    for (const bad of ["ཀ་", "ཀ།", "ཀ་།", "ཀ༎", "ཀ༌"]) {
      expect(
        errors([row("a", bad, "ཁ")]).some((i) => /ends in a tsheg or shad/.test(i.message)),
        bad,
      ).toBe(true);
      expect(
        errors([row("a", "ཁ", bad)]).some((i) => /ends in a tsheg or shad/.test(i.message)),
        bad,
      ).toBe(true);
    }
  });

  it("rejects whitespace anywhere in a Tibetan cell", () => {
    for (const bad of ["ཀ ཁ", "ཀ་ཁ ", " ཀ་ཁ", "ཀ ཁ", "ཀ\tཁ", "ཀ​ཁ"]) {
      const issues = errors([row("a", bad, "ཁ་ག")]);
      expect(
        issues.some((i) => /whitespace/.test(i.message)),
        JSON.stringify(bad),
      ).toBe(true);
    }
  });

  it("rejects variant equal to standard, also after normalization", () => {
    expect(errors([row("a", "ཀ་ཁ", "ཀ་ཁ")]).some((i) => /equals standard/.test(i.message))).toBe(
      true,
    );
    expect(errors([row("a", "ཀ་ཁ", "ཀ༌ཁ")]).some((i) => /equals standard/.test(i.message))).toBe(
      true,
    );
  });

  it("rejects seed and native-verified for ct-draft and ct-g2p sources", () => {
    for (const source of ["ct-draft", "ct-g2p"]) {
      for (const status of ["seed", "native-verified"] as const) {
        const issues = errors([row("a", "ཀ", "ཁ", { source, status })]);
        expect(
          issues.some((i) => /machine-written/.test(i.message)),
          `${source} ${status}`,
        ).toBe(true);
      }
      for (const status of ["auto", "needs-native-review"] as const) {
        expect(errors([row("a", "ཀ", "ཁ", { source, status })])).toEqual([]);
      }
    }
    expect(errors([row("a", "ཀ", "ཁ", { source: "other", status: "seed" })])).toEqual([]);
  });

  it("applies the machine-source rule to lexicon entries", () => {
    const entry: LexiconEntry = {
      id: "l1",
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

describe("validateVariants: chains", () => {
  it("makes an exact chain an error", () => {
    const issues = errors([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག")]);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatchObject({ id: "a" });
    expect(issues[0]!.message).toContain("is the variant");
  });

  it("makes a containment chain a warning that does not fail", () => {
    const rows = [row("a", "ཀ", "ཁ་ག"), row("b", "ག", "ང")];
    expect(errors(rows).filter((i) => i.id === "a")).toEqual([]);
    const w = warnings(rows);
    expect(w.some((i) => i.id === "a" && i.message.includes("contains"))).toBe(true);
  });

  it("ignores chains through skipped (AMBIGUOUS:/DISPUTED:/other dialect) rows", () => {
    expect(errors([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག", { note: "AMBIGUOUS: x" })])).toEqual([]);
    expect(errors([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག", { note: "DISPUTED: x" })])).toEqual([]);
    expect(errors([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག", { dialect: "amdo" })])).toEqual([]);
  });
});

describe("validateVariantInteractions: pairwise concatenation", () => {
  it("warns about pairs that need more than one pass", () => {
    // "ཀ་ཏ" -> "ག་ཁ" (pass 1) -> "ཅ" (pass 2): the replacement of a creates a match for b.
    const rows = [row("a", "ཀ", "ག"), row("b", "ག་ཁ", "ཅ"), row("c", "ཏ", "ཁ")];
    const issues = validateVariantInteractions(rows);
    expect(issues.every((i) => i.severity === "warning")).toBe(true);
    expect(issues).toHaveLength(1);
    expect(issues[0]!.message).toContain("more than one pass");
    expect(issues[0]!.message).toContain("b");
    expect(issues[0]!.message).toContain("ཀ་ཏ -> ཅ");
  });

  it("is an error if a concatenation does not converge within the cap", () => {
    // Two rows that rewrite each other forever.
    const rows = [row("a", "ཀ་ཁ", "ག་ཀ"), row("b", "ག་ཀ", "ཀ་ཁ")];
    const issues = validateVariantInteractions(rows).filter((i) => i.severity === "error");
    expect(issues.some((i) => /fixpoint/.test(i.message))).toBe(true);
  });

  it("can be switched off", () => {
    const rows = [row("a", "ཀ", "ག"), row("b", "ག་ཁ", "ཅ"), row("c", "ཏ", "ཁ")];
    expect(validateVariantInteractions(rows, { pairwise: false })).toEqual([]);
  });

  it("stays quiet for a table without interactions", () => {
    expect(
      validateVariantInteractions([row("a", "ཡོ་རེ", "ཡོད་རེད"), row("b", "དུག", "འདུག")]),
    ).toEqual([]);
  });
});
