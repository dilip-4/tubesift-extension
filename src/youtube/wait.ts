/**
 * Resolves with the first element matching `selector`, waiting (bounded) for YouTube to render it.
 * Resolves null on timeout or abort. Uses a MutationObserver rather than polling.
 */
export function waitForElement(
  root: ParentNode & Node,
  selector: string,
  { timeoutMs, signal }: { timeoutMs: number; signal: AbortSignal },
): Promise<Element | null> {
  const existing = root.querySelector(selector);
  if (existing) return Promise.resolve(existing);
  if (signal.aborted) return Promise.resolve(null);

  return new Promise((resolve) => {
    const finish = (value: Element | null): void => {
      observer.disconnect();
      clearTimeout(timer);
      signal.removeEventListener('abort', onAbort);
      resolve(value);
    };
    const onAbort = (): void => {
      finish(null);
    };
    const observer = new MutationObserver(() => {
      const found = root.querySelector(selector);
      if (found) finish(found);
    });
    const timer = setTimeout(() => {
      finish(null);
    }, timeoutMs);
    signal.addEventListener('abort', onAbort);
    observer.observe(root, { childList: true, subtree: true });
  });
}
