import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS, sanitize } from "../src/settings";

describe("settings", () => {
  it("defaults: enabled, hover on, Alt required", () => {
    expect(DEFAULT_SETTINGS).toEqual({ enabled: true, hover: true, hoverModifier: "alt" });
    expect(sanitize(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(sanitize(null)).toEqual(DEFAULT_SETTINGS);
    expect(sanitize("x")).toEqual(DEFAULT_SETTINGS);
    expect(sanitize({})).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid values", () => {
    expect(sanitize({ enabled: false, hover: false, hoverModifier: "none" })).toEqual({
      enabled: false,
      hover: false,
      hoverModifier: "none",
    });
  });

  it("accepts every hover key: alt, shift, ctrl, none", () => {
    for (const hoverModifier of ["alt", "shift", "ctrl", "none"] as const) {
      expect(sanitize({ hoverModifier }).hoverModifier).toBe(hoverModifier);
    }
  });

  it("replaces invalid values by the default", () => {
    expect(sanitize({ enabled: "yes", hover: 1, hoverModifier: "meta" })).toEqual(DEFAULT_SETTINGS);
  });
});
