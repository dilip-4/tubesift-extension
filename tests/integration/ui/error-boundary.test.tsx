import { afterEach, describe, expect, it, vi } from 'vitest';
import { ToolbarErrorBoundary } from '@/ui/toolbar/ToolbarErrorBoundary';
import { render, type Rendered } from './render';

function Broken(): never {
  throw new Error('render failure');
}

let view: Rendered | null = null;
afterEach(() => {
  view?.unmount();
  view = null;
  vi.restoreAllMocks();
});

describe('ToolbarErrorBoundary', () => {
  it('reports the crash once and shows a non-blocking note', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const onCrash = vi.fn();
    view = render(
      <ToolbarErrorBoundary onCrash={onCrash}>
        <Broken />
      </ToolbarErrorBoundary>,
    );
    expect(onCrash).toHaveBeenCalledOnce();
    expect(view.container.textContent).toContain('restored YouTube’s original results');
    expect(view.container.querySelector('[role="status"]')).not.toBeNull();
  });

  it('renders children when nothing fails', () => {
    view = render(
      <ToolbarErrorBoundary onCrash={vi.fn()}>
        <span>fine</span>
      </ToolbarErrorBoundary>,
    );
    expect(view.container.textContent).toBe('fine');
  });
});
