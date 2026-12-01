/**
 * Pronunciation annotator: UI wiring. All logic that can be tested without a DOM lives in
 * words.ts, session.ts and proposal.ts. This page makes no network requests.
 */
import {
  CONSENT_LINE,
  REVIEWER_VARIETIES,
  VERIFYING_VARIETIES,
  pronunciationProblem,
  toCsv,
  toneCountWarning,
  toJson,
  type AnnotationPronunciation,
  type ReviewerVariety,
  type Tone,
} from "@colloquial-tibetan/core";
import "./style.css";
import {
  BO_AI_NOTICE,
  HTML_LANG,
  LANGUAGE_LABEL,
  LANG_BUTTONS,
  TYPOGRAPHY,
  detectLanguage,
  loadLanguage,
  parseRich,
  saveLanguage,
  translate,
  type Lang,
  type MessageKey,
  type Params,
} from "./i18n";
import { localizeProblem, localizeWarning } from "./problems";
import { proposalFor, proposalToneWarning } from "./proposal";
import {
  browserStorage,
  buildExport,
  checkCorrection,
  checkHandle,
  checkNote,
  clearSavedSession,
  emptySession,
  exportFileName,
  exportProblem,
  handleAsExported,
  loadSession,
  missingAccent,
  progress,
  recordReview,
  saveSession,
  setWords,
  type Review,
  type Session,
} from "./session";
import {
  builtinWords,
  MAX_INPUT_LINES,
  mergeWords,
  wordsFromFile,
  wordsFromTextReport,
  type WordEntry,
} from "./words";

const TOOL = `annotator ${__APP_VERSION__}`;
const TABS = [
  ["words", "nav.words"],
  ["review", "nav.review"],
  ["list", "nav.list"],
  ["export", "nav.export"],
  ["settings", "nav.settings"],
  ["about", "nav.about"],
] as const satisfies readonly (readonly [string, MessageKey])[];
type Tab = (typeof TABS)[number][0];

const storage = browserStorage();
let lang: Lang = detectLanguage(
  loadLanguage(storage),
  typeof navigator === "undefined" ? [] : (navigator.languages ?? [navigator.language]),
);
let session: Session = loadSession(storage) ?? emptySession();
let tab: Tab = session.words.length > 0 ? "review" : "words";
let correctionOpen = false;
let draft = { thl: "", tones: [] as Tone[], note: "" };
/** Texts that were made by an action and stay on screen; kept as functions to re-translate them. */
let wordsMessage: (() => string) | null = null;
let exportMessage: (() => string) | null = null;
let correctionError: (() => string) | null = null;
let storageState: "ok" | "failed" | "unavailable" = "ok";

// ---------------------------------------------------------------------------------------------
// Translation helpers
// ---------------------------------------------------------------------------------------------

function t(key: MessageKey, params?: Params): string {
  return translate(lang, key, params);
}

/** A list of facts in one sentence: "a, b, c." in English, "a，b，c。" in Chinese. */
function sentence(parts: string[]): string {
  const ty = TYPOGRAPHY[lang];
  return parts.join(ty.sep) + ty.stop;
}

/** A translated label, with the raw machine value next to it in the other languages. */
function valueLabel(key: MessageKey, raw: string): string {
  const label = t(key);
  if (lang === "en" || label === raw) return label;
  return lang === "zh" ? `${label}（${raw}）` : `${label} (${raw})`;
}

/** Translate what a core check returned (English text) and make it a clause. */
const problemText = (message: string): string => localizeProblem(t, message);
const warningText = (message: string): string => localizeWarning(t, message);

/** Fill an element with a message that may hold <b> <em> <code> <kbd> <link>; never HTML. */
function setRich(
  el: HTMLElement,
  key: MessageKey,
  params?: Params,
  handlers: { link?: () => void } = {},
): void {
  const nodes: Node[] = parseRich(t(key, params)).map((part) => {
    if (part.tag === null) return document.createTextNode(part.text);
    if (part.tag === "link") {
      return h(
        "button",
        { type: "button", class: "linkbtn", onclick: () => handlers.link?.() },
        part.text,
      );
    }
    return h(part.tag, {}, part.text);
  });
  el.replaceChildren(...nodes);
}

// ---------------------------------------------------------------------------------------------
// Small DOM helpers
// ---------------------------------------------------------------------------------------------

function $<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`missing element #${id}`);
  return el as T;
}

type Kid = Node | string | null | false;

