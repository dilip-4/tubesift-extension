# TubeSift

**Less noise. Better videos.**

TubeSift is a free Chrome extension that sorts and filters the YouTube search results already loaded on the page. Everything happens in your browser. It makes no network requests, has no account and collects nothing.

> TubeSift is an independent product and is not affiliated with, endorsed by, or sponsored by YouTube or Google.

Publisher: Dilip · Version 1.0.0 · Status: **not yet published** (see [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md)).

## Important: it sorts only what is loaded

YouTube loads search results about 20 at a time and adds more as you scroll. TubeSift works **only with the results YouTube has already loaded on the page**. It never searches YouTube, never requests more results and never scrolls for you.

To include more videos, scroll down until YouTube loads them, then choose **Reapply sorting** (or turn on auto-reapply in the popup). The toolbar always says how many videos it is working with, for example "20 videos loaded so far · Scroll to load more".

## Features

- **Seven orders:** YouTube order, Most viewed, Least viewed, Newest, Oldest, Shortest and Longest. Sorting is stable, and videos with an unknown value go last in both directions.
- **Filters:** minimum and maximum views (`10000`, `10,000`, `10K`, `1.5M`), minimum and maximum duration in minutes, Hide Shorts, hide live streams, hide upcoming streams, and a switch for whether videos with unknown views or duration are included. Filters combine with AND, and invalid input is never applied.
- **Restore at any time:** Reset, Pause/Resume, and the popup's Enable switch put YouTube's original page back exactly.
- **New results:** when YouTube loads more while you are sorted, TubeSift says how many are new and offers Reapply sorting. They are not re-sorted under you unless you turn on auto-reapply.
- **Safe with the page:** sponsored results, playlists, Mixes, channels and other shelves are never moved or changed. Sorted videos only swap among the slots videos already held.
- **Preferences:** default sort, remember last-used filters (off by default), auto-reapply (off by default) and appearance (System, Light, Dark). Stored only on your device.
- **Accessible:** native controls with labels, full keyboard use, visible focus, status announcements, WCAG AA colours, and support for reduced motion and narrow windows.

## Screenshots

