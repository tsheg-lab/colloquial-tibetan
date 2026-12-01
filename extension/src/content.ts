/**
 * Content script (classic script, bundled as one IIFE). It does no work at page load beyond
 * reading the settings and adding a few passive listeners: no page scanning, no network, and the
 * data and the lookup engine are only parsed/built on the first Tibetan selection or hover
 * (see data.ts and getEngine). With the extension switched off no page listener is registered.
 */
import { pickAnchor, type Box } from "./anchor";
import { wordAcross } from "./hover";
import { getEngine, MAX_SYLLABLES } from "./lookup";
import { Popover } from "./popover";
import {
  DEFAULT_SETTINGS,
  activeLang,
  loadSettings,
  onSettingsChanged,
  type Settings,
} from "./settings";
import type { ViewOptions } from "./render";
import { gatherRun } from "./textrun";
import { hasTibetan } from "@colloquial-tibetan/core";

const HOVER_DELAY_MS = 150;
const KEY_DELAY_MS = 250;
const EDITABLE = 'input, textarea, select, [contenteditable=""], [contenteditable="true"]';
const NAV_KEYS = new Set(["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End"]);
const NAV_KEYS_PAGE = new Set(["PageUp", "PageDown"]);
/** All listeners are passive (they never call preventDefault) and capture, so pages cannot hide events. */
const OPTS = { capture: true, passive: true } as const;

let settings: Settings = { ...DEFAULT_SETTINGS };
const popover = new Popover();
let hoverTimer: number | undefined;
let keyTimer: number | undefined;
let scrollFrame: number | undefined;
let last: { x: number; y: number } | null = null;
let hoverKey = "";

function isEditable(el: Element | null | undefined): boolean {
  if (!el) return false;
  return (el as HTMLElement).isContentEditable === true || el.closest(EDITABLE) !== null;
}

function viewport(): { width: number; height: number } {
  const d = document.documentElement;
  return {
    width: d.clientWidth || window.innerWidth,
    height: d.clientHeight || window.innerHeight,
  };
}

/** Language and link choice of the reader, read when the popover opens. */
function view(): ViewOptions {
  return { lang: activeLang(settings), dharmaLink: settings.showDharmaLink };
}

function hide(): void {
  popover.hide();
}

// -- selection -------------------------------------------------------------------------------

/** The visible part of the selection to point at, or null if none of it is on screen. */
function selectionAnchor(point?: { x: number; y: number }): Box | null {
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return null;
  return pickAnchor(sel.getRangeAt(0).getClientRects(), viewport(), point);
}

function handleSelection(origin: "mouse" | "keyboard", point?: { x: number; y: number }): void {
  if (!settings.enabled) return;
  const sel = window.getSelection();
  if (!sel || sel.isCollapsed || sel.rangeCount === 0) return;
  // v1: ignore selections in form fields and editable regions.
  if (isEditable(document.activeElement) || isEditable(sel.anchorNode?.parentElement)) return;
  const text = sel.toString();
  if (!hasTibetan(text)) return;
  const result = getEngine().lookup(text, { maxSyllables: MAX_SYLLABLES });
  hoverKey = "";
  const anchor: Box =
    selectionAnchor(point) ??
    (point
      ? { left: point.x, top: point.y, right: point.x, bottom: point.y }
      : { left: 8, top: 8, right: 8, bottom: 8 });
  popover.show(document, result, {
    anchor,
    focus: origin === "keyboard",
    view: view(),
    reanchor: () => selectionAnchor(),
  });
  setGroup("open", true);
}

function onMouseUp(e: MouseEvent): void {
  if (e.button !== 0 || popover.isInside(e.composedPath())) return;
  const point = { x: e.clientX, y: e.clientY };
  // Let the browser finish updating the selection (a click inside a selection collapses it).
  window.setTimeout(() => handleSelection("mouse", point), 0);
}

