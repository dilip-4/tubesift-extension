import { ITEM_OFFSET, SECTION_STRIDE } from './registry';
import { yt } from './selectors';

export const ACTIVE_ATTR = 'data-tubesift-active';
export const HIDDEN_ATTR = 'data-tubesift-hidden';
const STYLE_ID = 'tubesift-results-style';

/**
 * Visual reordering without moving YouTube's nodes (decision D1, docs/FEASIBILITY.md §4.6 B).
 *
 * While sorting is active the results list becomes one flex column and its item sections are
 * flattened with `display: contents`. Every item's default `order` is computed by the stylesheet
 * from its position (`sibling-index()`), so sponsored, shelf, playlist, channel, unknown and
 * continuation elements keep their exact places with no TubeSift writes. Only sorted videos get an
 * inline `order`. Hiding uses an attribute plus a stylesheet rule. The numbers here must match
 * `defaultOrderFor` in registry.ts.
 */
export function resultsStylesheet(): string {
  const list = yt.resultsList;
  // `display: contents` would reveal a section YouTube has hidden, so those are left alone.
  const section = 'ytd-item-section-renderer:not([hidden])';
  return `
@property --tubesift-section { syntax: '<integer>'; inherits: true; initial-value: 0; }
${list}[${ACTIVE_ATTR}] { display: flex !important; flex-direction: column !important; }
${list}[${ACTIVE_ATTR}] > * { order: calc(sibling-index() * ${SECTION_STRIDE}); }
${list}[${ACTIVE_ATTR}] > ${section} { display: contents !important; --tubesift-section: sibling-index(); }
${list}[${ACTIVE_ATTR}] > ${section} > * { order: calc(var(--tubesift-section) * ${SECTION_STRIDE} + sibling-index()); }
${list}[${ACTIVE_ATTR}] > ${section} > #contents { display: contents !important; }
${list}[${ACTIVE_ATTR}] > ${section} > #contents > * { order: calc(var(--tubesift-section) * ${SECTION_STRIDE} + ${ITEM_OFFSET} + sibling-index()); }
${list} [${HIDDEN_ATTR}] { display: none !important; }
`;
}

/** Whether this browser supports the CSS the visual sort relies on. */
export function supportsVisualSort(css: {
  supports(property: string, value: string): boolean;
}): boolean {
  return css.supports('order', 'calc(sibling-index() * 2)');
}

interface InlineOrderBackup {
  /** Inline `order` value before TubeSift touched it ('' = none). */
  readonly previousOrder: string;
  readonly previousPriority: string;
  /** Whether the element had a `style` attribute at all, so restore can be byte-identical. */
  readonly hadStyleAttribute: boolean;
}

/**
 * Owns every page modification TubeSift makes to the results. All changes are tracked and
 * `clear()` restores the exact previous state; it is idempotent and safe to call at any time.
 */
export class ResultsRenderer {
  private readonly ordered = new Map<Element, InlineOrderBackup>();
  private readonly hidden = new Set<Element>();
  private activeList: Element | null = null;

  constructor(private readonly doc: Document) {}

  /** Adds the extension stylesheet (once). */
  installStyles(): void {
    if (this.doc.getElementById(STYLE_ID)) return;
    const style = this.doc.createElement('style');
    style.id = STYLE_ID;
    style.textContent = resultsStylesheet();
    this.doc.head.append(style);
  }

  /**
   * Applies the given visual order (element → CSS order). Elements not in the map lose any order
   * TubeSift gave them. An empty map turns visual sorting off entirely.
   */
  applyOrder(list: Element, orders: ReadonlyMap<Element, number>): void {
    for (const element of [...this.ordered.keys()]) {
      if (!orders.has(element)) this.restoreOrder(element);
    }
    if (orders.size === 0) {
      this.deactivate();
      return;
    }
    if (this.activeList !== list) {
      this.deactivate();
      list.setAttribute(ACTIVE_ATTR, '');
      this.activeList = list;
    }
    for (const [element, order] of orders) {
      const style = inlineStyleOf(element);
      if (!style) continue;
      if (!this.ordered.has(element)) {
        this.ordered.set(element, {
          previousOrder: style.getPropertyValue('order'),
          previousPriority: style.getPropertyPriority('order'),
          hadStyleAttribute: element.hasAttribute('style'),
        });
      }
      style.setProperty('order', String(order));
    }
  }

  /** Hides exactly the given elements; previously hidden elements not in the set are shown. */
  applyHidden(elements: ReadonlySet<Element>): void {
    for (const element of [...this.hidden]) {
      if (!elements.has(element)) {
        element.removeAttribute(HIDDEN_ATTR);
        this.hidden.delete(element);
      }
    }
    for (const element of elements) {
      if (this.hidden.has(element)) continue;
      element.setAttribute(HIDDEN_ATTR, '');
      this.hidden.add(element);
    }
  }

  /** Removes every TubeSift modification from the page. Idempotent. */
  clear(): void {
    for (const element of [...this.ordered.keys()]) this.restoreOrder(element);
    for (const element of this.hidden) element.removeAttribute(HIDDEN_ATTR);
    this.hidden.clear();
    this.deactivate();
  }

  /** `clear()` plus removal of the stylesheet; used when TubeSift is torn down. */
  dispose(): void {
    this.clear();
    this.doc.getElementById(STYLE_ID)?.remove();
  }

  get hasModifications(): boolean {
    return this.ordered.size > 0 || this.hidden.size > 0 || this.activeList !== null;
  }

  private deactivate(): void {
    this.activeList?.removeAttribute(ACTIVE_ATTR);
    this.activeList = null;
  }

  private restoreOrder(element: Element): void {
    const backup = this.ordered.get(element);
    this.ordered.delete(element);
    const style = inlineStyleOf(element);
    if (!backup || !style) return;
    if (backup.previousOrder === '') style.removeProperty('order');
    else style.setProperty('order', backup.previousOrder, backup.previousPriority);
    if (!backup.hadStyleAttribute && element.getAttribute('style') === '') {
      element.removeAttribute('style');
    }
  }
}

function inlineStyleOf(element: Element): CSSStyleDeclaration | null {
  return element instanceof HTMLElement ? element.style : null;
}
