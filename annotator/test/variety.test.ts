import { describe, expect, it } from "vitest";
import {
  REVIEWER_VARIETIES,
  annotationsToLexicon,
  parseAnnotationFile,
  toCsv,
  toJson,
} from "@colloquial-tibetan/core";
import { sources } from "@colloquial-tibetan/core/data";
import { normalize } from "@colloquial-tibetan/core/default";
import {
  buildExport,
  canVerify,
  checkVarietyNote,
  emptySession,
  exportProblem,
  recordReview,
  reviveSession,
  setWords,
  type Session,
} from "../src/session";
import { proposalFor } from "../src/proposal";

const now = new Date("2026-11-30T12:00:00Z");

function reviewed(patch: Partial<Session> = {}): Session {
  const s = { ...emptySession(), reviewer: "some-handle", nativeSpeaker: true, ...patch };
  setWords(s, [{ word: "ཆོས" }, { word: "ཆུ་བོ" }]);
  for (const word of ["ཆོས", "ཆུ་བོ"]) {
    const g = proposalFor(word);
    recordReview(s, word, {
      verdict: "right",
      proposed: { thl: g.thl, tones: g.tones },
      corrected: null,
      note: "",
    });
  }
  return s;
}

describe("accent in the session", () => {
  it("starts empty and survives a save and load", () => {
    const s = emptySession();
    expect(s.variety).toBe("");
    expect(s.varietyNote).toBe("");
    const back = reviveSession(
      JSON.parse(JSON.stringify({ ...s, variety: "kham", varietyNote: "short" })),
    );
    expect(back?.variety).toBe("kham");
    expect(back?.varietyNote).toBe("short");
  });

  it("an older saved session without the fields still loads", () => {
    const old = JSON.parse(JSON.stringify(emptySession())) as Record<string, unknown>;
    delete old.variety;
    delete old.varietyNote;
    const back = reviveSession(old);
    expect(back?.variety).toBe("");
    expect(back?.varietyNote).toBe("");
  });

  it("ignores an unknown id or a wrong type in storage", () => {
    for (const bad of ["shigatse", 3, null, {}, "LHASA"]) {
      const back = reviveSession({ ...emptySession(), variety: bad, varietyNote: bad });
      expect(back?.variety).toBe("");
      // The note is free text: only a non-string is dropped.
      expect(back?.varietyNote).toBe(typeof bad === "string" ? bad : "");
    }
  });

  it("checks the note like other notes, in at most 60 characters", () => {
    expect(checkVarietyNote("")).toBeNull();
    expect(checkVarietyNote("  my grandparents' speech ")).toBeNull();
    expect(checkVarietyNote("x".repeat(61))).toMatch(/at most 60/);
    expect(checkVarietyNote("a@b.co")).toMatch(/email/);
    expect(checkVarietyNote("a;b")).toMatch(/semicolons/);
    expect(exportProblem({ ...emptySession(), varietyNote: "a@b.co" })).toMatch(/accent note/);
    expect(exportProblem({ ...emptySession(), varietyNote: "fine" })).toBeNull();
  });
});

describe("accent in the export", () => {
  it("is written to JSON and CSV and read back", () => {
    const s = reviewed({ variety: "amdo", varietyNote: " pastoral " });
    const file = buildExport(s, "annotator test", now);
    expect(file.reviewer_variety).toBe("amdo");
    expect(file.reviewer_variety_note).toBe("pastoral");
    for (const text of [toJson(file), toCsv(file)]) {
      const back = parseAnnotationFile(text, { normalize });
      expect(back.reviewer_variety).toBe("amdo");
      expect(back.reviewer_variety_note).toBe("pastoral");
    }
  });

  it("an export without an accent says so with empty fields", () => {
    const file = buildExport(reviewed(), "annotator test", now);
    expect(file.reviewer_variety).toBe("");
    expect(file.reviewer_variety_note).toBe("");
    expect(JSON.parse(toJson(file))).toMatchObject({
      reviewer_variety: "",
      reviewer_variety_note: "",
    });
  });

  it("canVerify follows the import rule for every accent", () => {
    for (const v of REVIEWER_VARIETIES) {
      const s = reviewed({ variety: v });
      const expected = v === "lhasa" || v === "lhasa-diaspora";
      expect(canVerify(s), v).toBe(expected);
      const file = buildExport(s, "annotator test", now);
      const { report } = annotationsToLexicon(file, [], { sources: [...sources] });
      expect(report.verified > 0, v).toBe(expected);
      expect(report.issues, v).toEqual([]);
    }
    expect(canVerify(reviewed({ variety: "lhasa", nativeSpeaker: false }))).toBe(false);
    expect(canVerify(reviewed({ variety: "lhasa", reviewer: "" }))).toBe(false);
    expect(canVerify(reviewed({ variety: "" }))).toBe(false);
  });
});
