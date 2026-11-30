import { describe, expect, it } from "vitest";
import {
  parseAnnotationFile,
  toCsv,
  toJson,
  CONSENT_LINE,
  g2pWord,
  annotationsToLexicon,
} from "@colloquial-tibetan/core";
import { sources } from "@colloquial-tibetan/core/data";
import { proposalFor } from "../src/proposal";
import {
  STORAGE_KEY,
  browserStorage,
  buildExport,
  checkCorrection,
  clearSavedSession,
  emptySession,
  exportFileName,
  loadSession,
  nextUnreviewed,
  progress,
  recordReview,
  reviveSession,
  saveSession,
  setWords,
  type Session,
  type StorageLike,
} from "../src/session";

function memoryStorage(initial: Record<string, string> = {}): StorageLike & {
  data: Record<string, string>;
} {
  const data = { ...initial };
  return {
    data,
    getItem: (k) => data[k] ?? null,
    setItem: (k, v) => {
      data[k] = v;
    },
    removeItem: (k) => {
      delete data[k];
    },
  };
}

const throwing: StorageLike = {
  getItem: () => {
    throw new Error("blocked");
  },
  setItem: () => {
    throw new Error("quota");
  },
  removeItem: () => {
    throw new Error("blocked");
  },
};

function sampleSession(): Session {
  const s = emptySession();
  setWords(s, [
    { word: "ཆོས" },
    { word: "ཆུ་བོ" },
    { word: "ཡོད་རེད", input: "ཡོ་རེ" },
    { word: "ཨ་མདོ" },
  ]);
  return s;
}

function review(
  s: Session,
  word: string,
  verdict: "right" | "wrong" | "skip",
  at = new Date(1e12),
) {
  const g = proposalFor(word);
  recordReview(
    s,
    word,
    {
      verdict,
      proposed: { thl: g.thl, tones: g.tones },
      corrected: verdict === "wrong" ? { thl: "chü", tones: ["L"] } : null,
      note: verdict === "wrong" ? " my note " : "",
    },
    at,
  );
}

describe("autosave", () => {
  it("round-trips a session through storage", () => {
    const s = sampleSession();
    s.reviewer = "example-reviewer";
    s.nativeSpeaker = true;
    s.index = 2;
    review(s, "ཆོས", "right");
    review(s, "ཆུ་བོ", "wrong");
    const st = memoryStorage();
    expect(saveSession(st, s)).toBe(true);
    expect(st.data[STORAGE_KEY]).toBeDefined();
    expect(loadSession(st)).toEqual(s);
  });

  it("works without storage or with throwing storage", () => {
    const s = sampleSession();
    expect(saveSession(null, s)).toBe(false);
    expect(saveSession(throwing, s)).toBe(false);
    expect(loadSession(null)).toBeNull();
    expect(loadSession(throwing)).toBeNull();
    expect(() => clearSavedSession(throwing)).not.toThrow();
    expect(() => clearSavedSession(null)).not.toThrow();
  });

  it("clearSavedSession removes the saved data", () => {
    const st = memoryStorage();
    saveSession(st, sampleSession());
    clearSavedSession(st);
    expect(loadSession(st)).toBeNull();
  });

  it("ignores corrupt or foreign data", () => {
    expect(loadSession(memoryStorage({ [STORAGE_KEY]: "not json" }))).toBeNull();
    expect(loadSession(memoryStorage({ [STORAGE_KEY]: "[]" }))).toBeNull();
    expect(loadSession(memoryStorage({ [STORAGE_KEY]: '{"version":99,"words":[]}' }))).toBeNull();
  });

  it("reviveSession cleans bad entries and clamps the index", () => {
    const s = reviveSession({
      version: 1,
      words: [{ word: "ཆོས" }, { word: "ཆོས" }, { word: "" }, 5, { word: "ཆུ་བོ", input: 3 }],
      reviews: {
        ཆོས: {
          verdict: "right",
          proposed: { thl: "chö", tones: ["H"] },
          note: 3,
          reviewed_at: "2026-01-01T00:00:00Z",
        },
        "ཆུ་བོ": { verdict: "maybe", proposed: { thl: "x", tones: [] } },
        unknown: { verdict: "right", proposed: { thl: "x", tones: ["H"] } },
      },
      index: 99,
      reviewer: 5,
      nativeSpeaker: "yes",
    });
    expect(s?.words).toEqual([{ word: "ཆོས" }, { word: "ཆུ་བོ" }]);
    expect(Object.keys(s?.reviews ?? {})).toEqual(["ཆོས"]);
    expect(s?.reviews["ཆོས"]?.note).toBe("");
    expect(s?.index).toBe(1);
    expect(s?.reviewer).toBe("");
    expect(s?.nativeSpeaker).toBe(false);
  });

  it("browserStorage is null where there is no window", () => {
    expect(browserStorage()).toBeNull();
  });
});

