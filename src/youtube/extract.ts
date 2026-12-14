import type { MetadataParser } from '@/core/normalization/locale';
import type { VideoMetadata } from '@/core/types/metadata';
import { isShortsPath } from './classify';
import { yt } from './selectors';

/**
 * Reads observable metadata from one video result: the classic `ytd-video-renderer` or the newer
 * `yt-lockup-view-model` card. Uses rendered text and accessibility labels only (content scripts
 * cannot and must not read YouTube's JavaScript objects). All DOM text is treated as untrusted
 * input: it is only parsed, never rendered as HTML.
 */
export function extractVideoMetadata(
  element: Element,
  parser: MetadataParser,
  referenceTime: number,
): VideoMetadata {
  const raw = element.tagName === yt.tags.lockup ? readLockup(element) : readRenderer(element);

  const { viewText, publishedText, isLiveViewerText } = classifyMetadataTexts(
    raw.metadataTexts,
    parser,
  );
  const views = viewText === null || isLiveViewerText ? null : parser.parseViewCount(viewText);
  const published =
    publishedText === null ? null : parser.parsePublished(publishedText, referenceTime);

  const isShort = isShortsPath(raw.href) || raw.overlayStyle === 'SHORTS';
  const isLive = raw.liveBadge || raw.overlayStyle === 'LIVE' || isLiveViewerText;
  const isUpcoming =
    raw.upcomingBadge || raw.overlayStyle === 'UPCOMING' || published?.kind === 'scheduled';

  return {
    videoId: readVideoId(raw.href),
    title: clean(raw.title),
    channelName: raw.channelLink ? clean(raw.channelLink.textContent) || null : null,
    channelId: readChannelId(raw.channelLink?.getAttribute('href') ?? null),
    videoUrl: raw.href,
    viewCount: views?.value ?? null,
    viewCountPrecision: views?.precision ?? 'unknown',
    durationSeconds: isLive || isUpcoming ? null : readDuration(raw.durationBadge, parser),
    publishedAt: published?.publishedAt ?? null,
    publishedText,
    publishedPrecision: published?.precision ?? 'unknown',
    isShort,
    isLive,
    isUpcoming,
  };
}

/** The layout-specific parts of a video card, before any parsing. */
interface RawCard {
  readonly href: string | null;
  readonly title: string;
  readonly channelLink: Element | null;
  readonly metadataTexts: readonly string[];
  /** The duration badge (a `badge-shape`), if any. */
  readonly durationBadge: Element | null;
  /** `ytd-video-renderer` only: DEFAULT, LIVE, UPCOMING or SHORTS. */
  readonly overlayStyle: string | null;
  readonly liveBadge: boolean;
  readonly upcomingBadge: boolean;
}

function readRenderer(element: Element): RawCard {
  const v = yt.video;
  const titleLink = element.querySelector(v.titleLink);
  const thumbnailLink = element.querySelector(v.thumbnailLink);
  const timeStatus = element.querySelector(v.timeStatus);
  return {
    href: titleLink?.getAttribute('href') ?? thumbnailLink?.getAttribute('href') ?? null,
    title: titleLink?.getAttribute('title') ?? titleLink?.textContent ?? '',
    channelLink: element.querySelector(v.channelLink),
    metadataTexts: [...element.querySelectorAll(v.metadataItems)].map((span) =>
      clean(span.textContent),
    ),
    durationBadge: timeStatus?.querySelector(v.timeStatusBadge) ?? timeStatus,
    overlayStyle: timeStatus?.getAttribute(v.overlayStyleAttr)?.toUpperCase() ?? null,
    liveBadge: element.querySelector(v.liveBadge) !== null,
    upcomingBadge: false,
  };
}

