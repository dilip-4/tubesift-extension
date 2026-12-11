import { StrictMode, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import type { PageController, PageState } from '@/application/page-controller';
import { themeStylesheet, type ColorScheme } from '@/branding/css-variables';
import { Toolbar } from './Toolbar';
import { ToolbarErrorBoundary } from './ToolbarErrorBoundary';
import toolbarCss from './toolbar.css?inline';

export const TOOLBAR_HOST_TAG = 'tubesift-toolbar';

/** Keyboard events stop at the toolbar so typing in it never triggers YouTube's shortcuts. */
const ISOLATED_EVENTS = ['keydown', 'keyup', 'keypress'] as const;

export interface DarkModeSource {
  subscribe(listener: () => void): () => void;
  /** Whether the page around the toolbar is dark (used for the "System" appearance). */
  isDark(): boolean;
}

export interface MountedToolbar {
  readonly host: HTMLElement;
  unmount(): void;
}

type ToolbarController = Pick<PageController, 'subscribe' | 'getState'> &
  Parameters<typeof Toolbar>[0]['commands'];

export function schemeFor(state: PageState, pageIsDark: boolean): ColorScheme {
  const appearance = state.settings.appearance;
  if (appearance === 'system') return pageIsDark ? 'dark' : 'light';
  return appearance;
}

function ToolbarApp({
  controller,
  darkMode,
}: {
  controller: ToolbarController;
  darkMode: DarkModeSource;
}) {
  const state = useSyncExternalStore(
    (listener) => controller.subscribe(listener),
    () => controller.getState(),
  );
  const pageIsDark = useSyncExternalStore(
    (listener) => darkMode.subscribe(listener),
    () => darkMode.isDark(),
  );
  return <Toolbar state={state} commands={controller} scheme={schemeFor(state, pageIsDark)} />;
}

/**
 * Inserts the toolbar directly after `anchor` (YouTube's search header, outside the results list)
 * inside an open shadow root (style isolation, not secrecy). Removes any stale toolbar first, so it is never injected twice.
 */
export function mountToolbar(
  anchor: Element,
  controller: ToolbarController,
  darkMode: DarkModeSource,
  onError?: (error: unknown) => void,
): MountedToolbar {
  const doc = anchor.ownerDocument;
  for (const stale of doc.querySelectorAll(TOOLBAR_HOST_TAG)) stale.remove();

  const host = doc.createElement(TOOLBAR_HOST_TAG);
  const shadow = host.attachShadow({ mode: 'open' });
  const style = doc.createElement('style');
  style.textContent = `${themeStylesheet('.ts-root')}\n${toolbarCss}`;
  const container = doc.createElement('div');
  shadow.append(style, container);

  const stop = (event: Event): void => {
    event.stopPropagation();
  };
  for (const type of ISOLATED_EVENTS) host.addEventListener(type, stop);

  anchor.after(host);
  const root = createRoot(container);
  root.render(
    <StrictMode>
      <ToolbarErrorBoundary
        onCrash={(error) => {
          onError?.(error);
          // Pausing restores YouTube's original order and visibility.
          controller.pause();
        }}
      >
        <ToolbarApp controller={controller} darkMode={darkMode} />
      </ToolbarErrorBoundary>
    </StrictMode>,
  );

  let mounted = true;
  return {
    host,
    unmount() {
      if (!mounted) return;
      mounted = false;
      root.unmount();
      for (const type of ISOLATED_EVENTS) host.removeEventListener(type, stop);
      host.remove();
    },
  };
}
