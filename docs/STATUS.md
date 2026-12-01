# Status

_Last updated: 2026-11-30_

## What is built

| Part                      | State                                                                                                                                                      |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Monorepo, CI, licenses    | Done. CI runs data checks, lint, typecheck, tests and builds on every pull request.                                                                        |
| Orthography convention v0 | Drafted. Needs native review.                                                                                                                              |
| Variant table             | 397 rows: 61 `auto`, 336 `needs-native-review`, 0 `native-verified`. 232 rows apply by default; 125 `AMBIGUOUS:` and 40 `DISPUTED:` rows do not.           |
| `normalize()`             | Done and tested, including cycle safety and a "tsheg + space" phrase boundary.                                                                             |
| `segment()` / `g2p()`     | Done and tested. THL Simplified plus H/L register tone. The six required cases pass.                                                                       |
| Pronunciation lexicon     | 22 AI-drafted entries for irregular words, all `needs-native-review`. Grows through the annotator.                                                         |
| Annotator                 | Done. One offline HTML file (`annotator/annotator.html`) in English, Chinese and Tibetan, with a self-declared reviewer accent; a Pages workflow is ready. |
| Chrome extension          | Done. Loads unpacked, works offline; not published.                                                                                                        |

## Needs native-speaker review

- 397 variant-table rows, of which 336 are explicitly `needs-native-review` and 61 are `auto`.
- 22 pronunciation-lexicon entries.
- The annotator's Tibetan interface text (AI-drafted) and, less urgently, its Chinese text.
- The convention document itself, especially its "open questions" and every `DISPUTED:` row.
- The G2P rules: the register tone of prefixed voiced roots, nasalization in compounds, and the
  w-for-b rule.

## Known limitations

- Words that are not in the dictionary are split into single syllables, so compound rules do not
  apply to them until the dictionary grows.
- The extension was tested offline on a local page with realistic Tibetan text. Testing on a live
  Tibetan website was not possible from the build environment.
- No openly licensed glosses were imported. The only meanings shown are the project's own draft
  glosses, labelled as unreviewed.
- The spec asked for at least 200 "seed" rows. Because every row so far was drafted with AI, the
  data-honesty rules label them `auto` or `needs-native-review`, so there are 0 `seed` rows.

## Waiting for the owner

- Enable GitHub Pages and set `PAGES_ENABLED=true` (see `.github/workflows/pages.yml`).
- Decide on the Chrome Web Store listing (drafts in `extension/STORE-LISTING.md` and `extension/PRIVACY.md`).
- Send the outreach messages described in [OUTREACH.md](OUTREACH.md).
- Set the repository description and topics (text in [OUTREACH.md](OUTREACH.md)); the build
  environment cannot change repository settings.
- Delete the leftover `wip/*` backup branches; this environment cannot delete remote branches.
