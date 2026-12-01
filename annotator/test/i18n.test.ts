import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CONSENT_LINE, REVIEWER_VARIETIES, toCsv, toJson } from "@colloquial-tibetan/core";
import {
  BO_AI_NOTICE,
  CATALOGS,
  HTML_LANG,
  LANGS,
  LANG_BUTTONS,
  LANG_STORAGE_KEY,
  MESSAGE_KEYS,
  TYPOGRAPHY,
  detectLanguage,
  fill,
  langOfTag,
  loadLanguage,
  parseRich,
  placeholders,
  richTags,
  saveLanguage,
  translate,
  type Lang,
  type Msg,
} from "../src/i18n";
import { buildExport, emptySession, recordReview, setWords } from "../src/session";

const here = dirname(fileURLToPath(import.meta.url));
const read = (rel: string): string => readFileSync(join(here, "..", rel), "utf8");

const TIBETAN = /[ༀ-࿿]/;
const HAN = /[一-鿿]/;
const forms = (m: Msg): string[] => (typeof m === "string" ? [m] : [m.one, m.other]);
const entries = (lang: Lang): [string, Msg][] => Object.entries(CATALOGS[lang]);

describe("catalog", () => {
  it("has the same keys in en, zh and bo (the compiler checks it too)", () => {
    const en = Object.keys(CATALOGS.en).sort();
    expect(Object.keys(CATALOGS.zh).sort()).toEqual(en);
    expect(Object.keys(CATALOGS.bo).sort()).toEqual(en);
    expect([...MESSAGE_KEYS].sort()).toEqual(en);
    expect(en.length).toBeGreaterThan(200);
  });

  it.each(LANGS)("%s: no empty strings and no stray spaces at the ends", (lang) => {
    for (const [key, msg] of entries(lang)) {
      for (const f of forms(msg)) {
        expect(f.trim(), `${lang} ${key}`).not.toBe("");
        expect(f, `${lang} ${key}`).toBe(f.trim());
      }
    }
  });

  it("uses the same {placeholders} in every language", () => {
    for (const [key, msg] of entries("en")) {
      const want = placeholders(msg);
      for (const lang of ["zh", "bo"] as const) {
        const got = placeholders(CATALOGS[lang][key as keyof typeof CATALOGS.en]);
        expect(got, `${lang} ${key}`).toEqual(want);
      }
    }
  });

  it("keeps the same inline markup in every language", () => {
    for (const [key, msg] of entries("en")) {
      const want = [...richTags(msg)].sort();
      for (const lang of ["zh", "bo"] as const) {
        const m = CATALOGS[lang][key as keyof typeof CATALOGS.en];
        expect([...richTags(m)].sort(), `${lang} ${key}`).toEqual(want);
        for (const f of forms(m)) {
          // Only the five known tags; no stray angle brackets.
          const stripped = f.replace(/<\/?(?:b|em|code|kbd|link)>/g, "");
          expect(stripped, `${lang} ${key}`).not.toMatch(/[<>]/);
        }
      }
    }
  });

  it("English plural messages have both forms, each with {n}", () => {
    const plurals = entries("en").filter(([, m]) => typeof m !== "string");
    expect(plurals.length).toBeGreaterThan(5);
    for (const [key, msg] of plurals) {
      const m = msg as { one: string; other: string };
      expect(m.one, key).toContain("{n}");
      expect(m.other, key).toContain("{n}");
      expect(m.one, key).not.toBe(m.other);
    }
  });

  it("every bo string is NFC and contains Tibetan script", () => {
    for (const [key, msg] of entries("bo")) {
      for (const f of forms(msg)) {
        expect(f.normalize("NFC"), `bo ${key}`).toBe(f);
        expect(f, `bo ${key}`).toMatch(TIBETAN);
      }
    }
    expect(BO_AI_NOTICE.bo.normalize("NFC")).toBe(BO_AI_NOTICE.bo);
    expect(BO_AI_NOTICE.bo).toMatch(TIBETAN);
    expect(BO_AI_NOTICE.en).toMatch(/drafted by AI.*native speaker.*Corrections welcome/);
  });

  it("every zh string contains Chinese, and en has no Chinese or Tibetan", () => {
    for (const [key, msg] of entries("zh")) {
      for (const f of forms(msg)) expect(f, `zh ${key}`).toMatch(HAN);
    }
    for (const [key, msg] of entries("en")) {
      for (const f of forms(msg)) expect(f, `en ${key}`).not.toMatch(/[ༀ-࿿一-鿿]/);
    }
  });

  it("every key is used by the app, and every key the app uses exists", () => {
    const sources = [read("src/main.ts"), read("src/problems.ts"), read("index.html")].join("\n");
    // Keys built from a prefix at run time.
    const dynamic = [
      "val.method.",
      "val.status.",
      "val.confidence.",
      "variety.",
      "nav.",
      "verdict.",
    ];
    for (const key of MESSAGE_KEYS) {
      const used =
        sources.includes(`"${key}"`) || sources.includes(`:${key}`) || sources.includes(`"${key}`);
      const viaPrefix = dynamic.some((p) => key.startsWith(p));
      expect(used || viaPrefix, `unused key ${key}`).toBe(true);
    }
    const html = read("index.html").replace(/<!--[\s\S]*?-->/g, "");
    const used: string[] = [
      ...[...html.matchAll(/data-i18n(?:-rich)?="([^"]+)"/g)].map((m) => m[1] as string),
      ...[...html.matchAll(/data-i18n-attr="([^"]+)"/g)].flatMap((m) =>
        (m[1] as string).split(";").map((pair) => pair.split(":")[1] as string),
      ),
    ];
    expect(used.length).toBeGreaterThan(60);
    for (const key of used)
      expect(MESSAGE_KEYS as string[], `index.html key ${key}`).toContain(key);
    for (const m of read("src/main.ts").matchAll(/\bt\(\s*"([\w.-]+)"/g)) {
      expect(MESSAGE_KEYS as string[], `main.ts key ${m[1]}`).toContain(m[1]);
    }
  });

  it("has a label for every accent id, status, method and confidence", () => {
    for (const v of REVIEWER_VARIETIES) expect(CATALOGS.en).toHaveProperty(`variety.${v}`);
    for (const s of ["seed", "auto", "needs-native-review", "native-verified"]) {
      expect(CATALOGS.en).toHaveProperty(`val.status.${s}`);
    }
    for (const m of ["rules", "lexicon"]) expect(CATALOGS.en).toHaveProperty(`val.method.${m}`);
    for (const c of ["low", "medium", "high"])
      expect(CATALOGS.en).toHaveProperty(`val.confidence.${c}`);
  });

  it("translated labels of raw values do not replace the raw value in English", () => {
    for (const s of ["seed", "auto", "needs-native-review", "native-verified"]) {
      expect(translate("en", `val.status.${s}` as "val.status.seed")).toBe(s);
    }
  });
});

