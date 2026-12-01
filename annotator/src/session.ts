/**
 * Review session: the word list, the verdicts and the reviewer settings, with autosave to
 * localStorage. Pure logic (no DOM); the storage is injected so it can be tested and so the app
 * keeps working when storage is unavailable.
 */
import {
  ANNOTATION_FORMAT,
  ANNOTATION_LICENSE,
  ANNOTATION_VERSION,
  CONSENT_LINE,
  REVIEWER_VARIETIES,
  VERIFYING_VARIETIES,
  escapeForDisplay,
  handleProblem,
  noteProblem,
  pronunciationProblem,
  sanitizeHandle,
  samePronunciation,
  toneCountWarning,
  trimHandle,
  type AnnotationFile,
  type AnnotationItem,
  type AnnotationPronunciation,
  type ReviewerVariety,
  type Tone,
  type Verdict,
} from "@colloquial-tibetan/core";
import { standardForm, type WordEntry } from "./words";

export const STORAGE_KEY = "colloquial-tibetan-annotator-session";
export const SESSION_VERSION = 1;

/** One verdict on one word. */
export interface Review {
  verdict: Verdict;
  /** What the G2P proposed when the word was reviewed. */
  proposed: AnnotationPronunciation;
  corrected: AnnotationPronunciation | null;
  note: string;
  /** ISO 8601 timestamp. */
  reviewed_at: string;
}

export interface Session {
  version: typeof SESSION_VERSION;
  words: WordEntry[];
  /** Reviews by standard word. */
  reviews: Record<string, Review>;
  /** Index of the word shown in the review screen. */
  index: number;
  /** Reviewer handle as typed (exported with the spaces at both ends cut, nothing else changed). */
  reviewer: string;
  nativeSpeaker: boolean;
  /** Accent the reviewer declared (one of `REVIEWER_VARIETIES`), "" if not given. Never a place. */
  variety: ReviewerVariety | "";
}

export function emptySession(): Session {
  return {
    version: SESSION_VERSION,
    words: [],
    reviews: {},
    index: 0,
    reviewer: "",
    nativeSpeaker: false,
    variety: "",
  };
}

/** The subset of the Storage interface used here. */
export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

function readPron(v: unknown): AnnotationPronunciation | null {
  if (!isObj(v) || typeof v.thl !== "string" || !Array.isArray(v.tones)) return null;
  if (v.tones.some((t) => t !== "H" && t !== "L")) return null;
  return { thl: v.thl, tones: [...(v.tones as Tone[])] };
}

/**
 * Rebuild a session from untrusted JSON (storage can hold anything); null if unusable. Words are
 * re-keyed to their standard form (an older session may hold a spelling that the importer would
 * reject); the spelling they had is kept as `input`. Words that cannot be a key are dropped.
 */
export function reviveSession(raw: unknown): Session | null {
  if (!isObj(raw) || raw.version !== SESSION_VERSION || !Array.isArray(raw.words)) return null;
  const words: WordEntry[] = [];
  const keyOf = new Map<string, string>();
  const seen = new Set<string>();
  for (const w of raw.words) {
    if (!isObj(w) || typeof w.word !== "string" || w.word === "") continue;
    const key = standardForm(w.word);
    if (key === "") continue;
    keyOf.set(w.word, key);
    if (seen.has(key)) continue;
    seen.add(key);
    const input = typeof w.input === "string" && w.input ? w.input : key !== w.word ? w.word : "";
    words.push(input && input !== key ? { word: key, input } : { word: key });
  }
  const reviews: Record<string, Review> = {};
  if (isObj(raw.reviews)) {
    for (const [word, r] of Object.entries(raw.reviews)) {
      const key = keyOf.get(word);
      if (key === undefined || reviews[key] || !isObj(r)) continue;
      const proposed = readPron(r.proposed);
      const verdict = r.verdict;
      if (!proposed || (verdict !== "right" && verdict !== "wrong" && verdict !== "skip")) continue;
      reviews[key] = {
        verdict,
        proposed,
        corrected: verdict === "wrong" ? readPron(r.corrected) : null,
        note: typeof r.note === "string" ? r.note : "",
        reviewed_at: typeof r.reviewed_at === "string" ? r.reviewed_at : new Date(0).toISOString(),
      };
    }
  }
  const index = typeof raw.index === "number" ? Math.floor(raw.index) : 0;
  return {
    version: SESSION_VERSION,
    words,
    reviews,
    index: Math.max(0, Math.min(index, Math.max(0, words.length - 1))),
    reviewer: typeof raw.reviewer === "string" ? raw.reviewer.slice(0, 100) : "",
    nativeSpeaker: raw.nativeSpeaker === true,
    variety:
      typeof raw.variety === "string" &&
      (REVIEWER_VARIETIES as readonly string[]).includes(raw.variety)
        ? (raw.variety as ReviewerVariety)
        : "",
  };
}

