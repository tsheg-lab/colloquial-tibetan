# Decisions

One line per decision: date — decision — why.

- 2026-11-30 — Monorepo with pnpm workspaces: `core/`, `annotator/`, `extension/`, plus `data/`, `scripts/`, `docs/` — follows the suggested layout; `core` is shared by the annotator and the extension.
- 2026-11-30 — Code MIT (root `LICENSE` and one per code folder), data CC BY-SA 4.0 (`data/LICENSE`, official SPDX text), docs CC BY-SA 4.0 — as required; split explained in README.
- 2026-11-30 — Mapping table is TSV and lexicon is JSONL — both are line-oriented, so pull requests show one changed line per changed row.
- 2026-11-30 — Every row cites a `source` id registered in `data/sources.tsv` and repeats its SPDX `license`; the validator checks they match — makes provenance and license explicit per row and machine-checkable.
- 2026-11-30 — `data/` is compiled to `core/src/generated/*.json` (committed); CI fails if stale — the annotator, the extension and Node scripts all import plain JSON, no runtime file access needed, works offline.
- 2026-11-30 — Pronunciation is stored as THL Simplified Phonetic Transcription plus one H/L register tone per syllable (IPA optional) — THL is the most widely used learner romanization for Lhasa; H/L register is the minimal tone information a reviewer can reliably judge.
- 2026-11-30 — `core` exports TypeScript source (no prebuilt dist needed by workspace consumers) — Vite and vitest consume TS directly; `pnpm build` still type-checks and emits `core/dist`.
- 2026-11-30 — Pinned tool versions (TypeScript 5.6, Vite 5, vitest 2, ESLint 9) — known-stable versions; bump deliberately later.
- 2026-11-30 — Pushing to GitHub is blocked (Claude GitHub App not installed on tsheg-lab); work continues on local branches with local "PR" merges after review, and a git bundle is kept in the repo folder as a backup — the owner must install the app; nothing else is blocked.
