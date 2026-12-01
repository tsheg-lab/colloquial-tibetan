# Pronunciation annotator

A small web app for reviewing machine-proposed pronunciations of **Lhasa colloquial Tibetan**.
A rule-based G2P proposes a pronunciation (THL transcription plus a high/low tone per syllable);
you mark it right or wrong, correct it, and export your annotations. Exports are merged into the
open pronunciation lexicon by the maintainers.

> This is a draft tool. The proposals are machine-generated and often wrong, and the maintainers
> are not native speakers. Only a review by a native speaker can verify an entry.

It is **local-first**: one self-contained HTML file, no server, no account, no analytics, and no
network requests (the built page carries a Content-Security-Policy that forbids them). Your
session is saved in your browser's local storage only.

## Open it

**Without any setup:** download [`annotator/annotator.html`](annotator.html) from the
repository (on GitHub, open the file and click "Download raw file"), then open it in a browser by
double-clicking it. It works offline from `file://`. The file is a built copy of this app that
is committed to the repository; CI fails if it is out of date, and it is also uploaded as the
`annotator` artifact of every CI run.

**From the source** (Node 20+ and pnpm 10):

```bash
pnpm install
pnpm --filter @colloquial-tibetan/annotator dev      # development server
pnpm --filter @colloquial-tibetan/annotator build    # writes annotator/dist/index.html (ignored by git)
pnpm annotator:release                               # build and copy to annotator/annotator.html
pnpm annotator:check                                 # rebuild; fail if annotator.html differs
```

Run `pnpm annotator:release` and commit `annotator/annotator.html` whenever you change the app
or `core/` (the build is deterministic: same sources, same file).

![The review screen](../docs/images/annotator.png)

The page uses system fonts for Tibetan (Noto Serif Tibetan, Jomolhari, Microsoft Himalaya,
Kailasa). If you only see boxes, install one of them.

## Languages

The interface is available in **English**, **Simplified Chinese (中文)** and **Tibetan (བོད་ཡིག)**.
Use the switcher at the top right of the header (EN / 中文 / བོད་). The page starts in the language
you chose last time (saved in this browser), otherwise in the first of your browser's languages
that it has (`zh*` is Chinese, `bo*` is Tibetan), otherwise in English. Only Simplified Chinese is
provided: `zh-TW`, `zh-HK` and `zh-Hant` also get the Simplified interface (a Traditional
translation is welcome as a contribution). Switching is instant and
keeps your review: nothing is reloaded. The keyboard shortcuts are the same in all languages.
Machine-facing things are never translated: THL text, file formats, CSV headers, JSON keys and
the status values (`seed`, `auto`, `needs-native-review`, `native-verified`), which are shown with
a translated label next to the raw value.

**The consent line stays English.** "My annotations are released under CC BY-SA 4.0." is always
shown, word for word, next to the consent checkbox, whatever the language; in Chinese and Tibetan
its translation is shown under it. The exported file always carries the exact English line.

| Chinese (中文)                                                   | Tibetan (བོད་ཡིག)                                                |
| ---------------------------------------------------------------- | ---------------------------------------------------------------- |
| ![The review screen in Chinese](../docs/images/annotator-zh.png) | ![The review screen in Tibetan](../docs/images/annotator-bo.png) |

## Translations

All texts are in one file, [`src/i18n.ts`](src/i18n.ts): a typed catalog with `en` (the source),
`zh` and `bo`. The three languages must have exactly the same keys (a missing key fails
`pnpm typecheck`) and the same `{placeholders}` and `<tags>` (checked by
`pnpm --filter @colloquial-tibetan/annotator test`).

**How to correct a translation:** edit the string in `annotator/src/i18n.ts` (keep the key, the
`{placeholders}` and the `<b>`, `<em>`, `<code>`, `<kbd>`, `<link>` tags), run
`pnpm annotator:release` and open a pull request, or open an issue naming the key and the better
text. Tibetan text must be Unicode NFC (a test checks it).

**The Tibetan is AI-drafted and has not been reviewed by a native speaker.** It was written by
an AI that is not a native speaker, so expect wrong or unnatural terms (for example for
_syllable_, _tone_, _accent_ and the words for the review steps). While Tibetan is selected, the
page says so at the top, in Tibetan and in English, and the About screen repeats it. Corrections
from native speakers are very welcome, and the AI-draft notice can be removed from the page once
a native speaker has reviewed the whole catalog.