function readLockup(element: Element): RawCard {
  const l = yt.lockup;
  const titleLink = element.querySelector(l.titleLink);
  const contentLink = element.querySelector(l.contentLink);
  const metadata = element.querySelector(l.metadata);
  const badgeTexts = [...element.querySelectorAll(l.thumbnailBadges)].map((badge) =>
    clean(badge.querySelector(l.badgeText)?.textContent ?? badge.textContent),
  );
  return {
    href: titleLink?.getAttribute('href') ?? contentLink?.getAttribute('href') ?? null,
    title:
      titleLink?.closest('h3')?.getAttribute('title') ??
      titleLink?.textContent ??
      titleLink?.getAttribute('aria-label') ??
      '',
    channelLink: metadata?.querySelector(l.channelLink) ?? null,
    // Text first; the accessible label ("476 thousand views") only when the text is empty.
    metadataTexts: metadata
      ? [...metadata.querySelectorAll(l.metadataTexts)].map(
          (span) => clean(span.textContent) || clean(span.getAttribute('aria-label')),
        )
      : [],
    durationBadge: element.querySelector(l.durationBadge),
    overlayStyle: null,
    liveBadge: badgeTexts.some((text) => /^live$/i.test(text)),
    upcomingBadge: badgeTexts.some((text) => /^(upcoming|premiere)$/i.test(text)),
  };
}

interface MetadataLine {
  readonly viewText: string | null;
  readonly publishedText: string | null;
  /** "447 watching" is a concurrent-viewer count, not a view count. */
  readonly isLiveViewerText: boolean;
}

/** A viewer count ("447 watching", "1.2K watching now"), not a name such as "Watching Paint". */
const LIVE_VIEWERS = /^\d[\d.,]*\s*(?:[kmb]|lakhs?|lac|crores?|cr)?\s+watching(?: now)?$/i;
const PUBLISHED = /\bago$|^(?:streamed|premiered|scheduled|premieres|yesterday)\b/i;

/**
 * Finds the view and date texts among a card's metadata. A card may also list the channel name
 * here, ahead of the views and date, so the last text that fits wins.
 */
function classifyMetadataTexts(texts: readonly string[], parser: MetadataParser): MetadataLine {
  let viewText: string | null = null;
  let publishedText: string | null = null;
  let isLiveViewerText = false;
  for (const text of texts) {
    if (LIVE_VIEWERS.test(text)) isLiveViewerText = true;
    else if (PUBLISHED.test(text)) publishedText = text;
    else if (parser.parseViewCount(text).value !== null) viewText = text;
  }
  return { viewText, publishedText, isLiveViewerText };
}

function readDuration(badge: Element | null, parser: MetadataParser): number | null {
  if (!badge) return null;
  // Read the badge's own text node: the overlay's combined text can duplicate the value.
  const badgeText =
    badge.querySelector(`${yt.video.timeStatusText}, ${yt.lockup.badgeText}`)?.textContent ?? null;
  if (badgeText !== null) {
    const seconds = parser.parseClockDuration(badgeText);
    if (seconds !== null) return seconds;
  }
  const label = badge.getAttribute('aria-label');
  return label ? parser.parseAccessibleDuration(label) : null;
}

const VIDEO_ID = /^[\w-]{11}$/;

export function readVideoId(href: string | null): string | null {
  if (href === null) return null;
  let url: URL;
  try {
    url = new URL(href, 'https://www.youtube.com');
  } catch {
    return null;
  }
  const candidate = url.pathname.startsWith('/shorts/')
    ? url.pathname.slice('/shorts/'.length).split('/')[0]
    : url.searchParams.get('v');
  return candidate && VIDEO_ID.test(candidate) ? candidate : null;
}

function readChannelId(href: string | null): string | null {
  if (href === null) return null;
  const match = /^\/(?:channel\/(UC[\w-]{22})|(@[\w.-]+))/.exec(href);
  return match ? (match[1] ?? match[2] ?? null) : null;
}

function clean(text: string | null): string {
  return (text ?? '').replace(/\s+/g, ' ').trim();
}
