import { STATUSES, type LexiconEntry, type SourceInfo, type VariantRow } from "./types.js";

export interface ValidationIssue {
  file: string;
  id: string;
  message: string;
}

const TIBETAN = /[ༀ-࿿]/;

function checkCommon(
  file: string,
  id: string,
  row: { source: string; license: string; status: string; dialect: string },
  sources: Map<string, SourceInfo>,
  issues: ValidationIssue[],
): void {
  if (!id) issues.push({ file, id, message: "missing id" });
  if (!row.dialect) issues.push({ file, id, message: "missing dialect" });
  if (!(STATUSES as readonly string[]).includes(row.status)) {
    issues.push({ file, id, message: `invalid status "${row.status}"` });
  }
  const src = sources.get(row.source);
  if (!src) {
    issues.push({
      file,
      id,
      message: `unknown source "${row.source}" (register it in data/sources.tsv)`,
    });
  } else if (src.license !== row.license) {
    issues.push({
      file,
      id,
      message: `license "${row.license}" does not match source "${row.source}" license "${src.license}"`,
    });
  }
}

function checkTibetan(
  file: string,
  id: string,
  field: string,
  value: string,
  issues: ValidationIssue[],
): void {
  if (!value) {
    issues.push({ file, id, message: `empty ${field}` });
    return;
  }
  if (value.normalize("NFC") !== value) issues.push({ file, id, message: `${field} is not NFC` });
  if (!TIBETAN.test(value)) issues.push({ file, id, message: `${field} contains no Tibetan` });
}

export function validateSources(rows: SourceInfo[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const seen = new Set<string>();
  for (const s of rows) {
    if (seen.has(s.id)) issues.push({ file: "sources.tsv", id: s.id, message: "duplicate id" });
    seen.add(s.id);
    if (!s.license) issues.push({ file: "sources.tsv", id: s.id, message: "missing license" });
  }
  return issues;
}

export function validateVariants(rows: VariantRow[], sources: SourceInfo[]): ValidationIssue[] {
  const file = "orthography/variants.tsv";
  const srcMap = new Map(sources.map((s) => [s.id, s]));
  const issues: ValidationIssue[] = [];
  const ids = new Set<string>();
  const pairs = new Set<string>();
  for (const r of rows) {
    if (ids.has(r.id)) issues.push({ file, id: r.id, message: "duplicate id" });
    ids.add(r.id);
    const key = `${r.dialect}\u0000${r.variant}`;
    if (pairs.has(key))
      issues.push({ file, id: r.id, message: `duplicate variant "${r.variant}"` });
    pairs.add(key);
    checkCommon(file, r.id, r, srcMap, issues);
    checkTibetan(file, r.id, "variant", r.variant, issues);
    checkTibetan(file, r.id, "standard", r.standard, issues);
    if (r.status === "native-verified") {
      issues.push({
        file,
        id: r.id,
        message:
          "variants.tsv rows cannot be native-verified without a reviewer column; use the review workflow",
      });
    }
  }
  return issues;
}

export function validateLexicon(
  file: string,
  entries: LexiconEntry[],
  sources: SourceInfo[],
): ValidationIssue[] {
  const srcMap = new Map(sources.map((s) => [s.id, s]));
  const issues: ValidationIssue[] = [];
  const ids = new Set<string>();
  for (const e of entries) {
    if (ids.has(e.id)) issues.push({ file, id: e.id, message: "duplicate id" });
    ids.add(e.id);
    checkCommon(file, e.id, e, srcMap, issues);
    checkTibetan(file, e.id, "word", e.word, issues);
    if (!e.pronunciation || typeof e.pronunciation.thl !== "string" || !e.pronunciation.thl) {
      issues.push({ file, id: e.id, message: "missing pronunciation.thl" });
    } else if (
      !Array.isArray(e.pronunciation.tones) ||
      e.pronunciation.tones.some((t) => t !== "H" && t !== "L")
    ) {
      issues.push({ file, id: e.id, message: "pronunciation.tones must be an array of H/L" });
    }
    if (e.status === "native-verified" && (!e.reviewer || !e.reviewed_at)) {
      issues.push({
        file,
        id: e.id,
        message: "native-verified entries need reviewer and reviewed_at",
      });
    }
  }
  return issues;
}
