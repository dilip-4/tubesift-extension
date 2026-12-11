# TubeSift architecture

TubeSift is a Manifest V3 extension with two entry points: a content script on `https://www.youtube.com/*` and a popup. There is no background worker, no network access and no remote code. Its whole job is to rearrange, visually and reversibly, the search results YouTube has already rendered.

## Overview

```mermaid
flowchart LR
  subgraph Extension
    CS["entrypoints/youtube.content"]
    POP["entrypoints/popup"]
  end
  CS --> UI["ui/toolbar (React, shadow root)"]
  POP --> PUI["ui/popup (React)"]
  UI --> APP["application<br/>lifecycle · page controller · search session"]
  CS --> APP
  APP --> YT["youtube<br/>selectors · classify · extract · registry · observer · renderer · navigation"]
  APP --> CORE["core (pure)<br/>normalise · sort · filter · validate · settings"]
  YT --> CORE
  APP --> ST["storage<br/>settings store"]
  PUI --> ST
  ST --> CORE
  ST <--> CHROME[("chrome.storage.local")]
  YT <--> DOM[("YouTube page DOM")]
```

Dependency rules, enforced by ESLint where possible:

- `core/` is pure TypeScript: no React, WXT, Chrome APIs, `document` or `window`.
- `youtube/` is the only code that knows YouTube's markup. Every selector lives in `youtube/selectors.ts`.
- `application/` holds the behaviour. React components only render state and call commands.
- `branding/brand.ts` is the only place that names the product.

## Component responsibilities

| Layer       | Module                                                 | Responsibility                                                                                                                                  |
| ----------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| core        | `normalization/*`                                      | Parse view counts, durations and publication text into numbers, with a precision flag. Unparseable text gives `null`, never `0`.                |
| core        | `sorting/sort.ts`                                      | Seven stable sort modes; unknown values last in both directions; ties keep the original index.                                                  |
| core        | `filtering/filter.ts`                                  | AND-combined criteria; each hidden video records why.                                                                                           |
| core        | `validation/filter-input.ts`                           | Validate the filter form and untrusted saved filters.                                                                                           |
| core        | `settings/schema.ts`                                   | Versioned settings with per-field fallback and migrations.                                                                                      |
| youtube     | `selectors.ts`                                         | Tags, selectors and attributes, with fallbacks for YouTube's older class names.                                                                 |
| youtube     | `classify.ts`                                          | Decide what each result is: video, Shorts shelf, shelf, playlist (including Mixes), channel, sponsored, pooled or unknown.                      |
| youtube     | `extract.ts`                                           | Read a video card's link, title, channel, views, date, duration and live/upcoming/Shorts state from text and attributes only. Two card layouts. |
| youtube     | `registry.ts`                                          | Give every result occurrence a stable identity, cached per element with a content signature.                                                    |
| youtube     | `observer.ts`                                          | One debounced `MutationObserver` on the results list that ignores TubeSift's own writes.                                                        |
| youtube     | `renderer.ts`                                          | The only code that writes to the page. Applies and fully reverts CSS `order` and hiding attributes.                                             |
| youtube     | `navigation.ts`, `wait.ts`, `navigation/page-scope.ts` | YouTube's SPA navigation events, a bounded wait for the results list, and the activation gate (`/results?search_query=…` only).                 |
| application | `search-session.ts`                                    | One search visit: commands, incremental loading, snapshots for the UI, rollback on failure.                                                     |
| application | `lifecycle.ts`                                         | Start and end sessions as the user navigates; restore synchronously before YouTube re-uses its elements.                                        |
| application | `page-controller.ts`                                   | Join settings, lifecycle and session; expose toolbar commands and state.                                                                        |
| storage     | `settings-store.ts`                                    | Validated `chrome.storage.local` reads and writes; broadcasts popup changes to open tabs.                                                       |
| ui          | `toolbar/*`, `popup/*`                                 | Presentational React: toolbar, filter panel, notices, onboarding, popup settings, error boundary.                                               |

## Data flow

```mermaid
sequenceDiagram
  participant YT as YouTube page
  participant OBS as Observer
  participant S as SearchSession
  participant R as Registry
  participant C as core
  participant REN as Renderer
  participant UI as Toolbar
  YT->>OBS: results added or changed
  OBS->>S: onChange (debounced 120 ms)
  S->>R: scan(list)
  R->>C: parse text (views, date, duration)
  R-->>S: occurrences with metadata
  S->>C: sortRecords / evaluateFilters
  S->>REN: render(order map, hidden set)
  REN->>YT: style.order + data-tubesift-hidden
  S-->>UI: snapshot (counts, notices)
  UI->>S: user command (sort, filter, reset, pause)
```

Metadata is read once per element and content signature, so only new or changed cards are parsed again.

## Search lifecycle

```mermaid
stateDiagram-v2
  [*] --> Inactive
  Inactive --> Waiting: yt-navigate-finish on /results?search_query=…
  Waiting --> Active: results list found
  Waiting --> NotFound: list not found in time
  NotFound --> Waiting: Try again
  Active --> Active: results loaded (observer)
  Active --> Paused: Pause or popup Enable off
  Paused --> Active: Resume or Enable on
  Active --> Inactive: yt-navigate-start / popstate (capture): restore synchronously, drop references
  Paused --> Inactive: navigation
```

