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

## Review

1. **Words.** Build a list from any of:

   - the built-in list: the standard spellings of the draft orthography table plus six test
     words (labelled as such in the app; it is _not_ a list of common words);
   - pasted Tibetan text, which is normalized, cut into words and deduplicated;
   - an uploaded `.txt` file (one word per line) or `.csv` file (first column).

   Lists add up; duplicates are skipped. The app shows the number of words.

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
   your real name and email address) and the checkbox "I am a native speaker of Lhasa Tibetan".
   If you are a native speaker, use your GitHub username (letters, digits and single hyphens):
   maintainers check that the handle matches the author of your pull request or issue. Handles
   are plain ASCII; the app asks you to fix anything else before it exports. Nothing else about you is collected.
   **Clear session** deletes everything saved in the browser, after a confirmation.

## Export and contribute

On the **Export** screen, tick **"My annotations are released under CC BY-SA 4.0."**; the export
buttons stay disabled until you do. Then export JSON or CSV. The file contains the consent
line, the license, your handle (if any) and whether you said you are a native speaker, and one
item per word with a verdict.

Send the file to the project:

- open an issue with the **Lexicon contribution** form on GitHub and attach or paste the file, or
- open a pull request adding it to `data/contributions/` (see its README).

Maintainers merge files with `pnpm lexicon:import <file>` (which also rebuilds
`annotator/annotator.html`, because the app bundles the lexicon). An entry becomes `native-verified`
only if the file comes from a native speaker with a handle and the verdict is right or a
correction; everything else becomes `needs-native-review`. Existing native-verified entries are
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
(`abcཆུ`) are left out, never turned into a different word. The CSV has a first comment line `# license: CC-BY-SA-4.0; consent: ...; reviewer: ...;
native_speaker: ...` and then the columns
`word,input,proposed_thl,proposed_tones,verdict,corrected_thl,corrected_tones,note,reviewed_at`
(tones as `HL`, standard CSV quoting). Fields that start with `=`, `+`, `-`, `@`, a tab or a
carriage return get a leading apostrophe on export (OWASP CSV-injection guidance). Do not open
contributed CSV files in a spreadsheet; use `pnpm lexicon:import --dry-run`.

## Development

```bash
pnpm --filter @colloquial-tibetan/annotator test        # vitest: word lists, session, export
pnpm --filter @colloquial-tibetan/annotator typecheck
```

- `src/words.ts` builds word lists; `src/session.ts` holds the session, autosave and export;
  `src/proposal.ts` wraps the G2P; `src/main.ts` is the UI. Everything except `main.ts` is pure
  and tested without a DOM.
- The format, parser and lexicon merge are in `core/src/annotations.ts` and shared with the import
  script `scripts/import-annotations.ts`.
- `vite.config.ts` uses `vite-plugin-singlefile` to inline script and CSS, and adds the
  Content-Security-Policy meta tag to the build.

## License

Code: MIT (see `LICENSE`). Your annotations, once exported and sent, are released under CC BY-SA
4.0, like the rest of the data in `data/`.
