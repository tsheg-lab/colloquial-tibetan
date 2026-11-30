import { describe, expect, it } from "vitest";
import {
  createPronouncer,
  g2pWord,
  indexLexicon,
  pronounceText,
  segment,
  type LexiconEntry,
} from "../src/index.js";

const entry = (
  word: string,
  thl: string,
  tones: ("H" | "L")[],
  dialect = "lhasa",
): LexiconEntry => ({
  id: "x",
  word,
  dialect,
  pronunciation: { thl, tones },
  gloss_en: "",
  source: "test",
  license: "CC-BY-SA-4.0",
  status: "native-verified",
});

/** A distinct pseudo-Tibetan syllable for each n (valid roots, one vowel, one suffix). */
function syntheticWord(n: number, syllables: number): string {
  const roots = "ཀཁགཅཆཇཏཐདཔཕབམཙཚཛཞཟཤསཧ";
  const vowels = ["", "ི", "ུ", "ེ", "ོ"];
  const sufs = ["", "ག", "ང", "ན", "བ", "མ", "ར", "ལ"];
  const out: string[] = [];
  let k = n;
  for (let i = 0; i < syllables; i++) {
    const r = roots[k % roots.length] as string;
    k = Math.floor(k / roots.length) + i * 7;
    const v = vowels[k % vowels.length] as string;
    k = Math.floor(k / vowels.length);
    const s = sufs[k % sufs.length] as string;
    k = Math.floor(k / sufs.length) + 3;
    out.push(r + v + s);
  }
  return out.join("་");
}

describe("lexicon index performance", () => {
  const entries: LexiconEntry[] = [];
  const seen = new Set<string>();
  for (let n = 0; entries.length < 10_000; n++) {
    const w = syntheticWord(n, 2 + (n % 2));
    if (seen.has(w)) continue;
    seen.add(w);
    entries.push(entry(w, "x" + entries.length, n % 2 ? ["H", "L", "L"] : ["H", "L"]));
  }

  it("builds a test lexicon of 10k distinct entries", () => {
    expect(entries).toHaveLength(10_000);
  });

  it("1,000 lookups with a prebuilt index take under 500 ms", () => {
    const index = indexLexicon(entries);
    expect(index.size).toBe(10_000);
    const words = entries.filter((_, i) => i % 10 === 0).map((e) => e.word);
    const t0 = performance.now();
    let hits = 0;
    for (const w of words) if (g2pWord(w, { lexicon: index }).method === "lexicon") hits++;
    const ms = performance.now() - t0;
    expect(words).toHaveLength(1000);
    expect(hits).toBe(1000);
    expect(ms).toBeLessThan(500);
  });

  it("createPronouncer.g2p is equally fast and pronounceText reuses the index", () => {
    const p = createPronouncer({ lexicon: entries });
    const words = entries.filter((_, i) => i % 10 === 0).map((e) => e.word);
    const t0 = performance.now();
    for (const w of words) p.g2p(w);
    const text = words.slice(0, 1000).join("། ");
    const out = p.pronounceText(text);
    const ms = performance.now() - t0;
    expect(out.filter((o) => o.segment.type === "word")).toHaveLength(1000);
    expect(out.every((o) => o.segment.type !== "word" || o.g2p?.method === "lexicon")).toBe(true);
    expect(ms).toBeLessThan(500);
  });
});

