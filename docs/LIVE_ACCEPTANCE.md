# Live acceptance checklist (spec §19.5)

Run this with the **packaged extension** in desktop Chrome 138 or later, on live YouTube with the interface in English. Record each step as PASS, FAIL or NOT TESTED, with a short note for any FAIL. Never mark a step PASS without doing it.

**Setup**

1. Run `npm run build`.
2. In Chrome, open `chrome://extensions` and turn on Developer mode.
3. Choose **Load unpacked** and pick `.output/chrome-mv3`.
4. Open DevTools on the YouTube tab, and keep the Console and Network panels open throughout. Both should show nothing from TubeSift other than `[TubeSift]` warnings, and there should be no requests at all.

| #   | Step                                                                    | Result     | Notes |
| --- | ----------------------------------------------------------------------- | ---------- | ----- |
| 1   | Open YouTube                                                            | NOT TESTED |       |
| 2   | Search for "Java Spring Boot tutorials"                                 | NOT TESTED |       |
| 3   | Exactly one TubeSift toolbar, under YouTube's search filters            | NOT TESTED |       |
| 4   | Sort by Most viewed                                                     | NOT TESTED |       |
| 5   | Eligible cards follow the expected order; unknown values last           | NOT TESTED |       |
| 6   | Sort by Least viewed                                                    | NOT TESTED |       |
| 7   | Sort by Newest and Oldest                                               | NOT TESTED |       |
| 8   | Sort by Shortest and Longest                                            | NOT TESTED |       |
| 9   | Apply view and duration filters (for example min 100K, 10–60 minutes)   | NOT TESTED |       |
| 10  | Hide Shorts                                                             | NOT TESTED |       |
| 11  | Clear filters                                                           | NOT TESTED |       |
| 12  | Reset restores YouTube's original order                                 | NOT TESTED |       |
| 13  | Scroll normally to load more results                                    | NOT TESTED |       |
| 14  | "N new videos loaded" notice appears                                    | NOT TESTED |       |
| 15  | Reapply sorting includes the new results                                | NOT TESTED |       |
| 16  | Open a video                                                            | NOT TESTED |       |
| 17  | Navigate back; toolbar and results are correct, no stale cards          | NOT TESTED |       |
| 18  | Perform another search; new session, correct results                    | NOT TESTED |       |
| 19  | Change YouTube's native search filters (e.g. Upload date)               | NOT TESTED |       |
| 20  | Open another YouTube tab; each tab works on its own                     | NOT TESTED |       |
| 21  | Turn TubeSift off with the popup's Enable switch, and also try Pause    | NOT TESTED |       |
| 22  | The original page is fully restored (order, visibility, no toolbar)     | NOT TESTED |       |
| 23  | Playback, thumbnails, channel links, menus and keyboard navigation work | NOT TESTED |       |
| 24  | Sponsored and continuation elements are never moved, hidden or changed  | NOT TESTED |       |

**Maintainer observations so far (informal, 2026-12-11; not a substitute for the table):**

- The unpacked extension loaded from `.output/chrome-mv3`.
- On a signed-in account, YouTube served `yt-lockup-view-model` cards; "Newest" initially did nothing (0 videos recognised). After the fix, the toolbar reported "Showing 20 of 20 loaded videos · 2 Shorts shelves hidden" and sorting worked.
- A short, generic search counted 2 videos: the page held 3 Mix cards and 3 sponsored results besides them, which are correctly left unsorted.

Also check:

- The popup's settings persist after Chrome restarts.
- Dark theme in YouTube's settings switches the toolbar.
- The toolbar wraps at a narrow window width.
