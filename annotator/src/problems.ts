/**
 * Translations of the problems and warnings that `@colloquial-tibetan/core` reports as English
 * text (THL, tones, handle and note checks, G2P warnings). The core messages stay English: the
 * import script, the maintainers and the tests rely on them. The annotator recognizes each one
 * and shows the catalog text instead; test/problems.test.ts feeds every reachable core message
 * through here, so a changed core message fails a test instead of silently showing English.
 * An unrecognized message is returned unchanged.
 */
import type { MessageKey, Params } from "./i18n";

export type Translate = (key: MessageKey, params?: Params) => string;

type Rule = [RegExp, (m: RegExpExecArray, t: Translate) => string];

/** What a "contains ..." / "must be ..." note message is about, from the prefix `checkNote` adds. */
function whatOf(t: Translate, prefix: string | undefined): string {
  return prefix === "the accent note " ? t("p.whatAccentNote") : t("p.whatNote");
}

const PROBLEMS: Rule[] = [
  [/^THL must not be empty$/, (_m, t) => t("p.thlEmpty")],
  [
    /^THL "([\s\S]*)" must use only lowercase/,
    (m, t) => t("p.thlInvalid", { thl: m[1] as string }),
  ],
  [/^no tones$/, (_m, t) => t("p.noTones")],
  [/^at most (\d+) tones$/, (m, t) => t("p.tooManyTones", { n: Number(m[1]) })],
  [/^tones must be H or L$/, (_m, t) => t("p.tonesHL")],
  [
    /^(the note |the accent note )?contains control characters$/,
    (m, t) => t("p.noteControl", { what: whatOf(t, m[1]) }),
  ],
  [
    /^(the note |the accent note )?contains an email address/,
    (m, t) => t("p.noteEmail", { what: whatOf(t, m[1]) }),
  ],
  [
    /^(the note |the accent note )?contains a phone-number-like number/,
    (m, t) => t("p.notePhone", { what: whatOf(t, m[1]) }),
  ],
  [
    /^(the accent note )must be at most (\d+) characters$/,
    (m, t) => t("p.varietyTooLong", { what: whatOf(t, m[1]), n: Number(m[2]) }),
  ],
  [
    /^(the accent note )must be one line without semicolons$/,
    (m, t) => t("p.varietyOneLine", { what: whatOf(t, m[1]) }),
  ],
  [
    /^handle contains a character that is not allowed \(([\s\S]*)\); use only ASCII/,
    (m, t) => t("p.handleChar", { char: m[1] as string }),
  ],
  [
    /^a native speaker's handle must be a GitHub user name \(([\s\S]*)\): 1 to 39/,
    (m, t) => t("p.handleGithub", { handle: m[1] as string }),
  ],
  [
    /^handle ([\s\S]*) must not contain spaces, quotes/,
    (m, t) => t("p.handleSpaces", { handle: m[1] as string }),
  ],
];

/** The message a core check returned, translated; unknown messages are returned as they are. */
export function localizeProblem(t: Translate, message: string): string {
  for (const [re, make] of PROBLEMS) {
    const m = re.exec(message);
    if (m) return make(m, t);
  }
  return message;
}

/** Tone-count warning of the core ("2 tones for 3 written syllables; ..."). */
const TONE_COUNT = /^(\d+) tones? for (\d+) written syllables?; spoken syllables can differ/;

const WARNINGS: Rule[] = [
  [
    TONE_COUNT,
    (m, t) =>
      t("w.toneCount", {
        tones: t("count.tones", { n: Number(m[1]) }),
        syllables: t("count.writtenSyllables", { n: Number(m[2]) }),
      }),
  ],
  [
    /^lexicon has (\d+) tone\(s\) for (\d+) written syllable\(s\): /,
    (m, t) => t("w.lexiconTones", { n: Number(m[1]), m: Number(m[2]) }),
  ],
  [
    /^input contains (\d+) words \(separated by spaces or punctuation\): pronounced separately$/,
    (m, t) => t("w.multiWord", { n: Number(m[1]) }),
  ],
  [/^no Tibetan syllables in input$/, (_m, t) => t("w.noSyllables")],
  [/^Sanskrit letters or signs: pronunciation approximated$/, (_m, t) => t("w.sanskritSigns")],
  [/^Sanskrit syllable: pronunciation approximated$/, (_m, t) => t("w.sanskritSyllable")],
  [/^nonstandard spelling: analysed leniently$/, (_m, t) => t("w.nonstandard")],
  [/^ambiguous parse: another valid reading exists$/, (_m, t) => t("w.ambiguous")],
  [
    /^affixed particle (\S+) approximated$/,
    (m, t) => t("w.particle", { particle: m[1] as string }),
  ],
  [/^cannot analyse syllable (\S+)$/, (m, t) => t("w.cannotAnalyse", { syl: m[1] as string })],
  [/^nasalization before an aspirated initial is uncertain$/, (_m, t) => t("w.nasalAspirated")],
  [/^unknown root letter (\S+)$/, (m, t) => t("w.unknownRoot", { letter: m[1] as string })],
];

/** G2P warnings may start with the syllable they are about: "བཀའ: nonstandard spelling ...". */
const SYLLABLE_PREFIX = /^([ༀ-࿿]+): ([\s\S]+)$/;

/** A G2P or tone-count warning of the core, translated; unknown ones are returned unchanged. */
export function localizeWarning(t: Translate, message: string): string {
  const prefixed = SYLLABLE_PREFIX.exec(message);
  const prefix = prefixed ? `${prefixed[1]}: ` : "";
  const body = prefixed ? (prefixed[2] as string) : message;
  for (const [re, make] of WARNINGS) {
    const m = re.exec(body);
    if (m) return prefix + make(m, t);
  }
  return message;
}
