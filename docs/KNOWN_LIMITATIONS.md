# TubeSift known limitations

_Version 1.0.0, recorded 2026-12-11._

## Sorting applies only to loaded results

YouTube loads search results about 20 at a time and adds more as you scroll. TubeSift sorts and filters **only the results already loaded on the page**. It never requests more results, never scrolls automatically and never uses YouTube's internal or public APIs. The "about N results" figure YouTube reports is an estimate of matches, not results available on the page.

- To include more videos, scroll until YouTube loads them, then choose **Reapply sorting**, or turn on auto-reapply.
- "Most viewed" therefore means "most viewed among the loaded videos", not across all of YouTube.

## Not every result is sorted

Only individual videos are sorted and filtered. These stay exactly where YouTube put them:

- **Mixes and playlists** (including YouTube-generated `list=RD…` Mixes), which have no single view count or upload date. The counter reports how many were skipped.
- **Sponsored results**, which TubeSift never moves, hides or changes.
- Channel cards, non-Shorts shelves, and any element TubeSift does not recognise.

Sorted videos swap only among the positions videos already held. On a page full of Mixes and ads, the number of sortable videos can be small (for example 2 videos out of 8 cards).

## Approximate view counts

YouTube usually shows rounded counts such as "3.7M" or "940K". Such values are approximate, so two videos shown as "1.2M" may be in either order. A live stream shows "N watching" (current viewers), which is not a view count and is treated as unknown.

## Approximate publication dates

Relative dates ("3 weeks ago", "7y ago") are measured from when the page was read and are approximate. "Streamed 2 years ago" and "Premiered …" are treated as the stream or premiere date. Upcoming streams have no date and sort as unknown.

## Unsupported metadata languages

View counts and upload dates are understood only when YouTube's interface language is **English**. In other languages they become unknown values, and a notice says so. Durations shown as clocks (`12:34`) work in every language.

## Unknown metadata

Missing or unreadable values are unknown, never zero. Unknown values sort last in both directions, and a notice says how many videos lack the value being sorted on. A filter switch decides whether videos with unknown views or duration are shown.

## Ordering across sections

TubeSift reorders the whole loaded list in one sequence, but only within the slots videos already held. Non-video items keep their positions, so sorted videos flow around them. Results loaded after a sort appear in YouTube's order at the end until you reapply.

## Visual order versus document order

Reordering uses CSS `order`; YouTube's underlying page order is unchanged. Screen readers and keyboard navigation (Tab order) follow YouTube's original document order, not the sorted visual order.

## DOM compatibility risks

TubeSift depends on YouTube's page structure, which changes without notice and differs between accounts and experiments. During development YouTube served two different video card layouts (`ytd-video-renderer` to a signed-out browser, `yt-lockup-view-model` to a signed-in account); both are supported. When TubeSift cannot recognise the results it leaves the page untouched and shows "TubeSift couldn't read the current search results". All selectors live in `src/youtube/selectors.ts`.

Not yet observed on a live page and covered only by synthetic fixtures:

- live and upcoming badges on the newer card layout;
- individual Shorts shown as regular video cards;
- upcoming or scheduled premieres.

## Browser support

- Desktop Chrome **138 or later** only (needs CSS `sibling-index()`).
- Only `https://www.youtube.com/results?search_query=…`. Not supported: YouTube's mobile site (`m.youtube.com`), YouTube Music, embedded players, channel or home pages, and other Chromium browsers (untested).

## Testing limits

- The full live acceptance checklist ([LIVE_ACCEPTANCE.md](LIVE_ACCEPTANCE.md)) has not yet been completed with the packaged extension.
- The browser (Playwright) tests have not run yet: Playwright's Chromium does not start on the development machine, and CI has not run because the repository has not been published.
- Performance was measured on synthetic cards, which are lighter than YouTube's.

## Unresolved platform compliance concerns

These are engineering readings, not legal advice; see [FEASIBILITY.md §3](FEASIBILITY.md).

- **YouTube Terms of Service, "no altering or modifying any part of the Service":** TubeSift's changes are local, user-initiated, reversible and cosmetic, and it never touches ads, players or links. Whether this is acceptable to YouTube is **unresolved** and needs maintainer sign-off before public release.
- **Naming:** "Tube" in the brand name carries some risk of confusion with YouTube. Trademark clearance has not been done. The store title avoids "YouTube" (decision D2).
- The YouTube Terms text reviewed was dated 2022 and must be re-checked before release.
