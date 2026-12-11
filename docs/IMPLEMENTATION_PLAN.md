# TubeSift — Implementation Plan (awaiting approval)

Based on [FEASIBILITY.md](FEASIBILITY.md). Two decisions are pending: D1 (rendering strategy) and D2 (store title).

## 1. Assumptions

1. Strategy B is approved: CSS `order` plus attribute-based hiding, with no DOM moves.
2. Minimum Chrome version is 138, because `sibling-index()` and `moveBefore` require it. There is a fallback for older versions in case it is ever lowered.
3. The project lives in this folder, `tubesift/`. It is not renamed to `tubesift-extension/` on disk unless asked. That name is used for the future repository and the package `name`.
4. `git init` happens locally at the start of Phase 1. Nothing is pushed, and there is no remote.
5. No support URL or email exists yet. The popup "Report an issue" link stays hidden until `branding.supportUrl` is set.
6. Locale scope is English (`hl=en`) metadata plus lakh/crore. Anything else returns unknown.

## 2. Dependencies (current stable, verified 2026-12-11; locked in Phase 1)

Runtime:

- `react`, `react-dom` 19.x

Dev:

- `wxt` 0.21.x and `@wxt-dev/module-react`
- `typescript`: 7.x if WXT and typescript-eslint support it, otherwise latest 6.x (the reason gets documented)
- `vitest` 5.x, `@vitest/coverage-v8`, `jsdom`
- `@playwright/test` 1.66.x (Chromium is downloaded with `npx playwright install chromium`, and the user's Chrome is not touched)
- `eslint` 10.x, `typescript-eslint`, `eslint-plugin-react-hooks`, `prettier`
- `sharp` or `@resvg/resvg-js`, dev only, to rasterise SVG icons into PNGs. One of them is chosen after a size check.

No other runtime dependencies. No state library, no UI kit, no date library.

## 3. Architecture (directional dependencies)

```
entrypoints (WXT)  →  ui (React)  →  application  →  core (pure)
                                   ↘  youtube (DOM adapter)  →  core
                                   ↘  storage  →  core (schemas)
```

- **core/**: types, `normalization/` (views, duration, relative date; one locale-parser interface with an `en` implementation), `sorting/` (stable sort with unknown values always last), `filtering/` (AND semantics, unknown-value policy), `validation/` (filter ranges), `settings/` (schema, validate, migrate). It does not import Chrome, WXT, React or the DOM.
- **youtube/**: `selectors.ts` is the **only** file containing YouTube selectors. The other modules are `classify.ts`, `extract.ts`, `registry.ts` (occurrence IDs, session ID, WeakMap by element, cleared per session), `observer.ts` (rAF-batched, scoped), `navigation.ts` (`yt-navigate-start`/`popstate` capture → clear, `yt-navigate-finish` → init, with `wxt:locationchange` as fallback), and `renderer.ts` (stylesheet, order map, hide attribute, idempotent `clearAll`, rollback on error).
- **application/**: `SearchSessionController` owns state (sort, filters, paused, counts, pending new items) and exposes commands such as `setSort`, `applyFilters`, `clearFilters`, `originalOrder`, `resetAll`, `pause`, `resume` and `reapply`. It publishes snapshots to the UI through a tiny subscribe API.
- **storage/**: `chrome.storage.local` wrapper with a versioned schema (`schemaVersion`), validation on read, a migration chain and change notifications. It stores preferences only, never queries or results.
- **ui/**: Toolbar, FilterPanel, FilterChips, ResultCounter, Onboarding and the Popup App. These are presentational components plus hooks over the controller. Design tokens live in `src/branding`.

## 4. Phases and acceptance criteria

| Phase                 | Work                                                                                                                                                                                                               | Quality gate (measurable)                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 Foundation          | `wxt init` with React, `srcDir: 'src'`, strict TS, ESLint/Prettier, Vitest + jsdom, Playwright config, CI workflow, branding SVG to PNG 16/32/48/128, CLAUDE.md                                                    | `npm run build`, `lint`, `typecheck`, `test` and `format:check` all exit 0. The manifest contains only `storage` and the youtube.com match.                                              |
| 2 Core                | Parsers, sort, filter, validation, settings and migrations, with tests (including §19.1 mandatory cases: least-viewed C,D,A,B; most-viewed A,D,C,B)                                                                | All core tests pass, and branch coverage of `core/` is at least 90%.                                                                                                                     |
| 3 YouTube integration | Adapter, classification, registry, observer, navigation, renderer. Sanitised fixtures are built from the structures in FEASIBILITY §4 and contain no real personal data.                                           | Fixture tests for every result type pass. `clearAll()` leaves the fixture DOM byte-identical to the original (serialised comparison). There are no writes to sponsored nodes (asserted). |
| 4 UI                  | Shadow-root toolbar after `ytd-search-header-renderer`, filter panel, chips, counter, onboarding, popup, theming (System/Light/Dark following YouTube's `html[dark]`), and accessibility                           | Every control is wired to the controller. Keyboard-only walkthrough of toolbar, panel and popup. An axe-core check runs in Playwright against fixtures.                                  |
| 5 Hardening           | Dynamic results, navigation matrix, error and rollback paths, performance benchmarks (200 records sort < 20 ms in Vitest; 200-card apply in Playwright fixture), permission and network audit, live acceptance run | No known critical defects. Measured numbers are recorded with the environment. Live checklist results are PASS, FAIL or NOT TESTED.                                                      |
| 6 Release prep        | README, ARCHITECTURE, DEVELOPMENT, TESTING, SECURITY, KNOWN_LIMITATIONS, PRIVACY, STORE_LISTING, RELEASE_CHECKLIST, CHANGELOG, `npm run zip`                                                                       | `.output/tubesift-1.0.0-chrome.zip` exists and loads unpacked. Blockers are listed.                                                                                                      |

## 5. npm scripts (all backed by real tools)

`dev` (wxt), `build` (wxt build), `zip` (wxt zip), `postinstall` (wxt prepare), `typecheck` (tsc --noEmit), `lint` (eslint .), `format` / `format:check` (prettier), `test` (vitest run), `test:unit`, `test:integration` (vitest projects), `coverage` (vitest run --coverage), `test:e2e` (build, then playwright test), `verify:manifest` (node script asserting the permission set).

## 6. Testing approach

- **Unit (Vitest, node):** all of `core/`.
- **Integration (Vitest, jsdom):** adapter, renderer and controller against HTML fixtures. jsdom has no layout or `sibling-index()`, so these tests assert attributes and inline `order` values, not pixels.
- **E2E (Playwright, bundled Chromium, unpacked extension):** a local fixture server serves pages that mimic the YouTube structure at a `/results` path. These run on a `*.localhost` test host mapped through Playwright `route`, so CI never touches youtube.com. The content-script `matches` gets a test-only build flag to add the fixture host, and the production manifest is asserted not to contain it.
- **Live smoke test:** a manual or interactive checklist (§19.5), kept separate from CI, with results recorded honestly.

## 7. Risks to watch during implementation

- TypeScript 7 versus toolchain compatibility (decided in Phase 1).
- WXT's shadow-root UI and React 19 inside YouTube's page. Isolated CSS uses `px` units, not `rem`.
- `display: contents` on `ytd-item-section-renderer` could hide section headers that YouTube adds in other layouts. Any child that is not `#contents` gets a stylesheet order anchored to its section, so headers stay with their section's first slot.
