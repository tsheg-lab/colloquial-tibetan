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
spelling rather than the rule, for example མང་པོ, དམར་པོ and སྙིང་རྗེ་པོ. In these cases principle 1
applies and the established spelling is the standard.

Some words have both a colloquial spelling and a valid classical spelling, for example ཁང་པ and
ཁང་བ "house", ཆར་པ and ཆར་བ "rain", or ང་ཚོའི and the metrical ང་ཚོ་ཡི. The table does not map
the classical spelling to the colloquial one, because that would rewrite literary text (see
section 2). Where a row like this exists, it is marked `DISPUTED:` (see section 6).

## 4. Text-level conventions

These rules apply to Tibetan text, not only to words in the table. `normalize()` enforces them
automatically, but only next to Tibetan characters (U+0F00–U+0FFF). Text in other scripts, such as
English, Chinese or Thai, keeps its spaces, indentation and zero-width characters.

| Rule                                 | Do this                                                       | Not this                                                      |
| ------------------------------------ | ------------------------------------------------------------- | ------------------------------------------------------------- |
| Unicode form                         | Use **NFC**.                                                  | Decomposed or mixed forms.                                    |
| Syllable separator                   | Use the tsheg **U+0F0B** `་`.                                 | The non-breaking tsheg U+0F0C.                                |
| Inside a word                        | Join syllables with a single tsheg and no space: བཀྲ་ཤིས.     | བཀྲ་ ཤིས (not repaired: read as a phrase boundary), བཀྲ་་ཤིས. |
| Doubled tsheg                        | Write one tsheg.                                              | `་་`                                                          |
| Before a shad                        | No tsheg and no space before the shad: ཡོད་རེད།               | ཡོད་རེད་།, ཡོད་རེད །                                          |
| Shad after ང                         | Keep the tsheg after ང before a shad: ཡོང་།                   | ཡོང།                                                          |
| Spaces                               | One space at most between Tibetan words or sentences.         | Runs of spaces or tabs.                                       |
| Invisible characters                 | No zero-width space (U+200B) or similar mark in Tibetan text. | Hidden U+200B, U+FEFF, U+2060.                                |
| Words in data files (`variants.tsv`) | No trailing tsheg and no shad: ཡོད་རེད.                       | ཡོད་རེད་, ཡོད་རེད།                                            |

In detail, `normalize()` does the following to the text around Tibetan characters:

- **Shad.** The shad rules apply to the shad ། (U+0F0D), the double shad ༎ (U+0F0E) and the
  tsheg-like shad ༑ (U+0F11).
- **Trailing tsheg in running text.** A tsheg at the end of a phrase with no shad after it is
  kept (རྐང་འཁོར་ stays as it is), because many writers end a line that way. Only words in the data
  files must have no trailing tsheg.
- **Whitespace before tsheg or shad.** Spaces, tabs and no-break spaces (U+00A0) directly before a
  tsheg or a shad are removed: ཀ ་ཁ becomes ཀ་ཁ, and ཡོད་རེད ། becomes ཡོད་རེད།.
- **Whitespace inside a phrase.** A space after a tsheg and before the next syllable is kept, as
  one space (a run of spaces, tabs or no-break spaces there becomes a single space): ཡ་ ཚན་རིག
  stays as it is. Chat writers type "tsheg + space" instead of a shad between two short
  sentences, so the normalizer reads it as a phrase boundary and **never matches a variant
  across it** (a match may still start or end there). The space is not deleted, because the
  result must be stable: if it were removed, the second `normalize()` call would see the two
  phrases joined and could match across them. The cost is that a stray space inside a word
  (བཀྲ་ ཤིས) is no longer repaired, and variants do not match across it. A space between two
  syllables without a tsheg (ཀ ཁ) is kept as well, because the normalizer cannot tell whether
  a tsheg or a word break was meant.
