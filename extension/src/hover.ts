/**
 * Finding the word under the pointer inside one text node. Pure (no DOM), so it is unit-tested.
 *
 * The text is used exactly as it is in the page (no normalization), so offsets stay valid. A
 * zero-width character inside a word therefore splits it; that is accepted for hover.
 */
import { tokenize } from "@colloquial-tibetan/core";
import type { Segment } from "@colloquial-tibetan/core";

/** At most this many syllables on each side of the pointer are looked at. */
const WINDOW = 40;
/**
 * Only this many characters on each side of the pointer are even tokenized, so hovering in a huge
 * text node (a 150,000-character <pre>, say) costs the same as in a short one.
 */
export const CHAR_WINDOW = 512;

export interface HoverWord {
  /** The word as written in the page, without trailing tsheg. */
  text: string;
  /** Offsets of the word in the text node (end exclusive, trailing tsheg not included). */
  start: number;
  end: number;
}

type Segmenter = (text: string) => Segment[];

/**
 * The word under character `offset` of `text`: expand to the run of syllables joined by tshegs
 * that contains it (shad, spaces and other text end a run), segment that run and return the
 * word that covers the offset. `offset` is a caret position: the character after it is used, or
 * the one before it if the caret is at the end of a run. Returns null if the pointer is not on
 * Tibetan syllable text.
 */
export function wordAt(text: string, offset: number, segmentRun: Segmenter): HoverWord | null {
  if (offset < 0 || offset > text.length) return null;
  // Work on a window of the text only; `base` turns window offsets back into offsets in `text`.
  const from = windowStart(text, Math.max(0, offset - CHAR_WINDOW), offset);
  const to = windowEnd(text, Math.min(text.length, offset + CHAR_WINDOW), offset);
  if (from > 0 || to < text.length) {
    const w = wordAtWindow(text.slice(from, to), offset - from, segmentRun);
    return w && { text: w.text, start: w.start + from, end: w.end + from };
  }
  return wordAtWindow(text, offset, segmentRun);
}

/** A window must not start or end inside a syllable: move the edge to the next/previous gap. */
function isLetter(ch: string): boolean {
  return ch !== "" && /[\u0F40-\u0FBC]/.test(ch);
}
function windowStart(text: string, from: number, offset: number): number {
  let i = from;
  while (i > 0 && i < offset && isLetter(text.charAt(i - 1)) && isLetter(text.charAt(i))) i++;
  return i;
}
function windowEnd(text: string, to: number, offset: number): number {
  let i = to;
  while (
    i < text.length &&
    i > offset &&
    isLetter(text.charAt(i - 1)) &&
    isLetter(text.charAt(i))
  ) {
    i--;
  }
  return i;
}

function wordAtWindow(text: string, offset: number, segmentRun: Segmenter): HoverWord | null {
  const tokens = tokenize(text);
  const isRun = (i: number): boolean => {
    const t = tokens[i];
    return t !== undefined && (t.type === "syllable" || t.type === "tsheg");
  };

  let hit = tokens.findIndex((t) => offset >= t.start && offset < t.end);
  if (hit >= 0 && tokens[hit]?.type !== "syllable") {
    // On a tsheg or something else: prefer the syllable just before.
    if (hit > 0 && tokens[hit - 1]?.type === "syllable" && tokens[hit]?.type === "tsheg") hit--;
  }
  if (hit < 0 || tokens[hit]?.type !== "syllable") {
    const before = tokens.findIndex((t) => offset > t.start && offset <= t.end);
    if (before >= 0 && tokens[before]?.type === "syllable") hit = before;
    else return null;
  }

  let lo = hit;
  while (lo > 0 && isRun(lo - 1)) lo--;
  let hi = hit;
  while (hi < tokens.length - 1 && isRun(hi + 1)) hi++;

  // Keep the window small: WINDOW syllables each side (a syllable is ~2 tokens with its tsheg).
  lo = Math.max(lo, hit - WINDOW * 2);
  hi = Math.min(hi, hit + WINDOW * 2);
  // Start on a syllable and end on a syllable or tsheg.
  while (lo < hit && tokens[lo]?.type !== "syllable") lo++;

  const runStart = (tokens[lo] as { start: number }).start;
  const runEnd = (tokens[hi] as { end: number }).end;
  const run = text.slice(runStart, runEnd);
  const rel = (tokens[hit] as { start: number }).start - runStart;
  for (const seg of segmentRun(run)) {
    if (seg.type !== "word" || rel < seg.start || rel >= seg.end) continue;
    let end = runStart + seg.end;
    if (text.charAt(end - 1) === "་") end--;
    return { text: text.slice(runStart + seg.start, end), start: runStart + seg.start, end };
  }
  return null;
}

// -- text spread over several text nodes ------------------------------------------------------

/**
 * A piece of the text around the pointer: `text` is `node`'s characters from `base` on. The pieces
 * are consecutive text nodes of one inline run, in document order (for example `<b>ཡོ</b>་རེ` is two
 * pieces). `T` is the node type; this module never touches the DOM.
 */
export interface Piece<T> {
  node: T;
  base: number;
  text: string;
}

export interface Position<T> {
  node: T;
  offset: number;
}

export interface SpreadWord<T> extends HoverWord {
  /** Where the word starts and ends, as positions in the original text nodes. */
  from: Position<T>;
  to: Position<T>;
}

/**
 * Like `wordAt`, for text that continues in neighbouring text nodes. `pieces[index]` holds the
 * pointer, at `offset` in its node. The word may start and end in other pieces.
 */
export function wordAcross<T>(
  pieces: readonly Piece<T>[],
  index: number,
  offset: number,
  segmentRun: Segmenter,
): SpreadWord<T> | null {
  const here = pieces[index];
  if (!here) return null;
  const starts: number[] = [];
  let joined = "";
  for (const p of pieces) {
    starts.push(joined.length);
    joined += p.text;
  }
  const at = (starts[index] as number) + (offset - here.base);
  const word = wordAt(joined, at, segmentRun);
  if (!word) return null;
  const locate = (pos: number, isEnd: boolean): Position<T> => {
    for (let i = pieces.length - 1; i >= 0; i--) {
      const p = pieces[i] as Piece<T>;
      const s = starts[i] as number;
      if (isEnd ? pos > s : pos >= s) return { node: p.node, offset: p.base + (pos - s) };
    }
    const p0 = pieces[0] as Piece<T>;
    return { node: p0.node, offset: p0.base };
  };
  return { ...word, from: locate(word.start, false), to: locate(word.end, true) };
}
