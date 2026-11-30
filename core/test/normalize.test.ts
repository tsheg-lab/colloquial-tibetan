import { describe, expect, it } from "vitest";
import {
  createNormalizer,
  findChains,
  normalizeUnicode as nu,
  type VariantRow,
} from "../src/index.js";

describe("normalizeUnicode: NFC and deprecated characters", () => {
  it("reorders decomposed vowel signs into canonical order", () => {
    // U+0F74 (ccc 132) before U+0F7A (ccc 130) is reordered by NFC.
    expect(nu("ཀ\u0F74\u0F7A")).toBe("ཀ\u0F7A\u0F74");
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
  it("removes ZWSP, BOM and word joiner everywhere", () => {
    expect(nu("\uFEFFཀ\u200B་ཁ\u2060")).toBe("ཀ་ཁ");
    expect(nu("a\u200Bb\u2060c")).toBe("abc");
  });

  it("removes ZWJ/ZWNJ next to Tibetan but keeps them elsewhere", () => {
    expect(nu("ཀ\u200Dཁ\u200C")).toBe("ཀཁ");
    expect(nu("\u200D\u200Cཀ")).toBe("ཀ");
    expect(nu("ཀ\u200B\u200Dཁ")).toBe("ཀཁ");
    const emoji = "👨\u200D👩";
    expect(nu(emoji)).toBe(emoji);
    expect(nu("a\u200Cb")).toBe("a\u200Cb");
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

  it("removes spaces inside words", () => {
    expect(nu("ཀ་ ཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ ་ཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ ་ ཁ")).toBe("ཀ་ཁ");
    expect(nu("ཀ་  \t ཁ་ ག")).toBe("ཀ་ཁ་ག");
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

  it("leaves double shad and ornaments alone", () => {
    expect(nu("༄༅། །ཀ་ཁ།།")).toBe("༄༅། །ཀ་ཁ།།");
    expect(nu("ཀ་།།")).toBe("ཀ།།");
    expect(nu("ང།།")).toBe("ང་།།");
  });
});

describe("normalizeUnicode: whitespace", () => {
  it("collapses runs of blanks and trims line edges but keeps newlines", () => {
    expect(nu("  ཀ ཁ   ག \t ")).toBe("ཀ ཁ ག");
    expect(nu("a  b \nc\t\td  \n\n  e")).toBe("a b\nc d\n\ne");
    expect(nu("a \r\nb")).toBe("a\r\nb");
    expect(nu("a\n")).toBe("a\n");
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

  it("only collapses whitespace in foreign text", () => {
    expect(nu("Hello   world ，  你好")).toBe("Hello world ， 你好");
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
    expect(n.normalize(" ཁོ་ ཡོ་རེ་། ")).toBe("ཁོ་ཡོད་རེད།");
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

  it("keeps a trailing tsheg after the match", () => {
    expect(n.normalize("ཡོ་རེ་ ཁོ")).toBe("ཡོད་རེད་ཁོ");
    expect(n.normalize("ཡོ་ ཁོ")).toBe("ཡོད་ཁོ");
  });

  it("passes foreign text through", () => {
    expect(n.normalize("Hello ཡོ 你好 😀")).toBe("Hello ཡོད 你好 😀");
  });

  it("is idempotent when no standard is a variant", () => {
    const text = "ཁོ་ཡོ་རེ། ཡོ་ཡོ། abc ཡོ་རེ་ཡོ";
    const once = n.normalize(text);
    expect(n.normalize(once)).toBe(once);
  });

  it("does not rescan replaced output", () => {
    const chain = createNormalizer([row("a", "ཀ", "ཁ"), row("b", "ཁ", "ག")]);
    expect(chain.normalize("ཀ་ཁ")).toBe("ཁ་ག");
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
    expect(e.normalize("ཀ་ ཁ་།")).toBe("ཀ་ཁ།");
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
        start: 3,
        end: 8,
      },
      { from: "ཡོ", to: "ཡོད", rowId: "v2", status: "seed", start: 10, end: 12 },
    ]);
    for (const c of changes) expect(input.slice(c.start, c.end)).toBe(c.from);
  });

  it("offsets refer to the unicode-normalized text, not the raw input", () => {
    const raw = "\u200Bཁོ་  ཡོ"; // ZWSP and a space after tsheg are removed first
    const { changes } = n.normalizeWithReport(raw);
    const cleaned = "ཁོ་ཡོ";
    expect(changes).toHaveLength(1);
    expect(cleaned.slice(changes[0]!.start, changes[0]!.end)).toBe("ཡོ");
  });

  it("returns no changes when nothing matches", () => {
    expect(n.normalizeWithReport("ཁོ་ཡོག")).toEqual({ text: "ཁོ་ཡོག", changes: [] });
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
