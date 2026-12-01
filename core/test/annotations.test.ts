import { describe, expect, it } from "vitest";
import {
  ANNOTATION_FORMAT,
  ANNOTATION_LICENSE,
  ANNOTATION_VERSION,
  AnnotationError,
  CONSENT_LINE,
  CSV_COLUMNS,
  annotationsToLexicon,
  canonicalWord,
  escapeCsvField,
  escapeForDisplay,
  findDuplicateJsonKeys,
  findTopLevelLiteral,
  CLOCK_SKEW_MS,
  forbiddenMarkProblem,
  isWellFormed,
  loneSurrogateByRegex,
  PREVIOUS_NOTE_SEPARATOR,
  validateVariants,
  type VariantRow,
  formatCsvRows,
  handleProblem,
  g2pWord,
  isoDateProblem,
  nativeClaimWarning,
  noteProblem,
  parseAnnotationFile,
  parseCsv,
  parseCsvRows,
  parseTones,
  pronunciationProblem,
  REVIEWER_VARIETIES,
  sanitizeHandle,
  trimHandle,
  thlProblem,
  toCsv,
  toneCountWarning,
  toJson,
  unescapeCsvField,
  validateLexicon,
  VERIFYING_VARIETIES,
  wordProblem,
  type AnnotationFile,
  type AnnotationItem,
  type LexiconEntry,
  type SourceInfo,
  type Tone,
} from "../src/index.js";
import { normalize } from "../src/default.js";

const sources: SourceInfo[] = [
  { id: "ct-draft", name: "draft", license: "CC-BY-SA-4.0", url: "", note: "" },
  { id: "ct-annotation", name: "annotations", license: "CC-BY-SA-4.0", url: "", note: "" },
];

function item(word: string, patch: Partial<AnnotationItem> = {}): AnnotationItem {
  const g = g2pWord(word);
  return {
    word,
    proposed: { thl: g.thl, tones: g.tones },
    verdict: "right",
    corrected: null,
    note: "",
    reviewed_at: "2026-11-30T10:00:00.000Z",
    ...patch,
  };
}

function file(items: AnnotationItem[], patch: Partial<AnnotationFile> = {}): AnnotationFile {
  return {
    format: ANNOTATION_FORMAT,
    version: ANNOTATION_VERSION,
    license: ANNOTATION_LICENSE,
    consent: CONSENT_LINE,
    dialect: "lhasa",
    reviewer: "example-reviewer",
    native_speaker: true,
    reviewer_variety: "lhasa",
    exported_at: "2026-11-30T10:05:00.000Z",
    tool: "annotator 0.1.0",
    items,
    ...patch,
  };
}

function entry(patch: Partial<LexiconEntry> & Pick<LexiconEntry, "id" | "word">): LexiconEntry {
  const g = g2pWord(patch.word);
  return {
    dialect: "lhasa",
    pronunciation: { thl: g.thl, tones: g.tones },
    gloss_en: "",
    source: "ct-g2p",
    license: "CC-BY-SA-4.0",
    status: "auto",
    ...patch,
  };
}

const sourcesWithG2p: SourceInfo[] = [
  ...sources,
  { id: "ct-g2p", name: "g2p", license: "CC-BY-SA-4.0", url: "", note: "" },
];

const merge = (f: AnnotationFile, existing: LexiconEntry[] = []) =>
  annotationsToLexicon(f, existing, { sources: sourcesWithG2p });

describe("helpers", () => {
  it("canonicalWord drops tsheg/shad noise and keeps NFC", () => {
    expect(canonicalWord("བཀའ་འགྱུར་།")).toBe("བཀའ་འགྱུར");
    expect(canonicalWord(" ཆོས ")).toBe("ཆོས");
    expect(canonicalWord("abc")).toBe("");
  });

  it("sanitizeHandle", () => {
    // A leading "@" is no longer removed: the handle is published exactly as it is given.
    expect(sanitizeHandle("  example-reviewer ")).toBe("example-reviewer");
    expect(sanitizeHandle("@example-reviewer")).toBe("@example-reviewer");
    expect(sanitizeHandle("a b;c,d\n")).toBe("abcd");
    expect(sanitizeHandle("x".repeat(100))).toHaveLength(64);
    expect(trimHandle("  bob \t")).toBe("bob \t");
  });

  it("parseTones", () => {
    expect(parseTones("HL")).toEqual(["H", "L"]);
    expect(parseTones(" hl ")).toEqual(["H", "L"]);
    expect(parseTones("")).toEqual([]);
    expect(parseTones("HX")).toBeNull();
  });
});

describe("CSV primitives", () => {
  it("quotes fields with commas, quotes and line breaks", () => {
    expect(formatCsvRows([["a", "b,c", 'd"e', "f\ng"]])).toBe('a,"b,c","d""e","f\ng"\n');
  });

  it("parses quotes, escaped quotes, CRLF and embedded newlines", () => {
    const rows = parseCsvRows('a,"b,c","d""e"\r\n"f\ng",,x\r\n');
    expect(rows).toEqual([
      ["a", "b,c", 'd"e'],
      ["f\ng", "", "x"],
    ]);
  });

  it("skips blank lines, keeps a final row without newline, handles a lone CR", () => {
    expect(parseCsvRows("a\n\nb")).toEqual([["a"], ["b"]]);
    expect(parseCsvRows("a,b\rc,d")).toEqual([
      ["a", "b"],
      ["c", "d"],
    ]);
    expect(parseCsvRows("")).toEqual([]);
  });

  it("keeps an explicitly quoted empty field", () => {
    expect(parseCsvRows('""\n')).toEqual([[""]]);
  });

  it("rejects an unterminated quote", () => {
    expect(() => parseCsvRows('a,"b')).toThrow(AnnotationError);
  });

  it("round-trips awkward text", () => {
    const rows = [["x", 'say "hi", ok', "line1\nline2", "ཆོས", " pad "]];
    expect(parseCsvRows(formatCsvRows(rows))).toEqual(rows);
  });
});

describe("toJson / toCsv / parseAnnotationFile", () => {
  const items = [
    item("ཆོས"),
    item("བཀའ་འགྱུར", { input: "བཀའ་འགྱུར་།" }),
    item("སྐད་ཆ", {
      verdict: "wrong",
      corrected: { thl: "kecha", tones: ["H", "L"] },
      note: 'has a comma, a "quote"\nand a newline',
    }),
    item("ཆུ་བོ", { verdict: "wrong", corrected: null }),
    item("ཨ་མདོ", { verdict: "skip" }),
  ];
  const f = file(items);

  it("JSON has the documented shape and key order", () => {
    const obj = JSON.parse(toJson(f)) as Record<string, unknown>;
    expect(Object.keys(obj)).toEqual([
      "format",
      "version",
      "license",
      "consent",
      "dialect",
      "reviewer",
      "native_speaker",
      "reviewer_variety",
      "exported_at",
      "tool",
      "items",
    ]);
    expect(obj.format).toBe("colloquial-tibetan-annotations");
    expect(obj.version).toBe(1);
    expect(obj.consent).toBe("My annotations are released under CC BY-SA 4.0.");
    const first = (obj.items as Record<string, unknown>[])[0] as Record<string, unknown>;
    expect(Object.keys(first)).toEqual([
      "word",
      "proposed",
      "verdict",
      "corrected",
      "note",
      "reviewed_at",
    ]);
  });

  it("JSON round-trips through parseAnnotationFile", () => {
    const back = parseAnnotationFile(toJson(f));
    expect(back.items.map((i) => i.word)).toEqual(items.map((i) => i.word));
    expect(back.items[1]?.input).toBe("བཀའ་འགྱུར་།");
    expect(back.items[2]?.corrected).toEqual({ thl: "kecha", tones: ["H", "L"] });
    expect(back.items[2]?.note).toBe('has a comma, a "quote"\nand a newline');
    expect(back.items[3]?.corrected).toBeNull();
    expect(back.reviewer).toBe("example-reviewer");
    expect(back.native_speaker).toBe(true);
  });

  it("CSV starts with the comment line and the header", () => {
    const lines = toCsv(f).split("\n");
    expect(lines[0]).toBe(
      "# license: CC-BY-SA-4.0; consent: My annotations are released under CC BY-SA 4.0.; dialect: lhasa; reviewer: example-reviewer; native_speaker: true; reviewer_variety: lhasa; exported_at: 2026-11-30T10:05:00.000Z; tool: annotator 0.1.0",
    );
    expect(lines[1]).toBe(CSV_COLUMNS.join(","));
    expect(lines[1]).toBe(
      "word,input,proposed_thl,proposed_tones,verdict,corrected_thl,corrected_tones,note,reviewed_at",
    );
  });

  it("CSV round-trips through parseAnnotationFile (auto-detect)", () => {
    const back = parseAnnotationFile(toCsv(f));
    expect(back).toEqual(parseAnnotationFile(toJson(f)));
    expect(back.items[2]?.note).toBe('has a comma, a "quote"\nand a newline');
  });

  it("CSV tolerates BOM and CRLF (e.g. after a spreadsheet)", () => {
    const text = "﻿" + toCsv(f).replace(/\n/g, "\r\n");
    expect(parseAnnotationFile(text).items).toHaveLength(items.length);
  });

  it("CSV: a reviewer handle with odd characters survives metadata parsing", () => {
    const g = file([item("ཆོས")], { reviewer: "user_name.1-x", native_speaker: false });
    expect(parseCsv(toCsv(g)).reviewer).toBe("user_name.1-x");
  });

  it("CSV: empty reviewer and non-native flag", () => {
    const g = file([item("ཆོས")], { reviewer: "", native_speaker: false });
    const back = parseCsv(toCsv(g));
    expect(back.reviewer).toBe("");
    expect(back.native_speaker).toBe(false);
  });

  it("an empty export is valid", () => {
    expect(parseAnnotationFile(toJson(file([]))).items).toEqual([]);
    expect(parseAnnotationFile(toCsv(file([]))).items).toEqual([]);
  });
});

