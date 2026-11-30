/**
 * DOM rendering of a `LookupResult`, shared by the page popover and the toolbar popup.
 * Only `createElement` / `textContent` are used (no innerHTML), so page text can never become markup.
 */
import {
  FOOTER,
  LABEL_NO_GLOSS,
  licenseLabel,
  statusLabel,
  type ChangeView,
  type LookupResult,
  type WordView,
} from "./lookup";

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

function changeItem(doc: Document, c: ChangeView): HTMLElement {
  const badge = h(doc, "span", statusClass(c.status), statusLabel(c.status));
  badge.title = `Variant table row ${c.rowId} (${c.kind})${c.note ? `: ${c.note}` : ""}`;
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

function toneChips(doc: Document, w: WordView): HTMLElement {
  const wrap = h(doc, "span", "ct-tones");
  wrap.setAttribute("role", "img");
  wrap.setAttribute(
    "aria-label",
    `tones: ${w.tones.map((t) => (t === "H" ? "high" : "low")).join(", ")}`,
  );
  for (const t of w.tones) {
    const chip = h(doc, "span", `ct-chip ct-chip-${t}`, t);
    chip.title = t === "H" ? "High register tone" : "Low register tone";
    wrap.append(chip);
  }
  return wrap;
}

function wordItem(doc: Document, w: WordView): HTMLElement {
  const li = h(doc, "li", "ct-word");
  li.append(
    h(
      doc,
      "div",
      "ct-wtop",
      h(doc, "span", "ct-tib ct-wtib", w.tibetan),
      h(doc, "span", "ct-thl", w.thl || "?"),
      toneChips(doc, w),
    ),
  );
  const method =
    w.method === "lexicon"
      ? `lexicon entry (${statusLabel(w.status ?? "auto")})`
      : "rules (no lexicon entry)";
  li.append(
    h(
      doc,
      "div",
      "ct-meta",
      h(doc, "span", confidenceClass(w.confidence), `confidence: ${w.confidence}`),
      h(doc, "span", "ct-b ct-b-neutral", method),
      h(doc, "span", reviewClass(w.verified), w.reviewLabel),
    ),
  );
  if (w.warnings.length > 0) {
    li.append(h(doc, "div", "ct-warn", w.warnings.join(" ")));
  }
  if (w.gloss) {
    const g = w.gloss;
    li.append(
      h(
        doc,
        "div",
        "ct-gloss",
        h(doc, "span", "ct-gloss-label", `${g.label}: `),
        h(doc, "span", "ct-gloss-text", g.text),
        h(
          doc,
          "div",
          "ct-gloss-src",
          `status ${statusLabel(g.status)} · source ${g.source} (${licenseLabel(g.license)}) · ${
            g.origin === "variant-table" ? "orthography table" : "lexicon"
          }`,
        ),
      ),
    );
  } else {
    li.append(h(doc, "div", "ct-gloss ct-none", LABEL_NO_GLOSS));
  }
  return li;
}

/** Render the body (spelling + pronunciation sections) of a result. */
export function renderResult(doc: Document, r: LookupResult): HTMLElement {
  const root = h(doc, "div", "ct-result");
  if (!r.hasTibetan || r.words.length === 0) {
    root.append(h(doc, "p", "ct-muted", "No Tibetan text found in the selection."));
    return root;
  }

  const spelling = h(doc, "section", "ct-sec");
  spelling.append(h(doc, "h3", "ct-h", "Normalized spelling"));
  if (r.unchanged) {
    spelling.append(h(doc, "p", "ct-muted", "unchanged"));
  } else {
    spelling.append(h(doc, "p", "ct-tib ct-norm", r.normalized));
    if (r.changes.length > 0) {
      const ul = h(doc, "ul", "ct-changes");
      for (const c of r.changes) ul.append(changeItem(doc, c));
      spelling.append(ul);
    } else {
      spelling.append(
        h(doc, "p", "ct-muted", "Unicode clean-up only (no variant spellings found)."),
      );
    }
  }
  for (const w of r.warnings) spelling.append(h(doc, "p", "ct-warn", w));
  root.append(spelling);

  const words = h(doc, "section", "ct-sec");
  words.append(h(doc, "h3", "ct-h", "Pronunciation (Lhasa) and meaning"));
  if (r.truncated) {
    words.append(
      h(
        doc,
        "p",
        "ct-note",
        `Showing first ${r.words.length} words (the selection has more than ${r.maxSyllables} syllables).`,
      ),
    );
  }
  const ul = h(doc, "ul", "ct-words");
  for (const w of r.words) ul.append(wordItem(doc, w));
  words.append(ul);
  root.append(words);
  return root;
}

export function renderFooter(doc: Document): HTMLElement {
  return h(doc, "footer", "ct-foot", FOOTER);
}

/** One sentence for screen readers: how many words, their transliteration, and the review label. */
export function summarize(r: LookupResult): string {
  if (!r.hasTibetan || r.words.length === 0) return "Colloquial Tibetan: no Tibetan text found.";
  const shown = r.words.slice(0, 4).map((w) => w.thl || "unknown");
  const more = r.words.length > shown.length ? ", and more" : "";
  const n = r.words.length;
  const verified = r.words.every((w) => w.verified);
  return (
    `Colloquial Tibetan: ${n} ${n === 1 ? "word" : "words"}: ${shown.join(", ")}${more}. ` +
    (verified ? "Native-verified." : "Machine-generated, not reviewed.")
  );
}
