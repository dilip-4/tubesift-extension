import { act } from 'react';
import { afterEach, describe, expect, it } from 'vitest';
import { brand } from '@/branding/brand';
import { DEFAULT_SETTINGS } from '@/core/settings/schema';
import { SETTINGS_KEY, SettingsStore } from '@/storage/settings-store';
import { PopupApp, type ColorSchemeSource } from '@/ui/popup/PopupApp';
import { FakeStorageArea } from '../../fixtures/fake-storage';
import { button, changeValue, click, control, render, type Rendered } from './render';

const lightSystem: ColorSchemeSource = {
  subscribe: () => () => undefined,
  prefersDark: () => false,
};
const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

let view: Rendered | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

async function open(stored?: unknown, system = lightSystem) {
  const area = new FakeStorageArea();
  if (stored !== undefined) area.data.set(SETTINGS_KEY, stored);
  const store = new SettingsStore(area);
  view = render(<PopupApp version="9.8.7" store={store} systemScheme={system} />);
  await flush();
  return { area, store, container: view.container };
}

describe('PopupApp', () => {
  it('shows branding, version and privacy information, with no placeholder links', async () => {
    const { container } = await open();
    expect(container.querySelector('h1')?.textContent).toBe(brand.name);
    expect(container.textContent).toContain('Version 9.8.7');
    expect(container.textContent).toContain('Local processing. No tracking. No account required.');
    expect(container.textContent).toContain(brand.independenceNotice);
    expect(brand.supportUrl).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });

  it('shows stored settings once loaded', async () => {
    const { container } = await open({
      ...DEFAULT_SETTINGS,
      enabled: false,
      defaultSort: 'date-desc',
    });
    expect((control(container, 'Enable TubeSift') as HTMLInputElement).checked).toBe(false);
    expect(control(container, 'Default sorting').value).toBe('date-desc');
    expect(control(container, 'Enable TubeSift').getAttribute('role')).toBe('switch');
  });

  it('saves every control to storage', async () => {
    const { area, container } = await open();
    click(control(container, 'Enable TubeSift'));
    changeValue(control(container, 'Default sorting'), 'views-desc');
    click(control(container, 'Remember last-used filters'));
    click(control(container, 'Automatically reapply sorting'));
    click(control(container, 'Dark'));
    await flush();
    expect(area.data.get(SETTINGS_KEY)).toEqual({
      ...DEFAULT_SETTINGS,
      enabled: false,
      defaultSort: 'views-desc',
      rememberFilters: true,
      autoReapply: true,
      appearance: 'dark',
    });
    expect(container.querySelector('[role="status"]')?.textContent).toBe('Saved.');
    expect(container.querySelector('main')?.getAttribute('data-theme')).toBe('dark');
  });

  it('auto-reapply is off by default and explains why', async () => {
    const { container } = await open();
    const checkbox = control(container, 'Automatically reapply sorting') as HTMLInputElement;
    expect(checkbox.checked).toBe(false);
    const hint = container.querySelector(
      `[id="${checkbox.getAttribute('aria-describedby') ?? ''}"]`,
    );
    expect(hint?.textContent).toContain('don’t move while you scroll');
  });

  it('turning off "remember filters" also forgets the saved filters', async () => {
    const { area, container } = await open({
      ...DEFAULT_SETTINGS,
      rememberFilters: true,
      lastFilters: {
        minViews: 5,
        maxViews: null,
        minDurationSeconds: null,
        maxDurationSeconds: null,
        hideShorts: false,
        hideLive: false,
        hideUpcoming: false,
        includeUnknown: true,
      },
    });
    click(control(container, 'Remember last-used filters'));
    await flush();
    expect(area.data.get(SETTINGS_KEY)).toMatchObject({
      rememberFilters: false,
      lastFilters: null,
    });
  });

  it('resets settings to defaults', async () => {
    const { area, container } = await open({
      ...DEFAULT_SETTINGS,
      autoReapply: true,
      appearance: 'light',
    });
    click(button(container, 'Reset settings'));
    await flush();
    expect(area.data.get(SETTINGS_KEY)).toEqual(DEFAULT_SETTINGS);
    expect(container.textContent).toContain('Settings reset to defaults.');
    expect(button(container, 'Reset settings').disabled).toBe(true);
  });

  it('reports a failed save', async () => {
    const { area, container } = await open();
    area.failWrites = true;
    click(control(container, 'Automatically reapply sorting'));
    await flush();
    expect(container.textContent).toContain('Couldn’t save settings.');
  });

  it('follows the system colour scheme for the System appearance', async () => {
    const { container } = await open(undefined, {
      subscribe: () => () => undefined,
      prefersDark: () => true,
    });
    expect(container.querySelector('main')?.getAttribute('data-theme')).toBe('dark');
  });
});
