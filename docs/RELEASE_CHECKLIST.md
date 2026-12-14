# TubeSift 1.0.0 release checklist

_Prepared 2026-12-11 (Phase 6), updated 2026-12-14 after the pre-publication code review. Results are recorded honestly as PASS, FAIL, NOT TESTED, BLOCKED or OPEN. Nothing here has been published._

## Release verdict

**Not ready for public release.** A locally installable package exists and every automated check passes. Public release is blocked by the open items in [Release blockers](#release-blockers).

## Build verification

| Check                                    | Result     | Evidence                                                                                                                          |
| ---------------------------------------- | ---------- | --------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build`                          | PASS       | `.output/chrome-mv3`, 511,028 bytes, 9 files                                                                                      |
| `npm run zip`                            | PASS       | `.output/tubesift-extension-1.0.0-chrome.zip`, 162,570 bytes                                                                      |
| Package SHA-256                          | —          | `e07486f6c5a2a1b49936274a2be705e71ab560ed9867393a5fd254d852f3337b` (local Windows build, 2026-12-14, after the code review fixes) |
| Package contents                         | PASS       | manifest, popup HTML/CSS/JS, content script, four icons. No source maps, test files or e2e `key`                                  |
| Version                                  | PASS       | `1.0.0` in `package.json` and the manifest                                                                                        |
| Rebuild from a clean checkout (`npm ci`) | NOT TESTED | Do this for the final submission package                                                                                          |

## Automated test results

| Check                                    | Result     | Notes                                                                                                                                                                                                       |
| ---------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run lint`                           | PASS       | 0 problems                                                                                                                                                                                                  |
| `npm run format:check`                   | PASS       |                                                                                                                                                                                                             |
| `npm run typecheck`                      | PASS       |                                                                                                                                                                                                             |
| Vitest (unit, integration, performance)  | PASS       | 21 files, 441 tests                                                                                                                                                                                         |
| Coverage                                 | PASS       | All files: statements 96.75%, branches 91.79%, functions 95.39%, lines 97.15%; core ≥ 90% branches enforced                                                                                                 |
| `npm run test:e2e` (Playwright, axe)     | PASS in CI | 6 tests, first passed 2026-12-14 ([run](https://github.com/dilip-4/tubesift-extension/actions/runs/49346963496)). Playwright's Chromium does not start on the Windows development machine (`spawn UNKNOWN`) |
| CI workflow (`.github/workflows/ci.yml`) | FAIL       | Every check passes. The package upload step failed because the action skips dot folders; fixed in the workflow, not yet confirmed by a run                                                                  |

## Live smoke test results

| Check                                                   | Result                     | Notes                                                                                                                                                                                                                                        |
| ------------------------------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Unpacked install in Chrome                              | PASS (maintainer)          | The maintainer loaded `.output/chrome-mv3` on 2026-12-11                                                                                                                                                                                     |
| Toolbar and sorting on a signed-in account              | PASS (maintainer, partial) | After the newer card layout fix, the maintainer reported the toolbar working and the counter "Showing 20 of 20 loaded videos · 2 Shorts shelves hidden". A Mix-heavy search correctly counted 2 videos among 3 Mixes and 3 sponsored results |
| Full checklist [LIVE_ACCEPTANCE.md](LIVE_ACCEPTANCE.md) | NOT TESTED                 | All 24 steps outstanding, including scrolling, back/forward, second search, multi-tab, restore and sponsored-element checks                                                                                                                  |
| Latest wording build ("loaded so far", Mix count)       | NOT TESTED                 | Not yet seen on a live page                                                                                                                                                                                                                  |
| Live/upcoming badges on the newer card layout           | NOT TESTED                 | Inferred, fixture-tested only                                                                                                                                                                                                                |
| Live check of modules on YouTube (signed out, Phase 3)  | PASS                       | Harness injection, not the packaged extension; see IMPLEMENTATION_STATUS                                                                                                                                                                     |

## Dependency audit

| Check                    | Result | Notes                                                 |
| ------------------------ | ------ | ----------------------------------------------------- |
| `npm audit --omit=dev`   | PASS   | 0 vulnerabilities. Runtime deps: `react`, `react-dom` |
| `npm audit` (all)        | PASS   | 0 vulnerabilities                                     |
| Licences of runtime deps | PASS   | React and React DOM are MIT                           |

## Permission audit

| Check                                 | Result | Notes                                                                                                                                                                      |
| ------------------------------------- | ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run verify:manifest`             | PASS   | permissions `["storage"]`; only match `https://www.youtube.com/*`; no background, host permissions, `key`, web-accessible resources, CSP changes, all-frames or MAIN world |
| Bundle scan for network and eval APIs | PASS   | No `fetch(`, XHR, WebSocket, sendBeacon, `eval(`, `new Function`, `document.cookie` (re-run 2026-12-14)                                                                    |
| `minimum_chrome_version`              | PASS   | 138                                                                                                                                                                        |

## Privacy policy verification

| Check                                     | Result   | Notes                                                              |
| ----------------------------------------- | -------- | ------------------------------------------------------------------ |
| [PRIVACY.md](PRIVACY.md) matches the code | PASS     | Stored fields match `src/core/settings/schema.ts`; no transmission |
| Publisher contact in the policy           | **OPEN** | Not provided; release prerequisite                                 |
| Policy published at a public URL          | **OPEN** | Required by the Chrome Web Store                                   |
| Effective date set                        | **OPEN** | Set on publication                                                 |

## Branding clearance

| Check                                                | Result   | Notes                                                                                                                        |
| ---------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Store title without "YouTube" (D2)                   | PASS     | "TubeSift – Sort & Filter Video Search Results"                                                                              |
| Non-affiliation notice in popup and listing          | PASS     | From `brand.independenceNotice`                                                                                              |
| Original icon, no YouTube marks or play-button shape | PASS     | `assets/brand/`                                                                                                              |
| Trademark search and clearance for "TubeSift"        | **OPEN** | Not done. "Tube" may be seen as close to YouTube (P2). Branding is centralised in `src/branding/brand.ts` for an easy rename |

## Platform policy review

| Item                                                                 | Result                     | Notes                                                    |
| -------------------------------------------------------------------- | -------------------------- | -------------------------------------------------------- |
| YouTube ToS clause on altering the Service (P3)                      | **OPEN**                   | Needs maintainer sign-off, ideally with qualified review |
| Re-read current YouTube ToS (reviewed copy dated 2022, P11)          | **OPEN**                   |                                                          |
| Chrome Web Store single purpose, permissions, user data, remote code | PASS (engineering reading) | See FEASIBILITY §3 P6–P8                                 |
| Keyword spam (P9)                                                    | PASS                       | "YouTube" appears 4 times across the listing copy        |
| No ads touched, no automated access (P4, P5)                         | PASS                       | Enforced by tests and lint rules                         |

## Screenshot requirements

| Item                                 | Result   | Notes                                                                  |
| ------------------------------------ | -------- | ---------------------------------------------------------------------- |
| 1–5 screenshots, 1280×800 or 640×400 | **OPEN** | Plan in [STORE_LISTING.md](STORE_LISTING.md#suggested-screenshot-plan) |
| Store icon 128×128                   | PASS     | `public/icons/128.png`                                                 |
| Promo tiles (optional)               | OPEN     |                                                                        |

## Publisher contact details

| Item                                  | Result                                                       |
| ------------------------------------- | ------------------------------------------------------------ |
| Contact email for the store dashboard | **OPEN**                                                     |
| Contact in PRIVACY.md                 | **OPEN**                                                     |
| Support URL (`brand.supportUrl`)      | OPEN (optional; the popup hides the link while it is `null`) |
| Licence for the repository            | PASS (MIT, see `LICENSE`)                                    |

## Release blockers

1. **Live acceptance** not completed ([LIVE_ACCEPTANCE.md](LIVE_ACCEPTANCE.md)).
2. ~~**Browser tests** have never run successfully.~~ Resolved 2026-12-14: they pass in CI.
3. **Compliance sign-off** on YouTube's Terms (P3) and a re-read of the current Terms (P11).
4. **Trademark clearance** for "TubeSift" (P2).
5. **Publisher contact details** and a **published privacy policy URL**.
6. **Screenshots** for the listing.

## Chrome Web Store submission steps

Only after every blocker is resolved and the maintainer authorises publication:

1. From a clean checkout of the release commit: `npm ci`, `npm run check`, `npm run test:e2e` (or a green CI run), `npm run zip`.
2. Load the zip's contents unpacked once more and repeat the live smoke test.
3. Register or sign in to the Chrome Web Store developer dashboard with the publisher account (one-time registration fee applies) and verify the contact email.
4. **New item** → upload `tubesift-extension-1.0.0-chrome.zip`.
5. **Store listing:** paste the copy from [STORE_LISTING.md](STORE_LISTING.md), upload the icon and screenshots, choose the category and language.
6. **Privacy practices:** single purpose, permission justifications, no data collected, no remote code, privacy policy URL.
7. **Distribution:** free; choose visibility (consider Unlisted or trusted testers first) and regions.
8. Submit for review. Record the submission date and the reviewer's outcome here.
9. After approval, tag the release commit (`v1.0.0`) — pushing tags or code needs explicit authorisation.
