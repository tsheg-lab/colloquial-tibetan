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

  it("replaces invalid values by the default", () => {
    expect(sanitize({ enabled: "yes", hover: 1, hoverModifier: "ctrl" })).toEqual(DEFAULT_SETTINGS);
  });
});