function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Record<string, string | boolean | ((e: Event) => void)> = {},
  ...kids: Kid[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (typeof v === "function") el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false) el.setAttribute(k, v);
  }
  for (const kid of kids) if (kid !== null && kid !== false) el.append(kid);
  return el;
}

function announce(message: string): void {
  $("live").textContent = "";
  // Re-set on the next tick so identical messages are announced again.
  setTimeout(() => ($("live").textContent = message), 30);
}

function save(): void {
  const ok = saveSession(storage, session);
  storageState = ok ? "ok" : storage ? "failed" : "unavailable";
  renderStorageNotice();
}

function renderStorageNotice(): void {
  const notice = $("storage-notice");
  notice.hidden = storageState === "ok";
  notice.textContent =
    storageState === "failed"
      ? t("storage.failed")
      : storageState === "unavailable"
        ? t("storage.unavailable")
        : "";
}

// ---------------------------------------------------------------------------------------------
// Tabs and header
// ---------------------------------------------------------------------------------------------

function renderNav(): void {
  const nav = $("nav");
  nav.replaceChildren(
    ...TABS.map(([id, key]) =>
      h(
        "button",
        {
          type: "button",
          "data-tab": id,
          ...(id === tab ? { "aria-current": "page" } : {}),
          onclick: () => showTab(id, true),
        },
        t(key),
      ),
    ),
  );
}

function showTab(next: Tab, focusHeading = false): void {
  if (tab === "review" && next !== "review") correctionOpen = false;
  tab = next;
  for (const [id] of TABS) $(`panel-${id}`).hidden = id !== tab;
  renderNav();
  if (tab === "words") renderWords();
  if (tab === "review") renderReview();
  if (tab === "list") renderList();
  if (tab === "export") renderExport();
  if (tab === "settings") renderSettings();
  if (focusHeading) $(`h-${tab}`).focus();
}

function renderProgress(): void {
  const p = progress(session);
  $("progress-wrap").hidden = p.total === 0;
  if (p.total === 0) return;
  const bar = $("progress");
  bar.setAttribute("aria-valuemax", String(p.total));
  bar.setAttribute("aria-valuenow", String(p.reviewed));
  $("progress-fill").style.width = `${(100 * p.reviewed) / p.total}%`;
  $("progress-text").textContent =
    t("progress.text", { reviewed: p.reviewed, total: p.total }) +
    (p.skipped > 0 ? TYPOGRAPHY[lang].join + t("progress.skipped", { n: p.skipped }) : "") +
    (p.wrong > 0 ? t("progress.wrong", { n: p.wrong }) : "");
}

// ---------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------

function setList(words: WordEntry[], message: () => string): void {
  setWords(session, words);
  save();
  renderProgress();
  renderWords();
  wordsMessage = message;
  $("words-msg").textContent = message();
  announce(message());
}

/**
 * What was left out of a paste or file and why: text that glues Latin letters or digits to
 * Tibetan is never guessed at, and text with the marks U+0F35, U+0F37 or U+0F39 is never
 * changed (the lexicon does not accept these marks in words); both are only left out, and said.
 */
function leftOutNote(r: { mixed: number; marked: number }): string[] {
  return [
    r.mixed > 0 ? t("msg.mixed", { n: r.mixed }) : "",
    r.marked > 0 ? t("msg.marked", { n: r.marked }) : "",
  ].filter(Boolean);
}

/** `what` and `extra` are made when the message is shown, so a language switch re-translates it. */
function addIncoming(
  incoming: WordEntry[],
  what: () => string,
  extra: () => string = () => "",
): void {
  const merged = mergeWords(session.words, incoming);
  setList(merged.words, () =>
    sentence(
      [
        t("msg.added", { what: what(), n: merged.added }),
        merged.duplicates > 0 ? t("msg.duplicates", { n: merged.duplicates }) : "",
        extra(),
      ].filter(Boolean),
    ),
  );
}

const BUILTIN = builtinWords();

function renderWords(): void {
  const n = session.words.length;
  $("word-count").textContent = t("count.words", { n });
  $("add-builtin").textContent = t("words.addBuiltin", { n: BUILTIN.length });
  ($("start-review") as HTMLButtonElement).disabled = n === 0;
  $("words-msg").textContent = wordsMessage ? wordsMessage() : "";
  renderAccentWarnings();
}

