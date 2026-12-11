import { isPooledHidden, yt } from './selectors';

/**
 * What a direct child of a results section is, and therefore what TubeSift may do with it.
 *
 * | kind          | sort | filter              | written to |
 * |---------------|------|---------------------|------------|
 * | video         | yes  | yes                 | yes        |
 * | shorts-shelf  | no   | "Hide Shorts" only  | yes (hide) |
 * | sponsored     | no   | no                  | never      |
 * | everything else (playlist, channel, mixed shelf, unknown, pooled) — preserved untouched |
 */
export type ResultKind =
  'video' | 'shorts-shelf' | 'shelf' | 'playlist' | 'channel' | 'sponsored' | 'pooled' | 'unknown';

export function classifyResult(element: Element): ResultKind {
  const tag = element.tagName;
  // Sponsored first: nothing else about an ad matters.
  if (yt.sponsoredTags.has(tag)) return 'sponsored';
  if (isPooledHidden(element)) return 'pooled';

  switch (tag) {
    case yt.tags.video:
      return 'video';
    case yt.tags.playlistLockup:
      return 'playlist';
    case yt.tags.channel:
      return 'channel';
    case yt.tags.gridShelf:
    case yt.tags.reelShelf:
      return isConfidentShortsShelf(element) ? 'shorts-shelf' : 'shelf';
    default:
      return 'unknown';
  }
}

/** A shelf counts as Shorts only if it has links and every one of them is a Shorts link. */
function isConfidentShortsShelf(shelf: Element): boolean {
  const links = shelf.querySelectorAll(yt.shelf.itemLinks);
  if (links.length === 0) return false;
  for (const link of links) {
    if (!isShortsPath(link.getAttribute('href'))) return false;
  }
  return true;
}

export function isShortsPath(href: string | null): boolean {
  return href !== null && /^(?:https:\/\/www\.youtube\.com)?\/shorts\/[\w-]+/.test(href);
}
