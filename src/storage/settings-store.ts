import { DEFAULT_SETTINGS, parseSettings, type Settings } from '@/core/settings/schema';

/** Storage key for the global preferences object (the only thing TubeSift stores). */
export const SETTINGS_KEY = 'settings';

/** The subset of `chrome.storage.local` TubeSift uses; injectable for tests. */
export interface StorageAreaLike {
  get(key: string): Promise<Record<string, unknown>>;
  set(items: Record<string, unknown>): Promise<void>;
  readonly onChanged: {
    addListener(callback: (changes: Record<string, { newValue?: unknown }>) => void): void;
    removeListener(callback: (changes: Record<string, { newValue?: unknown }>) => void): void;
  };
}

export type SettingsPatch = Partial<Omit<Settings, 'schemaVersion'>>;
type Listener = (settings: Settings) => void;

/**
 * Validated access to the stored preferences. Reads never throw: invalid or unreadable data falls
 * back to defaults (field by field where possible). Writes are validated before they are stored,
 * and changes made in another context (popup ↔ tabs) are picked up through `onChanged`.
 */
export class SettingsStore {
  private current: Settings = DEFAULT_SETTINGS;
  private readonly listeners = new Set<Listener>();
  private readonly onStorageChanged = (changes: Record<string, { newValue?: unknown }>): void => {
    const change = changes[SETTINGS_KEY];
    if (!change) return;
    this.replace(parseSettings(change.newValue).settings);
  };
  private watching = false;

  constructor(
    private readonly area: StorageAreaLike,
    /** Receives short, data-free descriptions of problems (never user data). */
    private readonly reportIssue: (message: string) => void = () => undefined,
  ) {}

  get settings(): Settings {
    return this.current;
  }

  async load(): Promise<Settings> {
    try {
      const stored = await this.area.get(SETTINGS_KEY);
      const { settings, issues } = parseSettings(stored[SETTINGS_KEY]);
      for (const issue of issues) this.reportIssue(issue);
      this.replace(settings);
    } catch {
      this.reportIssue('Settings could not be read; using defaults.');
      this.replace(DEFAULT_SETTINGS);
    }
    return this.current;
  }

  /** Applies a change immediately in memory, then stores it. Resolves false if storing failed. */
  async update(patch: SettingsPatch): Promise<boolean> {
    const next = parseSettings({ ...this.current, ...patch }).settings;
    this.replace(next);
    try {
      await this.area.set({ [SETTINGS_KEY]: next });
      return true;
    } catch {
      this.reportIssue('Settings could not be saved.');
      return false;
    }
  }

  /** Restores default preferences. The onboarding note stays dismissed once dismissed. */
  reset(): Promise<boolean> {
    return this.update({
      ...DEFAULT_SETTINGS,
      onboardingDismissed: this.current.onboardingDismissed,
    });
  }

  /** Starts following changes made in other extension contexts. Idempotent. */
  watch(): void {
    if (this.watching) return;
    this.watching = true;
    this.area.onChanged.addListener(this.onStorageChanged);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  dispose(): void {
    try {
      if (this.watching) this.area.onChanged.removeListener(this.onStorageChanged);
    } catch {
      // The extension context may already be invalidated; nothing is left to detach then.
    }
    this.watching = false;
    this.listeners.clear();
  }

  private replace(next: Settings): void {
    if (JSON.stringify(next) === JSON.stringify(this.current)) return;
    this.current = next;
    for (const listener of this.listeners) listener(next);
  }
}
