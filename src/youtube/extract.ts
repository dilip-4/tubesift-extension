import type { MetadataParser } from '@/core/normalization/locale';
import type { VideoMetadata } from '@/core/types/metadata';
import { isShortsPath } from './classify';
import { yt } from './selectors';

/**
 * Reads observable metadata from one `ytd-video-renderer`. Uses rendered text and accessibility
 * labels only (content scripts cannot and must not read YouTube's JavaScript objects).
 * All DOM text is treated as untrusted input: it is only parsed, never rendered as HTML.
 */
export function extractVideoMetadata(
  element: Element,
  parser: MetadataParser,
  referenceTime: number,
): VideoMetadata {
  const v = yt.video;
  const titleLink = element.querySelector(v.titleLink);
  const thumbnailLink = element.querySelector(v.thumbnailLink);
  const href = titleLink?.getAttribute('href') ?? thumbnailLink?.getAttribute('href') ?? null;

  const title = clean(titleLink?.getAttribute('title') ?? titleLink?.textContent ?? '');
  const channelLink = element.querySelector(v.channelLink);
  const channelHref = channelLink?.getAttribute('href') ?? null;

  const { viewText, publishedText, isLiveViewerText } = readMetadataLine(element);
  const views = viewText === null || isLiveViewerText ? null : parser.parseViewCount(viewText);
  const published =
    publishedText === null ? null : parser.parsePublished(publishedText, referenceTime);

  const timeStatus = element.querySelector(v.timeStatus);
  const overlayStyle = timeStatus?.getAttribute(v.overlayStyleAttr)?.toUpperCase() ?? null;

  const isShort = isShortsPath(href) || overlayStyle === 'SHORTS';
  const isLive = element.querySelector(v.liveBadge) !== null || overlayStyle === 'LIVE';
  const isUpcoming = overlayStyle === 'UPCOMING' || published?.kind === 'scheduled';

  return {
    videoId: readVideoId(href),
    title,
    channelName: channelLink ? clean(channelLink.textContent) || null : null,
    channelId: readChannelId(channelHref),
    videoUrl: href,
    viewCount: views?.value ?? null,
    viewCountPrecision: views?.precision ?? 'unknown',
    durationSeconds: isLive || isUpcoming ? null : readDuration(timeStatus, parser),
    publishedAt: published?.publishedAt ?? null,
    publishedText,
    publishedPrecision: published?.precision ?? 'unknown',
    isShort,
    isLive,
    isUpcoming,
  };
}

interface MetadataLine {
  readonly viewText: string | null;
  readonly publishedText: string | null;
  /** "447 watching" is a concurrent-viewer count, not a view count. */
  readonly isLiveViewerText: boolean;
}

function readMetadataLine(element: Element): MetadataLine {
  const items = [...element.querySelectorAll(yt.video.metadataItems)]
    .map((span) => clean(span.textContent))
    .filter((text) => text !== '');

  let viewText: string | null = null;
  let publishedText: string | null = null;
  let isLiveViewerText = false;
  for (const text of items) {
    if (/\bwatching\b/i.test(text)) {
      viewText = text;
      isLiveViewerText = true;
    } else if (/\bago\b|^(streamed|premiered|scheduled|premieres|yesterday)\b/i.test(text)) {
      publishedText ??= text;
    } else {
      viewText ??= text;
    }
  }
  return { viewText, publishedText, isLiveViewerText };
}

function readDuration(timeStatus: Element | null, parser: MetadataParser): number | null {
  if (!timeStatus) return null;
  // Read the single text node: the overlay's combined text duplicates the value ("1:53:081:53:08").
  const badgeText = timeStatus.querySelector(yt.video.timeStatusText)?.textContent ?? null;
  if (badgeText !== null) {
    const seconds = parser.parseClockDuration(badgeText);
    if (seconds !== null) return seconds;
  }
  const label = timeStatus.querySelector(yt.video.timeStatusBadge)?.getAttribute('aria-label');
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
