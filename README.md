# colloquial-tibetan

Free, open tools for reading and pronouncing **Lhasa colloquial Tibetan** (ལྷ་སའི་ཁ་སྐད).

People write spoken Lhasa Tibetan in many different ways, and the way a word sounds is often far
from the way it is spelled. This project helps with both problems. It suggests one standard
spelling for common colloquial words, it proposes a pronunciation for any Tibetan word, and it asks
native speakers to check and correct those pronunciations so that everyone can reuse the result.

> **Please read this first.** Everything in this repository is an early draft. The spellings,
> pronunciations and short meanings were drafted with the help of AI, and no native speaker has checked them yet.
> The maintainers are not native speakers and do not claim any authority over the language. Each
> row of data says how far it has been checked (see [How the data is labelled](#how-the-data-is-labelled)).

## What is here

The project has three parts, and they share one small library.

1. A spelling convention. A short guide for learners, [CONVENTION.md](data/orthography/CONVENTION.md),
   explains which spelling the project uses for colloquial words and why. A table of about 400
   common variant spellings maps each one to its standard spelling, for example ཡོ་རེ → ཡོད་རེད.
2. A pronunciation annotator. This is a web page where a native speaker sees a word and the
   pronunciation the computer guessed, marks the guess right or wrong, and corrects it. The
   answers become an open pronunciation dictionary.
3. A Chrome extension. When you select Tibetan text on any web page, it shows the standard
   spelling and the Lhasa pronunciation. For some words it also shows a short meaning, which is
   a draft written by this project and clearly labelled as unreviewed. It works offline and
   collects nothing.

| The annotator                                             | The Chrome extension                                          |
| --------------------------------------------------------- | ------------------------------------------------------------- |
| ![The annotator review screen](docs/images/annotator.png) | ![The extension on a Tibetan page](docs/images/extension.png) |

## Check pronunciations (native speakers)

This is the most valuable way to help, and it takes about 20 minutes for 50 words.

1. Open the annotator at https://tsheg-lab.github.io/colloquial-tibetan/. If that link does
   not work yet, open [annotator/annotator.html](annotator/annotator.html) on GitHub, click
   "Download raw file", and double-click the downloaded file. It runs in your browser, offline,
   and needs no account. (Sending us your answers at the end needs a GitHub account.)
2. In Settings, fill in Reviewer handle (a nickname is fine). If you are a native speaker, tick the box that says so and use
   your GitHub username as the nickname, so the maintainers can confirm it is you.
3. On the Words page, click "Add the built-in list" and then "Start reviewing". For each word,
   click Right (or press `1`) if the pronunciation is right. Otherwise click Wrong (or press `2`)
   and type the correct one.
4. On the Export page, tick "My annotations are released under CC BY-SA 4.0." and download the
   file.
5. Send the file to us through a [Lexicon contribution issue](https://github.com/tsheg-lab/colloquial-tibetan/issues/new/choose) or a pull
   request. The [contribution guide](docs/CONTRIBUTING.md) explains both.

We never ask for your real name, where you live, or any contact details.

## Use the Chrome extension

The extension is not in the Chrome Web Store yet, so you install it by hand.

1. Get the built extension. Either download the `extension-dist` file from the latest
   [CI run on main](https://github.com/tsheg-lab/colloquial-tibetan/actions/workflows/ci.yml) (this needs a GitHub login, and the file is usually kept for 90 days) and unzip it, or
   build it yourself with `pnpm install && pnpm build`, which creates `extension/dist`.
2. Open `chrome://extensions`, switch on Developer mode, click Load unpacked, and choose
   the folder.
3. Select Tibetan text on any page. You can also hold Alt (Option on a Mac) and point at a word.

The extension needs permission to run on every site, because it cannot know in advance where you
will read Tibetan. It reads only the text you select or point at, processes it inside the page,
and never stores or sends it. The [extension README](extension/README.md) and
[privacy notes](extension/PRIVACY.md) explain this in detail.

## Use the library in your own code

The library is written in TypeScript and has no runtime dependencies. It is not published on
npm yet, so for now you can use it only from inside this repository.

```ts
import { normalize, defaultPronouncer } from "@colloquial-tibetan/core/default";

normalize("ཁོ་ཡོ་རེ།"); // "ཁོ་ཡོད་རེད།"
defaultPronouncer().g2p("བཀའ་འགྱུར").thl; // "kangyur"
```

Pronunciations use THL Simplified Phonetic Transcription plus a high (H) or low (L) tone for each
syllable. The rules were written for this project. They handle the common cases, and a small
dictionary covers words the rules get wrong.

## How the data is labelled

Every row in the spelling table and every word in the pronunciation dictionary records where it
came from, under which license, and how far it has been checked.

| Status                | Meaning                                                                                               |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| `auto`                | Generated by rules or drafted with AI. We are fairly confident, but no native speaker has checked it. |
| `needs-native-review` | Drafted with AI and uncertain. A native speaker needs to check it.                                    |
| `seed`                | Entered by a person from an openly licensed published source. None exist yet.                         |
| `native-verified`     | Checked by a native speaker through the annotator. Only a human can set this.                         |

Today the spelling table has 397 rows (61 `auto`, 336 `needs-native-review`). Rows that could
change correct text by mistake are marked `AMBIGUOUS:`, and rows whose standard spelling is
contested are marked `DISPUTED:`. Neither kind is applied automatically, which leaves 232 rows
in use. The pronunciation dictionary has 22 AI-drafted entries, all `needs-native-review`. The current numbers are always in
[docs/STATUS.md](docs/STATUS.md).

## Licenses

The code (`core/`, `annotator/`, `extension/`, `scripts/`) is under the [MIT License](LICENSE).
The data (`data/`) and the documentation (`docs/`) are under [CC BY-SA 4.0](data/LICENSE). Anyone
may reuse the code freely, and improvements to the shared data stay open for everyone.

The built annotator and extension contain a copy of the data, so the data inside them is still
under CC BY-SA 4.0. Only openly licensed material may enter `data/`, and
[data/sources.tsv](data/sources.tsv) lists every source with its license.

## For developers

You need Node 20 or later and pnpm 10.

```bash
pnpm install
```

```bash
pnpm data:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build
```

| Folder              | Contents                                                      |
| ------------------- | ------------------------------------------------------------- |
| `data/orthography/` | The convention and the variant table                          |
| `data/lexicon/`     | The pronunciation dictionary                                  |
| `core/`             | The library: `normalize()`, `segment()`, `g2p()`              |
| `annotator/`        | The annotator web page, built into one file, `annotator.html` |
| `extension/`        | The Chrome extension                                          |
| `scripts/`          | Data checks, the build, and the contribution importer         |
| `docs/`             | Decisions, status, the data format and the contribution guide |

[docs/DECISIONS.md](docs/DECISIONS.md) explains why the project is built the way it is, and
[docs/DATA-FORMAT.md](docs/DATA-FORMAT.md) describes every file format.

## Get involved

If you speak Lhasa Tibetan, checking pronunciations helps most. If you teach or learn Tibetan,
trying the extension and telling us what is confusing helps too. If you work on Tibetan language
technology, we would value your criticism of the rules and the data format. Open an
[issue](https://github.com/tsheg-lab/colloquial-tibetan/issues) or read the [contribution guide](docs/CONTRIBUTING.md).
