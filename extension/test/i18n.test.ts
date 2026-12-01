import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  CATALOGS,
  HTML_LANG,
  LANGS,
  LANG_SETTINGS,
  MESSAGE_KEYS,
  boldCount,
  fill,
  langOfTag,
  parseRich,
  placeholders,
  resolveLang,
  t,
  type Lang,
  type Msg,
} from "../src/i18n";

const read = (rel: string): string => readFileSync(new URL(`../${rel}`, import.meta.url), "utf8");
const HAN = /[一-鿿]/;
const TIBETAN = /[ༀ-࿿]/;
const forms = (m: Msg): string[] => (typeof m === "string" ? [m] : [m.one, m.other]);
const entries = (lang: Lang): [string, Msg][] => Object.entries(CATALOGS[lang]);

describe("catalog", () => {
  it("has the same keys in en and zh (the compiler checks it too)", () => {
    const en = Object.keys(CATALOGS.en).sort();
    expect(Object.keys(CATALOGS.zh).sort()).toEqual(en);
    expect([...MESSAGE_KEYS].sort()).toEqual(en);
    expect(en.length).toBeGreaterThan(60);
    expect(LANGS).toEqual(["en", "zh"]);
  });

  it.each(LANGS)("%s: no empty strings and no stray spaces at the ends", (lang) => {
    for (const [key, msg] of entries(lang)) {
      for (const f of forms(msg)) {
        expect(f.trim(), `${lang} ${key}`).not.toBe("");
        expect(f, `${lang} ${key}`).toBe(f.trim());
      }
    }
  });

  it("uses the same {placeholders} in both languages", () => {
    for (const [key, msg] of entries("en")) {
      const got = placeholders(CATALOGS.zh[key as keyof typeof CATALOGS.en]);
      expect(got, `zh ${key}`).toEqual(placeholders(msg));
    }
  });

  it("keeps the same <b> markup, and no other angle brackets", () => {
    for (const [key, msg] of entries("en")) {
      const m = CATALOGS.zh[key as keyof typeof CATALOGS.en];
      expect(boldCount(m), `zh ${key}`).toBe(boldCount(msg));
      for (const lang of LANGS) {
        for (const f of forms(CATALOGS[lang][key as keyof typeof CATALOGS.en])) {
          expect(f.replace(/<\/?b>/g, ""), `${lang} ${key}`).not.toMatch(/[<>]/);
        }
      }
    }
  });

  it("every zh string is NFC and contains Chinese (except the language names)", () => {
    const LANGUAGE_NAMES = new Set(["settings.lang.en", "footer"]);
    for (const [key, msg] of entries("zh")) {
      for (const f of forms(msg)) {
        expect(f.normalize("NFC"), `zh ${key}`).toBe(f);
        if (!LANGUAGE_NAMES.has(key)) expect(f, `zh ${key}`).toMatch(HAN);
      }
    }
  });

  it("en has no Chinese or Tibetan (the language name 中文 is the one exception)", () => {
    for (const [key, msg] of entries("en")) {
      if (key === "settings.lang.zh") continue;
      for (const f of forms(msg)) expect(f, `en ${key}`).not.toMatch(/[ༀ-࿿一-鿿]/);
    }
    expect(CATALOGS.en["settings.lang.zh"]).toBe("中文");
    expect(CATALOGS.zh["settings.lang.zh"]).toBe("中文");
    expect(CATALOGS.zh["footer"]).not.toMatch(TIBETAN);
  });

  it("English plural messages have both forms, each with {n}", () => {
    const plurals = entries("en").filter(([, m]) => typeof m !== "string");
    expect(plurals.length).toBeGreaterThan(0);
    for (const [key, msg] of plurals) {
      const m = msg as { one: string; other: string };
      expect(m.one, key).toContain("{n}");
      expect(m.other, key).toContain("{n}");
      expect(m.one, key).not.toBe(m.other);
    }
  });

  it("every key is used by the app (or by popup.html), and every key the app uses exists", () => {
    const sources = [
      "src/render.ts",
      "src/popover.ts",
      "src/popup.ts",
      "src/lookup.ts",
      "popup.html",
    ]
      .map(read)
      .join("\n");
    const dynamic = ["status.", "confidence."]; // built at run time: `status.${status}`
    for (const key of MESSAGE_KEYS) {
      const used =
        sources.includes(`"${key}"`) ||
        dynamic.some((p) => key.startsWith(p) && sources.includes(`${p}\${`));
      expect(used, `key ${key} is not used`).toBe(true);
    }
    const used = [...sources.matchAll(/\bt\(\s*(?:lang|"en"),\s*"([\w.-]+)"/g)].map((m) => m[1]);
    for (const key of used) expect(MESSAGE_KEYS, `unknown key ${key}`).toContain(key);
  });

  it("popup.html: every data-i18n key exists and the English text in the page is the catalog's", () => {
    const html = read("popup.html");
    const keys = [...html.matchAll(/data-i18n(?:-rich)?="([^"]+)"/g)].map((m) => m[1] as string);
    expect(keys.length).toBeGreaterThan(15);
    for (const key of keys) expect(MESSAGE_KEYS, key).toContain(key);
    for (const m of html.matchAll(/data-i18n="([^"]+)"[^>]*>([^<]+)</g)) {
      const text = (m[2] as string).replace(/\s+/g, " ").trim();
      if (text) expect(text, m[1]).toBe(CATALOGS.en[m[1] as keyof typeof CATALOGS.en]);
    }
  });
});

