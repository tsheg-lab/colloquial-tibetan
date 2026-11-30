# colloquial-tibetan

Open tools and open data for **Lhasa colloquial Tibetan** (ལྷ་སའི་ཁ་སྐད།).

Spoken Lhasa Tibetan is written in many inconsistent ways, and its pronunciation is far from
its spelling. This project builds three things on a shared core library:

1. **A colloquial orthography convention** — a written spelling convention for Lhasa colloquial
   words, a variant → standard mapping table, and a `normalize()` function.
2. **A pronunciation annotator** — a static web app. A rule-based G2P proposes a Lhasa
   pronunciation; a native speaker marks it right or wrong and corrects it. The result is an
   open pronunciation lexicon.
3. **A Chrome extension** — select or hover Tibetan text on any web page to see its normalized
   spelling, pronunciation and (where openly licensed data exists) meaning. Works fully offline.

> **Status:** early. All data is machine-assisted and awaiting native-speaker review unless a row
> says `native-verified`. The maintainers are not claiming linguistic authority. See
> [docs/STATUS.md](docs/STATUS.md).

## Repository layout

```
data/orthography/   convention doc + variant→standard table   (CC BY-SA 4.0)
data/lexicon/       pronunciation lexicon                      (CC BY-SA 4.0)
data/sources.tsv    registry of every data source and its license
core/               TypeScript library: normalize(), segment(), g2p()   (MIT)
annotator/          static web app (Vite)                      (MIT)
extension/          Chrome Manifest V3 extension               (MIT)
scripts/            data build / validation / import scripts   (MIT)
docs/               decisions, status, contributing, data format (CC BY-SA 4.0)
```

## Licenses

- **Code** (`core/`, `annotator/`, `extension/`, `scripts/`, root config): [MIT](LICENSE).
- **Data** (`data/`) and **docs** (`docs/`): [CC BY-SA 4.0](data/LICENSE).
- **Compiled data inside code folders** (`core/src/generated/*.json`, and the data bundled into
  the annotator and extension builds) is a copy of `data/` and stays under CC BY-SA 4.0. If you
  redistribute those builds, keep the attribution and share-alike terms for the data.

Each top-level folder has its own `LICENSE` file. The split lets anyone reuse the code freely,
while improvements to the shared lexicon and convention stay open (share-alike). Only openly
licensed material may enter `data/`; every row cites its source and license in
[`data/sources.tsv`](data/sources.tsv).

## Development

Requires Node 20+ and pnpm 10.

```bash
pnpm install
```

```bash
pnpm build
```

```bash
pnpm test
```

```bash
pnpm lint
```

## Review pronunciations

The annotator is a single HTML file that works offline, with nothing to install. Download
[`annotator/annotator.html`](annotator/annotator.html) from this repository (on GitHub, open the file
and use the "Download raw file" button), then double-click it to open it in a browser. Review the
proposed pronunciations, tick the CC BY-SA 4.0 consent line and export your annotations (see
[annotator/README.md](annotator/README.md)). Send the file via the "Lexicon contribution" issue form
or a pull request to `data/contributions/`. Maintainers merge it with:

```bash
pnpm lexicon:import data/contributions/<file>.json
```

## Try the extension

Build it (`pnpm build`), open `chrome://extensions`, switch on Developer mode, choose **Load
unpacked** and pick `extension/dist`. Select Tibetan text on any page, or hold Alt and point at a
word. It works offline and collects nothing. Details, privacy and Web Store notes (not published):
[extension/README.md](extension/README.md).

## Using the core library

```ts
import { normalize } from "@colloquial-tibetan/core/default";

normalize("ཁོ་ཡོ་རེ།"); // → "ཁོ་ཡོད་རེད།" (spelling variant replaced, using data/orthography)
```

## Contributing

See [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md). Native speakers of Lhasa Tibetan are the most
valuable contributors: reviewing pronunciations in the annotator is the main way to help.
