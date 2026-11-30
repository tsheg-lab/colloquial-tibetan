/**
 * Text around a hovered caret position, gathered across neighbouring text nodes of one inline
 * run, so `ཡོ<b>་རེ</b>` or `<b>ཡོ</b>་རེ` is one word again. DOM-dependent, so it is covered by the
 * e2e test rather than by unit tests; the pure part is `wordAcross` in hover.ts.
 *
 * Rules (what "same run" means):
 * - the text nodes must have the same nearest non-inline ancestor (the same "block"), so text in
 *   another paragraph, table cell, list item, inline-block, ruby annotation or hidden element is
 *   never merged;
 * - nothing that breaks the line or is not text may sit in between: <br>, images, form controls,
 *   svg, video, ...;
 * - only a bounded amount of text is collected on each side, and only a bounded number of nodes
 *   is visited, so a huge page costs nothing extra.
 */
import { CHAR_WINDOW, type Piece } from "./hover";

/** Characters collected from the neighbouring text nodes on each side. */
const SIDE_CHARS = 256;
/** Nodes visited on each side before giving up. */
const MAX_STEPS = 64;
const BREAKERS = new Set([
  "br",
  "img",
  "svg",
  "canvas",
  "video",
  "audio",
  "iframe",
  "object",
  "embed",
  "input",
  "button",
  "select",
  "textarea",
  "hr",
  "math",
  "picture",
]);

function isInline(el: Element): boolean {
  if (BREAKERS.has(el.localName)) return false;
  const d = getComputedStyle(el).display;
  return d === "inline" || d === "contents";
}

/** The nearest ancestor of `node` that is not an inline element (where its line of text lives). */
function blockOf(node: Node): Element {
  let el = node.parentElement;
  while (el && isInline(el)) el = el.parentElement;
  return el ?? document.documentElement;
}

export interface Run {
  pieces: Piece<Text>[];
  /** Index in `pieces` of the text node that holds the pointer. */
  index: number;
}

/**
 * The text of the node at `caret` (a window of it around the offset) plus the adjoining text of
 * the same inline run on both sides.
 */
export function gatherRun(node: Text, offset: number): Run {
  const from = Math.max(0, offset - CHAR_WINDOW);
  const to = Math.min(node.length, offset + CHAR_WINDOW);
  const here: Piece<Text> = { node, base: from, text: node.substringData(from, to - from) };
  const block = blockOf(node);
  const walker = document.createTreeWalker(block, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);

  const before: Piece<Text>[] = [];
  if (from === 0) {
    walker.currentNode = node;
    let budget = SIDE_CHARS;
    for (let steps = 0, n = walker.previousNode(); n && budget > 0 && steps < MAX_STEPS; steps++) {
      if (n.nodeType === Node.TEXT_NODE) {
        const t = n as Text;
        if (blockOf(t) !== block) break;
        const take = Math.min(t.length, budget);
        before.unshift({
          node: t,
          base: t.length - take,
          text: t.substringData(t.length - take, take),
        });
        budget -= take;
      } else if (!isInline(n as Element)) break;
      n = walker.previousNode();
    }
  }

  const after: Piece<Text>[] = [];
  if (to === node.length) {
    walker.currentNode = node;
    let budget = SIDE_CHARS;
    for (let steps = 0, n = walker.nextNode(); n && budget > 0 && steps < MAX_STEPS; steps++) {
      if (n.nodeType === Node.TEXT_NODE) {
        const t = n as Text;
        if (blockOf(t) !== block) break;
        const take = Math.min(t.length, budget);
        after.push({ node: t, base: 0, text: t.substringData(0, take) });
        budget -= take;
      } else if (!isInline(n as Element)) break;
      n = walker.nextNode();
    }
  }
  return { pieces: [...before, here, ...after], index: before.length };
}
