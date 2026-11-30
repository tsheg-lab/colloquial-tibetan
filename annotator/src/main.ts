/**
 * Pronunciation annotator: UI wiring. All logic that can be tested without a DOM lives in
 * words.ts, session.ts and proposal.ts. This page makes no network requests.
 */
import {
  CONSENT_LINE,
  pronunciationProblem,
  sanitizeHandle,
  toCsv,
  toneCountWarning,
  toJson,
  type AnnotationPronunciation,
  type Tone,
} from "@colloquial-tibetan/core";
import "./style.css";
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
  loadSession,
  progress,
  recordReview,
  saveSession,
  setWords,
  type Review,
  type Session,
} from "./session";
import {
  BUILTIN_LABEL,
  builtinWords,
  mergeWords,
  wordsFromFile,
  wordsFromTextReport,
  type WordEntry,
} from "./words";

const TOOL = `annotator ${__APP_VERSION__}`;
const TABS = [
  ["words", "Words"],
  ["review", "Review"],
  ["list", "List"],
  ["export", "Export"],
  ["settings", "Settings"],
  ["about", "About"],
] as const;
type Tab = (typeof TABS)[number][0];

const storage = browserStorage();
let session: Session = loadSession(storage) ?? emptySession();
let tab: Tab = session.words.length > 0 ? "review" : "words";
let correctionOpen = false;
let draft = { thl: "", tones: [] as Tone[], note: "" };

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

function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

function save(): void {
  const ok = saveSession(storage, session);
  const notice = $("storage-notice");
  if (ok) {
    notice.hidden = true;
  } else {
    notice.hidden = false;
    notice.textContent = storage
      ? "Autosave failed (browser storage may be full). Export your work before closing this page."
      : "Autosave is not available in this browser (private window or blocked site data). Your work is kept only while this page stays open, so export it before closing.";
  }
}

// ---------------------------------------------------------------------------------------------
// Tabs and header
// ---------------------------------------------------------------------------------------------