/** Load the saved session; null if nothing is saved, storage is unavailable or data is corrupt. */
export function loadSession(storage: StorageLike | null): Session | null {
  if (!storage) return null;
  try {
    const text = storage.getItem(STORAGE_KEY);
    return text ? reviveSession(JSON.parse(text)) : null;
  } catch {
    return null;
  }
}

/** Save the session. Returns false if that failed (storage unavailable, blocked or full). */
export function saveSession(storage: StorageLike | null, session: Session): boolean {
  if (!storage) return false;
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedSession(storage: StorageLike | null): void {
  try {
    storage?.removeItem(STORAGE_KEY);
  } catch {
    // Nothing to do: the session just stays where it is.
  }
}

/** `window.localStorage`, or null when the browser blocks it. */
export function browserStorage(): StorageLike | null {
  try {
    const s = window.localStorage;
    const probe = `${STORAGE_KEY}-probe`;
    s.setItem(probe, "1");
    s.removeItem(probe);
    return s;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// Operations on a session (pure: return what changed, callers save)
// ---------------------------------------------------------------------------------------------

export interface Progress {
  total: number;
  right: number;
  wrong: number;
  skipped: number;
  /** right + wrong */
  reviewed: number;
}

export function progress(session: Session): Progress {
  let right = 0;
  let wrong = 0;
  let skipped = 0;
  for (const w of session.words) {
    const r = session.reviews[w.word];
    if (!r) continue;
    if (r.verdict === "right") right++;
    else if (r.verdict === "wrong") wrong++;
    else skipped++;
  }
  return { total: session.words.length, right, wrong, skipped, reviewed: right + wrong };
}

export interface CorrectionInput {
  thl: string;
  tones: Tone[];
  note: string;
}

export interface CorrectionCheck {
  ok: boolean;
  error: string;
  /** The cleaned pronunciation (spaces removed, NFC). */
  pronunciation: AnnotationPronunciation;
  /** The correction is the same as the proposal, so it is really a "right". */
  sameAsProposal: boolean;
  /** Tone count differs from the written syllables (not an error), else null. */
  warning: string | null;
}

/**
 * The reviewer handle exactly as it will be exported and as the handle checks quote it: spaces at
 * both ends cut, nothing else changed, control characters shown as \\uXXXX. The Export panel and
 * the Settings preview show this text, so it always matches the error message.
 */
export function handleAsExported(session: Pick<Session, "reviewer">): string {
  return escapeForDisplay(trimHandle(session.reviewer));
}

/** Why the reviewer handle cannot be exported as typed (null if it can). */
export function checkHandle(session: Pick<Session, "reviewer" | "nativeSpeaker">): string | null {
  return handleProblem(session.reviewer, session.nativeSpeaker);
}

/** Why the session cannot be exported yet (null if it can): only the handle can be wrong. */
export function exportProblem(session: Session): string | null {
  const handle = checkHandle(session);
  return handle ? `Fix the reviewer handle in Settings: ${handle}.` : null;
}

/**
 * True if the reviewer ticked "native speaker" but chose no accent: the answers are then saved as
 * needs-native-review, because only a Lhasa or Lhasa-based accent can verify (see `canVerify`).
 */
export function missingAccent(session: Pick<Session, "nativeSpeaker" | "variety">): boolean {
  return session.nativeSpeaker && session.variety === "";
}

/**
 * True if this reviewer's answers can become native-verified: native speaker, valid handle, and
 * a Lhasa or Lhasa-based accent (see `annotationsToLexicon`).
 */
export function canVerify(
  session: Pick<Session, "nativeSpeaker" | "reviewer" | "variety">,
): boolean {
  return (
    session.nativeSpeaker &&
    sanitizeHandle(session.reviewer) !== "" &&
    session.variety !== "" &&
    VERIFYING_VARIETIES.includes(session.variety)
  );
}

/** Notes are published with the lexicon: no email addresses or phone numbers. */
export function checkNote(note: string): string | null {
  const problem = noteProblem(note);
  return problem ? `the note ${problem}` : null;
}

/** Clean and check what the reviewer typed in the correction form. */
export function checkCorrection(
  input: CorrectionInput,
  proposed: AnnotationPronunciation,
  word = "",
): CorrectionCheck {
  const pronunciation: AnnotationPronunciation = {
    // Typographic apostrophes are common when typing on phones; THL uses the plain one. THL is
    // lowercase, spaces are dropped ("kang yur" is saved as "kangyur").
    thl: input.thl
      .normalize("NFC")
      .replace(/\s+/g, "")
      .replace(/[\u2018\u2019\u02BC]/g, "'")
      .toLowerCase(),
    tones: [...input.tones],
  };
  const problem = pronunciationProblem(pronunciation) ?? checkNote(input.note);
  return {
    ok: problem === null,
    error: problem ?? "",
    pronunciation,
    sameAsProposal: problem === null && samePronunciation(pronunciation, proposed),
    warning: problem === null && word ? toneCountWarning(word, pronunciation.tones.length) : null,
  };
}

/** Record a verdict; returns the new review. */
export function recordReview(
  session: Session,
  word: string,
  review: Omit<Review, "reviewed_at">,
  now: Date = new Date(),
): Review {
  const full: Review = {
    ...review,
    note: review.note.trim(),
    reviewed_at: now.toISOString(),
  };
  session.reviews[word] = full;
  return full;
}

export function setWords(session: Session, words: WordEntry[]): void {
  session.words = words;
  session.index = Math.max(0, Math.min(session.index, words.length - 1));
}

// ---------------------------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------------------------

/** The annotation file for the reviewed words (right, wrong and skip), in list order. */
export function buildExport(
  session: Session,
  tool: string,
  now: Date = new Date(),
): AnnotationFile {
  const items: AnnotationItem[] = [];
  for (const w of session.words) {
    const r = session.reviews[w.word];
    if (!r) continue;
    items.push({
      word: w.word,
      ...(w.input && w.input !== w.word ? { input: w.input } : {}),
      proposed: { thl: r.proposed.thl, tones: [...r.proposed.tones] },
      verdict: r.verdict,
      corrected:
        r.verdict === "wrong" && r.corrected
          ? { thl: r.corrected.thl, tones: [...r.corrected.tones] }
          : null,
      note: r.note,
      reviewed_at: r.reviewed_at,
    });
  }
  return {
    format: ANNOTATION_FORMAT,
    version: ANNOTATION_VERSION,
    license: ANNOTATION_LICENSE,
    consent: CONSENT_LINE,
    dialect: "lhasa",
    reviewer: sanitizeHandle(session.reviewer),
    native_speaker: session.nativeSpeaker,
    reviewer_variety: session.variety,
    exported_at: now.toISOString(),
    tool,
    items,
  };
}

/** File name like colloquial-tibetan-annotations-2026-11-30.json */
export function exportFileName(ext: "json" | "csv", now: Date = new Date()): string {
  return `colloquial-tibetan-annotations-${now.toISOString().slice(0, 10)}.${ext}`;
}