function bindWords(): void {
  $("add-builtin").addEventListener("click", () =>
    addIncoming(BUILTIN, () => t("msg.builtinWhat")),
  );
  $("add-paste").addEventListener("click", () => {
    const text = ($("paste") as HTMLTextAreaElement).value;
    const includeUnknown = ($("include-unknown") as HTMLInputElement).checked;
    const report = wordsFromTextReport(text, { includeUnknown });
    const found = report.words;
    if (found.length === 0) {
      setList(session.words, () => {
        const skipped = leftOutNote(report);
        return (
          t("msg.noWordsText") + (skipped.length ? TYPOGRAPHY[lang].join + sentence(skipped) : "")
        );
      });
      return;
    }
    addIncoming(
      found,
      () => t("msg.textWhat", { n: found.length }),
      () => leftOutNote(report).join(TYPOGRAPHY[lang].sep),
    );
  });
  $("file").addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    file
      .text()
      .then((text) => {
        const r = wordsFromFile(file.name, text);
        const extra = (): string =>
          [
            r.ignored > 0 ? t("msg.ignoredLines", { n: r.ignored }) : "",
            ...leftOutNote(r),
            r.truncated ? t("msg.truncated", { n: MAX_INPUT_LINES }) : "",
          ]
            .filter(Boolean)
            .join(TYPOGRAPHY[lang].sep);
        if (r.words.length === 0) {
          setList(session.words, () => t("msg.noWordsFile", { file: file.name }));
        } else {
          addIncoming(r.words, () => file.name, extra);
        }
      })
      .catch(() => setList(session.words, () => t("msg.readFail", { file: file.name })))
      .finally(() => {
        input.value = "";
      });
  });
  $("start-review").addEventListener("click", () => showTab("review", true));
}

// ---------------------------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------------------------

function currentWord(): WordEntry | undefined {
  return session.words[session.index];
}

function verdictLabel(r: Review | undefined): string {
  if (!r) return "";
  return t(
    r.verdict === "right"
      ? "verdict.right"
      : r.verdict === "wrong"
        ? "verdict.wrong"
        : "verdict.skip",
  );
}

function toneBadge(tone: Tone): HTMLElement {
  return h(
    "span",
    { class: `tone ${tone}`, title: t(tone === "H" ? "tone.high" : "tone.low") },
    tone,
  );
}

/** Put focus on the word heading of the review card, so keyboard and screen reader users land there. */
function focusWord(): void {
  document.getElementById("word")?.focus({ preventScroll: true });
}

function go(index: number): void {
  if (session.words.length === 0) return;
  session.index = Math.max(0, Math.min(index, session.words.length - 1));
  correctionOpen = false;
  correctionError = null;
  save();
  renderReview();
  focusWord();
}

function afterVerdict(): void {
  const last = session.words.length - 1;
  if (session.index < last) session.index += 1;
  correctionOpen = false;
  correctionError = null;
  save();
  renderProgress();
  renderReview();
  focusWord();
}

/** Why the machine proposal cannot be accepted as it is (null if it can). */
function proposalProblem(word: string): string | null {
  const g = proposalFor(word);
  return pronunciationProblem({ thl: g.thl, tones: g.tones });
}

function markRight(): void {
  const w = currentWord();
  if (!w) return;
  if (proposalProblem(w.word)) {
    announce(t("review.cannotAcceptLive"));
    return;
  }
  const g = proposalFor(w.word);
  recordReview(session, w.word, {
    verdict: "right",
    proposed: { thl: g.thl, tones: g.tones },
    corrected: null,
    note: "",
  });
  announce(t("announce.right", { word: w.word }));
  afterVerdict();
}

function markSkip(): void {
  const w = currentWord();
  if (!w) return;
  const g = proposalFor(w.word);
  recordReview(session, w.word, {
    verdict: "skip",
    proposed: { thl: g.thl, tones: g.tones },
    corrected: null,
    note: "",
  });
  announce(t("announce.skip", { word: w.word }));
  afterVerdict();
}

function openCorrection(): void {
  const w = currentWord();
  if (!w) return;
  const existing = session.reviews[w.word];
  const g = proposalFor(w.word);
  const base: AnnotationPronunciation =
    existing?.verdict === "wrong" && existing.corrected
      ? existing.corrected
      : { thl: g.thl, tones: g.tones };
  draft = {
    thl: base.thl,
    tones: [...base.tones],
    note: existing?.verdict === "wrong" ? existing.note : "",
  };
  correctionOpen = true;
  correctionError = null;
  renderReview();
  const input = document.getElementById("c-thl") as HTMLInputElement | null;
  input?.focus();
  input?.select();
}

function cancelCorrection(): void {
  correctionOpen = false;
  correctionError = null;
  renderReview();
  focusWord();
}

