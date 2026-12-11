/**
 * Single source of truth for product identity.
 *
 * Brand availability and trademark clearance are pending (see docs/RELEASE_CHECKLIST.md).
 * Everything user-visible that names the product must read from here so a rename is a
 * one-file change. Do not add "YouTube" to `name` or `storeTitle`: YouTube's branding
 * guidelines prohibit using it in an application's overall name (docs/FEASIBILITY.md §3, P1).
 */
export const brand = {
  name: 'TubeSift',
  storeTitle: 'TubeSift – Sort & Filter Video Search Results',
  tagline: 'Less noise. Better videos.',
  shortDescription:
    'Sort and filter the YouTube search results already loaded on the page. Local processing, no tracking.',
  publisher: 'Dilip',
  privacyLine: 'Local processing. No tracking. No account required.',
  independenceNotice:
    'TubeSift is an independent product and is not affiliated with, endorsed by, or sponsored by YouTube or Google.',
  /**
   * Public issue tracker or support page. `null` until a real URL exists; the popup hides the
   * "Report an issue" link while this is null (no placeholder links).
   */
  supportUrl: null as string | null,
} as const;

/** Design tokens shared by the injected toolbar and the popup. */
export const tokens = {
  color: {
    /** Brand red, used in the icon artwork. */
    accent: '#d6452f',
    /** Slightly darker red for UI text and buttons: meets WCAG AA (4.5:1) on light surfaces. */
    accentUi: '#c73e29',
    accentHover: '#bb3622',
    accentContrastText: '#ffffff',
    /** Accent variants readable on the dark surfaces. */
    accentOnDark: '#ff7a63',
    accentOnDarkHover: '#ff9583',
    light: {
      surface: '#ffffff',
      surfaceRaised: '#f6f7f8',
      border: '#dcdfe3',
      text: '#16181b',
      textMuted: '#5b6169',
      focus: '#1a5fd0',
      danger: '#b3261e',
    },
    dark: {
      surface: '#181a1d',
      surfaceRaised: '#22252a',
      border: '#3a3f46',
      text: '#eef0f2',
      textMuted: '#a7adb5',
      focus: '#8ab4f8',
      danger: '#f2b8b5',
    },
  },
  font: {
    family: '"Roboto", "Segoe UI", system-ui, -apple-system, sans-serif',
    sizeSm: '12px',
    sizeMd: '14px',
    sizeLg: '16px',
  },
  radius: { sm: '6px', md: '10px', pill: '999px' },
  space: { xs: '4px', sm: '8px', md: '12px', lg: '16px' },
} as const;
