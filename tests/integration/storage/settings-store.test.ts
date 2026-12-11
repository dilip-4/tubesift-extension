import { describe, expect, it, vi } from 'vitest';
import { NO_FILTERS } from '@/core/filtering/filter';
import { DEFAULT_SETTINGS } from '@/core/settings/schema';
import { SETTINGS_KEY, SettingsStore } from '@/storage/settings-store';
import { FakeStorageArea } from '../../fixtures/fake-storage';

describe('SettingsStore', () => {
  it('returns defaults when nothing is stored', async () => {
    const store = new SettingsStore(new FakeStorageArea());
    expect(await store.load()).toEqual(DEFAULT_SETTINGS);
  });

  it('validates stored data field by field and reports issues without data', async () => {
    const area = new FakeStorageArea();
    area.data.set(SETTINGS_KEY, { schemaVersion: 1, enabled: 'yes', defaultSort: 'views-desc' });
    const issues: string[] = [];
    const store = new SettingsStore(area, (m) => issues.push(m));
    const settings = await store.load();
    expect(settings.enabled).toBe(true);
    expect(settings.defaultSort).toBe('views-desc');
    expect(issues).toEqual(['Invalid value for "enabled"; using the default.']);
  });

  it('falls back to defaults when storage cannot be read', async () => {
    const area = new FakeStorageArea();
    area.failReads = true;
    const issues: string[] = [];
    const store = new SettingsStore(area, (m) => issues.push(m));
    expect(await store.load()).toEqual(DEFAULT_SETTINGS);
    expect(issues).toHaveLength(1);
  });

  it('stores validated updates and notifies subscribers', async () => {
    const area = new FakeStorageArea();
    const store = new SettingsStore(area);
    await store.load();
    const listener = vi.fn();
    store.subscribe(listener);
    expect(await store.update({ autoReapply: true, appearance: 'dark' })).toBe(true);
    expect(area.data.get(SETTINGS_KEY)).toMatchObject({ autoReapply: true, appearance: 'dark' });
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('never stores remembered filters while remembering is off', async () => {
    const area = new FakeStorageArea();
    const store = new SettingsStore(area);
    await store.load();
    await store.update({ lastFilters: { ...NO_FILTERS, minViews: 10 } });
    expect(area.data.get(SETTINGS_KEY)).toMatchObject({ lastFilters: null });
  });

  it('keeps the change in memory and reports false when saving fails', async () => {
    const area = new FakeStorageArea();
    area.failWrites = true;
    const store = new SettingsStore(area, () => undefined);
    await store.load();
    expect(await store.update({ enabled: false })).toBe(false);
    expect(store.settings.enabled).toBe(false);
  });

  it('follows changes made in other contexts and stops after dispose', async () => {
    const area = new FakeStorageArea();
    const store = new SettingsStore(area);
    await store.load();
    store.watch();
    store.watch();
    expect(area.listeners.size).toBe(1);
    area.externalWrite(SETTINGS_KEY, { ...DEFAULT_SETTINGS, enabled: false });
    expect(store.settings.enabled).toBe(false);
    area.externalWrite('unrelated', 1);
    store.dispose();
    expect(area.listeners.size).toBe(0);
  });

  it('reset restores defaults but keeps onboarding dismissed', async () => {
    const area = new FakeStorageArea();
    const store = new SettingsStore(area);
    await store.load();
    await store.update({ onboardingDismissed: true, defaultSort: 'date-desc', autoReapply: true });
    await store.reset();
    expect(store.settings).toEqual({ ...DEFAULT_SETTINGS, onboardingDismissed: true });
  });

  it('does not notify when nothing changed', async () => {
    const store = new SettingsStore(new FakeStorageArea());
    await store.load();
    const listener = vi.fn();
    store.subscribe(listener);
    await store.update({ enabled: true });
    expect(listener).not.toHaveBeenCalled();
  });
});
