import { useEffect, useId, useState, useSyncExternalStore } from 'react';
import { brand } from '@/branding/brand';
import type { ColorScheme } from '@/branding/css-variables';
import {
  APPEARANCES,
  DEFAULT_SETTINGS,
  isAppearance,
  type Appearance,
  type Settings,
} from '@/core/settings/schema';
import { isSortMode, SORT_MODES } from '@/core/sorting/sort';
import type { SettingsPatch, SettingsStore } from '@/storage/settings-store';
import { BrandMark } from '../shared/BrandMark';
import { SORT_LABELS } from '../shared/format';

export interface ColorSchemeSource {
  subscribe(listener: () => void): () => void;
  prefersDark(): boolean;
}

interface PopupAppProps {
  readonly version: string;
  readonly store: SettingsStore;
  readonly systemScheme: ColorSchemeSource;
}

const APPEARANCE_LABELS: Readonly<Record<Appearance, string>> = {
  system: 'System',
  light: 'Light',
  dark: 'Dark',
};

type Status = { kind: 'saved' | 'reset' | 'failed'; at: number } | null;

/** Settings popup. Every control reads from and writes to the validated SettingsStore. */
export function PopupApp({ version, store, systemScheme }: PopupAppProps) {
  const ids = useId();
  const [loaded, setLoaded] = useState(false);
  const [status, setStatus] = useState<Status>(null);
  const settings = useSyncExternalStore(
    (listener) => store.subscribe(listener),
    () => store.settings,
  );
  const prefersDark = useSyncExternalStore(
    (listener) => systemScheme.subscribe(listener),
    () => systemScheme.prefersDark(),
  );

  useEffect(() => {
    let cancelled = false;
    void store.load().then(() => {
      if (!cancelled) setLoaded(true);
    });
    store.watch();
    return () => {
      cancelled = true;
    };
  }, [store]);

  const save = (patch: SettingsPatch): void => {
    void store.update(patch).then((ok) => {
      setStatus({ kind: ok ? 'saved' : 'failed', at: Date.now() });
    });
  };

  const scheme: ColorScheme =
    settings.appearance === 'system' ? (prefersDark ? 'dark' : 'light') : settings.appearance;
  const disabled = !loaded;

  return (
    <main className="popup" data-theme={scheme}>
      <header className="popup__header">
        <BrandMark size={32} />
        <div>
          <h1 className="popup__title">{brand.name}</h1>
          <p className="popup__version">Version {version}</p>
        </div>
      </header>
      <p className="popup__tagline">{brand.tagline}</p>

      <form
        className="popup__settings"
        aria-label="Settings"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        <CheckboxRow
          asSwitch
          label={`Enable ${brand.name}`}
          hint="When off, search pages are left exactly as YouTube shows them."
          checked={settings.enabled}
          disabled={disabled}
          onChange={(checked) => {
            save({ enabled: checked });
          }}
        />

        <div className="popup__row popup__row--stack">
          <label className="popup__label" htmlFor={`${ids}-sort`}>
            Default sorting
          </label>
          <select
            id={`${ids}-sort`}
            className="popup__select"
            value={settings.defaultSort}
            disabled={disabled}
            onChange={(event) => {
              if (isSortMode(event.target.value)) save({ defaultSort: event.target.value });
            }}
          >
            {SORT_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {SORT_LABELS[mode]}
              </option>
            ))}
          </select>
        </div>

        <CheckboxRow
          label="Remember last-used filters"
          hint="Applies your last filters to new searches. Only the filter values are saved."
          checked={settings.rememberFilters}
          disabled={disabled}
          onChange={(checked) => {
            save(
              checked ? { rememberFilters: true } : { rememberFilters: false, lastFilters: null },
            );
          }}
        />
        <CheckboxRow
          label="Automatically reapply sorting to new results"
          hint="Off by default, so results don’t move while you scroll."
          checked={settings.autoReapply}
          disabled={disabled}
          onChange={(checked) => {
            save({ autoReapply: checked });
          }}
        />

        <fieldset className="popup__row popup__row--stack popup__fieldset" disabled={disabled}>
          <legend className="popup__label">Appearance</legend>
          <div className="popup__segmented">
            {APPEARANCES.map((appearance) => (
              <label key={appearance} className="popup__radio">
                <input
                  type="radio"
                  name={`${ids}-appearance`}
                  value={appearance}
                  checked={settings.appearance === appearance}
                  onChange={(event) => {
                    if (isAppearance(event.target.value)) save({ appearance: event.target.value });
                  }}
                />
                <span>{APPEARANCE_LABELS[appearance]}</span>
              </label>
            ))}
          </div>
          <span className="popup__hint">System follows YouTube’s theme on search pages.</span>
        </fieldset>

        <div className="popup__actions">
          <button
            type="button"
            className="popup__button"
            disabled={disabled || isDefault(settings)}
            onClick={() => {
              void store.reset().then((ok) => {
                setStatus({ kind: ok ? 'reset' : 'failed', at: Date.now() });
              });
            }}
          >
            Reset settings
          </button>
          <p className="popup__status" role="status">
            {status?.kind === 'saved' && 'Saved.'}
            {status?.kind === 'reset' && 'Settings reset to defaults.'}
            {status?.kind === 'failed' && 'Couldn’t save settings. Please try again.'}
          </p>
        </div>
      </form>

      <section className="popup__privacy" aria-label="Privacy">
        <p className="popup__privacy-line">{brand.privacyLine}</p>
        <p className="popup__notice">
          {brand.name} only reads the search results already on your screen and stores nothing but
          these preferences on this device.
        </p>
        <p className="popup__notice">{brand.independenceNotice}</p>
        {brand.supportUrl !== null && (
          <a className="popup__link" href={brand.supportUrl} target="_blank" rel="noreferrer">
            Report an issue
          </a>
        )}
      </section>
    </main>
  );
}

function CheckboxRow({
  asSwitch = false,
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  asSwitch?: boolean;
  label: string;
  hint: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="popup__row popup__row--check">
      <input
        id={id}
        type="checkbox"
        role={asSwitch ? 'switch' : undefined}
        checked={checked}
        disabled={disabled}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <span>
        <label className="popup__label" htmlFor={id}>
          {label}
        </label>
        <span id={`${id}-hint`} className="popup__hint">
          {hint}
        </span>
      </span>
    </div>
  );
}

function isDefault(settings: Settings): boolean {
  return (
    settings.enabled === DEFAULT_SETTINGS.enabled &&
    settings.defaultSort === DEFAULT_SETTINGS.defaultSort &&
    settings.rememberFilters === DEFAULT_SETTINGS.rememberFilters &&
    settings.autoReapply === DEFAULT_SETTINGS.autoReapply &&
    settings.appearance === DEFAULT_SETTINGS.appearance
  );
}
