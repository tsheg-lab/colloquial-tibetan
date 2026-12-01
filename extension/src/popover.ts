/**
 * The popover shown on web pages. One custom element with a closed shadow root, so page CSS and
 * page scripts cannot reach it and its styles cannot leak out. Styles are applied with a
 * constructable stylesheet (not subject to the page's inline-style CSP), with a <style> fallback.
 *
 * Top layer: the card is a `popover="manual"` element shown with `showPopover()` (Chrome 114+),
 * so it is rendered above everything, outside the page's stacking and containing-block rules: a
 * hostile `* { transform: ... !important }` or `html { filter: ... }` cannot move it off screen.
 * The host also carries inline `!important` declarations, for the case where the top layer is not
 * available (the card is then plain `position: fixed`).
 *
 * Not selectable: select-all followed by copy must not put the card's text on the clipboard, so
 * the host and the card are `user-select: none`.
 *
 * Placement guarantee: the card is always fully inside the viewport, whatever the size and
 * position of the selection (see `placeCard`). If the content is taller than the room available,
 * the card is capped at 70% of the viewport height and its body scrolls.
 *
 * Focus: a popover opened from the keyboard takes focus (tabindex -1 on the card, so Tab reaches
 * the close button next) and gives it back when it closes; a popover opened with the mouse never
 * takes focus, so the page's selection and keyboard shortcuts keep working. Both are announced
 * through a polite live region.
 */
import type { LookupResult } from "./lookup";
import { HTML_LANG, t } from "./i18n";
import { DEFAULT_VIEW, h, renderFooter, renderResult, summarize, type ViewOptions } from "./render";
import { POPOVER_CSS, RESULT_CSS, THEME_CSS } from "./styles";

export const HOST_TAG = "colloquial-tibetan-popover";
/**
 * Inline and `!important`, so the page's author rules (even `!important` ones such as
 * `* { transform: translateZ(0) !important }`) cannot turn the host into the containing block of
 * the fixed card, hide it, or make its text selectable.
 */
export const HOST_STYLE = [
  "all: initial",
  "display: block",
  "position: static",
  "transform: none",
  "translate: none",
  "rotate: none",
  "scale: none",
  "filter: none",
  "backdrop-filter: none",
  "perspective: none",
  "contain: none",
  "container-type: normal",
  "content-visibility: visible",
  "will-change: auto",
  "mask: none",
  "clip-path: none",
  "opacity: 1",
  "visibility: visible",
  "user-select: none",
  "-webkit-user-select: none",
]
  .map((d) => `${d} !important`)
  .join("; ");
const CSS = THEME_CSS + RESULT_CSS + POPOVER_CSS;
const MARGIN = 8;
const MAX_HEIGHT = 520;
const MAX_HEIGHT_FRACTION = 0.7;

export interface AnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface Viewport {
  width: number;
  height: number;
}

export interface Placement {
  top: number;
  left: number;
}

/** The tallest the card may be in a viewport of this height. */
export function maxCardHeight(viewportHeight: number): number {
  return Math.max(
    40,
    Math.min(MAX_HEIGHT, viewportHeight * MAX_HEIGHT_FRACTION, viewportHeight - 2 * MARGIN),
  );
}

/**
 * Where to put a card of size `card` for text at `anchor`, in a viewport `vp` (fixed positioning,
 * so these are viewport coordinates). Below the anchor if it fits, else above it, else pinned to
 * the viewport edge (overlapping the anchor). The result always keeps the card inside the viewport
 * as long as it is not larger than the viewport.
 */
export function placeCard(
  anchor: AnchorRect,
  card: { width: number; height: number },
  vp: Viewport,
): Placement {
  const below = anchor.bottom + MARGIN;
  const above = anchor.top - MARGIN - card.height;
  let top: number;
  if (below + card.height <= vp.height - MARGIN) top = below;
  else if (above >= MARGIN) top = above;
  else top = vp.height - MARGIN - card.height; // no room on either side: pin to the bottom edge
  top = Math.min(Math.max(MARGIN, top), Math.max(MARGIN, vp.height - MARGIN - card.height));
  const left = Math.min(
    Math.max(MARGIN, anchor.left),
    Math.max(MARGIN, vp.width - MARGIN - card.width),
  );
  return { top, left };
}

export interface ShowOptions {
  /** Where the text is, in viewport coordinates. */
  anchor: AnchorRect;
  /** Move keyboard focus to the card (keyboard-opened popovers only). */
  focus?: boolean;
  /**
   * Called when the page scrolls or resizes: the current anchor, or null if the text is no longer
   * visible (the popover then closes).
   */
  reanchor?: () => AnchorRect | null;
  /** Language of meanings and interface, and whether to show the Dharma Treasure link. */
  view?: ViewOptions;
}

export class Popover {
  private host: HTMLElement | undefined;
  private shadow: ShadowRoot | undefined;
  private card: HTMLElement | undefined;
  private live: HTMLElement | undefined;
  private returnTo: HTMLElement | null = null;
  private reanchor: (() => AnchorRect | null) | undefined;
  private announceTimer: number | undefined;
  /** Called after the popover closes, for whatever reason. */
  onClose: (() => void) | undefined;

