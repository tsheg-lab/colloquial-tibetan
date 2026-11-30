# Lhasa Colloquial Orthography Convention v0

> **Draft. Please read this first.**
>
> This is version 0 of the convention. It was written by non-native maintainers with the help of
> an AI model. No native speaker has reviewed it yet. Every recommendation in this document and
> in the mapping table (`variants.tsv`) is waiting for native-speaker review. The convention does
> not claim any authority over how Tibetan should be written. It is a practical starting point
> for software, and we expect native speakers to correct it.

## 1. What this convention is for

Spoken Lhasa Tibetan is often written down in chat messages, on social media, in subtitles and in
learner notes. People spell the same colloquial word in many different ways. One writer types
ཡོད་རེད, another types ཡོ་རེ, and a third types ཡོ་རེད. All three mean the same thing.

Software cannot look up a word, propose a pronunciation or show a meaning unless it knows that
these spellings belong together. This convention therefore does two things:

1. It recommends **one standard spelling** for each colloquial word, so that tools have a single
   form to match against.
2. It records the **variant spellings** people actually write, in the table
   [`variants.tsv`](variants.tsv), and maps each variant to its standard spelling.

The function `normalize()` in `@colloquial-tibetan/core` applies the text rules in section 4 and
then replaces variants with their standard spellings, using this table.

The convention describes spelling only. It does not tell anyone how to speak, and it does not say
that a variant spelling is "wrong" in a moral or social sense. A variant is simply a spelling that
the tools will translate to the standard form.

## 2. Scope

- **Dialect.** This version covers **Lhasa colloquial Tibetan** only. Every row in the table has
  `dialect` set to `lhasa`.
- **Other dialects.** Amdo and Kham will be added later. They will get their own rows with
  `dialect` set to `amdo` or `kham`. A spelling that is a variant in Lhasa may be the normal
  spelling in another dialect, so rows are never shared across dialects.
- **Register.** The convention is about everyday spoken language written down. It does not try
  to change classical or literary Tibetan. When a colloquial form also exists in literary Tibetan
  with a different meaning, the row is marked as ambiguous (see section 6).

## 3. Guiding principles

The principles are listed in priority order. When two principles disagree, the one with the
lower number wins.

1. **Use the established etymological spelling whenever one exists and is in common use.**
   Many colloquial words are ordinary Tibetan words whose spelling is well known, even though
   speakers do not pronounce every letter. We keep that spelling. For example, the standard is
   ཡོད་རེད, not ཡོ་རེ, and ཐུགས་རྗེ་ཆེ, not ཐུ་ཇེ་ཆེ.
2. **For colloquial-only words with no etymological spelling, choose the most widespread written
   form.** Some words exist only in speech, or their origin is unclear. For these we pick the form
   that writers use most often, for example ག་རེ "what" and ཞོག་ཀོག "potato". Many of these
   choices are uncertain and are marked for review.
3. **Keep spelling separate from pronunciation.** The convention never respells a word to match
   how it sounds. Lhasa pronunciation differs a lot from the spelling: སྔ་དྲོ "morning" sounds
   roughly like "ngatro", but we still write སྔ་དྲོ. Pronunciation is recorded separately, in the
   pronunciation lexicon (`data/lexicon/`).
4. **Loanwords: use the established Tibetan spelling first.** If a loanword already has a common
   Tibetan spelling, such as མོ་ཊ "car" or པད་ཚལ "Chinese cabbage", we use it. If it has none, we
   follow a documented transliteration scheme and say which one in the row's `note`.
5. **One form per word.** Each word gets exactly one standard spelling per dialect, so that tools
   can match it reliably. Several variants may point to the same standard, but a variant may
   appear only once per dialect.

### A note on the endings པ/བ and པོ/བོ

Classical spelling usually writes the ending པ (or པོ) after the suffixes ག ད ན བ མ ས, and བ
(or བོ) after ང འ ར ལ and after an open syllable. The table uses this rule for typos such as
ཡག་བོ → ཡག་པོ and ཡིན་བ → ཡིན་པ. However, many common words follow their own established
spelling rather than the rule, for example མང་པོ, དམར་པོ, ཁང་པ, ཆར་པ and སྙིང་རྗེ་པོ. In these
cases principle 1 applies and the established spelling is the standard.

## 4. Text-level conventions

These rules apply to all Tibetan text, not only to words in the table. `normalize()` enforces them
automatically.

