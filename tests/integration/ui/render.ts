import { act, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';

// React only enables act() handling when this flag is set.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

export interface Rendered {
  container: HTMLElement;
  rerender(node: ReactNode): void;
  unmount(): void;
}

export function render(node: ReactNode): Rendered {
  const container = document.createElement('div');
  document.body.append(container);
  let root: Root | null = createRoot(container);
  act(() => {
    root?.render(node);
  });
  return {
    container,
    rerender(next) {
      act(() => {
        root?.render(next);
      });
    },
    unmount() {
      act(() => {
        root?.unmount();
      });
      root = null;
      container.remove();
    },
  };
}

export function click(element: Element | null | undefined): void {
  if (!(element instanceof HTMLElement)) throw new Error('element not found');
  act(() => {
    element.click();
  });
}

/** Sets an input/select value the way React's onChange expects, then dispatches the event. */
export function changeValue(element: Element | null | undefined, value: string): void {
  if (!(element instanceof HTMLInputElement || element instanceof HTMLSelectElement)) {
    throw new Error('form control not found');
  }
  // React tracks the last value it saw; set through the prototype so onChange fires.
  const descriptor =
    element instanceof HTMLInputElement
      ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')
      : Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
  act(() => {
    // eslint-disable-next-line @typescript-eslint/unbound-method -- invoked with the element as `this`.
    Reflect.apply(descriptor?.set ?? (() => undefined), element, [value]);
    element.dispatchEvent(
      new Event(element instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }),
    );
  });
}

export function keyDown(element: Element | null | undefined, key: string): void {
  if (!element) throw new Error('element not found');
  act(() => {
    element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  });
}

export function submit(form: Element | null | undefined): void {
  if (!(form instanceof HTMLFormElement)) throw new Error('form not found');
  act(() => {
    form.requestSubmit();
  });
}

/** Finds a button by its visible text or accessible label. */
export function button(container: ParentNode, name: string): HTMLButtonElement {
  const match = [...container.querySelectorAll('button')].find(
    (b) =>
      b.textContent.trim() === name ||
      b.firstChild?.textContent?.trim() === name ||
      b.getAttribute('aria-label') === name,
  );
  if (!match) throw new Error(`button "${name}" not found`);
  return match;
}

/** Finds a form control by the text of its <label>. */
export function control(
  container: ParentNode,
  labelText: string,
): HTMLInputElement | HTMLSelectElement {
  for (const label of container.querySelectorAll('label')) {
    if (!label.textContent.includes(labelText)) continue;
    const target = label.htmlFor
      ? label.ownerDocument.getElementById(label.htmlFor)
      : label.querySelector('input, select');
    if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement) return target;
  }
  throw new Error(`control "${labelText}" not found`);
}