describe("progress and navigation", () => {
  it("counts right, wrong and skipped", () => {
    const s = sampleSession();
    expect(progress(s)).toEqual({ total: 4, right: 0, wrong: 0, skipped: 0, reviewed: 0 });
    review(s, "ཆོས", "right");
    review(s, "ཆུ་བོ", "wrong");
    review(s, "ཨ་མདོ", "skip");
    expect(progress(s)).toEqual({ total: 4, right: 1, wrong: 1, skipped: 1, reviewed: 2 });
  });

  it("re-reviewing a word replaces the verdict", () => {
    const s = sampleSession();
    review(s, "ཆོས", "right");
    review(s, "ཆོས", "skip");
    expect(progress(s).right).toBe(0);
    expect(progress(s).skipped).toBe(1);
  });

  it("nextUnreviewed wraps and returns -1 when done", () => {
    const s = sampleSession();
    review(s, "ཆུ་བོ", "right");
    expect(nextUnreviewed(s, 0)).toBe(2);
    review(s, "ཡོད་རེད", "right");
    expect(nextUnreviewed(s, 2)).toBe(3);
    review(s, "ཨ་མདོ", "skip");
    expect(nextUnreviewed(s, 3)).toBe(0);
    review(s, "ཆོས", "right");
    expect(nextUnreviewed(s, 0)).toBe(-1);
  });

  it("setWords clamps the index", () => {
    const s = sampleSession();
    s.index = 3;
    setWords(s, [{ word: "ཆོས" }]);
    expect(s.index).toBe(0);
  });
});

describe("checkCorrection", () => {
  const proposed = { thl: "chuwo", tones: ["H", "L"] as ("H" | "L")[] };

  it("accepts a valid correction and strips spaces", () => {
    const c = checkCorrection({ thl: " chu wo ", tones: ["L", "L"], note: "" }, proposed);
    expect(c.ok).toBe(true);
    expect(c.pronunciation).toEqual({ thl: "chuwo", tones: ["L", "L"] });
    expect(c.sameAsProposal).toBe(false);
  });

  it("detects a correction equal to the proposal", () => {
    expect(
      checkCorrection({ thl: "chuwo", tones: ["H", "L"], note: "" }, proposed).sameAsProposal,
    ).toBe(true);
  });

  it("rejects empty THL, digits, question marks and zero tones", () => {
    for (const thl of ["", "  ", "ch1", "ch?"]) {
      expect(checkCorrection({ thl, tones: ["H"], note: "" }, proposed).ok).toBe(false);
    }
    const c = checkCorrection({ thl: "chuwo", tones: [], note: "" }, proposed);
    expect(c.ok).toBe(false);
    expect(c.error).toMatch(/tones/);
  });

  it("accepts THL diacritics and apostrophes", () => {
    expect(checkCorrection({ thl: "gendün", tones: ["H"], note: "" }, proposed).ok).toBe(true);
    expect(checkCorrection({ thl: "ka'ngyur", tones: ["H"], note: "" }, proposed).ok).toBe(true);
  });
});

