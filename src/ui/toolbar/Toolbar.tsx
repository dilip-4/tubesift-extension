import { useId, useRef, useState } from 'react';
import type { PageController, PageState } from '@/application/page-controller';
import { brand } from '@/branding/brand';
import type { ColorScheme } from '@/branding/css-variables';
import { countActiveFilters, listActiveFilters } from '@/core/filtering/filter';
import { isSortMode, SORT_MODES } from '@/core/sorting/sort';
import { BrandMark } from '../shared/BrandMark';
import {
  counterText,
  filterChipLabel,
  LOCAL_ONLY_EXPLANATION,
  notices,
  ONBOARDING_MESSAGE,
  SORT_LABELS,
  type NoticeAction,
} from '../shared/format';
import { FilterPanel } from './FilterPanel';

/** The controller commands the toolbar uses (a subset, so tests can pass a stub). */
export type ToolbarCommands = Pick<
  PageController,
  | 'setSort'
  | 'applyFilters'
  | 'clearFilters'
  | 'removeFilter'
  | 'setHideShorts'
  | 'resetAll'
  | 'reapply'
  | 'pause'
  | 'resume'
  | 'retry'
  | 'dismissOnboarding'
>;

interface ToolbarProps {
  readonly state: PageState;
  readonly commands: ToolbarCommands;
  readonly scheme: ColorScheme;
}

/**
 * The toolbar injected under YouTube's search filters. Presentational: it renders PageState and
 * calls controller commands; all sorting, filtering and validation logic lives elsewhere.
 */