**The Chinese is AI-drafted too** (by a fluent writer, but still not reviewed by a native
speaker): the About screen says so ("中文界面由 AI 起草，欢迎指正。"). Please report errors the
same way.

## Review

1. **Words.** Build a list from any of:

   - the built-in list: the standard spellings of the draft orthography table plus six test
     words (labelled as such in the app; it is _not_ a list of common words);
   - pasted Tibetan text, which is normalized, cut into words and deduplicated;
   - an uploaded `.txt` file (one word per line) or `.csv` file (first column).

   Lists add up; duplicates are skipped. The app shows the number of words.

   Text with the Tibetan marks U+0F35, U+0F37 or U+0F39 is **left out, not cleaned**: the lexicon
   does not accept these marks inside a word (`ཆུ་བོ༷` would become a second entry that looks
   almost like `ཆུ་བོ`), and U+0F39 (tsa -phru) changes the letter it sits on, so removing it could
   turn the text into a different word. A piece of text (between spaces and shads) with one of the
   marks is skipped, also for its other syllables, and the message after adding the list says how
   many pieces were left out. If you want such a word reviewed, type it without the mark.
   Words saved in the browser by an earlier version that contain one of the marks are dropped
   when the session is loaded.

2. **Review.** One word at a time: the word, its normalized form if it differs from what you
   entered, and the proposal as THL with one chip per syllable showing its tone (**H** high,
   **L** low), plus the method, confidence and warnings.

   - **Right** (`1` or `→`): the proposal is correct.
   - **Wrong** (`2`): opens the correction form with the proposal prefilled. Edit the THL, switch
     the tones with the H/L buttons, add or remove tones if the number of spoken syllables
     differs from the written ones, add a note if you like, and save with `Enter`. You can also
     mark a word wrong without a correction.
   - **Skip** (`s`), **Back** (`←` or `k`).
   - The **List** screen shows all words with their status and lets you jump to any of them.
   - The bar at the top shows "n of N reviewed".

   Keyboard shortcuts work when focus is on the page or the word itself, not while a tab, a
   button or a form field has focus (they keep their own keys). After a verdict, focus moves to
   the next word.

   The THL you type must be lowercase Latin letters (a-z, ö, ü) as one word, with an apostrophe
   only between letters; no digits or other scripts (spaces are removed and capitals lowercased:
   "Kang yur" is saved as "kangyur"). Tones: 1 to 12. If the number of tones differs from the
   number of written syllables, the app shows a warning (spoken syllables can differ, for example
   པདྨ), but you can still save. If the rules cannot analyse a syllable, the proposal is empty:
   choose Wrong and type a correction, or skip the word; the export still works. Notes are published
   with the lexicon, so do not put personal information in them; the app and the import reject
   notes with an email address or phone number.

3. **Settings** (optional). A reviewer handle (a nickname or GitHub username; please leave out
   your real name and email address) and the checkbox "I am a native speaker of Tibetan".
   If you are a native speaker, use your GitHub username (letters, digits and single hyphens):
   maintainers check that the handle matches the author of your pull request or issue. Handles
   are plain ASCII, up to 64 characters, and written without a leading `@`; the app asks you to
   fix anything else before it exports. The handle is exported exactly as you typed it (spaces at
   the ends are cut), and the Settings and Export screens show that same text, which is also the
   text the error messages quote. Nothing else about
   you is collected. **Clear session** deletes everything saved in the browser, after a
   confirmation (the chosen interface language is kept).

   **My accent / variety** (optional): Lhasa, Lhasa-based standard (diaspora), Tsang / Shigatse,
   other Ü-Tsang, Kham, Amdo or Other. It is a self-declaration about how you speak, **never about
   where you live**: no birthplace or residence is asked for, and there is no free-text field for
   it (an earlier version had a short accent note; it was removed for privacy). **The accent
   setting, not the checkbox, decides whether your answers count as verified for the Lhasa
   lexicon:** only a native speaker with a handle who declares Lhasa or the Lhasa-based diaspora
   standard can make an entry `native-verified`. Everyone else's answers, including those of
   native speakers of other accents, are kept as `needs-native-review` together with the accent,
   for future dialect support; the Settings screen says so in plain words next to the field. If
   you tick the native-speaker checkbox and choose no accent, the Settings, Words and Export
   screens show a warning: your answers are saved as `needs-native-review` until you choose an
   accent.

