import { describe, expect, it } from "vitest";
import { lexicon } from "../src/data.js";
import {
  g2pWord,
  indexLexicon,
  joinSyllables,
  normalizeUnicode,
  splitSyllables,
} from "../src/index.js";

// These tests read the real data/lexicon, which grows with every merged contribution
// (`pnpm lexicon:import`). They state what must hold for any lexicon, and check the seed
// entries (source ct-draft) only as long as nobody has replaced them: a contribution may
// legitimately add entries, verify them or replace a seed entry's pronunciation.
describe("bundled lexicon", () => {
  it("has entries, each with a known source, license, status and matching reviewer fields", () => {
    expect(lexicon.length).toBeGreaterThan(0);
    for (const e of lexicon) {
      expect(e.dialect, e.id).toBe("lhasa");
      expect(["ct-draft", "ct-annotation"], e.id).toContain(e.source);
      expect(e.license, e.id).toBe("CC-BY-SA-4.0");
      if (e.status === "native-verified") {
        // only a reviewed contribution can be native-verified
        expect(e.source, e.id).toBe("ct-annotation");
        expect(e.reviewer, e.id).toBeTruthy();
        expect(e.reviewed_at, e.id).toBeTruthy();
      } else {
        expect(e.status, e.id).toBe("needs-native-review");
        expect(e.reviewer, e.id).toBeUndefined();
      }
      // the seed entries are AI drafts: never verified, always explained
      if (e.source === "ct-draft") {
        expect(e.status, e.id).toBe("needs-native-review");
        expect(e.note, e.id).toBeTruthy();
      }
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
    const seed: [string, string][] = [
      ["རྡོ་རྗེ", "dorje"],
      ["ལྔ་བཅུ", "ngapchu"],
      ["བཞི་བཅུ", "zhipchu"],
      ["དགའ་ལྡན", "ganden"],
      ["ད་ལྟ", "danta"],
      ["པདྨ", "pema"],
      ["པདྨ་འབྱུང་གནས", "pemajungne"],
    ];
    for (const [word, thl] of seed) {
      const e = lexicon.find((x) => x.word === word);
      expect(e, word).toBeDefined();
      // a native speaker's correction may replace the draft; until then it is the draft
      if (e?.source === "ct-draft") expect(e.pronunciation.thl, word).toBe(thl);
    }
  });

  it.each(lexicon.map((e) => [e.word, e] as const))("g2pWord returns the entry for %s", (_w, e) => {
    const r = g2pWord(e.word, { lexicon });
    expect(r.method).toBe("lexicon");
    expect(r.confidence).toBe(
      e.status === "native-verified" ? "high" : e.status === "seed" ? "medium" : "low",
    );
    expect(r.status).toBe(e.status);
    expect(r.thl).toBe(e.pronunciation.thl);
    expect(r.tones).toEqual(e.pronunciation.tones);
  });
});