function renderNav(): void {
  const nav = $("nav");
  nav.replaceChildren(
    ...TABS.map(([id, label]) =>
      h(
        "button",
        {
          type: "button",
          "data-tab": id,
          ...(id === tab ? { "aria-current": "page" } : {}),
          onclick: () => showTab(id, true),
        },
        label,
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
    `${p.reviewed} of ${p.total} reviewed` +
    (p.skipped > 0 ? ` (${p.skipped} skipped)` : "") +
    (p.wrong > 0 ? `, ${p.wrong} marked wrong` : "");
}

// ---------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------

function setList(words: WordEntry[], message: string): void {
  setWords(session, words);
  save();
  renderProgress();
  renderWords();
  $("words-msg").textContent = message;
  announce(message);
}

/** Words that glue Latin letters or digits to Tibetan are never guessed at, only left out. */
function mixedNote(mixed: number): string {
  return mixed > 0
    ? `${plural(mixed, "piece")} of text mixing Latin letters or digits with Tibetan left out`
    : "";
}

function addIncoming(incoming: WordEntry[], what: string, extra = ""): void {
  const merged = mergeWords(session.words, incoming);
  const parts = [
    `${what}: added ${plural(merged.added, "new word")}`,
    merged.duplicates > 0 ? `${plural(merged.duplicates, "duplicate")} skipped` : "",
    extra,
  ].filter(Boolean);
  setList(merged.words, parts.join(", ") + ".");
}

function renderWords(): void {
  const n = session.words.length;
  $("word-count").textContent = plural(n, "word");
  ($("start-review") as HTMLButtonElement).disabled = n === 0;
}

function bindWords(): void {
  $("builtin-label").textContent = BUILTIN_LABEL;
  const builtin = builtinWords();
  $("add-builtin").textContent = `Add the built-in list (${plural(builtin.length, "word")})`;
  $("add-builtin").addEventListener("click", () => addIncoming(builtin, "Built-in list"));
  $("add-paste").addEventListener("click", () => {
    const text = ($("paste") as HTMLTextAreaElement).value;
    const includeUnknown = ($("include-unknown") as HTMLInputElement).checked;
    const { words: found, mixed } = wordsFromTextReport(text, { includeUnknown });
    const skipped = mixedNote(mixed);
    if (found.length === 0) {
      setList(session.words, `No Tibetan words found in the text.${skipped ? ` ${skipped}.` : ""}`);
      return;
    }
    addIncoming(found, `Text (${plural(found.length, "distinct word")} found)`, skipped);
  });
  $("file").addEventListener("change", (e) => {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    file
      .text()
      .then((text) => {
        const r = wordsFromFile(file.name, text);
        const extra = [
          r.ignored > 0 ? `${plural(r.ignored, "line")} without Tibetan ignored` : "",
          mixedNote(r.mixed),
          r.truncated ? "file was cut at 20000 lines" : "",
        ]
          .filter(Boolean)
          .join(", ");
        if (r.words.length === 0) {
          setList(session.words, `No Tibetan words found in ${file.name}.`);
        } else {
          addIncoming(r.words, file.name, extra);
        }
      })
      .catch(() => setList(session.words, `Could not read ${file.name}.`))
      .finally(() => {
        input.value = "";
      });
  });
  $("start-review").addEventListener("click", () => showTab("review", true));
  $("words-native-link").addEventListener("click", () => showTab("settings", true));
}

// ---------------------------------------------------------------------------------------------
// Review
// ---------------------------------------------------------------------------------------------

function currentWord(): WordEntry | undefined {
  return session.words[session.index];
}

function verdictLabel(r: Review | undefined): string {
  if (!r) return "";
  return r.verdict === "right" ? "Right" : r.verdict === "wrong" ? "Wrong" : "Skipped";
}

function toneBadge(t: Tone): HTMLElement {
  return h("span", { class: `tone ${t}`, title: t === "H" ? "High register" : "Low register" }, t);
}

/** Put focus on the word heading of the review card, so keyboard and screen reader users land there. */
function focusWord(): void {
  document.getElementById("word")?.focus({ preventScroll: true });
}

function go(index: number): void {
  if (session.words.length === 0) return;
  session.index = Math.max(0, Math.min(index, session.words.length - 1));
  correctionOpen = false;
  save();
  renderReview();
  focusWord();
}

function afterVerdict(): void {
  const last = session.words.length - 1;
  if (session.index < last) session.index += 1;
  correctionOpen = false;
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
    announce("This proposal cannot be accepted as it is. Mark it wrong and type a correction.");
    return;
  }
  const g = proposalFor(w.word);
  recordReview(session, w.word, {
    verdict: "right",
    proposed: { thl: g.thl, tones: g.tones },
    corrected: null,
    note: "",
  });
  announce(`${w.word} marked right`);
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
  announce(`${w.word} skipped`);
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
  renderReview();
  const input = document.getElementById("c-thl") as HTMLInputElement | null;
  input?.focus();
  input?.select();
}

function cancelCorrection(): void {
  correctionOpen = false;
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
      if (error) error.textContent = `Please fix the note: ${noteError}.`;
      document.getElementById("c-note")?.focus();
      return;
    }
    recordReview(session, w.word, { verdict: "wrong", proposed, corrected: null, note });
    announce(`${w.word} marked wrong without a correction`);
    afterVerdict();
    return;
  }
  const check = checkCorrection(draft, proposed, w.word);
  const error = document.getElementById("c-error");
  if (!check.ok) {
    if (error) error.textContent = `Please fix the correction: ${check.error}.`;
    document.getElementById("c-thl")?.focus();
    return;
  }
  if (check.warning) announce(`Warning: ${check.warning}`);
  if (check.sameAsProposal) {
    recordReview(session, w.word, { verdict: "right", proposed, corrected: null, note });
    announce(`${w.word}: the correction equals the proposal, so it was recorded as right`);
  } else {
    recordReview(session, w.word, {
      verdict: "wrong",
      proposed,
      corrected: check.pronunciation,
      note,
    });
    announce(`${w.word} marked wrong with a correction`);
  }
  afterVerdict();
}