  get isOpen(): boolean {
    return this.card !== undefined && this.host?.isConnected === true;
  }

  /** True if an event path (`event.composedPath()`) goes through the popover. */
  isInside(path: readonly EventTarget[]): boolean {
    return this.host !== undefined && path.includes(this.host);
  }

  private ensure(doc: Document): ShadowRoot {
    if (this.shadow && this.host) {
      // The page may have removed the host: put the same one back (styles and live region intact).
      if (!this.host.isConnected) doc.documentElement.append(this.host);
      return this.shadow;
    }
    const host = doc.createElement(HOST_TAG);
    host.style.cssText = HOST_STYLE;
    const shadow = host.attachShadow({ mode: "closed" });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch {
      shadow.append(h(doc, "style", "", CSS));
    }
    const live = h(doc, "div", "ct-sr");
    live.setAttribute("role", "status");
    live.setAttribute("aria-live", "polite");
    shadow.append(live);
    doc.documentElement.append(host);
    this.host = host;
    this.shadow = shadow;
    this.live = live;
    return shadow;
  }

  show(doc: Document, result: LookupResult, opts: ShowOptions): void {
    const shadow = this.ensure(doc);
    const hadFocus = this.hasFocus();
    this.card?.remove();

    const view = opts.view ?? DEFAULT_VIEW;
    const lang = view.lang;
    const close = h(doc, "button", "ct-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", t(lang, "popover.close"));
    close.addEventListener("click", () => this.hide());

    const body = h(doc, "div", "ct-body", renderResult(doc, result, view));
    const card = h(
      doc,
      "div",
      "ct-root ct-pop",
      h(doc, "div", "ct-head", h(doc, "span", "ct-title", t(lang, "app.title")), close),
      body,
      renderFooter(doc, lang),
    );
    card.setAttribute("popover", "manual");
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", t(lang, "popover.label"));
    card.lang = HTML_LANG[lang];
    card.tabIndex = -1;
    card.style.visibility = "hidden";
    shadow.append(card);
    this.card = card;
    try {
      (card as HTMLElement & { showPopover?: () => void }).showPopover?.();
    } catch {
      // no top layer (older Chrome): the card stays a plain fixed element
    }
    this.reanchor = opts.reanchor;
    this.place(doc, opts.anchor);
    // A body that scrolls must be reachable from the keyboard (older Chrome does not do it itself).
    if (body.scrollHeight > body.clientHeight + 1) {
      body.tabIndex = 0;
      body.setAttribute("role", "region");
      body.setAttribute("aria-label", t(lang, "popover.scrollable"));
    }
    card.style.visibility = "visible";

    if (opts.focus || hadFocus) {
      const active = doc.activeElement as HTMLElement | null;
      if (!hadFocus && active && active !== this.host) this.returnTo = active;
      card.focus({ preventScroll: true });
    }
    this.announce(summarize(result, lang));
  }

  private announce(text: string): void {
    const live = this.live;
    if (!live) return;
    window.clearTimeout(this.announceTimer);
    live.textContent = "";
    // Clear first, then set: the same text twice in a row is still announced.
    this.announceTimer = window.setTimeout(() => {
      live.textContent = text;
    }, 60);
  }

  private hasFocus(): boolean {
    return this.shadow?.activeElement != null;
  }

  private place(doc: Document, anchor: AnchorRect): void {
    const card = this.card;
    if (!card) return;
    const vp: Viewport = {
      width: doc.documentElement.clientWidth || doc.defaultView?.innerWidth || 1024,
      height: doc.documentElement.clientHeight || doc.defaultView?.innerHeight || 768,
    };
    card.style.maxHeight = `${Math.round(maxCardHeight(vp.height))}px`;
    card.style.maxWidth = `${Math.max(0, vp.width - 2 * MARGIN)}px`;
    const p = placeCard(anchor, { width: card.offsetWidth, height: card.offsetHeight }, vp);
    card.style.top = `${Math.round(p.top)}px`;
    card.style.left = `${Math.round(p.left)}px`;
  }

  /** Follow the text after a scroll or resize; close if it is out of sight. */
  reposition(doc: Document): void {
    if (!this.isOpen) return;
    const a = this.reanchor?.();
    if (a === null) {
      this.hide();
      return;
    }
    if (a) this.place(doc, a);
  }

  hide(): void {
    if (!this.card) return;
    const restore = this.hasFocus();
    const target = this.returnTo;
    this.card.remove();
    this.card = undefined;
    this.reanchor = undefined;
    this.returnTo = null;
    window.clearTimeout(this.announceTimer);
    if (this.live) this.live.textContent = "";
    if (restore && target?.isConnected) {
      try {
        target.focus({ preventScroll: true });
      } catch {
        // the element cannot take focus any more
      }
    }
    this.onClose?.();
  }
}