| Rule                                 | Do this                                                        | Not this                       |
| ------------------------------------ | -------------------------------------------------------------- | ------------------------------ |
| Unicode form                         | Use **NFC**.                                                   | Decomposed or mixed forms.     |
| Syllable separator                   | Use the tsheg **U+0F0B** `་`.                                  | The non-breaking tsheg U+0F0C. |
| Inside a word                        | Join syllables with a single tsheg and no space: བཀྲ་ཤིས.      | བཀྲ་ ཤིས, བཀྲ་་ཤིས.            |
| Doubled tsheg                        | Write one tsheg.                                               | `་་`                           |
| Before a shad                        | No tsheg before the shad: ཡོད་རེད།                             | ཡོད་རེད་།                      |
| Shad after ང                         | Keep the tsheg after ང before a shad: ཡོང་།                    | ཡོང།                           |
| Spaces                               | Put a space only after a shad or between sentences.            | Spaces between syllables.      |
| Invisible characters                 | Remove zero-width spaces (U+200B) and similar invisible marks. | Hidden U+200B, U+FEFF, U+2060. |
| Words in data files (`variants.tsv`) | No trailing tsheg and no shad: ཡོད་རེད.                        | ཡོད་རེད་, ཡོད་རེད།             |

Two technical details are worth knowing:

- Unicode NFC splits a few precomposed Tibetan letters into two code points. For example, གྷ
  (U+0F43) becomes ག followed by subjoined ྷ. This is expected. The text looks the same, and
  `normalize()` always produces the same form, so matching still works.
- A shad ends a phrase. The normalizer never matches a variant across a shad, a space or any
  other punctuation.

## 5. Kinds of variation

Each row in the table has a `kind`. The kinds help reviewers work through related rows together,
and they let tools explain why a word was changed. The examples below come from the table.

### `auxiliary` — existential and linking verbs, evidential endings

Auxiliaries such as ཡོད་རེད, འདུག, ཡིན་པ་རེད, གི་ཡོད་རེད, གི་འདུག, གི་རེད, བྱུང, སོང and ཡོང
end almost every spoken sentence. Speakers drop their final letters, so writers often drop them
too. We keep the full spelling.

| Variant  | Standard  | Note                                 |
| -------- | --------- | ------------------------------------ |
| ཡོ་རེ    | ཡོད་རེད   | Both suffixes dropped, as in speech. |
| ཡིན་བ་རེ | ཡིན་པ་རེད | བ written for པ, and ད dropped.      |
| གི་དུག   | གི་འདུག   | Prefix འ dropped.                    |
| ཡོད་སི   | ཡོད་སྲིད  | སྲིད "might" written as it sounds.   |

The imperfective connective after a verb (བྱེད་ཀྱི, ཟེར་གྱི, ཡོང་གི) is a disputed case. Classical
agreement rules give ཀྱི after ད བ ས, གྱི after ན མ ར ལ, and གི after ང ག and open syllables.
Many writers simply use གི after every verb. The table proposes the agreement form and marks
these rows for review.

### `negation` — negative auxiliaries

| Variant  | Standard  | Note                                     |
| -------- | --------- | ---------------------------------------- |
| ཡོ་མ་རེ  | ཡོད་མ་རེད | Suffixes dropped.                        |
| མེ་པ་རེ  | མེད་པ་རེད | Suffixes dropped.                        |
| མི་དུག   | མི་འདུག   | Prefix འ dropped.                        |
| མིན་འདུག | མི་འདུག   | ན added after the nasal heard in speech. |

### `particle` — sentence particles, question particles and interjections

| Variant | Standard | Note                                                   |
| ------- | -------- | ------------------------------------------------------ |
| ཡིན་པེ  | ཡིན་པས   | Question ending written as it sounds.                  |
| ཡོ་པས   | ཡོད་པས   | Suffix ད dropped.                                      |
| ལག་སོ   | ལགས་སོ   | Suffix ས of ལགས dropped.                               |
| ཨོ་ན    | འོ་ན     | ཨ written for འ. The standard choice here is disputed. |

### `interrogative` — question words

| Variant | Standard | Note                                              |
| ------- | -------- | ------------------------------------------------- |
| ཀ་རེ    | ག་རེ     | "What". Voiceless spelling of the first syllable. |
| ག་བར    | ག་པར     | "Where". Both spellings are common.               |
| ག་ཚོ    | ག་ཚོད    | "How much". Suffix ད dropped.                     |
| ག་དྲ    | ག་འདྲ    | "How". Prefix འ dropped.                          |

### `pronoun` — personal and demonstrative pronouns

| Variant | Standard | Note                            |
| ------- | -------- | ------------------------------- |
| ཁྱེ་རང  | ཁྱེད་རང  | Suffix ད dropped.               |
| ང་ཙོ    | ང་ཚོ     | Plural ཚོ written as it sounds. |
| ཁོང་གྱི | ཁོང་གི   | The genitive after ང is གི.     |
| ཕ་གེ    | ཕ་གི     | Vowel written as it sounds.     |