describe("translate", () => {
  it("fills placeholders and chooses plural forms in English", () => {
    expect(translate("en", "count.words", { n: 1 })).toBe("1 word");
    expect(translate("en", "count.words", { n: 0 })).toBe("0 words");
    expect(translate("en", "count.words", { n: 12 })).toBe("12 words");
    expect(translate("en", "progress.text", { reviewed: 3, total: 10 })).toBe("3 of 10 reviewed");
    expect(translate("en", "msg.added", { what: "Text", n: 1 })).toBe("Text: added 1 new word");
  });

  it("Chinese and Tibetan have no plural forms", () => {
    expect(translate("zh", "count.words", { n: 1 })).toBe("1 个词");
    expect(translate("zh", "count.words", { n: 5 })).toBe("5 个词");
    expect(translate("bo", "count.words", { n: 1 })).toContain("1");
  });

  it("leaves an unknown placeholder visible", () => {
    expect(fill("a {x} b {y}", { x: 1 })).toBe("a 1 b {y}");
  });

  it("every message fills without leftover placeholders", () => {
    for (const lang of LANGS) {
      for (const [key, msg] of entries(lang)) {
        const params = Object.fromEntries(placeholders(msg).map((p) => [p, p === "n" ? 2 : "X"]));
        const out = translate(lang, key as keyof typeof CATALOGS.en, params);
        expect(out, `${lang} ${key}`).not.toMatch(/\{\w+\}/);
      }
    }
  });
});

describe("rich markup", () => {
  it("splits text into parts and never produces HTML", () => {
    expect(parseRich("a <b>x</b> b <link>y</link> <i>z</i>")).toEqual([
      { tag: null, text: "a " },
      { tag: "b", text: "x" },
      { tag: null, text: " b " },
      { tag: "link", text: "y" },
      { tag: null, text: " <i>z</i>" },
    ]);
    expect(parseRich("plain")).toEqual([{ tag: null, text: "plain" }]);
  });
});

