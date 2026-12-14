# TubeSift — Implementation Status

_Last updated: 2026-12-14 (pre-publication review)_

## Current phase

**Phase 6 (release preparation) is COMPLETE as far as it can be done here: documentation, store listing draft, privacy policy, production package and release checklist exist. The product is NOT ready for public release; the blockers are listed in [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md#release-blockers). The full live acceptance run ([LIVE_ACCEPTANCE.md](LIVE_ACCEPTANCE.md)) is still NOT TESTED.**

Maintainer decisions approved on 2026-12-11:

- **D1:** use CSS-order rendering.
- **D2:** use a store title without "YouTube" (`brand.storeTitle`).

## Completed

### Phase 0: Research and feasibility

- [x] Environment, documentation and policy review, live DOM inspection, and rendering prototypes. See `docs/FEASIBILITY.md`.

### Phase 1: Project foundation

- [x] Initialised a local git repository on branch `main`. There is no remote, and nothing has been committed yet.
- [x] Set up WXT 0.21.5 with React 19.3, `srcDir: 'src'`, and MV3. The manifest is built from `src/branding/brand.ts`.
- [x] Turned on strict TypeScript 6.0.3, including `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`.
- [x] Configured ESLint 10 with typescript-eslint `strictTypeChecked`, the react-hooks plugin, and these guard rails:
  - No network globals.
  - No `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `dangerouslySetInnerHTML`, `document.write` or `eval`.
  - `core/` may not import React, WXT or outer layers, and may not use DOM or Chrome globals.
  - I checked that these rules fire, using a probe file that I then deleted.
- [x] Configured Prettier 3.10 and `.gitattributes` (LF line endings).
- [x] Configured Vitest 5.1 with the projects `unit` (node) and `integration` (jsdom), plus `performance` (node), added in Phase 2. The `WxtVitest` plugin is enabled, and v8 coverage requires ≥90% branch coverage for `src/core/**`.
- [x] Configured Playwright 1.66:
  - The e2e build uses a public manifest `key`, so the extension ID is stable (`iaoilgafnhgbagjgohoeknhpcimebbki`), and it outputs to `.output-e2e/`.
  - Fixtures are served for `https://www.youtube.com/**`, and every other host is aborted.
- [x] Created original branding:
  - `assets/brand/icon.svg`, `icon-small.svg` (a pixel-aligned version for 16/32 px) and `wordmark.svg`.
  - PNG icons at 16, 32, 48 and 128 px, generated with `npm run icons` (resvg).
- [x] Wrote `scripts/verify-manifest.mjs`. It checks:
  - Permissions are exactly `["storage"]` and the only match is `https://www.youtube.com/*`.
  - There is no background script, host permissions, `key`, web-accessible resources, CSP, all-frames or MAIN-world injection.
  - The package is under 1 MB, and the JS loads no remote scripts.
- [x] Added a GitHub Actions CI workflow (`.github/workflows/ci.yml`). It runs `npm ci`, lint, format check, typecheck, coverage, build, manifest audit, Playwright e2e and zip, then uploads the artifacts. It never publishes.
- [x] Wrote `CLAUDE.md` (conventions, boundaries, commands and constraints).
- [x] Added a content-script entrypoint with the activation gate: `isSupportedSearchPage`, re-evaluated on `wxt:locationchange`, and cleaned up on context invalidation.
- [x] Added a minimal popup showing the brand, version, privacy line and independence notice. The settings controls are planned for Phase 4.

### Phase 2: Core engine (`src/core`, pure TypeScript)

- [x] `types/metadata.ts`: `VideoMetadata` and `Precision`. Missing values are `null`, never `0`.
- [x] `normalization/view-count.ts` parses English view counts:
  - Plain and grouped numbers in Western style (`1,234,567`) and Indian style (`1,23,456`).
  - The suffixes K, M and B, plus lakh/lakhs/lac and crore/crores/cr.
  - The compact form without the word "views" (`3.7M`), and `No views` = 0.
  - Abbreviated values are marked approximate.
  - It rejects `447 watching`, bad digit grouping, decimal commas, other languages, negative values and overflow.
- [x] `normalization/duration.ts` parses durations:
  - Clock badges `M:SS` and `H:MM:SS`. Live/upcoming badge text and the duplicated overlay text are rejected.
  - English accessible labels ("2 hours, 48 minutes, 8 seconds"), which must list each unit at most once, largest first.
- [x] `normalization/published-date.ts` parses publication text:
  - Compact relative forms (`7y`, `6mo`, `4w`, `4d`, `14h`, `5m`, `30s ago`) and long forms ("3 weeks ago", "an hour ago", "Yesterday"). All are approximate and measured from one reference timestamp.
  - Calendar dates (`Jan 5, 2024`, `5 Jan 2024`, ISO) are exact. Impossible dates are rejected.
  - "Streamed …" and "Premiered …" text is labelled as such, and "Scheduled for" / "Premieres" / "Upcoming" is labelled scheduled, with no date.
  - Assumption: a bare `m` means minutes, because YouTube uses `mo` for months. This is documented in the code.
- [x] `normalization/locale.ts`: a `MetadataParser` interface with an English parser. Unsupported locales return unknown, except clock durations, which work in every locale.
- [x] `sorting/sort.ts`: seven modes. Sorting is stable, ties fall back to the original index, and unknown values come last in both directions. It also maps each mode to the field it sorts on (`sortDimension`).
- [x] `filtering/filter.ts`:
  - Inclusive view and duration ranges.
  - Separate Shorts, live and upcoming switches.
  - An explicit setting for videos with unknown values.
  - All conditions combine with AND, and each hidden video carries the reasons it failed.
- [x] `validation/filter-input.ts` validates the filter form:
  - Views can be typed as `10000`, `10,000`, `10k` or `1.5M`. Durations are typed in minutes, including decimals, and converted to seconds.
  - Errors appear beside the field, and an inverted range is reported on the maximum field. Nothing invalid is applied.
  - Filter values can be turned back into form text.
  - `parseFilterCriteria` validates untrusted data (such as saved filters) with no type assertions, and drops extra fields.
- [x] `settings/schema.ts`:
  - Version 1 of the stored settings, with defaults: enabled, original order, filters not remembered, auto-reapply off, appearance follows the system, onboarding not dismissed.
  - Invalid fields are replaced one at a time, so one bad value doesn't wipe the rest.
  - A step-by-step migration chain, starting from unversioned data.
  - Settings saved by a newer version are read as far as possible.
  - Unknown keys, such as a query, are never kept.

**Phase 2 decisions:**

- `sortRecords` returns a new array and leaves its input alone.
- The core engine never reads the clock itself; callers pass in the reference time.
- `lastFilters` is cleared whenever `rememberFilters` is off.

### Phase 3: YouTube integration

- `src/youtube/selectors.ts`: every YouTube selector and tag, observed live on 2026-12-11. The channel link is `ytd-channel-name a`, and the title is read from the `title` attribute of `a#video-title`.
- `src/youtube/classify.ts`: video, Shorts shelf (every link is `/shorts/`), other shelf, playlist, channel, sponsored, pooled (`[hidden]`) and unknown. Sponsored is checked first.
- `src/youtube/extract.ts`: reads text and accessibility labels only (`textContent`/attributes, never HTML).
  - A "watching" count gives unknown views.
  - "Streamed …" is not treated as live.
  - Duration comes from the single badge text node, falling back to its `aria-label`; live and upcoming videos have no duration.
  - Shorts are detected by `/shorts/` link or the `SHORTS` overlay, never by duration.
- `src/youtube/registry.ts`: one ID per occurrence (duplicates stay distinct), cached in a `WeakMap` by element with a content signature. Late data (such as a duration hydrating) keeps the ID; a re-stamped element with another link gets a new ID.
- `src/youtube/observer.ts`: one `MutationObserver` on the results list, debounced by 120 ms. Its attribute filter leaves out `style` and `data-tubesift-*`, so TubeSift's own writes never trigger it.
- `src/youtube/navigation.ts` and `wait.ts`: navigation events (see TD2) and a bounded `MutationObserver` wait for the results list.
- `src/youtube/renderer.ts`: the only module that writes to the page.
  - It writes an injected stylesheet, `data-tubesift-active` on the list, inline `order` on sorted videos only, and `data-tubesift-hidden`.
  - It backs up each element's previous inline `order` and whether it had a `style` attribute, so `clear()` restores the DOM byte for byte. `clear()` is idempotent.
- `src/application/search-session.ts`: the commands are sort, filter, clear filters, original order, reset all, reapply, pause/resume and auto-reapply, with a snapshot for subscribers.
  - Sorted videos are assigned only to slots that videos held natively, so non-video items never move.
  - Videos loaded after a sort stay in their native place and are counted as `newSinceSortCount` until reapplied, unless auto-reapply is on.
  - Active filters apply to new results immediately.
  - If rendering throws, TubeSift rolls back to the native page and reports `error`. If items exist but no video is recognisable, it reports `unreadable`.
- `src/application/lifecycle.ts`: one session per search URL visit.
  - It disposes the session synchronously when the user leaves, and cancels a pending start when navigation happens first.
  - `syncWithUrl` handles navigations that YouTube does not announce.
- The content script now wires the lifecycle with default settings (original order, no filters). It no longer marks non-search pages. On invalidation it stops and removes the stylesheet. The toolbar and stored settings come in Phase 4.

### Phase 4: Product UI

- `src/storage/settings-store.ts`: validated `chrome.storage.local` access.
  - Reads never throw; invalid fields fall back to defaults one by one.
  - Writes are validated first and report failure without losing the in-memory value.
  - Popup changes reach open tabs through `onChanged`.
  - Reset keeps the onboarding note dismissed.
- `src/application/page-controller.ts`: joins stored settings, navigation and the current session, and exposes every toolbar command.
  - The popup's Enable switch starts or stops sessions on open tabs immediately.
  - Auto-reapply changes apply to the running session.
  - The last filters are saved only if "Remember last-used filters" is on.
- **Settle window** (`SearchSessionOptions.settleMs`, 2 s in production): until the user issues a command, results YouTube stamps right after a search are folded into the default sort. Later results are reported as new. This addresses the Phase 3 finding.
- `src/ui/toolbar/`: toolbar, filter panel and mount helper.
  - Toolbar controls: brand, Sort by, Filters (with an active-count badge), Hide Shorts switch, Reset, Pause/Resume, and an About explanation.
  - Below the bar: a counter (for example "Showing 24 of 38 videos loaded so far · Scroll to load more"; the scroll hint makes clear that only the results YouTube has loaded are sorted, and "N Mixes and playlists not sorted" explains why a page full of Mix cards gives a low video count) and removable filter chips.
  - Status notices: new results with "Reapply sorting", unknown values listed last, unavailable view counts, unsupported language, all filtered out with "Clear filters", paused with "Resume", and unreadable results or missing results list with "Try again".
  - A dismissible onboarding note with the spec's wording.
  - Filter panel: views (accepts 10000, 10,000, 10K, 1.5M) and durations in minutes, validated by core. Errors appear inline, linked with `aria-describedby`; focus moves to the first invalid field, and invalid ranges are never applied. Escape closes the panel and returns focus to Filters.
  - Mounting: the toolbar goes in an open shadow root directly after `ytd-search-header-renderer`, which sits outside the results list. A stale toolbar is removed first, so it is never injected twice.
  - Keyboard events stop at the toolbar, so typing in it cannot trigger YouTube's shortcuts.
- **Toolbar CSS** is bundled as a string (`?inline`) with `cssInjectionMode: 'manual'`. WXT's shadow-root helper would load it with `fetch` and expose a stylesheet through `web_accessible_resources`; the manifest audit forbids that.
- `src/ui/popup/PopupApp.tsx`: popup settings.
  - Controls: Enable, Default sorting, Remember last-used filters, Auto-reapply (off by default, with the reason), Appearance (System, Light, Dark), and Reset settings.
  - Shows a save status and the privacy information. The "Report an issue" link stays hidden while `brand.supportUrl` is null.
- **Theming**: CSS variables are generated from `brand.ts` (`src/branding/css-variables.ts`). In the toolbar, System follows YouTube's `html[dark]` live; in the popup it follows `prefers-color-scheme`.
- **Accessibility**: native controls, labels, `aria-expanded`/`aria-controls`/`aria-pressed`, switch roles, status live regions, visible focus rings, reduced-motion handling, px units, and wrapping at narrow widths.
- **Accent colour**: the token contrast test found that brand red `#d6452f` reaches only 4.42:1 on white. A UI accent `#c73e29` (5.06:1) is now used for text and buttons. The brand red stays in the icon.
- **E2E suite rewritten** for the toolbar. The Phase 3 removal of `data-tubesift-eligible-page` would otherwise have failed CI. It adds sort, Hide Shorts, Reset, keyboard filters with validation, SPA cleanup, and axe checks of the toolbar and popup. The fixture now follows the observed structure (`#container > #header`, `#primary`).

### Phase 5: Hardening

**Stale-card race on SPA navigation (fixed).** `wxt:locationchange` polls the URL and can fire after `yt-navigate-start` but before YouTube re-stamps the new results into the same pooled list. The lifecycle would then have started a session on the previous query's cards. Now:

- URL fallbacks are ignored between `yt-navigate-start` and `yt-navigate-finish`.
- A 10 s timeout means a navigation that never finishes cannot block TubeSift forever.
- Retry and re-enabling from the popup use an explicit `restart()`, which is not blocked.

**Other fixes:**

- **Results list replaced by YouTube:** a session whose list is detached disposes itself on its next render. The page controller then starts a fresh session with the default settings, instead of keeping a dead one.
- **Session start failure:** an exception now gives the not-found state with "Try again", and is reported as a data-free warning. The page is untouched.
- **Toolbar crash:** a React error boundary pauses TubeSift, which restores YouTube's original results. It then shows a one-line note instead of a broken or vanished toolbar.
- **Extension reload:** `SettingsStore.dispose()` tolerates an already-invalidated extension context.
- **Popup bundle:** Vite's module-preload polyfill put a `fetch` call into the bundle. It is now disabled (Chrome 138+ supports modulepreload natively), and neither bundle contains `fetch`.

**Second result layout (found by live testing, 2026-12-11).**

- **What happened:** on a signed-in account, YouTube renders search videos as `yt-lockup-view-model` cards instead of `ytd-video-renderer`. TubeSift classified them as playlists, found 0 videos, and showed "couldn't read the current search results". The original page was kept intact.
- **Not reproducible here:** the built-in browser, which is signed out, still receives `ytd-video-renderer`.
- **Fix:**
  - The adapter now reads both layouts.
  - A lockup is a video only if its main link is a plain `/watch?v=` or `/shorts/` link, and no link in it carries `list=` or `/playlist`. Anything else stays a preserved playlist.
  - The card details come from the lockup's own elements (detail in TD20).
  - Every lockup selector has a fallback to YouTube's earlier BEM class names and to structure.
- **Tests:** fixtures modelled on a sanitised outline cover classification, extraction (including the label fallbacks, live and upcoming, and Shorts), late-filled durations, and sorting, filtering and exact restoration of a lockup-only page.
- **Unconfirmed:** live and upcoming detection in lockups (a "LIVE" or "UPCOMING" badge) is inferred, not yet observed.

**Security and permissions audit**, 2026-12-11:

| Check                                                                                                                                                                                                          | Result                                                                                                                                                            |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/` search for fetch, XHR, WebSocket, sendBeacon, EventSource, eval, `new Function`, innerHTML/outerHTML/insertAdjacentHTML/dangerouslySetInnerHTML, `document.cookie`, local/sessionStorage, importScripts | PASS: none                                                                                                                                                        |
| Built bundles: `fetch(`, XHR, WebSocket, sendBeacon, `eval(`, `new Function`, `document.cookie`                                                                                                                | PASS: none                                                                                                                                                        |
| URLs in the built bundles                                                                                                                                                                                      | PASS: only XML namespace strings, React's error-decoder text and `https://www.youtube.com` (URL parsing); none is requested                                       |
| `npm audit --omit=dev`                                                                                                                                                                                         | PASS: 0 vulnerabilities. Runtime dependencies are only `react` and `react-dom`                                                                                    |
| Manifest                                                                                                                                                                                                       | PASS: permissions `["storage"]`; content script on `https://www.youtube.com/*`; no background worker, `web_accessible_resources`, host permissions or remote code |

Why each permission is needed:

- `storage`: saves the user's settings on this device (sort default, remembered filters if opted in, appearance, onboarding dismissed). No queries, history or results are stored.
- The content-script match `https://www.youtube.com/*`: lets TubeSift see SPA navigation into search results. It does nothing on other pages.

### Phase 6: Release preparation

- [x] `README.md`: overview, the loaded-results-only limitation, features, commands, unpacked install, troubleshooting, privacy summary, structure.
- [x] `docs/ARCHITECTURE.md`: layers, responsibilities, data flow, lifecycle, extraction, sorting and filtering, rendering and restoration, storage, trade-offs (Mermaid diagrams).
- [x] `docs/PRIVACY.md`: privacy policy. Publisher contact and the public URL are marked as release prerequisites; no contact was invented.
- [x] `docs/KNOWN_LIMITATIONS.md`, including unresolved compliance concerns and screen-reader order following document order.
- [x] `docs/STORE_LISTING.md`: title, short and detailed descriptions, privacy disclosures, permission justifications, disclaimer, screenshot plan, submission checklist. "YouTube" appears 4 times in the listing copy.
- [x] `docs/RELEASE_CHECKLIST.md`: recorded results and release blockers.
- [x] Production package `.output/tubesift-extension-1.0.0-chrome.zip` (162,356 bytes; SHA-256 in the checklist).

**Counter wording (after live testing):** the counter now says "N videos loaded so far · Scroll to load more" and "N Mixes and playlists not sorted", so the ~20-result page size and skipped Mix cards are not mistaken for a bug.

### Pre-publication code review (2026-12-14)

Four bugs were confirmed by reproduction, then fixed with regression tests:

- **Filter panel undid toolbar changes:** switching Hide Shorts or removing a chip while the panel was open was reverted by Apply. The panel now takes over changed fields and keeps text typed into the others.
- **Sorting could reveal a section YouTube had hidden:** `display: contents !important` overrode `[hidden]`. Hidden sections are now excluded. Confirmed before and after in Chrome 159 on the e2e fixture page, not on live YouTube.
- **Channel name read as the view count:** on lockup cards that show the channel as plain metadata text, views became unknown, and a name containing "watching" marked the video live. Texts are now matched by what they contain.
- **Changed markup was counted as playlists:** a lockup with unrecognised links is now `unknown`, which triggers the "couldn't read" notice. Cards YouTube has not filled in yet are `pending` and trigger nothing. Absolute youtube.com links are accepted.

Documentation was corrected where it overstated what the build audit and CI do. References to documents that do not exist were removed.

| Check                                 | Result          | Notes                                                                                                                                             |
| ------------------------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                       | PASS            | 21 files, 441 tests; manifest audit 511,056 bytes                                                                                                 |
| Coverage                              | PASS            | Statements 96.75%, branches 91.79%                                                                                                                |
| `npm run zip`                         | PASS            | 162,592 bytes                                                                                                                                     |
| Bundle scan for network and eval APIs | PASS            | None in either bundle                                                                                                                             |
| `npm run build:e2e`                   | PASS            | Compiles                                                                                                                                          |
| `npm run test:e2e`                    | BLOCKED locally | The fixture now includes a hidden section, and the suite passes in CI (2026-12-14), after fixing a test that matched YouTube's own Filters button |
| Fixes on live YouTube                 | NOT TESTED      |                                                                                                                                                   |

## Pending

- [ ] Live acceptance run with the packaged extension (maintainer).
- [ ] Release blockers: compliance sign-off, trademark clearance, publisher contact, published privacy policy, screenshots.

## Test results (Phase 1)

| Check                                              | Result      | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------------------------- | ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                     | PASS        | 0 problems                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `npm run format:check`                             | PASS        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `npm run typecheck`                                | PASS        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `npm run test:unit`                                | PASS        | 15 tests (page-scope gate)                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `npm run test:integration`                         | PASS        | 2 tests (popup rendering, no placeholder links)                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `npm run coverage`                                 | PASS        | 100% of the instrumented files. Only `page-scope.ts` is in scope so far, because entrypoints are excluded.                                                                                                                                                                                                                                                                                                                                                                             |
| `npm run build`                                    | PASS        | 229,770 bytes unpacked                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `npm run verify:manifest`                          | PASS        | permissions `["storage"]`; match `https://www.youtube.com/*`                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `npm run zip`                                      | PASS        | `.output/tubesift-extension-1.0.0-chrome.zip`, 75.26 kB                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `npm audit` (all dependencies and production only) | PASS        | 0 vulnerabilities                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `npm run test:e2e` (local Windows)                 | **BLOCKED** | The e2e build succeeds, but Playwright's full Chromium 160 (`chromium-1259`) fails to launch with `spawn UNKNOWN`. A direct launch reports "side-by-side configuration is incorrect". A force reinstall did not help. Playwright's headless shell and the installed Chrome 159 both launch. The cause has not been confirmed. Branded Chrome cannot load unpacked extensions from the command line, so it is not a substitute. The CI workflow on Ubuntu is set up to run these tests. |
| Unpacked install in Chrome 159                     | NOT TESTED  | Manual step: open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and select `.output/chrome-mv3`.                                                                                                                                                                                                                                                                                                                                                                |

## Test results (Phase 2)

| Check                                                                                 | Result    | Notes                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (lint, format, typecheck, all Vitest projects, build, manifest audit) | PASS      | 11 test files, 262 tests                                                                                                                                                                                                                |
| Core unit tests                                                                       | PASS      | Includes the required §19.1 case: least viewed C, D, A, B; most viewed A, D, C, B                                                                                                                                                       |
| Mutation check                                                                        | PASS      | I made the sort put unknown values first in descending order. 5 tests failed, then I restored the file.                                                                                                                                 |
| `npm run coverage` (`src/core/**` threshold: ≥90% branches)                           | PASS      | Statements 99.05% (313/316), branches 98.2% (273/278), functions 100%. The uncovered lines are defensive paths that can't run yet: the "no migration available" branch in `schema.ts` and the fallbacks for unknown units and suffixes. |
| Performance: sort 200 records (target < 20 ms)                                        | PASS      | Median of 50 runs per mode: 0.005 ms (original order) and 0.033–0.043 ms (the other six modes). Node 24.15, Windows 11.                                                                                                                 |
| Performance: parse and filter 200 items                                               | PASS      | Median 0.269 ms over 50 runs                                                                                                                                                                                                            |
| Production bundle                                                                     | Unchanged | 229,770 bytes. Nothing in the extension imports the core engine yet, so it is left out of the build.                                                                                                                                    |

## Test results (Phase 3)

| Check                                                                                 | Result     | Notes                                                                                                                                                                                                                                                                                                                 |
| ------------------------------------------------------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (lint, format, typecheck, all Vitest projects, build, manifest audit) | PASS       | 14 test files, 335 tests                                                                                                                                                                                                                                                                                              |
| Integration: adapter (`tests/integration/youtube/adapter.test.ts`)                    | PASS       | 33 tests. Covers classification of every result kind; extraction of regular, live, recorded-stream, upcoming, Shorts, missing-metadata and unsupported-locale results; HTML-looking titles kept as text; occurrence identity                                                                                          |
| Integration: session (`session.test.ts`)                                              | PASS       | 27 tests. Covers every sort mode across sections, unknowns last, AND filters, Shorts shelves, byte-identical restore after dispose and pause, idempotent restores, preserved pre-existing inline styles, rollback on render failure, new results while sorted, auto-reapply, no feedback loop, untouched continuation |
| Integration: lifecycle (`lifecycle.test.ts`)                                          | PASS       | 13 tests. Restore happens before YouTube's own `yt-navigate-start` handler runs; covers `popstate`, a fresh session per navigation, bounded not-found, cancelled pending start, `stop()`                                                                                                                              |
| No writes to sponsored, shelf, playlist, channel, unknown or continuation elements    | PASS       | Their `outerHTML` is unchanged after sorting and filtering                                                                                                                                                                                                                                                            |
| Coverage                                                                              | PASS       | All instrumented files: statements 96.54%, branches 92.8%. `renderer.ts` has 77% branch coverage; the uncovered paths are the `supportsVisualSort` call, the `hasModifications` getter, and restoring a non-empty previous inline `order`                                                                             |
| `npm run build` / `verify:manifest`                                                   | PASS       | 249,441 bytes; content script 23.55 kB; permissions still `["storage"]`                                                                                                                                                                                                                                               |
| Live YouTube check (built-in browser pane, Chromium, signed out, hl=en)               | PASS       | See the details below. The real modules were bundled into a test harness and injected into the page. **This was not the packaged extension.**                                                                                                                                                                         |
| Unpacked extension install in Chrome                                                  | NOT TESTED | Manual step, as in Phase 1. Phase 5 covers it in the live acceptance run.                                                                                                                                                                                                                                             |
| `npm run test:e2e` (local Windows)                                                    | BLOCKED    | Same Playwright Chromium launch failure as in Phase 1                                                                                                                                                                                                                                                                 |

Live YouTube check, 2026-12-11. The same `src/` modules were bundled with rolldown and injected with the browser pane's JavaScript tool.

- **Start in original order:** results-list `outerHTML` unchanged; 3.2 ms for 21 items and 18 videos.
- **Most viewed:** rendered positions were in descending order (21M … 179K). The sponsored slot stayed first with no TubeSift attributes, and both playlists kept their native slots. Took 0.9 ms. Shortest first took 0.7 ms and was correct.
- **Filter "at least 5M views":** 6 of 18 videos visible.
- **Restores:** pause/resume, and dispose, both restored the live list `outerHTML` byte for byte.
- **Infinite scroll while sorted (real wheel scrolling):** the second page loaded normally and the continuation stayed below the last video. 6 new videos were reported and kept at the end. Reapply sorted all 24 correctly.
  - A programmatic `scrollTo` loads nothing on YouTube, even with TubeSift off (control run). Tests must use real input.
- **SPA search after a sorted and filtered session:** restore on `yt-navigate-start` took 0.2 ms and left nothing behind. The next search was intact after scrolling: 18 matching results, visual order equal to DOM order, no blank cards. The Phase 0 corruption did not recur.
- **Back (`popstate`):** restored in 0.1 ms; the previous search came back intact.
- **Finding:** right after a SPA search, YouTube stamps only the first few results and adds the rest while the user scrolls. This also happens with TubeSift off (control: 2 videos → 10 after scrolling).
  - Consequence: a sort applied immediately will report the later items as "new since sort".
  - Phase 4 must handle this when `defaultSort` is not original order (for example, auto-include items stamped shortly after the session starts, or show the reapply prompt).

## Test results (Phase 4)

| Check                                                                                 | Result          | Notes                                                                                                                                                                                                                      |
| ------------------------------------------------------------------------------------- | --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (lint, format, typecheck, all Vitest projects, build, manifest audit) | PASS            | 20 test files, 405 tests                                                                                                                                                                                                   |
| Toolbar component tests (`tests/integration/ui/toolbar.test.tsx`)                     | PASS            | 18 tests. Covers every control and command; inline validation with focus; minutes converted to seconds; chips; every notice; paused, waiting, not-found and unreadable states; onboarding; About toggle with Escape; theme |
| Popup tests                                                                           | PASS            | 8 tests. Covers loading, every control saved to storage, forgetting filters, reset, save failure, System theme, no placeholder links                                                                                       |
| Page controller tests (real sessions on fixtures)                                     | PASS            | 11 tests. Covers default sort, onboarding persistence, enable/disable from the popup, remembered filters (opt-in only), every command, auto-reapply toggle, settle window, user command ending the settle window           |
| Storage, mount, format and contrast tests                                             | PASS            | Storage: 9. Mount: 4 (placement outside the list, no duplicates, key isolation, idempotent unmount). Format: 7. Contrast: 17 (WCAG AA text, 3:1 focus rings)                                                               |
| Manifest audit                                                                        | PASS            | permissions `["storage"]`; no `web_accessible_resources`; 507,461 bytes. The content script is 270 kB and the popup chunk 230 kB, because React ships in both                                                              |
| Coverage                                                                              | PASS            | All files: statements 96.64%, branches 92.28%                                                                                                                                                                              |
| Interactive UI check (built-in browser pane, Chromium)                                | PASS            | See the details below. **This was a localhost harness with the e2e fixture, not YouTube and not the packaged extension.**                                                                                                  |
| Toolbar on live YouTube / unpacked extension install                                  | NOT TESTED      | The browser pane cannot load extensions. Planned for Phase 5's live acceptance run in Chrome.                                                                                                                              |
| `npm run test:e2e` (including axe)                                                    | BLOCKED locally | Same Playwright Chromium launch failure as before. The e2e build compiles; CI is set up to run the suite.                                                                                                                  |

Interactive UI check, 2026-12-11. The real controller, sessions, renderer and toolbar were bundled into a localhost page built on the e2e fixture, with in-memory storage.

- **Narrow width (~720 px):** the toolbar wraps cleanly.
- **Hide Shorts:** hid the Shorts shelf.
- **Most viewed (chosen with the keyboard):** gave B, D, A, C. The sponsored slot stayed first, and the focus ring was visible.
- **Filters by keyboard (Tab, Enter):** the panel opened with `aria-expanded="true"`.
- **Typing "50K/" into Minimum views:** the `/` stayed in the field and 0 key events reached the page. The inline error appeared, focus moved to the invalid field, and nothing was applied.
- **After correcting and pressing Enter:** "Showing 2 of 4 loaded videos". The chips showed "At least 50K views" and "No Shorts", and focus returned to Filters.
- **`html[dark]` set:** the toolbar switched to the dark palette live.
- **Pause:** YouTube's order came back with no TubeSift attributes, and controls were disabled. Resume reapplied the sort and filters.

## Test results (Phase 5)

| Check                                       | Result          | Notes                                                                                                                                                                                                                         |
| ------------------------------------------- | --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check`                             | PASS            | 21 files, 413 tests (8 new: navigation race, timeout fallback, restart, failed start, detached list, list replacement, error boundary ×2)                                                                                     |
| Coverage                                    | PASS            | All files: statements 96.56%, branches 92.33%; core branch threshold met                                                                                                                                                      |
| e2e build                                   | PASS            | `npm run build:e2e` compiles                                                                                                                                                                                                  |
| `npm run test:e2e`                          | BLOCKED locally | Same Playwright launch failure; CI is set up to run it                                                                                                                                                                        |
| Performance in Chromium                     | PASS            | See below                                                                                                                                                                                                                     |
| Live acceptance with the packaged extension | NOT TESTED      | The built-in browser cannot load extensions. Live YouTube also refused to load the bundled UI from localhost (`Failed to fetch`), so it could not be injected for a test. Checklist: [LIVE_ACCEPTANCE.md](LIVE_ACCEPTANCE.md) |

**Performance**, measured 2026-12-11.

- **Environment:** the Claude desktop app's built-in Chromium (Chrome/156, Windows 11), on a localhost page.
- **What was timed:** the real controller, sessions, renderer and toolbar, using 200 synthetic video cards in 10 sections, 5% of them without a view count. Each operation was run 15 times and timed through a forced layout, so the figures include style recalculation.

| Operation (200 cards)                           | Median                | Max           | Target     |
| ----------------------------------------------- | --------------------- | ------------- | ---------- |
| Sort: views ↓ / views ↑                         | 16.4 / 2.7 ms         | 22.6 / 6.7 ms | ≤ 200 ms   |
| Sort: date ↓ / date ↑ / duration ↑ / duration ↓ | 2.0–2.1 ms            | ≤ 5.9 ms      | ≤ 200 ms   |
| Original order                                  | 1.4 ms                | 3.4 ms        | ≤ 200 ms   |
| Filter (min 100K + no Shorts) / clear filters   | 1.6 / 3.1 ms          | 3.9 / 5.0 ms  | ≤ 200 ms   |
| Reset all                                       | 15.5 ms               | 23.2 ms       | ≤ 200 ms   |
| Toolbar mount to first painted frame            | 112.9 ms (single run) | n/a           | ≤ 500 ms   |
| DOM mutations while idle, 3 s                   | 0                     | n/a           | negligible |
| Pure sort of 200 records (Vitest, Node)         | see Phase 2           | n/a           | ≤ 20 ms    |

After sorting by Most viewed, a check of the on-screen order confirmed it: all 200 cards were in descending order of views, with the 9 unknown values last.

**Caveats:**

- Synthetic cards are much lighter than YouTube's, so real pages will take longer to lay out.
- The toolbar mount figure is a single cold run.

## Test results (Phase 6)

| Check                                    | Result          | Notes                                                                        |
| ---------------------------------------- | --------------- | ---------------------------------------------------------------------------- |
| `npm run check`                          | PASS            | 21 files, 430 tests; manifest audit 510,503 bytes                            |
| Coverage                                 | PASS            | Statements 96.63%, branches 91.65%                                           |
| `npm run zip`                            | PASS            | `.output/tubesift-extension-1.0.0-chrome.zip`, 162,356 bytes                 |
| `npm audit` (all and `--omit=dev`)       | PASS            | 0 vulnerabilities                                                            |
| `npm run test:e2e`                       | BLOCKED locally | Same Playwright launch failure; no CI remote exists                          |
| Maintainer live test (signed-in, Chrome) | PASS (partial)  | Toolbar and sorting work on the newer card layout; full checklist NOT TESTED |

## Key technical decisions

| ID   | Decision                                                                                                  | Rationale                                                                                                                                                                   |
| ---- | --------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TD1  | CSS `order` and `display: contents` flattening; no DOM moves                                              | DOM moves conflict with YouTube's element pooling (corruption observed), and they cost about 5 ms per element. Approved as D1.                                              |
| TD2  | Clear on `yt-navigate-start` and `popstate` (capture phase); initialise on `yt-navigate-finish`           | This matches the observed event order: Back emits no navigate-start.                                                                                                        |
| TD3  | Skip `[hidden]` items                                                                                     | YouTube keeps stale pooled cards hidden in the container.                                                                                                                   |
| TD4  | Sponsored nodes receive no TubeSift writes; their position comes from a stylesheet `sibling-index()` rule | Compliance (P4); verified.                                                                                                                                                  |
| TD5  | No background service worker; `storage` permission only                                                   | Not needed.                                                                                                                                                                 |
| TD6  | TypeScript 6.0.3, not 7.0                                                                                 | typescript-eslint 8.75 supports only `typescript >=4.8.4 <6.1.0`.                                                                                                           |
| TD7  | `minimum_chrome_version: 138`                                                                             | Required for CSS `sibling-index()`.                                                                                                                                         |
| TD8  | The popup receives the manifest version as a prop                                                         | The fake browser in tests does not implement `getManifest`, and the prop keeps the component pure.                                                                          |
| TD9  | E2E serves youtube.com from fixtures through `context.route`                                              | It needs no test-only content-script match, and CI never contacts YouTube.                                                                                                  |
| TD10 | Sorted videos fill only the slots videos held natively                                                    | Sponsored results, shelves, playlists and channels keep their exact positions, with no writes to them (P4)                                                                  |
| TD11 | Late-loaded videos are not re-sorted unless auto-reapply is on                                            | The list never jumps under the user; the snapshot reports `newSinceSortCount` for the UI                                                                                    |
| TD12 | Occurrence identity is per element plus content signature, not per video ID                               | Duplicates stay distinct, and re-stamped pooled elements are detected                                                                                                       |
| TD13 | Own shadow-root mount with `?inline` CSS instead of WXT `createShadowRootUi`                              | WXT loads the CSS with `fetch` and needs `web_accessible_resources`; both conflict with the no-network rule and the manifest audit                                          |
| TD14 | Open shadow root                                                                                          | It isolates styles only. Playwright and axe can reach the controls, and nothing in the toolbar is secret                                                                    |
| TD15 | Toolbar Pause is per tab; the popup's Enable switch is global                                             | This matches the spec's "Pause: temporarily restore the native page without deleting saved preferences"                                                                     |
| TD16 | Settle window of 2 s for the default sort                                                                 | YouTube stamps the first page in several steps after a search (Phase 3 finding)                                                                                             |
| TD17 | Separate `accentUi` token (#c73e29)                                                                       | The brand red does not meet WCAG AA as text or behind white text                                                                                                            |
| TD18 | Ignore URL fallbacks during an announced YouTube navigation (10 s cap)                                    | Avoids sorting the previous query's pooled cards when the URL changes before re-stamping                                                                                    |
| TD19 | Error boundary pauses the session                                                                         | A UI crash must leave the native page intact, not half-sorted                                                                                                               |
| TD20 | Support both `ytd-video-renderer` and `yt-lockup-view-model` video cards                                  | YouTube serves the lockup layout to some accounts; the details come from the lockup title link, `ytContentMetadataViewModelMetadataText` spans and the bottom-overlay badge |

## Measurements (Phase 0 prototype, not the final product)

The environment for these measurements: the Claude desktop browser pane (Chromium 156, Windows 11), with the page visible and signed out.

| Measurement                            | Result                                      |
| -------------------------------------- | ------------------------------------------- |
| DOM-move re-order                      | About 4.5–5.5 ms per element (`moveBefore`) |
| CSS-order apply, 119 items / 93 videos | 87–117 ms including forced layout (3 runs)  |
| Extraction of 93 videos (views only)   | 0.5–0.8 ms                                  |

## Blockers

- Local e2e is BLOCKED, as described above. It passes in CI (6 tests, first passed 2026-12-14).
- Release risks: P1 (naming; D2 has mitigated the title) and P3 (ToS clause 1). See FEASIBILITY §3.