- Clearing happens in the capture phase of `yt-navigate-start` and `popstate`, before YouTube re-stamps its pooled elements with the next page's data. Every element reference is dropped when a session ends.
- URL-change fallbacks are ignored between `yt-navigate-start` and `yt-navigate-finish` (10 s cap), so a session never starts on the previous query's cards.
- A session whose results list is replaced disposes itself; the controller starts a new one.
- A 2 s settle window folds results that YouTube stamps right after a search into the default sort. After that, new results are reported, not re-sorted, unless auto-reapply is on.

## Metadata extraction strategy

- Two card layouts are supported: `ytd-video-renderer` and the newer `yt-lockup-view-model`. A lockup counts as a video only when its main link opens one video and no link in it points at a playlist, so Mixes (`list=RD…`) and playlists stay untouched.
- Only `textContent` and attributes are read, never HTML. All page text is treated as untrusted.
- Views: plain and grouped numbers, K/M/B, lakh and crore. "N watching" is a live viewer count and is treated as unknown.
- Dates: relative text ("3 weeks ago", "7y ago") is approximate and measured from one reference time; calendar dates are exact.
- Durations: the clock badge (`1:02:03`), falling back to the accessible label.
- Shorts are identified by a `/shorts/` link or the Shorts overlay, never by duration. A shelf is a Shorts shelf only if every link in it is a Short.
- Views and dates are parsed in English only; other languages give unknown values and a notice. Clock durations work in any language.

## Sorting and filtering strategy

- The core sorts eligible videos only. Sorted videos are written back into the slots videos held natively, so sponsored results, shelves, playlists and channels keep their exact positions.
- Unknown values sort last in both directions; sorting is stable.
- Filters combine with AND. Videos with unknown values are included or excluded by an explicit switch. Hide Shorts also hides confirmed Shorts shelves.

## Rendering and restoration strategy

Decision D1: **visual reordering with CSS `order` and attribute-based hiding only. YouTube's nodes are never moved, cloned or removed.** YouTube pools and re-uses its card elements; moving them corrupted the next results page during Phase 0 testing.

- One injected stylesheet turns the result containers into flex layouts (`display: contents` flattening) when `data-tubesift-active` is set on the list.
- Sorted videos get an inline `order`; hidden videos get `data-tubesift-hidden`. Non-video items get their default position from a stylesheet rule using `sibling-index()`, so TubeSift never writes to them. This is why Chrome 138 is the minimum.
- The renderer backs up each element's previous inline `order` and `style` attribute, so `clear()` restores the DOM byte for byte. It is idempotent and runs on reset, pause, disable, navigation, errors and extension unload.
- Sponsored elements, continuation loaders and unknown elements are never written to.
- If rendering throws, everything is rolled back and an error state is shown. A crash in the toolbar pauses TubeSift, which restores the page.

## Toolbar mounting

The toolbar lives in an open shadow root inserted after `ytd-search-header-renderer`, outside the results list. Its CSS is bundled as a string (`?inline`). WXT's `createShadowRootUi` is not used because it would fetch the CSS and need `web_accessible_resources`. Keyboard events stop at the toolbar so typing never triggers YouTube's shortcuts. A stale toolbar is removed before mounting, so there is never more than one.

## Storage design

One key, `settings`, in `chrome.storage.local`:

| Field                 | Default    | Notes                                 |
| --------------------- | ---------- | ------------------------------------- |
| `schemaVersion`       | 1          | Drives migrations                     |
| `enabled`             | `true`     | Global on/off from the popup          |
| `defaultSort`         | `original` | Applied when a search starts          |
| `rememberFilters`     | `false`    | When off, `lastFilters` is cleared    |
| `lastFilters`         | `null`     | Saved only if `rememberFilters` is on |
| `autoReapply`         | `false`    | Re-sort when more results load        |
| `appearance`          | `system`   | System, Light or Dark                 |
| `onboardingDismissed` | `false`    | Kept when settings are reset          |

Reads never throw: each invalid field falls back to its default. Unknown keys are dropped, so a query or result can never be persisted. No search query, history or result data is stored anywhere.

## Architectural decisions and trade-offs

| Decision                                                    | Trade-off                                                                                                          |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| CSS `order`, no DOM moves (D1)                              | Safe with YouTube's element pooling and instant to undo; needs Chrome 138 and changes visual order, not DOM order. |
| Sort only loaded results; no fetching or auto-scroll        | Privacy, store-policy and Terms-of-Service safety; the user scrolls to include more.                               |
| No "YouTube" in the product name or store title (D2)        | Follows YouTube's branding guidance; descriptive "works with YouTube" wording is used instead.                     |
| Content script on all of `www.youtube.com`                  | Needed to follow SPA navigation into search; activation is gated to `/results?search_query=…`.                     |
| New results reported, not auto-sorted (auto-reapply opt-in) | The list never jumps while the user reads.                                                                         |
| React shipped in both the content script and the popup      | Simpler build; about 510 kB unpacked.                                                                              |
| English-only metadata parsing                               | Reliable parsing for v1; other languages degrade to unknown values with a notice.                                  |
| Identity per element occurrence, not per video ID           | Duplicates stay distinct and re-used elements are detected.                                                        |

See [IMPLEMENTATION_STATUS.md](IMPLEMENTATION_STATUS.md#key-technical-decisions) for the full decision log (TD1–TD20) and [FEASIBILITY.md](FEASIBILITY.md) for the research behind it.
