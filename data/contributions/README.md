# Contributed annotation files

This folder holds annotation files exported from the [annotator](../../annotator/README.md) and
sent in as pull requests. The files are licensed **CC BY-SA 4.0** like the rest of `data/`.

## For contributors

1. Review words in the annotator and export JSON or CSV. The export only works after you tick
   "My annotations are released under CC BY-SA 4.0.", and the file records that line.
2. Add the file here, named like `2026-11-30-your-handle.json`, and open a pull request.
   Alternatively, open an issue with the **Lexicon contribution** form and attach the file; a
   maintainer will add it here for you.
3. Do not edit the exported file by hand. Do not put personal data in it (a handle is optional,
   a real name or an email address is not needed). Notes are published with the lexicon, so do
   not write names, email addresses or phone numbers in them; such files are rejected.
4. If you are a native speaker, use your GitHub username as the handle: a maintainer checks that it
   matches the author of your pull request or issue.

## For maintainers

Merging a contribution changes more than the lexicon: the annotator bundles the lexicon, so the
committed `annotator/annotator.html` and `core/src/generated/*.json` change too. `pnpm lexicon:import`
does all of it. The exact steps:

1. **Import.** From the repository root (after `pnpm install`):

   ```bash
   pnpm lexicon:import data/contributions/2026-11-30-your-handle.json --dry-run   # look first
   pnpm lexicon:import data/contributions/2026-11-30-your-handle.json
   ```

   The script validates each file (format, license, consent line, handle), merges it into
   `data/lexicon/lhasa.jsonl`, prints a report (added, updated, unchanged, conflicts, skipped,
   warnings), runs `pnpm data:build` (regenerates `core/src/generated/`) and
   `pnpm annotator:release` (rebuilds `annotator/annotator.html`), and lists the files that
   changed. A file that is invalid makes the whole run fail and nothing is written. If a rebuild
   step fails, the lexicon is already written: the script says which command to run by hand.
   `--no-build` skips the rebuild (you must then run `pnpm data:build` and
   `pnpm annotator:release` yourself).

2. **Review the diff.** `git diff data/lexicon` (new and changed entries, nothing else in that
   folder), and confirm the handle matches the PR author if the report shows the native-speaker
   warning (see below). Do not review `annotator.html` by hand: it is a build output (CI checks
   that it matches the sources).

3. **Check.**

   ```bash
   pnpm data:check && pnpm test && pnpm annotator:check
   ```

4. **Commit** the contribution file, `data/lexicon/`, `core/src/generated/` and
   `annotator/annotator.html` together, and merge the pull request.

Data honesty rules, enforced by the import:

- An entry becomes `native-verified` only if the file says `native_speaker: true`, has a reviewer
  handle, declares `reviewer_variety` `lhasa` or `lhasa-diaspora`, and the verdict is "right" or
  "wrong with a correction". Everything else becomes `needs-native-review`; a native speaker of
  another accent (or with no accent given) keeps their `reviewer_variety` on the entries, for
  future dialect support. The report prints the declared accent next to the native-speaker
  warning.
- Handles are plain ASCII: control characters, bidi controls and non-ASCII characters are rejected
  in every file, and the handle of a native speaker must be a valid GitHub user name (letters,
  digits and single hyphens, up to 39 characters). The import never repairs a handle: a leading
  `@` (write `bob`, not `@bob`), spaces around it, or more than 64 characters reject the file, so
  the handle in the lexicon is exactly the handle in the file.
- When a native speaker verifies an existing entry, its old note is kept: the new note is the
  reviewer's note, then ` | previous: <old note>` (for example `irregular: rules give doje`
  is not lost). Check the note in the diff.
- An existing `native-verified` entry is never overwritten. A different pronunciation is
  reported as a conflict, for a native speaker to decide.
- You still need to believe the file: if a contributor claims to be a native speaker, that is
  their statement. When a file says `native_speaker: true`, the import report prints a warning
  with the handle and the number of entries that would become native-verified. **Before
  committing, confirm that the handle matches the GitHub author of the PR or issue** (and the
  issue form's answer to "Are you a native speaker?"). Ask in the pull request if something
  looks wrong, and do not merge files you doubt.
- Do not open contributed CSV files in a spreadsheet (formula injection); use `--dry-run` or a
  text editor. The import rejects fields that start with `=`, `+`, `-`, `@`, tab or CR (also
  after leading spaces, so ` =HYPERLINK(...)` fails), a CSV `native_speaker` that is not exactly
  `true` or `false`, a CSV header that is not exactly the documented one, a `version` that is not
  the integer `1` (`1.0` fails), strings with a lone UTF-16 surrogate, words with the marks
  U+0F35, U+0F37 or U+0F39, duplicate keys in JSON or in the CSV comment line, and notes with an email address (also written "name at
  domain dot com" or "name[at]domain"), a phone-number-like number (also in Tibetan or full-width
  digits) or control characters. These are heuristics: still skim the notes in the diff.
- A pronunciation with another number of tones than the word has written syllables is not an
  error (པདྨ is read as two syllables), but the report prints a `warning` for it; check it.
- Values from the file are escaped (`\uXXXX`) and shortened in the report and error messages.
- The import only accepts words that are already in standard spelling (`normalize(word) ===
word`), THL of lowercase Latin letters (a-z, ö, ü), 1 to 12 tones, real ISO dates that are not in the future (full timestamps are compared in UTC, 10 minutes of
  clock skew allowed) and the dialect `lhasa`. The whole file fails otherwise, with one error per item.

Details of the format and the merge rules: [docs/DATA-FORMAT.md](../../docs/DATA-FORMAT.md).