describe("parseAnnotationFile: validation", () => {
  const good = JSON.parse(toJson(file([item("ཆོས")]))) as Record<string, unknown>;
  const mutate = (patch: Record<string, unknown>): string => JSON.stringify({ ...good, ...patch });

  it("accepts the good file", () => {
    expect(parseAnnotationFile(JSON.stringify(good)).items).toHaveLength(1);
  });

  it.each([
    ["wrong format", { format: "other" }],
    ["wrong version", { version: 2 }],
    ["wrong license", { license: "MIT" }],
    ["missing license", { license: undefined }],
    ["wrong consent", { consent: "I agree" }],
    ["consent with a changed word", { consent: "My annotations are released under CC BY 4.0." }],
    ["missing consent", { consent: undefined }],
    ["bad dialect", { dialect: "Lhasa Tibetan" }],
    ["native_speaker as string", { native_speaker: "true" }],
    ["items not an array", { items: {} }],
  ])("rejects %s", (_name, patch) => {
    expect(() => parseAnnotationFile(mutate(patch))).toThrow(AnnotationError);
  });

  it("rejects invalid JSON and non-objects", () => {
    expect(() => parseAnnotationFile("{ nope")).toThrow(/invalid JSON/);
    expect(() => parseAnnotationFile("[1,2]")).toThrow(AnnotationError);
    expect(() => parseAnnotationFile("")).toThrow(AnnotationError);
    expect(() => parseAnnotationFile("hello")).toThrow(AnnotationError);
  });

  const badItem = (patch: Record<string, unknown>): string => {
    const it = { ...(good.items as Record<string, unknown>[])[0], ...patch };
    return mutate({ items: [it] });
  };

  it.each([
    ["non-Tibetan word", { word: "hello" }],
    ["missing word", { word: undefined }],
    ["unknown verdict", { verdict: "maybe" }],
    ["bad tones", { proposed: { thl: "chö", tones: ["H", "M"] } }],
    ["missing thl", { proposed: { thl: "", tones: ["H"] } }],
    ["missing proposed", { proposed: undefined }],
    ["bad date", { reviewed_at: "yesterday" }],
    ["impossible date", { reviewed_at: "2026-13-45" }],
    ["note too long", { note: "x".repeat(3000) }],
    ["correction on a right verdict", { corrected: { thl: "chö", tones: ["H"] } }],
    ["corrected not an object", { verdict: "wrong", corrected: "chö" }],
  ])("rejects item with %s", (_name, patch) => {
    expect(() => parseAnnotationFile(badItem(patch))).toThrow(AnnotationError);
  });

  it("reports every problem, with the item position", () => {
    try {
      parseAnnotationFile(
        mutate({
          license: "MIT",
          items: [{ word: "x" }, (good.items as unknown[])[0], { word: "y", verdict: "z" }],
        }),
      );
      expect.unreachable();
    } catch (e) {
      const err = e as AnnotationError;
      expect(err).toBeInstanceOf(AnnotationError);
      expect(err.issues.some((m) => m.startsWith("license"))).toBe(true);
      expect(err.issues.some((m) => m.startsWith("items[0]"))).toBe(true);
      expect(err.issues.some((m) => m.startsWith("items[2]"))).toBe(true);
      expect(err.issues.some((m) => m.startsWith("items[1]"))).toBe(false);
    }
  });

  it("drops input equal to word and keeps the reviewer exactly as given", () => {
    const f = parseAnnotationFile(
      mutate({
        reviewer: "someone",
        items: [{ ...(good.items as object[])[0], word: "ཆོས", input: "ཆོས" }],
      }),
    );
    expect(f.items[0]?.word).toBe("ཆོས");
    expect(f.items[0]?.input).toBeUndefined();
    expect(f.reviewer).toBe("someone");
  });

  it("defaults reviewer to empty and native_speaker to false when absent", () => {
    const f = parseAnnotationFile(mutate({ reviewer: undefined, native_speaker: undefined }));
    expect(f.reviewer).toBe("");
    expect(f.native_speaker).toBe(false);
  });

  it("CSV: rejects a wrong header, missing consent, wrong column count, bad tones", () => {
    const csv = toCsv(file([item("ཆོས")]));
    expect(() => parseAnnotationFile(csv.replace("word,input", "term,input"))).toThrow(/header/);
    expect(() =>
      parseAnnotationFile(csv.replace("consent: My annotations", "consent: Our annotations")),
    ).toThrow(/consent/);
    expect(() => parseAnnotationFile(csv.replace(/^#.*\n/, ""))).toThrow(AnnotationError);
    expect(() => parseAnnotationFile(csv.trimEnd() + ",extra\n")).toThrow(/columns/);
    expect(() => parseAnnotationFile(csv.replace(/,[HL]+,right/, ",HX,right"))).toThrow(/tones/);
  });
});

describe("annotationsToLexicon: status rule", () => {
  it("native speaker with a handle: right and corrected-wrong become native-verified", () => {
    const f = file([
      item("ཆོས"),
      item("སྐད་ཆ", { verdict: "wrong", corrected: { thl: "kecha", tones: ["H", "L"] } }),
    ]);
    const { entries, report } = merge(f);
    expect(entries.map((e) => e.status)).toEqual(["native-verified", "native-verified"]);
    expect(report.verified).toBe(2);
    expect(report.issues).toEqual([]);
    const e = entries[0] as LexiconEntry;
    expect(e.reviewer).toBe("example-reviewer");
    expect(e.reviewed_at).toBe("2026-11-30");
    expect(e.source).toBe("ct-annotation");
    expect(e.license).toBe("CC-BY-SA-4.0");
    expect(e.dialect).toBe("lhasa");
    expect(e.gloss_en).toBe("");
  });

  it("not a native speaker: needs-native-review, never native-verified, no reviewer field", () => {
    const f = file([item("ཆོས"), item("ཆུ་བོ")], { native_speaker: false });
    const { entries, report } = merge(f);
    expect(entries.map((e) => e.status)).toEqual(["needs-native-review", "needs-native-review"]);
    expect(report.verified).toBe(0);
    for (const e of entries) {
      expect(e.reviewer).toBeUndefined();
      expect(e.reviewed_at).toBeUndefined();
    }
  });

  it("native speaker without a reviewer handle: not verified, with a warning", () => {
    const { entries, report } = merge(file([item("ཆོས")], { reviewer: "" }));
    expect(entries[0]?.status).toBe("needs-native-review");
    expect(report.warnings.join(" ")).toMatch(/reviewer is empty/);
    expect(report.issues).toEqual([]);
  });

  it("skip items and wrong-without-correction produce nothing", () => {
    const f = file([
      item("ཆོས", { verdict: "skip" }),
      item("ཆུ་བོ", { verdict: "wrong", corrected: null }),
    ]);
    const { entries, report } = merge(f);
    expect(entries).toEqual([]);
    expect(report.skipped.map((s) => s.message)).toEqual([
      "verdict skip",
      "marked wrong without a correction",
    ]);
  });

  it("a right verdict on a proposal that cannot be a lexicon pronunciation is skipped", () => {
    const f = file([item("ཆོས", { proposed: { thl: "ch?", tones: ["H"] } })]);
    const { entries, report } = merge(f);
    expect(entries).toEqual([]);
    expect(report.skipped[0]?.message).toMatch(/unusable pronunciation/);
  });

  it("a correction with no tones is skipped", () => {
    const f = file([item("ཆོས", { verdict: "wrong", corrected: { thl: "chö", tones: [] } })]);
    const { entries, report } = merge(f);
    expect(entries).toEqual([]);
    expect(report.skipped[0]?.message).toMatch(/no tones/);
  });

  it("uses the correction (not the proposal) for wrong verdicts", () => {
    const f = file([item("ཆོས", { verdict: "wrong", corrected: { thl: "chö", tones: ["L"] } })]);
    const e = merge(f).entries[0] as LexiconEntry;
    expect(e.pronunciation).toEqual({ thl: "chö", tones: ["L"] });
  });

  it("keeps the note, flattened to one line", () => {
    const e = merge(file([item("ཆོས", { note: "  said\nfast  " })])).entries[0] as LexiconEntry;
    expect(e.note).toBe("said fast");
  });

  it("uses the dialect of the file for ids and entries", () => {
    const { entries } = merge(file([item("ཆོས")], { dialect: "amdo" }));
    expect(entries[0]?.id).toBe("amdo-000001");
    expect(entries[0]?.dialect).toBe("amdo");
  });
});

describe("annotationsToLexicon: merge rules", () => {
  it("adds new words with the next lhasa-NNNNNN id and sorts by id", () => {
    const existing = [entry({ id: "lhasa-000007", word: "ཆུ་བོ" })];
    const { entries, report } = merge(file([item("ཆོས"), item("སྐད་ཆ")]), existing);
    expect(entries.map((e) => e.id)).toEqual(["lhasa-000007", "lhasa-000008", "lhasa-000009"]);
    expect(report.added.map((r) => r.id)).toEqual(["lhasa-000008", "lhasa-000009"]);
  });

  it("starts at lhasa-000001 for an empty lexicon", () => {
    expect(merge(file([item("ཆོས")])).entries[0]?.id).toBe("lhasa-000001");
  });

  it("does not modify the existing array or its entries", () => {
    const existing = [entry({ id: "lhasa-000001", word: "ཆོས" })];
    const before = JSON.stringify(existing);
    merge(
      file([item("ཆོས", { verdict: "wrong", corrected: { thl: "chö", tones: ["L"] } })]),
      existing,
    );
    expect(JSON.stringify(existing)).toBe(before);
  });

  it("native-verified annotation replaces an auto entry and keeps its id", () => {
    const existing = [entry({ id: "lhasa-000003", word: "ཆོས", status: "auto" })];
    const f = file([item("ཆོས", { verdict: "wrong", corrected: { thl: "chö", tones: ["L"] } })]);
    const { entries, report } = merge(f, existing);
    expect(entries).toHaveLength(1);
    const e = entries[0] as LexiconEntry;
    expect(e.id).toBe("lhasa-000003");
    expect(e.status).toBe("native-verified");
    expect(e.source).toBe("ct-annotation");
    expect(e.pronunciation).toEqual({ thl: "chö", tones: ["L"] });
    expect(report.updated).toHaveLength(1);
    expect(report.added).toHaveLength(0);
  });

  it.each(["seed", "auto", "needs-native-review"] as const)(
    "native-verified annotation replaces a %s entry",
    (status) => {
      const existing = [
        entry({
          id: "lhasa-000001",
          word: "ཆོས",
          status,
          pronunciation: { thl: "old", tones: ["L"] },
        }),
      ];
      const { entries, report } = merge(file([item("ཆོས")]), existing);
      expect(entries[0]?.status).toBe("native-verified");
      expect(entries[0]?.pronunciation.thl).toBe("chö");
      expect(report.updated).toHaveLength(1);
      expect(report.conflicts).toHaveLength(0);
    },
  );

  it("upgrades a matching auto entry to native-verified", () => {
    const existing = [entry({ id: "lhasa-000001", word: "ཆོས" })];
    const { entries, report } = merge(file([item("ཆོས")]), existing);
    expect(entries[0]?.status).toBe("native-verified");
    expect(report.updated[0]?.message).toMatch(/verified/);
  });

  it("keeps a gloss from another source and says where it came from", () => {
    const existing = [
      entry({ id: "lhasa-000001", word: "ཆོས", gloss_en: "dharma", source: "ct-draft" }),
    ];
    const e = merge(file([item("ཆོས")]), existing).entries[0] as LexiconEntry;
    expect(e.gloss_en).toBe("dharma");
    expect(e.note).toMatch(/gloss_en from source ct-draft/);
  });

  it("does NOT overwrite a native-verified entry with a different pronunciation: conflict", () => {
    const verified = entry({
      id: "lhasa-000001",
      word: "ཆོས",
      status: "native-verified",
      source: "ct-annotation",
      reviewer: "someone-else",
      reviewed_at: "2026-01-01",
      pronunciation: { thl: "chö", tones: ["L"] },
    });
    const f = file([item("ཆོས", { verdict: "wrong", corrected: { thl: "chü", tones: ["H"] } })]);
    const { entries, report } = merge(f, [verified]);
    expect(entries).toEqual([verified]);
    expect(report.conflicts).toHaveLength(1);
    expect(report.conflicts[0]?.id).toBe("lhasa-000001");
    expect(report.conflicts[0]?.message).toMatch(/kept/);
    expect(report.updated).toHaveLength(0);
  });

  it("same pronunciation as an existing native-verified entry: unchanged, not a conflict", () => {
    const verified = entry({
      id: "lhasa-000001",
      word: "ཆོས",
      status: "native-verified",
      source: "ct-annotation",
      reviewer: "someone-else",
      reviewed_at: "2026-01-01",
      pronunciation: { thl: "chö", tones: ["L"] },
    });
    const f = file([item("ཆོས", { proposed: { thl: "chö", tones: ["L"] } })]);
    const { entries, report } = merge(f, [verified]);
    expect(entries).toEqual([verified]);
    expect(report.unchanged).toHaveLength(1);
    expect(report.conflicts).toHaveLength(0);
  });

  it("a non-native annotation never overrides a native-verified entry", () => {
    const verified = entry({
      id: "lhasa-000001",
      word: "ཆོས",
      status: "native-verified",
      source: "ct-annotation",
      reviewer: "someone-else",
      reviewed_at: "2026-01-01",
    });
    const f = file([item("ཆོས", { verdict: "wrong", corrected: { thl: "xx", tones: ["H"] } })], {
      native_speaker: false,
    });
    const { entries, report } = merge(f, [verified]);
    expect(entries).toEqual([verified]);
    expect(report.conflicts).toHaveLength(1);
  });

  it("a non-native correction replaces an auto entry as needs-native-review", () => {
    const existing = [entry({ id: "lhasa-000001", word: "ཆོས" })];
    const f = file([item("ཆོས", { verdict: "wrong", corrected: { thl: "chü", tones: ["H"] } })], {
      native_speaker: false,
    });
    const { entries, report } = merge(f, existing);
    expect(entries[0]?.status).toBe("needs-native-review");
    expect(entries[0]?.pronunciation.tones).toEqual(["H"]);
    expect(entries[0]?.reviewer).toBeUndefined();
    expect(report.updated).toHaveLength(1);
  });

  it("a non-native annotation does not touch seed or needs-native-review entries", () => {
    const existing = [
      entry({ id: "lhasa-000001", word: "ཆོས", status: "seed", source: "ct-draft" }),
      entry({ id: "lhasa-000002", word: "ཆུ་བོ", status: "needs-native-review" }),
    ];
    const f = file(
      [
        item("ཆོས", { verdict: "wrong", corrected: { thl: "other", tones: ["H"] } }),
        item("ཆུ་བོ", { verdict: "wrong", corrected: { thl: "other", tones: ["H"] } }),
      ],
      { native_speaker: false },
    );
    const { entries, report } = merge(f, existing);
    expect(entries).toEqual(existing);
    expect(report.conflicts).toHaveLength(2);
  });

  it("a non-native annotation that agrees with an existing entry changes nothing", () => {
    const existing = [entry({ id: "lhasa-000001", word: "ཆོས" })];
    const { entries, report } = merge(file([item("ཆོས")], { native_speaker: false }), existing);
    expect(entries).toEqual(existing);
    expect(report.unchanged).toHaveLength(1);
  });

  it("entries of another dialect with the same word are separate", () => {
    const existing = [entry({ id: "amdo-000001", word: "ཆོས", dialect: "amdo" })];
    const { entries, report } = merge(file([item("ཆོས")]), existing);
    expect(entries.map((e) => e.id).sort()).toEqual(["amdo-000001", "lhasa-000001"]);
    expect(report.added).toHaveLength(1);
  });

  it("duplicate words within one file: later item sees the earlier result", () => {
    const f = file([
      item("ཆོས"),
      item("ཆོས", { verdict: "wrong", corrected: { thl: "chü", tones: ["H"] } }),
    ]);
    const { entries, report } = merge(f);
    expect(entries).toHaveLength(1);
    expect(entries[0]?.pronunciation.thl).toBe("chö");
    expect(report.conflicts).toHaveLength(1);
  });

  it("matches existing words written with stray shad/tsheg", () => {
    const existing = [entry({ id: "lhasa-000001", word: "ཆོས", status: "auto" })];
    const f = file([item("ཆོས")]);
    expect(merge(f, existing).entries).toHaveLength(1);
  });

  it("validates the merged lexicon against the source registry", () => {
    const { report } = annotationsToLexicon(file([item("ཆོས")]), [], {
      sources: [{ id: "other", name: "x", license: "MIT", url: "", note: "" }],
    });
    expect(report.issues.length).toBeGreaterThan(0);
    expect(report.issues[0]?.message).toMatch(/unknown source/);
  });

  it("produced entries pass validateLexicon", () => {
    const f = file([item("ཆོས"), item("སྐད་ཆ"), item("བཀའ་འགྱུར")], { native_speaker: false });
    expect(merge(f).report.issues).toEqual([]);
  });
});

describe("annotationsToLexicon: end to end with the real G2P", () => {
  it("the six required words survive export, parse and merge unchanged", () => {
    const words = ["བཀའ་འགྱུར", "དགེ་འདུན", "ཨ་མདོ", "ཆུ་བོ", "སྐད་ཆ", "ཆོས"];
    const f = file(words.map((w) => item(w)));
    for (const text of [toJson(f), toCsv(f)]) {
      const { entries } = merge(parseAnnotationFile(text));
      expect(entries.map((e) => e.pronunciation.thl)).toEqual([
        "kangyur",
        "gendün",
        "amdo",
        "chuwo",
        "kecha",
        "chö",
      ]);
      expect(entries.every((e) => e.status === "native-verified")).toBe(true);
    }
  });

  it("tones typed as Tone[] stay arrays of H/L", () => {
    const tones: Tone[] = ["H", "L"];
    const f = file([item("ཆུ་བོ", { verdict: "wrong", corrected: { thl: "chuwo", tones } })]);
    expect(merge(f).entries[0]?.pronunciation.tones).toEqual(["H", "L"]);
  });
});

// ---------------------------------------------------------------------------------------------
// Review round 1: stricter validation
// ---------------------------------------------------------------------------------------------

const good = (word = "ཆོས") => file([item(word)]);
const json = (patch: (o: Record<string, unknown>) => void, f: AnnotationFile = good()): string => {
  const o = JSON.parse(toJson(f)) as Record<string, unknown>;
  patch(o);
  return JSON.stringify(o);
};
const firstItem = (o: Record<string, unknown>): Record<string, unknown> =>
  (o.items as Record<string, unknown>[])[0] as Record<string, unknown>;
const issuesOf = (text: string, opts = {}): string[] => {
  try {
    parseAnnotationFile(text, opts);
  } catch (e) {
    return (e as AnnotationError).issues;
  }
  return [];
};

describe("THL validation", () => {
  it.each(["chö", "kangyur", "gendün", "a", "ma'o", "zhi'u"])("accepts %s", (thl) => {
    expect(thlProblem(thl)).toBeNull();
    expect(pronunciationProblem({ thl, tones: ["H"] })).toBeNull();
  });

  it.each([
    ["Tibetan script", "ཆུབོ"],
    ["Cyrillic", "чуво"],
    ["only punctuation", "-'-"],
    ["a space", "chu wo"],
    ["a digit", "chu1"],
    ["uppercase", "Chö"],
    ["a hyphen", "chu-wo"],
    ["a leading apostrophe", "'chu"],
    ["a trailing apostrophe", "chu'"],
    ["two apostrophes in a row", "chu''wo"],
    ["other diacritics", "chéwo"],
    ["a decomposed ö (not NFC)", "chö"],
    ["a question mark", "?"],
    ["empty", ""],
  ])("rejects %s", (_n, thl) => {
    expect(thlProblem(thl)).not.toBeNull();
    expect(pronunciationProblem({ thl, tones: ["H"] })).not.toBeNull();
  });

  it("tones must be 1 to 12 of H/L", () => {
    expect(pronunciationProblem({ thl: "chö", tones: [] })).toMatch(/no tones/);
    expect(pronunciationProblem({ thl: "chö", tones: Array(12).fill("H") as Tone[] })).toBeNull();
    expect(pronunciationProblem({ thl: "chö", tones: Array(13).fill("H") as Tone[] })).toMatch(
      /at most 12/,
    );
    expect(pronunciationProblem({ thl: "chö", tones: ["H", "M" as Tone] })).toMatch(/H or L/);
  });

  it("an import rejects a bad correction with a per-item error, the whole file fails", () => {
    for (const thl of ["ཆུབོ", "чуво", "-'-", "chu wo", "chu1"]) {
      const text = json((o) => {
        const it = firstItem(o);
        it.verdict = "wrong";
        it.corrected = { thl, tones: ["H"] };
      });
      const issues = issuesOf(text);
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatch(/^items\[0\]\.corrected\.thl: THL ".*" must use only lowercase/);
    }
  });

  it("an import rejects corrections with no tones or more than 12", () => {
    for (const tones of [[], Array(13).fill("L")]) {
      const issues = issuesOf(
        json((o) => {
          const it = firstItem(o);
          it.verdict = "wrong";
          it.corrected = { thl: "chö", tones };
        }),
      );
      expect(issues[0]).toMatch(/^items\[0\]\.corrected\.tones: must be an array of 1 to 12/);
    }
  });

  it("a 'right' verdict needs a usable proposal, other verdicts do not", () => {
    const withProposal = (verdict: string, thl: string, tones: string[]): string =>
      json((o) => {
        const it = firstItem(o);
        it.verdict = verdict;
        it.proposed = { thl, tones };
      });
    expect(issuesOf(withProposal("right", "?", ["H"]))[0]).toMatch(/proposed\.thl/);
    expect(issuesOf(withProposal("right", "chö", []))[0]).toMatch(/proposed\.tones/);
    expect(issuesOf(withProposal("skip", "?", []))).toEqual([]);
    expect(issuesOf(withProposal("wrong", "?", ["H"]))).toEqual([]);
  });

  it("NFC-normalizes a decomposed ö in a correction before checking", () => {
    const f = parseAnnotationFile(
      json((o) => {
        const it = firstItem(o);
        it.verdict = "wrong";
        it.corrected = { thl: "chö", tones: ["H"] };
      }),
    );
    expect(f.items[0]?.corrected?.thl).toBe("chö");
  });
});

describe("word validation on import", () => {
  const standard = normalize;

  it("accepts words that are pure Tibetan, canonical and standard", () => {
    for (const w of ["ཆོས", "བཀའ་འགྱུར", "དགེ་འདུན", "ཨ་མདོ", "ཆུ་བོ", "སྐད་ཆ"]) {
      expect(issuesOf(toJson(good(w)), { normalize: standard })).toEqual([]);
    }
  });

  it.each([
    ["Latin mixed in", "abcཆུ"],
    ["Latin with a space", "abcཆུ xyz"],
    ["only Latin", "hello"],
    ["a space between syllables", "ཆུ བོ"],
    ["a Tibetan digit", "ཆུ༣"],
    ["a trailing tsheg", "ཆུ་བོ་"],
    ["a trailing shad", "ཆུ་བོ།"],
    ["a doubled tsheg", "ཆུ་་བོ"],
    ["a non-breaking tsheg", "ཆུ༌བོ"],
    ["a non-NFC vowel sign (U+0F73)", "ཀ\u0F73"],
  ])("rejects a word with %s", (_n, word) => {
    const issues = issuesOf(
      json((o) => {
        firstItem(o).word = word;
      }),
      { normalize: standard },
    );
    expect(issues.length).toBeGreaterThan(0);
    expect(issues[0]).toMatch(/^items\[0\]\.word: /);
  });

  it("rejects a variant spelling and names the normalized form", () => {
    expect(normalize("ཡོ་རེ")).toBe("ཡོད་རེད");
    const issues = issuesOf(
      json((o) => {
        firstItem(o).word = "ཡོ་རེ";
      }),
      { normalize: standard },
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]).toContain('the normalized form is "ཡོད་རེད"');
  });

  it("the standard-spelling check only runs when a normalizer is given", () => {
    const text = json((o) => {
      firstItem(o).word = "ཡོ་རེ";
    });
    expect(issuesOf(text)).toEqual([]);
    expect(issuesOf(text, { normalize: standard })).toHaveLength(1);
  });

  it("wordProblem explains the canonical form", () => {
    expect(wordProblem("ཆུ་བོ་")).toContain('canonical form is "ཆུ་བོ"');
    expect(wordProblem("")).toMatch(/Tibetan/);
    expect(wordProblem("ཆུ་བོ", normalize)).toBeNull();
  });

  it("input must be Tibetan text too", () => {
    const issues = issuesOf(
      json((o) => {
        firstItem(o).input = "abc";
      }),
    );
    expect(issues[0]).toMatch(/^items\[0\]\.input/);
  });
});

describe("native-speaker claim", () => {
  it("the merge warns, naming the handle, when native_speaker is true", () => {
    const { report } = merge(file([item("ཆོས")], { reviewer: "some-handle" }));
    expect(report.warnings).toContain(nativeClaimWarning("some-handle", "lhasa"));
    expect(nativeClaimWarning("some-handle")).toBe(
      "This file claims native-speaker review by 'some-handle'. Before committing, confirm the handle matches the GitHub author of the PR/issue.",
    );
    expect(nativeClaimWarning("some-handle", "amdo")).toBe(
      "This file claims native-speaker review by 'some-handle' (declared accent: amdo). Before committing, confirm the handle matches the GitHub author of the PR/issue.",
    );
    expect(nativeClaimWarning("some-handle", "")).toContain("declared accent: not given");
  });

  it("no claim warning without a native-speaker claim", () => {
    const { report } = merge(file([item("ཆོས")], { native_speaker: false }));
    expect(report.warnings).toEqual([]);
  });
});

describe("CSV formula guard", () => {
  it.each(["=1+1", "+1", "-1", "@SUM(A1)", "\tx", "\rx", '=HYPERLINK("http://x")'])(
    "escapes %j on export and restores it on import",
    (note) => {
      const text = toCsv(file([item("ཆོས", { note })]));
      expect(escapeCsvField(note)).toBe(`'${note}`);
      // No exported field starts with a trigger character.
      for (const row of parseCsvRows(text.replace(/^#.*\n/, "")).slice(1)) {
        for (const field of row) expect(field).not.toMatch(/^[=+\-@\t\r]/);
      }
      expect(parseAnnotationFile(text).items[0]?.note).toBe(note);
    },
  );

  it("escapes every exported column, not only the note", () => {
    const text = toCsv(
      file([item("ཆོས", { verdict: "wrong", corrected: { thl: "-chö", tones: ["H"] } })]),
    );
    expect(text).toContain(",'-chö,");
  });

  it("round-trips notes that already start with apostrophes", () => {
    for (const note of ["'=x", "''-x", "'tis", "'", "x=y"]) {
      expect(unescapeCsvField(escapeCsvField(note))).toBe(note);
      expect(parseAnnotationFile(toCsv(file([item("ཆོས", { note })]))).items[0]?.note).toBe(note);
    }
  });

  it("rejects an unescaped note that starts with = + - @ tab or CR", () => {
    const csv = toCsv(file([item("ཆོས")]));
    for (const bad of ["=1+1", "+1", "-1", "@x", "\tx", "\rx"]) {
      const row = csv.replace(
        /,,\d{4}-\d\d-\d\dT[^\n]*\n$/,
        `,"${bad}",2026-11-30T10:00:00.000Z\n`,
      );
      expect(row).not.toBe(csv);
      const issues = issuesOf(row);
      expect(issues.length).toBeGreaterThan(0);
      expect(issues[0]).toMatch(/column note starts with .*formula/);
    }
  });

  it("rejects unescaped formula text in other columns", () => {
    const csv = toCsv(file([item("ཆོས")])).replace("ཆོས,", "=ཆོས,");
    expect(issuesOf(csv)[0]).toMatch(/column word starts with "="/);
  });

  it("a note with = inside is fine", () => {
    const f = parseAnnotationFile(toCsv(file([item("ཆོས", { note: "a=b, c-d" })])));
    expect(f.items[0]?.note).toBe("a=b, c-d");
  });

  it("rejects duplicate metadata keys, also across comment lines", () => {
    const csv = toCsv(file([item("ཆོས")], { native_speaker: false }));
    const dup = csv.replace(
      "native_speaker: false;",
      "native_speaker: false; native_speaker: true;",
    );
    expect(issuesOf(dup)[0]).toMatch(/duplicate metadata key "native_speaker"/);
    const second = csv.replace(/\n/, "\n# native_speaker: true\n");
    expect(issuesOf(second)[0]).toMatch(/duplicate metadata key "native_speaker"/);
    expect(issuesOf(csv)).toEqual([]);
  });
});

describe("privacy: notes", () => {
  it.each([
    ["an email address", "mail me: jane@example.com"],
    ["an email in the middle", "x jane.doe+tag@sub.example.org y"],
    ["a plain phone number", "call 0171234567"],
    ["a phone number with spaces", "+49 171 234 5678"],
    ["a phone number with dashes and brackets", "(555) 123-4567"],
  ])("rejects a note with %s", (_n, note) => {
    expect(noteProblem(note)).not.toBeNull();
    const issues = issuesOf(
      json((o) => {
        firstItem(o).note = note;
      }),
    );
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/^items\[0\]\.note: contains an? /);
  });

  it.each(["said fast", "second syllable is low", "since 2026-02-03 only", "a 12 1 2", "@name"])(
    "accepts the note %j",
    (note) => {
      expect(noteProblem(note)).toBeNull();
    },
  );

  it("rejects a reviewer handle that is an email address", () => {
    expect(issuesOf(json((o) => (o.reviewer = "jane@example.com")))[0]).toMatch(/reviewer/);
  });
});

describe("dates and dialect", () => {
  const now = new Date("2026-12-01T00:00:00Z");

  it.each([
    "2026-11-30",
    "2026-11-30T10:00:00Z",
    "2026-11-30T10:00:00.123Z",
    "2026-11-30T10:00:00+02:00",
    "2026-11-30T10:00",
  ])("accepts %s", (at) => {
    expect(isoDateProblem(at, now)).toBeNull();
  });

  it.each([
    ["an impossible day", "2026-02-31"],
    ["month 13", "2026-13-01"],
    ["an invalid time", "2026-11-30T25:00:00Z"],
    ["a day-month-year date", "30/11/2026"],
    ["a loose date", "Nov 30 2026"],
    ["trailing text", "2026-11-30 and more"],
    ["the future", "2027-01-01"],
    ["a far-future timestamp", "2099-01-01T00:00:00Z"],
  ])("rejects %s", (_n, at) => {
    expect(isoDateProblem(at, now)).not.toBeNull();
  });

  it("an import rejects 2026-02-31 and future dates in reviewed_at", () => {
    for (const at of ["2026-02-31", "2999-01-01"]) {
      const issues = issuesOf(
        json((o) => {
          firstItem(o).reviewed_at = at;
        }),
      );
      expect(issues[0]).toMatch(/^items\[0\]\.reviewed_at/);
    }
  });

  it("only lhasa is accepted as dialect", () => {
    expect(issuesOf(json((o) => (o.dialect = "amdo")))[0]).toMatch(/dialect must be one of: lhasa/);
  });
});

// ---------------------------------------------------------------------------------------------
// Review round 2
// ---------------------------------------------------------------------------------------------

describe("unanalysable proposals (empty THL)", () => {
  const unparsed = { thl: "", tones: ["L"] as Tone[] };
  const items = (): AnnotationItem[] => [
    item("པདྨེ", { proposed: unparsed, verdict: "skip" }),
    item("ཧཱུྃ", {
      proposed: unparsed,
      verdict: "wrong",
      corrected: { thl: "hung", tones: ["H"] },
    }),
    item("ཎི", { proposed: unparsed, verdict: "wrong", corrected: null }),
  ];

  it.each(["json", "csv"] as const)(
    "round-trips a skipped, corrected and wrong item in %s",
    (k) => {
      const f = file(items(), { native_speaker: false });
      const back = parseAnnotationFile(k === "json" ? toJson(f) : toCsv(f));
      expect(back.items.map((i) => i.proposed.thl)).toEqual(["", "", ""]);
      expect(back.items.map((i) => i.verdict)).toEqual(["skip", "wrong", "wrong"]);
      const { entries, report } = merge(back);
      // only the corrected word becomes an entry
      expect(entries.map((e) => [e.word, e.pronunciation.thl])).toEqual([["ཧཱུྃ", "hung"]]);
      expect(report.skipped.map((r) => r.word).sort()).toEqual(["པདྨེ", "ཎི"].sort());
    },
  );

  it('still rejects an empty proposal for verdict "right"', () => {
    const f = file([item("པདྨེ", { proposed: unparsed, verdict: "right" })]);
    expect(() => parseAnnotationFile(toJson(f))).toThrow(/proposed\.thl/);
  });

  it("still rejects an empty correction", () => {
    const f = file([item("པདྨེ", { verdict: "wrong", corrected: { thl: "", tones: ["L"] } })]);
    expect(() => parseAnnotationFile(toJson(f))).toThrow(/corrected\.thl/);
  });
});

describe("ids", () => {
  it("new ids continue after the highest id, never after the entry count (ids have gaps)", () => {
    const existing = [
      entry({ id: "lhasa-000001", word: "ཆུ་བོ" }),
      entry({ id: "lhasa-000020", word: "ཆོས" }),
    ];
    const { entries } = merge(file([item("སྐད་ཆ"), item("ཨ་མདོ")]), existing);
    expect(entries.map((e) => e.id)).toEqual([
      "lhasa-000001",
      "lhasa-000020",
      "lhasa-000021",
      "lhasa-000022",
    ]);
  });

  it("does not reuse a gap in the ids", () => {
    const existing = [
      entry({ id: "lhasa-000001", word: "ཆུ་བོ" }),
      entry({ id: "lhasa-000003", word: "ཆོས" }),
      entry({ id: "lhasa-000004", word: "ཨ་མདོ" }),
    ];
    const { entries } = merge(file([item("སྐད་ཆ")]), existing);
    expect(entries.map((e) => e.id)).toEqual([
      "lhasa-000001",
      "lhasa-000003",
      "lhasa-000004",
      "lhasa-000005",
    ]);
  });
});

describe("handles", () => {
  it.each(["octocat", "a", "Tester-One", "x".repeat(39), "a-b-c", "user123"])(
    "accepts the GitHub user name %j for a native speaker",
    (h) => {
      expect(handleProblem(h, true)).toBeNull();
      // Not repaired: a leading "@" is rejected, and the message names the handle as given.
      expect(handleProblem(`@${h}`, true)).toMatch(/^handle @\S+ must not start with "@"/);
    },
  );

  it.each([
    "a--b",
    "-ab",
    "ab-",
    "x".repeat(40),
    "user_name",
    "user.name",
    "some one",
    "Ｂｏｂ",
    "bob\u202eevil",
    "bob\u0098",
    "bob\u001b[2J",
  ])("rejects %j for a native speaker", (h) => {
    expect(handleProblem(h, true)).not.toBeNull();
  });

  it.each([
    ["a bidi override", "bob\u202eevil"],
    ["a bidi isolate", "bob\u2066x"],
    ["LRM", "bob\u200e"],
    ["a C1 control", "bob\u009b"],
    ["an ANSI escape", "bob\u001b[31m"],
    ["a newline", "bob\nx"],
    ["full-width letters", "Ｂｏｂ"],
    ["an accented letter", "bób"],
    ["a Tibetan letter", "བོ"],
  ])("rejects %s for everyone", (_n, h) => {
    expect(handleProblem(h, false)).not.toBeNull();
    expect(handleProblem(h, true)).not.toBeNull();
  });

  it("is lenient only about ASCII for a non-native reviewer", () => {
    expect(handleProblem("user_name.1-x", false)).toBeNull();
    expect(handleProblem("", true)).toBeNull();
    expect(handleProblem("  bob  ", false)).toBeNull();
    expect(handleProblem("a b", false)).not.toBeNull();
    expect(handleProblem("a;b", false)).not.toBeNull();
  });

  it("is checked on import, with the rejected value escaped", () => {
    const bad = JSON.stringify({
      ...JSON.parse(toJson(file([item("ཆོས")]))),
      reviewer: "bob\u202eevil\u001b[2J",
    });
    const issues = issuesOf(bad);
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(
      /^reviewer: handle contains a character that is not allowed \(\\u202E\)/,
    );
    // eslint-disable-next-line no-control-regex
    expect(issues[0]).not.toMatch(/[\u0000-\u001f\u202e]/);
    expect(issuesOf(json((o) => (o.reviewer = "some_one")))[0]).toMatch(/GitHub user name/);
    expect(issuesOf(json((o) => ((o.reviewer = "some_one"), (o.native_speaker = false))))).toEqual(
      [],
    );
  });

  it("sanitizeHandle never returns control, bidi or non-ASCII characters", () => {
    expect(sanitizeHandle("bob\u202eevil\u001b[2JＢ")).toBe("bobevil[2J");
  });
});

describe("terminal safety", () => {
  it("escapeForDisplay shows control, bidi and invisible characters as \\uXXXX", () => {
    expect(escapeForDisplay("a\u001b[2Jb")).toBe("a\\u001B[2Jb");
    expect(escapeForDisplay("x\u202ey\u0085z\u200bw\nq")).toBe("x\\u202Ey\\u0085z\\u200Bw\\u000Aq");
    expect(escapeForDisplay("plain ཆོས")).toBe("plain ཆོས");
  });

  it("escapeForDisplay truncates long values", () => {
    const out = escapeForDisplay("x".repeat(500));
    expect(out.startsWith("x".repeat(80))).toBe(true);
    expect(out.length).toBeLessThan(130);
    expect(out).toContain("420 more characters");
  });

  it("a rejected word with escape sequences is escaped and cut in the error", () => {
    const word = "\u001b[2J\u001b[31mPWNED" + "z".repeat(300);
    const issues = issuesOf(json((o) => (firstItem(o).word = word)));
    expect(issues.join("\n")).not.toContain("\u001b");
    expect(issues[0]).toContain("\\u001B[2J");
    expect(issues[0]?.length).toBeLessThan(300);
  });

  it("a rejected THL and note are escaped too", () => {
    const issues = issuesOf(
      json((o) => {
        Object.assign(firstItem(o), {
          verdict: "wrong",
          corrected: { thl: "a\u001b[2Jb", tones: ["H"] },
          note: "x\u001b[31my",
        });
      }),
    );
    expect(issues).toHaveLength(2);
    expect(issues.join("\n")).not.toContain("\u001b");
    expect(issues[1]).toMatch(/control characters/);
  });
});

describe("JSON duplicate keys", () => {
  it("finds a repeated key at any level, with its path", () => {
    expect(findDuplicateJsonKeys('{"a":1,"b":{"c":1,"c":2}}')).toEqual(['duplicate key "c" in b']);
    expect(findDuplicateJsonKeys('{"a":1,"a":2}')).toEqual(['duplicate key "a" in the top level']);
    expect(findDuplicateJsonKeys('{"items":[{"x":1},{"y":1,"y":2}]}')).toEqual([
      'duplicate key "y" in items[1]',
    ]);
  });

  it("compares keys after unescaping", () => {
    expect(findDuplicateJsonKeys('{"native":1,"\\u006eative":2}')).toHaveLength(1);
  });

  it("does not mix up keys of different objects, string values or braces inside strings", () => {
    expect(
      findDuplicateJsonKeys('{"a":{"x":1},"b":{"x":2},"c":["x","x"],"d":"{\\"x\\":1,\\"x\\":2}"}'),
    ).toEqual([]);
    expect(findDuplicateJsonKeys('{"a":"a","b":"a"}')).toEqual([]);
  });

  it("rejects an export with a second native_speaker", () => {
    const text = toJson(file([item("ཆོས")], { native_speaker: false })).replace(
      '"native_speaker": false,',
      '"native_speaker": false,\n  "native_speaker": true,',
    );
    expect(() => parseAnnotationFile(text)).toThrow(
      /duplicate key "native_speaker" in the top level/,
    );
  });

  it("accepts the exporter's own output", () => {
    expect(findDuplicateJsonKeys(toJson(file([item("ཆོས"), item("ཆུ་བོ")])))).toEqual([]);
  });
});

describe("privacy: notes, round 2", () => {
  it.each([
    ["Tibetan digits", "call ༡༣༩༠༠༡༣༨༠༠༠"],
    ["full-width digits", "call １３９００１３８０００"],
    ["Tibetan digits with spaces", "༡༣༩ ༠༠༡ ༣༨༠༠༠"],
    ["a plus and dashes", "+86-139-0013-8000"],
    ["an at word and dot word", "jane at example dot com"],
    ["bracketed at and dot", "jane (at) example (dot) com"],
    ["[at] without dot", "jane[at]example"],
    ["{at}", "jane.doe{at}example.org"],
    ["full-width @", "jane＠example.com"],
    ["no top-level domain", "jane@example"],
    ["upper case words", "Jane AT Example DOT Com"],
  ])("rejects %s", (_n, note) => {
    expect(noteProblem(note)).not.toBeNull();
  });

  it.each([
    "the vowel is long at the end of the word, and a dot is heard",
    "look at the tone: stop at the dot",
    "stop at the dot marks",
    "pronounced at home as chö",
    "༡ ༢ ༣ the first three syllables",
    "tones 1 2 3 4 5 6",
    "said at 5 pm",
    "ཆོས་ཀྱི་ཚིག is read chö kyi tsik",
    "12-34",
  ])("accepts %j", (note) => {
    expect(noteProblem(note)).toBeNull();
  });

  it("rejects control and bidi characters", () => {
    expect(noteProblem("x\u001b[2Jy")).toMatch(/control/);
    expect(noteProblem("x\u202ey")).toMatch(/control/);
    expect(noteProblem("two\nlines\tand a tab")).toBeNull();
  });
});

describe("tone count warning", () => {
  it("is null when tones and written syllables agree", () => {
    expect(toneCountWarning("ཆུ་བོ", 2)).toBeNull();
    expect(toneCountWarning("ཆོས", 1)).toBeNull();
  });

  it("describes a difference", () => {
    expect(toneCountWarning("ཆུ་བོ", 12)).toMatch(/^12 tones for 2 written syllables/);
    expect(toneCountWarning("པདྨ", 2)).toMatch(/^2 tones for 1 written syllable;/);
  });

  it("is in the report row, and the item is still accepted", () => {
    const f = file([
      item("པདྨ", { verdict: "wrong", corrected: { thl: "pema", tones: ["H", "L"] } }),
      item("ཆུ་བོ", { verdict: "wrong", corrected: { thl: "chuwo", tones: ["H", "L"] } }),
    ]);
    const { entries, report } = merge(f);
    expect(entries).toHaveLength(2);
    expect(report.issues).toEqual([]);
    expect(report.added[0]?.warning).toMatch(/2 tones for 1 written syllable/);
    expect(report.added[1]?.warning).toBeUndefined();
  });
});

describe("reviewer variety (self-declared accent)", () => {
  const f = (patch: Partial<AnnotationFile>) => file([item("ཆོས"), item("ཆུ་བོ")], patch);

  it("lists the seven ids and the two that can verify", () => {
    expect([...REVIEWER_VARIETIES]).toEqual([
      "lhasa",
      "lhasa-diaspora",
      "tsang",
      "other-u-tsang",
      "kham",
      "amdo",
      "other",
    ]);
    expect([...VERIFYING_VARIETIES]).toEqual(["lhasa", "lhasa-diaspora"]);
  });

  it("round-trips through JSON and CSV", () => {
    const g = f({ reviewer_variety: "tsang" });
    for (const back of [parseAnnotationFile(toJson(g)), parseAnnotationFile(toCsv(g))]) {
      expect(back.reviewer_variety).toBe("tsang");
    }
    expect(parseAnnotationFile(toCsv(g))).toEqual(parseAnnotationFile(toJson(g)));
    expect(toCsv(g).split("\n")[0]).toContain(
      "native_speaker: true; reviewer_variety: tsang; exported_at",
    );
    expect(toJson(g)).not.toContain("reviewer_variety_note");
    expect(toCsv(g)).not.toContain("reviewer_variety_note");
  });

  it.each(REVIEWER_VARIETIES)("accepts %s in JSON and CSV", (v) => {
    const g = f({ reviewer_variety: v });
    expect(parseAnnotationFile(toJson(g)).reviewer_variety).toBe(v);
    expect(parseAnnotationFile(toCsv(g)).reviewer_variety).toBe(v);
  });

  it("an older file without the fields still parses: not given", () => {
    const o = JSON.parse(toJson(f({}))) as Record<string, unknown>;
    delete o.reviewer_variety;
    const back = parseAnnotationFile(JSON.stringify(o));
    expect(back.reviewer_variety).toBe("");
    const csv = toCsv(f({})).replace(/ reviewer_variety: lhasa;/, "");
    expect(csv).not.toContain("reviewer_variety");
    expect(parseAnnotationFile(csv).reviewer_variety).toBe("");
  });

  it("rejects an unknown id (JSON and CSV), also with other case or spaces", () => {
    for (const bad of ["Lhasa", "lhasa ", "shigatse", "tibetan", "lhasa-diaspora2", "5"]) {
      const o = { ...JSON.parse(toJson(f({}))), reviewer_variety: bad };
      expect(() => parseAnnotationFile(JSON.stringify(o)), bad).toThrow(/reviewer_variety/);
    }
    const csv = toCsv(f({})).replace("reviewer_variety: lhasa", "reviewer_variety: Lhasa");
    expect(() => parseAnnotationFile(csv)).toThrow(/reviewer_variety must be one of/);
    const o = { ...JSON.parse(toJson(f({}))), reviewer_variety: 3 };
    expect(() => parseAnnotationFile(JSON.stringify(o))).toThrow(/reviewer_variety/);
  });

  it("rejects an export that has the removed reviewer_variety_note, with a clear message", () => {
    for (const note of ["", "grandparents spoke Shigatse", null]) {
      const o = { ...JSON.parse(toJson(f({}))), reviewer_variety_note: note };
      expect(() => parseAnnotationFile(JSON.stringify(o)), String(note)).toThrow(
        /reviewer_variety_note is no longer part of the export format/,
      );
    }
    for (const note of ["", "short"]) {
      const csv = toCsv(f({})).replace(
        "reviewer_variety: lhasa;",
        `reviewer_variety: lhasa; reviewer_variety_note: ${note};`,
      );
      expect(() => parseAnnotationFile(csv), note).toThrow(
        /reviewer_variety_note is no longer part of the export format/,
      );
    }
  });

  describe("honesty rule", () => {
    it.each(["lhasa", "lhasa-diaspora"] as const)(
      "native speaker + handle + %s: native-verified",
      (v) => {
        const { entries, report } = merge(f({ reviewer_variety: v }));
        expect(entries.map((e) => e.status)).toEqual(["native-verified", "native-verified"]);
        expect(entries[0]?.reviewer_variety).toBe(v);
        expect(report.verified).toBe(2);
        expect(report.issues).toEqual([]);
      },
    );

    it.each(["tsang", "other-u-tsang", "kham", "amdo", "other", ""] as const)(
      "native speaker + handle + variety %j: needs-native-review, variety kept",
      (v) => {
        const { entries, report } = merge(f({ reviewer_variety: v }));
        expect(entries.map((e) => e.status)).toEqual([
          "needs-native-review",
          "needs-native-review",
        ]);
        expect(report.verified).toBe(0);
        expect(report.issues).toEqual([]);
        for (const e of entries) {
          expect(e.dialect).toBe("lhasa");
          expect(e.reviewer).toBeUndefined();
          expect(e.reviewer_variety).toBe(v === "" ? undefined : v);
        }
        expect(report.warnings.join(" ")).toMatch(/nothing can be native-verified/);
      },
    );

    it("a non-native reviewer who declares lhasa is still not verified", () => {
      const { entries } = merge(f({ native_speaker: false, reviewer_variety: "lhasa" }));
      expect(entries.every((e) => e.status === "needs-native-review")).toBe(true);
    });

    it("lhasa without a handle is not verified either", () => {
      const { entries } = merge(f({ reviewer: "", reviewer_variety: "lhasa" }));
      expect(entries.every((e) => e.status === "needs-native-review")).toBe(true);
    });

    it("an Amdo native speaker never overwrites a verified entry or verifies an auto entry", () => {
      const existing = [
        entry({ id: "lhasa-000001", word: "ཆོས", status: "auto" }),
        entry({
          id: "lhasa-000002",
          word: "ཆུ་བོ",
          status: "native-verified",
          reviewer: "someone",
          reviewed_at: "2026-11-01",
          reviewer_variety: "lhasa",
        }),
      ];
      const g = file(
        [
          item("ཆོས", { verdict: "wrong", corrected: { thl: "chor", tones: ["H"] } }),
          item("ཆུ་བོ", { verdict: "wrong", corrected: { thl: "chubo", tones: ["H", "L"] } }),
        ],
        { reviewer_variety: "amdo" },
      );
      const { entries, report } = merge(g, existing);
      expect(entries[0]).toMatchObject({
        status: "needs-native-review",
        reviewer_variety: "amdo",
      });
      expect(entries[1]?.status).toBe("native-verified");
      expect(entries[1]?.reviewer_variety).toBe("lhasa");
      expect(report.conflicts).toHaveLength(1);
    });

    it("the claim warning shows the accent next to the handle", () => {
      const { report } = merge(f({ reviewer_variety: "kham" }));
      expect(report.warnings[0]).toContain("'example-reviewer' (declared accent: kham)");
    });
  });

  describe("lexicon validation", () => {
    const check = (patch: Record<string, unknown>) =>
      validateLexicon(
        "lexicon",
        [entry({ id: "lhasa-000001", word: "ཆོས", status: "needs-native-review", ...patch })],
        sourcesWithG2p,
      ).map((i) => i.message);

    it("accepts a valid variety, or none for an entry that is not native-verified", () => {
      expect(check({ reviewer_variety: "amdo" })).toEqual([]);
      expect(check({})).toEqual([]);
    });

    it("rejects an unknown variety and the removed note field", () => {
      expect(check({ reviewer_variety: "shigatse" }).join()).toMatch(/invalid reviewer_variety/);
      expect(check({ reviewer_variety_note: "short" }).join()).toMatch(
        /reviewer_variety_note was removed/,
      );
    });

    it("rejects a native-verified entry with no variety at all", () => {
      const verified = {
        source: "ct-annotation",
        status: "native-verified",
        reviewer: "x",
        reviewed_at: "2026-11-30",
      };
      expect(check(verified).join()).toMatch(/native-verified entries need a reviewer_variety of/);
      expect(check({ ...verified, reviewer_variety: "lhasa" })).toEqual([]);
    });

    it("rejects a native-verified entry of a variety that cannot verify", () => {
      const verified = {
        source: "ct-annotation",
        status: "native-verified",
        reviewer: "x",
        reviewed_at: "2026-11-30",
      };
      expect(check({ ...verified, reviewer_variety: "lhasa-diaspora" })).toEqual([]);
      expect(check({ ...verified, reviewer_variety: "kham" }).join()).toMatch(
        /native-verified entries need a reviewer_variety/,
      );
    });
  });
});

// ---------------------------------------------------------------------------------------------
// Importer nits (issues #4 to #8)
// ---------------------------------------------------------------------------------------------

const MARKS = [
  ["U+0F35", "\u0F35"],
  ["U+0F37", "\u0F37"],
  ["U+0F39", "\u0F39"],
] as const;

describe("#4: Tibetan marks U+0F35, U+0F37 and U+0F39 in words", () => {
  it.each(MARKS)("wordProblem rejects %s and names the code point", (code, mark) => {
    const problem = wordProblem(`ཆུ་བོ${mark}`) as string;
    expect(problem).toContain(code);
    expect(problem).toMatch(/not allowed in a word/);
    expect(forbiddenMarkProblem("ཆུ་བོ")).toBeNull();
  });

  it("names every mark that is present", () => {
    expect(forbiddenMarkProblem("ཆ\u0F35ུ\u0F39")).toMatch(/U\+0F35.*U\+0F39.*are not allowed/);
  });

  it.each(MARKS)(
    "an import rejects %s in word, with the item path and the code point",
    (code, mark) => {
      const issues = issuesOf(
        json((o) => {
          firstItem(o).word = `ཆུ་བོ${mark}`;
        }),
        { normalize },
      );
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatch(new RegExp(`^items\\[0\\]\\.word: .*${code.replace("+", "\\+")}`));
    },
  );

  it.each(MARKS)("validateLexicon rejects %s in a lexicon word", (code, mark) => {
    const e = entry({ id: "lhasa-000001", word: `ཆུ་བོ${mark}` });
    const issues = validateLexicon("lexicon", [e], sourcesWithG2p);
    expect(issues.some((i) => i.severity === "error" && i.message.includes(code))).toBe(true);
  });

  it.each(MARKS)("validateVariants rejects %s in variant and standard cells", (code, mark) => {
    const row = (patch: Partial<VariantRow>): VariantRow => ({
      id: "v0001",
      variant: "ཆུ་བོ",
      standard: "ཆུ་ཝོ",
      dialect: "lhasa",
      kind: "phonetic-respelling",
      gloss_en: "",
      gloss_zh: "",
      note: "",
      source: "ct-g2p",
      license: "CC-BY-SA-4.0",
      status: "auto",
      ...patch,
    });
    const run = (r: VariantRow): string[] =>
      validateVariants([r], sourcesWithG2p, { pairwise: false })
        .filter((i) => i.severity === "error")
        .map((i) => i.message);
    expect(run(row({}))).toEqual([]);
    expect(run(row({ variant: `ཆུ་བོ${mark}` })).join("|")).toContain(code);
    expect(run(row({ standard: `ཆུ་ཝོ${mark}` })).join("|")).toContain(code);
  });
});

describe("#5: formula check runs on the trimmed value", () => {
  const withNote = (note: string): string => {
    const csv = toCsv(file([item("ཆོས")]));
    return csv.replace(/,,\d{4}-\d\d-\d\dT[^\n]*\n$/, `,"${note}",2026-11-30T10:00:00.000Z\n`);
  };

  it.each([
    [' =HYPERLINK("http://x")', "="],
    ["  +1", "+"],
    ["\u00a0-1", "-"],
    ["\u200b@SUM(A1)", "@"],
    [" \t=x", "tab"],
    ["\ufeff=x", "="],
  ])("rejects the unescaped note %j", (note, start) => {
    const issues = issuesOf(withNote(note.replace(/"/g, '""')));
    expect(issues).toHaveLength(1);
    expect(issues[0]).toMatch(/column note starts with .*formula/);
    if (start === "=" || start === "+" || start === "-" || start === "@") {
      expect(issues[0]).toContain(`"${start}"`);
    }
  });

  it("rejects leading blanks in front of a trigger in every column", () => {
    const csv = toCsv(file([item("ཆོས")]));
    expect(issuesOf(csv.replace("ཆོས,", " =ཆོས,"))[0]).toMatch(/column word starts with "="/);
    expect(issuesOf(csv.replace(",right,", ", -right,"))[0]).toMatch(/column verdict starts with/);
    expect(
      issuesOf(csv.replace(",2026-11-30T10:00:00.000Z\n", ", +2026-11-30T10:00:00.000Z\n"))[0],
    ).toMatch(/column reviewed_at starts with "\+"/);
  });

  it.each([" =1+1", "  -1", "\u00a0@x", " +1", " \t=x"])(
    "escapes %j on export and restores it on import",
    (note) => {
      expect(escapeCsvField(note)).toBe(`'${note}`);
      expect(unescapeCsvField(escapeCsvField(note))).toBe(note);
      const text = toCsv(file([item("ཆོས", { note })]));
      for (const row of parseCsvRows(text.replace(/^#.*\n/, "")).slice(1)) {
        expect(row[7]).toBe(`'${note}`);
      }
      expect(parseAnnotationFile(text).items[0]?.note).toBe(note);
    },
  );

  it("does not escape ordinary text, also behind spaces", () => {
    for (const note of [" x", "a =b", " 'x", "  a-b"]) {
      expect(escapeCsvField(note)).toBe(note);
      expect(unescapeCsvField(note)).toBe(note);
    }
  });

  it("a note with leading blanks and no trigger is still accepted", () => {
    expect(parseAnnotationFile(withNote(" said fast")).items[0]?.note).toBe(" said fast");
  });
});

describe("#6: lone UTF-16 surrogates", () => {
  const LONE = "x\ud800y";
  const LOW = "x\udc00y";

  it("isWellFormed and the regex fallback agree", () => {
    for (const [text, ok] of [
      ["abc", true],
      ["ཆུ་བོ", true],
      ["\u{1F600}", true],
      ["\ud83d\ude00", true],
      [LONE, false],
      [LOW, false],
      ["\ud800", false],
      ["\ude00\ud83d", false],
    ] as const) {
      expect(isWellFormed(text), JSON.stringify(text)).toBe(ok);
      expect(loneSurrogateByRegex(text) === null, JSON.stringify(text)).toBe(ok);
    }
    expect(loneSurrogateByRegex(LONE)).toBe("U+D800");
    expect(loneSurrogateByRegex(LOW)).toBe("U+DC00");
  });

  it("the regex fallback is used when String.prototype.isWellFormed is missing", () => {
    const proto = String.prototype as unknown as { isWellFormed?: () => boolean };
    const saved = proto.isWellFormed;
    try {
      delete proto.isWellFormed;
      expect(isWellFormed(LONE)).toBe(false);
      expect(isWellFormed("\ud83d\ude00")).toBe(true);
      expect(noteProblem(LONE)).toMatch(/lone UTF-16 surrogate \(U\+D800\)/);
    } finally {
      if (saved) proto.isWellFormed = saved;
    }
  });

  it("noteProblem rejects it", () => {
    expect(noteProblem(LONE)).toMatch(/lone UTF-16 surrogate \(U\+D800\)/);
    expect(noteProblem("fine \u{1F600}")).toBeNull();
  });

  it("an import rejects it in note, reviewer, tool, word, input and thl, with the path", () => {
    const cases: [string, (o: Record<string, unknown>) => void][] = [
      ["items[0].note", (o) => (firstItem(o).note = LONE)],
      ["reviewer", (o) => (o.reviewer = LONE)],
      ["tool", (o) => (o.tool = LONE)],
      ["items[0].word", (o) => (firstItem(o).word = LONE)],
      ["items[0].input", (o) => (firstItem(o).input = LONE)],
      ["items[0].proposed.thl", (o) => ((firstItem(o).proposed as { thl: string }).thl = LONE)],
    ];
    for (const [path, patch] of cases) {
      const text = json(patch);
      // The text has the escape written out: JSON.parse turns it into a lone surrogate.
      expect(text).toContain("\\ud800");
      const issues = issuesOf(text);
      expect(
        issues.some((i) => i.startsWith(`${path}: contains a lone UTF-16 surrogate (U+D800)`)),
        `${path}: ${issues.join("; ")}`,
      ).toBe(true);
    }
  });

  it("an import reports the lone surrogate once and escaped", () => {
    const issues = issuesOf(json((o) => (firstItem(o).note = LONE)));
    expect(issues).toEqual([
      "items[0].note: contains a lone UTF-16 surrogate (U+D800), which is not valid text; remove it",
    ]);
  });

  it("accepts a note with a valid surrogate pair (an emoji)", () => {
    expect(issuesOf(json((o) => (firstItem(o).note = "fast \u{1F600}")))).toEqual([]);
  });

  it("rejects it in a key of the file", () => {
    const issues = issuesOf(json((o) => (o["bad\ud800key"] = 1)));
    expect(issues.join("; ")).toMatch(/key contains a lone UTF-16 surrogate/);
  });

  it("CSV rejects it too (notes and handle)", () => {
    const f = file([item("ཆོས", { note: LONE })]);
    expect(issuesOf(toCsv(f))[0]).toMatch(/items\[0\]\.note: contains a lone UTF-16 surrogate/);
    expect(issuesOf(toCsv(file([item("ཆོས")], { reviewer: LONE })))[0]).toMatch(/reviewer/);
  });

  it("escapeForDisplay shows a lone surrogate as \\uXXXX", () => {
    expect(escapeForDisplay(LONE)).toBe("x\\uD800y");
    expect(escapeForDisplay("\u{1F600}")).toBe("\u{1F600}");
  });

  it("validateLexicon rejects it in every text field", () => {
    const base = entry({ id: "lhasa-000001", word: "ཆོས" });
    const bad = (patch: Partial<LexiconEntry>): string[] =>
      validateLexicon("lexicon", [{ ...base, ...patch }], sourcesWithG2p)
        .filter((i) => i.severity === "error")
        .map((i) => i.message);
    expect(bad({})).toEqual([]);
    for (const field of ["note", "gloss_en", "reviewer", "word"] as const) {
      expect(bad({ [field]: LONE }).join("|"), field).toContain(
        `${field} is not well-formed UTF-16 (lone surrogate U+D800)`,
      );
    }
    expect(bad({ pronunciation: { thl: LONE, tones: ["H"] } }).join("|")).toContain(
      "pronunciation.thl is not well-formed UTF-16",
    );
    expect(bad({ note: "ok \u{1F600}" })).toEqual([]);
  });

  it("validateVariants rejects it in note and gloss_en", () => {
    const row: VariantRow = {
      id: "v0001",
      variant: "ཆུ་བོ",
      standard: "ཆུ་ཝོ",
      dialect: "lhasa",
      kind: "phonetic-respelling",
      gloss_en: "",
      gloss_zh: "",
      note: LONE,
      source: "ct-g2p",
      license: "CC-BY-SA-4.0",
      status: "auto",
    };
    const msgs = validateVariants([row], sourcesWithG2p, { pairwise: false }).map((i) => i.message);
    expect(msgs.join("|")).toContain("note is not well-formed UTF-16 (lone surrogate U+D800)");
  });
});

describe("#7: a previous note is kept when an entry is replaced", () => {
  const seed = (note: string | undefined, extra: Partial<LexiconEntry> = {}): LexiconEntry =>
    entry({
      id: "lhasa-000001",
      word: "རྡོ་རྗེ",
      source: "ct-g2p",
      status: "seed",
      ...(note === undefined ? {} : { note }),
      ...extra,
    });
  const verify = (note: string, thl = "dorje", tones: Tone[] = ["H", "L"]): AnnotationFile =>
    file([item("རྡོ་རྗེ", { note, proposed: { thl, tones } })]);

  it("a native speaker verifying a seed entry: reviewer note, then | previous: old note", () => {
    const { entries, report } = merge(verify("checked with family"), [
      seed("irregular: rules give doje"),
    ]);
    expect(entries[0]?.status).toBe("native-verified");
    expect(entries[0]?.note).toBe(
      `checked with family${PREVIOUS_NOTE_SEPARATOR}irregular: rules give doje`,
    );
    expect(entries[0]?.note).toBe("checked with family | previous: irregular: rules give doje");
    expect(report.issues).toEqual([]);
  });

  it("without a reviewer note the old note is still kept, labelled as previous", () => {
    const { entries } = merge(verify(""), [seed("irregular: rules give doje")]);
    expect(entries[0]?.note).toBe("previous: irregular: rules give doje");
  });

  it("also when the pronunciation is replaced", () => {
    const { entries, report } = merge(verify("it is dorje", "dorje", ["H", "L"]), [
      seed("irregular: rules give doje", { pronunciation: { thl: "doje", tones: ["H", "L"] } }),
    ]);
    expect(report.updated).toHaveLength(1);
    expect(entries[0]?.pronunciation.thl).toBe("dorje");
    expect(entries[0]?.note).toBe("it is dorje | previous: irregular: rules give doje");
  });

  it("keeps the gloss provenance note and puts the previous note last", () => {
    const { entries } = merge(verify("ok"), [
      seed("irregular: rules give doje", { gloss_en: "thunderbolt", source: "ct-draft" }),
    ]);
    expect(entries[0]?.note).toBe(
      "ok; gloss_en from source ct-draft | previous: irregular: rules give doje",
    );
  });

  it("keeps an existing gloss_zh when the entry is replaced, and adds none otherwise", () => {
    const withZh = merge(verify("ok"), [seed("n", { gloss_zh: "金刚杵" })]);
    expect(withZh.entries[0]?.gloss_zh).toBe("金刚杵");
    const without = merge(verify("ok"), [seed("n")]);
    expect(without.entries[0]).not.toHaveProperty("gloss_zh");
  });

  describe("gloss provenance", () => {
    const draft = (extra: Partial<LexiconEntry> = {}): LexiconEntry =>
      seed("irregular: rules give doje", {
        source: "ct-draft",
        status: "needs-native-review",
        gloss_en: "vajra",
        gloss_zh: "金刚；金刚杵",
        ...extra,
      });

    it("verifying the pronunciation leaves the gloss a draft with its own source", () => {
      const { entries, report } = merge(verify("ok"), [draft()]);
      const e = entries[0] as LexiconEntry;
      expect(e.status).toBe("native-verified");
      expect(e.source).toBe("ct-annotation");
      expect(e.gloss_en).toBe("vajra");
      expect(e.gloss_zh).toBe("金刚；金刚杵");
      expect(e.gloss_source).toBe("ct-draft");
      expect(e.gloss_license).toBe("CC-BY-SA-4.0");
      expect(e.gloss_status).toBe("needs-native-review");
      expect(report.issues).toEqual([]);
    });

    it("a non-verified annotation over an auto entry also keeps the gloss provenance", () => {
      const { entries, report } = merge(
        file([item("རྡོ་རྗེ", { proposed: { thl: "dorje", tones: ["H", "L"] } })], {
          native_speaker: false,
        }),
        [draft({ status: "auto", pronunciation: { thl: "doje", tones: ["H", "L"] } })],
      );
      const e = entries[0] as LexiconEntry;
      expect(e.status).toBe("needs-native-review");
      expect(e.gloss_source).toBe("ct-draft");
      expect(e.gloss_status).toBe("auto");
      expect(report.issues).toEqual([]);
    });

    it("an earlier gloss_* is carried over unchanged, never promoted", () => {
      const { entries } = merge(verify("ok"), [
        draft({
          gloss_source: "other",
          gloss_license: "CC-BY-SA-4.0",
          gloss_status: "needs-native-review",
        }),
      ]);
      expect(entries[0]).toMatchObject({
        gloss_source: "other",
        gloss_license: "CC-BY-SA-4.0",
        gloss_status: "needs-native-review",
      });
    });

    it("never sets gloss_status to native-verified", () => {
      // A (malformed) entry whose own status is native-verified cannot be replaced, but a
      // previous gloss_status of native-verified is never copied into a new entry.
      const { entries } = merge(verify("ok"), [draft({ gloss_status: "native-verified" })]);
      expect(entries[0]?.gloss_status).toBe("needs-native-review");
    });

    it("omits the gloss_* fields when the previous entry had no gloss, and for new entries", () => {
      const none = merge(verify("ok"), [seed("n")]).entries[0] as LexiconEntry;
      expect(none).not.toHaveProperty("gloss_source");
      expect(none).not.toHaveProperty("gloss_license");
      expect(none).not.toHaveProperty("gloss_status");
      const added = merge(verify("ok"), []).entries[0] as LexiconEntry;
      expect(added).not.toHaveProperty("gloss_status");
    });
  });

  it("a non-verified annotation that replaces an auto entry keeps its note too", () => {
    const auto = entry({
      id: "lhasa-000001",
      word: "ཆོས",
      status: "auto",
      note: "machine guess",
      pronunciation: { thl: "chos", tones: ["H"] },
    });
    const f = file(
      [item("ཆོས", { verdict: "wrong", corrected: { thl: "chö", tones: ["L"] }, note: "no" })],
      { native_speaker: false, reviewer_variety: "" },
    );
    const { entries } = merge(f, [auto]);
    expect(entries[0]?.status).toBe("needs-native-review");
    expect(entries[0]?.note).toBe("no | previous: machine guess");
  });

  it("no previous note: nothing is added; a new entry has no previous note", () => {
    expect(merge(verify("ok"), [seed(undefined)]).entries[0]?.note).toBe("ok");
    expect(merge(verify("ok")).entries[0]?.note).toBe("ok");
    expect(merge(verify("")).entries[0]?.note).toBeUndefined();
    expect(merge(verify(""), [seed(undefined)]).entries[0]?.note).toBeUndefined();
  });

  it("whitespace in the old note is normalized like any note", () => {
    const { entries } = merge(verify("ok"), [seed("  old \n note  ")]);
    expect(entries[0]?.note).toBe("ok | previous: old note");
  });

  it("a second import of the same file changes nothing (no growing chain)", () => {
    const first = merge(verify("ok"), [seed("old")]).entries;
    const second = merge(verify("ok"), first);
    expect(second.entries).toEqual(first);
    expect(second.report.unchanged).toHaveLength(1);
  });
});

describe("#8: strictness nits", () => {
  describe("handle", () => {
    it("rejects a leading @ instead of stripping it, naming the handle", () => {
      const msg = handleProblem("@bob", false) as string;
      expect(msg).toBe(
        'handle @bob must not start with "@"; write it without the "@" (the handle is published exactly as it is given)',
      );
      expect(handleProblem("@bob", true)).toBe(msg);
      expect(handleProblem("  @bob ", false)).toBe(msg);
      expect(handleProblem("@", false)).toMatch(/must not start with "@"/);
      expect(handleProblem("bob", true)).toBeNull();
    });

    it("an import rejects @bob (JSON and CSV)", () => {
      expect(issuesOf(json((o) => (o.reviewer = "@bob")))).toEqual([
        `reviewer: ${handleProblem("@bob", true)}`,
      ]);
      expect(issuesOf(toCsv(file([item("ཆོས")], { reviewer: "@bob" })))[0]).toMatch(
        /^reviewer: handle @bob must not start with "@"/,
      );
    });

    it("an import rejects spaces around the handle instead of cutting them", () => {
      for (const reviewer of [" bob", "bob ", "  bob  "]) {
        const issues = issuesOf(json((o) => (o.reviewer = reviewer)));
        expect(issues, JSON.stringify(reviewer)).toHaveLength(1);
        expect(issues[0]).toMatch(/^reviewer: handle .* must not start or end with a space/);
      }
      // The CSV comment line trims its values; the handle there is the trimmed text.
      expect(parseAnnotationFile(toCsv(file([item("ཆོས")], { reviewer: "bob" }))).reviewer).toBe(
        "bob",
      );
    });

    it("rejects a handle longer than 64 characters instead of cutting it", () => {
      const long = "a".repeat(65);
      expect(handleProblem(long, false)).toMatch(/at most 64 characters \(it has 65\)/);
      expect(handleProblem("a".repeat(64), false)).toBeNull();
      expect(issuesOf(json((o) => ((o.reviewer = long), (o.native_speaker = false))))[0]).toMatch(
        /^reviewer: handle .* must be at most 64 characters/,
      );
    });

    it("the exported handle is what handleProblem checks: trimHandle", () => {
      for (const typed of ["bob", "  bob", "bob  ", "  a-b  "]) {
        expect(handleProblem(typed, true)).toBeNull();
        expect(sanitizeHandle(trimHandle(typed))).toBe(trimHandle(typed));
      }
    });
  });

  describe("CSV native_speaker", () => {
    const csv = toCsv(file([item("ཆོས")], { native_speaker: true }));
    it("accepts exactly true and false", () => {
      expect(parseAnnotationFile(csv).native_speaker).toBe(true);
      expect(
        parseAnnotationFile(csv.replace("native_speaker: true", "native_speaker: false"))
          .native_speaker,
      ).toBe(false);
    });
    it.each(["TRUE", "True", "FALSE", "False", "yes", "1", "tru", ""])("rejects %j", (v) => {
      const issues = issuesOf(csv.replace("native_speaker: true", `native_speaker: ${v}`));
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatch(/^native_speaker must be exactly true or false \(lowercase\)/);
      if (v) expect(issues[0]).toContain(`found "${v}"`);
    });
    it("JSON still needs a boolean", () => {
      expect(issuesOf(json((o) => (o.native_speaker = "true")))[0]).toMatch(
        /^native_speaker must be exactly true or false/,
      );
    });
  });

  describe("CSV header", () => {
    const csv = toCsv(file([item("ཆོས")]));
    const header = CSV_COLUMNS.join(",");
    it("accepts the exact header", () => {
      expect(issuesOf(csv)).toEqual([]);
    });
    it.each([
      ["a space inside a name", header.replace("proposed_thl", "proposed thl")],
      ["a space around a name", header.replace("word,", "word ,")],
      ["a leading space", ` ${header}`],
      ["a changed case", header.replace("word", "Word")],
      ["all upper case", header.toUpperCase()],
      ["a renamed column", header.replace("note", "comment")],
      ["a different order", header.replace("word,input", "input,word")],
      ["an extra column", `${header},extra`],
      ["a missing column", header.replace(",reviewed_at", "")],
      ["a hyphen instead of an underscore", header.replace("proposed_thl", "proposed-thl")],
    ])("rejects %s", (_n, bad) => {
      expect(bad).not.toBe(header);
      const issues = issuesOf(csv.replace(header, bad));
      expect(issues).toHaveLength(1);
      expect(issues[0]).toMatch(/^CSV header must be exactly: word,input,/);
    });
    it("names the wrong column", () => {
      expect(
        issuesOf(csv.replace(header, header.replace("proposed_thl", "proposed thl")))[0],
      ).toContain('column 3 is "proposed thl", expected "proposed_thl"');
    });
    it("accepts a CRLF file and a BOM", () => {
      expect(issuesOf(`\ufeff${csv.replace(/\n/g, "\r\n")}`)).toEqual([]);
    });
  });

  describe("version", () => {
    it("JSON: only the integer 1, written 1", () => {
      const text = JSON.stringify({ ...JSON.parse(toJson(file([item("ཆོས")]))) }, null, 2);
      expect(issuesOf(text)).toEqual([]);
      for (const written of ["1.0", "1.00", "1e0", "10e-1", "0.1e1", "1.5", "2", '"1"', "true"]) {
        const bad = text.replace('"version": 1,', `"version": ${written},`);
        expect(bad).not.toBe(text);
        const issues = issuesOf(bad);
        expect(issues, written).toHaveLength(1);
        expect(issues[0], written).toMatch(/^version must be the integer 1/);
      }
    });
    it("JSON: a version inside an item or a note does not count", () => {
      const text = toJson(file([item("ཆོས", { note: '"version": 1.0,' })]));
      expect(issuesOf(text)).toEqual([]);
      expect(findTopLevelLiteral(text, "version")).toBe("1");
      expect(findTopLevelLiteral('{"a": {"version": 2}, "version": 1.0}', "version")).toBe("1.0");
      expect(findTopLevelLiteral('{"a": [1, 2], "b": "x"}', "version")).toBeNull();
    });
    it("validateAnnotationFile rejects strings and other numbers", () => {
      expect(issuesOf(json((o) => (o.version = "1")))[0]).toBe(
        'version must be the integer 1 (found "1")',
      );
      expect(issuesOf(json((o) => (o.version = 2)))[0]).toBe(
        "version must be the integer 1 (found 2)",
      );
      expect(issuesOf(json((o) => (o.version = undefined)))[0]).toBe(
        "version must be the integer 1",
      );
    });
    it("CSV: no version key is fine (the exporter writes none); if given it must be exactly 1", () => {
      const csv = toCsv(file([item("ཆོས")]));
      expect(issuesOf(csv)).toEqual([]);
      expect(issuesOf(csv.replace("# ", "# version: 1; "))).toEqual([]);
      for (const v of ["1.0", "01", "2", "one", "", "1 "]) {
        const issues = issuesOf(csv.replace("# ", `# version:${v === "1 " ? " 1 " : ` ${v}`}; `));
        if (v === "1 ") {
          // The comment line trims its values, like every other value.
          expect(issues).toEqual([]);
        } else {
          expect(issues, JSON.stringify(v)).toHaveLength(1);
          expect(issues[0], JSON.stringify(v)).toMatch(/^version must be the integer 1/);
        }
      }
    });
  });

  describe("timestamps in the future", () => {
    const now = new Date("2026-12-01T12:00:00Z");
    it("compares the full timestamp in UTC, with 10 minutes of clock skew", () => {
      expect(CLOCK_SKEW_MS).toBe(10 * 60 * 1000);
      expect(isoDateProblem("2026-12-01T12:00:00Z", now)).toBeNull();
      expect(isoDateProblem("2026-12-01T12:10:00Z", now)).toBeNull();
      expect(isoDateProblem("2026-12-01T12:10:01Z", now)).toBe("is in the future");
      expect(isoDateProblem("2026-12-01T23:59:59Z", now)).toBe("is in the future");
      // Same day in UTC, later time: no longer accepted.
      expect(isoDateProblem("2026-12-01T18:00:00.000Z", now)).toBe("is in the future");
    });
    it("applies the zone offset", () => {
      // 14:00+02:00 is 12:00 UTC.
      expect(isoDateProblem("2026-12-01T14:00:00+02:00", now)).toBeNull();
      expect(isoDateProblem("2026-12-01T14:11:00+02:00", now)).toBe("is in the future");
      // 07:00-05:00 is 12:00 UTC; 08:00-05:00 is 13:00 UTC.
      expect(isoDateProblem("2026-12-01T07:00:00-05:00", now)).toBeNull();
      expect(isoDateProblem("2026-12-01T08:00:00-05:00", now)).toBe("is in the future");
    });
    it("a timestamp without a zone counts as UTC, whatever the local zone is", () => {
      expect(isoDateProblem("2026-12-01T12:05", now)).toBeNull();
      expect(isoDateProblem("2026-12-01T12:30", now)).toBe("is in the future");
    });
    it("a plain date is the start of that day in UTC", () => {
      expect(isoDateProblem("2026-12-01", now)).toBeNull();
      expect(isoDateProblem("2026-12-02", now)).toBe("is in the future");
      expect(isoDateProblem("2026-12-02", new Date("2026-12-01T23:55:00Z"))).toBeNull();
    });
    it("an import rejects a future reviewed_at and exported_at, also today later", () => {
      const now2 = new Date("2026-11-30T12:00:00Z");
      const later = "2026-11-30T20:00:00.000Z";
      const rev = issuesOf(
        json((o) => (firstItem(o).reviewed_at = later)),
        { now: now2 },
      );
      expect(rev).toHaveLength(1);
      expect(rev[0]).toBe("items[0].reviewed_at: is in the future");
      const exp = issuesOf(
        json((o) => (o.exported_at = later)),
        { now: now2 },
      );
      expect(exp).toEqual(["exported_at is in the future"]);
      expect(
        issuesOf(
          json((o) => (o.exported_at = "2026-11-30T12:05:00.000Z")),
          { now: now2 },
        ),
      ).toEqual([]);
    });
  });
});

describe("CSV escaping round-trips with apostrophes and blanks", () => {
  it("escape then unescape returns the original value", () => {
    const values = [
      "' =x",
      "'​=x",
      "'' =x",
      " '=x",
      "=x",
      "'=x",
      "- list",
      "plain note",
      "'quoted",
      "it's fine",
    ];
    for (const v of values) {
      expect(unescapeCsvField(escapeCsvField(v)), JSON.stringify(v)).toBe(v);
    }
  });
});