## Export and contribute

On the **Export** screen, tick **"My annotations are released under CC BY-SA 4.0."**; the export
buttons stay disabled until you do. Then export JSON or CSV. The file contains the consent
line, the license, your handle (if any), whether you said you are a native speaker, your accent
(if any), and one item per word with a verdict.

Send the file to the project:

- open an issue with the **Lexicon contribution** form on GitHub and attach or paste the file, or
- open a pull request adding it to `data/contributions/` (see its README).

Maintainers merge files with `pnpm lexicon:import <file>` (which also rebuilds
`annotator/annotator.html`, because the app bundles the lexicon). An entry becomes `native-verified`
only if the file comes from a native speaker with a handle who declares the accent `lhasa` or
`lhasa-diaspora`, and the verdict is right or a correction; everything else becomes
`needs-native-review` (the declared accent is kept on the entry). Existing native-verified entries are
never overwritten. See [docs/DATA-FORMAT.md](../docs/DATA-FORMAT.md) for the details.

### File format

```json
{
  "format": "colloquial-tibetan-annotations",
  "version": 1,
  "license": "CC-BY-SA-4.0",
  "consent": "My annotations are released under CC BY-SA 4.0.",
  "dialect": "lhasa",
  "reviewer": "<handle or empty>",
  "native_speaker": true,
  "reviewer_variety": "lhasa",
  "exported_at": "2026-11-30T12:00:00.000Z",
  "tool": "annotator 0.1.0",
  "items": [
    {
      "word": "ཆུ་བོ",
      "proposed": { "thl": "chuwo", "tones": ["H", "L"] },
      "verdict": "wrong",
      "corrected": { "thl": "chuwo", "tones": ["L", "L"] },
      "note": "",
      "reviewed_at": "2026-11-30T10:00:20.000Z"
    }
  ]
}
```

`word` is the standard spelling (NFC, equal to `normalize(word)`, pure Tibetan, no trailing tsheg
or shad; the import rejects anything else); `input` is added when the word came from a different
spelling. `verdict` is `right`, `wrong` or `skip`; `corrected` is only set for `wrong`.

Pasted text is normalized and cut into words; pieces that glue Latin letters or digits to Tibetan
(`abcཆུ`) or that contain the marks U+0F35, U+0F37 or U+0F39 are left out, never turned into a
different word. The import also rejects lone UTF-16 surrogates, a leading `@` in the handle, a CSV
`native_speaker` other than `true` or `false`, a CSV header that is not exactly the one below, a
`version` other than the integer `1`, and timestamps in the future (10 minutes of clock skew). The CSV has a first comment line `# license: CC-BY-SA-4.0; consent: ...; reviewer: ...;
native_speaker: ...; reviewer_variety: ...` and then the columns
`word,input,proposed_thl,proposed_tones,verdict,corrected_thl,corrected_tones,note,reviewed_at`
(tones as `HL`, standard CSV quoting). Fields that start with `=`, `+`, `-`, `@`, a tab or a
carriage return, also after leading spaces, get a leading apostrophe on export (OWASP
CSV-injection guidance). Do not open
contributed CSV files in a spreadsheet; use `pnpm lexicon:import --dry-run`.

## Development

```bash
pnpm --filter @colloquial-tibetan/annotator test        # vitest: word lists, session, export, translations
pnpm --filter @colloquial-tibetan/annotator typecheck
```

- `src/words.ts` builds word lists; `src/session.ts` holds the session, autosave and export;
  `src/proposal.ts` wraps the G2P; `src/i18n.ts` is the message catalog (English, Chinese,
  Tibetan), language detection and `{placeholder}` / plural / markup handling;
  `src/problems.ts` translates the English problem and warning messages that `core` returns;
  `src/main.ts` is the UI. Everything except `main.ts` is pure and tested without a DOM. Texts in
  `index.html` carry `data-i18n` attributes and are filled from the catalog; never write visible
  text into the HTML or the TypeScript directly.
- The format, parser and lexicon merge are in `core/src/annotations.ts` and shared with the import
  script `scripts/import-annotations.ts`.
- `vite.config.ts` uses `vite-plugin-singlefile` to inline script and CSS, and adds the
  Content-Security-Policy meta tag to the build.

## License

Code: MIT (see `LICENSE`). Your annotations, once exported and sent, are released under CC BY-SA
4.0, like the rest of the data in `data/`.
