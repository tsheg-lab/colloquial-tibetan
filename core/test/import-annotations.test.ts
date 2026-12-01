/**
 * Tests for scripts/import-annotations.ts. They merge into a temporary directory seeded with a
 * small fixture lexicon (ids with gaps), never into the real data/ folder, and they do not depend
 * on what the real lexicon contains: it grows with every contribution.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { ANNOTATION_SOURCE } from "../src/index.js";
import {
  parseAnnotationFile,
  toCsv,
  toJson,
  validateLexicon,
  type LexiconEntry,
} from "../src/index.js";
import {
  DEFAULT_LEXICON_DIR,
  MAX_FILE_BYTES,
  formatReport,
  importAnnotationFiles,
  lexiconPath,
  rebuildDerivedFiles,
  serializeLexicon,
} from "../../scripts/import-annotations.js";
import { loadSources } from "../../scripts/build-data.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const fixture = join(root, "scripts/fixtures/sample-export.json");
const realLexicon = join(DEFAULT_LEXICON_DIR, "lhasa.jsonl");

/**
 * The lexicon every test starts from: six entries whose ids have gaps (1, 2, 3, 5, 9, 12), so a
 * new id has to be 13 (highest + 1), not 7 (count + 1) and not a gap. None of the words is in
 * the sample export.
 */
const FIXTURE_WORDS: [number, string, string, string[]][] = [
  [1, "ཁ་ལག", "khalag", ["H", "L"]],
  [2, "ཡི་གེ", "yige", ["L", "L"]],
  [3, "སློབ་གྲྭ", "lobda", ["H", "L"]],
  [5, "ཤིང་ཁང", "shingkhang", ["H", "H"]],
  [9, "ཁྱིམ", "khyim", ["H"]],
  [12, "ལམ་ཁ", "lamkha", ["L", "H"]],
];
const fixtureEntries: LexiconEntry[] = FIXTURE_WORDS.map(([n, word, thl, tones]) => ({
  id: `lhasa-${String(n).padStart(6, "0")}`,
  word,
  dialect: "lhasa",
  pronunciation: { thl, tones: tones as LexiconEntry["pronunciation"]["tones"] },
  gloss_en: "",
  source: "ct-draft",
  license: "CC-BY-SA-4.0",
  status: "needs-native-review",
}));
const fixtureText = serializeLexicon(fixtureEntries);
const sha = (p: string): string => createHash("sha256").update(readFileSync(p)).digest("hex");

let tmp: string;
let realHash: string;

