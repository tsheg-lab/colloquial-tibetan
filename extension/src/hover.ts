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
