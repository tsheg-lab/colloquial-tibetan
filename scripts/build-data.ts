/**
 * Compile data/ (TSV + JSONL, CC BY-SA 4.0) into core/src/generated/*.json and validate it.
 *   pnpm data:build          write generated files
 *   pnpm data:check          fail if generated files are stale or data is invalid
 */
import { readFileSync, readdirSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { join, dirname, relative } from "node:path";
import { fileURLToPath } from "node:url";
import {
  DataFileError,
  parseTsv,
  validateLexicon,
  validateSources,
  validateVariants,
  type LexiconEntry,
  type SourceInfo,
  type VariantRow,
  type ValidationIssue,
} from "../core/src/index.js";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "data");
const outDir = join(root, "core/src/generated");
const check = process.argv.includes("--check");

export function loadSources(): SourceInfo[] {
  return parseTsv(
    readFileSync(join(dataDir, "sources.tsv"), "utf8"),
    "data/sources.tsv",
  ) as unknown as SourceInfo[];
}

export function loadVariants(): VariantRow[] {
  return parseTsv(
    readFileSync(join(dataDir, "orthography/variants.tsv"), "utf8"),
    "data/orthography/variants.tsv",
  ) as unknown as VariantRow[];
}

export function loadLexiconFile(path: string): LexiconEntry[] {
  return readFileSync(path, "utf8")
    .split("\n")
    .filter((l) => l.trim() !== "")
    .map((l, i) => {
      try {
        return JSON.parse(l) as LexiconEntry;
      } catch (e) {
        throw new DataFileError(
          relative(root, path),
          i + 1,
          `invalid JSON: ${(e as Error).message}`,
        );
      }
    });
}

function main(): void {
  const sources = loadSources();
  const variants = loadVariants();
  const lexDir = join(dataDir, "lexicon");
  const issues: ValidationIssue[] = [
    ...validateSources(sources),
    ...validateVariants(variants, sources),
  ];
  const lexicon: LexiconEntry[] = [];
  for (const f of readdirSync(lexDir)
    .filter((f) => f.endsWith(".jsonl"))
    .sort()) {
    const entries = loadLexiconFile(join(lexDir, f));
    issues.push(...validateLexicon(`lexicon/${f}`, entries, sources));
    lexicon.push(...entries);
  }
  const errors = issues.filter((i) => i.severity === "error");
  const warnings = issues.filter((i) => i.severity === "warning");
  for (const i of warnings) console.warn(`warning: data/${i.file} [${i.id}]: ${i.message}`);
  if (errors.length) {
    for (const i of errors) console.error(`error: data/${i.file} [${i.id}]: ${i.message}`);
    console.error(`${errors.length} data error(s), ${warnings.length} warning(s).`);
    process.exit(1);
  }
  if (warnings.length) console.warn(`${warnings.length} data warning(s) (not failing).`);
  const outputs: Record<string, unknown> = {
    "sources.json": sources,
    "variants.json": variants,
    "lexicon.json": lexicon,
  };
  if (!existsSync(outDir)) mkdirSync(outDir, { recursive: true });
  let stale = false;
  for (const [name, value] of Object.entries(outputs)) {
    const path = join(outDir, name);
    const text = JSON.stringify(value, null, 1) + "\n";
    if (check) {
      if (!existsSync(path) || readFileSync(path, "utf8") !== text) {
        console.error(`core/src/generated/${name} is stale; run pnpm data:build`);
        stale = true;
      }
    } else {
      writeFileSync(path, text);
    }
  }
  if (stale) process.exit(1);
  console.log(
    `${check ? "checked" : "built"}: ${sources.length} sources, ${variants.length} variants, ${lexicon.length} lexicon entries`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  try {
    main();
  } catch (e) {
    if (!(e instanceof DataFileError)) throw e;
    console.error(`error: ${e.message}`);
    process.exit(1);
  }
}
