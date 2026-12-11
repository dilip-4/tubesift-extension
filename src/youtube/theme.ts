/**
 * YouTube marks its dark theme with a `dark` attribute on <html> (observed 2026-12-11). TubeSift's
 * "System" appearance follows YouTube's own theme, so the toolbar matches the page around it.
 */
export function isYouTubeDark(doc: Document): boolean {
  return doc.documentElement.hasAttribute('dark');
}

/** Calls `onChange` whenever YouTube switches theme. Returns a function that stops watching. */
export function watchYouTubeTheme(doc: Document, onChange: (dark: boolean) => void): () => void {
  let last = isYouTubeDark(doc);
  const observer = new MutationObserver(() => {
    const dark = isYouTubeDark(doc);
    if (dark !== last) {
      last = dark;
      onChange(dark);
    }
  });
  observer.observe(doc.documentElement, { attributes: true, attributeFilter: ['dark'] });
  return () => {
    observer.disconnect();
  };
}
