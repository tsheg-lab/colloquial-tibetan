# Chrome Web Store listing (draft, NOT submitted)

Nothing here has been published. Creating the developer account, paying the registration fee,
uploading and publishing are the project owner's decisions.

## Name

Colloquial Tibetan

## Short description (max 132 characters)

Select or Alt-hover Tibetan text to see normalized spelling and Lhasa pronunciation. Draft data. Works offline.

## Detailed description

Colloquial Tibetan helps learners read Lhasa colloquial Tibetan on the web.

Select Tibetan text on any page (or hold Alt and point at a word) and a small popover shows:

- the normalized spelling, with the colloquial variants it changed and the review status of each change;
- the Lhasa pronunciation of each word in THL transcription, with high/low tones;
- a meaning, only where openly licensed data exists. Where there is none, it says so. It never invents one.

Honest about its data: this is an early draft. The spelling table and pronunciations are machine-assisted
and not yet verified by native speakers, and every result is labelled that way. The maintainers are not
native speakers. Native speakers are very welcome to review the data in the open annotation tool.

Private and offline: everything runs on your device from data bundled in the extension. No accounts,
no tracking, no network requests, no remote code. Open source (MIT code, CC BY-SA 4.0 data):
https://github.com/tsheg-lab/colloquial-tibetan

## Category

Education (or "Accessibility"/"Productivity"; owner's choice)

## Language

English

## Single purpose (required)

Show the normalized spelling, Lhasa pronunciation and (if openly licensed) meaning of Tibetan text that
the user selects or hovers on a web page.

## Permission justifications (required)

- **storage**: saves three user settings (enabled, hover on/off, hover key).
- **Content script on all URLs (`<all_urls>`)**: Tibetan text can appear on any website; the script only
  reacts to the user's own text selection or Alt-hover, and runs no network code. There are no
  host permissions.

## Privacy practices tab (answers)

- Does the extension collect or use user data? **No.** Leave all data-type boxes unchecked
  (personally identifiable information, health, financial, authentication, personal communications,
  location, web history, user activity, website content).
- Certify: data is not sold to third parties; not used for purposes unrelated to the single purpose;
  not used for creditworthiness or lending.
- Remote code: **No, I am not using remote code.**
- Privacy policy URL: publish PRIVACY.md at a stable URL (for example the file on the repository's
  default branch) and enter it here.

## Assets still needed

- Icon 128x128: `public/icons/icon-128.png` (included).
- At least one screenshot, 1280x800 or 640x400. `docs/images/extension.png` is a retina crop made in
  a sandbox **without a Tibetan font**, so its glyphs are poor. Retake it on a machine with a Tibetan
  font before submitting.
- Optional: small promo tile 440x280.

## Before publishing (owner checklist)

1. Create the developer account and decide the publisher name/contact email (not set up by the builders).
2. Retake screenshots with a proper Tibetan font; test on Windows, macOS and ChromeOS.
3. Ideally have a native speaker review the spelling table and the pronunciations shown by default.
4. Replace the version in `package.json` and `public/manifest.json` (they must match; a test checks it),
   run `pnpm --filter @colloquial-tibetan/extension package` and upload
   `extension/colloquial-tibetan-extension.zip`.
5. Decide whether `<all_urls>` is acceptable to reviewers; if not, a narrower list of sites or an
   `activeTab`-based design is possible at the cost of convenience.
