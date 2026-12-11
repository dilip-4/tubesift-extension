# TubeSift — Phase 0 Feasibility Report

Date of investigation: 2026-12-11
Status: **Feasible with a CSS-order rendering strategy. Two decisions need the maintainer's approval (see §8).**

This report only records what was actually observed or read. Anything not observed is marked **NOT OBSERVED** or **NOT VERIFIED**.

---

## 1. Environment inspected

| Item                             | Finding                                                                                                                                                                              |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Project folder                   | Empty: no git repository and no files.                                                                                            |
| OS                               | Windows 11                                                                                                                                                           |
| Node / npm                       | Node v24.15.0, npm 11.12.1                                                                                                                                                           |
| Git                              | 2.35.1                                                                                                                                                                     |
| Installed Chrome                 | 159.0.8154.58                                                                                                                         |
| Playwright browsers              | Not installed yet                                                                                                                                |
| Live DOM inspection browser      | The Claude desktop built-in browser pane. It is Chromium-based and reports `Chrome/156.0.8078.129`. It was signed out, with locale `hl=en`. |
| Latest npm versions (2026-12-11) | wxt 0.21.5, react 19.3.1, vitest 5.1.2, @playwright/test 1.66.0, typescript 7.0.2, eslint 10.16.0                                                                                    |

> Note: TypeScript 7.0 is the native (Go) compiler release. Before we lock versions in Phase 1, we must confirm that WXT 0.21.x, typescript-eslint and Vite all support it. If any of them does not, pin the newest TypeScript 6.x release and record why.

---

## 2. Documentation reviewed

All pages below were fetched on 2026-12-11 and returned HTTP 200.

**WXT (docs header shows v0.21.5)**

- https://wxt.dev/guide/installation.html
- https://wxt.dev/guide/essentials/project-structure.html
- https://wxt.dev/guide/essentials/content-scripts.html
- https://wxt.dev/guide/essentials/storage.html (overview only. The `defineItem`/versioning API is at https://wxt.dev/storage, which was **NOT fetched**)
- https://wxt.dev/guide/essentials/unit-testing.html
- https://wxt.dev/guide/essentials/e2e-testing.html (says to use Playwright and refers to https://playwright.dev/docs/chrome-extensions)

**Chrome**

- https://developer.chrome.com/docs/extensions/develop/migrate/what-is-mv3
- https://developer.chrome.com/docs/extensions/develop/concepts/content-scripts
- https://developer.chrome.com/docs/webstore/program-policies/policies
- https://developer.chrome.com/docs/webstore/program-policies/impersonation-and-intellectual-property
- https://developer.chrome.com/docs/webstore/branding

**YouTube / Google**

- https://www.youtube.com/static?template=terms (the fetched copy is dated 5 January 2022)
- https://developers.google.com/youtube/terms/branding-guidelines
- https://developers.google.com/youtube/terms/developer-policies (only about 40% was read verbatim. The rest came from a summary and is **NOT VERIFIED**.)

### 2.1 Relevant WXT facts

- Scaffold with `npx wxt@latest init` and pick the React template. The scripts are `wxt` (dev), `wxt build`, `wxt zip`, and `postinstall: wxt prepare`.
- `srcDir: 'src'` is supported. When it is set, entrypoints live in `src/entrypoints`.
- Content script: `defineContentScript({ matches, cssInjectionMode: 'ui', main(ctx) })`. The `ctx` object provides `addEventListener`, `setTimeout`, `requestAnimationFrame`, `isValid`, and `isInvalid`. These helpers are tied to the extension context and are cancelled automatically when that context is invalidated.
- `createShadowRootUi(ctx, { name, position: 'inline', anchor, onMount, onRemove })` mounts an isolated React UI inside a shadow root. Note: `rem` units are not isolated, so the UI should use `px`.
- SPA navigation: the docs recommend `ctx.addEventListener(window, 'wxt:locationchange', …)`. On YouTube this fires **too late** for safe restoration (see §4.6). We will use YouTube's own navigation events as well.
- Unit tests: `WxtVitest()` plugin plus `fakeBrowser` from `wxt/testing/fake-browser`.

### 2.2 Relevant Chrome MV3 facts