- **Runs of whitespace.** A run of spaces or tabs next to Tibetan text is collapsed to one space.
  Line breaks are kept. Whitespace that is not next to Tibetan text is left alone.
- **Zero-width space.** A zero-width space (U+200B) between two Tibetan syllables becomes a tsheg,
  since some software uses it as an invisible word break: ཀ​ཁ becomes ཀ་ཁ. Any other zero-width
  space, word joiner or similar mark next to Tibetan text is removed.

Two technical details are worth knowing:

- Unicode NFC splits a few precomposed Tibetan letters into two code points. For example, གྷ
  (U+0F43) becomes ག followed by subjoined ྷ. This is expected. The text looks the same, and
  `normalize()` always produces the NFC form, so matching still works.
- A shad ends a phrase. The normalizer never matches a variant across a shad, a space or any
  other punctuation.

## 5. Kinds of variation

Each row in the table has a `kind`. The kinds help reviewers work through related rows together,
and they let tools explain why a word was changed. The examples below come from the table.

### `auxiliary` — existential and linking verbs, evidential endings

Auxiliaries such as ཡོད་རེད, འདུག, ཡིན་པ་རེད, གི་འདུག, གི་རེད, ཡོང་གི་རེད and ཡོད་སྲིད end
almost every spoken sentence. Speakers drop their final letters, so writers often drop them
too. We keep the full spelling.

| Variant  | Standard  | Note                                 |
| -------- | --------- | ------------------------------------ |
| ཡོ་རེ    | ཡོད་རེད   | Both suffixes dropped, as in speech. |
| ཡིན་བ་རེ | ཡིན་པ་རེད | བ written for པ, and ད dropped.      |
| ཀི་འདུག  | གི་འདུག   | ཀ written for ག.                     |
| ཡོད་སི   | ཡོད་སྲིད  | སྲིད "might" written as it sounds.   |

The imperfective connective after a verb (བྱེད་ཀྱི, ཟེར་གྱི, ཡོང་གི) is a disputed case. Classical
agreement rules give ཀྱི after ད བ ས, གྱི after ན མ ར ལ, and གི after ང ག and open syllables.
Many writers simply use གི after every verb. The table proposes the agreement form, but marks
these rows `DISPUTED:`, so `normalize()` does not apply them by default.

### `negation` — negative auxiliaries

| Variant  | Standard  | Note                                     |
| -------- | --------- | ---------------------------------------- |
| ཡོ་མ་རེ  | ཡོད་མ་རེད | Suffixes dropped.                        |
| མེ་པ་རེ  | མེད་པ་རེད | Suffixes dropped.                        |
| མི་དུག   | མི་འདུག   | Prefix འ dropped. Ambiguous: ཞི་མི་དུག.  |
| མིན་འདུག | མི་འདུག   | ན added after the nasal heard in speech. |

### `particle` — sentence particles, question particles and interjections

| Variant | Standard | Note                                                   |
| ------- | -------- | ------------------------------------------------------ |
| ཡིན་པེ  | ཡིན་པས   | Question ending written as it sounds. Ambiguous.       |
| ཡོ་པས   | ཡོད་པས   | Suffix ད dropped.                                      |
| ལག་སོ   | ལགས་སོ   | Suffix ས of ལགས dropped. Ambiguous: ཁ་ལག་སོ་སོར.       |
| ཨོ་ན    | འོ་ན     | ཨ written for འ. The standard choice here is disputed. |

Question endings written as they sound, such as ཡིན་པེ, ཡོད་པེ and རེད་པེ, are marked `AMBIGUOUS:`.
They are only safe at the end of a sentence. In the middle of a sentence the second syllable can
be the start of the next word: in ཡོད་རེད་པེ་ཅིང "… is Beijing", the syllables རེད་པེ are not a
question ending.