None yet. The screenshot plan is in [docs/STORE_LISTING.md](docs/STORE_LISTING.md#suggested-screenshot-plan).

## Privacy in short

- Permission: `storage` only, plus a content script on `https://www.youtube.com/*`. No background worker.
- No network requests, analytics, telemetry, ads or remote code.
- Stored on your device: your preferences only. No search queries, history or results.

Details: [docs/PRIVACY.md](docs/PRIVACY.md).

## Technology

WXT 0.21 (Manifest V3), React 19, strict TypeScript 6, Vitest (unit, jsdom integration, performance), Playwright with axe-core, ESLint 10 and Prettier. Runtime dependencies are only `react` and `react-dom`.

## Prerequisites

- Node.js 22 or later (CI uses Node 24) and npm.
- Desktop Chrome **138 or later** (TubeSift needs CSS `sibling-index()`).

## Install and develop

```sh
npm ci            # install exact dependencies (runs `wxt prepare`)
npm run dev       # development build with hot reload; opens a Chromium with TubeSift loaded
```

| Purpose                                                 | Command                                                                       |
| ------------------------------------------------------- | ----------------------------------------------------------------------------- |
| Lint / format check / format / types                    | `npm run lint`, `npm run format:check`, `npm run format`, `npm run typecheck` |
| Unit tests (node)                                       | `npm run test:unit`                                                           |
| Integration tests (jsdom)                               | `npm run test:integration`                                                    |
| All Vitest projects                                     | `npm test`                                                                    |
| Coverage (core ≥ 90% branches enforced)                 | `npm run coverage`                                                            |
| Browser tests against served fixtures                   | `npm run test:e2e`                                                            |
| Production build → `.output/chrome-mv3`                 | `npm run build`                                                               |
| Manifest and permission audit (after a build)           | `npm run verify:manifest`                                                     |
| Package → `.output/tubesift-extension-1.0.0-chrome.zip` | `npm run zip`                                                                 |
| Everything CI runs except e2e                           | `npm run check`                                                               |
| Regenerate PNG icons from SVG                           | `npm run icons`                                                               |

The e2e tests never contact YouTube: Playwright serves saved fixture pages for `https://www.youtube.com/**` and aborts every other host.

## Install the unpacked extension in Chrome

1. Run `npm run build`.
2. Open `chrome://extensions` and turn on **Developer mode** (top right).
3. Choose **Load unpacked** and select the **`.output/chrome-mv3`** folder (not `.output` itself).
4. Open YouTube, search for something, and the TubeSift toolbar appears under YouTube's search filters.

After rebuilding, click the reload icon on TubeSift's card in `chrome://extensions`, then refresh the YouTube tab.

## Troubleshooting

| Symptom                                                                         | What to do                                                                                                                                                                                        |
| ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Manifest file is missing or unreadable" when loading                           | Select `.output/chrome-mv3`, not `.output`.                                                                                                                                                       |
| No toolbar                                                                      | TubeSift only appears on search results (`/results?search_query=…`). Check that it is enabled in the popup, and reload the tab after installing or updating.                                      |
| Only a few videos counted                                                       | Only loaded results count. Mixes, playlists, channels, sponsored results and shelves are left unsorted, and the counter says how many Mixes and playlists it skipped. Scroll to load more videos. |
| Newly loaded videos are not in sorted order                                     | Choose **Reapply sorting**, or turn on auto-reapply in the popup.                                                                                                                                 |
| "unavailable view counts" or "only read when YouTube is set to English" notices | View counts and upload dates are read in English only. Set YouTube's language to English for full sorting; duration sorting works in any language.                                                |
| "TubeSift couldn't read the current search results"                             | YouTube may have changed its page. Your original results are untouched. Choose **Try again**; if it persists, the selectors in `src/youtube/selectors.ts` need updating.                          |
| Local `npm run test:e2e` fails with `spawn UNKNOWN` on Windows                  | Security software may be blocking Playwright's Chromium. CI on Ubuntu runs these tests.                                                                                                           |

## Known limitations

Sorting is limited to loaded results; view counts and dates are often approximate; only English metadata is understood; YouTube may change its page at any time. Full list: [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md).

## Project structure

```
src/
  entrypoints/        WXT entry points: the YouTube content script and the popup
  ui/                 React toolbar (shadow root), filter panel, popup, shared formatting
  application/        Search lifecycle, search session, page controller (no React, no selectors)
  youtube/            The only code that knows YouTube's DOM: selectors, classification,
                      extraction, registry, observer, renderer, navigation
  storage/            Validated chrome.storage.local access
  core/               Pure TypeScript: normalisation, sorting, filtering, validation, settings schema
  branding/           Product name, store copy and design tokens (single source)
tests/                unit, integration (jsdom), performance, e2e (Playwright) and DOM fixtures
scripts/              Manifest audit and icon generation
assets/brand/         Source SVG artwork
docs/                 Architecture, privacy, limitations, store listing, release checklist,
                      feasibility research and implementation status
```

## Documentation

- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md): how TubeSift is built and why.
- [docs/PRIVACY.md](docs/PRIVACY.md): privacy policy.
- [docs/KNOWN_LIMITATIONS.md](docs/KNOWN_LIMITATIONS.md): limitations and open risks.
- [docs/STORE_LISTING.md](docs/STORE_LISTING.md): Chrome Web Store listing draft.
- [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md): release readiness and blockers.
- [docs/LIVE_ACCEPTANCE.md](docs/LIVE_ACCEPTANCE.md): manual live test checklist.
- [docs/FEASIBILITY.md](docs/FEASIBILITY.md) and [docs/IMPLEMENTATION_STATUS.md](docs/IMPLEMENTATION_STATUS.md): research and progress record.

## Licence

No licence has been chosen yet. Until one is added, all rights are reserved by the publisher.
