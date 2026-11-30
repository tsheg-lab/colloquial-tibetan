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
  formatCsvRows,
  g2pWord,
  isoDateProblem,
  nativeClaimWarning,
  noteProblem,
  parseAnnotationFile,
  parseCsv,
  parseCsvRows,
  parseTones,
  pronunciationProblem,
  sanitizeHandle,
  thlProblem,
  toCsv,
  toJson,
  unescapeCsvField,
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
    expect(sanitizeHandle("  @example-reviewer ")).toBe("example-reviewer");
    expect(sanitizeHandle("a b;c,d\n")).toBe("abcd");
    expect(sanitizeHandle("x".repeat(100))).toHaveLength(64);
    expect(sanitizeHandle("@@")).toBe("");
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
      "# license: CC-BY-SA-4.0; consent: My annotations are released under CC BY-SA 4.0.; dialect: lhasa; reviewer: example-reviewer; native_speaker: true; exported_at: 2026-11-30T10:05:00.000Z; tool: annotator 0.1.0",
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
    const g = file([item("ཆོས")], { reviewer: "user_name.1-x" });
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

  it("drops input equal to word and sanitizes the reviewer", () => {
    const f = parseAnnotationFile(
      mutate({
        reviewer: "@some one",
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
    expect(report.warnings).toContain(nativeClaimWarning("some-handle"));
    expect(nativeClaimWarning("some-handle")).toBe(
      "This file claims native-speaker review by 'some-handle'. Before committing, confirm the handle matches the GitHub author of the PR/issue.",
    );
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
