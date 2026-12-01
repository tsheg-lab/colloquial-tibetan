import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  annotationsToLexicon,
  g2pWord,
  parseAnnotationFile,
  toCsv,
  toneCountWarning,
  toJson,
  type AnnotationFile,
} from "@colloquial-tibetan/core";
import { sources } from "@colloquial-tibetan/core/data";
import { defaultPronouncer, normalize } from "@colloquial-tibetan/core/default";
import { proposalToneWarning } from "../src/proposal";
import {
  buildExport,
  checkCorrection,
  checkHandle,
  emptySession,
  exportProblem,
  recordReview,
  setWords,
  type Session,
} from "../src/session";

const here = dirname(fileURLToPath(import.meta.url));
const now = new Date("2026-11-30T12:00:00Z");

/** A session with these words, like the Words screen makes it from pasted text. */
function sessionOf(...words: string[]): Session {
  const s = emptySession();
  setWords(
    s,
    words.map((word) => ({ word })),
  );
  return s;
}

/**
 * The G2P without the bundled lexicon: what the annotator proposes for a word nobody has reviewed
 * yet. (The bundled lexicon grows with every merged contribution, and these tests must not
 * depend on what is in it.)
 */
const proposalFor = (word: string) => g2pWord(word);

function review(
  s: Session,
  word: string,
  verdict: "right" | "wrong" | "skip",
  corrected: { thl: string; tones: ("H" | "L")[] } | null = null,
): void {
  const g = proposalFor(word);
  recordReview(
    s,
    word,
    { verdict, proposed: { thl: g.thl, tones: g.tones }, corrected, note: "" },
    now,
  );
}

describe("pasted mantra with a syllable the G2P cannot analyse", () => {
  it("the rules have no reading for པདྨེ", () => {
    expect(proposalFor("པདྨེ").thl).toBe("");
    expect(proposalFor("ཨོཾ").thl).not.toBe("");
  });

  it("the tone warning compares the proposal's tones with the written syllables", () => {
    // Independent of the lexicon: the check itself, and its use on whatever is proposed.
    expect(toneCountWarning("ཆུ་བོ", 2)).toBeNull();
    expect(toneCountWarning("ཆུ་བོ", 3)).toMatch(/3 tones for 2 written syllables/);
    for (const word of ["ཆུ་བོ", "ཆོས", "པདྨ"]) {
      expect(proposalToneWarning(word)).toBe(
        toneCountWarning(word, defaultPronouncer().g2p(word).tones.length),
      );
    }
  });

  const variants: [string, "skip" | "wrong-corrected" | "wrong-bare"][] = [
    ["skipped", "skip"],
    ["wrong with a correction", "wrong-corrected"],
    ["wrong without a correction", "wrong-bare"],
  ];

  it.each(variants)("export and import work when པདྨེ is %s", (_name, how) => {
    const s = sessionOf("ཨོཾ", "པདྨེ", "ཧཱུྃ");
    review(s, "ཨོཾ", "right");
    if (how === "skip") review(s, "པདྨེ", "skip");
    else if (how === "wrong-corrected") {
      review(s, "པདྨེ", "wrong", { thl: "pema", tones: ["H", "L"] });
    } else review(s, "པདྨེ", "wrong");
    review(s, "ཧཱུྃ", "right");
    s.reviewer = "example-reviewer";
    const file = buildExport(s, "annotator test", now);
    expect(file.items[1]?.proposed.thl).toBe("");
    for (const [kind, out] of [
      ["json", toJson(file)],
      ["csv", toCsv(file)],
    ] as const) {
      const back: AnnotationFile = parseAnnotationFile(out, { normalize });
      expect(back.items, kind).toHaveLength(3);
      const { entries, report } = annotationsToLexicon(back, [], { sources });
      expect(report.issues).toEqual([]);
      const words = entries.map((e) => e.word);
      expect(words.includes("པདྨེ")).toBe(how === "wrong-corrected");
      expect(words).toContain("ཨོཾ");
    }
  });
});

describe("checkCorrection", () => {
  it("lowercases THL and removes spaces", () => {
    const c = checkCorrection(
      { thl: "Kang Yur", tones: ["H", "L"], note: "" },
      { thl: "x", tones: ["H"] },
      "བཀའ་འགྱུར",
    );
    expect(c.ok).toBe(true);
    expect(c.pronunciation.thl).toBe("kangyur");
    expect(c.warning).toBeNull();
  });

  it("warns, but does not reject, when the tone count differs from the written syllables", () => {
    const c = checkCorrection(
      { thl: "pema", tones: ["H", "L"], note: "" },
      { thl: "", tones: ["L"] },
      "པདྨ",
    );
    expect(c.ok).toBe(true);
    expect(c.warning).toMatch(/2 tones for 1 written syllable/);
    const d = checkCorrection(
      { thl: "chuwo", tones: ["H", "L"], note: "" },
      { thl: "", tones: ["L"] },
      "ཆུ་བོ",
    );
    expect(d.warning).toBeNull();
  });

  it("rejects a note with a disguised email address or Tibetan-digit phone number", () => {
    for (const note of ["jane at example dot com", "jane[at]example.com", "༡༣༩༠༠༡༣༨༠༠༠"]) {
      expect(checkCorrection({ thl: "chö", tones: ["L"], note }, { thl: "", tones: [] }).ok).toBe(
        false,
      );
    }
  });
});

describe("reviewer handle", () => {
  const s = (reviewer: string, nativeSpeaker: boolean) => ({ reviewer, nativeSpeaker });

  it("follows the GitHub username rules for a native speaker", () => {
    expect(checkHandle(s("octocat", true))).toBeNull();
    expect(checkHandle(s("some_one", true))).toMatch(/GitHub user name/);
    expect(checkHandle(s("some_one", false))).toBeNull();
  });

  it("rejects control, bidi and non-ASCII characters for everyone", () => {
    for (const h of ["bob\u202eevil", "Ｂｏｂ", "bob\u001b[2J", "bób"]) {
      expect(checkHandle(s(h, false))).not.toBeNull();
    }
  });

  it("blocks the export until the handle is fixed", () => {
    const sess = sessionOf("ཆོས");
    sess.reviewer = "bob\u202eevil";
    expect(exportProblem(sess)).toMatch(/reviewer handle/);
    sess.reviewer = "bob";
    expect(exportProblem(sess)).toBeNull();
  });
});

describe("notes are rendered as text", () => {
  // The page builds all its DOM with createElement/append (text nodes); a note, a word or any
  // other value from the data or the user must never reach an HTML parser.
  const forbidden =
    /\b(?:innerHTML|outerHTML|insertAdjacentHTML|document\.write|createContextualFragment|srcdoc)\b|dangerouslySetInnerHTML|DOMParser|\.setHTML\(/;

  it("no source file uses innerHTML or another HTML sink", () => {
    const dir = join(here, "../src");
    const files = readdirSync(dir).filter((f) => f.endsWith(".ts"));
    expect(files.length).toBeGreaterThan(3);
    for (const f of files) {
      expect(readFileSync(join(dir, f), "utf8"), f).not.toMatch(forbidden);
    }
  });

  it("the stored note stays a plain string", () => {
    const sess = sessionOf("ཆོས");
    recordReview(
      sess,
      "ཆོས",
      {
        verdict: "wrong",
        proposed: { thl: "chö", tones: ["L"] },
        corrected: { thl: "chö", tones: ["L"] },
        note: "<img src=x onerror=alert(1)>",
      },
      now,
    );
    expect(sess.reviews["ཆོས"]?.note).toBe("<img src=x onerror=alert(1)>");
  });
});
