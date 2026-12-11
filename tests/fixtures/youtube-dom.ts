/**
 * Sanitised builders for YouTube search-result markup, modelled on the structures observed on
 * 2026-12-11 (docs/FEASIBILITY.md §4). Every title, channel and ID is synthetic; no personal or
 * captured page data is stored. Only the elements and attributes TubeSift reads are reproduced.
 */

export interface VideoOptions {
  id: string;
  title?: string;
  channel?: string;
  /** Metadata-line texts, e.g. ['3.7M', '7y ago'] or ['447 watching']. */
  meta?: string[];
  /** Clock text in the time-status badge, e.g. '12:30'. Omit for no badge text yet. */
  duration?: string;
  durationLabel?: string;
  overlayStyle?: 'DEFAULT' | 'LIVE' | 'UPCOMING' | 'SHORTS';
  live?: boolean;
  shortsLink?: boolean;
  hidden?: boolean;
  /** Reproduces the overlay's duplicated text node seen on live YouTube. */
  duplicateOverlayText?: boolean;
}

const esc = (text: string): string =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function video(o: VideoOptions): string {
  const href = o.shortsLink ? `/shorts/${o.id}` : `/watch?v=${o.id}&amp;pp=synthetic`;
  const title = esc(o.title ?? `Synthetic video ${o.id}`);
  const meta = (o.meta ?? [])
    .map(
      (m) => `<span class="inline-metadata-item style-scope ytd-video-meta-block">${esc(m)}</span>`,
    )
    .join('');
  const label = o.durationLabel ? ` aria-label="${esc(o.durationLabel)}"` : '';
  const badgeText = o.duration ?? '';
  const duplicate = o.duplicateOverlayText
    ? `<div class="ytdThumbnailOverlayTimeStatusRendererTimeStatus" hidden="true"><span>${esc(badgeText)}</span></div>`
    : '';
  const timeStatus = `<ytd-thumbnail-overlay-time-status-renderer overlay-style="${o.overlayStyle ?? 'DEFAULT'}"><div><badge-shape class="ytBadgeShapeHost" role="img"${label}><div class="ytBadgeShapeText" aria-hidden="true">${esc(badgeText)}</div></badge-shape></div>${duplicate}</ytd-thumbnail-overlay-time-status-renderer>`;
  const liveBadge = o.live
    ? '<badge-shape class="ytBadgeShapeHost ytBadgeShapeLive" aria-label="LIVE"><div class="ytBadgeShapeText">LIVE</div></badge-shape>'
    : '';
  return `<ytd-video-renderer class="style-scope ytd-item-section-renderer"${o.hidden ? ' hidden=""' : ''}>
<ytd-thumbnail><a id="thumbnail" href="${href}">${timeStatus}</a></ytd-thumbnail>
<div id="meta"><h3><a id="video-title" href="${href}" title="${title}" aria-label="${title}">${title}</a></h3>
<ytd-video-meta-block><div id="metadata-line">${meta}</div></ytd-video-meta-block>
<div id="channel-info"><ytd-channel-name><yt-formatted-string><a href="/@${esc(o.channel ?? 'synthetic-channel')}">${esc(o.channel ?? 'Synthetic Channel')}</a></yt-formatted-string></ytd-channel-name></div>
${liveBadge}</div>
</ytd-video-renderer>`;
}

export interface LockupOptions {
  id: string;
  title?: string;
  channel?: string;
  /** Metadata texts after the channel, e.g. ['476K', '8h ago'] or ['1.2K watching']. */
  meta?: string[];
  /** Accessible labels for `meta`, same order (YouTube labels views as "476 thousand views"). */
  metaLabels?: (string | null)[];
  duration?: string;
  durationLabel?: string;
  /** Text of the bottom badge instead of a duration, e.g. 'LIVE' or 'UPCOMING'. */
  statusBadge?: string;
  /** Adds the top-start "New" badge seen on recent uploads. */
  newBadge?: boolean;
  shortsLink?: boolean;
  description?: string;
  hidden?: boolean;
}

/**
 * The newer `yt-lockup-view-model` video card, as served to a signed-in desktop account on
 * 2026-12-11 (structure and class names from a sanitised outline; all text is synthetic).
 */
