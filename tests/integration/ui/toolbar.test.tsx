import { afterEach, describe, expect, it, vi, type Mock } from 'vitest';
import type { PageState } from '@/application/page-controller';
import type { SessionSnapshot } from '@/application/search-session';
import { NO_FILTERS } from '@/core/filtering/filter';
import { DEFAULT_SETTINGS } from '@/core/settings/schema';
import { Toolbar, type ToolbarCommands } from '@/ui/toolbar/Toolbar';
import {
  button,
  changeValue,
  click,
  control,
  keyDown,
  render,
  submit,
  type Rendered,
} from './render';

const SNAPSHOT: SessionSnapshot = {
  status: 'ready',
  sortMode: 'original',
  filters: NO_FILTERS,
  eligibleCount: 38,
  visibleCount: 38,
  unknownForSortCount: 0,
  unknownViewsCount: 0,
  newSinceSortCount: 0,
  hiddenShortsShelfCount: 0,
  unsortedPlaylistCount: 0,
};

function stateWith(
  session: Partial<SessionSnapshot> | null,
  extra: Partial<PageState> = {},
): PageState {
  return {
    phase: 'active',
    session: session === null ? null : { ...SNAPSHOT, ...session },
    settings: { ...DEFAULT_SETTINGS, onboardingDismissed: true },
    showOnboarding: false,
    localeSupported: true,
    canSort: true,
    ...extra,
  };
}

type Stubs = { [K in keyof ToolbarCommands]: Mock<ToolbarCommands[K]> };

function commandStubs(): Stubs {
  return {
    setSort: vi.fn<ToolbarCommands['setSort']>(),
    applyFilters: vi.fn<ToolbarCommands['applyFilters']>(),
    clearFilters: vi.fn<ToolbarCommands['clearFilters']>(),
    removeFilter: vi.fn<ToolbarCommands['removeFilter']>(),
    setHideShorts: vi.fn<ToolbarCommands['setHideShorts']>(),
    resetAll: vi.fn<ToolbarCommands['resetAll']>(),
    reapply: vi.fn<ToolbarCommands['reapply']>(),
    pause: vi.fn<ToolbarCommands['pause']>(),
    resume: vi.fn<ToolbarCommands['resume']>(),
    retry: vi.fn<ToolbarCommands['retry']>(),
    dismissOnboarding: vi.fn<ToolbarCommands['dismissOnboarding']>(),
  };
}

let view: Rendered | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
});

function show(state: PageState) {
  const commands = commandStubs();
  view = render(<Toolbar state={state} commands={commands} scheme="light" />);
  return { commands, container: view.container };
}

