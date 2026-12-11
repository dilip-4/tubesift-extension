import type { MetadataParser } from '@/core/normalization/locale';
import type { VideoMetadata } from '@/core/types/metadata';
import { classifyResult, type ResultKind } from './classify';
import { extractVideoMetadata } from './extract';
import { yt } from './selectors';

/**
 * One DOM occurrence of a result in the current search session. The same video may occur more
 * than once, so identity is the occurrence (element + content), never the video ID.
 */
export interface ResultOccurrence {
  /** Unique within the session; changes if YouTube re-stamps the element with another result. */
  readonly id: string;
  readonly element: Element;
  readonly kind: ResultKind;
  /** Present for `video` occurrences only. */
  readonly metadata: VideoMetadata | null;
  /** Position in YouTube's original order across all loaded sections (0-based). */
  readonly originalIndex: number;
  /** The CSS `order` the stylesheet gives this item by default (see renderer.ts). */
  readonly defaultOrder: number;
}

export interface ScanResult {
  readonly items: readonly ResultOccurrence[];
  /** Occurrences first seen (or re-stamped) in this scan. */
  readonly added: readonly ResultOccurrence[];
}

/** Must match the stylesheet in renderer.ts: section stride and item offset inside a section. */
export const SECTION_STRIDE = 10_000;
export const ITEM_OFFSET = 100;

export function defaultOrderFor(sectionPosition: number, childPosition: number): number {
  return sectionPosition * SECTION_STRIDE + ITEM_OFFSET + childPosition;
}

interface CacheEntry {
  readonly id: string;
  readonly signature: string;
  readonly kind: ResultKind;
  readonly metadata: VideoMetadata | null;
}

/**
 * Tracks result occurrences for one search session. Uses a WeakMap keyed by element so stale
 * elements are garbage-collected, and re-extracts only when an element's observable content
 * changes (YouTube recycles renderers and fills some fields, like duration, late).
 */
export class OccurrenceRegistry {
  private readonly cache = new WeakMap<Element, CacheEntry>();
  private nextId = 0;

  constructor(
    private readonly sessionId: string,
    private readonly parser: MetadataParser,
    /** One reference time per session keeps relative dates mutually comparable. */
    private readonly referenceTime: number,
  ) {}

  scan(list: Element): ScanResult {
    const items: ResultOccurrence[] = [];
    const added: ResultOccurrence[] = [];

    let sectionPosition = 0;
    for (const sectionCandidate of list.children) {
      sectionPosition += 1;
      if (sectionCandidate.tagName !== yt.tags.itemSection) continue;
      if (sectionCandidate.hasAttribute('hidden')) continue;
      const contents = findSectionContents(sectionCandidate);
      if (!contents) continue;

      let childPosition = 0;
      for (const element of contents.children) {
        childPosition += 1;
        const { entry, isNew } = this.resolve(element);
        const occurrence: ResultOccurrence = {
          id: entry.id,
          element,
          kind: entry.kind,
          metadata: entry.metadata,
          originalIndex: items.length,
          defaultOrder: defaultOrderFor(sectionPosition, childPosition),
        };
        items.push(occurrence);
        if (isNew && entry.kind !== 'pooled') added.push(occurrence);
      }
    }
    return { items, added };
  }

  private resolve(element: Element): { entry: CacheEntry; isNew: boolean } {
    const signature = signatureOf(element);
    const cached = this.cache.get(element);
    if (cached?.signature === signature) return { entry: cached, isNew: false };

    const kind = classifyResult(element);
    const metadata =
      kind === 'video' ? extractVideoMetadata(element, this.parser, this.referenceTime) : null;
    // Same element, same link, same kind: YouTube only filled in late data (e.g. duration), so the
    // occurrence keeps its identity. Anything else means the element now shows another result.
    const sameResult = cached?.kind === kind && linkOf(element) === cached.signature.split('\n')[0];
    const id = sameResult ? cached.id : `${this.sessionId}:${String(this.nextId++)}`;
    const entry: CacheEntry = { id, signature, kind, metadata };
    this.cache.set(element, entry);
    return { entry, isNew: !sameResult };
  }
}

function findSectionContents(section: Element): Element | null {
  for (const child of section.children) {
    if (child.id === yt.sectionContentsId) return child;
  }
  return null;
}

function linkOf(element: Element): string {
  return (
    element
      .querySelector(
        `${yt.video.titleLink}, ${yt.video.thumbnailLink}, ${yt.lockup.titleLink}, ${yt.lockup.contentLink}, a[href]`,
      )
      ?.getAttribute('href') ?? ''
  );
}

/**
 * Cheap fingerprint of everything extraction depends on. If it is unchanged, cached metadata is
 * still valid. The first line is the result's link, used to tell "late data" from "re-stamped".
 */
function signatureOf(element: Element): string {
  const v = yt.video;
  return [
    linkOf(element),
    element.tagName,
    element.hasAttribute('hidden') ? 'hidden' : '',
    element.querySelector(`#metadata-line`)?.textContent ?? '',
    element.querySelector(yt.lockup.metadata)?.textContent ?? '',
    element.querySelector(v.timeStatus)?.getAttribute(v.overlayStyleAttr) ?? '',
    // Every badge (duration, LIVE, UPCOMING) in either layout, including late-filled durations.
    [...element.querySelectorAll(v.timeStatusBadge)]
      .map((badge) => `${badge.className}:${badge.textContent}`)
      .join('|'),
    element.querySelectorAll('a[href]').length,
  ].join('\n');
}