- Content scripts run in an **isolated world**. They share the DOM with the page, but not its JavaScript objects. This means YouTube's Polymer `element.data` properties **cannot** be read from a content script. That is not a problem, because the design relies only on the rendered DOM. DOM `CustomEvent`s dispatched by the page, such as `yt-navigate-start`, still reach content-script listeners.
- MV3 forbids remotely hosted code, and the policy forbids obfuscation (minification is allowed).
- Content scripts can use `chrome.storage` directly. **No background service worker is needed.**

---

## 3. Platform policy and compliance findings

This is an engineering reading of the policies, **not legal advice**. Before publication, someone qualified must review the current versions of these documents.

| #   | Concern                                                                                                                    | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | Severity                     | Mitigation in design                                                                                                                                                                                                                                                                                            |
| --- | -------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | **Store title contains "for YouTube"**                                                                                     | The Chrome branding page allows "X for [Google product]™" with a trademark attribution line. The YouTube Branding Guidelines say "YouTube" must never be used "in conjunction with the overall name" of an application, while descriptive phrases such as "works with YouTube" are allowed. Those guidelines formally bind YouTube **API** clients, and TubeSift uses no API. Even so, they are YouTube's clearest statement on naming. The proposed title **"TubeSift – Advanced Search & Sort for YouTube" conflicts with them.** | **High (naming)**            | Keep the product name "TubeSift" and say "works with YouTube" only in the description. Recommended store title: **"TubeSift – Sort & Filter Video Search Results"** (subject to maintainer approval, §8). Add a non-affiliation line and a trademark attribution line. All of this is centralised in `src/branding`. |
| P2  | "Tube" in the brand name                                                                                                   | Not addressed explicitly by the pages read. "Tube" is a generic word, but there is some risk of confusion with YouTube.                                                                                                                                                                                                                                                                                                                                                                                                             | Medium                       | Trademark clearance is already a release prerequisite. Keep the icon and colours clearly distinct from YouTube's: no play-button triangle and no YouTube red-on-white rounded rectangle.                                                                                                                        |
| P3  | YouTube ToS, Permissions & Restrictions clause 1: no altering or modifying "any part of the Service" without authorisation | Local, user-initiated, reversible re-ordering and hiding of rendered results is a client-side presentation change. It is still the most likely point of objection. Many published extensions do similar things, but that does not grant permission.                                                                                                                                                                                                                                                                                 | **Medium–High (unresolved)** | Keep all changes cosmetic, reversible and user-initiated. Never touch ads, players, links or metrics. Make no network requests. Clearly disclose the behaviour. **Maintainer sign-off is required before public release.**                                                                                           |
| P4  | ToS clause 2: no circumventing or interfering with the Service                                                             | Hiding _organic_ results the user chose to hide is unlikely to count as circumvention. Touching ads would be.                                                                                                                                                                                                                                                                                                                                                                                                                       | Medium                       | Sponsored elements (`ytd-ad-slot-renderer`, `ytd-search-pyv-renderer`) are **never written to** (verified, see §4.7). The continuation loader keeps working (verified).                                                                                                                                         |
| P5  | ToS clause 3: no automated access, robots or scrapers                                                                      | TubeSift reads only the DOM that the user's own browsing has already rendered.                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Low                          | No auto-scroll, no fetches, no crawling. Enforced in CI with a network-call lint rule and a manifest permission check.                                                                                                                                                                                          |
| P6  | CWS single purpose                                                                                                         | "Sort and filter YouTube search results" is a single purpose.                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Low                          | No unrelated features.                                                                                                                                                                                                                                                                                          |
| P7  | CWS minimum permissions                                                                                                    | Only `storage` plus a content-script match on `https://www.youtube.com/*`.                                                                                                                                                                                                                                                                                                                                                                                                                                                          | Low                          | CI asserts the manifest permission set.                                                                                                                                                                                                                                                                         |
| P8  | CWS user data / Limited Use                                                                                                | Nothing is collected or transmitted. Only preferences are stored locally.                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Low                          | The privacy fields must be declared accurately.                                                                                                                                                                                                                                                                 |
| P9  | CWS keyword spam ("more than 5 times")                                                                                     | The listing must not repeat "YouTube" excessively.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Low                          | STORE_LISTING.md will count occurrences.                                                                                                                                                                                                                                                                        |
| P10 | YouTube API Developer Policies (no modifying search results, etc.)                                                         | **API-scoped.** TubeSift makes no API calls, so the policies do not apply directly. The parts read only from the summary are NOT VERIFIED.                                                                                                                                                                                                                                                                                                                                                                                          | Informational                | Do not add the API in the MVP.                                                                                                                                                                                                                                                                                  |
| P11 | Fetched ToS copy dated 2022                                                                                                | The terms may have been updated since.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | Informational                | Re-check before release (in RELEASE_CHECKLIST).                                                                                                                                                                                                                                                                 |

