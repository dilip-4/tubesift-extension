/**
 * YouTube SPA navigation signals, observed 2026-12-11 (docs/FEASIBILITY.md §4.5):
 *
 * - New search, chip change, click into a video: `yt-navigate-start` → `yt-navigate-finish`.
 * - Browser Back/Forward: `popstate` → `yt-navigate-finish` (no `yt-navigate-start`).
 *
 * `leave` fires synchronously in the capture phase, before YouTube re-stamps its recycled result
 * elements, so TubeSift can remove its modifications first. `enter` fires once the new page is
 * ready. These are DOM events, so they reach the content script's isolated world.
 */
export interface NavigationListener {
  leave(reason: 'navigate-start' | 'popstate'): void;
  enter(url: string): void;
}

export function watchNavigation(
  win: Window,
  listener: NavigationListener,
  signal: AbortSignal,
): void {
  const doc = win.document;
  doc.addEventListener(
    'yt-navigate-start',
    () => {
      listener.leave('navigate-start');
    },
    { capture: true, signal },
  );
  win.addEventListener(
    'popstate',
    () => {
      listener.leave('popstate');
    },
    { capture: true, signal },
  );
  doc.addEventListener(
    'yt-navigate-finish',
    () => {
      listener.enter(win.location.href);
    },
    { signal },
  );
}
