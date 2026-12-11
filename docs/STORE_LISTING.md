# Chrome Web Store listing draft

_Draft for TubeSift 1.0.0. Not submitted. Copy here must match `src/branding/brand.ts`._

## Extension name and title

- **Name (manifest):** TubeSift
- **Store title:** TubeSift – Sort & Filter Video Search Results
- **Publisher:** Dilip
- **Category (suggested):** Productivity → Tools
- **Language:** English
- **Price:** Free

The title deliberately does not contain "YouTube" (decision D2, see [FEASIBILITY.md §3 P1](FEASIBILITY.md)).

## Short description (≤ 132 characters)

> Sort and filter the YouTube search results already loaded on the page. Local processing, no tracking.

(101 characters.)

## Detailed description

> **Less noise. Better videos.**
>
> TubeSift adds a small toolbar to YouTube search results so you can sort and filter the videos already on the page.
>
> **Sort by**
> • Most viewed or least viewed
> • Newest or oldest
> • Shortest or longest
> • Or go back to the original order at any time
>
> **Filter by**
> • Minimum and maximum views (type 10000, 10K or 1.5M)
> • Minimum and maximum length in minutes
> • Hide Shorts, live streams or upcoming streams
>
> **How it works**
> TubeSift works with the results that are already loaded on the page, about 20 at a time. Scroll down to load more, then choose "Reapply sorting" to include them. TubeSift does not search for more videos and never scrolls for you, so "most viewed" means most viewed among the loaded results. Mixes, playlists, channels and sponsored results stay where they are.
>
> **Private by design**
> • Everything happens in your browser
> • No account, no analytics, no tracking, no ads
> • No network requests: nothing about your searches leaves your device
> • Only your preferences are saved, on your device
>
> **Always reversible**
> Reset, Pause or turn TubeSift off from its popup and the original page comes straight back.
>
> **Good to know**
> • View counts and upload dates are read when the site language is English; durations work in any language
> • Rounded view counts ("1.2M") and relative dates ("3 weeks ago") are approximate
> • Requires desktop Chrome 138 or later
>
> TubeSift is an independent product and is not affiliated with, endorsed by, or sponsored by YouTube or Google. YouTube is a trademark of Google LLC.

"YouTube" appears 3 times in the detailed description (2 descriptive uses and the attribution line) plus 1 in the short description, within the keyword-spam guidance (P9).

## Feature highlights (for screenshots and promo text)

1. Seven sort orders, including newest, oldest and most viewed.
2. View and length filters that accept "10K" and "1.5M".
3. Hide Shorts in one click.
4. Restore the original page instantly.
5. No tracking, no account, no network requests.

## Privacy disclosures (Privacy practices tab)

- **Single purpose:** Sort and filter the search results shown on YouTube search pages, locally in the browser.
- **Data collection:** select **none** of the data categories. TubeSift does not collect or transmit any user data.
- **Certifications:** I do not sell or transfer user data to third parties; I do not use or transfer user data for purposes unrelated to the item's single purpose; I do not use or transfer user data to determine creditworthiness or for lending.
- **Remote code:** No, TubeSift does not use remote code.
- **Privacy policy URL:** required. Publish [PRIVACY.md](PRIVACY.md) at a public URL first (**release prerequisite**).

## Permission justifications

| Permission                                                 | Justification to enter                                                                                                                                                                                                                        |
| ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `storage`                                                  | Saves the user's TubeSift preferences (default sort, appearance, optional remembered filters) locally on the device. No browsing data is stored.                                                                                              |
| Host access via content script `https://www.youtube.com/*` | Reads the search result cards already displayed and visually reorders or hides them at the user's request. The site navigates without page loads, so the script must be present on the site to detect search pages; it is inactive elsewhere. |

## Independent-product disclaimer

Use in the description and the popup (already present): "TubeSift is an independent product and is not affiliated with, endorsed by, or sponsored by YouTube or Google." Add "YouTube is a trademark of Google LLC." in the store description.

Do not: use YouTube's logo, play-button shape or colours in screenshots or promo art; call TubeSift "official"; claim it searches all of YouTube or finds more results.

## Suggested screenshot plan

Chrome Web Store screenshots: 1280×800 (or 640×400) PNG or JPEG, 1 to 5 images. Use a desktop Chrome window at 1280×800, English interface, light theme unless noted. Blur or avoid any personal account details (avatar, history, recommendations). Thumbnails and titles of third-party videos appear in real captures; prefer searches with neutral, non-branded topics.

1. **Toolbar on a results page**, sorted by Most viewed, counter visible ("20 videos loaded so far · Scroll to load more"). Caption: "Sort the results on the page."
2. **Filter panel open** with "At least 100K views" and 10–60 minutes, chips visible. Caption: "Filter by views and length."
3. **Hide Shorts** on, with the "Shorts shelf hidden" count. Caption: "Hide Shorts in one click."
4. **Popup** with settings and the privacy line. Caption: "No tracking. No account. Settings stay on your device."
5. **Dark theme** toolbar. Caption: "Matches light and dark themes."

Promotional images (optional): small tile 440×280 and marquee 1400×560, using the TubeSift mark and wordmark from `assets/brand/` only.

Store icon: `public/icons/128.png` (generated from `assets/brand/icon.svg`).

## Store submission checklist

- [ ] All items in [RELEASE_CHECKLIST.md](RELEASE_CHECKLIST.md) resolved, including brand clearance, compliance sign-off and live acceptance.
- [ ] Publisher contact email set in the developer dashboard and in PRIVACY.md.
- [ ] Privacy policy published at a public URL and entered.
- [ ] Support URL decided (if any) and set in `brand.supportUrl`; rebuild.
- [ ] Screenshots captured per the plan above.
- [ ] Package `tubesift-extension-1.0.0-chrome.zip` built from a clean checkout with `npm ci && npm run check && npm run zip`.
- [ ] Listing text pasted from this file; "YouTube" count re-checked.
- [ ] Privacy practices completed as above.
- [ ] Visibility chosen (consider Unlisted or a trusted-tester group first).