**Conclusion:** no policy read **clearly prohibits** local, reversible, user-initiated presentation changes that make no network requests and leave ads untouched. P1 (naming) and P3 (ToS clause 1) remain **open release risks** for the maintainer. They do not block implementation.

---

## 4. Live DOM observations (YouTube desktop, 2026-12-11)

Method: real searches in the built-in browser pane, inspected with read-only `querySelector` scripts, followed by prototype manipulation scripts that were restored afterwards. Queries used: "Java Spring Boot tutorials", "funny cats", "live news 24x7", "buy laptop deals", "launch live stream scheduled premiere", "react hooks tutorial", "python asyncio tutorial", "rust ownership explained". The session was signed out, with `hl=en`.

### 4.1 Page skeleton

```
ytd-search
  ytd-two-column-search-results-renderer
    ytd-section-list-renderer
      #contents                                   ← "results list"
        ytd-item-section-renderer                 ← one per loaded "page" of results (~20 items)
          #header, #spinner-container, #contents, #continuations
            #contents > [result items…]
        ytd-item-section-renderer                 ← appended by infinite scroll
        ytd-continuation-item-renderer            ← spinner/loader, always the last child
```

- The native filter chips ("All / Unwatched / Videos / Recently uploaded / Live") and the "Filters" button are in `ytd-search-header-renderer`, above the results list. This is the toolbar injection point: **after `ytd-search-header-renderer`, before the results list.**
- Infinite scroll **appends a new `ytd-item-section-renderer`** each time. Earlier sections are not touched. Verified: 0 child mutations in a sorted section while 2 more sections loaded.

### 4.2 Result item types observed (direct children of a section's `#contents`)

| Element                          | Meaning                                                                                                                         | Detection                                       | TubeSift behaviour                                                                                   |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `ytd-video-renderer`             | Regular video, live video or recorded stream                                                                                    | Tag                                             | Eligible for sort and filter                                                                         |
| `yt-lockup-view-model`           | Playlist or course ("46 videos", "17 lessons" badge)                                                                            | Tag                                             | Preserve                                                                                             |
| `grid-shelf-view-model`          | Shelf. Seen as a "Shorts" shelf and as themed shelves ("Goofy Cats Compilation") containing `ytm-shorts-lockup-view-model[-v2]` | Tag, and **every** item link matches `/shorts/` | Hide only if _all_ item links are `/shorts/` and the "Hide Shorts" option is on. Otherwise preserve. |
| `ytd-channel-renderer`           | Channel card                                                                                                                    | Tag                                             | Preserve                                                                                             |
| `ytd-ad-slot-renderer`           | Sponsored in-feed ad ("Sponsored")                                                                                              | Tag                                             | **Never touch**                                                                                      |
| `ytd-search-pyv-renderer`        | Promoted video ("Sponsored")                                                                                                    | Tag                                             | **Never touch**                                                                                      |
| `ytd-continuation-item-renderer` | Infinite-scroll loader (a child of the results list)                                                                            | Tag                                             | Preserve, and keep it last                                                                           |
| Anything else                    | Unknown                                                                                                                         | Not one of the tags above                       | Preserve                                                                                             |

**NOT OBSERVED:** individual Shorts rendered as `ytd-video-renderer` with a `/shorts/` href, and upcoming or scheduled premieres. They are detected conservatively (see 4.4) and covered with synthetic fixtures. Live verification is still outstanding.

### 4.3 `ytd-video-renderer` metadata (this YouTube UI version)

- **Link and ID:** `a#thumbnail[href]` and `a#video-title[href]` contain `/watch?v=<id>&pp=…` (sometimes with `&t=…s`).
- **Title:** the text of `#video-title`. Its `aria-label` is the title followed by an accessible duration, e.g. `"Spring Boot Tutorials | Full Course 2 hours, 48 minutes"`. **The aria-label no longer contains view counts or the age.**
- **Metadata line:** `#metadata-line > span.inline-metadata-item` (two spans). This UI uses a **compact format without the word "views"**:
  - `"3.7M"`, `"940K"`, `"881"`, `"20M"` for the view count (abbreviated, so approximate)
  - `"7y ago"`, `"6mo ago"`, `"4w ago"`, `"4d ago"`, `"14h ago"` for the age
  - Recorded stream: `"76K"` and `"Streamed 10y ago"`
  - Live: a single span `"447 watching"`, which is a concurrent viewer count, **not** a view count. It is treated as an unknown view count.