export function lockupVideo(o: LockupOptions): string {
  const href = o.shortsLink ? `/shorts/${o.id}` : `/watch?v=${o.id}&amp;pp=synthetic`;
  const title = esc(o.title ?? `Synthetic lockup ${o.id}`);
  const badge = (text: string, label: string | undefined, cls: string): string =>
    `<yt-thumbnail-badge-view-model class="ytThumbnailBadgeViewModelHost"><badge-shape class="ytBadgeShapeHost ${cls} ytBadgeShapeModern" role="img"${label ? ` aria-label="${esc(label)}"` : ''}><div class="ytBadgeShapeText" aria-hidden="true">${esc(text)}</div></badge-shape></yt-thumbnail-badge-view-model>`;
  const bottom =
    o.statusBadge !== undefined
      ? badge(
          o.statusBadge,
          o.statusBadge,
          `ytBadgeShapeThumbnail${o.statusBadge === 'LIVE' ? 'Live' : 'Default'}`,
        )
      : o.duration !== undefined
        ? badge(o.duration, o.durationLabel, 'ytBadgeShapeThumbnailDefault')
        : '';
  const top = o.newBadge
    ? `<yt-thumbnail-overlay-badge-view-model class="ytThumbnailOverlayBadgeViewModelHost ytThumbnailOverlayBadgeViewModelTopStart">${badge('New', 'New', 'ytBadgeShapeThumbnailSpecial')}</yt-thumbnail-overlay-badge-view-model>`
    : '';
  const meta = (o.meta ?? [])
    .map((text, i) => {
      const label = o.metaLabels?.[i];
      return `<span aria-hidden="true" class="ytContentMetadataViewModelDelimiter"> • </span><span class="ytAttributedStringHost ytContentMetadataViewModelMetadataText" dir="auto"${label ? ` aria-label="${esc(label)}"` : ''} role="text">${esc(text)}</span>`;
    })
    .join('');
  const channel = esc(o.channel ?? 'Synthetic Channel');
  return `<yt-lockup-view-model class="ytd-item-section-renderer lockup ytLockupViewModelWrapper"${o.hidden ? ' hidden=""' : ''}>
<div class="ytLockupViewModelHost ytLockupViewModelHorizontal content-id-${o.id}">
<a href="${href}" class="ytLockupViewModelContentImage" tabindex="-1" aria-hidden="true"><yt-thumbnail-view-model class="ytThumbnailViewModelHost"><div class="ytThumbnailViewModelImage"></div><yt-thumbnail-bottom-overlay-view-model class="ytThumbnailBottomOverlayViewModelHost"><div class="ytThumbnailBottomOverlayViewModelBadgeContainer">${bottom}</div></yt-thumbnail-bottom-overlay-view-model>${top}</yt-thumbnail-view-model></a>
<div class="ytLockupViewModelMetadata"><yt-lockup-metadata-view-model class="ytLockupMetadataViewModelHost"><div class="ytLockupMetadataViewModelTextContainer">
<h3 class="ytLockupMetadataViewModelHeadingReset" title="${title}"><a href="${href}" class="ytLockupMetadataViewModelTitle" aria-label="${title} by ${channel}"><span class="ytAttributedStringHost" role="text">${title}</span></a></h3>
<div class="ytLockupMetadataViewModelMetadata"><yt-content-metadata-view-model class="ytContentMetadataViewModelHost">
<div class="ytContentMetadataViewModelMetadataRow" role="group"><yt-avatar-stack-view-model class="ytAvatarStackViewModelHost"><span class="ytAttributedStringHost ytAvatarStackViewModelAvatarStackText"><span><a class="ytAttributedStringLink" href="/@${esc(o.channel ?? 'synthetic-channel')}">${channel}</a></span></span></yt-avatar-stack-view-model><span class="ytIconWrapperHost ytContentMetadataViewModelIcon" aria-label="Verified"></span>${meta}</div>
<div class="ytContentMetadataViewModelMetadataRow" role="group"><div class="ytContentMetadataViewModelSpacer"></div></div>
<div class="ytContentMetadataViewModelMetadataRow" role="group"><span class="ytAttributedStringHost ytContentMetadataViewModelMetadataTextMaxLines2 ytContentMetadataViewModelMetadataTextLastPart" role="text">${esc(o.description ?? '12M views of a synthetic description 3 years ago')}</span></div>
</yt-content-metadata-view-model></div></div></yt-lockup-metadata-view-model></div>
</div></yt-lockup-view-model>`;
}

