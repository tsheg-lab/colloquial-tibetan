# Colloquial Tibetan: Chrome extension

Select or hover Tibetan text on a web page and see:

- the **normalized spelling** (colloquial variants mapped to the standard spelling, with the review
  status of each change),
- the **Lhasa pronunciation** of each word (THL transcription, high/low tones),
- the **meaning**, in English or Chinese (your choice), but only where openly licensed data in this
  repository has one. Today all of them, English and Chinese, are AI-drafted and unreviewed, labelled "draft gloss
  (unreviewed)". Otherwise the extension says "No open dictionary entry yet". It never makes up a
  meaning,
- a small **"Dharma Treasure ↗"** link per word that opens that external website in a new tab (see
  [Dharma Treasure](#dharma-treasure-an-external-link)).

![The popover on a sample page](../docs/images/extension.png)

_(A made-up sample page; the screenshot test injects the open-licensed Noto Serif Tibetan font,
SIL OFL 1.1, into that page only. The extension itself ships no font: on your machine Chrome uses
"Noto Serif Tibetan", "Jomolhari", "Microsoft Himalaya" or "Kailasa" if one is installed.)_

> **Status: draft.** The spelling table and the pronunciations are machine-assisted and **not yet
> verified by native speakers**. Every pronunciation is labelled "machine-generated, not reviewed"
> unless its lexicon entry is `native-verified`. The maintainers are not native speakers. See
> [../docs/STATUS.md](../docs/STATUS.md).

It works **fully offline**: all data is bundled in the extension. It makes no network requests,
loads no remote code, no web fonts and no analytics. (The one link to an external website is a plain
link that only your click follows; see below.)

## Install (unpacked, from a build)

```bash
pnpm install
pnpm --filter @colloquial-tibetan/extension build
```

Then in Chrome (or any Chromium browser):

1. Open `chrome://extensions`.
2. Switch on **Developer mode** (top right).
3. Click **Load unpacked** and choose the folder `extension/dist`.
4. Optional: pin the extension in the toolbar for its settings and text box.

A page that was already open before you installed the extension needs a reload. Chrome will list
the extension as able to "Read and change all your data on all websites"; see
[Privacy and permissions](#privacy-and-permissions) for what that means here and what the extension
actually does.

## Use

- **Select**: select Tibetan text with the mouse (a drag, a double click, a triple click for a
  paragraph) or select all with Ctrl/Cmd+A. You can also _extend_ an existing selection with
  Shift+arrow keys (Chrome does not start a selection from a text cursor on ordinary pages, so
  Shift+arrows alone does nothing). A popover appears next to the visible part of the selection.
  Select all followed by copy copies only the page's text: the card is not selectable and never
  ends up on the clipboard. Up to about 200 syllables are analysed; longer selections say "Showing first N words". The card
  is always inside the window; if its content is taller than 70% of the window it scrolls inside.
- **Hover**: hold the hover key and point at a Tibetan word. The popover shows the word under the
  pointer. The hover key is **Alt** (Option on macOS) by default and can be changed in the toolbar
  popup to **Shift**, **Ctrl** or **no key** (the last can be annoying on pages with a lot of
  Tibetan). Hover can also be turned off there. Hover is also the way to look up **link text**:
  Chrome does not let a mouse drag select the text of a link (the drag starts dragging the link),
  so hold the key and point at it instead. Pointing exactly at the tsheg after a word shows that
  word (the one before the tsheg).
  - _Windows caveat (not tested):_ on Windows a lone press and release of Alt can move focus to the
    browser's menu or toolbar, and on some Linux desktops Alt+drag moves windows. If Alt gets in the
    way, choose Shift or Ctrl in the popup. We have not been able to test on Windows or ChromeOS.
  - A word that is split by inline markup, such as `<b>ཡོ</b>་རེ`, is found as one word: hover
    joins the text of neighbouring inline elements in the same line of text (up to about 256
    characters each side). It does not join across a paragraph, table cell, line break, image,
    ruby annotation or other block, so a word split by those is shown as the two fragments.
- **Dismiss**: press **Esc**, click elsewhere, or use the × button. Scrolling moves the card with
  the text and closes it only when the selected text has scrolled out of view. A right-click does
  not open it.
- **Keyboard and screen readers**: a popover opened by a keyboard selection (Ctrl/Cmd+A,
  Shift+arrows) takes focus (the card is a non-modal dialog); Tab reaches the × button (and the
  scrolling results area when there is one), and Esc or × closes it and returns focus to where it
  was. While the card has focus the arrow keys go to the card, so press Esc to continue extending
  the selection. A popover opened with the **mouse** (or by hover) never takes focus, so it cannot
  interrupt the page's own keyboard handling, text selection or copy shortcut. Either way a short
  summary ("Colloquial Tibetan: 3 words: khyerang, la, pecha. Machine-generated, not reviewed.") is
  announced through a polite live region.
- **Toolbar popup**: switch the extension on or off, set the hover behaviour and key, choose the
  meaning language and whether the Dharma Treasure link is shown, and paste or type Tibetan text to
  see the same result without a web page. The About section explains the data.
- **Meaning language (English / 中文)**: one setting, which also sets the language of the whole
  interface (popover and popup): a reader who wants Chinese meanings wants a Chinese interface, and
  one setting is simpler than two. The default, "Automatic", follows the browser's UI language
  (Chinese for `zh*`, English otherwise). The meaning is shown in the chosen language. If a word has
  a meaning only in the other language, that one is shown with a small label in the reader's
  language ("Chinese only" / "仅有英文"); with none in either language it says "No open dictionary entry yet". The honesty labels ("draft gloss
  (unreviewed)", status, source) are shown in both languages. Warnings produced by the core library
  stay in English. **The Chinese interface text is AI-drafted and has not been reviewed by a native
  speaker** (the About section says so); corrections are welcome as pull requests to
  `src/i18n.ts`. The Chinese glosses are data (`gloss_zh` in `data/`, see
  [../docs/DATA-FORMAT.md](../docs/DATA-FORMAT.md)): every bundled word has one, and like the
  English glosses they are all AI-drafted and unreviewed, labelled as such. A gloss is labelled by
  its own status and source, not by those of the pronunciation: a pronunciation a native speaker
  verified can still have a draft gloss.
- Not supported in this version: selections and hover inside text boxes and editable fields
  (ignored), and **text inside iframes** (the content script runs in the top frame only,
  `all_frames: false`; an embedded page needs to be opened on its own).
- Pages must be `http`/`https`. (To use it on `file://` pages, enable "Allow access to file URLs" for
  the extension on `chrome://extensions`.)

## Dharma Treasure: an external link

Under each word the popover has a small link, **"Dharma Treasure ↗"** (在 Dharma Treasure 词典查看 ↗ in Chinese),
to [Dharma Treasure](https://dict.dharma-treasure.org/), an online dictionary. Plainly:

- Dharma Treasure is **an external website**. Its content is not openly licensed, so this project
  **does not copy, bundle, fetch, scrape or show any of it**, and is **not affiliated** with it.
- The link is a plain `<a href target="_blank" rel="noopener noreferrer">`. Your click is the
  browser's own navigation: the extension makes no request, needs no host permission and keeps only
  the `storage` permission. **The word is sent to that website only when you click the link.**
  `noreferrer` keeps the address of the page you were reading from the site.
- Clicking also copies the word to your clipboard (a harmless extra; if the browser refuses, nothing
  happens) and shows a small "Word copied" toast. If the site's address for a word is ever not
  known, the link opens the site's home page and the toast says "paste it into the search box".
- You can switch the link off with "Show Dharma Treasure link" in the toolbar popup.
- **Where the address lives:** `src/dharma.ts`, constant `DHARMA_TREASURE_SEARCH` (one template per
  meaning language, `{word}` is replaced by the URL-encoded NFC word). It is
  `https://dict.dharma-treasure.org/entry/23/{word}/{word}` for both, taken from one example URL
  the owner sent; **what "23" means is not verified** (a dictionary id? an entry id?). To change
  it, edit the two templates there (or set one to `null` for the home-page fallback). A template
  must start with the site's origin; `scripts/check-dist.mjs` fails the build if any other web
  address appears in the bundles.

## Privacy and permissions

See [PRIVACY.md](PRIVACY.md). Short version: **the extension does not read, store or send page
content. The only page text it touches is the text you select or hover, and that is analysed on your
device and thrown away.** It has no network code at all.

But please do not read "no host permissions" into the manifest. To work on any site, the extension
injects its content script on `<all_urls>`, and **in Manifest V3 that is host access**: Chrome
treats it as permission to read and change the pages, and shows this warning when you install it:

> Read and change all your data on all websites

The script _can_ therefore see every page you open (it runs inside it); it simply _does not_ look
at anything except your selection or hover. That is a promise you can check, not only trust: the
code is open, the bundle is built by `scripts/check-dist.mjs`, which fails if the bundle contains
`fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `eval` or similar (or any web address other
than the project's repository and the Dharma Treasure link), and the e2e test runs the extension
with the network switched off and checks that no request is made, and that clicking the Dharma
Treasure link makes exactly one navigation, to that link, and nothing else. You can also limit it
in Chrome: `chrome://extensions` > Details > **Site access** > "On click" or "On specific sites".

| Permission                     | Why                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| `storage`                      | Keeps your five settings (enabled, hover on/off, hover key, meaning language, Dharma Treasure link on/off) in `chrome.storage.sync`. |
| content script on `<all_urls>` | **Host access** (Chrome warns about it). Tibetan can be on any site. The script reacts only to your selection or hover.              |

There is no background page or service worker, and none of `tabs`, `activeTab`, `scripting`,
`webRequest`, `cookies` or `history`. The popover lives in a closed Shadow DOM so the page cannot
read it and its styles cannot leak, and it is shown in the browser's top layer (`popover="manual"`,
Chrome 114 or later), so page CSS such as `transform` or `filter` on `*` or `html` cannot move it
out of the window. (While a popover is open, a page script can see that an element
called `colloquial-tibetan-popover` exists; it cannot read what is in it.) The extension uses the
default Manifest V3 content security policy.

## Performance

Measured in headless Chromium in a sandbox with `test/perf.mjs` (page-load) and the unit tests (the
rest); your machine will differ, and these are medians of several runs, to give an order of magnitude.

| What                                                                       | Measured                                                       |
| -------------------------------------------------------------------------- | -------------------------------------------------------------- |
| `content.js` on a page without Tibetan, first load (no code cache)         | about 5 to 6 ms                                                |
| the same, later loads (cached)                                             | about 1.6 to 2.1 ms                                            |
| `content.js` size                                                          | about 125 kB as Vite counts it (146 kB on disk, 33 kB gzipped) |
| hover on a 158,000-character text node                                     | 0.2 to 0.6 ms                                                  |
| first Tibetan selection or hover on a page (unpack data, build the engine) | about 14 ms, once per page                                     |
| later lookups: 12 syllables / 200 syllables (the maximum)                  | 0.15 to 0.3 ms / 2 to 4 ms                                     |

The numbers grew slightly after the seed lexicon and the larger default dictionary were merged
(measured in review round 3).

What changed: the bundled data used to be JavaScript object literals evaluated at every page load.
It is now a few _strings_ (keys once, rows as value arrays; see `src/data.ts` and
`vite.plugins.ts`) that are `JSON.parse`d only on the first Tibetan selection or hover, and the
lookup engine was already built lazily. A content script cannot load a separate chunk on demand, so
the strings and the code still have to be compiled when the page loads: that is the remaining
3 ms or so on first load. Nothing runs per page beyond reading the settings and adding a few
**passive** listeners (`mouseup`, `keydown`, `keyup`, and `mousemove` only while hover is on; the
popover's own `mousedown`, `scroll` and `resize` listeners only while it is open). With the
extension switched off no page listener is added at all.

To re-measure: `pnpm --filter @colloquial-tibetan/extension build`, then
`node extension/test/perf.mjs` (needs Playwright, see below; `--dist <folder>` measures another
build).

## Develop

```bash
pnpm --filter @colloquial-tibetan/extension typecheck
pnpm --filter @colloquial-tibetan/extension test      # vitest: lookup, hover, placement, data, settings, i18n, Dharma Treasure link, manifest
pnpm --filter @colloquial-tibetan/extension build     # -> extension/dist (checked by scripts/check-dist.mjs)
pnpm --filter @colloquial-tibetan/extension package   # -> extension/colloquial-tibetan-extension.zip (local file only)
```

Layout:

```
public/manifest.json   Manifest V3 (copied to dist/)
public/icons/          16/32/48/128 px icons (original art; regenerate with `pnpm --filter ... icons`)
src/data.ts            the bundled data as packed JSON strings, unpacked on first use
src/lookup.ts          pure logic: string -> normalized spelling, per-word THL/tones, honest gloss
src/hover.ts           pure logic: word under a caret offset (a window of the node, text across nodes)
src/textrun.ts         DOM: gathers the neighbouring inline text nodes for hover
src/anchor.ts          pure logic: which visible rect of a selection to point at
src/settings.ts        settings in chrome.storage (sync, falling back to local, then defaults)
src/i18n.ts            English and Simplified Chinese texts (typed catalog; Chinese is AI-drafted)
src/dharma.ts          the Dharma Treasure link: URL template constant and builder (no fetch)
src/render.ts          DOM rendering of a result (shared by the popover and the popup)
src/popover.ts         closed-shadow-root popover: placement, focus, live region
src/content.ts         content script entry (bundled as one classic IIFE: dist/content.js)
src/popup.ts, popup.html   toolbar popup
vite.plugins.ts        packs the data JSON into strings (see "Performance")
scripts/               check-dist, package (zip), make-icons
test/                  vitest unit tests, the Playwright e2e (e2e.mjs) and the load-cost measurement (perf.mjs)
```

Two Vite builds produce `dist/`: the popup (a normal page) and the content script (a single IIFE,
because content scripts cannot be ES modules). `scripts/check-dist.mjs` runs after the build and
fails if the manifest asks for more than agreed, a bundle contains `fetch`, `XMLHttpRequest`,
`WebSocket`, `eval` or similar, or the content script is not a classic script. Sizes are printed in
kB = 1000 bytes with two decimals, as Vite does. Vite counts characters, not bytes, so for
`content.js` (Tibetan data is 3 bytes per character in UTF-8) the check prints both numbers.

The data comes from `@colloquial-tibetan/core` (generated from `data/`). Rebuild the extension after
changing the data.

## End-to-end test

`test/e2e.mjs` loads `dist/` in Chromium with Playwright, serves the pages in `test/fixtures/`
locally, switches the browser **offline**, and checks selection, hover, dismissing, form-field
exclusion, popover placement (triple-click on a long paragraph, Ctrl+A at the top, middle and bottom
of a long page, selections at every edge and corner of the viewport: the card must be completely
inside the viewport), keyboard focus and announcements, hover over split markup and over a
158,000-character text node, the toolbar popup, all hover-key settings, the meaning language (English and Chinese), and the
Dharma Treasure link (its address, `target` and `rel`; one click opens one tab and makes one request,
answered by a stub so the real site is never contacted). Because the popover is in
a closed shadow root, the test reads it through the Chrome DevTools Protocol, so it tests the
production build, not a special test build. It also tries a real Tibetan page
(`https://bo.wikipedia.org/wiki/ལྷ་ས`) and, if it loads, repeats the selection test on it offline;
if the network blocks it, it says so and skips.

Playwright is not a dependency of this repository. Install it once (any location):

```bash
npm i -g playwright && npx playwright install chromium
# if `require('playwright')` is not found from the repo, set NODE_PATH to its node_modules folder
```

Then:

```bash
pnpm --filter @colloquial-tibetan/extension build
pnpm --filter @colloquial-tibetan/extension e2e                  # headless (--headless=new)
node extension/test/e2e.mjs --headed                             # visible browser
xvfb-run -a node extension/test/e2e.mjs --headed                 # headed on a server without display
node extension/test/e2e.mjs --no-real                            # skip the real-page attempt
```

The run takes a retina screenshot (a made-up page, `test/fixtures/screenshot.html`) to a temporary
folder and prints its path; it does **not** touch the repository. To refresh the README image, give
it a Tibetan font file (Noto Serif Tibetan, OFL 1.1, for example `noto-serif-tibetan-tibetan-400-normal.woff2`
from the `@fontsource/noto-serif-tibetan` npm package). The font is injected into the test page only,
as a page-level `@font-face`; the popover, being in the same document, uses it too:

```bash
node extension/test/e2e.mjs --no-real --font /path/to/noto-serif-tibetan-tibetan-400-normal.woff2 --update-screenshot
```

Chromium's new headless mode loads extensions, so no display server is needed. In CI the e2e is an
optional job (`extension-e2e` in `.github/workflows/ci.yml`, allowed to fail) and is not part of the
required checks.

## Chrome Web Store

**Not published.** Publishing is the project owner's decision and needs a developer account. Drafts
for that day are in [STORE-LISTING.md](STORE-LISTING.md) (including the host-permission
justification and a possible narrower design) and [PRIVACY.md](PRIVACY.md). Before submitting, the
owner should read the "Before publishing" list in STORE-LISTING.md.

## License

Code: MIT ([LICENSE](LICENSE)). The bundled data is CC BY-SA 4.0 (see
[../data/LICENSE](../data/LICENSE)); the popover footer and the About text say so. The screenshot
was rendered with Noto Serif Tibetan (SIL OFL 1.1); the font is not part of the extension.
