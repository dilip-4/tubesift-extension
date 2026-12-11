import { Component, type ReactNode } from 'react';
import { brand } from '@/branding/brand';

interface Props {
  readonly children: ReactNode;
  /** Called once when the toolbar crashes; expected to restore YouTube's original results. */
  readonly onCrash: (error: unknown) => void;
}

interface State {
  readonly crashed: boolean;
}

/**
 * Last line of defence for the injected UI: if rendering throws, TubeSift restores the native
 * results (via `onCrash`) and shows a short, non-blocking note instead of a broken toolbar.
 */
export class ToolbarErrorBoundary extends Component<Props, State> {
  override state: State = { crashed: false };

  static getDerivedStateFromError(): State {
    return { crashed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onCrash(error);
  }

  override render(): ReactNode {
    if (!this.state.crashed) return this.props.children;
    return (
      <p className="ts-root ts-crash" role="status">
        {brand.name} hit a problem and restored YouTube’s original results. Reload the page to try
        again.
      </p>
    );
  }
}