describe('Toolbar', () => {
  it('renders nothing on inactive pages', () => {
    const { container } = show(stateWith(null, { phase: 'inactive' }));
    expect(container.childElementCount).toBe(0);
  });

  it('shows brand, all controls and the local-results counter', () => {
    const { container } = show(stateWith({}));
    expect(container.querySelector('section')?.getAttribute('aria-label')).toBe(
      'TubeSift sort and filter',
    );
    expect(control(container, 'Sort by').value).toBe('original');
    expect(button(container, 'Filters').getAttribute('aria-expanded')).toBe('false');
    expect(control(container, 'Hide Shorts')).toBeInstanceOf(HTMLInputElement);
    expect(button(container, 'Reset')).toBeTruthy();
    expect(button(container, 'Pause').getAttribute('aria-pressed')).toBe('false');
    expect(button(container, 'About TubeSift')).toBeTruthy();
    expect(container.querySelector('.ts-counter')?.textContent).toBe(
      '38 videos loaded so far · Scroll to load more',
    );
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });

  it('wires sort, Hide Shorts, reset and pause to the controller', () => {
    const { container, commands } = show(stateWith({}));
    changeValue(control(container, 'Sort by'), 'views-desc');
    expect(commands.setSort).toHaveBeenCalledWith('views-desc');
    click(control(container, 'Hide Shorts'));
    expect(commands.setHideShorts).toHaveBeenCalledWith(true);
    click(button(container, 'Reset'));
    expect(commands.resetAll).toHaveBeenCalledOnce();
    click(button(container, 'Pause'));
    expect(commands.pause).toHaveBeenCalledOnce();
  });

  it('describes Reset for assistive technology', () => {
    const { container } = show(stateWith({}));
    const reset = button(container, 'Reset');
    const hint = container.querySelector(`[id="${reset.getAttribute('aria-describedby') ?? ''}"]`);
    expect(hint?.textContent).toContain('removes all filters');
  });

  it('opens the filter panel, validates inline and does not apply invalid ranges', () => {
    const { container, commands } = show(stateWith({}));
    click(button(container, 'Filters'));
    expect(button(container, 'Filters').getAttribute('aria-expanded')).toBe('true');
    const panel = container.querySelector('form.ts-panel');
    expect(panel?.id).toBe(button(container, 'Filters').getAttribute('aria-controls'));

    changeValue(control(container, 'Minimum views'), '50000');
    changeValue(control(container, 'Maximum views'), '10K');
    submit(panel);
    expect(commands.applyFilters).not.toHaveBeenCalled();
    const max = control(container, 'Maximum views');
    expect(max.getAttribute('aria-invalid')).toBe('true');
    const describedBy = max.getAttribute('aria-describedby') ?? '';
    const errorText = describedBy
      .split(' ')
      .map((id) => container.querySelector(`[id="${id}"]`)?.textContent)
      .join(' ');
    expect(errorText).toContain('Maximum views must be at least the minimum.');
    expect(document.activeElement).toBe(max);

    changeValue(control(container, 'Minimum views'), 'abc');
    submit(panel);
    expect(control(container, 'Minimum views').getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(control(container, 'Minimum views'));
  });

  it('applies valid filters (minutes → seconds), closes the panel and returns focus', () => {
    const { container, commands } = show(stateWith({}));
    click(button(container, 'Filters'));
    changeValue(control(container, 'Minimum views'), '10K');
    changeValue(control(container, 'Minimum duration (minutes)'), '15');
    changeValue(control(container, 'Maximum duration (minutes)'), '60');
    click(control(container, 'Hide live streams'));
    click(control(container, 'Include videos with unknown views or duration'));
    submit(container.querySelector('form.ts-panel'));
    expect(commands.applyFilters).toHaveBeenCalledWith({
      ...NO_FILTERS,
      minViews: 10_000,
      minDurationSeconds: 900,
      maxDurationSeconds: 3600,
      hideLive: true,
      includeUnknown: false,
    });
    expect(container.querySelector('form.ts-panel')).toBeNull();
    expect(document.activeElement).toBe(button(container, 'Filters'));
  });

  it('keeps toolbar changes made while the panel is open, and the text already typed', () => {
    const before = { ...NO_FILTERS, minViews: 1500 };
    const { container, commands } = show(stateWith({ filters: before }));
    click(button(container, 'Filters'));
    changeValue(control(container, 'Maximum views'), '20K');

    // Hide Shorts is switched on in the toolbar, and the "At least 1.5K views" chip is removed.
    view?.rerender(
      <Toolbar
        state={stateWith({ filters: { ...NO_FILTERS, hideShorts: true } })}
        commands={commands}
        scheme="light"
      />,
    );
    expect(control(container, 'Minimum views').value).toBe('');
    expect(control(container, 'Maximum views').value).toBe('20K');

    submit(container.querySelector('form.ts-panel'));
    expect(commands.applyFilters).toHaveBeenCalledWith({
      ...NO_FILTERS,
      maxViews: 20_000,
      hideShorts: true,
    });
  });

  it('pre-fills the panel from active filters and supports Clear and Escape', () => {
    const filters = { ...NO_FILTERS, minViews: 1500, maxDurationSeconds: 90, hideUpcoming: true };
    const { container, commands } = show(stateWith({ filters, visibleCount: 10 }));
    click(button(container, 'Filters'));
    expect(control(container, 'Minimum views').value).toBe('1500');
    expect(control(container, 'Maximum duration (minutes)').value).toBe('1.5');
    expect((control(container, 'Hide upcoming streams') as HTMLInputElement).checked).toBe(true);

    click(button(container, 'Clear filters'));
    expect(commands.clearFilters).toHaveBeenCalledOnce();
    expect(control(container, 'Minimum views').value).toBe('');

    keyDown(control(container, 'Minimum views'), 'Escape');
    expect(container.querySelector('form.ts-panel')).toBeNull();
    expect(document.activeElement).toBe(button(container, 'Filters'));
  });

  it('shows the active filter count and removable chips', () => {
    const filters = { ...NO_FILTERS, minViews: 10_000, hideShorts: true, includeUnknown: false };
    const { container, commands } = show(stateWith({ filters, visibleCount: 24 }));
    expect(button(container, 'Filters').textContent).toBe('Filters2, 2 active');
    expect(container.querySelector('.ts-counter')?.textContent).toBe(
      'Showing 24 of 38 videos loaded so far · Scroll to load more',
    );
    const chips = [...container.querySelectorAll('.ts-chip > span')].map((c) => c.textContent);
    expect(chips).toEqual(['At least 10K views', 'No Shorts', 'Excluding unknown values']);
    click(button(container, 'Remove filter: No Shorts'));
    expect(commands.removeFilter).toHaveBeenCalledWith('hideShorts');
  });

  it('announces new results and offers to reapply sorting', () => {
    const { container, commands } = show(
      stateWith({ sortMode: 'views-desc', newSinceSortCount: 12 }),
    );
    const notices = container.querySelector('.ts-notices');
    expect(notices?.getAttribute('role')).toBe('status');
    expect(notices?.textContent).toContain('12 new videos loaded.');
    click(button(container, 'Reapply sorting'));
    expect(commands.reapply).toHaveBeenCalledOnce();
  });

  it('explains unknown values for the current sort', () => {
    const { container } = show(stateWith({ sortMode: 'views-desc', unknownForSortCount: 5 }));
    expect(container.textContent).toContain('5 videos have no view count and are listed last.');
  });

  it('offers to clear filters when every video is filtered out', () => {
    const { container, commands } = show(
      stateWith({ filters: { ...NO_FILTERS, minViews: 1e9 }, visibleCount: 0 }),
    );
    expect(container.textContent).toContain('No loaded videos match your filters.');
    click(button(container, 'Clear filters'));
    expect(commands.clearFilters).toHaveBeenCalledOnce();
  });

  it('when paused: disables controls and offers Resume', () => {
    const { container, commands } = show(stateWith({ status: 'paused' }));
    expect(control(container, 'Sort by').disabled).toBe(true);
    expect(button(container, 'Filters').disabled).toBe(true);
    expect(button(container, 'Resume').getAttribute('aria-pressed')).toBe('true');
    click(container.querySelector('.ts-notice button'));
    expect(commands.resume).toHaveBeenCalledOnce();
  });

  it('shows the preserved-results error with a retry action', () => {
    const { container, commands } = show(stateWith({ status: 'unreadable', eligibleCount: 0 }));
    expect(container.textContent).toContain(
      "TubeSift couldn't read the current search results. YouTube may have updated its interface. Your original results have been preserved.",
    );
    click(button(container, 'Try again'));
    expect(commands.retry).toHaveBeenCalledOnce();
  });

  it('reports a missing results list and while waiting keeps controls disabled', () => {
    const notFound = show(stateWith(null, { phase: 'not-found' }));
    expect(notFound.container.textContent).toContain("couldn't find the search results");
    view?.unmount();
    const waiting = show(stateWith(null, { phase: 'waiting' }));
    expect(waiting.container.textContent).toContain('Looking for loaded results…');
    expect(button(waiting.container, 'Filters').disabled).toBe(true);
  });

  it('notes unsupported page languages', () => {
    const { container } = show(stateWith({}, { localeSupported: false }));
    expect(container.textContent).toContain('only read when YouTube is set to English');
  });

  it('shows dismissible onboarding about the local-only limitation', () => {
    const { container, commands } = show(stateWith({}, { showOnboarding: true }));
    expect(container.querySelector('aside')?.textContent).toContain(
      'TubeSift sorts and filters only the videos YouTube has loaded so far, not every match for your search. Scroll down to load more, then choose Reapply sorting.',
    );
    click(button(container, 'Got it'));
    expect(commands.dismissOnboarding).toHaveBeenCalledOnce();
  });

  it('toggles the local-sorting explanation and closes it with Escape', () => {
    const { container } = show(stateWith({}));
    const info = button(container, 'About TubeSift');
    const panel = container.querySelector(`[id="${info.getAttribute('aria-controls') ?? ''}"]`);
    expect(panel?.hasAttribute('hidden')).toBe(true);
    click(info);
    expect(info.getAttribute('aria-expanded')).toBe('true');
    expect(panel?.textContent).toContain('nothing is sent anywhere');
    keyDown(panel?.querySelector('p'), 'Escape');
    expect(panel?.hasAttribute('hidden')).toBe(true);
    expect(document.activeElement).toBe(info);
  });

  it('applies the requested colour scheme', () => {
    const commands = commandStubs();
    view = render(<Toolbar state={stateWith({})} commands={commands} scheme="dark" />);
    expect(view.container.querySelector('.ts-root')?.getAttribute('data-theme')).toBe('dark');
  });
});
