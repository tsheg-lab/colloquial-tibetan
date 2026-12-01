# Privacy policy: Colloquial Tibetan extension

_Draft for the project owner; not yet published anywhere._

**The extension collects no data.** It does not collect, store, transmit, sell or share personal
information, browsing history, page content, selected text, or usage statistics.

## What it can access, and what it does

To work on any website, the extension runs a content script on all web addresses (`<all_urls>`).
In Chrome's permission model that is **access to the content of every page you visit**, and Chrome
shows it as "Read and change all your data on all websites". The script runs inside the page, so
it _could_ read it. This is what it actually does:

- It **does not read, scan, store or send page content.** It does not look at the page text at
  all until you act. It does not scan pages, collect links, read forms, cookies, history or
  anything else, and it ignores text boxes and editable fields.
- The only page text it touches is **the text you select, or the word you point at while holding
  the hover key**. For a selection that is exactly the selected text. For hover it reads a small
  window of the page around the pointer so that it can find the word you point at, also when markup
  splits it (`<b>ཡོ</b>་རེ`): up to 512 characters on each side of the pointer in the text node under
  it, plus (only where that reaches the edge of the node) up to 256 characters in total on each side
  from the neighbouring inline text nodes of the same line. It looks for the word in that window
  and shows only that word. That text is analysed **on your
  device**, by code and data bundled inside the extension, and the result is shown in a popover on
  the page.
- That text is **not saved, logged or sent anywhere**. It lives in the page's memory only while the
  popover is shown, and is gone when the popover closes or the page is closed.
- The extension makes **no network requests** of any kind: the code contains no network calls
  (the build fails if it does), it loads no remote code, fonts, images, analytics or advertising,
  and it works with the network switched off. The one exception is not a request by the extension:
  the optional "Dharma Treasure" link, below, which your own click follows.
- It has no background page or service worker and does not run when you are not on a page.

You can limit where it runs in Chrome: `chrome://extensions`, the extension's Details, **Site
access**: "On click" or "On specific sites".

## What it stores

Only your five settings, using the browser's `chrome.storage.sync` (if you are signed in to Chrome
with sync on, Chrome may copy them between your devices). Only if `sync` is not available (it throws
an error) does the extension use `chrome.storage.local` instead, which stays on this device. The
five settings are:

- whether the extension is enabled,
- whether hover mode is on,
- which key hover needs (Alt, Shift, Ctrl or none),
- the meaning language (automatic, English or Chinese), which also sets the interface language,
- whether the "Dharma Treasure" link is shown.

No identifier, no text and no page address is stored. The popover's "word copied" action puts the
word you clicked on the clipboard and keeps nothing.

## The Dharma Treasure link

The popover shows, under each word, a link "Dharma Treasure ↗" to the external website
https://dict.dharma-treasure.org/ (you can switch it off in the popup).

- Dharma Treasure is an external website. This project **does not copy or show its content** and is
  **not affiliated** with it. The extension never fetches, stores or displays anything from it.
- The link is a plain link that opens in a new tab with `rel="noopener noreferrer"` (the site does not
  learn which page you came from). **The word is sent to that website only when you click the link**,
  as part of the address that opens. Until you click, nothing is sent. The extension does not know
  what the site does with it: see that website's own terms and privacy policy.
- Clicking also copies the word to your clipboard on your device (if the browser allows it).
- The extension needs no extra permission for this and keeps only the `storage` permission.

## Permissions

- `storage`: for the five settings above.
- Content script on all web addresses (`<all_urls>`): host access, needed because Tibetan text can
  be on any site; used only for your own selection or hover, as described above.

## Data licences

The spelling table and pronunciation data bundled in the extension are drafts, licensed
CC BY-SA 4.0, and have not been verified by native speakers. Code is MIT. Source:
https://github.com/tsheg-lab/colloquial-tibetan

## Changes and contact

Changes to this policy will be committed to the repository. Questions and reports: open an issue at
https://github.com/tsheg-lab/colloquial-tibetan/issues.
