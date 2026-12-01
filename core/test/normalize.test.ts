import { describe, expect, it } from "vitest";
import {
  MAX_PASSES,
  appliedRows,
  createNormalizer,
  findChains,
  normalizeUnicode as nu,
  rowFlags,
  type VariantRow,
} from "../src/index.js";

describe("normalizeUnicode: NFC and deprecated characters", () => {
  it("reorders decomposed vowel signs into canonical order", () => {
    // U+0F74 (ccc 132) before U+0F7A (ccc 130) is reordered by NFC.
    expect(nu("ཀ\u0F74\u0F7A")).toBe("ཀ\u0F7A\u0F74");
  });

  it("lists exactly the Tibetan characters that NFC decomposes", () => {
    const changed: string[] = [];
    for (let c = 0x0f00; c <= 0x0fff; c++) {
      const ch = String.fromCodePoint(c);
      if (ch.normalize("NFC") !== ch) changed.push(c.toString(16).toUpperCase().padStart(4, "0"));
    }
    expect(changed).toEqual(
      "0F43 0F4D 0F52 0F57 0F5C 0F69 0F73 0F75 0F76 0F78 0F81 0F93 0F9D 0FA2 0FA7 0FAC 0FB9".split(
        " ",
      ),
    );
  });

  it("decomposes composition exclusions (U+0F43, U+0F73, U+0F75, U+0F81)", () => {
    expect(nu("\u0F43")).toBe("ག\u0FB7");
    expect(nu("ཀ\u0F73")).toBe("ཀ\u0F71\u0F72");
    expect(nu("ཀ\u0F75")).toBe("ཀ\u0F71\u0F74");
    expect(nu("ཀ\u0F81")).toBe("ཀ\u0F71\u0F80");
  });

  it("maps deprecated U+0F77 and U+0F79 to canonical sequences", () => {
    expect(nu("\u0F77")).toBe("\u0FB2\u0F71\u0F80");
    expect(nu("\u0F79")).toBe("\u0FB3\u0F71\u0F80");
  });

  it("applies NFC to non-Tibetan text too", () => {
    expect(nu("é")).toBe("é");
  });
});

describe("normalizeUnicode: zero-width characters", () => {
  it("removes ZWSP, BOM and word joiner next to Tibetan", () => {
    expect(nu("\uFEFFཀ\u200B་ཁ\u2060")).toBe("ཀ་ཁ");
    expect(nu("ཀ་\u200Bཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ\u2060ཁ")).toBe("ཀཁ");
    expect(nu("abc\u200Bཀ")).toBe("abcཀ");
    expect(nu("ཀ\u200Babc")).toBe("ཀabc");
  });

  it("turns a ZWSP between two syllables without tsheg into a tsheg", () => {
    expect(nu("ཀ\u200Bཁ")).toBe("ཀ་ཁ");
    expect(nu("ཁོང\u200Bཡོད\u200Bརེད")).toBe("ཁོང་ཡོད་རེད");
    expect(nu("ཀ\u200B\u200Dཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ\u200Bཁ།")).toBe("ཀ་ཁ།");
  });

  it("does not turn a ZWSP into a tsheg inside a syllable or next to punctuation", () => {
    expect(nu("ཀ\u200B\u0F72")).toBe("ཀ\u0F72");
    expect(nu("ཀ\u200B།")).toBe("ཀ།");
    expect(nu("ཀ\u200B ཁ")).toBe("ཀ ཁ");
  });

  it("leaves ZWSP and BOM alone when no Tibetan is adjacent (Thai, Khmer, Latin)", () => {
    const thai = "สวัสดี\u200Bครับ";
    expect(nu(thai)).toBe(thai);
    const khmer = "សួស្តី\u200Bអ្នក";
    expect(nu(khmer)).toBe(khmer);
    expect(nu("a\u200Bb\u2060c")).toBe("a\u200Bb\u2060c");
    expect(nu("\uFEFFabc")).toBe("\uFEFFabc");
    expect(nu("ཀ་ཁ། สวัสดี\u200Bครับ")).toBe("ཀ་ཁ། สวัสดี\u200Bครับ");
  });

  it("removes ZWJ/ZWNJ next to Tibetan but keeps them elsewhere", () => {
    expect(nu("ཀ\u200Dཁ\u200C")).toBe("ཀཁ");
    expect(nu("\u200D\u200Cཀ")).toBe("ཀ");
    const emoji = "👨\u200D👩";
    expect(nu(emoji)).toBe(emoji);
    expect(nu("a\u200Cb")).toBe("a\u200Cb");
  });

  it("keeps a ZWJ between Tibetan and an emoji", () => {
    expect(nu("ཀ\u200D👩")).toBe("ཀ\u200D👩");
    expect(nu("👩\u200Dཀ")).toBe("👩\u200Dཀ");
  });

  it("leaves a ZWSP between two Tibetan digits alone (it separates two numbers)", () => {
    for (const x of [
      "༡\u200B༢",
      "༠\u200B༣",
      "༡\u200B\u200B༢",
      "༡\u200B\u200D༢",
      "༡༢\u200B༣༤",
      "ཀ་༡\u200B༢།",
    ]) {
      expect(nu(x), JSON.stringify(x)).toBe(x);
      expect(nu(nu(x))).toBe(nu(x));
    }
  });

  it("still removes zero-width characters between a digit and anything else", () => {
    expect(nu("༡\u200Bཀ")).toBe("༡ཀ");
    expect(nu("ཀ\u200B༡")).toBe("ཀ༡");
    expect(nu("༡\u200Ba")).toBe("༡a");
    // Only a ZWSP separates numbers; a BOM or word joiner does not.
    expect(nu("༡\uFEFF༢")).toBe("༡༢");
    expect(nu("༡\u2060༢")).toBe("༡༢");
    expect(nu("༡\u200D༢")).toBe("༡༢");
  });
});

