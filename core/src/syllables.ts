/**
 * Tibetan tokenizer and syllable helpers.
 *
 * Character classes (all offsets are UTF-16 code-unit offsets, like `String.prototype.slice`):
 *
 * - **syllable**: a maximal run of Tibetan letters and their combining parts:
 *   U+0F00 (ༀ), U+0F35, U+0F37, U+0F39 (marks that attach to letters),
 *   U+0F40–U+0F84 (letters, vowel signs, anusvara, visarga, subjoined-vowel signs),
 *   U+0F86–U+0FBC (more signs and the subjoined letters), U+0FC6.
 * - **tsheg**: U+0F0B and U+0F0C (non-breaking tsheg). One token per tsheg character.
 * - **punct**: the rest of the Tibetan punctuation and symbol area: U+0F01–U+0F0A, U+0F0D–U+0F17,
 *   U+0F1A–U+0F1F, U+0F34, U+0F36, U+0F38, U+0F3A–U+0F3D, U+0F85, U+0FBD–U+0FC5, U+0FC7–U+0FFF.
 *   Shad (U+0F0D), double shad, ༄༅ etc. are all punct. One token per character.
 * - **space**: a maximal run of whitespace (`\s`, including newlines, minus U+FEFF).
 * - **other**: a maximal run of everything else. This includes Latin, Chinese, emoji, zero-width
 *   characters, and the Tibetan digits (U+0F20–U+0F33) with their combining signs
 *   (U+0F18, U+0F19, U+0F3E, U+0F3F). There is deliberately no separate "digit" token type: digits
 *   are not part of the spelling that the normalizer rewrites, so they behave like foreign text.
 */

export type TokenType = "syllable" | "tsheg" | "punct" | "space" | "other";

export interface Token {
  type: TokenType;
  text: string;
  /** Start offset (inclusive) in the input string. */
  start: number;
  /** End offset (exclusive) in the input string. */
  end: number;
}

type Range = readonly [number, number];

const TSHEG = "\u0F0B";

const SYLLABLE_RANGES: readonly Range[] = [
  [0x0f00, 0x0f00],
  [0x0f35, 0x0f35],
  [0x0f37, 0x0f37],
  [0x0f39, 0x0f39],
  [0x0f40, 0x0f84],
  [0x0f86, 0x0fbc],
  [0x0fc6, 0x0fc6],
];

const TSHEG_RANGES: readonly Range[] = [[0x0f0b, 0x0f0c]];

const PUNCT_RANGES: readonly Range[] = [
  [0x0f01, 0x0f0a],
  [0x0f0d, 0x0f17],
  [0x0f1a, 0x0f1f],
  [0x0f34, 0x0f34],
  [0x0f36, 0x0f36],
  [0x0f38, 0x0f38],
  [0x0f3a, 0x0f3d],
  [0x0f85, 0x0f85],
  [0x0fbd, 0x0fc5],
  [0x0fc7, 0x0fff],
];

const SPACE = /[\t-\r \u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]/;

function inRanges(code: number, ranges: readonly Range[]): boolean {
  for (const [lo, hi] of ranges) {
    if (code >= lo && code <= hi) return true;
  }
  return false;
}

/** Body of a regex character class (without brackets) matching the given ranges. */
function rangesToClassBody(ranges: readonly Range[]): string {
  const hex = (n: number): string => "\\u" + n.toString(16).toUpperCase().padStart(4, "0");
  return ranges.map(([lo, hi]) => (lo === hi ? hex(lo) : `${hex(lo)}-${hex(hi)}`)).join("");
}

/** Regex class body (no brackets) for one syllable character; shared with the normalizer. */
export const SYLLABLE_CHARS = rangesToClassBody(SYLLABLE_RANGES);

/** Token type of each code point U+0F00-U+0FFF, indexed by the low byte. Gaps are "other". */
const TIBETAN_TYPES: readonly TokenType[] = Array.from({ length: 256 }, (_, low): TokenType => {
  const code = 0x0f00 + low;
  if (inRanges(code, SYLLABLE_RANGES)) return "syllable";
  if (inRanges(code, TSHEG_RANGES)) return "tsheg";
  if (inRanges(code, PUNCT_RANGES)) return "punct";
  return "other";
});

function classify(text: string, i: number): TokenType {
  const code = text.charCodeAt(i);
  if (code >> 8 === 0x0f) return TIBETAN_TYPES[code & 0xff] as TokenType;
  return SPACE.test(text.charAt(i)) ? "space" : "other";
}

/**
 * Split text into tokens. Syllable, space and other tokens are maximal runs; tsheg and punct
 * tokens are single characters. Tokens cover the input exactly, so concatenating their `text`
 * gives the input back.
 */
export function tokenize(text: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  while (i < text.length) {
    const type = classify(text, i);
    let j = i + 1;
    if (type === "syllable" || type === "space" || type === "other") {
      while (j < text.length && classify(text, j) === type) j++;
    }
    tokens.push({ type, text: text.slice(i, j), start: i, end: j });
    i = j;
  }
  return tokens;
}

/** The syllables of a word or phrase, in order. Everything else (tsheg, shad, spaces) is dropped. */
export function splitSyllables(word: string): string[] {
  return tokenize(word)
    .filter((t) => t.type === "syllable")
    .map((t) => t.text);
}

/** Join syllables with a tsheg (U+0F0B), no trailing tsheg. */
export function joinSyllables(sylls: readonly string[]): string {
  return sylls.join(TSHEG);
}

/** True if the text has at least one Tibetan-block character (U+0F00–U+0FFF). */
export function hasTibetan(text: string): boolean {
  return /[\u0F00-\u0FFF]/.test(text);
}

/**
 * True if the text contains Tibetan and every non-whitespace character is in the Tibetan block
 * (U+0F00–U+0FFF). Whitespace is allowed. The empty string is not Tibetan.
 */
export function isTibetan(text: string): boolean {
  return hasTibetan(text) && !/[^\u0F00-\u0FFF\s]/.test(text);
}