function saveCorrection(withoutCorrection = false): void {
  const w = currentWord();
  if (!w) return;
  const g = proposalFor(w.word);
  const proposed = { thl: g.thl, tones: g.tones };
  const note = draft.note;
  if (withoutCorrection) {
    const noteError = checkNote(note);
    const error = document.getElementById("c-error");
    if (noteError) {
      correctionError = () => t("corr.fixNote", { problem: problemText(noteError) });
      if (error) error.textContent = correctionError();
      document.getElementById("c-note")?.focus();
      return;
    }
    recordReview(session, w.word, { verdict: "wrong", proposed, corrected: null, note });
    announce(t("announce.wrongNoCorrection", { word: w.word }));
    afterVerdict();
    return;
  }
  const check = checkCorrection(draft, proposed, w.word);
  const error = document.getElementById("c-error");
  if (!check.ok) {
    correctionError = () => t("corr.fixCorrection", { problem: problemText(check.error) });
    if (error) error.textContent = correctionError();
    document.getElementById("c-thl")?.focus();
    return;
  }
  if (check.warning) announce(t("warn.prefix", { text: warningText(check.warning) }));
  if (check.sameAsProposal) {
    recordReview(session, w.word, { verdict: "right", proposed, corrected: null, note });
    announce(t("announce.sameAsProposal", { word: w.word }));
  } else {
    recordReview(session, w.word, {
      verdict: "wrong",
      proposed,
      corrected: check.pronunciation,
      note,
    });
    announce(t("announce.wrongCorrection", { word: w.word }));
  }
  afterVerdict();
}

function renderToneRow(focusIndex?: number): void {
  const row = $("tone-row");
  row.replaceChildren(
    ...draft.tones.map((tone, i) =>
      h(
        "button",
        {
          type: "button",
          class: `tone-toggle ${tone}`,
          "aria-label": t("corr.toneAria", {
            i: i + 1,
            tone: t(tone === "H" ? "tone.highWord" : "tone.lowWord"),
          }),
          onclick: () => {
            draft.tones[i] = tone === "H" ? "L" : "H";
            renderToneRow(i);
          },
        },
        tone,
      ),
    ),
  );
  if (draft.tones.length === 0) {
    row.append(h("span", { class: "hint" }, t("corr.noTones")));
  }
  const w = currentWord();
  const toneWarning = w ? toneCountWarning(w.word, draft.tones.length) : null;
  $("c-tone-warning").textContent = toneWarning
    ? t("warn.prefix", { text: warningText(toneWarning) })
    : "";
  ($("tone-remove") as HTMLButtonElement).disabled = draft.tones.length <= 1;
  ($("tone-add") as HTMLButtonElement).disabled = draft.tones.length >= 12;
  if (focusIndex !== undefined) (row.children[focusIndex] as HTMLElement | undefined)?.focus();
}

function correctionForm(): HTMLElement {
  const thl = h("input", {
    type: "text",
    id: "c-thl",
    "aria-describedby": "c-thl-hint",
    autocomplete: "off",
    autocapitalize: "off",
    spellcheck: "false",
    value: draft.thl,
    oninput: (e) => {
      draft.thl = (e.target as HTMLInputElement).value;
    },
  });
  thl.value = draft.thl;
  const note = h("textarea", {
    id: "c-note",
    rows: "2",
    maxlength: "500",
    "aria-describedby": "c-note-hint",
    oninput: (e) => {
      draft.note = (e.target as HTMLTextAreaElement).value;
    },
    onkeydown: (e) => {
      const k = e as KeyboardEvent;
      if (k.key === "Enter" && (k.ctrlKey || k.metaKey)) {
        k.preventDefault();
        saveCorrection();
      } else if (k.key === "Escape" && draft.note.trim() !== "") {
        // Esc closes the whole form; do not throw away a typed note without asking.
        k.preventDefault();
        k.stopPropagation();
        if (window.confirm(t("corr.discardConfirm"))) cancelCorrection();
      }
    },
  });
  note.value = draft.note;
  const form = h(
    "form",
    {
      class: "correction",
      id: "correction",
      "aria-label": t("corr.aria"),
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        saveCorrection();
      },
    },
    h("h3", {}, t("corr.heading")),
    h("label", { for: "c-thl" }, t("corr.thlLabel")),
    thl,
    h("p", { class: "hint", id: "c-thl-hint" }, t("corr.thlHint")),
    h(
      "fieldset",
      {},
      h("legend", {}, t("corr.tonesLegend")),
      h("div", { class: "tone-row", id: "tone-row" }),
      h("p", { class: "meta warn", id: "c-tone-warning", role: "status" }),
      h(
        "div",
        { class: "row" },
        h(
          "button",
          {
            type: "button",
            class: "btn",
            id: "tone-add",
            onclick: () => {
              draft.tones.push("L");
              renderToneRow(draft.tones.length - 1);
            },
          },
          t("corr.addTone"),
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            id: "tone-remove",
            onclick: () => {
              draft.tones.pop();
              renderToneRow();
            },
          },
          t("corr.removeTone"),
        ),
      ),
    ),
    h("label", { for: "c-note" }, t("corr.noteLabel")),
    note,
    h("p", { class: "hint", id: "c-note-hint" }, t("corr.noteHint")),
    h(
      "p",
      { class: "error", id: "c-error", role: "alert" },
      correctionError ? correctionError() : "",
    ),
    h(
      "div",
      { class: "row" },
      h("button", { type: "submit", class: "btn primary" }, t("corr.save")),
      h("button", { type: "button", class: "btn", onclick: cancelCorrection }, t("corr.cancel")),
      h(
        "button",
        { type: "button", class: "btn", onclick: () => saveCorrection(true) },
        t("corr.wrongNoCorrection"),
      ),
    ),
  );
  return form;
}