describe("normalizeUnicode: tsheg", () => {
  it("maps non-breaking tsheg to tsheg", () => {
    expect(nu("ཀ\u0F0Cཁ")).toBe("ཀ་ཁ");
  });

  it("collapses runs of tshegs", () => {
    expect(nu("ཀ་་ཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ་\u0F0C་ཁ")).toBe("ཀ་ཁ");
  });

  it("removes blanks before a tsheg", () => {
    expect(nu("ཀ ་ཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ ་ ་ཁ")).toBe("ཀ་ཁ");
  });

  it("keeps a space after a tsheg as a phrase boundary (one space)", () => {
    expect(nu("ཀ་ ཁ")).toBe("ཀ་ ཁ");
    expect(nu("ཀ ་ ཁ")).toBe("ཀ་ ཁ");
    expect(nu("ཀ་  \t ཁ་ ག")).toBe("ཀ་ ཁ་ ག");
    expect(nu("ཡ་ ཚན་རིག")).toBe("ཡ་ ཚན་རིག");
  });

  it("keeps spaces without a tsheg", () => {
    expect(nu("ཀ ཁ")).toBe("ཀ ཁ");
  });

  it("keeps a trailing tsheg", () => {
    expect(nu("ཀ་ཁ་")).toBe("ཀ་ཁ་");
  });
});

describe("normalizeUnicode: shad", () => {
  it("removes the tsheg before shad", () => {
    expect(nu("ཀ་།")).toBe("ཀ།");
    expect(nu("ཁོ་ཡོད་རེད་།")).toBe("ཁོ་ཡོད་རེད།");
    expect(nu("ཀ་་།")).toBe("ཀ།");
  });

  it("keeps or inserts the tsheg after nga", () => {
    expect(nu("ང།")).toBe("ང་།");
    expect(nu("ང་།")).toBe("ང་།");
    expect(nu("ཁོང།")).toBe("ཁོང་།");
    expect(nu("ཁོང་།")).toBe("ཁོང་།");
    expect(nu("ང ། ཀ")).toBe("ང་། ཀ");
  });

  it("does not treat other finals ending in a nga-like letter as nga", () => {
    // ངས ends in ས: the tsheg goes.
    expect(nu("ངས་།")).toBe("ངས།");
  });

  it("removes space before shad but keeps one after", () => {
    expect(nu("ཀ ། ཁ")).toBe("ཀ། ཁ");
    expect(nu("ཀ་ །  ཁ")).toBe("ཀ། ཁ");
  });

  it("applies the shad rules to U+0F0E (༎) and U+0F11 (༑) too", () => {
    expect(nu("ཀ་༎")).toBe("ཀ༎");
    expect(nu("ཀ ༎ ཁ")).toBe("ཀ༎ ཁ");
    expect(nu("ང༎")).toBe("ང་༎");
    expect(nu("ང་༎")).toBe("ང་༎");
    expect(nu("ཀ་༑")).toBe("ཀ༑");
    expect(nu("ཁོང༑")).toBe("ཁོང་༑");
    expect(nu("ཀ\u00A0༎")).toBe("ཀ༎");
  });

  it("leaves double shad and ornaments alone", () => {
    expect(nu("༄༅། །ཀ་ཁ།།")).toBe("༄༅། །ཀ་ཁ།།");
    expect(nu("ཀ་།།")).toBe("ཀ།།");
    expect(nu("ང།།")).toBe("ང་།།");
  });
});

