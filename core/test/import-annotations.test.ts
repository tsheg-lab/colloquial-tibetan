/**
 * Tests for scripts/import-annotations.ts. They merge into a temporary copy of the lexicon,
 * never into the real data/ folder.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
} from "../../scripts/import-annotations.js";
import { loadSources } from "../../scripts/build-data.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "../..");
const fixture = join(root, "scripts/fixtures/sample-export.json");
const realLexicon = join(DEFAULT_LEXICON_DIR, "lhasa.jsonl");
const sha = (p: string): string => createHash("sha256").update(readFileSync(p)).digest("hex");

let tmp: string;
let realHash: string;

const readLexicon = (dir: string): LexiconEntry[] =>
  readFileSync(lexiconPath(dir, "lhasa"), "utf8")
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l) as LexiconEntry);

/** A fresh temp lexicon dir holding a copy of the real lhasa.jsonl. */
function tempLexicon(name: string): string {
  const dir = join(tmp, name);
  mkdirSync(dir, { recursive: true });
  copyFileSync(realLexicon, lexiconPath(dir, "lhasa"));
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
    expect(entries.length).toBe(rep?.added.length);
    expect(entries.every((e) => e.status === "needs-native-review")).toBe(true);
    expect(entries.some((e) => e.status === "native-verified")).toBe(false);
    expect(entries.every((e) => e.reviewer === undefined && e.reviewed_at === undefined)).toBe(
      true,
    );
    expect(entries.every((e) => e.source === "ct-annotation")).toBe(true);
    expect(entries.every((e) => e.license === "CC-BY-SA-4.0" && e.dialect === "lhasa")).toBe(true);
    // ids are sequential and the file is sorted by id
    const ids = entries.map((e) => e.id);
    expect(ids).toEqual([...ids].sort());
    expect(ids[0]).toBe("lhasa-000001");
    expect(new Set(ids).size).toBe(ids.length);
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
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(readFileSync(realLexicon, "utf8"));
  });

  it("a native speaker's file verifies entries; a later different native file conflicts", () => {
    const dir = tempLexicon("native");
    const file = parseAnnotationFile(readFileSync(fixture, "utf8"));
    const nativePath = join(tmp, "native.json");
    writeFileSync(nativePath, toJson({ ...file, native_speaker: true, reviewer: "real-native" }));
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
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(readFileSync(realLexicon, "utf8"));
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
    expect(readFileSync(lexiconPath(dir, "lhasa"), "utf8")).toBe(readFileSync(realLexicon, "utf8"));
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
    const path = write("claim.json", { ...base(), native_speaker: true, reviewer: "some-handle" });
    const res = importAnnotationFiles([path], { lexiconDir: dir, dryRun: true });
    const text = formatReport(res.files[0] as never, true);
    expect(text).toContain(
      "WARNING: This file claims native-speaker review by 'some-handle'. Before committing, confirm the handle matches the GitHub author of the PR/issue.",
    );
    const verified = res.files[0]?.report?.verified as number;
    expect(verified).toBeGreaterThan(0);
    expect(text).toContain(`${verified} entries would become native-verified`);
    // The warning appears once, not again among the plain warnings.
    expect(text.match(/claims native-speaker review/g)).toHaveLength(1);
    expect(formatReport(res.files[0] as never)).toContain("entries become native-verified");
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
