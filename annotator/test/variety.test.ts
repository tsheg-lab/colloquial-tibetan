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
  emptySession,
  exportProblem,
  missingAccent,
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
    const back = reviveSession(JSON.parse(JSON.stringify({ ...s, variety: "kham" })));
    expect(back?.variety).toBe("kham");
  });

  it("an older saved session without the field still loads", () => {
    const old = JSON.parse(JSON.stringify(emptySession())) as Record<string, unknown>;
    delete old.variety;
    const back = reviveSession(old);
    expect(back?.variety).toBe("");
  });

  it("an older saved session with the removed accent note drops it", () => {
    const back = reviveSession({ ...emptySession(), variety: "amdo", varietyNote: "somewhere" });
    expect(back?.variety).toBe("amdo");
    expect(back).not.toHaveProperty("varietyNote");
    expect(JSON.stringify(back)).not.toContain("somewhere");
  });

  it("ignores an unknown id or a wrong type in storage", () => {
    for (const bad of ["shigatse", 3, null, {}, "LHASA"]) {
      const back = reviveSession({ ...emptySession(), variety: bad });
      expect(back?.variety).toBe("");
    }
  });

  it("exportProblem only concerns the handle", () => {
    expect(exportProblem(emptySession())).toBeNull();
    expect(exportProblem({ ...emptySession(), nativeSpeaker: true, reviewer: "bad_name" })).toMatch(
      /reviewer handle/,
    );
  });

  it("missingAccent: only a native speaker without an accent", () => {
    expect(missingAccent({ nativeSpeaker: true, variety: "" })).toBe(true);
    expect(missingAccent({ nativeSpeaker: true, variety: "other" })).toBe(false);
    expect(missingAccent({ nativeSpeaker: true, variety: "lhasa" })).toBe(false);
    expect(missingAccent({ nativeSpeaker: false, variety: "" })).toBe(false);
  });
});

describe("accent in the export", () => {
  it("is written to JSON and CSV and read back", () => {
    const s = reviewed({ variety: "amdo" });
    const file = buildExport(s, "annotator test", now);
    expect(file.reviewer_variety).toBe("amdo");
    expect(file).not.toHaveProperty("reviewer_variety_note");
    for (const text of [toJson(file), toCsv(file)]) {
      expect(text).not.toContain("reviewer_variety_note");
      const back = parseAnnotationFile(text, { normalize });
      expect(back.reviewer_variety).toBe("amdo");
    }
  });

  it("an export without an accent says so with empty fields", () => {
    const file = buildExport(reviewed(), "annotator test", now);
    expect(file.reviewer_variety).toBe("");
    expect(JSON.parse(toJson(file))).toMatchObject({ reviewer_variety: "" });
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