- **Duration:** `ytd-thumbnail-overlay-time-status-renderer badge-shape` has `aria-label="2 hours, 48 minutes, 8 seconds"` and inner text `"2:48:08"`. The overlay also has `overlay-style="DEFAULT"`. Caution: `innerText` of the whole overlay **duplicates** the text (`"1:53:081:53:08"`), so read the single `.ytBadgeShapeText` or the `aria-label`.
- **Duration loads late:** right after an SPA navigation, the duration overlay can be empty for a short time and is filled in moments later. The extractor must accept `null` and re-extract on later mutations.
- **Live:** `badge-shape.ytBadgeShapeLive` with text and aria `"LIVE"`. There is no duration overlay.
- **Other badges on organic results:** "New", "4K", "CC", "Verified", "1 product", "Earns commission". These are organic results with commerce tags, not sponsored items. They stay eligible.
- **Pooled, hidden elements:** YouTube **re-uses** `ytd-video-renderer` instances. It hides spare instances with the `hidden` attribute while leaving them in `#contents` with **stale content from earlier searches**. **Eligibility must skip `[hidden]` items**, and watching `hidden` attribute changes counts as a "new item".

### 4.4 Classification rules derived

- **Short:** the item href starts with `/shorts/`, or `overlay-style="SHORTS"` on its time-status overlay. A shelf counts as a Shorts shelf only when every item link inside it is `/shorts/`. Never infer a Short from duration.
- **Live:** a `badge-shape.ytBadgeShapeLive` is present, or `overlay-style="LIVE"`. "Streamed …" means a recorded stream, so the video is **not** live.
- **Upcoming:** `overlay-style="UPCOMING"`, or a metadata or badge text matching `/^(Scheduled for|Premieres|Upcoming)/i`. NOT OBSERVED live, so this rule stays conservative and fixture-tested only.

### 4.5 SPA navigation events (observed)

| Action                         | Events observed (in order)                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------- |
| New search from the search box | `yt-navigate-start` → `yt-page-data-updated` → `yt-navigate-finish`                                 |
| Search → click video           | `yt-navigate-start` → `yt-navigate-finish` (`/watch`). `ytd-search` stays in the DOM but is hidden. |
| Watch → Back                   | `yt-navigate-finish` and `popstate`, **no `yt-navigate-start`**                                     |

- The **same** `ytd-search`, `ytd-section-list-renderer`, `#contents`, and even the **same `ytd-video-renderer` instances** are re-used across searches, with new data stamped into them. DOM identity is therefore **not** stable across search sessions, and every element-keyed cache must be cleared on navigation.

### 4.6 Rendering strategy experiments

#### A. Physically re-ordering DOM nodes (`moveBefore` / `insertBefore`)

| Test                                                                         | Result                                                                                                                                                                                                                                                   |
| ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Re-order 14 videos in one section, slot-preserving (playlists kept in place) | PASS visually. Links, titles and thumbnails intact.                                                                                                                                                                                                      |
| Restore original order                                                       | PASS (identity check).                                                                                                                                                                                                                                   |
| Cross-section re-order (40 items, 2 sections) then restore                   | PASS                                                                                                                                                                                                                                                     |
| Cost                                                                         | About 4.5–5.5 ms per moved element with `moveBefore`, and about 9.6 ms with `insertBefore` (Polymer connect/disconnect callbacks). Hiding the container during moves did not help. **About 1 s projected for 200 cards. This misses the 200 ms target.** |
| Re-ordered, then SPA search **without** restoring                            | **FAIL (page corruption):** YouTube stamped the new results into its pooled elements by internal index, so the new search appeared in **our scrambled order**.                                                                                           |
| Re-ordered, restore on `yt-navigate-start` (capture), then SPA search        | PASS: new results correct.                                                                                                                                                                                                                               |
| Re-ordered, restore on `popstate` (capture), then Back                       | **Inconclusive / risky:** the restore snapshot was already stale (`same=false`) because YouTube changes section children asynchronously (ads, pooled items). Correct restoration would need continuous tracking of YouTube's own insertions.             |

