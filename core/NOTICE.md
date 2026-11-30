# Notice

The code in `core/` is MIT-licensed (see `LICENSE`).

## Design references

The grapheme-to-phoneme design in `src/syllable-structure.ts`, `src/g2p.ts` and `src/segment.ts`
was informed by the architecture of two open-source projects. **Their code and data were not
copied.** All rules and tables in this package were written from general knowledge of Tibetan
orthography and Lhasa phonology, and no rows of their CSV/JSON/word lists are reproduced.

- **bophono**, MIT License, Copyright (c) 2018-2023 Esukhia.
  Design reference for the pipeline (cluster/root lookup, then vowel and suffix, word-level state
  for context effects). <https://github.com/Esukhia/bophono>
- **tibetan-ewts-converter**, Apache License 2.0, Copyright (C) 2008-2025 Roger Espel Llima.
  Design reference for the THL Simplified Phonetic Transcription output style (umlaut after
  suffixes ད ས ན ལ, nasalization across syllable boundaries, joining syllables into words).
  <https://github.com/rogerespel/ewts-js>

The THL Simplified Phonetic Transcription is a published transcription scheme; this package
implements it from its published description, not from the THL (Tibetan & Himalayan Library)
texts or dictionaries.
