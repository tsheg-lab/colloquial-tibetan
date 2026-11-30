# Colloquial Tibetan: Chrome extension

Select or hover Tibetan text on any web page and see:

- the **normalized spelling** (colloquial variants mapped to the standard spelling, with the review
  status of each change),
- the **Lhasa pronunciation** of each word (THL transcription, high/low tones),
- the **meaning**, but only where openly licensed data in this repository has one. Today that is
  the project's own draft glosses, labelled "draft gloss (unreviewed)". Otherwise the extension says
  "No open dictionary entry yet". It never makes up a meaning.

![The popover on a sample page](../docs/images/extension.png)

_(The screenshot was made in a sandbox without a Tibetan font, so the Tibetan glyphs are a small
fallback bitmap font. Chrome on your machine uses "Noto Serif Tibetan", "Jomolhari", "Microsoft
Himalaya" or "Kailasa" if installed.)_

> **Status: draft.** The spelling table and the pronunciations are machine-assisted and **not yet
> verified by native speakers**. Every pronunciation is labelled "machine-generated, not reviewed"
> unless its lexicon entry is `native-verified`. The maintainers are not native speakers. See
> [../docs/STATUS.md](../docs/STATUS.md).

It works **fully offline**: all data is bundled in the extension. It makes no network requests,
loads no remote code, no web fonts and no analytics.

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

A page that was already open before you installed the extension needs a reload.

## Use

- **Select**: select Tibetan text with the mouse, or with Shift+arrows or Ctrl/Cmd+A. A popover
  appears next to the selection. Up to about 200 syllables are analysed; longer selections say
  "Showing first N words".
- **Hover**: hold **Alt** (Option on macOS) and point at a Tibetan word. The popover shows the word
  under the pointer. In the toolbar popup you can turn hover off, or change it to "no key needed"
  (this can be annoying on pages with a lot of Tibetan).
- **Dismiss**: press **Esc**, click elsewhere, scroll, or use the × button.
- **Toolbar popup**: switch the extension on or off, set the hover behaviour, and paste or type
  Tibetan text to see the same result without a web page. The About section explains the data.
- Selections and hover inside text boxes and editable fields are ignored in this version.
- Pages must be `http`/`https`. (To use it on `file://` pages, enable "Allow access to file URLs" for
  the extension on `chrome://extensions`.)

## Privacy and permissions

See [PRIVACY.md](PRIVACY.md). In short: no data is collected, sent or shared. The extension asks for
exactly one permission:

| Permission                                       | Why                                                                                                        |
| ------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `storage`                                        | Keeps your three settings (enabled, hover on/off, hover key) in `chrome.storage.sync`.                     |
| content script on `<all_urls>` (not a host perm) | Tibetan can be on any site. The script only reacts to your selection or Alt-hover; it does not read pages. |

There are no host permissions, no background page, no `tabs`, `activeTab`, `scripting` or
`webRequest`. The popover lives in a closed Shadow DOM so the page cannot read it and its styles
cannot leak. The extension uses the default Manifest V3 content security policy.

## Develop

```bash
pnpm --filter @colloquial-tibetan/extension typecheck
pnpm --filter @colloquial-tibetan/extension test      # vitest: lookup, hover, settings, manifest
pnpm --filter @colloquial-tibetan/extension build     # -> extension/dist (checked by scripts/check-dist.mjs)
pnpm --filter @colloquial-tibetan/extension package   # -> extension/colloquial-tibetan-extension.zip (local file only)
```

Layout:

```
public/manifest.json   Manifest V3 (copied to dist/)
public/icons/          16/32/48/128 px icons (original art; regenerate with `pnpm --filter ... icons`)
src/lookup.ts          pure logic: string -> normalized spelling, per-word THL/tones, honest gloss
src/hover.ts           pure logic: word under a caret offset in a text node
src/settings.ts        settings in chrome.storage (sync, falling back to local, then defaults)
src/render.ts          DOM rendering of a result (shared by the popover and the popup)
src/popover.ts         closed-shadow-root popover
src/content.ts         content script entry (bundled as one classic IIFE: dist/content.js)
src/popup.ts, popup.html   toolbar popup
scripts/               check-dist, package (zip), make-icons
test/                  vitest unit tests and the Playwright e2e (test/e2e.mjs)
```

Two Vite builds produce `dist/`: the popup (a normal page) and the content script (a single IIFE,
because content scripts cannot be ES modules). `scripts/check-dist.mjs` runs after the build and
fails if the manifest asks for more than agreed, a bundle contains `fetch`, `XMLHttpRequest`,
`WebSocket`, `eval` or similar, or the content script is not a classic script.

The data comes from `@colloquial-tibetan/core` (generated from `data/`). Rebuild the extension after
changing the data.

## End-to-end test

`test/e2e.mjs` loads `dist/` in Chromium with Playwright, serves
`test/fixtures/sample-page.html` locally, switches the browser **offline**, and checks selection,
Alt-hover, dismissing, form-field exclusion, the toolbar popup and settings. Because the popover is
in a closed shadow root, the test reads it through the Chrome DevTools Protocol, so it tests the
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

The run saves a retina screenshot to `docs/images/extension.png`. Chromium's new headless mode loads
extensions, so no display server is needed. In CI the e2e is an optional job (`extension-e2e` in
`.github/workflows/ci.yml`, allowed to fail) and is not part of the required checks.

## Chrome Web Store

**Not published.** Publishing is the project owner's decision and needs a developer account. Drafts
for that day are in [STORE-LISTING.md](STORE-LISTING.md) and [PRIVACY.md](PRIVACY.md). Before
submitting, the owner should read the "Before publishing" list in STORE-LISTING.md.

## License

Code: MIT ([LICENSE](LICENSE)). The bundled data is CC BY-SA 4.0 (see
[../data/LICENSE](../data/LICENSE)); the popover footer and the About text say so.