The spelling ཨ for འ is treated as a plain typo in འོ་མ "milk" and འོན་ཀྱང "however", whose
spelling nobody disputes. ཨོ་ན "well then" is different: it is so common in colloquial writing
that it may be the preferred colloquial form, so that row is marked `DISPUTED:`. The ཨོ་མ row is
still marked `AMBIGUOUS:`, for a different reason: the interjection ཨོ "oh" followed by the
negation མ is real text (ཨོ་མ་རེད "oh, it isn't"), and must not become འོ་མ་རེད "it is milk".

### `interrogative` — question words

| Variant | Standard | Note                                                                   |
| ------- | -------- | ---------------------------------------------------------------------- |
| ཀ་རེ    | ག་རེ     | "What". Ambiguous: ཀ ends many words (ལས་ཀ).                           |
| ག་བར    | ག་པར     | "Where". Both spellings are common; disputed.                          |
| ག་ཚོ    | ག་ཚོད    | "How much". Ambiguous: collides with ཁྱོ་ག་ཚོ; not applied by default. |
| ག་ཏུས   | ག་དུས    | "When". Spelled as it sounds.                                          |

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

| Variant  | Standard    | Note                                        |
| -------- | ----------- | ------------------------------------------- |
| ཐུ་ཇེ་ཆེ | ཐུགས་རྗེ་ཆེ | "Thank you".                                |
| ལོབ་ཏྲ   | སློབ་གྲྭ    | "School".                                   |
| ཀུ་ཟུག   | སྐུ་གཟུགས   | "Body" (honorific).                         |
| ནམ་ཤི    | གནམ་གཤིས    | "Weather". Ambiguous: ནམ "when" + ཤི "die". |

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
| མོ་ཏ    | མོ་ཊ     | "Car", from English "motor"; disputed.                |
| པེ་ཚལ   | པད་ཚལ    | "Chinese cabbage", from Chinese báicài; disputed.     |
| ཞོག་ཁོག | ཞོག་ཀོག  | "Potato". Both spellings are common; disputed.        |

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

| Variant | Standard | Note                            |
| ------- | -------- | ------------------------------- |
| སུམ་བཅུ | སུམ་ཅུ   | "Thirty". Ambiguous, see below. |
| ལྔ་ཅུ   | ལྔ་བཅུ   | "Fifty".                        |
| བཅུ་ཉིས | བཅུ་གཉིས | "Twelve".                       |

The rows བཅུ་ལྔ → བཅོ་ལྔ and བཅུ་བརྒྱད → བཅོ་བརྒྱད are marked `AMBIGUOUS:`. A compound number
written without its connective, such as བཞི་བཅུ་ལྔ "forty-five", contains the same syllables and
must not become བཞི་བཅོ་ལྔ.

For the same reason, the rows སུམ་བཅུ, དྲུག་བཅུ, བདུན་བཅུ and བརྒྱད་བཅུ → …ཅུ are also marked
`AMBIGUOUS:`. Tibetan gives an approximate number by writing two numerals side by side, so
ལོ་བཅུ་དྲུག་བཅུ་བདུན "16–17 years" contains དྲུག་བཅུ and must not become ལོ་བཅུ་དྲུག་ཅུ་བདུན. Likewise
བཅུ་གུ → བཅུ་དགུ is marked, because ཚེས་བཅུ "the tenth day" can be followed by གུ་རུ "Guru" (the Guru Rinpoche festival).

### `time-expression` — days, times of day and other time words

| Variant  | Standard  | Note                                                                   |
| -------- | --------- | ---------------------------------------------------------------------- |
| ཟ་ཉི་མ   | གཟའ་ཉི་མ  | "Sunday". Ambiguous: ཟ "eat" + ཉི་མ "day".                             |
| གཟའ་པ་སང | གཟའ་པ་སངས | "Friday".                                                              |
| སང་ཉི    | སང་ཉིན    | "Tomorrow". Ambiguous (collides with སང་ཉི་མ); not applied by default. |
| ཞོགས་བ   | ཞོགས་པ    | "Morning". པ after the suffix ས.                                       |