/** A playlist in the same lockup element; its links carry `list=`. */
export const lockupPlaylist = (id: string): string =>
  `<yt-lockup-view-model class="ytd-item-section-renderer lockup ytLockupViewModelWrapper"><div class="ytLockupViewModelHost content-id-PLsynthetic"><a href="/watch?v=${id}&amp;list=PLsynthetic" class="ytLockupViewModelContentImage"><yt-thumbnail-view-model><yt-thumbnail-bottom-overlay-view-model><badge-shape class="ytBadgeShapeHost"><div class="ytBadgeShapeText">12 videos</div></badge-shape></yt-thumbnail-bottom-overlay-view-model></yt-thumbnail-view-model></a><yt-lockup-metadata-view-model><h3 title="Synthetic playlist"><a href="/watch?v=${id}&amp;list=PLsynthetic" class="ytLockupMetadataViewModelTitle">Synthetic playlist</a></h3><yt-content-metadata-view-model><span class="ytContentMetadataViewModelMetadataText"><a href="/playlist?list=PLsynthetic">View full playlist</a></span></yt-content-metadata-view-model></yt-lockup-metadata-view-model></div></yt-lockup-view-model>`;

/** A YouTube Mix: the main link opens a video, but inside a generated `RD…` playlist. */
export const lockupMix = (id: string): string =>
  `<yt-lockup-view-model class="ytd-item-section-renderer lockup ytLockupViewModelWrapper"><div class="ytLockupViewModelHost content-id-RD${id}"><a href="/watch?v=${id}&amp;list=RD${id}&amp;start_radio=1" class="ytLockupViewModelContentImage"><yt-thumbnail-view-model><yt-thumbnail-bottom-overlay-view-model><badge-shape class="ytBadgeShapeHost"><div class="ytBadgeShapeText">Mix</div></badge-shape></yt-thumbnail-bottom-overlay-view-model></yt-thumbnail-view-model></a><yt-lockup-metadata-view-model><h3 title="Synthetic mix"><a href="/watch?v=${id}&amp;list=RD${id}&amp;start_radio=1" class="ytLockupMetadataViewModelTitle">Synthetic mix</a></h3><yt-content-metadata-view-model><span class="ytContentMetadataViewModelMetadataText">Synthetic artists and more</span></yt-content-metadata-view-model></yt-lockup-metadata-view-model></div></yt-lockup-view-model>`;

export const playlist = (id: string): string =>
  `<yt-lockup-view-model class="ytd-item-section-renderer lockup"><a href="/watch?v=${id}&amp;list=PLsynthetic">Synthetic playlist</a><yt-thumbnail-badge-view-model>12 videos</yt-thumbnail-badge-view-model></yt-lockup-view-model>`;

export const channel = (handle: string): string =>
  `<ytd-channel-renderer class="style-scope ytd-item-section-renderer"><a href="/@${handle}">Synthetic channel card</a></ytd-channel-renderer>`;

export const adSlot = (): string =>
  `<ytd-ad-slot-renderer class="style-scope ytd-item-section-renderer" style=""><ytd-in-feed-ad-layout-renderer><a href="https://ads.example.invalid/">Sponsored</a></ytd-in-feed-ad-layout-renderer></ytd-ad-slot-renderer>`;

export const promotedVideo = (): string =>
  `<ytd-search-pyv-renderer class="style-scope ytd-item-section-renderer"><ytd-video-renderer><a id="video-title" href="/watch?v=promoted000">Sponsored video</a><div id="metadata-line"><span class="inline-metadata-item">9.9M</span></div></ytd-video-renderer></ytd-search-pyv-renderer>`;

export const shortsShelf = (ids: string[]): string =>
  `<grid-shelf-view-model class="ytd-item-section-renderer"><yt-section-header-view-model>Shorts</yt-section-header-view-model>${ids
    .map(
      (id) =>
        `<ytm-shorts-lockup-view-model><a href="/shorts/${id}">Short ${id}</a></ytm-shorts-lockup-view-model>`,
    )
    .join('')}</grid-shelf-view-model>`;

export const mixedShelf = (): string =>
  `<grid-shelf-view-model class="ytd-item-section-renderer"><a href="/shorts/shortmixed1">Short</a><a href="/watch?v=videomixed1">Video</a></grid-shelf-view-model>`;

