# TubeSift privacy policy

_Effective date: not yet set (to be set on publication). Applies to TubeSift version 1.0.0._

TubeSift is a Chrome extension published by Dilip. It sorts and filters the YouTube search results already shown in your browser. This policy explains exactly what it accesses and stores. In short: **TubeSift processes everything locally, stores only your preferences on your device, and sends nothing anywhere.**

## What TubeSift accesses

- **YouTube pages at `https://www.youtube.com/*`.** TubeSift's script runs on YouTube pages but only does anything on search results pages (`/results?search_query=…`). There it reads the visible text and attributes of the result cards already loaded: video link, title, channel, view count, upload date, duration, and whether a result is a Short, live, upcoming, a playlist or sponsored.
- **Your TubeSift preferences** in Chrome's extension storage.

It does not access other websites, your browsing history, cookies, passwords, YouTube account details, watch history or anything outside the search results.

## Why it needs access to YouTube pages

To sort and filter results, TubeSift must read the result cards on the page and change how they are displayed (their visual order, and whether a card is hidden). YouTube navigates between pages without full page loads, so the script is present on every `www.youtube.com` page in order to notice when you arrive at search results. It stays inactive elsewhere.

## What is stored

Only your settings, in `chrome.storage.local` on your device:

- whether TubeSift is enabled;
- default sort order;
- whether to remember last-used filters, and those filters if you turn this on (off by default);
- whether to re-sort automatically when more results load;
- appearance (System, Light or Dark);
- whether you have dismissed the first-use note.

TubeSift does **not** store search queries, search history, results, video data, or any identifier for you.

The metadata TubeSift reads from the page is kept only in the tab's memory while you are on that search page and is discarded when you leave it.

## What is not collected

TubeSift collects no personal or sensitive information. It has no accounts, analytics, telemetry, crash reporting, advertising or tracking of any kind.

## Is anything transmitted?

No. TubeSift makes no network requests: no `fetch`, XHR, WebSockets or beacons, and it loads no remote code. Your preferences are kept in local storage (`chrome.storage.local`), which Chrome does not sync between devices. Nothing is sold or shared with anyone. A lint rule rejects network APIs in TubeSift's source code, and a check on every build confirms that the manifest requests only the permissions below and that the code loads no remote scripts.

## Permissions

| Permission                                    | Why                                                                                    |
| --------------------------------------------- | -------------------------------------------------------------------------------------- |
| `storage`                                     | To save your preferences on your device.                                               |
| Content script on `https://www.youtube.com/*` | To read and visually rearrange the search results you are viewing, as described above. |

## How to remove stored preferences

- **Reset settings** in the TubeSift popup restores the defaults (it only keeps the first-use note dismissed).
- **Removing the extension** (`chrome://extensions` → TubeSift → Remove) deletes all of its stored data.

## Changes to this policy

Any change will be published with a new effective date before it takes effect in a new version of the extension.

## Contact

**Release prerequisite: publisher contact details have not been provided yet.** A contact email or support page must be added here before this policy is published.

TubeSift is an independent product and is not affiliated with, endorsed by, or sponsored by YouTube or Google. YouTube is a trademark of Google LLC.