**Assessment:** feasible, but fragile. It fights YouTube's element pooling and reconciliation, so any missed restore point corrupts the next results page. It is also about 5× slower than the target.

#### B. Visual re-ordering with CSS `order` (DOM untouched) — **recommended**

How it works:

1. While sorting is active, an extension stylesheet turns the results list into a column flexbox. The `ytd-item-section-renderer` elements and their `#contents` become `display: contents`, so **all sections flatten into one visual list**.
2. A stylesheet rule gives every item a default `order` based on its section index and `sibling-index()` (Chrome 138+). Sponsored items, shelves, channels and playlists therefore **keep their original positions without TubeSift writing anything to them**.
3. Only eligible videos receive an inline `order` that points them to the sorted slots.
4. The continuation loader is pinned to the end.
5. Restore means removing one attribute and the inline `order` values on eligible videos.

| Test                                                    | Result                                                                                                                                                                                                                                    |
| ------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cross-section sort of 31 items (2 sections)             | PASS: verified by on-screen position (`getBoundingClientRect`), monotonic descending views. 33 ms.                                                                                                                                        |
| Sort of 119 items / 93 videos (5 sections), 3 runs      | Extract 0.5–0.8 ms, sort < 0.1 ms, apply with forced layout **87–117 ms**. Total 88–118 ms.                                                                                                                                               |
| Infinite scroll while sorted                            | Initially FAIL: the continuation loader received a mid-list order and loading stalled. After pinning the continuation `order` to the maximum: **PASS** (54 → 74 videos loaded while sorted).                                              |
| New items while sorted                                  | Without handling, new items had `order: 0` and jumped to the top. With a MutationObserver giving new items trailing orders: **PASS**. New videos are appended in native order and counted ("18 new videos"), ready for "Reapply sorting". |
| Ads untouched                                           | PASS: `ytd-ad-slot-renderer` and `ytd-search-pyv-renderer` were placed by stylesheet `order` (104, 1107, …) and their `style` attribute stayed empty.                                                                                     |
| SPA search while sorted, cleared on `yt-navigate-start` | PASS: new results in native order, 0 inline orders left.                                                                                                                                                                                  |
| Back while sorted, cleared on `popstate`                | PASS: no inline orders left. Stale cards found afterwards were YouTube's own **hidden pooled elements**, confirmed by a **control run without any manipulation** that showed the same hidden stale cards.                                 |
| Clean state after clear                                 | PASS: no `[data-ts-active]` and no inline `order` remain.                                                                                                                                                                                 |

**Trade-off:** with CSS `order` the **DOM, keyboard Tab order and screen-reader reading order stay in YouTube's original order**, while the _visual_ order is sorted. This is a known accessibility conflict: WCAG 2.2 SC 1.3.2 Meaningful Sequence and 2.4.3 Focus Order. Mitigations:

- (a) The toolbar's live region announces "Visual order sorted by …; keyboard and screen-reader order follows YouTube's original order".
- (b) The behaviour is documented in KNOWN_LIMITATIONS.
- (c) Future work could add an opt-in "physical reorder" mode built on strategy A, with continuous tracking.

This is a decision for the maintainer (§8, D1).

#### C. Hiding (filters)

Implementation: a `data-tubesift-hidden` attribute plus an extension stylesheet rule `display: none !important`. Removing the attribute restores the item. This does not collide with YouTube's own `hidden` attribute, which YouTube uses for pooling. Never applied to sponsored, continuation or unknown elements.

### 4.7 Native interaction preservation (observed)

| Check                                 | Status                                                                                     |
| ------------------------------------- | ------------------------------------------------------------------------------------------ |
| Video links and titles after re-order | PASS (A and B)                                                                             |
| Thumbnail lazy loading after re-order | PASS (17 of 20 thumbnails loaded with `src` after scroll, in strategy A)                   |
| Infinite scroll after re-order        | PASS (A; B after the continuation pin)                                                     |
| Click into video, then Back           | PASS (events as in §4.5)                                                                   |
| Context menus (⋮)                     | NOT TESTED                                                                                 |
| Keyboard navigation                   | NOT TESTED (expected to follow DOM order in strategy B)                                    |
| Native filter chips changing results  | NOT TESTED (expected: `yt-navigate-start` fires because the URL `sp=` changes)             |
| Multiple tabs                         | NOT TESTED (each tab has its own content-script instance, so isolation is by construction) |