describe("createPronouncer", () => {
  it("g2p and pronounceText use the lexicon", () => {
    const p = createPronouncer({ lexicon: [entry("བཀྲ་ཤིས", "tashi", ["H", "H"])] });
    expect(p.g2p("བཀྲ་ཤིས").thl).toBe("tashi");
    expect(p.g2p("ཆོས").method).toBe("rules");
    const out = p.pronounceText("བཀྲ་ཤིས་བདེ་ལེགས");
    expect(out[0]?.segment.syllables).toEqual(["བཀྲ", "ཤིས"]);
    expect(out[0]?.g2p?.thl).toBe("tashi");
  });

  it("does not copy the dictionary per call and does not change a Set it was given", () => {
    const dict = new Set(["ཆུ་བོ"]);
    const p = createPronouncer({ dict });
    expect(p.pronounceText("ཆུ་བོ")[0]?.g2p?.thl).toBe("chuwo");
    dict.add("ཁ་ལག");
    expect(p.pronounceText("ཁ་ལག")).toHaveLength(1); // the Set itself is the dictionary
    expect(dict.size).toBe(2);
  });

  it("maxSyllables defaults to max(6, longest lexicon word)", () => {
    const long = ["ཀ", "ཁ", "ག", "ང", "ཅ", "ཆ", "ཇ", "ཉ"].join("་"); // 8 syllables
    const p = createPronouncer({ lexicon: [entry(long, "kakhagangcha", Array(8).fill("H"))] });
    const out = p.pronounceText(long);
    expect(out).toHaveLength(1);
    expect(out[0]?.segment.syllables).toHaveLength(8);
    expect(out[0]?.segment.inDict).toBe(true);
    // short lexicons keep the default of 6
    const six = ["ཀ", "ཁ", "ག", "ང", "ཅ", "ཆ"].join("་");
    const q = createPronouncer({ lexicon: [entry(six, "x", Array(6).fill("H"))] });
    expect(q.pronounceText(six)).toHaveLength(1);
  });

  it("an explicit maxSyllables wins", () => {
    const p = createPronouncer({
      lexicon: [entry("བཀྲ་ཤིས", "tashi", ["H", "H"])],
      maxSyllables: 1,
    });
    expect(p.pronounceText("བཀྲ་ཤིས").every((o) => o.g2p?.method === "rules")).toBe(true);
  });

  it("filters the lexicon by dialect", () => {
    const lexicon = [entry("བཀྲ་ཤིས", "tashi", ["H", "H"], "amdo")];
    expect(createPronouncer({ lexicon }).g2p("བཀྲ་ཤིས").method).toBe("rules");
    expect(createPronouncer({ lexicon, dialect: "amdo" }).g2p("བཀྲ་ཤིས").method).toBe("lexicon");
  });

  it("segment accepts a Map index as a lookup and leaves it alone", () => {
    const index = indexLexicon([entry("བཀྲ་ཤིས", "tashi", ["H", "H"])]);
    const segs = segment("བཀྲ་ཤིས", index);
    expect(segs).toHaveLength(1);
    expect(segs[0]?.inDict).toBe(true);
    expect(index.size).toBe(1);
  });

  it("pronounceText (one-off) still works with the same options", () => {
    const out = pronounceText("ཆུ་བོ། ཁ་ལག", { dict: ["ཆུ་བོ", "ཁ་ལག"] });
    expect(out.filter((o) => o.g2p).map((o) => o.g2p?.thl)).toEqual(["chuwo", "khalak"]);
  });
});

describe("createPronouncer: maxSyllables from the dictionary", () => {
  const long = "ཀ་ཁ་ག་ང་ཅ་ཆ་ཇ་ཉ"; // 8 syllables
  const text = long + "།";

  it("finds the longest word of a Set, a Map keyed by word and a generic iterable", () => {
    const sources = {
      set: new Set([long]),
      map: new Map([[long, 1]]),
      array: [long],
      generator: (function* () {
        yield long;
      })(),
    };
    for (const [name, dict] of Object.entries(sources)) {
      const segs = createPronouncer({ dict }).pronounceText(text);
      expect(segs[0]?.segment.syllables, name).toHaveLength(8);
      expect(segs[0]?.segment.inDict, name).toBe(true);
    }
  });

  it("an explicit maxSyllables wins; a bare lookup needs it", () => {
    const lookup = { has: (w: string) => w === long };
    expect(createPronouncer({ dict: lookup }).pronounceText(text)[0]?.segment.inDict).toBe(false);
    expect(
      createPronouncer({ dict: lookup, maxSyllables: 8 }).pronounceText(text)[0]?.segment.inDict,
    ).toBe(true);
    expect(
      createPronouncer({ dict: new Set([long]), maxSyllables: 3 }).pronounceText(text)[0]?.segment
        .inDict,
    ).toBe(false);
  });
});