export const unknownItem = (): string =>
  `<ytd-future-experiment-renderer class="style-scope ytd-item-section-renderer"><a href="/somewhere">Unknown</a></ytd-future-experiment-renderer>`;

export const section = (items: string[], { hidden = false } = {}): string =>
  `<ytd-item-section-renderer class="style-scope ytd-section-list-renderer"${hidden ? ' hidden=""' : ''}><div id="header"></div><div id="spinner-container"></div><div id="contents" class="style-scope ytd-item-section-renderer">${items.join('')}</div><div id="continuations"></div></ytd-item-section-renderer>`;

export const continuation = (): string =>
  `<ytd-continuation-item-renderer class="style-scope ytd-section-list-renderer"><div id="ghost-cards"></div></ytd-continuation-item-renderer>`;

/** A full search page skeleton with the given list children (sections + continuation). */
export function searchPage(listChildren: string[]): string {
  return `<ytd-app><div id="content"><ytd-page-manager><ytd-search>
<ytd-search-header-renderer><button>Filters</button></ytd-search-header-renderer>
<ytd-two-column-search-results-renderer><div id="primary"><ytd-section-list-renderer><div id="contents" class="style-scope ytd-section-list-renderer">${listChildren.join('')}</div></ytd-section-list-renderer></div>
<div id="secondary"><ytd-secondary-search-container-renderer><ytd-section-list-renderer><div id="contents"></div></ytd-section-list-renderer></ytd-secondary-search-container-renderer></div>
</ytd-two-column-search-results-renderer></ytd-search></ytd-page-manager></div></ytd-app>`;
}

/** Mounts markup into the jsdom document and returns the results list. */
export function mount(markup: string): Element {
  document.body.innerHTML = markup;
  const list = document.querySelector(
    'ytd-search ytd-two-column-search-results-renderer #primary ytd-section-list-renderer > #contents',
  );
  if (!list) throw new Error('fixture has no results list');
  return list;
}

/** Appends a new section before the continuation, as YouTube's infinite scroll does. */
export function appendSection(list: Element, items: string[]): void {
  const template = document.createElement('template');
  template.innerHTML = section(items);
  const node = template.content.firstElementChild;
  if (!node) throw new Error('bad section markup');
  const continuationEl = list.querySelector(':scope > ytd-continuation-item-renderer');
  list.insertBefore(node, continuationEl);
}

/**
 * Computes the visual order the stylesheet would produce, independently of the code under test:
 * default order is section position × 10000 + 100 + child position (both 1-based), overridden by
 * an inline `order`. Hidden items (TubeSift or YouTube) are excluded.
 */
export function visualVideoIds(list: Element): string[] {
  const entries: { order: number; dom: number; element: Element }[] = [];
  let dom = 0;
  [...list.children].forEach((sectionEl, sectionIndex) => {
    if (sectionEl.tagName !== 'YTD-ITEM-SECTION-RENDERER' || sectionEl.hasAttribute('hidden'))
      return;
    const contents = [...sectionEl.children].find((c) => c.id === 'contents');
    [...(contents?.children ?? [])].forEach((item, childIndex) => {
      const inline = (item as HTMLElement).style.getPropertyValue('order');
      const order =
        inline === '' ? (sectionIndex + 1) * 10_000 + 100 + childIndex + 1 : Number(inline);
      entries.push({ order, dom: dom++, element: item });
    });
  });
  return entries
    .filter(
      (e) =>
        (e.element.tagName === 'YTD-VIDEO-RENDERER' || isLockupVideo(e.element)) &&
        !e.element.hasAttribute('hidden') &&
        !e.element.hasAttribute('data-tubesift-hidden'),
    )
    .sort((a, b) => a.order - b.order || a.dom - b.dom)
    .map((e) => videoIdOf(e.element));
}

function isLockupVideo(element: Element): boolean {
  return (
    element.tagName === 'YT-LOCKUP-VIEW-MODEL' &&
    !(
      element.querySelector('a.ytLockupMetadataViewModelTitle')?.getAttribute('href') ?? 'list='
    ).includes('list=')
  );
}

export function videoIdOf(element: Element): string {
  const href =
    element
      .querySelector('a#video-title, a.ytLockupMetadataViewModelTitle')
      ?.getAttribute('href') ?? '';
  return /(?:v=|\/shorts\/)([\w-]+)/.exec(href)?.[1] ?? '?';
}
