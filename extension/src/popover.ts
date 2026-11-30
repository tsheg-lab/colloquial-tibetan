/**
 * The popover shown on web pages. One custom element with a closed shadow root, so page CSS and
 * page scripts cannot reach it and its styles cannot leak out. Styles are applied with a
 * constructable stylesheet (not subject to the page's inline-style CSP), with a <style> fallback.
 */
import type { LookupResult } from "./lookup";
import { h, renderFooter, renderResult } from "./render";
import { POPOVER_CSS, RESULT_CSS, THEME_CSS } from "./styles";

export const HOST_TAG = "colloquial-tibetan-popover";
const CSS = THEME_CSS + RESULT_CSS + POPOVER_CSS;
const MARGIN = 8;

export interface AnchorRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export class Popover {
  private host: HTMLElement | undefined;
  private shadow: ShadowRoot | undefined;
  private card: HTMLElement | undefined;

  get isOpen(): boolean {
    return this.card !== undefined && this.host?.isConnected === true;
  }

  /** True if an event path (`event.composedPath()`) goes through the popover. */
  isInside(path: readonly EventTarget[]): boolean {
    return this.host !== undefined && path.includes(this.host);
  }

  private ensure(doc: Document): ShadowRoot {
    if (this.shadow && this.host?.isConnected) return this.shadow;
    const host = doc.createElement(HOST_TAG);
    host.style.cssText = "all: initial; display: block; position: static;";
    const shadow = host.attachShadow({ mode: "closed" });
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(CSS);
      shadow.adoptedStyleSheets = [sheet];
    } catch {
      shadow.append(h(doc, "style", "", CSS));
    }
    doc.documentElement.append(host);
    this.host = host;
    this.shadow = shadow;
    return shadow;
  }

  show(doc: Document, result: LookupResult, anchor: AnchorRect): void {
    const shadow = this.ensure(doc);
    this.card?.remove();

    const close = h(doc, "button", "ct-close", "×");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.addEventListener("click", () => this.hide());

    const card = h(
      doc,
      "div",
      "ct-root ct-pop",
      h(doc, "div", "ct-head", h(doc, "span", "ct-title", "Colloquial Tibetan"), close),
      h(doc, "div", "ct-body", renderResult(doc, result)),
      renderFooter(doc),
    );
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Colloquial Tibetan: spelling, pronunciation and meaning");
    card.tabIndex = -1;
    card.style.visibility = "hidden";
    shadow.append(card);
    this.card = card;
    this.place(doc, card, anchor);
    card.style.visibility = "visible";
  }

  private place(doc: Document, card: HTMLElement, a: AnchorRect): void {
    const win = doc.defaultView;
    const vw = doc.documentElement.clientWidth || win?.innerWidth || 1024;
    const vh = doc.documentElement.clientHeight || win?.innerHeight || 768;
    const w = card.offsetWidth;
    const ch = card.offsetHeight;
    let top = a.bottom + MARGIN;
    if (top + ch > vh - MARGIN) {
      const above = a.top - ch - MARGIN;
      top = above >= MARGIN ? above : Math.max(MARGIN, vh - ch - MARGIN);
    }
    const left = Math.min(Math.max(MARGIN, a.left), Math.max(MARGIN, vw - w - MARGIN));
    card.style.top = `${Math.round(top)}px`;
    card.style.left = `${Math.round(left)}px`;
  }

  hide(): void {
    this.card?.remove();
    this.card = undefined;
  }
}
