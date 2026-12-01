/**
 * DOM rendering of a `LookupResult`, shared by the page popover and the toolbar popup.
 * Only `createElement` / `textContent` are used (no innerHTML), so page text can never become markup.
 */
import { dharmaTreasureLink } from "./dharma";
import { HTML_LANG, t, type Lang, type MessageKey } from "./i18n";
import {
  chooseGloss,
  licenseLabel,
  type ChangeView,
  type LookupResult,
  type WordView,
} from "./lookup";
import type { Status } from "@colloquial-tibetan/core";

/** What the reader chose: the language of meanings and interface, and whether to show the link. */
export interface ViewOptions {
  lang: Lang;
  /** Show the "Dharma Treasure" link (a plain external link) under each word. */
  dharmaLink: boolean;
}

export const DEFAULT_VIEW: Readonly<ViewOptions> = { lang: "en", dharmaLink: true };

/** How long the "word copied" toast stays, in ms. */
const TOAST_MS = 4000;

/** The status as shown to the reader in `lang`. */
export function statusText(lang: Lang, status: Status): string {
  return t(lang, `status.${status}` as MessageKey);
}

type Child = Node | string | null | undefined | false;

/** Small element builder. `cls` is a space-separated class list. */
export function h<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  cls = "",
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  if (cls) el.className = cls;
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    el.append(typeof c === "string" ? doc.createTextNode(c) : c);
  }
  return el;
}

/**
 * Badge classes. Only a native-verified item gets the green "verified" style; nothing a machine
 * produced (rules, high confidence, auto status) may look like it. Confidence is neutral.
 */
export function statusClass(status: string): string {
  if (status === "native-verified") return "ct-b ct-b-verified";
  if (status === "needs-native-review") return "ct-b ct-b-review";
  if (status === "auto") return "ct-b ct-b-auto";
  return "ct-b ct-b-neutral";
}

export function confidenceClass(confidence: string): string {
  return confidence === "low" ? "ct-b ct-b-warn" : "ct-b ct-b-neutral";
}

export function reviewClass(verified: boolean): string {
  return verified ? "ct-b ct-b-verified" : "ct-b ct-b-warn";
}

function changeItem(doc: Document, c: ChangeView, lang: Lang): HTMLElement {
  const badge = h(doc, "span", statusClass(c.status), statusText(lang, c.status));
  badge.title = c.note
    ? t(lang, "change.titleNote", { id: c.rowId, kind: c.kind, note: c.note })
    : t(lang, "change.title", { id: c.rowId, kind: c.kind });
  return h(
    doc,
    "li",
    "ct-change",
    h(doc, "span", "ct-tib", c.from),
    h(doc, "span", "ct-arrow", " → "),
    h(doc, "span", "ct-tib", c.to),
    " ",
    badge,
  );
}

function toneChips(doc: Document, w: WordView, lang: Lang): HTMLElement {
  const wrap = h(doc, "span", "ct-tones");
  wrap.setAttribute("role", "img");
  wrap.setAttribute(
    "aria-label",
    t(lang, "tones.label", {
      list: w.tones
        .map((x) => t(lang, x === "H" ? "tone.high" : "tone.low"))
        .join(lang === "zh" ? "、" : ", "),
    }),
  );
  for (const tone of w.tones) {
    const chip = h(doc, "span", `ct-chip ct-chip-${tone}`, tone);
    chip.title = t(lang, tone === "H" ? "tone.highTitle" : "tone.lowTitle");
    wrap.append(chip);
  }
  return wrap;
}

/** Copy `text` to the clipboard; resolves true if it worked. Failures (no permission) are ignored. */
async function copyToClipboard(doc: Document, text: string): Promise<boolean> {
  try {
    const clip = doc.defaultView?.navigator.clipboard;
    if (!clip) return false;
    await clip.writeText(text);
    return true;
  } catch {
    return false;
  }
}

/**
 * The "Dharma Treasure" link of one word: a plain `<a href target="_blank">`. Clicking is the
 * reader's own navigation, so the extension needs no permission and makes no request. The click
 * also copies the word to the clipboard (a harmless extra; a failure is ignored) and shows a tiny
 * toast when that worked.
 */
function dharmaLine(doc: Document, w: WordView, view: ViewOptions): HTMLElement {
  const { lang } = view;
  const target = dharmaTreasureLink(w.tibetan, lang);
  const a = h(doc, "a", "ct-dt-link", t(lang, "dt.link"));
  a.href = target.href;
  a.target = "_blank";
  a.rel = "noopener noreferrer";
  a.title = t(lang, "dt.linkTitle");
  const toast = h(doc, "span", "ct-toast");
  toast.setAttribute("role", "status");
  let timer: number | undefined;
  a.addEventListener("click", () => {
    void copyToClipboard(doc, w.tibetan).then((ok) => {
      if (!ok) return;
      toast.textContent = t(lang, target.direct ? "dt.toastCopied" : "dt.toastPaste");
      const win = doc.defaultView;
      win?.clearTimeout(timer);
      timer = win?.setTimeout(() => {
        toast.textContent = "";
      }, TOAST_MS);
    });
  });
  return h(
    doc,
    "div",
    "ct-dt",
    a,
    h(
      doc,
      "span",
      "ct-dt-ext",
      lang === "zh" ? `（${t(lang, "dt.external")}）` : ` (${t(lang, "dt.external")}) `,
    ),
    toast,
  );
}

