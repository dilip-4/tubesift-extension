# CLAUDE.md — TubeSift

TubeSift is a free Chrome MV3 extension that **locally** sorts and filters the YouTube search results that are already loaded on the page. It is built with WXT, React 19 and strict TypeScript. Read `docs/FEASIBILITY.md` before you touch the YouTube integration, and keep `docs/IMPLEMENTATION_STATUS.md` up to date as work progresses.

## Commands

| Purpose                                           | Command                                                                               |
| ------------------------------------------------- | ------------------------------------------------------------------------------------- |
| Dev (hot reload, opens Chromium)                  | `npm run dev`                                                                         |
| Production build → `.output/chrome-mv3`           | `npm run build`                                                                       |
| Package zip → `.output/*-chrome.zip`              | `npm run zip`                                                                         |
| Lint / format / types                             | `npm run lint`, `npm run format:check` (`npm run format` to fix), `npm run typecheck` |
| Unit (node) / integration (jsdom)                 | `npm run test:unit`, `npm run test:integration`, `npm test` (both)                    |
| Coverage (core ≥ 90% branches enforced)           | `npm run coverage`                                                                    |
| Browser tests (fixture-served YouTube, e2e build) | `npm run test:e2e`                                                                    |
| Manifest/permission audit (after build)           | `npm run verify:manifest`                                                             |
| Regenerate PNG icons from SVG                     | `npm run icons`                                                                       |
| Everything CI checks except e2e                   | `npm run check`                                                                       |

## Architecture boundaries (enforced by ESLint where possible)

```
src/entrypoints → src/ui (React) → src/application → src/core (pure)
                                  ↘ src/youtube (DOM adapter) → src/core
                                  ↘ src/storage → src/core
```

- `src/core/`: pure TypeScript only. No React, WXT, Chrome APIs, `document` or `window`. Holds normalisation, sorting, filtering, validation and settings schemas.
- `src/youtube/`: the **only** place that knows YouTube's DOM. Every selector lives in its selectors module. Never put YouTube selectors in UI, application or core code.
- `src/application/`: coordinates search sessions and user commands. Business logic does not belong in React components.
- `src/branding/brand.ts`: the single source for the product name, store copy and design tokens. Never hard-code "TubeSift" elsewhere in UI code.

## Mandatory constraints

- No network requests of any kind: no `fetch`, XHR, WebSocket or beacons, and no remote code. No analytics, telemetry, ads, accounts or backend.
- Permissions are `storage` only, plus a content-script match on `https://www.youtube.com/*`. There is no background worker. `scripts/verify-manifest.mjs` enforces this, so any change to it needs explicit approval.
- Never inject HTML (`innerHTML`, `dangerouslySetInnerHTML`, `insertAdjacentHTML`). Treat all YouTube DOM text as untrusted.
- No automated scrolling, crawling, bulk collection, private or undocumented YouTube endpoints, or YouTube Data API.
- **Never write to sponsored elements** (`ytd-ad-slot-renderer`, `ytd-search-pyv-renderer`), continuation elements or unknown elements.
- Rendering strategy (decision D1): **visual reordering with CSS `order` and attribute-based hiding only**. Never move, clone or remove YouTube's nodes. YouTube pools and re-stamps card elements by index, and moving them corrupted the next results page during Phase 0 testing.
- Clear every TubeSift modification synchronously on `yt-navigate-start` and `popstate` (capture phase), and drop every element reference when a search session ends. Skip `[hidden]` result items, because they are YouTube's stale pooled cards.
- Missing metadata is `null`, never `0`. Unknown values sort last in both directions, and sorting is stable.
- Do not put "YouTube" in the product name or store title (decision D2). Descriptive "works with YouTube" wording is fine.
- Never fabricate test results, browser observations or performance numbers. Record PASS, FAIL, NOT TESTED or BLOCKED honestly.
- Do not publish, push or add remotes without explicit authorisation.

## Testing notes

- The toolbar lives in its own open shadow root with CSS imported as `?inline`. Do not switch to WXT's `createShadowRootUi` or `cssInjectionMode: 'ui'`, because they fetch the CSS and need `web_accessible_resources`.
- Integration tests run in jsdom, which has no layout engine and no `sibling-index()`. They assert attributes and inline `order` values, not pixel positions.
- E2E tests serve fixtures through Playwright `context.route` for `https://www.youtube.com/**` and abort every other host. The e2e build (`TUBESIFT_E2E=1`) adds a public manifest `key` so the extension ID is stable, and it outputs to `.output-e2e/` so it can never be zipped.
- Local e2e on the Windows development machine is currently BLOCKED: Playwright's full Chromium fails with `spawn UNKNOWN`. The CI workflow on Ubuntu is set up to run it, but has not run yet.
