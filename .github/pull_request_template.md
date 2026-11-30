## What does this change?

<!-- One or two sentences. Link the issue if there is one. -->

## Checklist

- [ ] `pnpm data:build && pnpm lint && pnpm typecheck && pnpm test && pnpm build` pass locally.
- [ ] Generated files in `core/src/generated/` are up to date (`pnpm data:check`).

### Data honesty (for changes under `data/`)

- [ ] Every new row or entry has a `source` registered in `data/sources.tsv`, and a matching `license`.
- [ ] Only openly licensed material is used. Nothing is copied from copyrighted dictionaries, textbooks, apps or social-media content; if the license is unclear, it is left out.
- [ ] No row or entry is `native-verified` unless a native speaker of Lhasa Tibetan reviewed it, and `reviewer` and `reviewed_at` say who and when. Rows made by rules or an AI model are `auto` or `needs-native-review`.
- [ ] Imported annotation files were merged with `pnpm lexicon:import` (not edited by hand), and conflicts reported by the import were looked at.
- [ ] Tibetan text is Unicode NFC, syllables joined by tsheg, no trailing tsheg or shad in words.

### Contributions of annotation files

- [ ] The file comes from the annotator and still contains the consent line "My annotations are released under CC BY-SA 4.0."
- [ ] The file contains no personal data beyond an optional reviewer handle (notes are published with the lexicon: no names, email addresses or phone numbers).
- [ ] If the file says `native_speaker: true`: the reviewer handle matches the GitHub author of this PR (or of the issue it came from). The import report shows a warning to check this.
- [ ] If this changes `annotator/` or `core/`: `annotator/annotator.html` was rebuilt (`pnpm annotator:release`).