describe("buildExport", () => {
  const now = new Date("2026-11-30T12:00:00.000Z");

  it("exports reviewed words in list order, with the documented fields", () => {
    const s = sampleSession();
    s.reviewer = "@example-reviewer";
    s.nativeSpeaker = false;
    review(s, "ཨ་མདོ", "skip");
    review(s, "ཆོས", "right");
    review(s, "ཡོད་རེད", "wrong");
    const f = buildExport(s, "annotator 0.1.0", now);
    expect(f.format).toBe("colloquial-tibetan-annotations");
    expect(f.version).toBe(1);
    expect(f.license).toBe("CC-BY-SA-4.0");
    expect(f.consent).toBe(CONSENT_LINE);
    expect(f.dialect).toBe("lhasa");
    expect(f.reviewer).toBe("example-reviewer");
    expect(f.native_speaker).toBe(false);
    expect(f.exported_at).toBe("2026-11-30T12:00:00.000Z");
    expect(f.tool).toBe("annotator 0.1.0");
    expect(f.items.map((i) => i.word)).toEqual(["ཆོས", "ཡོད་རེད", "ཨ་མདོ"]);
    const wrong = f.items[1];
    expect(wrong?.input).toBe("ཡོ་རེ");
    expect(wrong?.verdict).toBe("wrong");
    expect(wrong?.corrected).toEqual({ thl: "chü", tones: ["L"] });
    expect(wrong?.note).toBe("my note");
    expect(f.items[0]?.input).toBeUndefined();
    expect(f.items[0]?.corrected).toBeNull();
    expect(f.items[2]?.verdict).toBe("skip");
  });

  it("does not export words that were not reviewed", () => {
    expect(buildExport(sampleSession(), "t", now).items).toEqual([]);
  });

  it("is a valid file that parses from JSON and CSV and merges as expected", () => {
    const s = sampleSession();
    s.reviewer = "example-reviewer";
    s.nativeSpeaker = true;
    for (const w of s.words) review(s, w.word, w.word === "ཆུ་བོ" ? "wrong" : "right");
    const f = buildExport(s, "annotator 0.1.0", now);
    expect(parseAnnotationFile(toJson(f))).toEqual(f);
    expect(parseAnnotationFile(toCsv(f))).toEqual(f);
    const { entries, report } = annotationsToLexicon(f, [], { sources });
    expect(report.issues).toEqual([]);
    expect(entries).toHaveLength(4);
    expect(entries.every((e) => e.status === "native-verified")).toBe(true);
  });

  it("a native speaker without a handle exports a file that cannot verify anything", () => {
    const s = sampleSession();
    s.nativeSpeaker = true;
    s.reviewer = "  ";
    review(s, "ཆོས", "right");
    const f = buildExport(s, "t", now);
    expect(f.reviewer).toBe("");
    const { entries } = annotationsToLexicon(f, [], { sources });
    expect(entries[0]?.status).toBe("needs-native-review");
  });

  it("a wrong verdict without a correction exports corrected: null", () => {
    const s = sampleSession();
    const g = proposalFor("ཆོས");
    recordReview(s, "ཆོས", {
      verdict: "wrong",
      proposed: { thl: g.thl, tones: g.tones },
      corrected: null,
      note: "",
    });
    expect(buildExport(s, "t", now).items[0]?.corrected).toBeNull();
  });

  it("file names carry the date", () => {
    expect(exportFileName("json", now)).toBe("colloquial-tibetan-annotations-2026-11-30.json");
    expect(exportFileName("csv", now)).toBe("colloquial-tibetan-annotations-2026-11-30.csv");
  });
});

describe("proposalFor", () => {
  it("returns the G2P result and caches it", () => {
    expect(proposalFor("བཀའ་འགྱུར").thl).toBe("kangyur");
    expect(proposalFor("བཀའ་འགྱུར")).toBe(proposalFor("བཀའ་འགྱུར"));
    expect(proposalFor("ཆོས").thl).toBe(g2pWord("ཆོས").thl);
  });
});