### `common-word` — other everyday vocabulary with competing spellings

| Variant | Standard | Note                                          |
| ------- | -------- | --------------------------------------------- |
| ཁ་ལགས   | ཁ་ལག     | "Food". ས added under the influence of ལགས.   |
| ཕྲུག་གུ | ཕྲུ་གུ   | "Child". Both are common; disputed.           |
| ཡག་བོ   | ཡག་པོ    | "Good". པོ after the suffix ག.                |
| ཨོ་མ    | འོ་མ     | "Milk". ཨ written for འ. Ambiguous: ཨོ་མ་རེད. |

### `typo` — very common misspellings

Typos are spellings that no writer would defend on reflection: a dropped or added suffix, a
confused prefix (ག ད བ མ འ), a wrong superscript, a missing subscript, or ཨ written for འ.

| Variant    | Standard    | Note                         |
| ---------- | ----------- | ---------------------------- |
| ཐུག་རྗེ་ཆེ | ཐུགས་རྗེ་ཆེ | Suffix ས dropped.            |
| སློབ་གྲ    | སློབ་གྲྭ    | Subscript ྭ (wazur) dropped. |
| དཀྲ་ཤིས    | བཀྲ་ཤིས     | Prefix ད written for བ.      |
| སྐང་འཁོར   | རྐང་འཁོར    | Superscript ས written for ར. |

## 6. Review status, and how the table is applied

Every row has a `status`, a `source` and a `license` (see
[`docs/DATA-FORMAT.md`](../../docs/DATA-FORMAT.md)).

- `auto` means the row was written by a machine-assisted process and we are fairly confident
  about it. The variant is a well-known kind of variation, and the standard spelling is not
  controversial. It is still not native-verified.
- `needs-native-review` means we are not sure. The `note` column says why, for example
  "attestation not yet checked". A row whose standard spelling is contested has a note that
  starts with `DISPUTED:`, and a row whose variant can also be correct text has a note that starts
  with `AMBIGUOUS:` (see below).
- `native-verified` can only be set through the review workflow by a native speaker. Rows written
  by maintainers or AI agents never carry it.

Two prefixes in the `note` column stop `normalize()` from applying a row by default:

- **`AMBIGUOUS:`** means the variant is also a real word or phrase, or it can match across a word
  boundary. For example, དུག can be a careless spelling of འདུག, but it is also the word
  "poison", so replacing every དུག would corrupt text. Likewise, ཀ་རེ can be a voiceless spelling
  of ག་རེ "what", but the same two syllables occur in ལས་ཀ་རེ་རེ "each job".
- **`DISPUTED:`** means the standard spelling itself is contested, or the row would rewrite a
  spelling that is valid in its own right (for example a classical or Sanskritized spelling).
  For example, the imperfective connective after a verb (བྱེད་གི or བྱེད་ཀྱི) is an open question.

A row with either prefix always has the status `needs-native-review`. A tool can opt in to these
rows, for example to show a suggestion instead of making a silent change. The rest of the note
explains the problem, so that a reviewer can decide whether to keep the row, change it or delete
it.

**Collision sweep.** At first, ambiguous rows were found one at a time, in review. To stop that,
every row that `normalize()` applied by default (271 rows) was then checked in one systematic
sweep. For each row, a script listed every way its variant can also occur in correct text:

- **Case markers.** A word followed by a case marker that attaches directly to an open syllable
  (ར, ས, འི, འམ, འང). For example, མོ་ཊར is also མོ་ཊ "car" + locative ར, and ལྷ་སར "to Lhasa"
  followed by པ་སངས contains སར་པ.
- **Word boundaries.** The variant starts inside one word and ends inside the next, as ལེ་ཀ does in
  ཀ་ལེ་ཀ་ལེ "slowly, slowly".
- **Real words.** The variant is itself a word or phrase, for example ག་ལེ་བཞུ "melt slowly".