function glossBlock(doc: Document, w: WordView, lang: Lang): HTMLElement {
  const chosen = chooseGloss(w.glosses, lang);
  if (!chosen) return h(doc, "div", "ct-gloss ct-none", t(lang, "gloss.none"));
  const g = chosen.gloss;
  const text = h(doc, "span", "ct-gloss-text", g.text);
  text.lang = HTML_LANG[g.lang];
  return h(
    doc,
    "div",
    "ct-gloss",
    h(
      doc,
      "span",
      "ct-gloss-label",
      `${t(lang, g.verified ? "gloss.verified" : "gloss.draft")}${lang === "zh" ? "：" : ": "}`,
    ),
    text,
    chosen.fallback && " ",
    chosen.fallback &&
      h(
        doc,
        "span",
        "ct-b ct-b-neutral ct-gloss-lang",
        t(lang, g.lang === "zh" ? "gloss.onlyZh" : "gloss.onlyEn"),
      ),
    h(
      doc,
      "div",
      "ct-gloss-src",
      t(lang, "gloss.source", {
        status: statusText(lang, g.status),
        source: g.source,
        license: licenseLabel(g.license),
        origin: t(
          lang,
          g.origin === "variant-table" ? "gloss.origin.table" : "gloss.origin.lexicon",
        ),
      }),
    ),
  );
}

function wordItem(doc: Document, w: WordView, view: ViewOptions): HTMLElement {
  const { lang } = view;
  const li = h(doc, "li", "ct-word");
  li.append(
    h(
      doc,
      "div",
      "ct-wtop",
      h(doc, "span", "ct-tib ct-wtib", w.tibetan),
      h(doc, "span", "ct-thl", w.thl || "?"),
      toneChips(doc, w, lang),
    ),
  );
  const method =
    w.method === "lexicon"
      ? t(lang, "method.lexicon", { status: statusText(lang, w.status ?? "auto") })
      : t(lang, "method.rules");
  li.append(
    h(
      doc,
      "div",
      "ct-meta",
      h(
        doc,
        "span",
        confidenceClass(w.confidence),
        t(lang, "confidence", { level: t(lang, `confidence.${w.confidence}` as MessageKey) }),
      ),
      h(doc, "span", "ct-b ct-b-neutral", method),
      h(
        doc,
        "span",
        reviewClass(w.verified),
        t(lang, w.verified ? "review.verified" : "review.unreviewed"),
      ),
    ),
  );
  if (w.warnings.length > 0) {
    li.append(h(doc, "div", "ct-warn", w.warnings.join(" ")));
  }
  li.append(glossBlock(doc, w, lang));
  if (view.dharmaLink) li.append(dharmaLine(doc, w, view));
  return li;
}

/** Render the body (spelling + pronunciation sections) of a result. */
export function renderResult(
  doc: Document,
  r: LookupResult,
  view: ViewOptions = DEFAULT_VIEW,
): HTMLElement {
  const { lang } = view;
  const root = h(doc, "div", "ct-result");
  if (!r.hasTibetan || r.words.length === 0) {
    root.append(h(doc, "p", "ct-muted", t(lang, "result.none")));
    return root;
  }

  const spelling = h(doc, "section", "ct-sec");
  spelling.append(h(doc, "h3", "ct-h", t(lang, "sec.spelling")));
  if (r.unchanged) {
    spelling.append(h(doc, "p", "ct-muted", t(lang, "spelling.unchanged")));
  } else {
    spelling.append(h(doc, "p", "ct-tib ct-norm", r.normalized));
    if (r.changes.length > 0) {
      const ul = h(doc, "ul", "ct-changes");
      for (const c of r.changes) ul.append(changeItem(doc, c, lang));
      spelling.append(ul);
    } else {
      spelling.append(h(doc, "p", "ct-muted", t(lang, "spelling.cleanup")));
    }
  }
  // Warnings come from the core library and are English only.
  for (const w of r.warnings) spelling.append(h(doc, "p", "ct-warn", w));
  root.append(spelling);

  const words = h(doc, "section", "ct-sec");
  words.append(h(doc, "h3", "ct-h", t(lang, "sec.words")));
  if (r.truncated) {
    words.append(
      h(
        doc,
        "p",
        "ct-note",
        t(lang, "words.truncated", { shown: r.words.length, max: r.maxSyllables }),
      ),
    );
  }
  const ul = h(doc, "ul", "ct-words");
  for (const w of r.words) ul.append(wordItem(doc, w, view));
  words.append(ul);
  if (view.dharmaLink) {
    const direct = dharmaTreasureLink("", lang).direct;
    words.append(h(doc, "p", "ct-dt-note", t(lang, direct ? "dt.noteSearch" : "dt.noteHome")));
  }
  root.append(words);
  return root;
}

export function renderFooter(doc: Document, lang: Lang = "en"): HTMLElement {
  return h(doc, "footer", "ct-foot", t(lang, "footer"));
}

/** One sentence for screen readers: how many words, their transliteration, and the review label. */
export function summarize(r: LookupResult, lang: Lang = "en"): string {
  if (!r.hasTibetan || r.words.length === 0) return t(lang, "summary.none");
  const shown = r.words.slice(0, 4).map((w) => w.thl || t(lang, "summary.unknown"));
  const verified = r.words.every((w) => w.verified);
  return t(lang, "summary.words", {
    n: r.words.length,
    list: shown.join(lang === "zh" ? "、" : ", "),
    more: r.words.length > shown.length ? t(lang, "summary.more") : "",
    verdict: t(lang, verified ? "summary.verified" : "summary.unreviewed"),
  });
}