describe("normalizeUnicode: whitespace", () => {
  it("collapses runs of blanks next to Tibetan to one space, without trimming", () => {
    expect(nu("  ཀ ཁ   ག \t ")).toBe(" ཀ ཁ ག ");
    expect(nu("ཀ\t\tཁ")).toBe("ཀ ཁ");
    expect(nu("ཀ\n  ཁ")).toBe("ཀ\n ཁ");
  });

  it("keeps newlines and line endings", () => {
    expect(nu("ཀ ཁ \r\nག")).toBe("ཀ ཁ \r\nག");
    expect(nu("ཀ\n")).toBe("ཀ\n");
  });

  it("removes a non-breaking space before a tsheg or a shad", () => {
    expect(nu("ཀ\u00A0་ཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ་\u00A0\u00A0་ཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ་\u00A0ཁ")).toBe("ཀ་ ཁ");
    expect(nu("ཁོང\u00A0།")).toBe("ཁོང་།");
    expect(nu("ཀ\u00A0 ། ཁ")).toBe("ཀ། ཁ");
  });

  it("keeps a blank between two shads", () => {
    expect(nu("༄༅། །ཀ")).toBe("༄༅། །ཀ");
  });
});

describe("normalizeUnicode: non-Tibetan passthrough", () => {
  it.each([
    "Hello, world!",
    "你好，世界。",
    "emoji 😀 👍🏽 ok",
    "Mixed: ཀ་ཁ། and 你好 and abc.",
    "1,234.5 — “quotes” (brackets)",
  ])("keeps %s", (s) => {
    expect(nu(s)).toBe(s);
  });

  it("keeps indentation and blank runs in lines without Tibetan", () => {
    const text = "    indented code\n\t\ttabs  and   spaces  \nHello   world ，  你好  \n";
    expect(nu(text)).toBe(text);
  });

  it("keeps indentation of a non-Tibetan line next to a Tibetan line", () => {
    expect(nu("ཀ་ཁ།\n    if (x) {\n    }  \n")).toBe("ཀ་ཁ།\n    if (x) {\n    }  \n");
  });

  it("only collapses blanks that touch Tibetan", () => {
    expect(nu("a   ཀ   b    c")).toBe("a ཀ b    c");
  });

  it("does not trim the whole string", () => {
    expect(nu("  abc  ")).toBe("  abc  ");
  });
});

describe("normalizeUnicode: idempotency", () => {
  const samples = [
    "",
    " ",
    "ཀ་ཁ་ག་།",
    "ང།",
    "ང་།",
    "ཀ ་ ཁ ། ག",
    "\uFEFF༄༅། །ཁོ་ཡོད་རེད་།།\n",
    "ཀ\u0F73\u0F77\u0F79\u0F43\u0F0C\u0F0Cཁ",
    "ཀ\u200D\u200Cཁ\u200B",
    "ཀ་ ་ ། ་",
    "་།་། ང ། ང་ ། ་ ང",
    "ང  །  །",
    "a \u200C b 😀\u200D😀",
    "Mixed ཀ་ཁ། 你好  abc \t\n  ཀ་  ཁ",
    "༡༢༣ ་ ༤",
    "ཀ\u0F74\u0F7A་ ང\u0F72\u0F71།",
    "\t\n ་\n ། \n",
    "ཀ་\n་ཁ",
    "ཀ\u200Bཁ\u200B།",
    "ཀ\u200B\u200B་ཁ",
    "ང༎ ཀ་༑ \u00A0 ། ཁ",
    "สวัสดี\u200Bครับ ཀ\u200Bཁ",
    "ཀ\u200D👩 ཀ \t\t a",
  ];

  it.each(samples.map((s) => [JSON.stringify(s), s] as const))("is idempotent on %s", (_n, s) => {
    const once = nu(s);
    expect(nu(once)).toBe(once);
  });

  it("is idempotent on pseudo-random strings over a risky alphabet", () => {
    const alphabet = [
      "ཀ",
      "ང",
      "ངས",
      "་",
      "\u0F0C",
      "།",
      "།།",
      " ",
      "\t",
      "\n",
      "\u200D",
      "\u200B",
      "\u00A0",
      "༎",
      "༑",
      "a",
      "\u0F73",
      "\u0F77",
      "\u0F71",
      "\u0F72",
    ];
    let seed = 12345;
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed;
    };
    for (let n = 0; n < 500; n++) {
      let s = "";
      const len = rnd() % 12;
      for (let k = 0; k < len; k++) s += alphabet[rnd() % alphabet.length];
      const once = nu(s);
      expect(nu(once), JSON.stringify(s)).toBe(once);
    }
  });
});

function row(
  id: string,
  variant: string,
  standard: string,
  extra: Partial<VariantRow> = {},
): VariantRow {
  return {
    id,
    variant,
    standard,
    dialect: "lhasa",
    kind: "test",
    gloss_en: "",
    gloss_zh: "",
    note: "",
    source: "test",
    license: "CC-BY-SA-4.0",
    status: "seed",
    ...extra,
  };
}