const readLexicon = (dir: string): LexiconEntry[] =>
  readFileSync(lexiconPath(dir, "lhasa"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as LexiconEntry);

/** A fresh temp lexicon dir holding the fixture lexicon. */
function tempLexicon(name: string): string {
  const dir = join(tmp, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(lexiconPath(dir, "lhasa"), fixtureText);
  return dir;
}

beforeAll(() => {
  tmp = mkdtempSync(join(tmpdir(), "ct-import-"));
  realHash = sha(realLexicon);
});

afterAll(() => {
  rmSync(tmp, { recursive: true, force: true });
  // The tests must never have touched the real lexicon.
  expect(sha(realLexicon)).toBe(realHash);
});

describe("sample export fixture", () => {
  const file = parseAnnotationFile(readFileSync(fixture, "utf8"));

  it("is a valid export with at least 50 items from a non-native example reviewer", () => {
    expect(file.items.length).toBeGreaterThanOrEqual(50);
    expect(file.reviewer).toBe("example-reviewer");
    expect(file.native_speaker).toBe(false);
    const verdicts = new Set(file.items.map((i) => i.verdict));
    expect([...verdicts].sort()).toEqual(["right", "skip", "wrong"]);
    expect(file.items.some((i) => i.input)).toBe(true);
  });

  it("is stable under toJson / parse (the committed file is what the annotator would write)", () => {
    expect(JSON.parse(toJson(file))).toEqual(JSON.parse(readFileSync(fixture, "utf8")));
  });
});

describe("importAnnotationFiles", () => {
  it("merges the fixture into a temp copy: everything needs-native-review, nothing verified", () => {
    const dir = tempLexicon("merge");
    const res = importAnnotationFiles([fixture], { lexiconDir: dir });
    expect(res.ok).toBe(true);
    expect(res.written).toEqual([lexiconPath(dir, "lhasa")]);
    const rep = res.files[0]?.report;
    expect(rep?.added.length).toBeGreaterThanOrEqual(50 - 5);
    expect(rep?.verified).toBe(0);
    expect(rep?.conflicts).toHaveLength(0);
    expect(rep?.issues).toEqual([]);

    const entries = readLexicon(dir);
    expect(entries.length).toBe(fixtureEntries.length + (rep?.added.length ?? 0));
    expect(entries.slice(0, fixtureEntries.length)).toEqual(fixtureEntries);
    const added = entries.slice(fixtureEntries.length);
    expect(added.every((e) => e.status === "needs-native-review")).toBe(true);
    expect(entries.some((e) => e.status === "native-verified")).toBe(false);
    expect(added.every((e) => e.reviewer === undefined && e.reviewed_at === undefined)).toBe(true);
    expect(added.every((e) => e.source === ANNOTATION_SOURCE)).toBe(true);
    expect(added.every((e) => e.license === "CC-BY-SA-4.0" && e.dialect === "lhasa")).toBe(true);
    // the file is sorted by id and ids are unique
    const ids = entries.map((e) => e.id);
    expect(ids).toEqual([...ids].sort());
    expect(new Set(ids).size).toBe(ids.length);
    // new ids continue after the highest id (12), they neither reuse a gap nor start at count + 1
    expect(added.map((e) => e.id)[0]).toBe("lhasa-000013");
    expect(added.map((e) => e.id)).toEqual(
      added.map((_e, i) => `lhasa-${String(13 + i).padStart(6, "0")}`),
    );
    // the variant spelling in the fixture was stored under its standard spelling
    expect(entries.some((e) => e.word === "ཡོད་རེད")).toBe(true);
    // the result passes the same validation as `pnpm data:build`
    expect(validateLexicon("lexicon/lhasa.jsonl", entries, loadSources())).toEqual([]);
  });

  it("is idempotent: importing the same file again changes nothing", () => {
    const dir = tempLexicon("idempotent");
    importAnnotationFiles([fixture], { lexiconDir: dir });
    const first = readFileSync(lexiconPath(dir, "lhasa"), "utf8");
    const again = importAnnotationFiles([fixture], { lexiconDir: dir });
    expect(again.ok).toBe(true);
    expect(again.files[0]?.report?.added).toHaveLength(0);
    expect(again.files[0]?.report?.updated).toHaveLength(0);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(first);
  });

  it("imports the CSV export of the same data identically to the JSON", () => {
    const file = parseAnnotationFile(readFileSync(fixture, "utf8"));
    const csvPath = join(tmp, "fixture.csv");
    writeFileSync(csvPath, toCsv(file));
    const a = tempLexicon("from-json");
    const b = tempLexicon("from-csv");
    importAnnotationFiles([fixture], { lexiconDir: a });
    importAnnotationFiles([csvPath], { lexiconDir: b });
    expect(readFileSync(lexiconPath(b, "lhasa"), "utf8")).toBe(
      readFileSync(lexiconPath(a, "lhasa"), "utf8"),
    );
  });

  it("dry run writes nothing", () => {
    const dir = tempLexicon("dry");
    const before = readFileSync(lexiconPath(dir, "lhasa"), "utf8");
    const res = importAnnotationFiles([fixture], { lexiconDir: dir, dryRun: true });
    expect(res.ok).toBe(true);
    expect(res.written).toEqual([]);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(before);
  });

  it("rejects a dialect the lexicon does not support and writes nothing", () => {
    const dir = tempLexicon("dialect");
    const file = parseAnnotationFile(readFileSync(fixture, "utf8"));
    const amdoPath = join(tmp, "amdo.json");
    writeFileSync(amdoPath, toJson({ ...file, dialect: "amdo" }));
    const res = importAnnotationFiles([amdoPath], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/dialect must be one of: lhasa/);
    expect(existsSync(lexiconPath(dir, "amdo"))).toBe(false);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(fixtureText);
  });

  it("a native speaker's file verifies entries; a later different native file conflicts", () => {
    const dir = tempLexicon("native");
    const file = parseAnnotationFile(readFileSync(fixture, "utf8"));
    const nativePath = join(tmp, "native.json");
    writeFileSync(
      nativePath,
      toJson({ ...file, native_speaker: true, reviewer_variety: "lhasa", reviewer: "real-native" }),
    );
    const r1 = importAnnotationFiles([fixture, nativePath], { lexiconDir: dir });
    expect(r1.ok).toBe(true);
    // first the non-native file adds, then the native file upgrades the same entries
    expect(r1.files[0]?.report?.verified).toBe(0);
    expect(r1.files[1]?.report?.updated.length).toBeGreaterThan(0);
    expect(r1.files[1]?.report?.verified).toBeGreaterThan(0);
    const verified = readLexicon(dir).filter((e) => e.status === "native-verified");
    expect(verified.length).toBeGreaterThan(0);
    expect(verified.every((e) => e.reviewer === "real-native" && e.reviewed_at)).toBe(true);

    // another native reviewer disagrees on the corrected words: conflicts, nothing overwritten
    const other = {
      ...file,
      native_speaker: true,
      reviewer_variety: "lhasa-diaspora" as const,
      reviewer: "other-native",
      items: file.items
        .filter((i) => i.verdict === "wrong" && i.corrected)
        .map((i) => ({
          ...i,
          corrected: i.corrected ? { thl: i.corrected.thl + "z", tones: i.corrected.tones } : null,
        })),
    };
    const otherPath = join(tmp, "other.json");
    writeFileSync(otherPath, toJson(other));
    const before = readFileSync(lexiconPath(dir, "lhasa"), "utf8");
    const r2 = importAnnotationFiles([otherPath], { lexiconDir: dir });
    expect(r2.ok).toBe(true);
    expect(r2.files[0]?.report?.conflicts.length).toBe(other.items.length);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(before);
    expect(formatReport(r2.files[0] as never)).toMatch(/conflict/);
  });

  it("an invalid file fails the whole import and writes nothing", () => {
    const dir = tempLexicon("invalid");
    const bad = join(tmp, "bad.json");
    const text = readFileSync(fixture, "utf8").replace(
      "My annotations are released under CC BY-SA 4.0.",
      "I agree",
    );
    writeFileSync(bad, text);
    const res = importAnnotationFiles([fixture, bad, join(tmp, "missing.json")], {
      lexiconDir: dir,
    });
    expect(res.ok).toBe(false);
    expect(res.written).toEqual([]);
    expect(res.files[1]?.error).toMatch(/consent/);
    expect(res.files[2]?.error).toMatch(/cannot read/);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(fixtureText);
  });
});

describe("importAnnotationFiles: review round 1", () => {
  const base = () => JSON.parse(readFileSync(fixture, "utf8")) as Record<string, unknown>;
  const write = (name: string, obj: unknown): string => {
    const p = join(tmp, name);
    writeFileSync(p, typeof obj === "string" ? obj : JSON.stringify(obj));
    return p;
  };
  const withFirstItem = (patch: Record<string, unknown>): Record<string, unknown> => {
    const o = base();
    const items = o.items as Record<string, unknown>[];
    items[0] = { ...items[0], ...patch };
    return o;
  };

  it("rejects a variant spelling as word, naming the normalized form, and writes nothing", () => {
    const dir = tempLexicon("variant");
    const path = write("variant.json", withFirstItem({ word: "ཡོ་རེ" }));
    const res = importAnnotationFiles([path], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toContain('the normalized form is "ཡོད་རེད"');
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(fixtureText);
  });

  it("rejects Latin mixed into a word instead of cleaning it up", () => {
    const dir = tempLexicon("mixed");
    const path = write("mixed.json", withFirstItem({ word: "abcཆུ xyz" }));
    const res = importAnnotationFiles([path], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/items\[0\]\.word.*pure Tibetan/);
  });

  it("rejects a Tibetan-script THL, an email in a note, and a duplicate CSV key", () => {
    const dir = tempLexicon("bad-bits");
    const wrong = write(
      "thl.json",
      withFirstItem({ verdict: "wrong", corrected: { thl: "ཆུབོ", tones: ["H"] } }),
    );
    const mail = write("mail.json", withFirstItem({ note: "jane@example.com" }));
    const csv = toCsv(parseAnnotationFile(readFileSync(fixture, "utf8"))).replace(
      "native_speaker: false;",
      "native_speaker: false; native_speaker: true;",
    );
    const dup = write("dup.csv", csv);
    const res = importAnnotationFiles([wrong, mail, dup], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/corrected\.thl/);
    expect(res.files[1]?.error).toMatch(/email address/);
    expect(res.files[2]?.error).toMatch(/duplicate metadata key/);
  });

  it("rejects a file that is too large before reading it", () => {
    const big = join(tmp, "big.json");
    writeFileSync(big, Buffer.alloc(MAX_FILE_BYTES + 1, 32));
    const res = importAnnotationFiles([big], { lexiconDir: tempLexicon("big") });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/too large/);
  });

  it("the report warns prominently about a native-speaker claim, with counts", () => {
    const dir = tempLexicon("claim");
    const path = write("claim.json", {
      ...base(),
      native_speaker: true,
      reviewer_variety: "lhasa",
      reviewer: "some-handle",
    });
    const res = importAnnotationFiles([path], { lexiconDir: dir, dryRun: true });
    const text = formatReport(res.files[0] as never, true);
    expect(text).toContain(
      "WARNING: This file claims native-speaker review by 'some-handle' (declared accent: lhasa). Before committing, confirm the handle matches the GitHub author of the PR/issue.",
    );
    const verified = res.files[0]?.report?.verified as number;
    expect(verified).toBeGreaterThan(0);
    expect(text).toContain(`${verified} entries would become native-verified`);
    // The warning appears once, not again among the plain warnings.
    expect(text.match(/claims native-speaker review/g)).toHaveLength(1);
    expect(formatReport(res.files[0] as never)).toContain("entries become native-verified");
  });

  it("an Amdo native speaker's file is imported as needs-native-review with the accent", () => {
    const dir = tempLexicon("amdo-native");
    const path = write("amdo-native.json", {
      ...base(),
      native_speaker: true,
      reviewer: "amdo-handle",
      reviewer_variety: "amdo",
    });
    const res = importAnnotationFiles([path], { lexiconDir: dir });
    expect(res.ok).toBe(true);
    expect(res.files[0]?.report?.verified).toBe(0);
    const entries = readLexicon(dir);
    expect(entries.some((e) => e.status === "native-verified")).toBe(false);
    const mine = entries.filter((e) => e.reviewer_variety === "amdo");
    expect(mine.length).toBeGreaterThan(0);
    expect(mine.every((e) => !e.reviewer && !("reviewer_variety_note" in e))).toBe(true);
    const text = formatReport(res.files[0] as never, true);
    expect(text).toContain("(declared accent: amdo)");
    expect(text).toContain("accent: amdo");
    expect(text).toMatch(/0 entries would become native-verified/);
  });

  it("rejects an unknown accent id and writes nothing", () => {
    const dir = tempLexicon("bad-variety");
    const path = write("bad-variety.json", { ...base(), reviewer_variety: "shigatse" });
    const res = importAnnotationFiles([path], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/reviewer_variety must be one of/);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(fixtureText);
  });

  it("the report has no claim warning for a non-native file", () => {
    const res = importAnnotationFiles([fixture], {
      lexiconDir: tempLexicon("noclaim"),
      dryRun: true,
    });
    expect(formatReport(res.files[0] as never, true)).not.toMatch(/WARNING|claims/);
  });
});

describe("pnpm lexicon:import (CLI)", () => {
  const run = (args: string[]) =>
    spawnSync(process.execPath, ["--import", "tsx", "scripts/import-annotations.ts", ...args], {
      cwd: root,
      encoding: "utf8",
    });

  it("exits non-zero on an invalid file and prints why", () => {
    const bad = join(tmp, "cli-bad.json");
    writeFileSync(bad, '{"format":"nope"}');
    const r = run([bad, "--lexicon-dir", tempLexicon("cli-bad")]);
    expect(r.status).toBe(1);
    expect(r.stdout + r.stderr).toMatch(/INVALID/);
    expect(r.stderr).toMatch(/nothing was written/);
  });

  it("exits 2 without files", () => {
    expect(run([]).status).toBe(2);
  });

  it("reports a dry run of the fixture", () => {
    const r = run([fixture, "--dry-run", "--lexicon-dir", tempLexicon("cli-dry")]);
    expect(r.status).toBe(0);
    expect(r.stdout).toMatch(/added \d+, updated 0, unchanged \d+, conflicts 0, skipped \d+/);
    expect(r.stdout).toMatch(/native-verified 0/);
    expect(r.stdout).toMatch(/Dry run/);
  });
});

describe("importAnnotationFiles: review round 2", () => {
  const base = () => JSON.parse(readFileSync(fixture, "utf8")) as Record<string, unknown>;
  const write = (name: string, obj: unknown): string => {
    const p = join(tmp, name);
    writeFileSync(p, typeof obj === "string" ? obj : JSON.stringify(obj));
    return p;
  };
  const item = (patch: Record<string, unknown>): Record<string, unknown> => ({
    word: "ཆོས",
    proposed: { thl: "chö", tones: ["L"] },
    verdict: "right",
    corrected: null,
    note: "",
    reviewed_at: "2026-11-30T10:00:00.000Z",
    ...patch,
  });

  it("starts at lhasa-000001 when there is no lexicon file yet", () => {
    const dir = join(tmp, "no-lexicon");
    const res = importAnnotationFiles([fixture], { lexiconDir: dir });
    expect(res.ok).toBe(true);
    expect(readLexicon(dir)[0]?.id).toBe("lhasa-000001");
  });

  it("a second file continues after the highest id of the first", () => {
    const dir = tempLexicon("two-files");
    const second = write("second.json", {
      ...base(),
      items: [item({ word: "ཁྱི", proposed: { thl: "khyi", tones: ["H"] } })],
    });
    const res = importAnnotationFiles([fixture, second], { lexiconDir: dir });
    expect(res.ok).toBe(true);
    const entries = readLexicon(dir);
    const ids = entries.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(entries.find((e) => e.word === "ཁྱི")?.id).toBe(ids[ids.length - 1]);
  });

  it("a skipped or corrected word the G2P could not analyse is imported (pasted mantra)", () => {
    const dir = tempLexicon("mantra");
    const unparsed = { thl: "", tones: ["L"] };
    const file = write("mantra.json", {
      ...base(),
      items: [
        item({ word: "པདྨེ", proposed: unparsed, verdict: "skip" }),
        item({
          word: "ཧཱུྃ",
          proposed: unparsed,
          verdict: "wrong",
          corrected: { thl: "hung", tones: ["H"] },
        }),
        item({ word: "ཎི", proposed: unparsed, verdict: "wrong" }),
      ],
    });
    const res = importAnnotationFiles([file], { lexiconDir: dir });
    expect(res.ok).toBe(true);
    expect(res.files[0]?.report?.added.map((r) => r.word)).toEqual(["ཧཱུྃ"]);
    expect(readLexicon(dir).at(-1)?.pronunciation.thl).toBe("hung");
  });

  it("rejects a native speaker's non-GitHub handle and a bidi handle, nothing is written", () => {
    const dir = tempLexicon("handles");
    const a = write("h1.json", { ...base(), native_speaker: true, reviewer: "some_one" });
    const b = write("h2.json", { ...base(), reviewer: "bob\u202eevil" });
    const res = importAnnotationFiles([a, b], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/GitHub user name/);
    expect(res.files[1]?.error).toMatch(/not allowed \(\\u202E\)/);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(fixtureText);
  });

  it("the report shows a tone-count warning and still imports the entry", () => {
    const dir = tempLexicon("tonewarn");
    const file = write("tonewarn.json", {
      ...base(),
      items: [
        item({
          word: "པདྨ",
          verdict: "wrong",
          corrected: { thl: "pema", tones: ["H", "L"] },
        }),
      ],
    });
    const res = importAnnotationFiles([file], { lexiconDir: dir, dryRun: true });
    expect(res.ok).toBe(true);
    expect(formatReport(res.files[0] as never)).toMatch(
      /warning པདྨ: 2 tones for 1 written syllable/,
    );
  });

  it("the report never prints raw control characters of a rejected file", () => {
    const dir = tempLexicon("ansi");
    const file = write("ansi.json", {
      ...base(),
      items: [item({ word: "\u001b[2J\u001b[31mPWNED" + "x".repeat(500) })],
    });
    const res = importAnnotationFiles([file], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    const text = formatReport(res.files[0] as never);
    // eslint-disable-next-line no-control-regex
    expect(text).not.toMatch(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f]/);
    expect(text).toContain("\\u001B[2J");
    expect(text.length).toBeLessThan(1500);
  });

  it("a duplicate key in the JSON makes the file invalid", () => {
    const dir = tempLexicon("dupkey");
    const text = readFileSync(fixture, "utf8").replace(
      '"native_speaker": false,',
      '"native_speaker": false,\n  "native_speaker": true,',
    );
    const res = importAnnotationFiles([write("dup.json", text)], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/duplicate key "native_speaker"/);
  });
});

describe("rebuildDerivedFiles (what lexicon:import runs after writing)", () => {
  function fakeRoot(): string {
    const dir = mkdtempSync(join(tmp, "root-"));
    mkdirSync(join(dir, "core/src/generated"), { recursive: true });
    mkdirSync(join(dir, "annotator"), { recursive: true });
    writeFileSync(join(dir, "core/src/generated/lexicon.json"), "[]");
    writeFileSync(join(dir, "core/src/generated/variants.json"), "[]");
    writeFileSync(join(dir, "annotator/annotator.html"), "old");
    return dir;
  }

  it("runs data:build, then annotator:release, and lists the files that changed", () => {
    const dir = fakeRoot();
    const calls: string[] = [];
    const res = rebuildDerivedFiles(dir, (args, cwd) => {
      calls.push(args.join(" "));
      expect(cwd).toBe(dir);
      if (args[0] === "data:build")
        writeFileSync(join(dir, "core/src/generated/lexicon.json"), "[1]");
      else writeFileSync(join(dir, "annotator/annotator.html"), "new");
      return 0;
    });
    expect(calls).toEqual(["data:build", "annotator:release"]);
    expect(res.ok).toBe(true);
    expect(res.changed).toEqual(["annotator/annotator.html", "core/src/generated/lexicon.json"]);
  });

  it("reports no change when the rebuild produces the same files", () => {
    expect(rebuildDerivedFiles(fakeRoot(), () => 0)).toEqual({ ok: true, changed: [] });
  });

  it("fails with an instruction when a step fails, and does not run the next one", () => {
    const calls: string[] = [];
    const res = rebuildDerivedFiles(fakeRoot(), (args) => {
      calls.push(args[0] as string);
      return args[0] === "data:build" ? 1 : 0;
    });
    expect(calls).toEqual(["data:build"]);
    expect(res.ok).toBe(false);
    expect(res.instruction).toMatch(/pnpm data:build.*failed.*pnpm annotator:release/s);
  });
});

describe("importAnnotationFiles: importer nits (#4 to #8)", () => {
  const base = () => JSON.parse(readFileSync(fixture, "utf8")) as Record<string, unknown>;
  const write = (name: string, text: string): string => {
    const p = join(tmp, name);
    writeFileSync(p, text);
    return p;
  };
  const item = (patch: Record<string, unknown>): Record<string, unknown> => ({
    word: "རྡོ་རྗེ",
    proposed: { thl: "dorje", tones: ["H", "L"] },
    verdict: "right",
    corrected: null,
    note: "",
    reviewed_at: "2026-11-30T10:00:00.000Z",
    ...patch,
  });
  const native = (items: Record<string, unknown>[], patch: Record<string, unknown> = {}): string =>
    JSON.stringify({
      ...base(),
      reviewer: "native-reviewer",
      native_speaker: true,
      reviewer_variety: "lhasa",
      items,
      ...patch,
    });
  const seedLexicon = (name: string, note?: string): string => {
    const dir = join(tmp, name);
    mkdirSync(dir, { recursive: true });
    const seed: LexiconEntry = {
      id: "lhasa-000001",
      word: "རྡོ་རྗེ",
      dialect: "lhasa",
      pronunciation: { thl: "doje", tones: ["H", "L"] },
      gloss_en: "",
      source: "ct-draft",
      license: "CC-BY-SA-4.0",
      status: "needs-native-review",
      ...(note ? { note } : {}),
    };
    writeFileSync(lexiconPath(dir, "lhasa"), serializeLexicon([seed]));
    return dir;
  };

  it("#7: verifying an existing entry keeps its note in the written lexicon", () => {
    const dir = seedLexicon("keep-note", "irregular: rules give doje");
    const f = write("keep-note.json", native([item({ note: "family says dorje" })]));
    const res = importAnnotationFiles([f], { lexiconDir: dir });
    expect(res.ok).toBe(true);
    expect(res.files[0]?.report?.verified).toBe(1);
    const e = readLexicon(dir)[0] as LexiconEntry;
    expect(e.status).toBe("native-verified");
    expect(e.pronunciation.thl).toBe("dorje");
    expect(e.note).toBe("family says dorje | previous: irregular: rules give doje");
  });

  it("#4: a word with U+0F37 fails the import and writes nothing", () => {
    const dir = seedLexicon("mark");
    const before = readFileSync(lexiconPath(dir, "lhasa"), "utf8");
    const f = write("mark.json", native([item({ word: "ཆུ་བོ\u0F37" })]));
    const res = importAnnotationFiles([f], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/items\[0\]\.word:.*U\+0F37/);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(before);
  });

  it("#4: an existing lexicon entry with a mark is reported by the merged-lexicon check", () => {
    const dir = join(tmp, "mark-existing");
    mkdirSync(dir, { recursive: true });
    const bad: LexiconEntry = {
      ...(fixtureEntries[0] as LexiconEntry),
      word: "ཁ་ལག\u0F39",
    };
    writeFileSync(lexiconPath(dir, "lhasa"), serializeLexicon([bad]));
    const f = write("mark-existing.json", native([item({})]));
    const res = importAnnotationFiles([f], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/U\+0F39/);
  });

  it("#5: a CSV note starting with a space and = fails the import", () => {
    const dir = seedLexicon("formula");
    const csv = [
      "# license: CC-BY-SA-4.0; consent: My annotations are released under CC BY-SA 4.0.; dialect: lhasa; reviewer: ; native_speaker: false; reviewer_variety: ; exported_at: 2026-11-30T10:05:00.000Z; tool: annotator 0.1.0",
      "word,input,proposed_thl,proposed_tones,verdict,corrected_thl,corrected_tones,note,reviewed_at",
      'རྡོ་རྗེ,,dorje,HL,right,,," =HYPERLINK(""http://x"")",2026-11-30T10:00:00.000Z',
      "",
    ].join("\n");
    const res = importAnnotationFiles([write("formula.csv", csv)], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/column note starts with "=" \(after leading spaces\)/);
  });

  it("#6: a lone surrogate in a note fails the import and writes nothing", () => {
    const dir = seedLexicon("surrogate");
    const before = readFileSync(lexiconPath(dir, "lhasa"), "utf8");
    const text = native([item({ note: "x\ud800y" })]);
    expect(text).toContain("\\ud800");
    const res = importAnnotationFiles([write("surrogate.json", text)], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/items\[0\]\.note: contains a lone UTF-16 surrogate/);
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(before);
  });

  it("#6: a lone surrogate already in the lexicon is reported (like data:check)", () => {
    const dir = join(tmp, "surrogate-existing");
    mkdirSync(dir, { recursive: true });
    const bad: LexiconEntry = { ...(fixtureEntries[0] as LexiconEntry), note: "x\ud800y" };
    writeFileSync(lexiconPath(dir, "lhasa"), serializeLexicon([bad]));
    const res = importAnnotationFiles([write("s2.json", native([item({})]))], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(/note is not well-formed UTF-16/);
  });

  it.each([
    ["a leading @ in the handle", { reviewer: "@native-reviewer" }, /must not start with "@"/],
    ["version 1.0", null, /version must be the integer 1 \(found 1\.0\)/],
    [
      "a future timestamp today",
      { exported_at: "2999-01-01T00:00:00Z" },
      /exported_at is in the future/,
    ],
  ])("#8: %s fails the import", (_n, patch, message) => {
    const dir = seedLexicon("nit");
    let text = native([item({})], patch ?? {});
    if (patch === null) text = text.replace('"version":1', '"version":1.0');
    expect(text).not.toBe(native([item({})]));
    const res = importAnnotationFiles([write("nit.json", text)], { lexiconDir: dir });
    expect(res.ok).toBe(false);
    expect(res.files[0]?.error).toMatch(message);
  });

  it("#8: CSV with native_speaker: TRUE or a spaced header fails the import", () => {
    const dir = seedLexicon("csv-nit");
    const good = [
      "# license: CC-BY-SA-4.0; consent: My annotations are released under CC BY-SA 4.0.; dialect: lhasa; reviewer: native-reviewer; native_speaker: true; reviewer_variety: lhasa; exported_at: 2026-11-30T10:05:00.000Z; tool: annotator 0.1.0",
      "word,input,proposed_thl,proposed_tones,verdict,corrected_thl,corrected_tones,note,reviewed_at",
      "རྡོ་རྗེ,,dorje,HL,right,,,,2026-11-30T10:00:00.000Z",
      "",
    ].join("\n");
    expect(
      importAnnotationFiles([write("ok.csv", good)], { lexiconDir: dir, dryRun: true }).ok,
    ).toBe(true);
    const upper = importAnnotationFiles(
      [write("upper.csv", good.replace("native_speaker: true", "native_speaker: TRUE"))],
      { lexiconDir: dir },
    );
    expect(upper.ok).toBe(false);
    expect(upper.files[0]?.error).toMatch(/native_speaker must be exactly true or false/);
    const spaced = importAnnotationFiles(
      [write("spaced.csv", good.replace("proposed_thl", "proposed thl"))],
      { lexiconDir: dir },
    );
    expect(spaced.ok).toBe(false);
    expect(spaced.files[0]?.error).toMatch(/CSV header must be exactly/);
  });
});
