/**
 * Word lists for the annotator: the built-in list, text pasted by the user and uploaded files.
 * Pure logic (no DOM) so it can be tested with vitest.
 */
import {
  canonicalWord,
  hasTibetan,
  joinSyllables,
  parseCsvRows,
  segment,
  tokenize,
} from "@colloquial-tibetan/core";
import { lexicon, variants } from "@colloquial-tibetan/core/data";
import { defaultNormalizer } from "@colloquial-tibetan/core/default";

/** A word to review. `word` is the standard spelling; `input` the spelling it came from. */
export interface WordEntry {
  word: string;
  input?: string;
}

/** The six words every G2P must get right (see the project spec). Always in the built-in list. */
export const EXTRA_WORDS: readonly string[] = [
  "བཀའ་འགྱུར",
  "དགེ་འདུན",
  "ཨ་མདོ",
  "ཆུ་བོ",
  "སྐད་ཆ",
  "ཆོས",
];

/** Label shown next to the built-in list. Keep it honest: it is not a frequency list. */
export const BUILTIN_LABEL =
  "Words from the draft orthography table: the standard spellings in data/orthography/variants.tsv (machine-assisted, not native-verified), plus six test words. This is not a list of common words.";

/** Upper bound for a single paste or file, to keep the page responsive. */
export const MAX_INPUT_LINES = 20000;

const DIALECT = "lhasa";
const TSHEG = "་";

function unique(words: Iterable<string>): string[] {
  return [...new Set(words)];
}

/** Unique standard spellings of the Lhasa rows of the variant table, in table order. */
export function tableStandards(): string[] {
  return unique(
    variants
      .filter((v) => v.dialect === DIALECT)
      .map((v) => canonicalWord(v.standard))
      .filter((w) => w !== ""),
  );
}

/** The built-in list: the six test words first, then the table's standards (deduplicated). */
export function builtinWords(): WordEntry[] {
  return unique([...EXTRA_WORDS.map(canonicalWord), ...tableStandards()]).map((word) => ({
    word,
  }));
}

let dictCache: Set<string> | undefined;

/** Dictionary for segmenting pasted text: table standards, lexicon words and the six test words. */
export function dictionary(): Set<string> {
  if (!dictCache) {
    dictCache = new Set<string>([
      ...tableStandards(),
      ...EXTRA_WORDS.map(canonicalWord),
      ...lexicon.filter((e) => e.dialect === DIALECT).map((e) => canonicalWord(e.word)),
    ]);
  }
  return dictCache;
}

export interface TextOptions {
  /** Keep single syllables that are not in the dictionary. Default true. */
  includeUnknown?: boolean;
}

/**
 * Normalize `text` (Unicode clean-up and variant to standard), cut it into words with the
 * dictionary and return the distinct words in order of first appearance. A word that came from
 * a variant spelling remembers it in `input`.
 */
export function wordsFromText(text: string, opts: TextOptions = {}): WordEntry[] {
  const includeUnknown = opts.includeUnknown ?? true;
  const { text: norm, changes } = defaultNormalizer().normalizeWithReport(text);
  // Where each replacement ended up in the normalized output.
  const replaced = new Map<number, { end: number; from: string }>();
  let delta = 0;
  for (const c of [...changes].sort((a, b) => a.start - b.start)) {
    const start = c.start + delta;
    replaced.set(start, { end: start + c.to.length, from: c.from });
    delta += c.to.length - (c.end - c.start);
  }
  const out = new Map<string, WordEntry>();
  for (const seg of segment(norm, dictionary())) {
    if (seg.type !== "word") continue;
    if (!seg.inDict && !includeUnknown) continue;
    const word = joinSyllables(seg.syllables);
    if (word === "" || out.has(word)) continue;
    const wordEnd = seg.text.endsWith(TSHEG) ? seg.end - 1 : seg.end;
    const hit = replaced.get(seg.start);
    const from = hit && hit.end === wordEnd ? canonicalWord(hit.from) : "";
    out.set(word, from && from !== word ? { word, input: from } : { word });
  }
  return [...out.values()];
}

/** True if the line holds more than one word's worth of text (spaces or shad between syllables). */
function looksLikeText(line: string): boolean {
  const body = line.replace(/^[\s\u0F0B\u0F0D\u0F0E]+|[\s\u0F0B\u0F0D\u0F0E]+$/g, "");
  return tokenize(body).some((t) => t.type === "space" || t.type === "punct" || t.type === "other");
}

/** One list entry (a line or a CSV cell): normally a single word, normalized. */
export function wordsFromLine(raw: string): WordEntry[] {
  if (!hasTibetan(raw)) return [];
  if (looksLikeText(raw)) return wordsFromText(raw);
  const word = canonicalWord(defaultNormalizer().normalize(raw));
  if (word === "") return [];
  const typed = canonicalWord(raw);
  return [typed !== word ? { word, input: typed } : { word }];
}

export interface FileWords {
  words: WordEntry[];
  /** Lines or rows without any Tibetan (headers, other text). Blank lines are not counted. */
  ignored: number;
  /** True if the file had more than MAX_INPUT_LINES lines and was cut. */
  truncated: boolean;
}

/** `.csv`: first column of every row; anything else: one word per line. */
export function wordsFromFile(name: string, text: string): FileWords {
  const body = text.replace(/^\uFEFF/, "");
  const cells = /\.csv$/i.test(name)
    ? parseCsvRows(body).map((r) => r[0] ?? "")
    : body.split(/\r\n|\n|\r/);
  const truncated = cells.length > MAX_INPUT_LINES;
  const out = new Map<string, WordEntry>();
  let ignored = 0;
  for (const cell of cells.slice(0, MAX_INPUT_LINES)) {
    const found = wordsFromLine(cell);
    if (found.length === 0 && cell.trim() !== "") ignored++;
    for (const w of found) if (!out.has(w.word)) out.set(w.word, w);
  }
  return { words: [...out.values()], ignored, truncated };
}

export interface MergeResult {
  words: WordEntry[];
  added: number;
  duplicates: number;
}

/** Append `incoming` words that are not yet in `current`. */
export function mergeWords(
  current: readonly WordEntry[],
  incoming: readonly WordEntry[],
): MergeResult {
  const seen = new Set(current.map((w) => w.word));
  const words = [...current];
  let added = 0;
  let duplicates = 0;
  for (const w of incoming) {
    if (seen.has(w.word)) {
      duplicates++;
      continue;
    }
    seen.add(w.word);
    words.push(w);
    added++;
  }
  return { words, added, duplicates };
}
