# Chrome Web Store listing (draft, NOT submitted)

Nothing here has been published. Creating the developer account, paying the registration fee,
uploading and publishing are the project owner's decisions.

## Name

Colloquial Tibetan

## Short description (max 132 characters)

Select or hover Tibetan text to see normalized spelling and Lhasa pronunciation. Draft data. Works offline.

## Detailed description

Colloquial Tibetan helps learners read Lhasa colloquial Tibetan on the web.

Select Tibetan text on any page (or hold a key, Alt by default, and point at a word) and a small popover shows:

- the normalized spelling, with the colloquial variants it changed and the review status of each change;
- the Lhasa pronunciation of each word in THL transcription, with high/low tones;
- a meaning in English or Chinese (your choice), only where openly licensed data exists. Where there is none, it says so. It never invents one;
- a small link to the external website Dharma Treasure, which you can switch off.

Honest about its data: this is an early draft. The spelling table and pronunciations are machine-assisted
and not yet verified by native speakers, and every result is labelled that way. The maintainers are not
native speakers. Native speakers are very welcome to review the data in the open annotation tool.

Private and offline: everything runs on your device from data bundled in the extension. No accounts,
no tracking, no network requests by the extension, no remote code. The extension does not read or send page content;
the only text it looks at is the text you select or point at, and that stays on your device and is
never stored. Because it has to work on any site, Chrome will show the warning "Read and change all
your data on all websites"; you can limit it under the extension's "Site access" settings.

About the Dharma Treasure link: Dharma Treasure (https://dict.dharma-treasure.org/) is an external
website. This extension does not copy or show its content and is not affiliated with it. The link
sends the word to that website only when you click it.

The Chinese interface text and the Chinese meanings are AI-drafted and have not been reviewed by a native speaker.

Open source (MIT code, CC BY-SA 4.0 data): https://github.com/tsheg-lab/colloquial-tibetan

## Category

Education (or "Accessibility"/"Productivity"; owner's choice)

## Language

English and Simplified Chinese (the Chinese interface and meanings are AI-drafted, not yet reviewed by a native speaker).

## Single purpose (required)

Show the normalized spelling, Lhasa pronunciation and (if openly licensed) meaning of Tibetan text that
the user selects or hovers on a web page.

## Permission justifications (required)

- **storage**: saves five user settings (enabled, hover on/off, hover key, meaning language, show the Dharma Treasure link).
- **Host access: content script on all URLs (`<all_urls>`)**. In Manifest V3 a content script that
  matches `<all_urls>` is host access: it can read and change every page, and Chrome shows "Read and
  change all your data on all websites". Do not describe it to reviewers as "no host permissions".

  Justification paragraph (paste into the host-permission field):

  > The extension's single purpose is to show the spelling, pronunciation and meaning of Tibetan
  > text on web pages. Tibetan text appears on any website (news, Wikipedia, social media, learning
  > sites), so the content script has to be present on all pages.
  > The script does not read, collect, store or transmit page content. It does nothing until the
  > user selects text or holds the hover key over a word; it then analyses only that selected or
  > hovered text, locally in the page, with data bundled in the extension, and shows the result in
  > a popover. The text is never stored or sent: the extension contains no network code (this is
  > enforced by the build), has no background page, and works offline. The only stored data is
  > five user settings in chrome.storage. Users can restrict the extension to specific sites with
  > Chrome's "Site access" setting.

## The external link (for the reviewer and the owner)

The popover contains a plain `<a href="https://dict.dharma-treasure.org/..." target="_blank"
rel="noopener noreferrer">` per word, with the label "Dharma Treasure ↗" (in Chinese "在 Dharma Treasure 词典查看 ↗"). It is a
link, not a request: the extension never fetches, bundles or shows anything from that website
(its content is not openly licensed), makes no network call, needs no host permission and keeps only
the `storage` permission. The address of the site's result page for a word is a template in
`src/dharma.ts`; the format comes from one example URL the owner sent and has not been verified. The card states next to the
link that it is an external website, that the project does not copy or show its content, is not
affiliated with it, and that the word is sent only when the user clicks. The owner should decide
whether to keep the link before publishing (it can be switched off by the user and removed by
deleting the setting's default).

## Privacy practices tab (answers)

- Does the extension collect or use user data? **No.** Leave all data-type boxes unchecked
  (personally identifiable information, health, financial, authentication, personal communications,
  location, web history, user activity, website content). Note for the owner: the extension does
  handle website content (the selected or hovered text), but only on the device, in memory, and never
  stores or transmits it. As far as we know the dashboard's "collect" means leaving the device, but
  the wording changes: re-read the current definition before answering, and if in doubt say in the
  privacy policy (PRIVACY.md does) exactly what is touched and that it stays local.
- Certify: data is not sold to third parties; not used for purposes unrelated to the single purpose;
  not used for creditworthiness or lending.
- Remote code: **No, I am not using remote code.**
- Privacy policy URL: publish PRIVACY.md at a stable URL (for example the file on the repository's
  default branch) and enter it here.

## Assets still needed

- Icon 128x128: `public/icons/icon-128.png` (included).
- At least one screenshot, 1280x800 or 640x400. `docs/images/extension.png` is a retina crop of a
  made-up test page, taken with the open-licensed Noto Serif Tibetan font (SIL OFL 1.1) injected into
  that page only (`--font` in the e2e test), so the glyphs are proper. It is smaller than the
  required size and shows a test page, not a real site: retake it at 1280x800 (ideally on a real
  Tibetan page) before submitting.
- Optional: small promo tile 440x280.

## Before publishing (owner checklist)

1. Create the developer account and decide the publisher name/contact email (not set up by the builders).
2. Retake the screenshot at 1280x800; test on Windows, macOS and ChromeOS.
3. Ideally have a native speaker review the spelling table and the pronunciations shown by default.
4. Replace the version in `package.json` and `public/manifest.json` (they must match; a test checks it),
   run `pnpm --filter @colloquial-tibetan/extension package` and upload
   `extension/colloquial-tibetan-extension.zip`.
5. Decide whether the broad `<all_urls>` host access is acceptable (see "Owner decision" below).
6. Test hover on Windows (the Alt key may move focus to the browser menu; see the README) and decide
   the default hover key.

## Owner decision: a narrower design (not built)

The `<all_urls>` content script gives instant selection and hover on every page, and it costs the
install warning "Read and change all your data on all websites", a longer Web Store review, and
some users' trust, even though the extension does not read page content. A possible alternative is
**`activeTab` plus a context menu** (and optionally a keyboard command and the toolbar button):

- no host access at install time and no broad warning (`activeTab` only grants access to the tab
  the user explicitly invokes the extension on);
- the user selects Tibetan text, then right-clicks and chooses "Colloquial Tibetan" (or presses a
  shortcut or clicks the toolbar button); the extension injects its popover into that tab only, on
  demand (this needs a background service worker, the `contextMenus` and `scripting` permissions,
  and a bit of message passing);
- **the cost**: hover would be lost (nothing is on the page until the user acts), selection would
  need one extra step (a menu click or key press) instead of showing at once, and iframes would
  behave differently. The current bundle would mostly be reused.

Which trade-off is right (convenience, or a smaller permission footprint) is the owner's call. The
builders did not change the design because that choice changes the product.