### `phonetic-respelling` — everyday words spelled as they sound

These are words that writers spell by ear, often in chat messages. Prefixes, superscripts and
suffixes that are silent in Lhasa speech are left out.

| Variant  | Standard    | Note         |
| -------- | ----------- | ------------ |
| ཐུ་ཇེ་ཆེ | ཐུགས་རྗེ་ཆེ | "Thank you". |
| ལོབ་ཏྲ   | སློབ་གྲྭ    | "School".    |
| ཙི་ཁོར   | རྩིས་འཁོར   | "Computer".  |
| ནམ་ཤི    | གནམ་གཤིས    | "Weather".   |

### `honorific` — honorific words and polite requests

This kind is used only where the spelling of an honorific form varies.

| Variant      | Standard      | Note                |
| ------------ | ------------- | ------------------- |
| རོག་གནང      | རོགས་གནང      | "Please (do)".      |
| ཕེབས་རོག་གནང | ཕེབས་རོགས་གནང | "Please come".      |
| ཞལ་ལགས       | ཞལ་ལག         | "Food" (honorific). |
| པཱ་ལགས       | པ་ལགས         | "Father" (address). |

### `loanword` — words borrowed from Chinese, English, Hindi and other languages

| Variant | Standard | Note                                                  |
| ------- | -------- | ----------------------------------------------------- |
| ཨིན་ཇི  | དབྱིན་ཇི | "English". Exile writing often uses ཨིན་ཇི; disputed. |
| མོ་ཏ    | མོ་ཊ     | "Car", from English "motor".                          |
| པེ་ཚལ   | པད་ཚལ    | "Chinese cabbage", from Chinese báicài.               |
| ཞོག་ཁོག | ཞོག་ཀོག  | "Potato". Both spellings are common.                  |

### `place-name` — names of places

This kind was added for this version. Place names are not ordinary vocabulary, and reviewers may
want to check them against local usage.

| Variant      | Standard      | Note           |
| ------------ | ------------- | -------------- |
| ནོར་བུ་ལིང་ཀ | ནོར་བུ་གླིང་ཀ | "Norbulingka". |
| ཞི་ཀ་རྩེ     | གཞིས་ཀ་རྩེ    | "Shigatse".    |
| པོ་ཊ་ལ       | པོ་ཏ་ལ        | "Potala".      |

### `number` — numerals and units

Tens follow a fixed pattern: བཅུ loses its prefix after སུམ, དྲུག, བདུན and བརྒྱད (སུམ་ཅུ, དྲུག་ཅུ),
but keeps it after བཞི, ལྔ and དགུ (བཞི་བཅུ, ལྔ་བཅུ). Fifteen and eighteen are written བཅོ་ལྔ and
བཅོ་བརྒྱད.

| Variant | Standard | Note       |
| ------- | -------- | ---------- |
| སུམ་བཅུ | སུམ་ཅུ   | "Thirty".  |
| ལྔ་ཅུ   | ལྔ་བཅུ   | "Fifty".   |
| བཅུ་ལྔ  | བཅོ་ལྔ   | "Fifteen". |
| བཅུ་ཉིས | བཅུ་གཉིས | "Twelve".  |

### `time-expression` — days, times of day and other time words

| Variant  | Standard  | Note        |
| -------- | --------- | ----------- |
| ཟ་ཉི་མ   | གཟའ་ཉི་མ  | "Sunday".   |
| གཟའ་པ་སང | གཟའ་པ་སངས | "Friday".   |
| སང་ཉི    | སང་ཉིན    | "Tomorrow". |
| ཞོག་པ    | ཞོགས་པ    | "Morning".  |

### `common-word` — other everyday vocabulary with competing spellings

| Variant | Standard | Note                                        |
| ------- | -------- | ------------------------------------------- |
| ཁ་ལགས   | ཁ་ལག     | "Food". ས added under the influence of ལགས. |
| ཕྲུག་གུ | ཕྲུ་གུ   | "Child". Both spellings are common.         |
| ཡག་བོ   | ཡག་པོ    | "Good". པོ after the suffix ག.              |
| ཨོ་མ    | འོ་མ     | "Milk". ཨ written for འ.                    |

### `typo` — very common misspellings

Typos are spellings that no writer would defend on reflection: a dropped or added suffix, a
confused prefix (ག ད བ མ འ), a wrong superscript, a missing subscript, or ཨ written for འ.

