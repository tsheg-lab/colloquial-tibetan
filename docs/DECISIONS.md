# Decisions

One line per decision: date — decision — why.

- 2026-11-30 — Monorepo with pnpm workspaces: `core/`, `annotator/`, `extension/`, plus `data/`, `scripts/`, `docs/` — follows the suggested layout; `core` is shared by the annotator and the extension.
- 2026-11-30 — Code MIT (root `LICENSE` and one per code folder), data CC BY-SA 4.0 (`data/LICENSE`, official SPDX text), docs CC BY-SA 4.0 — as required; split explained in README.
- 2026-11-30 — Mapping table is TSV and lexicon is JSONL — both are line-oriented, so pull requests show one changed line per changed row.
- 2026-11-30 — Every row cites a `source` id registered in `data/sources.tsv` and repeats its SPDX `license`; the validator checks they match — makes provenance and license explicit per row and machine-checkable.
- 2026-11-30 — `data/` is compiled to `core/src/generated/*.json` (committed); CI fails if stale — the annotator, the extension and Node scripts all import plain JSON, no runtime file access needed, works offline.
- 2026-11-30 — Pronunciation is stored as THL Simplified Phonetic Transcription plus one H/L register tone per syllable (IPA optional) — THL is the most widely used learner romanization for Lhasa; H/L register is the minimal tone information a reviewer can reliably judge.
- 2026-11-30 — `core` exports TypeScript source (no prebuilt dist needed by workspace consumers) — Vite and vitest consume TS directly; `pnpm build` only type-checks core (`tsc --noEmit`); an emitted `dist/` would not run in Node because of the generated JSON imports.
- 2026-11-30 — Pinned tool versions (TypeScript 5.6, Vite 5, vitest 2, ESLint 9) — known-stable versions; bump deliberately later.
- 2026-11-30 — Pushing to GitHub is blocked (Claude GitHub App not installed on tsheg-lab); work continues on local branches with local "PR" merges after review, and a git bundle is kept in the repo folder as a backup — the owner must install the app; nothing else is blocked.
- 2026-11-30 — Write our own TypeScript rule-based Lhasa G2P instead of wrapping one; use bophono (MIT, Esukhia) and tibetan-ewts-converter (Apache-2.0) only as design references, credited in `core/NOTICE.md` (added with the G2P in Phase 2), copying none of their data tables — no TypeScript G2P exists to wrap; their exception CSVs have no clear data license (see docs/research/LICENSE-SCOUT.md).
- 2026-11-30 — Excluded (license unclear or non-open): botok-data dictionaries (mixed/unlicensed files), Monlam dictionary, THL dictionaries, Rangjung Yeshe, Goldstein, UCLA/ASJP word lists, Hunspell/StarDict Tibetan, plus everything the spec rules out — strict rule: no explicit open license, no inclusion. Details in docs/research/LICENSE-SCOUT.md.
- 2026-11-30 — Wiktionary (CC BY-SA 4.0) and Wikidata lexemes (CC0) are compatible for glosses, but their hosts are blocked from this build environment, so none were imported in v1 — cannot verify or fetch them; left as a next step.
- 2026-11-30 — Rows drafted by AI agents use status `auto` (high confidence) or `needs-native-review`, never `seed`; `seed` is reserved for rows a human enters from an openly licensed published source — the spec says anything derived from an LLM is `auto` or `needs-native-review`.
- 2026-11-30 — Added a 13th variation kind, `place-name` — place names have competing spellings that do not fit the other kinds; documented in CONVENTION.md §5.
- 2026-11-30 — Variants that are also valid words, or that clash across word boundaries, are kept but marked with a note beginning `AMBIGUOUS:`; the normalizer skips them unless `includeAmbiguous` is set — avoids silently corrupting correct text (e.g. དུག "poison" vs. a phonetic spelling of འདུག).
- 2026-11-30 — Where a standard is contested (e.g. ག་རེ vs ག་རེད, ཨིན་ཇི vs དབྱིན་ཇི) the row is `needs-native-review` with "standard choice disputed" in its note — the convention must not pretend to settle questions only native speakers can.
- 2026-11-30 — Established classical spellings override the colloquial པ/བ rule (མང་པོ, དམར་པོ, ཁང་པ) — principle 1 of the convention: prefer the established spelling.
- 2026-11-30 — The default `normalize()` lives in `@colloquial-tibetan/core/default`, not the main entry — keeps bundled data out of consumers that do not need it and avoids a build-data import cycle.
