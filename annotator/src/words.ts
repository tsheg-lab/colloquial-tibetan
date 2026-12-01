/**
 * Word lists for the annotator: the built-in list, text pasted by the user and uploaded files.
 * Pure logic (no DOM) so it can be tested with vitest.
 */
import {
  canonicalWord,
  hasForbiddenMark,
  hasTibetan,
  joinSyllables,
  parseCsvRows,
  segment,
  tokenize,
  wordProblem,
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

/** Upper bound for a single paste or file, to keep the page responsive. */
export const MAX_INPUT_LINES = 20000;

const DIALECT = "lhasa";
const TSHEG = "་";

function unique(words: Iterable<string>): string[] {
  return [...new Set(words)];
}

const norm1 = (text: string): string => defaultNormalizer().normalize(text);

/**
 * The key a word is reviewed under: canonical form (NFC, one tsheg between syllables, no trailing
 * tsheg or shad) that is also its own standard spelling (`normalize(key) === key`), so the
 * exported word is always what the import accepts. Returns "" if the text cannot be such a key
 * (no Tibetan, or anything but Tibetan script left after cleaning).
 */
export function standardForm(text: string): string {
  // Only noise at the ends (spaces, tsheg, shad) may be cut; anything else that is not a
  // syllable or tsheg (Latin, digits, spaces or shad inside) makes the text no word at all.
  const body = norm1(text).replace(/^[\s\u0F0B\u0F0D\u0F0E]+|[\s\u0F0B\u0F0D\u0F0E]+$/g, "");
  if (tokenize(body).some((t) => t.type !== "syllable" && t.type !== "tsheg")) return "";
  let word = canonicalWord(body);
  for (let i = 0; i < 4 && word !== ""; i++) {
    const next = canonicalWord(norm1(word));
    if (next === word) break;
    word = next;
  }
  return wordProblem(word, norm1) === null ? word : "";
}

/** Unique standard spellings of the Lhasa rows of the variant table, in table order. */
export function tableStandards(): string[] {
  return unique(
    variants
      .filter((v) => v.dialect === DIALECT)
      .map((v) => standardForm(v.standard))
      .filter((w) => w !== ""),
  );
}

/** The built-in list: the six test words first, then the table's standards (deduplicated). */
export function builtinWords(): WordEntry[] {
  return unique([...EXTRA_WORDS.map(standardForm), ...tableStandards()]).map((word) => ({
    word,
  }));
}

let dictCache: Set<string> | undefined;

/** Dictionary for segmenting pasted text: table standards, lexicon words and the six test words. */
export function dictionary(): Set<string> {
  if (!dictCache) {
    dictCache = new Set<string>([
      ...tableStandards(),
      ...EXTRA_WORDS.map(standardForm),
      ...lexicon.filter((e) => e.dialect === DIALECT).map((e) => canonicalWord(e.word)),
    ]);
  }
  return dictCache;
}

export interface TextOptions {
  /** Keep single syllables that are not in the dictionary. Default true. */
  includeUnknown?: boolean;
}

export interface TextWords {
  words: WordEntry[];
  /** Whitespace-separated pieces that mix Tibetan with Latin letters or digits, left out. */
  mixed: number;
  /**
   * Pieces of Tibetan text (between spaces and shads) with one of the marks U+0F35, U+0F37 or
   * U+0F39, left out. The lexicon does not accept these marks inside a word, and they are not
   * removed: U+0F39 (tsa -phru) changes the letter it is on, so removing it could turn the text
   * into a different word.
   */
  marked: number;
}

/** Ranges of the whitespace-separated pieces of `text` that mix Tibetan and other letters/digits. */
function mixedRanges(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (const m of text.matchAll(/\S+/g)) {
    const piece = m[0];
    if (/[\u0F00-\u0FFF]/.test(piece) && /(?![\u0F00-\u0FFF])[\p{L}\p{N}]/u.test(piece)) {
      out.push({ start: m.index ?? 0, end: (m.index ?? 0) + piece.length });
    }
  }
  return out;
}

/**
 * Ranges of the pieces of Tibetan text of `text` (cut at spaces and shads) that contain one of the
 * marks U+0F35, U+0F37 or U+0F39: such a piece is never offered as a word, or as part of one.
 */
function markedRanges(text: string): { start: number; end: number }[] {
  const out: { start: number; end: number }[] = [];
  for (const m of text.matchAll(/[^\s\u0F0D-\u0F14]+/g)) {
    if (hasForbiddenMark(m[0]))
      out.push({ start: m.index ?? 0, end: (m.index ?? 0) + m[0].length });
  }
  return out;
}

/**
 * Normalize `text` (Unicode clean-up and variant to standard), cut it into words with the
 * dictionary and return the distinct words in order of first appearance. A word that came from
 * a variant spelling remembers it in `input`. Only pure Tibetan words are returned: a piece of
 * text that glues Latin letters or digits to Tibetan (no space between) is skipped and counted
 * in `mixed`, so it can never turn into a different word. Pieces with the marks U+0F35, U+0F37 or
 * U+0F39 are skipped and counted in `marked` (see `TextWords`).
 */
export function wordsFromTextReport(text: string, opts: TextOptions = {}): TextWords {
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
  const mixedAt = mixedRanges(norm);
  const mixedHit = new Set<number>();
  const markedAt = markedRanges(norm);
  const markedHit = new Set<number>();
  const out = new Map<string, WordEntry>();
  for (const seg of segment(norm, dictionary())) {
    if (seg.type !== "word") continue;
    const piece = mixedAt.findIndex((r) => seg.start >= r.start && seg.start < r.end);
    if (piece !== -1) {
      mixedHit.add(piece);
      continue;
    }
    const marked = markedAt.findIndex((r) => seg.start >= r.start && seg.start < r.end);
    if (marked !== -1) {
      markedHit.add(marked);
      continue;
    }
    if (!seg.inDict && !includeUnknown) continue;
    const word = standardForm(joinSyllables(seg.syllables));
    if (word === "" || out.has(word)) continue;
    const wordEnd = seg.text.endsWith(TSHEG) ? seg.end - 1 : seg.end;
    const hit = replaced.get(seg.start);
    const from = hit && hit.end === wordEnd ? canonicalWord(hit.from) : "";
    out.set(word, from && from !== word ? { word, input: from } : { word });
  }
  return { words: [...out.values()], mixed: mixedHit.size, marked: markedHit.size };
}

/** Like `wordsFromTextReport`, only the words. */
export function wordsFromText(text: string, opts: TextOptions = {}): WordEntry[] {
  return wordsFromTextReport(text, opts).words;
}

/** True if the line holds more than one word's worth of text (spaces or shad between syllables). */
function looksLikeText(line: string): boolean {
  const body = line.replace(/^[\s\u0F0B\u0F0D\u0F0E]+|[\s\u0F0B\u0F0D\u0F0E]+$/g, "");
  return tokenize(body).some((t) => t.type === "space" || t.type === "punct" || t.type === "other");
}

/** One list entry (a line or a CSV cell): normally a single word, normalized. */
function lineReport(raw: string): TextWords {
  if (!hasTibetan(raw)) return { words: [], mixed: 0, marked: 0 };
  if (looksLikeText(raw)) return wordsFromTextReport(raw);
  if (hasForbiddenMark(raw)) return { words: [], mixed: 0, marked: 1 };
  const word = standardForm(raw);
  if (word === "") return { words: [], mixed: 0, marked: 0 };
  const typed = canonicalWord(raw);
  return { words: [typed !== word ? { word, input: typed } : { word }], mixed: 0, marked: 0 };
}

export function wordsFromLine(raw: string): WordEntry[] {
  return lineReport(raw).words;
}

export interface FileWords {
  words: WordEntry[];
  /** Lines or rows without any Tibetan (headers, other text). Blank lines are not counted. */
  ignored: number;
  /** Pieces of text that mix Tibetan with Latin letters or digits and were left out. */
  mixed: number;
  /** Pieces of text with the marks U+0F35, U+0F37 or U+0F39, left out (see `TextWords`). */
  marked: number;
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
  let mixed = 0;
  let marked = 0;
  for (const cell of cells.slice(0, MAX_INPUT_LINES)) {
    const found = lineReport(cell);
    mixed += found.mixed;
    marked += found.marked;
    if (found.words.length === 0 && found.mixed === 0 && found.marked === 0 && cell.trim() !== "") {
      ignored++;
    }
    for (const w of found.words) if (!out.has(w.word)) out.set(w.word, w);
  }
  return { words: [...out.values()], ignored, mixed, marked, truncated };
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
