import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (p: string): Record<string, unknown> =>
  JSON.parse(readFileSync(new URL(p, import.meta.url), "utf8")) as Record<string, unknown>;

describe("manifest", () => {
  const m = read("../public/manifest.json") as {
    manifest_version: number;
    version: string;
    permissions: string[];
    content_scripts: { matches: string[]; all_frames: boolean; run_at: string; js: string[] }[];
  } & Record<string, unknown>;
  const pkg = read("../package.json") as { version: string };

  it("is Manifest V3 with the package version", () => {
    expect(m.manifest_version).toBe(3);
    expect(m.version).toBe(pkg.version);
  });

  it("asks for the storage permission only; no background, CSP override or host_permissions key", () => {
    expect(m.permissions).toEqual(["storage"]);
    for (const k of [
      "host_permissions",
      "optional_host_permissions",
      "background",
      "content_security_policy",
    ]) {
      expect(m).not.toHaveProperty(k);
    }
  });

  it("injects one classic content script at idle, top frame only", () => {
    expect(m.content_scripts).toEqual([
      { matches: ["<all_urls>"], js: ["content.js"], run_at: "document_idle", all_frames: false },
    ]);
  });
});