function onKeyUp(e: KeyboardEvent): void {
  if (popover.isInside(e.composedPath())) return;
  const key = e.key;
  const extending = e.shiftKey && (NAV_KEYS.has(key) || NAV_KEYS_PAGE.has(key));
  const selectAll = (e.ctrlKey || e.metaKey) && key.toLowerCase() === "a";
  if (!extending && !selectAll) return;
  window.clearTimeout(keyTimer);
  keyTimer = window.setTimeout(() => handleSelection("keyboard"), KEY_DELAY_MS);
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

type Word = NonNullable<ReturnType<typeof wordAcross<Text>>>;

/** Rectangles where the pointer counts as "on the word": the word and the tsheg right after it. */
function hitRects(word: Word): DOMRect[] {
  const range = document.createRange();
  range.setStart(word.from.node, word.from.offset);
  const end = word.to.node;
  const afterTsheg = end.data.charAt(word.to.offset) === "་";
  range.setEnd(end, word.to.offset + (afterTsheg ? 1 : 0));
  return Array.from(range.getClientRects());
}

function hoverAt(x: number, y: number): void {
  if (!settings.enabled || !settings.hover) return;
  const el = document.elementFromPoint(x, y);
  if (!el || isEditable(el)) return;
  const caret = caretAt(x, y);
  if (!caret || isEditable(caret.node.parentElement)) return;
  // Cheap test first: is there Tibetan right at the caret? (Never look at a whole big node.)
  const near = caret.node.substringData(Math.max(0, caret.offset - 1), 2);
  if (!hasTibetan(near)) return;

  const engine = getEngine(); // first Tibetan hover on this page: data is parsed here
  // The caret snaps to the nearest character boundary, so over a tsheg it may sit just after it:
  // then also try the position before the tsheg (the word that precedes it).
  const offsets = [caret.offset];
  if (caret.offset > 0 && caret.node.data.charAt(caret.offset - 1) === "་") {
    offsets.push(caret.offset - 1);
  }
  let found: { word: Word; over: DOMRect } | undefined;
  for (const offset of offsets) {
    // The word may continue in neighbouring inline elements (`<b>ཡོ</b>་རེ`): gather a bounded run.
    const run = gatherRun(caret.node, offset);
    const w = wordAcross(run.pieces, run.index, offset, (r) => engine.segmentRaw(r));
    if (!w) continue;
    // The caret position snaps to the nearest character even in empty space: check the pointer is
    // really over the word (or over the tsheg that follows it).
    const hit = hitRects(w);
    const over = hit.find(
      (r) => x >= r.left - 2 && x <= r.right + 2 && y >= r.top - 2 && y <= r.bottom + 2,
    );
    if (over) {
      found = { word: w, over };
      break;
    }
  }
  if (!found) return;
  const { word, over } = found;
  const range = document.createRange();
  range.setStart(word.from.node, word.from.offset);
  range.setEnd(word.to.node, word.to.offset);

  const key = `${word.text}@${Math.round(over.left)},${Math.round(over.top)}`;
  if (key === hoverKey && popover.isOpen) return;
  const result = engine.lookup(word.text, { maxSyllables: MAX_SYLLABLES });
  hoverKey = key;
  popover.show(document, result, {
    anchor: { left: over.left, top: over.top, right: over.right, bottom: over.bottom },
    view: view(),
    reanchor: () => pickAnchor(range.getClientRects(), viewport()),
  });
  setGroup("open", true);
}

function scheduleHover(x: number, y: number): void {
  window.clearTimeout(hoverTimer);
  hoverTimer = window.setTimeout(() => hoverAt(x, y), HOVER_DELAY_MS);
}

const MODIFIER_KEY = { alt: "Alt", shift: "Shift", ctrl: "Control" } as const;

function hoverAllowed(e: { altKey: boolean; shiftKey: boolean; ctrlKey: boolean }): boolean {
  if (!settings.enabled || !settings.hover) return false;
  switch (settings.hoverModifier) {
    case "none":
      return true;
    case "alt":
      return e.altKey;
    case "shift":
      return e.shiftKey;
    case "ctrl":
      return e.ctrlKey;
  }
}

function onMouseMove(e: MouseEvent): void {
  last = { x: e.clientX, y: e.clientY };
  if (!hoverAllowed(e)) return;
  if (popover.isInside(e.composedPath())) {
    window.clearTimeout(hoverTimer);
    return;
  }
  scheduleHover(e.clientX, e.clientY);
}

// -- dismissing and following ----------------------------------------------------------------

function onKeyDown(e: KeyboardEvent): void {
  if (e.key === "Escape" && popover.isOpen) {
    // The card handled this Esc: the page's own handlers (closing a modal, say) should not also see it.
    hide();
    e.stopPropagation();
    return;
  }
  // The hover key pressed while the pointer rests on a word: no mouse movement is needed.
  const mod = settings.hoverModifier;
  if (
    last &&
    settings.hover &&
    mod !== "none" &&
    e.key === MODIFIER_KEY[mod] &&
    !e.repeat &&
    !isEditable(document.activeElement)
  ) {
    scheduleHover(last.x, last.y);
  }
}

function onMouseDown(e: MouseEvent): void {
  if (popover.isOpen && !popover.isInside(e.composedPath())) hide();
}

/** The text moved (scroll, resize): follow it, or close if it left the screen. */
function onViewportChange(e: Event): void {
  if (!popover.isOpen || popover.isInside(e.composedPath())) return;
  if (scrollFrame !== undefined) return;
  scrollFrame = window.requestAnimationFrame(() => {
    scrollFrame = undefined;
    popover.reposition(document);
  });
}

popover.onClose = () => {
  hoverKey = "";
  setGroup("open", false);
};

// -- listeners: only what is needed right now -------------------------------------------------

type Group = "base" | "hover" | "open";
const groups: Record<Group, { target: EventTarget; type: string; fn: (e: never) => void }[]> = {
  // Selection, dismissing and the hover key: whenever the extension is enabled.
  base: [
    { target: document, type: "mouseup", fn: onMouseUp },
    { target: document, type: "keydown", fn: onKeyDown },
    { target: document, type: "keyup", fn: onKeyUp },
  ],
  // Pointer tracking: only while hover is on.
  hover: [{ target: document, type: "mousemove", fn: onMouseMove }],
  // Only while a popover is open.
  open: [
    { target: document, type: "mousedown", fn: onMouseDown },
    { target: window, type: "scroll", fn: onViewportChange },
    { target: window, type: "resize", fn: onViewportChange },
  ],
};
const active: Record<Group, boolean> = { base: false, hover: false, open: false };

function setGroup(group: Group, on: boolean): void {
  if (active[group] === on) return;
  active[group] = on;
  for (const l of groups[group]) {
    if (on) l.target.addEventListener(l.type, l.fn as EventListener, OPTS);
    else l.target.removeEventListener(l.type, l.fn as EventListener, OPTS);
  }
}

function applySettings(s: Settings): void {
  settings = s;
  setGroup("base", s.enabled);
  setGroup("hover", s.enabled && s.hover);
  if (!s.enabled) {
    hide();
    window.clearTimeout(hoverTimer);
    window.clearTimeout(keyTimer);
  }
  if (!s.hover) window.clearTimeout(hoverTimer);
}

void loadSettings().then(applySettings);
onSettingsChanged(applySettings);
