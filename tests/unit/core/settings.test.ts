import { describe, expect, it } from 'vitest';
import { NO_FILTERS } from '@/core/filtering/filter';
import {
  CURRENT_SETTINGS_VERSION,
  DEFAULT_SETTINGS,
  isAppearance,
  parseSettings,
} from '@/core/settings/schema';

describe('parseSettings', () => {
  it('returns defaults for empty storage', () => {
    expect(parseSettings(undefined)).toEqual({ settings: DEFAULT_SETTINGS, issues: [] });
    expect(parseSettings(null)).toEqual({ settings: DEFAULT_SETTINGS, issues: [] });
  });

  it('has privacy-preserving, non-surprising defaults', () => {
    expect(DEFAULT_SETTINGS).toEqual({
      schemaVersion: 1,
      enabled: true,
      defaultSort: 'original',
      rememberFilters: false,
      autoReapply: false,
      appearance: 'system',
      onboardingDismissed: false,
      lastFilters: null,
    });
  });

  it('accepts a fully valid current-version object unchanged', () => {
    const stored = {
      schemaVersion: CURRENT_SETTINGS_VERSION,
      enabled: false,
      defaultSort: 'views-desc',
      rememberFilters: true,
      autoReapply: true,
      appearance: 'dark',
      onboardingDismissed: true,
      lastFilters: { ...NO_FILTERS, minViews: 1000 },
    };
    expect(parseSettings(stored)).toEqual({ settings: stored, issues: [] });
  });

  it('replaces invalid fields individually and keeps valid ones', () => {
    const { settings, issues } = parseSettings({
      schemaVersion: 1,
      enabled: 'yes',
      defaultSort: 'likes-desc',
      appearance: 'neon',
      autoReapply: true,
    });
    expect(settings).toEqual({ ...DEFAULT_SETTINGS, autoReapply: true });
    expect(issues).toEqual([
      'Invalid value for "enabled"; using the default.',
      'Invalid value for "defaultSort"; using the default.',
      'Invalid value for "appearance"; using the default.',
    ]);
  });

  it('clears corrupt remembered filters', () => {
    const { settings, issues } = parseSettings({
      schemaVersion: 1,
      rememberFilters: true,
      lastFilters: { ...NO_FILTERS, minViews: 10, maxViews: 1 },
    });
    expect(settings.lastFilters).toBeNull();
    expect(settings.rememberFilters).toBe(true);
    expect(issues).toEqual(['Invalid value for "lastFilters"; cleared.']);
  });

  it('drops remembered filters when remembering is off', () => {
    const { settings } = parseSettings({
      schemaVersion: 1,
      rememberFilters: false,
      lastFilters: { ...NO_FILTERS, hideShorts: true },
    });
    expect(settings.lastFilters).toBeNull();
  });

  it('never persists unknown keys such as queries', () => {
    const { settings } = parseSettings({ schemaVersion: 1, lastQuery: 'secret search' });
    expect(settings).toEqual(DEFAULT_SETTINGS);
    expect(Object.keys(settings)).not.toContain('lastQuery');
  });

  describe('migrations', () => {
    it('migrates an unversioned (v0) object to the current version', () => {
      const { settings, issues } = parseSettings({ enabled: false, appearance: 'light' });
      expect(settings).toEqual({ ...DEFAULT_SETTINGS, enabled: false, appearance: 'light' });
      expect(settings.schemaVersion).toBe(CURRENT_SETTINGS_VERSION);
      expect(issues).toEqual([]);
    });

    it('keeps valid fields from a newer schema version and reports it', () => {
      const { settings, issues } = parseSettings({
        schemaVersion: 99,
        enabled: false,
        futureField: 1,
      });
      expect(settings).toEqual({ ...DEFAULT_SETTINGS, enabled: false });
      expect(issues).toEqual([
        'Stored settings are from a newer version (99); unknown fields ignored.',
      ]);
    });

    it.each([
      ['zero', 0],
      ['negative', -1],
      ['fractional', 1.5],
      ['string', '1'],
    ])('resets on an invalid (%s) schema version', (_label, schemaVersion) => {
      expect(parseSettings({ schemaVersion, enabled: false })).toEqual({
        settings: DEFAULT_SETTINGS,
        issues: ['Stored settings had an invalid schema version; reset.'],
      });
    });
  });

  it.each([
    ['array', []],
    ['string', 'settings'],
    ['number', 42],
  ])('resets non-object storage (%s)', (_label, raw) => {
    expect(parseSettings(raw)).toEqual({
      settings: DEFAULT_SETTINGS,
      issues: ['Stored settings were not an object; reset.'],
    });
  });

  it('does not mutate its input', () => {
    const stored = { enabled: false };
    parseSettings(stored);
    expect(stored).toEqual({ enabled: false });
  });
});

describe('isAppearance', () => {
  it('accepts only known appearances', () => {
    expect(isAppearance('system')).toBe(true);
    expect(isAppearance('light')).toBe(true);
    expect(isAppearance('dark')).toBe(true);
    expect(isAppearance('auto')).toBe(false);
    expect(isAppearance(null)).toBe(false);
  });
});
