import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { PageState } from '@/application/page-controller';
import { DEFAULT_SETTINGS } from '@/core/settings/schema';
import { mountToolbar, schemeFor, TOOLBAR_HOST_TAG, type DarkModeSource } from '@/ui/toolbar/mount';
import { yt } from '@/youtube/selectors';
import { mount, searchPage, section, video } from '../../fixtures/youtube-dom';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const STATE: PageState = {
  phase: 'waiting',
  session: null,
  settings: DEFAULT_SETTINGS,
  showOnboarding: false,
  localeSupported: true,
  canSort: true,
};

function controllerStub() {
  return {
    subscribe: () => () => undefined,
    getState: () => STATE,
    setSort: vi.fn(),
    applyFilters: vi.fn(),
    clearFilters: vi.fn(),
    removeFilter: vi.fn(),
    setHideShorts: vi.fn(),
    resetAll: vi.fn(),
    reapply: vi.fn(),
    pause: vi.fn(),
    resume: vi.fn(),
    retry: vi.fn(),
    dismissOnboarding: vi.fn(),
  };
}

const light: DarkModeSource = { subscribe: () => () => undefined, isDark: () => false };

afterEach(() => {
  document.body.innerHTML = '';
});

describe('mountToolbar', () => {
  it('inserts one toolbar right after the search header, outside the results list', () => {
    const list = mount(searchPage([section([video({ id: 'vid0000000A' })])]));
    const header = document.querySelector(yt.searchHeader);
    if (!header) throw new Error('no header');
    const listBefore = list.outerHTML;

    let first: ReturnType<typeof mountToolbar> | undefined;
    act(() => {
      first = mountToolbar(header, controllerStub(), light);
    });
    expect(header.nextElementSibling?.tagName).toBe(TOOLBAR_HOST_TAG.toUpperCase());
    expect(list.contains(first?.host ?? null)).toBe(false);
    expect(list.outerHTML).toBe(listBefore);

    act(() => {
      mountToolbar(header, controllerStub(), light);
    });
    expect(document.querySelectorAll(TOOLBAR_HOST_TAG)).toHaveLength(1);
    expect(first?.host.isConnected).toBe(false);
  });

  it('keeps keyboard events inside the toolbar so YouTube shortcuts do not fire', () => {
    mount(searchPage([section([])]));
    const header = document.querySelector(yt.searchHeader);
    if (!header) throw new Error('no header');
    let toolbar: ReturnType<typeof mountToolbar> | undefined;
    act(() => {
      toolbar = mountToolbar(header, controllerStub(), light);
    });
    const onDocument = vi.fn();
    document.addEventListener('keydown', onDocument);
    toolbar?.host.dispatchEvent(
      new KeyboardEvent('keydown', { key: '/', bubbles: true, composed: true }),
    );
    expect(onDocument).not.toHaveBeenCalled();
    header.dispatchEvent(new KeyboardEvent('keydown', { key: '/', bubbles: true }));
    expect(onDocument).toHaveBeenCalledOnce();
    document.removeEventListener('keydown', onDocument);
  });

  it('unmount removes the host and is idempotent', () => {
    mount(searchPage([section([])]));
    const header = document.querySelector(yt.searchHeader);
    if (!header) throw new Error('no header');
    let toolbar: ReturnType<typeof mountToolbar> | undefined;
    act(() => {
      toolbar = mountToolbar(header, controllerStub(), light);
    });
    act(() => {
      toolbar?.unmount();
      toolbar?.unmount();
    });
    expect(document.querySelector(TOOLBAR_HOST_TAG)).toBeNull();
  });
});

describe('schemeFor', () => {
  it('follows YouTube for System, otherwise the chosen appearance', () => {
    expect(schemeFor(STATE, true)).toBe('dark');
    expect(schemeFor(STATE, false)).toBe('light');
    const light = { ...STATE, settings: { ...DEFAULT_SETTINGS, appearance: 'light' as const } };
    expect(schemeFor(light, true)).toBe('light');
    const dark = { ...STATE, settings: { ...DEFAULT_SETTINGS, appearance: 'dark' as const } };
    expect(schemeFor(dark, false)).toBe('dark');
  });
});
