import type { StorageAreaLike } from '@/storage/settings-store';

type ChangeListener = (changes: Record<string, { newValue?: unknown }>) => void;

/**
 * In-memory stand-in for chrome.storage.local. Values are structured-cloned like the real API, and
 * `onChanged` fires for every write (as Chrome does, in every extension context).
 */
export class FakeStorageArea implements StorageAreaLike {
  readonly data = new Map<string, unknown>();
  readonly listeners = new Set<ChangeListener>();
  failReads = false;
  failWrites = false;
  writes = 0;

  readonly onChanged = {
    addListener: (listener: ChangeListener) => {
      this.listeners.add(listener);
    },
    removeListener: (listener: ChangeListener) => {
      this.listeners.delete(listener);
    },
  };

  get(key: string): Promise<Record<string, unknown>> {
    if (this.failReads) return Promise.reject(new Error('read failed'));
    return Promise.resolve(
      this.data.has(key) ? { [key]: structuredClone(this.data.get(key)) } : {},
    );
  }

  set(items: Record<string, unknown>): Promise<void> {
    if (this.failWrites) return Promise.reject(new Error('write failed'));
    this.writes += 1;
    const changes: Record<string, { newValue?: unknown }> = {};
    for (const [key, value] of Object.entries(items)) {
      this.data.set(key, structuredClone(value));
      changes[key] = { newValue: structuredClone(value) };
    }
    for (const listener of this.listeners) listener(changes);
    return Promise.resolve();
  }

  /** Simulates a write from another extension context (e.g. the popup). */
  externalWrite(key: string, value: unknown): void {
    this.data.set(key, structuredClone(value));
    for (const listener of this.listeners)
      listener({ [key]: { newValue: structuredClone(value) } });
  }
}
