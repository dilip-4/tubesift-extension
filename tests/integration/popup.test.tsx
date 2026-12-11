import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { App } from '@/entrypoints/popup/App';
import { brand } from '@/branding/brand';

// React only enables act() warnings handling when this flag is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

describe('popup', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.append(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => {
      root.unmount();
    });
    container.remove();
  });

  it('shows the product name, version and privacy statement', () => {
    act(() => {
      root.render(<App version="9.8.7" />);
    });
    expect(container.querySelector('h1')?.textContent).toBe(brand.name);
    expect(container.textContent).toContain('Version 9.8.7');
    expect(container.textContent).toContain(brand.privacyLine);
    expect(container.textContent).toContain(brand.independenceNotice);
  });

  it('renders no links while no support URL is configured', () => {
    act(() => {
      root.render(<App version="9.8.7" />);
    });
    expect(brand.supportUrl).toBeNull();
    expect(container.querySelectorAll('a')).toHaveLength(0);
  });
});