function renderReview(): void {
  const body = $("review-body");
  const w = currentWord();
  if (!w) {
    body.replaceChildren(
      h(
        "div",
        { class: "card" },
        h("p", {}, t("review.empty")),
        h(
          "button",
          { type: "button", class: "btn primary", onclick: () => showTab("words", true) },
          t("review.chooseWords"),
        ),
      ),
    );
    return;
  }
  const g = proposalFor(w.word);
  const problem = proposalProblem(w.word);
  const existing = session.reviews[w.word];
  const p = progress(session);
  const chips = g.syllables.map((s) =>
    h(
      "li",
      { class: "chip" },
      h("span", { class: "tib", lang: "bo" }, s.tibetan),
      h("span", { class: "syl" }, s.thl || "?"),
      toneBadge(s.tone),
    ),
  );
  const toneWarning = proposalToneWarning(w.word);
  const toneLine =
    g.tones.length === g.syllables.length
      ? null
      : h(
          "p",
          { class: "meta" },
          t("review.tonesLine", { tones: g.tones.join(" "), n: g.tones.length }),
        );

  const nodes: Kid[] = [];
  if (p.total > 0 && p.reviewed + p.skipped === p.total) {
    nodes.push(
      h(
        "div",
        { class: "done" },
        t("review.done", { reviewed: p.reviewed, skipped: p.skipped }) + " ",
        h(
          "button",
          { type: "button", class: "btn", onclick: () => showTab("export", true) },
          t("review.goExport"),
        ),
      ),
    );
  }
  nodes.push(
    h(
      "article",
      { class: "card", "aria-labelledby": "word" },
      h(
        "p",
        { class: "count" },
        h("span", {}, t("review.wordOf", { i: session.index + 1, total: session.words.length })),
        existing ? h("span", { class: `badge ${existing.verdict}` }, verdictLabel(existing)) : null,
      ),
      h("h3", { class: "word", lang: "bo", id: "word", tabindex: "-1" }, w.word),
      w.input && w.input !== w.word
        ? h(
            "p",
            { class: "normalized" },
            t("review.normalizedFrom") + " ",
            h("span", { lang: "bo" }, w.input),
          )
        : null,
      h(
        "section",
        { class: "proposal", "aria-label": t("review.proposalAria") },
        h("h3", {}, t("review.proposalHeading")),
        h("p", { class: "thl", lang: "en" }, g.thl || "?"),
        h("ul", { class: "chips", "aria-label": t("review.syllablesAria") }, ...chips),
        toneLine,
        toneWarning
          ? h(
              "p",
              { class: "meta warn", id: "tone-warning" },
              t("warn.prefix", { text: warningText(toneWarning) }),
            )
          : null,
        h(
          "p",
          { class: "meta" },
          t("review.method", {
            method:
              g.method === "lexicon" && g.status
                ? [
                    valueLabel("val.method.lexicon", "lexicon"),
                    valueLabel(statusKey(g.status), g.status),
                  ].join(TYPOGRAPHY[lang].sep)
                : valueLabel(`val.method.${g.method}` as MessageKey, g.method),
            confidence: valueLabel(`val.confidence.${g.confidence}` as MessageKey, g.confidence),
          }),
        ),
        ...g.warnings.map((m) =>
          h("p", { class: "meta warn" }, t("warn.prefix", { text: warningText(m) })),
        ),
        problem
          ? h(
              "p",
              { class: "meta warn", id: "proposal-problem" },
              t("review.cannotAccept", { problem: problemText(problem) }),
            )
          : null,
      ),
      h(
        "div",
        { class: "actions", role: "group", "aria-label": t("verdict.group") },
        h(
          "button",
          {
            type: "button",
            class: "btn right",
            id: "btn-right",
            "aria-keyshortcuts": "1 ArrowRight",
            disabled: problem !== null,
            onclick: markRight,
          },
          t("btn.right") + " ",
          h("kbd", {}, "1"),
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn wrong",
            id: "btn-wrong",
            "aria-keyshortcuts": "2",
            onclick: openCorrection,
          },
          t("btn.wrong") + " ",
          h("kbd", {}, "2"),
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            id: "btn-skip",
            "aria-keyshortcuts": "s",
            onclick: markSkip,
          },
          t("btn.skip") + " ",
          h("kbd", {}, "s"),
        ),
        h(
          "button",
          {
            type: "button",
            class: "btn",
            id: "btn-back",
            "aria-keyshortcuts": "ArrowLeft k",
            disabled: session.index === 0,
            onclick: () => go(session.index - 1),
          },
          t("btn.back") + " ",
          h("kbd", {}, "←"),
        ),
      ),
      existing && !correctionOpen ? existingState(existing) : null,
      correctionOpen ? correctionForm() : null,
    ),
  );
  body.replaceChildren(...(nodes.filter(Boolean) as Node[]));
  if (correctionOpen) renderToneRow();
}

