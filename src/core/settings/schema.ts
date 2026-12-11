import type { FilterCriteria } from '../filtering/filter';
import { isSortMode, type SortMode } from '../sorting/sort';
import { parseFilterCriteria } from '../validation/filter-input';

/**
 * Global preferences persisted in chrome.storage.local.
 *
 * Never stored: search queries, browsing history, result collections, identity or auth data.
 * Per-search runtime state (current sort, current filters, pause) lives only in the tab.
 */
export const CURRENT_SETTINGS_VERSION = 1;

export const APPEARANCES = ['system', 'light', 'dark'] as const;
export type Appearance = (typeof APPEARANCES)[number];

export interface Settings {
  readonly schemaVersion: typeof CURRENT_SETTINGS_VERSION;
  /** Master switch: when false TubeSift leaves search pages untouched. */
  readonly enabled: boolean;
  /** Sort applied when a new search session starts. */
  readonly defaultSort: SortMode;
  /** Whether `lastFilters` is saved and restored for new searches. */
  readonly rememberFilters: boolean;
  /** Re-sort automatically when YouTube loads more results. Off by default (no reordering mid-scroll). */
  readonly autoReapply: boolean;
  readonly appearance: Appearance;
  readonly onboardingDismissed: boolean;
  /** Last applied filters; only kept when `rememberFilters` is true. */
  readonly lastFilters: FilterCriteria | null;
}

export const DEFAULT_SETTINGS: Settings = {
  schemaVersion: CURRENT_SETTINGS_VERSION,
  enabled: true,
  defaultSort: 'original',
  rememberFilters: false,
  autoReapply: false,
  appearance: 'system',
  onboardingDismissed: false,
  lastFilters: null,
};

export interface SettingsParseResult {
  readonly settings: Settings;
  /** Human-readable notes about fields that were invalid and replaced by defaults. */
  readonly issues: readonly string[];
}

/**
 * One step per schema version: `MIGRATIONS[n]` upgrades a version-n object to version n+1.
 * Version 0 is any object without `schemaVersion` (defensive: e.g. hand-edited storage).
 * Add a step here and bump CURRENT_SETTINGS_VERSION whenever the shape changes.
 */
const MIGRATIONS: Readonly<
  Record<number, (old: Record<string, unknown>) => Record<string, unknown>>
> = {
  0: (old) => ({ ...old, schemaVersion: 1 }),
};

/**
 * Turns untrusted stored data into valid Settings. Never throws: invalid fields fall back to their
 * defaults individually, so one corrupt value does not wipe the user's other preferences.
 */
export function parseSettings(raw: unknown): SettingsParseResult {
  if (raw === undefined || raw === null) return { settings: DEFAULT_SETTINGS, issues: [] };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    return { settings: DEFAULT_SETTINGS, issues: ['Stored settings were not an object; reset.'] };
  }

  const issues: string[] = [];
  let record: Record<string, unknown> = { ...(raw as Record<string, unknown>) };
  let version = readVersion(record.schemaVersion);

  if (version === null) {
    issues.push('Stored settings had an invalid schema version; reset.');
    return { settings: DEFAULT_SETTINGS, issues };
  }
  if (version > CURRENT_SETTINGS_VERSION) {
    // Written by a newer TubeSift (e.g. after a downgrade). Keep whatever still validates.
    issues.push(`Stored settings are from a newer version (${version}); unknown fields ignored.`);
    version = CURRENT_SETTINGS_VERSION;
  }
  while (version < CURRENT_SETTINGS_VERSION) {
    const migrate = MIGRATIONS[version];
    if (!migrate) {
      issues.push(`No migration from settings version ${version}; reset.`);
      return { settings: DEFAULT_SETTINGS, issues };
    }
    record = migrate(record);
    version += 1;
  }

  const pick = <T>(key: keyof Settings, valid: (v: unknown) => v is T, fallback: T): T => {
    const value = record[key];
    if (value === undefined) return fallback;
    if (valid(value)) return value;
    issues.push(`Invalid value for "${key}"; using the default.`);
    return fallback;
  };

  const rememberFilters = pick('rememberFilters', isBoolean, DEFAULT_SETTINGS.rememberFilters);
  let lastFilters: FilterCriteria | null = null;
  if (record.lastFilters !== undefined && record.lastFilters !== null) {
    lastFilters = parseFilterCriteria(record.lastFilters);
    if (lastFilters === null) issues.push('Invalid value for "lastFilters"; cleared.');
  }

  return {
    settings: {
      schemaVersion: CURRENT_SETTINGS_VERSION,
      enabled: pick('enabled', isBoolean, DEFAULT_SETTINGS.enabled),
      defaultSort: pick('defaultSort', isSortMode, DEFAULT_SETTINGS.defaultSort),
      rememberFilters,
      autoReapply: pick('autoReapply', isBoolean, DEFAULT_SETTINGS.autoReapply),
      appearance: pick('appearance', isAppearance, DEFAULT_SETTINGS.appearance),
      onboardingDismissed: pick(
        'onboardingDismissed',
        isBoolean,
        DEFAULT_SETTINGS.onboardingDismissed,
      ),
      // Remembered filters are meaningless (and should not linger) when remembering is off.
      lastFilters: rememberFilters ? lastFilters : null,
    },
    issues,
  };
}

function readVersion(value: unknown): number | null {
  if (value === undefined) return 0;
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 ? value : null;
}

function isBoolean(value: unknown): value is boolean {
  return typeof value === 'boolean';
}

export function isAppearance(value: unknown): value is Appearance {
  return typeof value === 'string' && (APPEARANCES as readonly string[]).includes(value);
}