describe("createNormalizer", () => {
  const rows = [row("v1", "ཡོ་རེ", "ཡོད་རེད"), row("v2", "ཡོ", "ཡོད")];
  const n = createNormalizer(rows);

  it("uses the longest match over syllable sequences", () => {
    expect(n.normalize("ཁོ་ཡོ་རེ།")).toBe("ཁོ་ཡོད་རེད།");
    expect(n.normalize("ཁོ་ཡོ།")).toBe("ཁོ་ཡོད།");
    expect(n.normalize("ཡོ་ཡོ་རེ")).toBe("ཡོད་ཡོད་རེད");
  });

  it("also runs the unicode clean-up first", () => {
    expect(n.normalize(" ཁོ་ ཡོ་རེ་། ")).toBe(" ཁོ་ ཡོད་རེད། ");
    expect(n.normalize("ཁོ་ཡོ\u200B་རེ")).toBe("ཁོ་ཡོད་རེད");
  });

  it("never replaces inside a longer syllable", () => {
    expect(n.normalize("ཡོག་ཡོར་གཡོ")).toBe("ཡོག་ཡོར་གཡོ");
    expect(n.normalize("ཡོག་ཡོ")).toBe("ཡོག་ཡོད");
  });

  it("never matches across punctuation, spaces or other text", () => {
    const only = createNormalizer([row("v1", "ཡོ་རེ", "ཡོད་རེད")]);
    expect(only.normalize("ཡོ། རེ")).toBe("ཡོ། རེ");
    expect(only.normalize("ཡོ རེ")).toBe("ཡོ རེ");
    expect(only.normalize("ཡོ་x་རེ")).toBe("ཡོ་x་རེ");
    expect(only.normalize("ཡོ\nརེ")).toBe("ཡོ\nརེ");
    expect(only.normalize("ཡོ་རེ")).toBe("ཡོད་རེད");
  });

  it("never matches across a tsheg + space (a space typed instead of a shad)", () => {
    const only = createNormalizer([row("v1", "ཡོ་རེ", "ཡོད་རེད")]);
    expect(only.normalize("ཡོ་ རེ")).toBe("ཡོ་ རེ");
    expect(only.normalize("ཡོ་  \t རེ")).toBe("ཡོ་ རེ");
    expect(only.normalize("ཡོ་\u00A0རེ")).toBe("ཡོ་ རེ");
    // a match may start or end at such a boundary
    expect(only.normalize("ཁོ་ ཡོ་རེ")).toBe("ཁོ་ ཡོད་རེད");
    expect(only.normalize("ཡོ་རེ་ ཁོ")).toBe("ཡོད་རེད་ ཁོ");
    expect(only.normalize("ཁོ་ཡོ་ རེ་ཡོ་རེ")).toBe("ཁོ་ཡོ་ རེ་ཡོད་རེད");
  });

  it("keeps a trailing tsheg after the match", () => {
    expect(n.normalize("ཡོ་རེ་ ཁོ")).toBe("ཡོད་རེད་ ཁོ");
    expect(n.normalize("ཡོ་ ཁོ")).toBe("ཡོད་ ཁོ");
  });

  it("passes foreign text through", () => {
    expect(n.normalize("Hello ཡོ 你好 😀")).toBe("Hello ཡོད 你好 😀");
  });

  it("is idempotent when no standard is a variant", () => {
    const text = "ཁོ་ཡོ་རེ། ཡོ་ཡོ། abc ཡོ་རེ་ཡོ";
    const once = n.normalize(text);
    expect(n.normalize(once)).toBe(once);
  });

  it("does not rescan replaced output within one pass", () => {
    const chain = createNormalizer([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག")]);
    const r = chain.normalizeWithReport("ཀ");
    expect(r.changes.map((c) => [c.pass, c.rowId])).toEqual([
      [1, "a"],
      [2, "b"],
    ]);
  });

  it("skips AMBIGUOUS rows unless includeAmbiguous", () => {
    const amb = [
      row("v1", "ཡོ", "ཡོད", { note: "AMBIGUOUS: could also be ཡོ" }),
      row("v2", "རེ", "རེད"),
    ];
    expect(createNormalizer(amb).normalize("ཡོ་རེ")).toBe("ཡོ་རེད");
    expect(createNormalizer(amb, { includeAmbiguous: true }).normalize("ཡོ་རེ")).toBe("ཡོད་རེད");
  });

  it("filters by dialect, default lhasa", () => {
    const dr = [row("v1", "ཡོ", "ཡོད"), row("v2", "རེ", "རེད", { dialect: "amdo" })];
    expect(createNormalizer(dr).normalize("ཡོ་རེ")).toBe("ཡོད་རེ");
    expect(createNormalizer(dr, { dialect: "amdo" }).normalize("ཡོ་རེ")).toBe("ཡོ་རེད");
    expect(createNormalizer(dr, { dialect: "kham" }).normalize("ཡོ་རེ")).toBe("ཡོ་རེ");
  });

  it("unicode-normalizes variants and standards when indexing", () => {
    // Variant written with the decomposed U+0F73, standard with a non-breaking tsheg.
    const un = createNormalizer([row("v1", "ཀ\u0F73", "ཁ\u0F0Cག")]);
    expect(un.normalize("ཀ\u0F71\u0F72།")).toBe("ཁ་ག།");
    expect(un.normalize("ཀ\u0F73།")).toBe("ཁ་ག།");
  });

  it("ignores rows without syllables and rows that change nothing", () => {
    const empty = createNormalizer([row("v1", "", "ཁ"), row("v2", "ཀ", "ཀ")]);
    expect(empty.normalizeWithReport("ཀ").changes).toEqual([]);
  });

  it("works with an empty table", () => {
    const e = createNormalizer([]);
    expect(e.normalize("ཀ་ ཁ་།")).toBe("ཀ་ ཁ།");
  });
});

describe("createNormalizer: tsheg + space is a phrase boundary", () => {
  const rows = [
    row("a", "ཡ་ཚན", "ཡ་མཚན"),
    row("b", "ད་ཏ", "ད་ལྟ"),
    row("c", "ཡོ་རེ", "ཡོད་རེད"),
    row("d", "ཡོ", "ཡོད"),
    row("e", "ཀ་ཁ་ག", "ཀ་ཁ་གི"),
  ];
  const n = createNormalizer(rows);

  it("does not glue two short sentences into one match", () => {
    expect(n.normalize("ཡ་ ཚན་རིག་གི་དཔེ་ཆ")).toBe("ཡ་ ཚན་རིག་གི་དཔེ་ཆ");
    expect(n.normalize("ད་ ཏ་ཤི་དེ་ལེ")).toBe("ད་ ཏ་ཤི་དེ་ལེ");
    // the same words written without the space are the variant, as before
    expect(n.normalize("ཡ་ཚན")).toBe("ཡ་མཚན");
    expect(n.normalize("ད་ཏ")).toBe("ད་ལྟ");
  });

  it("reports offsets in the text that keeps the space", () => {
    const input = "ཀ་ཁ་ ག་ ཡོ་རེ";
    const r = n.normalizeWithReport(input);
    expect(r.text).toBe("ཀ་ཁ་ ག་ ཡོད་རེད");
    expect(r.changes).toHaveLength(1);
    const c = r.changes[0]!;
    expect(input.slice(c.start, c.end)).toBe("ཡོ་རེ");
    expect(c.start).toBe(input.indexOf("ཡོ"));
  });

  it("is idempotent on pseudo-random text full of tsheg + space", () => {
    const alphabet = [
      "ཡ",
      "ཚན",
      "ད",
      "ཏ",
      "ཡོ",
      "རེ",
      "ཀ",
      "ཁ",
      "ག",
      "་",
      "་",
      " ",
      "  ",
      "\t",
      "\u00A0",
      "།",
      "\n",
      "a",
    ];
    let seed = 987;
    const rnd = (): number => {
      seed = (seed * 1103515245 + 12345) & 0x7fffffff;
      return seed >>> 4;
    };
    for (let k = 0; k < 3000; k++) {
      let s = "";
      const len = 1 + (rnd() % 16);
      for (let j = 0; j < len; j++) s += alphabet[rnd() % alphabet.length];
      const once = n.normalize(s);
      expect(n.normalize(once), JSON.stringify(s)).toBe(once);
      // a variant never crosses a space of the original input
      expect(nu(once), JSON.stringify(s)).toBe(once);
    }
  });
});

describe("createNormalizer: fixpoint", () => {
  // Mimics a real table: "ཡིན་བ" matches first (longest-left-first), which hides "བ་མ"; the
  // replacement then creates a new match "པ་མ་རེ" across the row boundary.
  const chainRows = [
    row("r1", "ཡིན་བ", "ཡིན་པ"),
    row("r2", "བ་མ", "པ་མ"),
    row("r3", "པ་མ་རེ", "པ་མ་རེད"),
  ];
  const n = createNormalizer(chainRows);

  it("repeats the variant pass until nothing changes", () => {
    const r = n.normalizeWithReport("ཡིན་བ་མ་རེ");
    expect(r.text).toBe("ཡིན་པ་མ་རེད");
    expect(r.passes).toBe(2);
    expect(r.warnings).toEqual([]);
    expect(r.changes.map((c) => [c.pass, c.rowId, c.from, c.to])).toEqual([
      [1, "r1", "ཡིན་བ", "ཡིན་པ"],
      [2, "r3", "པ་མ་རེ", "པ་མ་རེད"],
    ]);
  });

  it("offsets of a change refer to the text its pass scanned", () => {
    const r = n.normalizeWithReport("ཁོ་ཡིན་བ་མ་རེ");
    const pass1 = "ཁོ་ཡིན་བ་མ་རེ";
    const pass2 = "ཁོ་ཡིན་པ་མ་རེ";
    const [c1, c2] = r.changes;
    expect(pass1.slice(c1!.start, c1!.end)).toBe(c1!.from);
    expect(pass2.slice(c2!.start, c2!.end)).toBe(c2!.from);
  });

  it("is idempotent: normalize(normalize(x)) === normalize(x)", () => {
    for (const x of ["ཡིན་བ་མ་རེ", "ཡིན་བ", "བ་མ་རེ", "ཁོ་ཡིན་བ་མ་རེ། ཡིན་བ་མ་རེ་ཡིན་བ་མ་རེ"]) {
      const once = n.normalize(x);
      expect(n.normalize(once), x).toBe(once);
    }
  });

  it("is idempotent on every pair of table strings joined by a tsheg", () => {
    const strings = chainRows.flatMap((r) => [r.variant, r.standard]);
    for (const a of strings) {
      for (const b of strings) {
        const once = n.normalize(`${a}་${b}`);
        expect(n.normalize(once), `${a}་${b}`).toBe(once);
      }
    }
  });

  it("applies up to MAX_PASSES passes without a warning", () => {
    expect(MAX_PASSES).toBe(4);
    const steps = ["ཀ", "ཁ", "ག", "ང", "ཅ"];
    const rows4 = steps.slice(0, -1).map((v, i) => row(`s${i}`, v, steps[i + 1]!));
    const r = createNormalizer(rows4).normalizeWithReport("ཀ");
    expect(r.text).toBe("ཅ");
    expect(r.passes).toBe(4);
    expect(r.warnings).toEqual([]);
  });

  it("stops after MAX_PASSES and warns if the text is still changing", () => {
    const steps = ["ཀ", "ཁ", "ག", "ང", "ཅ", "ཆ"];
    const rows5 = steps.slice(0, -1).map((v, i) => row(`s${i}`, v, steps[i + 1]!));
    const r = createNormalizer(rows5).normalizeWithReport("ཀ");
    expect(r.text).toBe("ཅ");
    expect(r.passes).toBe(MAX_PASSES);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain("s4");
  });

  it("warns on a cycle instead of looping forever", () => {
    const cyc = createNormalizer([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ཀ")]);
    const r = cyc.normalizeWithReport("ཀ");
    expect(r.passes).toBe(2);
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]).toContain("cycles");
    expect(r.changes).toHaveLength(2);
    // The smaller of the two states, and stable.
    expect(r.text).toBe("ཀ");
    expect(cyc.normalize("ཁ")).toBe("ཀ");
  });

  describe("cycles", () => {
    // ཀ -> ཁ -> ག -> ཀ
    const three = [row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག"), row("c", "ག", "ཀ")];
    // A lead-in longer than MAX_PASSES (ཅ -> ཆ -> ཇ -> ཉ -> ཏ) into the 3-cycle (ཏ -> ཐ -> ད -> ཏ).
    const lead = [
      row("p0", "ཅ", "ཆ"),
      row("p1", "ཆ", "ཇ"),
      row("p2", "ཇ", "ཉ"),
      row("p3", "ཉ", "ཏ"),
      row("q0", "ཏ", "ཐ"),
      row("q1", "ཐ", "ད"),
      row("q2", "ད", "ཏ"),
    ];
    // A 4-cycle on pairs of syllables.
    const four = [
      row("a", "ཀ་ཁ", "ག་ཁ"),
      row("b", "ག་ཁ", "ག་ང"),
      row("c", "ག་ང", "ཀ་ང"),
      row("d", "ཀ་ང", "ཀ་ཁ"),
    ];

    it("returns the smallest state of a 3-cycle, from every entry point", () => {
      const nz = createNormalizer(three);
      for (const x of ["ཀ", "ཁ", "ག"]) {
        const r = nz.normalizeWithReport(x);
        expect(r.text, x).toBe("ཀ");
        expect(r.warnings, x).toHaveLength(1);
        expect(r.warnings[0]).toContain("3 state(s)");
        expect(r.warnings[0]).toMatch(/\ba\b.*\bb\b|\bb\b.*\bc\b/);
      }
    });

    it("is idempotent on a 3-cycle, in any context", () => {
      const nz = createNormalizer(three);
      const letters = ["ཀ", "ཁ", "ག", "ང"];
      const inputs: string[] = [];
      for (const a of letters) {
        inputs.push(a);
        for (const b of letters) {
          inputs.push(`${a}་${b}`, `${a}། ${b}`);
          for (const c of letters) inputs.push(`${a}་${b}་${c}`);
        }
      }
      for (const x of inputs) {
        const once = nz.normalize(x);
        expect(nz.normalize(once), x).toBe(once);
      }
    });

    it("normalizes the members of a cycle in one text to different smallest states", () => {
      // Each state of the combined text "ཁ་ག" cycles through ཁ་ག -> ག་ཀ -> ཀ་ཁ.
      const r = createNormalizer(three).normalizeWithReport("ཁ་ག");
      expect(r.text).toBe("ཀ་ཁ");
      expect(r.warnings).toHaveLength(1);
    });

    it("finds a cycle that is entered after more than MAX_PASSES passes", () => {
      const nz = createNormalizer(lead);
      for (const x of ["ཅ", "ཆ", "ཇ", "ཉ", "ཏ", "ཐ", "ད"]) {
        const once = nz.normalize(x);
        expect(once, x).toBe("ཏ");
        expect(nz.normalize(once), x).toBe(once);
        expect(nz.normalizeWithReport(x).warnings, x).toHaveLength(1);
      }
    });

    it("is idempotent on a 4-cycle", () => {
      const nz = createNormalizer(four);
      for (const x of ["ཀ་ཁ", "ག་ཁ", "ག་ང", "ཀ་ང", "ཀ་ཁ་ཀ་ང", "ཁ་ཀ་ཁ"]) {
        const once = nz.normalize(x);
        expect(nz.normalize(once), x).toBe(once);
      }
      const r = nz.normalizeWithReport("ག་ང");
      expect(r.text).toBe("ཀ་ཁ");
      expect(r.warnings[0]).toContain("4 state(s)");
    });

    it("is deterministic: the same smallest state whatever the order of the rows", () => {
      const reversed = createNormalizer([...three].reverse());
      expect(reversed.normalize("ག")).toBe("ཀ");
      expect(reversed.normalize("ཁ")).toBe("ཀ");
    });

    it("does not warn when the replacements settle", () => {
      const nz = createNormalizer([row("a", "ཀ", "ཁ"), row("b", "ཁ་ཁ", "ག")]);
      expect(nz.normalizeWithReport("ཀ་ཀ")).toMatchObject({ text: "ག", warnings: [] });
    });

    it("is also safe for rows that are opt-in (flagged), though they are not validated", () => {
      const flagged = three.map((r) => ({ ...r, note: "AMBIGUOUS: test" }));
      expect(createNormalizer(flagged).normalize("ཁ")).toBe("ཁ");
      const nz = createNormalizer(flagged, { includeAmbiguous: true });
      expect(nz.normalize("ཁ")).toBe("ཀ");
      expect(nz.normalize(nz.normalize("ཁ"))).toBe("ཀ");
    });
  });

  it("normalizeCleanWithReport matches normalizeWithReport on clean text", () => {
    for (const x of ["ཡིན་བ་མ་རེ", "ཁོ་ཡིན་པ", "ཀ"]) {
      expect(n.normalizeCleanWithReport(x)).toEqual(n.normalizeWithReport(x));
    }
  });

  it("re-applies the unicode clean-up between passes", () => {
    // The standard ends in ང and is followed by a shad: the tsheg is inserted at the end.
    const m = createNormalizer([row("a", "ཀ", "ཁང")]);
    expect(m.normalize("ཀ།")).toBe("ཁང་།");
  });
});

describe("rowFlags and flagged rows", () => {
  it("reads the AMBIGUOUS: and DISPUTED: prefixes of the note", () => {
    expect(rowFlags(row("a", "ཀ", "ཁ", { note: "AMBIGUOUS: x" }))).toEqual({
      ambiguous: true,
      disputed: false,
    });
    expect(rowFlags(row("a", "ཀ", "ཁ", { note: "DISPUTED: x" }))).toEqual({
      ambiguous: false,
      disputed: true,
    });
    expect(rowFlags(row("a", "ཀ", "ཁ", { note: "plain" }))).toEqual({
      ambiguous: false,
      disputed: false,
    });
    expect(rowFlags(row("a", "ཀ", "ཁ", { note: "see AMBIGUOUS: later" }))).toEqual({
      ambiguous: false,
      disputed: false,
    });
  });

  it("skips DISPUTED: rows unless includeDisputed", () => {
    const rows = [
      row("a", "ཀ", "ཁ", { note: "DISPUTED: choice open" }),
      row("b", "ག", "ང", { note: "AMBIGUOUS: also a word" }),
      row("c", "ཅ", "ཆ"),
    ];
    const text = "ཀ་ག་ཅ";
    expect(createNormalizer(rows).normalize(text)).toBe("ཀ་ག་ཆ");
    expect(createNormalizer(rows, { includeDisputed: true }).normalize(text)).toBe("ཁ་ག་ཆ");
    expect(createNormalizer(rows, { includeAmbiguous: true }).normalize(text)).toBe("ཀ་ང་ཆ");
    expect(
      createNormalizer(rows, { includeAmbiguous: true, includeDisputed: true }).normalize(text),
    ).toBe("ཁ་ང་ཆ");
  });

  it("appliedRows lists what a normalizer would use", () => {
    const rows = [
      row("a", "ཀ", "ཁ", { note: "DISPUTED: x" }),
      row("b", "ག", "ང", { note: "AMBIGUOUS: x" }),
      row("c", "ཅ", "ཆ"),
      row("d", "ཅ", "ཇ"),
      row("e", "ཏ", "ཏ"),
      row("f", "ཐ", "ད", { dialect: "amdo" }),
    ];
    expect(appliedRows(rows).map((r) => r.id)).toEqual(["c"]);
    expect(
      appliedRows(rows, { includeAmbiguous: true, includeDisputed: true }).map((r) => r.id),
    ).toEqual(["a", "b", "c"]);
    expect(appliedRows(rows, { dialect: "amdo" }).map((r) => r.id)).toEqual(["f"]);
  });
});

describe("normalizeWithReport", () => {
  const n = createNormalizer([
    row("v1", "ཡོ་རེ", "ཡོད་རེད", { status: "needs-native-review" }),
    row("v2", "ཡོ", "ཡོད"),
  ]);

  it("reports changes with offsets into the unicode-normalized input", () => {
    const input = "ཁོ་ཡོ་རེ། ཡོ";
    const { text, changes } = n.normalizeWithReport(input);
    expect(text).toBe("ཁོ་ཡོད་རེད། ཡོད");
    expect(changes).toEqual([
      {
        from: "ཡོ་རེ",
        to: "ཡོད་རེད",
        rowId: "v1",
        status: "needs-native-review",
        pass: 1,
        start: 3,
        end: 8,
      },
      { from: "ཡོ", to: "ཡོད", rowId: "v2", status: "seed", pass: 1, start: 10, end: 12 },
    ]);
    for (const c of changes) expect(input.slice(c.start, c.end)).toBe(c.from);
  });

  it("offsets refer to the unicode-normalized text, not the raw input", () => {
    const raw = "\u200Bཁོ་  ཡོ"; // ZWSP is removed and the blanks after the tsheg become one space
    const { changes } = n.normalizeWithReport(raw);
    const cleaned = "ཁོ་ ཡོ";
    expect(changes).toHaveLength(1);
    expect(cleaned.slice(changes[0]!.start, changes[0]!.end)).toBe("ཡོ");
  });

  it("returns no changes when nothing matches", () => {
    expect(n.normalizeWithReport("ཁོ་ཡོག")).toEqual({
      text: "ཁོ་ཡོག",
      changes: [],
      passes: 0,
      warnings: [],
    });
  });
});

describe("findChains", () => {
  it("returns nothing for a clean table", () => {
    expect(findChains([row("a", "ཀ", "ཁ"), row("b", "ག", "ང")])).toEqual([]);
  });

  it("reports a standard that is another row's variant", () => {
    const a = row("a", "ཀ", "ཁ");
    const b = row("b", "ཁ", "ག");
    expect(findChains([a, b])).toEqual([{ row: a, via: b, exact: true }]);
  });

  it("reports a standard that contains another row's variant at a syllable boundary", () => {
    const a = row("a", "ཀ", "ཁ་ག");
    const b = row("b", "ག", "ང");
    expect(findChains([a, b])).toEqual([{ row: a, via: b, exact: false }]);
  });

  it("does not report partial-syllable overlaps", () => {
    expect(findChains([row("a", "ཀ", "ཀར"), row("b", "ར", "ཁ")])).toEqual([]);
  });

  it("reports a row whose standard contains its own variant", () => {
    const a = row("a", "ཡོ", "ཡོ་ཡོད");
    expect(findChains([a])).toEqual([{ row: a, via: a, exact: false }]);
  });

  it("ignores other dialects and no-op rows", () => {
    expect(findChains([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག", { dialect: "amdo" })])).toEqual([]);
    expect(findChains([row("a", "ཀ", "ཀ")])).toEqual([]);
  });
});
