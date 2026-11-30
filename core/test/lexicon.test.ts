import { describe, expect, it } from "vitest";
import { lexicon } from "../src/data.js";
import {
  g2pWord,
  indexLexicon,
  joinSyllables,
  normalizeUnicode,
  splitSyllables,
} from "../src/index.js";

describe("bundled seed lexicon", () => {
  it("has entries, all drafted by the project and needing native review", () => {
    expect(lexicon.length).toBeGreaterThan(0);
    for (const e of lexicon) {
      expect(e.dialect, e.id).toBe("lhasa");
      expect(e.source, e.id).toBe("ct-draft");
      expect(e.license, e.id).toBe("CC-BY-SA-4.0");
      expect(e.status, e.id).toBe("needs-native-review");
      expect(e.reviewer, e.id).toBeUndefined();
      expect(e.note, e.id).toBeTruthy();
    }
  });

  it("has well-formed, strictly increasing ids (gaps allowed) and no duplicate words", () => {
    const nums = lexicon.map((e) => {
      expect(e.id).toMatch(/^lhasa-\d{6}$/);
      return Number(e.id.slice(6));
    });
    nums.forEach((n, i) => i > 0 && expect(n).toBeGreaterThan(nums[i - 1]!));
    const keys = lexicon.map((e) => joinSyllables(splitSyllables(normalizeUnicode(e.word))));
    expect(new Set(keys).size).toBe(keys.length);
    expect(indexLexicon(lexicon).size).toBe(lexicon.length);
  });

  it("contains the words the rules cannot get", () => {
    const thl = (w: string): string | undefined =>
      lexicon.find((e) => e.word === w)?.pronunciation.thl;
    expect(thl("རྡོ་རྗེ")).toBe("dorje");
    expect(thl("ལྔ་བཅུ")).toBe("ngapchu");
    expect(thl("བཞི་བཅུ")).toBe("zhipchu");
    expect(thl("དགའ་ལྡན")).toBe("ganden");
    expect(thl("ད་ལྟ")).toBe("danta");
    expect(thl("པདྨ")).toBe("pema");
    expect(thl("པདྨ་འབྱུང་གནས")).toBe("pemajungne");
  });

  it.each(lexicon.map((e) => [e.word, e] as const))("g2pWord returns the entry for %s", (_w, e) => {
    const r = g2pWord(e.word, { lexicon });
    expect(r.method).toBe("lexicon");
    expect(r.confidence).toBe("low");
    expect(r.status).toBe("needs-native-review");
    expect(r.thl).toBe(e.pronunciation.thl);
    expect(r.tones).toEqual(e.pronunciation.tones);
  });
});