---

## 5. Known limitations identified

1. Sorting covers only results already loaded by YouTube, never all of YouTube.
2. View counts in this UI are **abbreviated** (`3.7M`), so they are approximate. Ties at the same abbreviation keep their original relative order (stable sort).
3. Publication dates are relative (`7y ago`), so they are approximate. "Newest/Oldest" ordering is approximate within the same bucket.
4. Live items show "watching", not views, so their view count is unknown and sorts last.
5. Only English metadata (plus Indian `lakh`/`crore` forms) is parsed. Other locales produce unknown values, never wrong ones.
6. CSS-order strategy: visual order differs from keyboard and screen-reader order (§4.6 B).
7. Selectors rely on the current YouTube UI. The adapter is the only place that knows them, and a health check reports "couldn't read results" when no eligible items are recognised.
8. Upcoming streams and single-Short `ytd-video-renderer` items were not observed live.

## 6. Unresolved risks

| Risk                                                                                 | Impact                                                       | Plan                                                                                                                                                                                                                                                  |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| YouTube changes markup (the compact metadata format is itself recent)                | Extraction fails                                             | Single adapter module. Fixture tests per variant. Graceful "unknown" values and a visible degraded state.                                                                                                                                             |
| `sibling-index()` unavailable in older Chrome                                        | Default ordering for non-eligible items fails                | Feature-detect it. Fallback: write inline `order` on non-sponsored items only, and if sponsored items are present, fall back to **section-local** sorting, where sponsored items keep their place natively. Set `minimum_chrome_version` accordingly. |
| YouTube A/B tests (signed-in vs signed-out, other regions)                           | Different renderers (e.g. `yt-lockup-view-model` for videos) | Unknown renderers are preserved and not processed. A live smoke-test checklist is run before release.                                                                                                                                                 |
| Policy (P1, P3)                                                                      | Store rejection or takedown                                  | Maintainer review before submission.                                                                                                                                                                                                                       |
| Measured timings come from the desktop app's browser pane, not a cold Chrome profile | Numbers may differ                                           | Re-measure in Playwright and Chrome 159 in Phase 5.                                                                                                                                                                                                   |

## 7. Recommended implementation strategy

- **Rendering:** strategy B (CSS `order` plus attribute-based hiding through an extension-owned stylesheet). No DOM moves, no cloning, and no writes to sponsored or unknown elements.
- **Lifecycle:** clear all TubeSift modifications synchronously on `yt-navigate-start` (capture phase) and `popstate` (capture phase). Re-initialise on `yt-navigate-finish` when the path is `/results`. Use `wxt:locationchange` only as a fallback safety net. Each search session gets an ID, and every element reference is dropped at session end.
- **Observation:** one MutationObserver on the results list (`childList`, `subtree`, `attributeFilter: ['hidden']`), batched per animation frame. It ignores TubeSift's own attribute writes by filtering on attribute name. New and unhidden items are registered and given trailing orders, and the continuation loader stays pinned.
- **Extraction:** the adapter returns `VideoMetadata` from text and aria. Late-loading durations are re-extracted when they change, and the extractor never reads page JS objects.
- **No background service worker. Permissions: `storage` only.** The content script matches `https://www.youtube.com/*` (needed for SPA entry from the homepage) and activates only on `/results`.

## 8. Decisions requested from the maintainer

- **D1 — Rendering strategy.** Recommended: CSS `order` (fast, cross-section, sponsored items untouched, no conflict with YouTube's reconciliation). The trade-off is that keyboard and screen-reader order stays native. The alternative, physical DOM moves, is accessibility-correct but measured about 5× over the performance target, and corrupted the next results page whenever a restore point was missed.
- **D2 — Store title.** Recommended: "TubeSift – Sort & Filter Video Search Results", with "works with YouTube" in the description only. The specified "…for YouTube" title conflicts with YouTube's branding guidelines.

## 9. Manual verification still required

Before release, run the live acceptance list in prompt §19.5 in a clean Chrome 159 profile, both signed in and signed out. Also check:

- An upcoming or premiere result
- A single Short shown as a video card
- Native filter chips
- The ⋮ context menu after sorting
- Keyboard Tab order
- 200+ loaded results (timing)