The known words for the sweep were the strings in the table plus a list of about 750 common Lhasa
words, particles and personal names. Each candidate was put into a short sentence and run through
`normalize()`. Every row that changed a plausible sentence is now marked `AMBIGUOUS:`, and its note
gives an example. Later review rounds placed every default variant after and before about 200
common words, with and without a space after the tsheg, and flagged the few further rows they
found. When in doubt, a row was flagged, because a missed normalization is
acceptable but a corrupted sentence is not. The remaining 232 default rows are believed to be
safe: their variants occur only as misspellings, or they would collide only where a shad or a
space is missing. This judgement was made by non-native maintainers, so these rows still need
native review.

Chat writers often type a space instead of a shad between short sentences, for example
ཡ་ ཚན་རིག "OK, science". `normalize()` keeps "tsheg + space" (as one space) and never matches a
variant across it, see §4. We still recommend a shad, not a space, as the sentence break. Rows
such as v0173 stay flagged `AMBIGUOUS:` because the same two words written with a plain tsheg
(ཡ་ཚན་རིག) would be corrupted if the row were applied.

The normalizer matches whole syllables only, and it prefers the longest match. A longer, safer
entry such as ག་འདྲ་དུག → ག་འདྲ་འདུག is therefore used even though the single syllable དུག is
skipped.

A replacement can create a new match with the syllables next to it. For example, ཡིན་བ་མ་རེ first
becomes ཡིན་པ་མ་རེ (ཡིན་བ → ཡིན་པ), which then matches ཡིན་པ་མ་རེ → ཡིན་པ་མ་རེད. `normalize()`
therefore repeats the replacement pass until the text no longer changes, at most four times.
If the text ever returns to an earlier state (a cycle), `normalize()` stops and returns the
alphabetically smallest state of the cycle, so running it twice always gives the same result.

`pnpm data:check` tests the rows that are applied by default in two ways. First, it joins every
pair of strings in the table with a tsheg. Second, it joins every table string with every run of
syllables taken from inside another table string, in both orders. The check fails if any of these
inputs cycles or does not settle, and it warns about inputs that need several passes, because
they often point to a match across a word boundary. It also runs the same check on the opt-in
rows (`AMBIGUOUS:` and `DISPUTED:`), but there it only prints a count as a warning, because those
rows are for suggestions, not automatic replacement.

Two rows can also undo each other when their variants overlap by one syllable. For example,
ཁ་ལགས → ཁ་ལག and ལག་སོ → ལགས་སོ would turn ཁ་ལགས་སོ into ཁ་ལག་སོ and back again. Rows like
ལག་སོ, which also match across a word boundary (ཁ་ལག་སོ་སོར "food, separately"), are therefore
marked `AMBIGUOUS:`, so that the default table has no such cycles.

## 7. How to propose a change

Native speakers, teachers and careful learners are very welcome to improve the table.

1. Edit [`data/orthography/variants.tsv`](variants.tsv). It is a tab-separated file with the
   columns `id`, `variant`, `standard`, `dialect`, `kind`, `gloss_en`, `gloss_zh` (optional Chinese gloss), `note`,
   `source`, `license` and `status`.
2. To add a row, give it the next free id (`v0404`, `v0405`, …). Never reuse or renumber an
   existing id.
3. To disagree with a standard spelling, change the row and explain your reasoning in `note`, or
   open an issue if you are not sure.
4. Cite a source that is registered in [`data/sources.tsv`](../sources.tsv). Only openly licensed
   sources are allowed. Do not copy entries from copyrighted dictionaries, textbooks or
   social-media content.
5. Run `pnpm data:check` to check the file, then open a pull request.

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
   also a real word or phrase? Which `AMBIGUOUS:` and `DISPUTED:` rows are safe to apply after
   all, and which should be deleted?
10. **Missing variants.** Which common colloquial spellings are missing from the table?
