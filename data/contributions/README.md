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

Merge one or more files into the lexicon, then commit the changes:

```bash
pnpm lexicon:import data/contributions/2026-11-30-your-handle.json
```

The script validates each file (format, license, consent line), merges it into
`data/lexicon/lhasa.jsonl`, prints a report (added, updated, unchanged, conflicts, skipped) and
runs `pnpm data:build`. Use `--dry-run` to see the report without writing anything. A file that
is invalid makes the whole run fail and nothing is written.

Data honesty rules, enforced by the import:

- An entry becomes `native-verified` only if the file says `native_speaker: true`, has a reviewer
  handle, and the verdict is "right" or "wrong with a correction". Everything else becomes
  `needs-native-review`.
- An existing `native-verified` entry is never overwritten. A different pronunciation is
  reported as a conflict, for a native speaker to decide.
- You still need to believe the file: if a contributor claims to be a native speaker, that is
  their statement. When a file says `native_speaker: true`, the import report prints a warning
  with the handle and the number of entries that would become native-verified. **Before
  committing, confirm that the handle matches the GitHub author of the PR or issue** (and the
  issue form's answer to "Are you a native speaker?"). Ask in the pull request if something
  looks wrong, and do not merge files you doubt.
- Do not open contributed CSV files in a spreadsheet (formula injection); use `--dry-run` or a
  text editor. The import rejects fields that start with `=`, `+`, `-`, `@`, tab or CR, and notes
  with an email address or a phone-number-like number.
- The import only accepts words that are already in standard spelling (`normalize(word) ===
word`), THL of lowercase Latin letters (a-z, ö, ü), 1 to 12 tones, real non-future ISO dates
  and the dialect `lhasa`. The whole file fails otherwise, with one error per item.

Details of the format and the merge rules: [docs/DATA-FORMAT.md](../../docs/DATA-FORMAT.md).