describe("language detection", () => {
  it("a saved choice wins over the browser languages", () => {
    expect(detectLanguage("bo", ["zh-CN", "en"])).toBe("bo");
    expect(detectLanguage("en", ["zh-CN"])).toBe("en");
    expect(detectLanguage("zh", [])).toBe("zh");
  });

  it("ignores a saved value that is not a language", () => {
    expect(detectLanguage("fr", ["zh-CN"])).toBe("zh");
    expect(detectLanguage("", ["bo"])).toBe("bo");
    expect(detectLanguage(null, [])).toBe("en");
    expect(detectLanguage(undefined, undefined)).toBe("en");
    expect(detectLanguage({}, ["bo-IN"])).toBe("bo");
  });

  it("zh* is zh, bo* is bo, otherwise English", () => {
    for (const tag of ["zh", "zh-CN", "zh-Hans", "zh-TW", "ZH-hk", "zh_CN"]) {
      expect(detectLanguage(null, [tag]), tag).toBe("zh");
    }
    for (const tag of ["bo", "bo-CN", "bo-IN", "BO"])
      expect(detectLanguage(null, [tag]), tag).toBe("bo");
    for (const tag of ["en-US", "fr", "de-DE", "bom", "zhx", ""]) {
      expect(detectLanguage(null, [tag]), tag).toBe("en");
    }
  });

  it("Traditional Chinese tags also get the Simplified interface (the only Chinese there is)", () => {
    for (const tag of ["zh-TW", "zh-HK", "zh-Hant", "zh-Hant-TW", "zh-MO"]) {
      expect(langOfTag(tag), tag).toBe("zh");
    }
    expect(read("README.md")).toMatch(/Only Simplified Chinese is\s+provided/);
  });

  it("takes the first preferred language the interface has", () => {
    expect(detectLanguage(null, ["fr", "bo", "zh"])).toBe("bo");
    expect(detectLanguage(null, ["en-GB", "zh-CN"])).toBe("en");
    expect(detectLanguage(null, ["de", "fr"])).toBe("en");
    expect(langOfTag("xx")).toBeNull();
  });

  it("saves and loads the choice, and survives a broken storage", () => {
    const mem = new Map<string, string>();
    const storage = {
      getItem: (k: string) => mem.get(k) ?? null,
      setItem: (k: string, v: string) => void mem.set(k, v),
    };
    expect(loadLanguage(storage)).toBeNull();
    saveLanguage(storage, "bo");
    expect(mem.get(LANG_STORAGE_KEY)).toBe("bo");
    expect(loadLanguage(storage)).toBe("bo");
    mem.set(LANG_STORAGE_KEY, "klingon");
    expect(loadLanguage(storage)).toBeNull();
    const broken = {
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    };
    expect(loadLanguage(broken)).toBeNull();
    expect(() => saveLanguage(broken, "zh")).not.toThrow();
    expect(loadLanguage(null)).toBeNull();
    expect(() => saveLanguage(null, "zh")).not.toThrow();
  });
});

describe("language metadata", () => {
  it("html lang values, switcher labels and typography exist for every language", () => {
    expect(HTML_LANG).toEqual({ en: "en", zh: "zh-Hans", bo: "bo" });
    expect(LANG_BUTTONS.en.label).toBe("EN");
    expect(LANG_BUTTONS.zh.label).toBe("中文");
    expect(LANG_BUTTONS.bo.label).toMatch(TIBETAN);
    for (const lang of LANGS) {
      expect(TYPOGRAPHY[lang].stop).not.toBe("");
      expect(LANG_BUTTONS[lang].title).not.toBe("");
    }
  });

  it("the switcher markup is in the page, with a visually hidden label and aria-pressed", () => {
    const html = read("index.html");
    for (const l of LANGS) expect(html).toContain(`data-lang="${l}"`);
    expect(html).toContain('role="group" aria-labelledby="lang-label"');
    expect(html).toContain('class="sr-only" id="lang-label"');
    expect((html.match(/aria-pressed=/g) ?? []).length).toBe(3);
  });
});