/** The catalog key of the label of a lexicon status. */
function statusKey(status: string): MessageKey {
  return `val.status.${status}` as MessageKey;
}

function existingState(r: Review): HTMLElement {
  if (r.verdict === "wrong") {
    return h(
      "p",
      { class: "review-state" },
      r.corrected
        ? t("state.corrected", { thl: r.corrected.thl, tones: r.corrected.tones.join(" ") })
        : t("state.wrongNoCorrection"),
      r.note ? TYPOGRAPHY[lang].join + t("state.note", { note: r.note }) : "",
    );
  }
  if (r.verdict === "right") return h("p", { class: "review-state" }, t("state.right"));
  return h("p", { class: "review-state" }, t("state.skip"));
}

/** True if the key press happens on something that has its own keyboard behaviour. */
function onControl(t: HTMLElement | null): boolean {
  if (!t) return false;
  return (
    ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A", "SUMMARY"].includes(t.tagName) ||
    t.isContentEditable ||
    t.closest("nav, button, a, summary, [role='tab']") !== null
  );
}

function bindKeys(): void {
  document.addEventListener("keydown", (e) => {
    if (tab !== "review" || e.ctrlKey || e.metaKey || e.altKey) return;
    const t = e.target as HTMLElement | null;
    const inField =
      !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT");
    if (correctionOpen) {
      if (e.key === "Escape") {
        e.preventDefault();
        cancelCorrection();
      } else if (e.key === "Enter" && !inField && t?.tagName !== "BUTTON") {
        e.preventDefault();
        saveCorrection();
      }
      return;
    }
    // The shortcuts work only when focus is on the page or the review card itself, never on a
    // tab, a button, a link or a form control (they have their own keys).
    if (onControl(t) || session.words.length === 0) return;
    switch (e.key) {
      case "1":
      case "ArrowRight":
        e.preventDefault();
        markRight();
        break;
      case "2":
        e.preventDefault();
        openCorrection();
        break;
      case "s":
      case "S":
        e.preventDefault();
        markSkip();
        break;
      case "ArrowLeft":
      case "k":
      case "K":
        e.preventDefault();
        go(session.index - 1);
        break;
      default:
    }
  });
}

// ---------------------------------------------------------------------------------------------
// List
// ---------------------------------------------------------------------------------------------