export function Toolbar({ state, commands, scheme }: ToolbarProps) {
  const ids = useId();
  const [panelOpen, setPanelOpen] = useState(false);
  const [panelKey, setPanelKey] = useState(0);
  const [infoOpen, setInfoOpen] = useState(false);
  const filtersButton = useRef<HTMLButtonElement>(null);
  const infoButton = useRef<HTMLButtonElement>(null);

  if (state.phase === 'inactive') return null;

  const snapshot = state.session;
  const active = state.phase === 'active' && snapshot !== null;
  const paused = snapshot?.status === 'paused';
  const broken = snapshot?.status === 'error' || snapshot?.status === 'unreadable';
  const controlsDisabled = !active || paused || broken;
  const filters = snapshot?.filters ?? null;
  const filterCount = filters ? countActiveFilters(filters) : 0;
  const chips = filters ? listActiveFilters(filters) : [];
  const panelId = `${ids}-panel`;
  const infoId = `${ids}-info`;
  const resetHintId = `${ids}-reset-hint`;

  const closePanel = (): void => {
    setPanelOpen(false);
    filtersButton.current?.focus();
  };

  const runAction = (action: NoticeAction): void => {
    switch (action) {
      case 'reapply':
        commands.reapply();
        break;
      case 'retry':
        commands.retry();
        break;
      case 'resume':
        commands.resume();
        break;
      case 'clear-filters':
        commands.clearFilters();
        break;
    }
  };

  const statusText =
    state.phase === 'waiting'
      ? 'Looking for loaded results…'
      : snapshot
        ? `${counterText(snapshot)} · Local results only`
        : '';

  return (
    <div className="ts-root" data-theme={scheme}>
      <section className="ts-bar" aria-label={`${brand.name} sort and filter`}>
        <span className="ts-brand">
          <BrandMark size={18} />
          <span className="ts-brand__name">{brand.name}</span>
        </span>

        <label className="ts-sort">
          <span className="ts-sort__label">Sort by</span>
          <select
            className="ts-select"
            value={snapshot?.sortMode ?? 'original'}
            disabled={controlsDisabled || !state.canSort}
            title={state.canSort ? undefined : 'Sorting needs a newer version of Chrome.'}
            onChange={(event) => {
              if (isSortMode(event.target.value)) commands.setSort(event.target.value);
            }}
          >
            {SORT_MODES.map((mode) => (
              <option key={mode} value={mode}>
                {SORT_LABELS[mode]}
              </option>
            ))}
          </select>
        </label>

        <button
          ref={filtersButton}
          type="button"
          className="ts-btn"
          aria-expanded={panelOpen}
          aria-controls={panelId}
          disabled={controlsDisabled}
          onClick={() => {
            if (!panelOpen) setPanelKey((k) => k + 1);
            setPanelOpen(!panelOpen);
          }}
        >
          Filters
          {filterCount > 0 && (
            <span className="ts-badge">
              <span aria-hidden="true">{filterCount}</span>
              <span className="ts-visually-hidden">, {filterCount} active</span>
            </span>
          )}
        </button>

        <label className="ts-switch">
          <input
            type="checkbox"
            role="switch"
            checked={filters?.hideShorts ?? false}
            disabled={controlsDisabled}
            onChange={(event) => {
              commands.setHideShorts(event.target.checked);
            }}
          />
          <span>Hide Shorts</span>
        </label>

        <button
          type="button"
          className="ts-btn"
          aria-describedby={resetHintId}
          disabled={controlsDisabled}
          onClick={() => {
            commands.resetAll();
          }}
        >
          Reset
        </button>
        <span id={resetHintId} className="ts-visually-hidden">
          Restores YouTube’s order and removes all filters.
        </span>

        <span className="ts-bar__end">
          <button
            type="button"
            className="ts-btn ts-btn--quiet"
            aria-pressed={paused}
            disabled={!active || broken}
            onClick={() => {
              if (paused) commands.resume();
              else commands.pause();
            }}
          >
            {paused ? 'Resume' : 'Pause'}
          </button>
          <button
            ref={infoButton}
            type="button"
            className="ts-icon-btn"
            aria-label={`About ${brand.name}`}
            aria-expanded={infoOpen}
            aria-controls={infoId}
            onClick={() => {
              setInfoOpen(!infoOpen);
            }}
          >
            <span aria-hidden="true">i</span>
          </button>
        </span>
      </section>

      <div
        id={infoId}
        className="ts-info"
        hidden={!infoOpen}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            setInfoOpen(false);
            infoButton.current?.focus();
          }
        }}
      >
        <p>{LOCAL_ONLY_EXPLANATION}</p>
      </div>

      {panelOpen && filters && (
        <FilterPanel
          key={panelKey}
          id={panelId}
          filters={filters}
          onApply={(criteria) => {
            commands.applyFilters(criteria);
            closePanel();
          }}
          onClear={() => {
            commands.clearFilters();
          }}
          onClose={closePanel}
        />
      )}

      <div className="ts-meta">
        <p className="ts-counter" role="status">
          {statusText}
        </p>
        {chips.length > 0 && filters && (
          <ul className="ts-chips" aria-label="Active filters">
            {chips.map((key) => {
              const label = filterChipLabel(key, filters);
              return (
                <li key={key} className="ts-chip">
                  <span>{label}</span>
                  <button
                    type="button"
                    className="ts-chip__remove"
                    aria-label={`Remove filter: ${label}`}
                    disabled={controlsDisabled}
                    onClick={() => {
                      commands.removeFilter(key);
                    }}
                  >
                    <span aria-hidden="true">×</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div className="ts-notices" role="status">
        {notices(state).map((notice) => (
          <p key={notice.id} className="ts-notice" data-kind={notice.kind}>
            <span>{notice.text}</span>
            {notice.action && (
              <button
                type="button"
                className="ts-link-btn"
                onClick={() => {
                  if (notice.action) runAction(notice.action.type);
                }}
              >
                {notice.action.label}
              </button>
            )}
          </p>
        ))}
      </div>

      {state.showOnboarding && (
        <aside className="ts-onboarding" aria-label={`Welcome to ${brand.name}`}>
          <p>{ONBOARDING_MESSAGE}</p>
          <button
            type="button"
            className="ts-btn"
            onClick={() => {
              commands.dismissOnboarding();
            }}
          >
            Got it
          </button>
        </aside>
      )}
    </div>
  );
}