describe("consent line", () => {
  const exact = "My annotations are released under CC BY-SA 4.0.";

  it("is the exact English sentence in core", () => {
    expect(CONSENT_LINE).toBe(exact);
  });

  it("the English catalog line is the consent line; zh and bo add a translation", () => {
    expect(CATALOGS.en["export.consentTranslation"]).toBe(exact);
    for (const lang of ["zh", "bo"] as const) {
      const text = CATALOGS[lang]["export.consentTranslation"] as string;
      expect(text, lang).not.toBe(exact);
      expect(text, lang).toContain("CC BY-SA 4.0");
    }
  });

  it("the page shows the English line next to the checkbox in every language", () => {
    const html = read("index.html");
    expect(html).toMatch(
      /<input type="checkbox" id="consent"[\s\S]*?id="consent-text"\s+lang="en"/,
    );
    const main = read("src/main.ts");
    // The consent text is set from CONSENT_LINE, never from a translated message, and it is
    // set whatever the language is.
    expect(main).toContain('$("consent-text").textContent = CONSENT_LINE');
  });

  it("exports keep the exact English consent string whatever the interface language", () => {
    const session = emptySession();
    setWords(session, [{ word: "ཆོས" }]);
    recordReview(session, "ཆོས", {
      verdict: "skip",
      proposed: { thl: "chö", tones: ["L"] },
      corrected: null,
      note: "",
    });
    const file = buildExport(session, "annotator test", new Date("2026-11-30T12:00:00Z"));
    expect(file.consent).toBe(exact);
    expect(JSON.parse(toJson(file)).consent).toBe(exact);
    expect(toCsv(file).split("\n")[0]).toContain(`consent: ${exact};`);
    // Nothing in the export depends on the language catalogs.
    expect(read("src/session.ts")).not.toMatch(/i18n/);
  });
});

describe("wording", () => {
  it("the Tibetan catalog has none of the spellings and terms a reviewer found wrong", () => {
    const wrong = ["ཚེག་ཕྲད", "མགོ་ཡིག", "མི་འད་བ", "ཚེག་ཁྱད", "བྱོས", "སངས་ཀྲིཏ"];
    for (const [key, msg] of entries("bo")) {
      for (const f of forms(msg)) {
        for (const w of wrong) expect(f, `bo ${key}`).not.toContain(w);
        expect(f, `bo ${key}: Tibetan digits`).not.toMatch(/[༠-༩]/);
      }
    }
    expect(CATALOGS.bo["w.unknownRoot"]).toContain("མིང་གཞི");
    expect(CATALOGS.bo["w.multiWord"]).toContain("ཚེག་ཤད");
    expect(CATALOGS.bo["p.handleSpaces"]).toContain(";");
  });

  it("the Chinese diaspora label is neutral, brackets are full-width, and the wording is settled", () => {
    expect(CATALOGS.zh["variety.lhasa-diaspora"]).toBe("以拉萨话为基础的标准藏语（海外）");
    expect(CATALOGS.zh["review.method"]).toContain("置信度");
    expect(CATALOGS.zh["review.method"]).not.toContain("把握程度");
    expect(CATALOGS.zh["corr.wrongNoCorrection"]).toBe("错误，但我无法给出更正");
    expect(read("src/main.ts")).toContain("（${raw}）");
  });

  it("the Chinese interface is labelled AI-drafted on the About screen", () => {
    expect(CATALOGS.zh["about.translationsZh"]).toBe("中文界面由 AI 起草，欢迎指正。");
    expect(read("index.html")).toContain('data-i18n-rich="about.translationsZh"');
    expect(CATALOGS.en["about.translationsZh"]).toMatch(/Chinese.*drafted by AI/);
  });

  it("the checkbox says native speaker of Tibetan (not Lhasa Tibetan) in every language", () => {
    expect(CATALOGS.en["settings.native"]).toBe("I am a native speaker of Tibetan");
    expect(CATALOGS.zh["settings.native"]).toBe("我的母语是藏语");
    expect(CATALOGS.bo["settings.native"]).toBe("ངའི་མ་སྐད་ནི་བོད་སྐད་ཡིན།");
    // The line under it says that the accent decides.
    expect(CATALOGS.en["settings.nativeHint"]).toMatch(/accent you choose below decides/);
    expect(CATALOGS.en["words.nativeHint"]).not.toMatch(/Lhasa Tibetan/);
  });

  it("there is no accent note any more (no field, no messages)", () => {
    const html = read("index.html");
    expect(html).not.toContain("variety-note");
    for (const lang of LANGS) {
      for (const key of Object.keys(CATALOGS[lang]))
        expect(key).not.toMatch(/varietyNote|Accent[Nn]ote/);
    }
    expect(read("src/session.ts")).not.toMatch(/varietyNote|reviewer_variety_note/);
  });

  it("the missing-accent warning is on Settings, Words and Export", () => {
    const html = read("index.html");
    for (const id of ["accent-warning-settings", "accent-warning-words", "accent-warning-export"]) {
      expect(html).toContain(`id="${id}"`);
      expect(read("src/main.ts")).toContain(`"${id}"`);
    }
    for (const lang of LANGS) expect(CATALOGS[lang]["accent.missing"]).toBeTruthy();
    expect(CATALOGS.en["accent.missing"]).toMatch(/needs-native-review until you choose an accent/);
  });
});
