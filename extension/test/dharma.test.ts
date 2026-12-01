import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  DHARMA_TREASURE_ORIGIN,
  DHARMA_TREASURE_SEARCH,
  dharmaTreasureLink,
  validTemplate,
} from "../src/dharma";

/** The example result URL the project owner sent (the meaning of "23" is not known). */
const OWNER_EXAMPLE =
  "https://dict.dharma-treasure.org/entry/23/%E0%BD%A0%E0%BD%91%E0%BD%B4%E0%BD%82/%E0%BD%A0%E0%BD%91%E0%BD%B4%E0%BD%82";

describe("Dharma Treasure link: the shipped template", () => {
  it("gives exactly the owner's example URL for འདུག, in both languages", () => {
    expect(dharmaTreasureLink("འདུག", "zh")).toEqual({ href: OWNER_EXAMPLE, direct: true });
    expect(dharmaTreasureLink("འདུག", "en")).toEqual({ href: OWNER_EXAMPLE, direct: true });
    expect(decodeURIComponent(OWNER_EXAMPLE)).toBe(
      "https://dict.dharma-treasure.org/entry/23/འདུག/འདུག",
    );
  });

  it("is on the site's own origin and has a word placeholder", () => {
    for (const template of Object.values(DHARMA_TREASURE_SEARCH)) {
      expect(validTemplate(template)).toBe(true);
    }
  });

  it("encodes a multi-syllable word with its tsheg, and the NFC form of the word", () => {
    expect(dharmaTreasureLink("ཡོད་རེད", "en").href).toBe(
      `${DHARMA_TREASURE_ORIGIN}entry/23/${encodeURIComponent("ཡོད་རེད")}/${encodeURIComponent("ཡོད་རེད")}`,
    );
    expect(dharmaTreasureLink("ཡོད་རེད", "en").href).toContain("%E0%BC%8B"); // the tsheg U+0F0B
    // U+0F73 is not NFC (NFC writes it as U+0F71 U+0F72): the word is sent in its NFC form.
    const nfd = "\u0F40\u0F73";
    expect(nfd.normalize("NFC")).not.toBe(nfd);
    expect(dharmaTreasureLink(nfd, "zh").href).toBe(
      dharmaTreasureLink(nfd.normalize("NFC"), "zh").href,
    );
  });
});

describe("Dharma Treasure link: URL builder", () => {
  it("substitutes the URL-encoded word into the template (every placeholder)", () => {
    const t = { zh: `${DHARMA_TREASURE_ORIGIN}search?q={word}&x={word}`, en: null };
    const enc = encodeURIComponent("ཆོས");
    expect(dharmaTreasureLink("ཆོས", "zh", t)).toEqual({
      href: `${DHARMA_TREASURE_ORIGIN}search?q=${enc}&x=${enc}`,
      direct: true,
    });
  });

  it("picks the template of the meaning language", () => {
    const t = {
      zh: `${DHARMA_TREASURE_ORIGIN}zh/{word}`,
      en: `${DHARMA_TREASURE_ORIGIN}en/{word}`,
    };
    expect(dharmaTreasureLink("ཀ", "zh", t).href).toBe(`${DHARMA_TREASURE_ORIGIN}zh/%E0%BD%80`);
    expect(dharmaTreasureLink("ཀ", "en", t).href).toBe(`${DHARMA_TREASURE_ORIGIN}en/%E0%BD%80`);
  });

  it("falls back to the home page (not direct) when no template is set", () => {
    const none = { zh: null, en: null };
    expect(dharmaTreasureLink("ཀ", "zh", none)).toEqual({
      href: DHARMA_TREASURE_ORIGIN,
      direct: false,
    });
    // Only the template of the chosen language counts.
    const onlyEn = { zh: null, en: `${DHARMA_TREASURE_ORIGIN}x/{word}` };
    expect(dharmaTreasureLink("ཀ", "zh", onlyEn).direct).toBe(false);
    expect(dharmaTreasureLink("ཀ", "en", onlyEn).direct).toBe(true);
  });

  it("ignores a template that is on another site or has no placeholder", () => {
    for (const bad of [
      "https://example.com/{word}",
      "http://dict.dharma-treasure.org/{word}",
      "https://dict.dharma-treasure.org.evil.example/{word}",
      `${DHARMA_TREASURE_ORIGIN}no-placeholder`,
      "",
    ]) {
      expect(validTemplate(bad), bad).toBe(false);
      expect(dharmaTreasureLink("ཀ", "en", { zh: bad, en: bad })).toEqual({
        href: DHARMA_TREASURE_ORIGIN,
        direct: false,
      });
    }
  });
});

describe("Dharma Treasure: nothing is fetched by the extension", () => {
  it("no source file fetches, and the manifest has no host permission", () => {
    const src = ["dharma", "render", "popover", "content", "popup", "lookup", "settings"]
      .map((f) => readFileSync(new URL(`../src/${f}.ts`, import.meta.url), "utf8"))
      .join("\n");
    expect(src).not.toMatch(/\bfetch\s*\(|XMLHttpRequest|sendBeacon|new WebSocket|new EventSource/);
    // The host appears only in dharma.ts (the one place), as the link's origin.
    for (const f of ["render", "popover", "content", "popup", "lookup", "settings"]) {
      expect(readFileSync(new URL(`../src/${f}.ts`, import.meta.url), "utf8")).not.toMatch(
        /dharma-treasure\.org/,
      );
    }
    const manifest = JSON.parse(
      readFileSync(new URL("../public/manifest.json", import.meta.url), "utf8"),
    ) as Record<string, unknown>;
    expect(manifest.permissions).toEqual(["storage"]);
    expect(manifest).not.toHaveProperty("host_permissions");
  });
});
