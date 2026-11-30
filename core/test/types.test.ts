import { describe, expect, it } from "vitest";
import { STATUSES } from "../src/index.js";

describe("types", () => {
  it("lists all four statuses", () => {
    expect(STATUSES).toEqual(["seed", "auto", "needs-native-review", "native-verified"]);
  });
});