function renderList(): void {
  const filter = ($("list-filter") as HTMLSelectElement).value;
  const items: HTMLElement[] = [];
  session.words.forEach((w, i) => {
    const r = session.reviews[w.word];
    const state = r ? r.verdict : "open";
    if (filter !== "all" && filter !== state) return;
    const label = r ? verdictLabel(r) : t("list.notReviewed");
    items.push(
      h(
        "li",
        {},
        h(
          "button",
          {
            type: "button",
            ...(i === session.index ? { "aria-current": "true" } : {}),
            "aria-label": t("list.itemAria", { i: i + 1, word: w.word, state: label }),
            onclick: () => {
              session.index = i;
              correctionOpen = false;
              save();
              showTab("review", true);
            },
          },
          h("span", { class: "num" }, String(i + 1)),
          h("span", { class: "tib", lang: "bo" }, w.word),
          h("span", { class: `mark ${state}` }, r ? label : "–"),
        ),
      ),
    );
  });
  $("word-list").replaceChildren(
    ...(items.length > 0
      ? items
      : [
          h(
            "li",
            { class: "hint" },
            session.words.length === 0 ? t("list.none") : t("list.noMatch"),
          ),
        ]),
  );
}

// ---------------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------------

function exportReady(): boolean {
  return (
    ($("consent") as HTMLInputElement).checked &&
    exportProblem(session) === null &&
    buildExport(session, TOOL).items.length > 0
  );
}

function renderExport(): void {
  const p = progress(session);
  // The handle exactly as it will be exported and checked, the same text the error quotes.
  const handle = handleAsExported(session);
  const lines = [
    t("export.sum.verdicts", {
      n: p.right + p.wrong + p.skipped,
      right: p.right,
      wrong: p.wrong,
      skip: p.skipped,
    }),
    handle ? t("export.sum.handle", { handle }) : t("export.sum.noHandle"),
    session.nativeSpeaker ? t("export.sum.native") : t("export.sum.notNative"),
    session.variety
      ? t("export.sum.variety", { variety: varietyLabel(session.variety) })
      : t("export.sum.noVariety"),
  ];
  const handleError = checkHandle(session);
  if (handleError) lines.push(t("export.sum.fixHandle", { problem: problemText(handleError) }));
  if (session.nativeSpeaker && !handle) lines.push(t("export.sum.nativeNoHandle"));
  $("export-summary").textContent = lines.join(TYPOGRAPHY[lang].join);
  renderAccentWarnings();
  $("export-hint").textContent = exportMessage ? exportMessage() : "";
  for (const id of ["export-json", "export-csv"]) {
    ($(id) as HTMLButtonElement).disabled = !exportReady();
  }
}

/** The label of an accent, with its id next to it outside English. */
function varietyLabel(v: ReviewerVariety): string {
  return valueLabel(`variety.${v}` as MessageKey, v);
}

