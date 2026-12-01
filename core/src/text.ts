/**
 * Small text checks shared by the lexicon validation and the annotation import: well-formed
 * UTF-16 and the Tibetan marks that must not appear inside words. No DOM or Node APIs.
 */

/**
 * A lone surrogate: a high surrogate not followed by a low one, or a low surrogate not preceded
 * by a high one. Without the `u` flag, so the regex sees UTF-16 code units.
 */
const LONE_SURROGATE_RE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;
const LONE_SURROGATE_ALL_RE = new RegExp(LONE_SURROGATE_RE.source, "g");

/** The first lone surrogate of `text` as "U+D800", or null (regex version, works everywhere). */
export function loneSurrogateByRegex(text: string): string | null {
  const m = LONE_SURROGATE_RE.exec(text);
  return m ? codeUnitLabel(m[0]) : null;
}

function codeUnitLabel(unit: string): string {
  return `U+${unit.charCodeAt(0).toString(16).toUpperCase().padStart(4, "0")}`;
}

/**
 * True if `text` is well-formed UTF-16 (no lone surrogate). Uses `String.prototype.isWellFormed`
 * where the runtime has it (Node 20+, current browsers) and the regex otherwise.
 */
export function isWellFormed(text: string): boolean {
  const native = (text as { isWellFormed?: () => boolean }).isWellFormed;
  if (typeof native === "function") return native.call(text);
  return !LONE_SURROGATE_RE.test(text);
}

/** The first lone surrogate of `text` as "U+D800"; null if the text is well-formed UTF-16. */
export function loneSurrogate(text: string): string | null {
  return isWellFormed(text) ? null : loneSurrogateByRegex(text);
}

/** Replace every lone surrogate with `\\uXXXX`, so that the value can be shown safely. */
export function escapeLoneSurrogates(text: string): string {
  return text.replace(
    LONE_SURROGATE_ALL_RE,
    (c) => `\\u${c.charCodeAt(0).toString(16).toUpperCase()}`,
  );
}

/**
 * Tibetan marks that are not allowed inside a word of the lexicon or the variant table: U+0F35
 * (ngas bzung nyi zla), U+0F37 (ngas bzung sgor rtags) and U+0F39 (tsa -phru). They are
 * combining marks: with one of them a word would become a second entry that looks almost the same
 * as the plain word. They are rejected, never removed (U+0F39 changes the letter it is on).
 */
export const FORBIDDEN_WORD_MARKS: readonly { char: string; code: string; name: string }[] = [
  { char: "༵", code: "U+0F35", name: "TIBETAN MARK NGAS BZUNG NYI ZLA" },
  { char: "༷", code: "U+0F37", name: "TIBETAN MARK NGAS BZUNG SGOR RTAGS" },
  { char: "༹", code: "U+0F39", name: "TIBETAN MARK TSA -PHRU" },
];

const FORBIDDEN_MARK_RE = /[༹༵༷]/;

/** True if `text` contains one of the `FORBIDDEN_WORD_MARKS`. */
export function hasForbiddenMark(text: string): boolean {
  return FORBIDDEN_MARK_RE.test(text);
}

/**
 * Explains which forbidden mark `text` contains, naming the code point ("contains U+0F37 (TIBETAN
 * MARK NGAS BZUNG SGOR RTAGS), which is not allowed in a word; remove it"); null if there is none.
 */
export function forbiddenMarkProblem(text: string): string | null {
  const found = FORBIDDEN_WORD_MARKS.filter((m) => text.includes(m.char));
  if (found.length === 0) return null;
  const list = found.map((m) => `${m.code} (${m.name})`).join(", ");
  return `contains ${list}, which ${found.length === 1 ? "is" : "are"} not allowed in a word; remove ${found.length === 1 ? "it" : "them"}`;
}
