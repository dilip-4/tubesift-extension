# TubeSift — Implementation Status

_Last updated: 2026-12-11 (Phase 2)_

## Current phase

**Phase 2 (core engine) is COMPLETE. Next: Phase 3, YouTube integration.**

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

## Pending

- [ ] Phase 3: YouTube integration (adapter, classification, registry, observer, navigation, CSS-order renderer).
- [ ] Phase 4: product UI (toolbar, filter panel, popup settings, onboarding, theming, accessibility).
- [ ] Phase 5: hardening, performance measurements and the live acceptance run.
- [ ] Phase 6: release documents and the final package.

## Test results (Phase 1)

| Check                                              | Result      | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------------------- | ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                                     | PASS        | 0 problems                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `npm run format:check`                             | PASS        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `npm run typecheck`                                | PASS        |                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `npm run test:unit`                                | PASS        | 15 tests (page-scope gate)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `npm run test:integration`                         | PASS        | 2 tests (popup rendering, no placeholder links)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `npm run coverage`                                 | PASS        | 100% of the instrumented files. Only `page-scope.ts` is in scope so far, because entrypoints are excluded.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `npm run build`                                    | PASS        | 229,770 bytes unpacked                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `npm run verify:manifest`                          | PASS        | permissions `["storage"]`; match `https://www.youtube.com/*`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `npm run zip`                                      | PASS        | `.output/tubesift-extension-1.0.0-chrome.zip`, 75.26 kB                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `npm audit` (all dependencies and production only) | PASS        | 0 vulnerabilities                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `npm run test:e2e` (local Windows)                 | **BLOCKED** | The e2e build succeeds, but Playwright's full Chromium 160 (`chromium-1259`) fails to launch with `spawn UNKNOWN`. A direct launch reports "side-by-side configuration is incorrect". A force reinstall did not help. Playwright's headless shell and the installed Chrome 159 both launch. The cause has not been confirmed. Branded Chrome cannot load unpacked extensions from the command line, so it is not a substitute. CI on Ubuntu runs these tests. |
| Unpacked install in Chrome 159                     | NOT TESTED  | Manual step: open `chrome://extensions`, turn on Developer mode, choose Load unpacked, and select `.output/chrome-mv3`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |

## Test results (Phase 2)

| Check                                                                                 | Result    | Notes                                                                                                                                                                                                                                   |
| ------------------------------------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run check` (lint, format, typecheck, all Vitest projects, build, manifest audit) | PASS      | 11 test files, 262 tests                                                                                                                                                                                                                |
| Core unit tests                                                                       | PASS      | Includes the required §19.1 case: least viewed C, D, A, B; most viewed A, D, C, B                                                                                                                                                       |
| Mutation check                                                                        | PASS      | I made the sort put unknown values first in descending order. 5 tests failed, then I restored the file.                                                                                                                                 |
| `npm run coverage` (`src/core/**` threshold: ≥90% branches)                           | PASS      | Statements 99.05% (313/316), branches 98.2% (273/278), functions 100%. The uncovered lines are defensive paths that can't run yet: the "no migration available" branch in `schema.ts` and the fallbacks for unknown units and suffixes. |
| Performance: sort 200 records (target < 20 ms)                                        | PASS      | Median of 50 runs per mode: 0.005 ms (original order) and 0.033–0.043 ms (the other six modes). Node 24.15, Windows 11.                                                                                               |
| Performance: parse and filter 200 items                                               | PASS      | Median 0.269 ms over 50 runs                                                                                                                                                                                                            |
| Production bundle                                                                     | Unchanged | 229,770 bytes. Nothing in the extension imports the core engine yet, so it is left out of the build.                                                                                                                                    |

## Key technical decisions

| ID  | Decision                                                                                                  | Rationale                                                                                                                      |
| --- | --------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| TD1 | CSS `order` and `display: contents` flattening; no DOM moves                                              | DOM moves conflict with YouTube's element pooling (corruption observed), and they cost about 5 ms per element. Approved as D1. |
| TD2 | Clear on `yt-navigate-start` and `popstate` (capture phase); initialise on `yt-navigate-finish`           | This matches the observed event order: Back emits no navigate-start.                                                           |
| TD3 | Skip `[hidden]` items                                                                                     | YouTube keeps stale pooled cards hidden in the container.                                                                      |
| TD4 | Sponsored nodes receive no TubeSift writes; their position comes from a stylesheet `sibling-index()` rule | Compliance (P4); verified.                                                                                                     |
| TD5 | No background service worker; `storage` permission only                                                   | Not needed.                                                                                                                    |
| TD6 | TypeScript 6.0.3, not 7.0                                                                                 | typescript-eslint 8.75 supports only `typescript >=4.8.4 <6.1.0`.                                                              |
| TD7 | `minimum_chrome_version: 138`                                                                             | Required for CSS `sibling-index()`.                                                                                            |
| TD8 | The popup receives the manifest version as a prop                                                         | The fake browser in tests does not implement `getManifest`, and the prop keeps the component pure.                             |
| TD9 | E2E serves youtube.com from fixtures through `context.route`                                              | It needs no test-only content-script match, and CI never contacts YouTube.                                                     |

## Measurements (Phase 0 prototype, not the final product)

The environment for these measurements: the Claude desktop browser pane (Chromium 156, Windows 11), with the page visible and signed out.

| Measurement                            | Result                                      |
| -------------------------------------- | ------------------------------------------- |
| DOM-move re-order                      | About 4.5–5.5 ms per element (`moveBefore`) |
| CSS-order apply, 119 items / 93 videos | 87–117 ms including forced layout (3 runs)  |
| Extraction of 93 videos (views only)   | 0.5–0.8 ms                                  |

## Blockers

- Local e2e is BLOCKED, as described above.
- Release risks: P1 (naming; D2 has mitigated the title) and P3 (ToS clause 1). See FEASIBILITY §3.
