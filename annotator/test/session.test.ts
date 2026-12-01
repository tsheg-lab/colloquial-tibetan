import { describe, expect, it } from "vitest";
import {
  parseAnnotationFile,
  toCsv,
  toJson,
  CONSENT_LINE,
  annotationsToLexicon,
  pronunciationProblem,
} from "@colloquial-tibetan/core";
import { sources } from "@colloquial-tibetan/core/data";
import { defaultPronouncer, normalize } from "@colloquial-tibetan/core/default";
import { proposalFor } from "../src/proposal";
import { builtinWords, wordsFromText } from "../src/words";
import {
  STORAGE_KEY,
  browserStorage,
  buildExport,
  checkCorrection,
  checkHandle,
  checkNote,
  exportProblem,
  handleAsExported,
  clearSavedSession,
  emptySession,
  exportFileName,
  loadSession,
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

  it("lowercases capitals instead of rejecting them", () => {
    const c = checkCorrection({ thl: "Chuwo", tones: ["H"], note: "" }, proposed);
    expect(c.ok).toBe(true);
    expect(c.pronunciation.thl).toBe("chuwo");
  });

  it.each(["ཆུབོ", "чуво", "-'-", "chu-wo", "chu1", "'chuwo", "chuwo'"])(
    "rejects THL %s (only lowercase Latin letters, ö, ü and inner apostrophes)",
    (thl) => {
      expect(checkCorrection({ thl, tones: ["H"], note: "" }, proposed).ok).toBe(false);
    },
  );

  it("rejects more than 12 tones", () => {
    const tones = Array(13).fill("H") as ("H" | "L")[];
    expect(checkCorrection({ thl: "chuwo", tones, note: "" }, proposed).ok).toBe(false);
  });

  it("turns typographic apostrophes into plain ones and composes ö", () => {
    const c = checkCorrection({ thl: "ka\u2019ngyur cho\u0308", tones: ["H"], note: "" }, proposed);
    expect(c.ok).toBe(true);
    expect(c.pronunciation.thl).toBe("ka'ngyurchö");
  });

  it("rejects notes with an email address or a phone number (they are published)", () => {
    for (const note of ["jane@example.com", "call +49 171 234 5678"]) {
      const c = checkCorrection({ thl: "chuwo", tones: ["H"], note }, proposed);
      expect(c.ok).toBe(false);
      expect(c.error).toMatch(/note/);
    }
    expect(checkNote("said quickly")).toBeNull();
    expect(checkNote("mail a@b.co")).toMatch(/email/);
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
    s.reviewer = "  example-reviewer ";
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
    s.variety = "lhasa";
    for (const w of s.words) review(s, w.word, w.word === "ཆུ་བོ" ? "wrong" : "right");
    const f = buildExport(s, "annotator 0.1.0", now);
    expect(parseAnnotationFile(toJson(f))).toEqual(f);
    expect(parseAnnotationFile(toCsv(f))).toEqual(f);
    const { entries, report } = annotationsToLexicon(f, [], { sources });
    expect(report.issues).toEqual([]);
    expect(entries).toHaveLength(4);
    expect(entries.every((e) => e.status === "native-verified")).toBe(true);
    expect(entries.every((e) => e.reviewer_variety === "lhasa")).toBe(true);
  });

  it("a native speaker without a declared Lhasa accent exports a file that cannot verify", () => {
    const s = sampleSession();
    s.reviewer = "example-reviewer";
    s.nativeSpeaker = true;
    review(s, "ཆོས", "right");
    for (const variety of ["", "tsang", "kham", "amdo"] as const) {
      s.variety = variety;
      const f = buildExport(s, "t", now);
      const { entries } = annotationsToLexicon(f, [], { sources });
      expect(entries[0]?.status, variety).toBe("needs-native-review");
    }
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

describe("export of the built-in list", () => {
  it("every exported word passes the strict import checks, from JSON and CSV", () => {
    const s = emptySession();
    setWords(s, builtinWords());
    for (const w of s.words) {
      const g = proposalFor(w.word);
      recordReview(s, w.word, {
        verdict: pronunciationProblem({ thl: g.thl, tones: g.tones }) ? "skip" : "right",
        proposed: { thl: g.thl, tones: g.tones },
        corrected: null,
        note: "",
      });
    }
    const f = buildExport(s, "annotator 0.1.0", new Date());
    expect(f.items.length).toBe(s.words.length);
    const opts = { normalize };
    expect(parseAnnotationFile(toJson(f), opts).items).toHaveLength(f.items.length);
    expect(parseAnnotationFile(toCsv(f), opts).items).toHaveLength(f.items.length);
  });

  it("a word typed as a variant is reviewed and exported as its standard form", () => {
    const s = emptySession();
    setWords(s, wordsFromText("ཡོ་རེ"));
    const w = s.words[0];
    expect(w).toEqual({ word: "ཡོད་རེད", input: "ཡོ་རེ" });
    const g = proposalFor((w as { word: string }).word);
    recordReview(s, "ཡོད་རེད", {
      verdict: "right",
      proposed: { thl: g.thl, tones: g.tones },
      corrected: null,
      note: "",
    });
    const f = buildExport(s, "t", new Date());
    expect(f.items[0]?.word).toBe("ཡོད་རེད");
    expect(f.items[0]?.input).toBe("ཡོ་རེ");
    expect(parseAnnotationFile(toJson(f), { normalize }).items).toHaveLength(1);
  });
});

describe("reviveSession: word keys", () => {
  it("re-keys saved words that are not in standard form and moves their reviews", () => {
    const g = proposalFor("ཡོད་རེད");
    const review = {
      verdict: "right",
      proposed: { thl: g.thl, tones: g.tones },
      corrected: null,
      note: "",
      reviewed_at: "2026-11-30T10:00:00.000Z",
    };
    const s = reviveSession({
      version: 1,
      words: [{ word: "ཡོ་རེ" }, { word: "ཆོས་།" }, { word: "hello" }, { word: "abcཆུ" }],
      reviews: { "ཡོ་རེ": review },
      index: 0,
      reviewer: "",
      nativeSpeaker: false,
    });
    expect(s?.words).toEqual([
      { word: "ཡོད་རེད", input: "ཡོ་རེ" },
      { word: "ཆོས", input: "ཆོས་།" },
    ]);
    expect(Object.keys(s?.reviews ?? {})).toEqual(["ཡོད་རེད"]);
  });
});

describe("proposalFor", () => {
  // The proposal comes from the bundled lexicon over the rules. The lexicon grows with every
  // merged contribution, so nothing here may assert an exact pronunciation of a bundled word:
  // the rules (no lexicon) are asserted directly, the proposal only structurally.
  it("returns the G2P result and caches it", () => {
    // What the pronouncer says depends on the bundled lexicon, which grows with every merged
    // contribution (a reviewer may well correct a test word), so no pronunciation is hard-coded.
    for (const word of ["བཀའ་འགྱུར", "ཆོས", "ཆུ་བོ"]) {
      const g = defaultPronouncer().g2p(word);
      expect(proposalFor(word)).toEqual(g);
      expect(proposalFor(word)).toBe(proposalFor(word));
    }
  });
});

describe("reviewer handle: shown exactly as it is exported and checked (#8)", () => {
  const withHandle = (reviewer: string, nativeSpeaker = false): Session => ({
    ...sampleSession(),
    reviewer,
    nativeSpeaker,
  });

  it("a handle with a leading @ is not exported and the error quotes the shown handle", () => {
    const s = withHandle("@bob");
    const shown = handleAsExported(s);
    expect(shown).toBe("@bob");
    const problem = checkHandle(s) as string;
    expect(problem).toContain(`handle ${shown} must not start with "@"`);
    expect(exportProblem(s)).toContain(problem);
  });

  it("the exported handle is the shown handle (spaces at the ends cut, nothing else)", () => {
    for (const typed of ["bob", "  bob", "bob  ", "  b-o_b.1 "]) {
      const s = withHandle(typed);
      expect(checkHandle(s)).toBeNull();
      expect(buildExport(s, "annotator 0.1.0").reviewer).toBe(handleAsExported(s));
      expect(handleAsExported(s)).toBe(typed.trim());
    }
  });

  it("the shown handle is the text every handle error quotes", () => {
    for (const [typed, native] of [
      ["@bob", false],
      ["@bob", true],
      ["a b", false],
      ["some_one", true],
      ["x".repeat(70), false],
      ["bob\u202eevil", false],
      ["bob\u001b[2J", true],
    ] as const) {
      const s = withHandle(typed, native);
      const problem = checkHandle(s);
      expect(problem, typed).not.toBeNull();
      const shown = handleAsExported(s);
      // Control and bidi characters are shown as \\uXXXX, the same way in both places.
      // eslint-disable-next-line no-control-regex
      expect(shown).not.toMatch(/[\u0000-\u001f\u202e]/);
      const quotes = problem?.includes(shown) || problem?.includes("(\\u");
      expect(quotes, `${typed}: ${problem}`).toBe(true);
    }
  });

  it("a long handle is rejected, not cut", () => {
    const s = withHandle("x".repeat(70));
    expect(checkHandle(s)).toMatch(/at most 64 characters/);
    expect(exportProblem(s)).not.toBeNull();
  });
});

describe("notes with lone surrogates (#6)", () => {
  it("checkNote and checkCorrection reject a lone surrogate", () => {
    expect(checkNote("x\ud800y")).toMatch(/^the note contains a lone UTF-16 surrogate \(U\+D800\)/);
    expect(checkNote("fine \u{1F600}")).toBeNull();
    const c = checkCorrection(
      { thl: "chuwo", tones: ["H"], note: "x\udc00y" },
      { thl: "a", tones: ["H"] },
    );
    expect(c.ok).toBe(false);
    expect(c.error).toMatch(/lone UTF-16 surrogate/);
  });
});

describe("reviveSession: words with the marks U+0F35, U+0F37, U+0F39 (#4)", () => {
  it("drops them, with their reviews, and keeps the plain word", () => {
    const g = proposalFor("ཆུ་བོ");
    const review = {
      verdict: "right",
      proposed: { thl: g.thl, tones: g.tones },
      corrected: null,
      note: "",
      reviewed_at: "2026-11-30T10:00:00.000Z",
    };
    const s = reviveSession({
      version: 1,
      words: [
        { word: "ཆུ་བོ\u0F37" },
        { word: "ཆུ་བོ" },
        { word: "ཆུ\u0F35་བོ" },
        { word: "ཆོས\u0F39" },
      ],
      reviews: { "ཆུ་བོ\u0F37": review, "ཆུ་བོ": review },
      index: 0,
      reviewer: "",
      nativeSpeaker: false,
    });
    expect(s?.words).toEqual([{ word: "ཆུ་བོ" }]);
    expect(Object.keys(s?.reviews ?? {})).toEqual(["ཆུ་བོ"]);
  });
});