describe("honesty texts", () => {
  it("the English labels are the ones the data format and e2e tests rely on", () => {
    expect(t("en", "gloss.draft")).toBe("draft gloss (unreviewed)");
    expect(t("en", "gloss.verified")).toBe("gloss (native-verified)");
    expect(t("en", "gloss.none")).toBe("No open dictionary entry yet");
    expect(t("en", "review.unreviewed")).toBe("machine-generated, not reviewed");
    expect(t("en", "gloss.onlyEn")).toBe("English only");
    expect(t("zh", "gloss.onlyZh")).toBe("仅有中文");
  });

  it("the About section says the Chinese interface and glosses are AI-drafted (in both languages)", () => {
    expect(t("en", "about.zh")).toMatch(
      /Chinese interface text and the Chinese meanings were drafted by AI.*not been reviewed by a native speaker/,
    );
    expect(t("zh", "about.zh")).toMatch(/中文释义.*AI.*尚未经母语者审校/);
    expect(read("popup.html")).toContain('data-i18n="about.zh"');
  });

  it("the Dharma Treasure notes say: external site, not copied or shown, not affiliated", () => {
    for (const key of ["dt.noteSearch", "dt.noteHome"] as const) {
      expect(t("en", key), key).toMatch(
        /external website.*does not copy or show its content.*not affiliated/s,
      );
      expect(t("zh", key), key).toMatch(/外部网站.*不复制、不显示其内容.*没有任何关联/s);
    }
    expect(t("en", "dt.noteSearch")).toMatch(/sends the word to that website only when you click/);
    expect(t("zh", "dt.noteSearch")).toMatch(/只有在你点击链接时/);
  });
});

describe("translate", () => {
  it("fills placeholders and chooses the English plural", () => {
    expect(t("en", "summary.words", { n: 1, list: "a", more: "", verdict: "V." })).toBe(
      "Colloquial Tibetan: 1 word: a. V.",
    );
    expect(t("en", "summary.words", { n: 2, list: "a, b", more: "", verdict: "V." })).toBe(
      "Colloquial Tibetan: 2 words: a, b. V.",
    );
    expect(t("zh", "summary.words", { n: 2, list: "a、b", more: "", verdict: "V。" })).toBe(
      "拉萨口语藏语：共 2 个词：a、b。V。",
    );
  });

  it("leaves an unknown placeholder visible", () => {
    expect(fill("a {x} {y}", { x: 1 })).toBe("a 1 {y}");
  });

  it("parseRich only knows <b>", () => {
    expect(parseRich("a <b>b</b> c <i>d</i>")).toEqual([
      { tag: null, text: "a " },
      { tag: "b", text: "b" },
      { tag: null, text: " c <i>d</i>" },
    ]);
  });
});

describe("choosing the language", () => {
  it("zh* is Chinese, everything else English", () => {
    for (const tag of ["zh", "zh-CN", "zh_CN", "zh-Hans", "zh-TW", "zh-Hant-HK", "ZH-cn"]) {
      expect(langOfTag(tag), tag).toBe("zh");
    }
    for (const tag of ["en", "en-US", "de", "bo", "", "zhx", "fr-zh", undefined, null]) {
      expect(langOfTag(tag), String(tag)).toBe("en");
    }
  });

  it("auto follows the browser; an explicit choice wins", () => {
    expect(LANG_SETTINGS).toEqual(["auto", "en", "zh"]);
    expect(resolveLang("auto", "zh-CN")).toBe("zh");
    expect(resolveLang("auto", "en-GB")).toBe("en");
    expect(resolveLang("auto", undefined)).toBe("en");
    expect(resolveLang("en", "zh-CN")).toBe("en");
    expect(resolveLang("zh", "en-GB")).toBe("zh");
    expect(HTML_LANG).toEqual({ en: "en", zh: "zh-Hans" });
  });
});
