/**
 * Content script (classic script, bundled as one IIFE). Does nothing until the user interacts:
 * it only listens for mouseup / keyup (selection) and mousemove with Alt held (hover), and builds
 * the lookup engine on the first real use. No page scanning, no network.
 */
import { wordAt } from "./hover";
import { getEngine, MAX_SYLLABLES } from "./lookup";
import { Popover, type AnchorRect } from "./popover";
import { DEFAULT_SETTINGS, loadSettings, onSettingsChanged, type Settings } from "./settings";
import { hasTibetan } from "@colloquial-tibetan/core";

const HOVER_DELAY_MS = 150;
const KEY_DELAY_MS = 250;
const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';

let settings: Settings = { ...DEFAULT_SETTINGS };
const popover = new Popover();
let hoverTimer: number | undefined;
let keyTimer: number | undefined;
let last = { x: 0, y: 0 };
let hoverKey = "";

function isEditable(el: Element | null | undefined): boolean {
  if (!el) return false;
  return (el as HTMLElement).isContentEditable === true || el.closest(EDITABLE) !== null;
}

function hide(): void {
  popover.hide();
  hoverKey = "";
}

// -- selection -------------------------------------------------------------------------------

function selectionAnchor(range: Range): AnchorRect {
  const rects = range.getClientRects();
  const r = rects.length > 0 ? (rects[rects.length - 1] as DOMRect) : range.getBoundingClientRect();
  return { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

function handleSelection(): void {
  if (!settings.enabled) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
  // v1: ignore selections in form fields and editable regions.
  if (isEditable(document.activeElement) || isEditable(sel.anchorNode?.parentElement)) return;
  const text = sel.toString();
  if (!hasTibetan(text)) return;
  const result = getEngine().lookup(text, { maxSyllables: MAX_SYLLABLES });
  hoverKey = "";
  popover.show(document, result, selectionAnchor(sel.getRangeAt(0)));
}

function onMouseUp(e: MouseEvent): void {
  if (popover.isInside(e.composedPath())) return;
  // Let the browser finish updating the selection (a click inside a selection collapses it).
  window.setTimeout(handleSelection, 0);
}

function onKeyUp(e: KeyboardEvent): void {
  if (e.key === "Escape") return;
  const selecting = e.shiftKey || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "a");
  if (!selecting) return;
  window.clearTimeout(keyTimer);
  keyTimer = window.setTimeout(handleSelection, KEY_DELAY_MS);
}

// -- hover -----------------------------------------------------------------------------------

interface Caret {
  node: Text;
  offset: number;
}

function caretAt(x: number, y: number): Caret | null {
  const d = document as Document & {
    caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?: (x: number, y: number) => Range | null;
  };
  if (typeof d.caretPositionFromPoint === "function") {
    const p = d.caretPositionFromPoint(x, y);
    if (p && p.offsetNode.nodeType === Node.TEXT_NODE) {
      return { node: p.offsetNode as Text, offset: p.offset };
    }
    return null;
  }
  if (typeof d.caretRangeFromPoint === "function") {
    const r = d.caretRangeFromPoint(x, y);
    if (r && r.startContainer.nodeType === Node.TEXT_NODE) {
      return { node: r.startContainer as Text, offset: r.startOffset };
    }
  }
  return null;
}

function hoverAt(x: number, y: number): void {
  if (!settings.enabled || !settings.hover) return;
  const el = document.elementFromPoint(x, y);
  if (!el || isEditable(el)) return;
  const caret = caretAt(x, y);
  if (!caret || !hasTibetan(caret.node.data)) return;
  if (isEditable(caret.node.parentElement)) return;
  const engine = getEngine();
  const word = wordAt(caret.node.data, caret.offset, (run) => engine.segmentRaw(run));
  if (!word) return;

  // The caret position snaps to the nearest character even in empty space: check the pointer is
  // really over the word.
  const range = document.createRange();
  range.setStart(caret.node, word.start);
  range.setEnd(caret.node, word.end);
  const rects = Array.from(range.getClientRects());
  const over = rects.find(
    (r) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2,
  );
  if (!over) return;

  const key = `${word.start}:${word.end}:${word.text}`;
  if (key === hoverKey && popover.isOpen) return;
  const result = engine.lookup(word.text, { maxSyllables: MAX_SYLLABLES });
  hoverKey = key;
  popover.show(document, result, {
    left: over.left,
    top: over.top,
    right: over.right,
    bottom: over.bottom,
  });
}

function scheduleHover(x: number, y: number): void {
  window.clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => hoverAt(x, y), HOVER_DELAY_MS);
}

function hoverAllowed(altKey: boolean): boolean {
  return settings.enabled && settings.hover && (settings.hoverModifier === "none" || altKey);
}

function onMouseMove(e: MouseEvent): void {
  last = { x: e.clientX, y: e.clientY };
  if (!hoverAllowed(e.altKey)) return;
  if (popover.isInside(e.composedPath())) {
    window.clearTimeout(hoverTimer);
    return;
  }
  scheduleHover(e.clientX, e.clientY);
}

// -- dismissing ------------------------------------------------------------------------------

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape" && popover.isOpen) {
    hide();
    return;
  }
  // Alt pressed while the pointer rests on a word: no mouse movement is needed.
  if (e.key === "Alt" && !e.repeat && hoverAllowed(true)) scheduleHover(last.x, last.y);
}

function onMouseDown(e: MouseEvent): void {
  if (popover.isOpen && !popover.isInside(e.composedPath())) hide();
}

function onScroll(e: Event): void {
  if (popover.isOpen && !popover.isInside(e.composedPath())) hide();
}

// -- start -----------------------------------------------------------------------------------

function start(): void {
  document.addEventListener("mouseup", onMouseUp, true);
  document.addEventListener("mousedown", onMouseDown, true);
  document.addEventListener("keydown", onKeyDown, true);
  document.addEventListener("keyup", onKeyUp, true);
  document.addEventListener("mousemove", onMouseMove, { capture: true, passive: true });
  window.addEventListener("scroll", onScroll, { capture: true, passive: true });
  void loadSettings().then((s) => {
    settings = s;
  });
  onSettingsChanged((s) => {
    settings = s;
    if (!s.enabled) hide();
  });
}

start();