function renderToneRow(focusIndex?: number): void {
  const row = $("tone-row");
  row.replaceChildren(
    ...draft.tones.map((t, i) =>
      h(
        "button",
        {
          type: "button",
          class: `tone-toggle ${t}`,
          "aria-label": `Tone ${i + 1}: ${t === "H" ? "high" : "low"}. Press to switch.`,
          onclick: () => {
            draft.tones[i] = t === "H" ? "L" : "H";
            renderToneRow(i);
          },
        },
        t,
      ),
    ),
  );
  if (draft.tones.length === 0) {
    row.append(h("span", { class: "hint" }, "No tones yet. Add one below."));
  }
  const w = currentWord();
  const toneWarning = w ? toneCountWarning(w.word, draft.tones.length) : null;
  $("c-tone-warning").textContent = toneWarning ? `Warning: ${toneWarning}.` : "";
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
        if (window.confirm("Discard the correction and the note you typed?")) cancelCorrection();
      }
    },
  });
  note.value = draft.note;
  const form = h(
    "form",
    {
      class: "correction",
      id: "correction",
      "aria-label": "Correction",
      novalidate: true,
      onsubmit: (e) => {
        e.preventDefault();
        saveCorrection();
      },
    },
    h("h3", {}, "Your correction"),
    h("label", { for: "c-thl" }, "Pronunciation in THL (one word, no spaces)"),
    thl,
    h(
      "p",
      { class: "hint", id: "c-thl-hint" },
      "Lowercase letters a-z, ö and ü. Spaces are removed and capitals lowercased: “Kang yur” is saved as “kangyur”.",
    ),
    h(
      "fieldset",
      {},
      h("legend", {}, "Tones, one per spoken syllable (H = high, L = low)"),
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
          "+ Add tone",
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
          "− Remove last tone",
        ),
      ),
    ),
    h("label", { for: "c-note" }, "Note (optional)"),
    note,
    h(
      "p",
      { class: "hint", id: "c-note-hint" },
      "Notes are published with the lexicon. Do not include personal information.",
    ),
    h("p", { class: "error", id: "c-error", role: "alert" }),
    h(
      "div",
      { class: "row" },
      h("button", { type: "submit", class: "btn primary" }, "Save correction (Enter)"),
      h("button", { type: "button", class: "btn", onclick: cancelCorrection }, "Cancel (Esc)"),
      h(
        "button",
        { type: "button", class: "btn", onclick: () => saveCorrection(true) },
        "Wrong, but I cannot correct it",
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
        h("p", {}, "There are no words yet. Add some on the Words screen."),
        h(
          "button",
          { type: "button", class: "btn primary", onclick: () => showTab("words", true) },
          "Choose words",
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
          `Tones: ${g.tones.join(" ")} (${plural(g.tones.length, "spoken syllable")})`,
        );

  const nodes: Kid[] = [];
  if (p.total > 0 && p.reviewed + p.skipped === p.total) {
    nodes.push(
      h(
        "div",
        { class: "done" },
        `Every word has a verdict (${p.reviewed} reviewed, ${p.skipped} skipped). `,
        h(
          "button",
          { type: "button", class: "btn", onclick: () => showTab("export", true) },
          "Go to Export",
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
        h("span", {}, `Word ${session.index + 1} of ${session.words.length}`),
        existing ? h("span", { class: `badge ${existing.verdict}` }, verdictLabel(existing)) : null,
      ),
      h("h3", { class: "word", lang: "bo", id: "word", tabindex: "-1" }, w.word),
      w.input && w.input !== w.word
        ? h(
            "p",
            { class: "normalized" },
            "Normalized from your input ",
            h("span", { lang: "bo" }, w.input),
          )
        : null,
      h(
        "section",
        { class: "proposal", "aria-label": "Proposed pronunciation" },
        h("h3", {}, "Proposed pronunciation (machine-generated)"),
        h("p", { class: "thl" }, g.thl || "?"),
        h("ul", { class: "chips", "aria-label": "Syllables and tones" }, ...chips),
        toneLine,
        toneWarning
          ? h("p", { class: "meta warn", id: "tone-warning" }, `Warning: ${toneWarning}`)
          : null,
        h(
          "p",
          { class: "meta" },
          `Method: ${g.method === "lexicon" && g.status ? `lexicon, ${g.status}` : g.method} · confidence: ${g.confidence}`,
        ),
        ...g.warnings.map((m) => h("p", { class: "meta warn" }, `Warning: ${m}`)),
        problem
          ? h(
              "p",
              { class: "meta warn", id: "proposal-problem" },
              `This proposal cannot be accepted as it is (${problem}). Choose Wrong and type a correction, or skip the word.`,
            )
          : null,
      ),
      h(
        "div",
        { class: "actions", role: "group", "aria-label": "Verdict" },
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
          "✓ Right ",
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
          "✗ Wrong ",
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
          "Skip ",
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
          "Back ",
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

function existingState(r: Review): HTMLElement {
  if (r.verdict === "wrong") {
    return h(
      "p",
      { class: "review-state" },
      r.corrected
        ? `Your correction: ${r.corrected.thl} (${r.corrected.tones.join(" ")}).`
        : "Marked wrong, no correction given.",
      r.note ? ` Note: ${r.note}` : "",
    );
  }
  if (r.verdict === "right")
    return h("p", { class: "review-state" }, "You marked the proposal as right.");
  return h("p", { class: "review-state" }, "You skipped this word.");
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
    const label = r ? verdictLabel(r) : "not reviewed";
    items.push(
      h(
        "li",
        {},
        h(
          "button",
          {
            type: "button",
            ...(i === session.index ? { "aria-current": "true" } : {}),
            "aria-label": `Word ${i + 1}: ${w.word}, ${label}`,
            onclick: () => {
              session.index = i;
              correctionOpen = false;
              save();
              showTab("review", true);
            },
          },
          h("span", { class: "num" }, String(i + 1)),
          h("span", { class: "tib", lang: "bo" }, w.word),
          h("span", { class: `mark ${state}` }, label === "not reviewed" ? "–" : label),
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
            session.words.length === 0 ? "No words yet." : "No words match.",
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
  const handle = sanitizeHandle(session.reviewer);
  const lines = [
    `${plural(p.right + p.wrong + p.skipped, "word")} with a verdict will be exported: ${p.right} right, ${p.wrong} wrong, ${p.skipped} skipped.`,
    handle ? `Reviewer handle: ${handle}.` : "No reviewer handle.",
    session.nativeSpeaker ? "Marked as a native speaker." : "Not marked as a native speaker.",
  ];
  const handleError = exportProblem(session);
  if (handleError) lines.push(handleError);
  if (session.nativeSpeaker && !handle) {
    lines.push(
      "Without a handle your review cannot be used to verify entries. Add one in Settings.",
    );
  }
  $("export-summary").textContent = lines.join(" ");
  for (const id of ["export-json", "export-csv"]) {
    ($(id) as HTMLButtonElement).disabled = !exportReady();
  }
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
  const msg = `Exported ${plural(file.items.length, "item")} to ${name}.`;
  $("export-hint").textContent = msg;
  announce(msg);
}

function bindExport(): void {
  $("consent-text").textContent = CONSENT_LINE;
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
  updateHandlePreview();
}

function updateHandlePreview(): void {
  const clean = sanitizeHandle(session.reviewer);
  const problem = checkHandle(session);
  const input = $("handle");
  if (problem) input.setAttribute("aria-invalid", "true");
  else input.removeAttribute("aria-invalid");
  $("handle-error").textContent = problem ? `${problem}.` : "";
  $("handle-preview").textContent = problem
    ? ""
    : session.reviewer.trim() === ""
      ? "No handle: your review will be anonymous."
      : clean === session.reviewer.trim()
        ? ""
        : `Will be exported as: ${clean || "(nothing)"}`;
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
    save();
  });
  $("clear-session").addEventListener("click", () => {
    const n = session.words.length;
    const msg = `Clear the whole session (${plural(n, "word")}, ${plural(Object.keys(session.reviews).length, "verdict")} and your settings)? This cannot be undone. Export first if you want to keep your work.`;
    if (!window.confirm(msg)) return;
    clearSavedSession(storage);
    session = emptySession();
    correctionOpen = false;
    ($("consent") as HTMLInputElement).checked = false;
    renderProgress();
    showTab("words", true);
    $("words-msg").textContent = "Session cleared.";
    announce("Session cleared");
  });
}

// ---------------------------------------------------------------------------------------------
// Start
// ---------------------------------------------------------------------------------------------

function init(): void {
  $("version").textContent = __APP_VERSION__;
  bindWords();
  bindExport();
  bindSettings();
  bindKeys();
  $("list-filter").addEventListener("change", renderList);
  if (!storage) save();
  renderProgress();
  showTab(tab);
}

init();
