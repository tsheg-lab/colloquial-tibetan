import { describe, expect, it } from "vitest";
import {
  g2pWord,
  handleProblem,
  noteProblem,
  pronunciationProblem,
  thlProblem,
  toneCountWarning,
} from "@colloquial-tibetan/core";
import { LANGS, translate, type Lang, type MessageKey, type Params } from "../src/i18n";
import { localizeProblem, localizeWarning } from "../src/problems";
import { proposalFor } from "../src/proposal";
import { checkCorrection, checkNote } from "../src/session";
import { builtinWords } from "../src/words";

const tr =
  (lang: Lang) =>
  (key: MessageKey, params?: Params): string =>
    translate(lang, key, params);

/** Latin words that may stay in a translated message (names of formats and services). */
const ALLOWED = new Set(["THL", "ASCII", "UTF", "GitHub", "CSV", "JSON"]);

/** English words left in a zh/bo message, ignoring quoted values and the given values. */
function englishLeft(text: string, values: string[] = []): string[] {
  let rest = text
    .replace(/[“"][^”"]*[”"]/g, "")
    .replace(/\([^)]*\)/g, "")
    .replace(/（[^）]*）/g, "");
  for (const v of values) rest = rest.replace(v, "");
  return (rest.match(/[A-Za-z]{3,}/g) ?? []).filter((w) => !ALLOWED.has(w));
}

const problems: string[] = [
  thlProblem("") as string,
  thlProblem("Kang yur 1") as string,
  pronunciationProblem({ thl: "kangyur", tones: [] }) as string,
  pronunciationProblem({ thl: "kangyur", tones: Array<"H">(13).fill("H") }) as string,
  pronunciationProblem({ thl: "kangyur", tones: ["X" as "H"] }) as string,
  noteProblem("a\u0001b") as string,
  noteProblem("write to me@example.com") as string,
  noteProblem("call 555 123 4567") as string,
  checkNote("write to me@example.com") as string,
  checkNote("call 555 123 4567") as string,
  handleProblem("bad‮handle") as string,
  handleProblem("some_one", true) as string,
  handleProblem("has space") as string,
  handleProblem("@bob") as string,
  handleProblem("@bob", true) as string,
  handleProblem("x".repeat(70)) as string,
  noteProblem("a\ud800b") as string,
  checkNote("a\udc00b") as string,
  checkCorrection({ thl: "", tones: ["H"], note: "" }, { thl: "a", tones: ["H"] }).error,
  checkCorrection({ thl: "chuwo", tones: [], note: "" }, { thl: "a", tones: ["H"] }).error,
  checkCorrection({ thl: "chuwo", tones: ["H"], note: "a@b.co" }, { thl: "a", tones: ["H"] }).error,
];

describe("localizeProblem", () => {
  it("every message the checks can return is recognized", () => {
    for (const p of problems) {
      expect(p, "the check returned nothing").toBeTruthy();
      const en = localizeProblem(tr("en"), p);
      // English comes out the same as the core text (apart from the wording of the prefix).
      expect(en.replace(/^the note /, ""), p).toBe(p.replace(/^the note /, ""));
      for (const lang of ["zh", "bo"] as const) {
        const out = localizeProblem(tr(lang), p);
        expect(out, `${lang}: ${p}`).not.toBe(p);
        expect(out, `${lang}: ${p}`).not.toMatch(/\{\w+\}/);
        expect(englishLeft(out, ["has space", "bob", "x".repeat(70)]), `${lang}: ${out}`).toEqual(
          [],
        );
      }
    }
  });

  it("keeps the values in the message", () => {
    expect(
      localizeProblem(
        tr("zh"),
        'THL "Kang yur" must use only lowercase Latin letters a-z, ö and ü (as one word, no spaces, digits or other scripts); an apostrophe is allowed between letters',
      ),
    ).toContain("Kang yur");
    expect(localizeProblem(tr("bo"), "at most 12 tones")).toContain("12");
    expect(localizeProblem(tr("zh"), handleProblem("some_one", true) as string)).toContain(
      "some_one",
    );
  });

  it("returns an unknown message unchanged", () => {
    expect(localizeProblem(tr("zh"), "something new")).toBe("something new");
  });
});

describe("localizeWarning", () => {
  const syllables = builtinWords().map((w) => w.word);
  const inputs = [
    ...syllables,
    "སྐད་ཆ་ བཀའ་འགྱུར",
    "ཧཱུྃ",
    "ཨོཾ་མ་ཎི་པདྨེ་ཧཱུྃ",
    "པདྨ",
    "ཀ་ཀ་ཀ",
    "གཏ་ཀཀ",
    "རྒྱ་ལེའུ",
    "ཀའམ",
    "abc",
  ];
  const warnings = [...new Set(inputs.flatMap((w) => proposalFor(w).warnings))];
  warnings.push(...g2pWord("abc").warnings);
  for (const w of ["དཀའ་འགྱུར", "བཀའ་འཆད", "རྒྱལ་ཁམས", "ཟླ་བ", "ཁ་འདོན", "སྡོང་པོ"]) {
    warnings.push(...g2pWord(w).warnings);
  }
  warnings.push(
    toneCountWarning("ཆུ་བོ", 1) as string,
    toneCountWarning("ཆོས", 2) as string,
    toneCountWarning("ཆུ་བོ", 3) as string,
    "lexicon has 1 tone(s) for 2 written syllable(s): per-syllable tones are approximate",
  );

  it("covers a good range of the warnings the G2P can give", () => {
    expect(warnings.length).toBeGreaterThan(8);
  });

  it("recognizes every warning, in every language, without English left over", () => {
    const unknown: string[] = [];
    for (const w of new Set(warnings)) {
      for (const lang of LANGS) {
        const out = localizeWarning(tr(lang), w);
        if (lang === "en") {
          if (out !== w) unknown.push(`en: ${w} -> ${out}`);
          continue;
        }
        if (out === w) unknown.push(`${lang}: ${w}`);
        expect(out, w).not.toMatch(/\{\w+\}/);
        expect(englishLeft(out), `${lang}: ${out}`).toEqual([]);
      }
    }
    expect(unknown).toEqual([]);
  });

  it("keeps the syllable a warning is about", () => {
    const out = localizeWarning(tr("zh"), "བཀའ: nonstandard spelling: analysed leniently");
    expect(out.startsWith("བཀའ: ")).toBe(true);
    expect(out).toContain("拼写");
  });

  it("translates counts in the tone-count warning, with plurals in English", () => {
    const en1 = toneCountWarning("ཆུ་བོ", 1) as string;
    expect(localizeWarning(tr("en"), en1)).toBe(en1);
    const zh = localizeWarning(tr("zh"), toneCountWarning("ཆུ་བོ", 3) as string);
    expect(zh).toContain("3 个声调");
    expect(zh).toContain("2 个书写音节");
  });
});
