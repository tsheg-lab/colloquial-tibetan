import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, activeLang, sanitize } from "../src/settings";

describe("settings", () => {
  it("defaults: enabled, hover on, Alt required, language follows the browser, link shown", () => {
    expect(DEFAULT_SETTINGS).toEqual({
      enabled: true,
      hover: true,
      hoverModifier: "alt",
      meaningLang: "auto",
      showDharmaLink: true,
    });
    expect(sanitize(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(sanitize(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitize("x")).toEqual(DEFAULT_SETTINGS);
    expect(sanitize({})).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid values", () => {
    expect(
      sanitize({
        enabled: false,
        hover: false,
        hoverModifier: "none",
        meaningLang: "zh",
        showDharmaLink: false,
      }),
    ).toEqual({
      enabled: false,
      hover: false,
      hoverModifier: "none",
      meaningLang: "zh",
      showDharmaLink: false,
    });
  });

  it("accepts every hover key: alt, shift, ctrl, none", () => {
    for (const hoverModifier of ["alt", "shift", "ctrl", "none"] as const) {
      expect(sanitize({ hoverModifier }).hoverModifier).toBe(hoverModifier);
    }
  });

  it("replaces invalid values by the default", () => {
    expect(
      sanitize({
        enabled: "yes",
        hover: 1,
        hoverModifier: "meta",
        meaningLang: "bo",
        showDharmaLink: "no",
      }),
    ).toEqual(DEFAULT_SETTINGS);
  });

  it("accepts every meaning language: auto, en, zh", () => {
    for (const meaningLang of ["auto", "en", "zh"] as const) {
      expect(sanitize({ meaningLang }).meaningLang).toBe(meaningLang);
    }
  });

  it("old stored settings (without the new fields) get the new defaults", () => {
    expect(sanitize({ enabled: false, hover: true, hoverModifier: "shift" })).toEqual({
      enabled: false,
      hover: true,
      hoverModifier: "shift",
      meaningLang: "auto",
      showDharmaLink: true,
    });
  });

  it("the active language: auto follows the browser UI language, otherwise the choice", () => {
    expect(activeLang({ meaningLang: "auto" }, "zh-CN")).toBe("zh");
    expect(activeLang({ meaningLang: "auto" }, "zh-TW")).toBe("zh");
    expect(activeLang({ meaningLang: "auto" }, "en-US")).toBe("en");
    expect(activeLang({ meaningLang: "auto" }, "de")).toBe("en");
    expect(activeLang({ meaningLang: "en" }, "zh-CN")).toBe("en");
    expect(activeLang({ meaningLang: "zh" }, "en-US")).toBe("zh");
  });
});