function download(name: string, text: string, mime: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function doExport(kind: "json" | "csv"): void {
  if (!exportReady()) return;
  const now = new Date();
  const file = buildExport(session, TOOL, now);
  const name = exportFileName(kind, now);
  if (kind === "json") download(name, toJson(file), "application/json");
  else download(name, toCsv(file), "text/csv;charset=utf-8");
  exportMessage = () => t("export.done", { n: file.items.length, file: name });
  $("export-hint").textContent = exportMessage();
  announce(exportMessage());
}

function bindExport(): void {
  $("consent").addEventListener("change", renderExport);
  $("export-json").addEventListener("click", () => doExport("json"));
  $("export-csv").addEventListener("click", () => doExport("csv"));
}

// ---------------------------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------------------------

function renderSettings(): void {
  ($("handle") as HTMLInputElement).value = session.reviewer;
  ($("native") as HTMLInputElement).checked = session.nativeSpeaker;
  ($("variety") as HTMLSelectElement).value = session.variety;
  updateHandlePreview();
  updateVarietyStatus();
}

function updateHandlePreview(): void {
  const handle = handleAsExported(session);
  const problem = checkHandle(session);
  const input = $("handle");
  if (problem) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  $("handle-error").textContent = problem ? problemText(problem) + TYPOGRAPHY[lang].stop : "";
  $("handle-preview").textContent = problem
    ? ""
    : handle === ""
      ? t("settings.handleAnonymous")
      : t("settings.handleExportedAs", { handle });
}

/** What the answers will count as, in plain words, for the accent chosen. */
function updateVarietyStatus(): void {
  $("variety-status").textContent = !session.nativeSpeaker
    ? ""
    : session.variety === ""
      ? ""
      : (VERIFYING_VARIETIES as readonly string[]).includes(session.variety)
        ? t("settings.verifyYes")
        : t("settings.verifyOther");
  renderAccentWarnings();
}

/**
 * The warning for a native speaker who chose no accent (Settings, Words and Export): the
 * answers are saved as needs-native-review until an accent is chosen.
 */
function renderAccentWarnings(): void {
  const missing = missingAccent(session);
  for (const id of ["accent-warning-settings", "accent-warning-words", "accent-warning-export"]) {
    const el = $(id);
    el.hidden = !missing;
    el.textContent = missing ? t("accent.missing") : "";
  }
}

function bindSettings(): void {
  $("handle").addEventListener("input", (e) => {
    session.reviewer = (e.target as HTMLInputElement).value;
    updateHandlePreview();
    save();
  });
  $("native").addEventListener("change", (e) => {
    session.nativeSpeaker = (e.target as HTMLInputElement).checked;
    updateHandlePreview();
    updateVarietyStatus();
    save();
  });
  $("variety").addEventListener("change", (e) => {
    const value = (e.target as HTMLSelectElement).value;
    session.variety = (REVIEWER_VARIETIES as readonly string[]).includes(value)
      ? (value as ReviewerVariety)
      : "";
    updateVarietyStatus();
    save();
  });
  $("clear-session").addEventListener("click", () => {
    const n = session.words.length;
    const msg = t("settings.clearConfirm", {
      words: t("count.words", { n }),
      verdicts: t("count.verdicts", { n: Object.keys(session.reviews).length }),
    });
    if (!window.confirm(msg)) return;
    clearSavedSession(storage);
    session = emptySession();
    correctionOpen = false;
    correctionError = null;
    exportMessage = null;
    ($("consent") as HTMLInputElement).checked = false;
    renderProgress();
    showTab("words", true);
    wordsMessage = () => t("msg.cleared");
    $("words-msg").textContent = wordsMessage();
    announce(t("msg.cleared"));
  });
}

// ---------------------------------------------------------------------------------------------
// Language
// ---------------------------------------------------------------------------------------------

/** Static page text: everything with a data-i18n attribute, the switcher, <html lang>, <title>. */
function applyStatic(): void {
  const root = document.documentElement;
  root.lang = HTML_LANG[lang];
  document.title = t("app.title");
  document.querySelector('meta[name="description"]')?.setAttribute("content", t("app.description"));
  $("lang-label").textContent = LANGUAGE_LABEL;
  for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-lang]")) {
    const l = b.dataset.lang as Lang;
    b.textContent = LANG_BUTTONS[l].label;
    b.title = LANG_BUTTONS[l].title;
    b.setAttribute("aria-pressed", String(l === lang));
  }
  const richParams: Partial<Record<MessageKey, Params>> = {
    "about.offline": { version: __APP_VERSION__ },
  };
  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n]")) {
    el.textContent = t(el.dataset.i18n as MessageKey);
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n-rich]")) {
    const key = el.dataset.i18nRich as MessageKey;
    setRich(el, key, richParams[key], { link: () => showTab("settings", true) });
  }
  for (const el of document.querySelectorAll<HTMLElement>("[data-i18n-attr]")) {
    for (const pair of (el.dataset.i18nAttr as string).split(";")) {
      const [attr, key] = pair.split(":");
      if (attr && key) el.setAttribute(attr, t(key as MessageKey));
    }
  }
  // The consent line is always the exact English text; other languages add the translation.
  $("consent-text").textContent = CONSENT_LINE;
  const translation = $("consent-translation");
  translation.hidden = lang === "en";
  translation.textContent = lang === "en" ? "" : t("export.consentTranslation");
  translation.lang = HTML_LANG[lang];
  // The Tibetan interface is an AI draft: say so, in Tibetan and in English.
  $("ai-notice").hidden = lang !== "bo";
  $("ai-notice-bo").textContent = BO_AI_NOTICE.bo;
  $("ai-notice-en").textContent = BO_AI_NOTICE.en;
}

/** Show everything again in the current language; review state, drafts and focus stay as they are. */
function renderAll(): void {
  applyStatic();
  renderStorageNotice();
  renderProgress();
  showTab(tab);
}

function setLanguage(next: Lang): void {
  if (next === lang) return;
  lang = next;
  saveLanguage(storage, lang);
  renderAll();
}

function bindLanguage(): void {
  for (const b of document.querySelectorAll<HTMLButtonElement>("button[data-lang]")) {
    b.addEventListener("click", () => setLanguage(b.dataset.lang as Lang));
  }
}

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------

function init(): void {
  bindLanguage();
  bindWords();
  bindExport();
  bindSettings();
  bindKeys();
  $("list-filter").addEventListener("change", renderList);
  if (!storage) save();
  renderAll();
}

init();
