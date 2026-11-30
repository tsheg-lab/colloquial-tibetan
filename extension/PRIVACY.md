# Privacy policy: Colloquial Tibetan extension

_Draft for the project owner; not yet published anywhere._

**The extension collects no data.** It does not collect, store, transmit, sell or share personal
information, browsing history, page content, selected text, or usage statistics.

## What it does with your data

- When you select Tibetan text, or hold Alt and point at it, the text is analysed **on your device**
  by code and data bundled inside the extension. The result is shown in a popover.
- The selected text is not saved, logged or sent anywhere. It leaves memory when the popover is
  closed or the page is closed.
- The extension makes **no network requests** of any kind. It loads no remote code, no fonts, no
  images, no analytics and no advertising. It works with the network switched off.
- It does not read or change a page until you select text or use Alt-hover. It does not scan pages,
  and it ignores text boxes and editable fields.

## What it stores

Only your three settings, using the browser's `chrome.storage` (`sync` if you are signed in to
Chrome with sync on, so Chrome may copy them between your devices; otherwise `local`):

- whether the extension is enabled,
- whether hover mode is on,
- which key hover needs (Alt or none).

No identifier, no text and no page address is stored.

## Permissions

- `storage`: for the three settings above.
- A content script on all web addresses: Tibetan text can be on any site. The script only reacts to
  your own selection or hover; it has no host permissions and cannot read pages in the background.

## Data licences

The spelling table and pronunciation data bundled in the extension are drafts, licensed
CC BY-SA 4.0, and have not been verified by native speakers. Code is MIT. Source:
https://github.com/tsheg-lab/colloquial-tibetan

## Changes and contact

Changes to this policy will be committed to the repository. Questions and reports: open an issue at
https://github.com/tsheg-lab/colloquial-tibetan/issues.