| Variant    | Standard    | Note                         |
| ---------- | ----------- | ---------------------------- |
| ཐུག་རྗེ་ཆེ | ཐུགས་རྗེ་ཆེ | Suffix ས dropped.            |
| སློབ་གྲ    | སློབ་གྲྭ    | Subscript ྭ (wazur) dropped. |
| དཀྲ་ཤིས    | བཀྲ་ཤིས     | Prefix ད written for བ.      |
| སྐང་འཁོར   | རྐང་འཁོར    | Superscript ས written for ར. |

## 6. Review status and ambiguous rows

Every row has a `status`, a `source` and a `license` (see
[`docs/DATA-FORMAT.md`](../../docs/DATA-FORMAT.md)).

- `auto` means the row was written by a machine-assisted process and we are fairly confident
  about it. The variant is a well-known kind of variation, and the standard spelling is not
  controversial. It is still not native-verified.
- `needs-native-review` means we are not sure. The `note` column says why, for example
  "standard choice disputed" or "attestation not yet checked".
- `native-verified` can only be set through the review workflow by a native speaker. Rows written
  by maintainers or AI agents never carry it.

Some variants are also real words with a different meaning. For example, དུག can be a careless
spelling of འདུག, but it is also the word "poison". Replacing every དུག would corrupt text. Such
rows have a `note` that **starts with `AMBIGUOUS:`**. By default `normalize()` skips them. A tool
can opt in to them, for example to show a suggestion instead of making a silent change.

The normalizer matches whole syllables only, and it prefers the longest match. A longer, safer
entry such as གི་དུག → གི་འདུག is therefore used even though the single syllable དུག is skipped.

## 7. How to propose a change

Native speakers, teachers and careful learners are very welcome to improve the table.

1. Edit [`data/orthography/variants.tsv`](variants.tsv). It is a tab-separated file with the
   columns `id`, `variant`, `standard`, `dialect`, `kind`, `gloss_en`, `note`, `source`,
   `license` and `status`.
2. To add a row, give it the next free id (`v0404`, `v0405`, …). Never reuse or renumber an
   existing id.
3. To disagree with a standard spelling, change the row and explain your reasoning in `note`, or
   open an issue if you are not sure.
4. Cite a source that is registered in [`data/sources.tsv`](../sources.tsv). Only openly licensed
   sources are allowed. Do not copy entries from copyrighted dictionaries, textbooks or
   social-media content.
5. Run `pnpm data:build` to check the file, then open a pull request.

See [`docs/CONTRIBUTING.md`](../../docs/CONTRIBUTING.md) for the full workflow.

## 8. Open questions for native reviewers

We would especially value answers to these questions.

1. **Imperfective connective.** After verbs, should the standard be the agreement form (བྱེད་ཀྱི,
   ཟེར་གྱི, ཡོང་གི) or a single form གི after every verb?
2. **Question particles.** Is ཡིན་པས / ཡོད་པས / རེད་པས the best standard, or do you prefer
   another spelling? For the seen-evidential question, should we use འདུག་གས or the classical
   འདུག་གམ?
3. **ཨ or འ.** Should "well then" be written འོ་ན (classical) or ཨོ་ན (very common colloquial)?
4. **Colloquial-only words.** Which forms do you consider most widespread for: ག་རེ / ག་རེད
   "what", ག་པར / ག་བར "where", ག་ལེ / ཀ་ལེ "slowly", ཡིན་ཙང / ཡིན་ཚང "because", ཨ་ཅག / ཨ་ཅེ
   "older sister"?
5. **Competing dictionary spellings.** Which should be standard: ཕྲུ་གུ or ཕྲུག་གུ "child",
   སྨྱུ་གུ or སྨྱུག་གུ "pen", ལྗང་ཁུ or ལྗང་གུ "green", གཅིག་པུ or གཅིག་བུ "alone"?
6. **Loanwords.** What are the most common spellings in Lhasa today for "potato" (ཞོག་ཀོག /
   ཞོག་ཁོག), "chili" (སི་པན / སི་བན), "Chinese cabbage" (པད་ཚལ / པེ་ཚལ) and "OK"? Which
   transliteration scheme should we follow for Chinese place names such as Chengdu?
7. **Exile and Tibet usage.** Where usage in Tibet and in exile communities differs (for example
   དབྱིན་ཇི / ཨིན་ཇི), should the Lhasa table follow usage in Lhasa only?
8. **Attestation.** Many phonetic respellings in the table (for example ཡིམ་པ་རེད, ག་ཌ, མི་ཌུག)
   are plausible but unchecked. Which of them do people really write, and which should be
   removed?
9. **Ambiguity.** Are there other rows that should be marked `AMBIGUOUS:` because the variant is
   also a real word or phrase?
10. **Missing variants.** Which common colloquial spellings are missing from the table?
