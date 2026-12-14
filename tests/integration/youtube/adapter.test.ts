import { beforeEach, describe, expect, it } from 'vitest';
import { englishParser, getMetadataParser } from '@/core/normalization/locale';
import { classifyResult } from '@/youtube/classify';
import { extractVideoMetadata, readVideoId } from '@/youtube/extract';
import { OccurrenceRegistry } from '@/youtube/registry';
import {
  adSlot,
  appendSection,
  channel,
  continuation,
  lockupMix,
  lockupPlaylist,
  lockupVideo,
  mixedShelf,
  mount,
  playlist,
  promotedVideo,
  searchPage,
  section,
  shortsShelf,
  unknownItem,
  video,
} from '../../fixtures/youtube-dom';

const REF = Date.UTC(2026, 11, 11);
const YEAR = 365.2425 * 24 * 3600 * 1000;

function firstItem(markup: string): Element {
  const list = mount(searchPage([section([markup])]));
  const item = list.querySelector('ytd-item-section-renderer > #contents > *');
  if (!item) throw new Error('no item');
  return item;
}

describe('classifyResult', () => {
  it.each([
    ['regular video', video({ id: 'aaaaaaaaaaa' }), 'video'],
    ['live video', video({ id: 'aaaaaaaaaaa', live: true }), 'video'],
    ['playlist / course', playlist('aaaaaaaaaaa'), 'playlist'],
    ['channel card', channel('someone'), 'channel'],
    ['in-feed ad', adSlot(), 'sponsored'],
    ['promoted video (contains a video renderer)', promotedVideo(), 'sponsored'],
    ['Shorts shelf', shortsShelf(['short000001', 'short000002']), 'shorts-shelf'],
    ['mixed shelf', mixedShelf(), 'shelf'],
    ['unknown component', unknownItem(), 'unknown'],
    ['pooled hidden video', video({ id: 'aaaaaaaaaaa', hidden: true }), 'pooled'],
  ])('%s', (_label, markup, kind) => {
    expect(classifyResult(firstItem(markup))).toBe(kind);
  });

  it('does not treat an empty shelf as Shorts', () => {
    expect(classifyResult(firstItem('<grid-shelf-view-model></grid-shelf-view-model>'))).toBe(
      'shelf',
    );
  });
});

describe('extractVideoMetadata', () => {
  it('reads a regular video in the compact search UI', () => {
    const el = firstItem(
      video({
        id: 'abcdefghijk',
        title: 'Synthetic tutorial',
        channel: 'synthetic-teacher',
        meta: ['3.7M', '7y ago'],
        duration: '2:48:08',
      }),
    );
    expect(extractVideoMetadata(el, englishParser, REF)).toEqual({
      videoId: 'abcdefghijk',
      title: 'Synthetic tutorial',
      channelName: 'synthetic-teacher',
      channelId: '@synthetic-teacher',
      videoUrl: '/watch?v=abcdefghijk&pp=synthetic',
      viewCount: 3_700_000,
      viewCountPrecision: 'approximate',
      durationSeconds: 10_088,
      publishedAt: REF - 7 * YEAR,
      publishedText: '7y ago',
      publishedPrecision: 'approximate',
      isShort: false,
      isLive: false,
      isUpcoming: false,
    });
  });

  it('treats live "watching" counts as unknown views and has no duration', () => {
    const m = extractVideoMetadata(
      firstItem(video({ id: 'livelivelive'.slice(0, 11), meta: ['447 watching'], live: true })),
      englishParser,
      REF,
    );
    expect(m).toMatchObject({
      isLive: true,
      viewCount: null,
      viewCountPrecision: 'unknown',
      durationSeconds: null,
      publishedAt: null,
    });
  });

  it('does not mistake a recorded stream for a live one', () => {
    const m = extractVideoMetadata(
      firstItem(
        video({ id: 'recorded001', meta: ['76K', 'Streamed 10y ago'], duration: '1:02:03' }),
      ),
      englishParser,
      REF,
    );
    expect(m).toMatchObject({ isLive: false, viewCount: 76_000, durationSeconds: 3723 });
    expect(m.publishedAt).toBe(REF - 10 * YEAR);
  });

  it('detects upcoming streams from the overlay or scheduled text', () => {
    const byOverlay = extractVideoMetadata(
      firstItem(video({ id: 'upcoming001', overlayStyle: 'UPCOMING', duration: 'UPCOMING' })),
      englishParser,
      REF,
    );
    expect(byOverlay).toMatchObject({ isUpcoming: true, durationSeconds: null });

    const byText = extractVideoMetadata(
      firstItem(video({ id: 'upcoming002', meta: ['Scheduled for 12/25/26, 10:00 AM'] })),
      englishParser,
      REF,
    );
    expect(byText).toMatchObject({ isUpcoming: true, publishedAt: null });
  });

  it('identifies Shorts by link or overlay, never by duration', () => {
    expect(
      extractVideoMetadata(
        firstItem(video({ id: 'shortlink01', shortsLink: true })),
        englishParser,
        REF,
      ).isShort,
    ).toBe(true);
    expect(
      extractVideoMetadata(
        firstItem(video({ id: 'shortover01', overlayStyle: 'SHORTS' })),
        englishParser,
        REF,
      ).isShort,
    ).toBe(true);
    expect(
      extractVideoMetadata(
        firstItem(video({ id: 'tinyvideo01', duration: '0:15' })),
        englishParser,
        REF,
      ).isShort,
    ).toBe(false);
  });

  it('reads the single badge text, not the duplicated overlay text', () => {
    const m = extractVideoMetadata(
      firstItem(video({ id: 'duplicate01', duration: '1:53:08', duplicateOverlayText: true })),
      englishParser,
      REF,
    );
    expect(m.durationSeconds).toBe(6788);
  });

  it('falls back to the accessible duration label', () => {
    const m = extractVideoMetadata(
      firstItem(video({ id: 'labelonly01', durationLabel: '13 minutes, 42 seconds' })),
      englishParser,
      REF,
    );
    expect(m.durationSeconds).toBe(822);
  });

  it('returns unknown values when metadata is missing', () => {
    const m = extractVideoMetadata(firstItem(video({ id: 'missing0001' })), englishParser, REF);
    expect(m).toMatchObject({
      viewCount: null,
      durationSeconds: null,
      publishedAt: null,
      publishedText: null,
    });
  });

  it('returns unknown values for unsupported locales (no guessing)', () => {
    const m = extractVideoMetadata(
      firstItem(
        video({ id: 'german00001', meta: ['1,2 Mio. Aufrufe', 'vor 3 Jahren'], duration: '4:05' }),
      ),
      getMetadataParser('de'),
      REF,
    );
    expect(m).toMatchObject({ viewCount: null, publishedAt: null, durationSeconds: 245 });
  });

  it('treats metadata text as plain text (no HTML interpretation)', () => {
    const m = extractVideoMetadata(
      firstItem(video({ id: 'htmltitle01', title: '<img src=x onerror=alert(1)>' })),
      englishParser,
      REF,
    );
    expect(m.title).toBe('<img src=x onerror=alert(1)>');
    expect(document.querySelector('img')).toBeNull();
  });
});

describe('yt-lockup-view-model video cards (newer layout)', () => {
  const lockup = (o: Parameters<typeof lockupVideo>[0]) => firstItem(lockupVideo(o));

  it.each([
    ['video lockup', lockupVideo({ id: 'abcdefghijk' }), 'video'],
    ['Shorts lockup', lockupVideo({ id: 'abcdefghijk', shortsLink: true }), 'video'],
    ['playlist lockup (list=)', lockupPlaylist('abcdefghijk'), 'playlist'],
    ['Mix lockup (list=RD…&start_radio=1)', lockupMix('abcdefghijk'), 'playlist'],
    [
      'lockup YouTube has not filled in yet (no links)',
      '<yt-lockup-view-model><div>x</div></yt-lockup-view-model>',
      'pending',
    ],
    [
      'video lockup with absolute links',
      lockupVideo({ id: 'abcdefghijk' }).replaceAll('"/watch', '"https://www.youtube.com/watch'),
      'video',
    ],
    [
      'playlist lockup with absolute links',
      lockupPlaylist('abcdefghijk').replaceAll('href="/', 'href="https://www.youtube.com/'),
      'playlist',
    ],
    [
      'lockup whose links are not recognised',
      lockupVideo({ id: 'abcdefghijk' }).replaceAll('"/watch?v=', '"/v2/video/'),
      'unknown',
    ],
    ['legacy synthetic playlist lockup', playlist('abcdefghijk'), 'playlist'],
  ] as const)('classifies a %s', (_name, markup, kind) => {
    expect(classifyResult(firstItem(markup))).toBe(kind);
  });

  it('reads views, age, duration, channel and title as observed on 2026-12-11', () => {
    const meta = extractVideoMetadata(
      lockup({
        id: 'abcdefghijk',
        title: 'Synthetic final',
        channel: 'SyntheticChess',
        meta: ['476K', '8h ago'],
        metaLabels: ['476 thousand views', '8 hours ago'],
        duration: '15:13',
        durationLabel: '15 minutes, 13 seconds',
        newBadge: true,
      }),
      englishParser,
      REF,
    );
    expect(meta).toMatchObject({
      videoId: 'abcdefghijk',
      title: 'Synthetic final',
      channelName: 'SyntheticChess',
      channelId: '@SyntheticChess',
      viewCount: 476_000,
      durationSeconds: 913,
      publishedAt: REF - 8 * 3600 * 1000,
      publishedText: '8h ago',
      isShort: false,
      isLive: false,
      isUpcoming: false,
    });
  });

  it.each(['Synthetic Channel', 'Watching Paint', '365', 'Long Ago'])(
    'is not confused by the channel name "%s" shown as plain metadata text',
    (channelName) => {
      const meta = extractVideoMetadata(
        lockup({
          id: 'abcdefghijk',
          meta: [channelName, '476K views', '8h ago'],
          duration: '15:13',
        }),
        englishParser,
        REF,
      );
      expect(meta).toMatchObject({
        viewCount: 476_000,
        publishedAt: REF - 8 * 3600 * 1000,
        durationSeconds: 913,
        isLive: false,
      });
    },
  );

  it('ignores the description row and the "New" badge', () => {
    const meta = extractVideoMetadata(
      lockup({ id: 'abcdefghijk', meta: [], newBadge: true, description: '9M views 2 years ago' }),
      englishParser,
      REF,
    );
    expect(meta.viewCount).toBeNull();
    expect(meta.publishedAt).toBeNull();
    expect(meta.durationSeconds).toBeNull();
  });

  it('falls back to the accessible label when the visible text is empty', () => {
    const meta = extractVideoMetadata(
      lockup({ id: 'abcdefghijk', meta: ['', ''], metaLabels: ['1.2M views', '3 years ago'] }),
      englishParser,
      REF,
    );
    expect(meta.viewCount).toBe(1_200_000);
    expect(meta.publishedAt).not.toBeNull();
  });

  it('reads the duration from the accessible label when the badge text is not a clock', () => {
    const meta = extractVideoMetadata(
      lockup({ id: 'abcdefghijk', duration: '', durationLabel: '1 hour, 2 minutes, 3 seconds' }),
      englishParser,
      REF,
    );
    expect(meta.durationSeconds).toBe(3723);
  });

  it('detects live and upcoming streams and drops their durations and viewer counts', () => {
    const live = extractVideoMetadata(
      lockup({ id: 'abcdefghijk', meta: ['1.2K watching'], statusBadge: 'LIVE' }),
      englishParser,
      REF,
    );
    expect(live).toMatchObject({ isLive: true, viewCount: null, durationSeconds: null });
    const upcoming = extractVideoMetadata(
      lockup({ id: 'abcdefghijk', statusBadge: 'UPCOMING' }),
      englishParser,
      REF,
    );
    expect(upcoming).toMatchObject({ isUpcoming: true, durationSeconds: null });
  });

  it('marks Shorts lockups as Shorts', () => {
    const meta = extractVideoMetadata(
      lockup({ id: 'abcdefghijk', shortsLink: true }),
      englishParser,
      REF,
    );
    expect(meta).toMatchObject({ isShort: true, videoId: 'abcdefghijk' });
  });

  it('re-extracts when YouTube fills in a lockup duration late', () => {
    const list = mount(searchPage([section([lockupVideo({ id: 'abcdefghijk' })])]));
    const registry = new OccurrenceRegistry('s1', englishParser, REF);
    const first = registry.scan(list).items[0];
    expect(first?.metadata?.durationSeconds).toBeNull();
    const text = list.querySelector('yt-thumbnail-bottom-overlay-view-model div');
    text?.replaceChildren(
      ...firstItem(lockupVideo({ id: 'x', duration: '4:00' })).querySelectorAll(
        'yt-thumbnail-badge-view-model',
      ),
    );
    const second = registry.scan(list);
    expect(second.items[0]?.metadata?.durationSeconds).toBe(240);
    expect(second.items[0]?.id).toBe(first?.id); // same result, same identity
    expect(second.added).toHaveLength(0);
  });
});

describe('readVideoId', () => {
  it.each([
    ['/watch?v=abcdefghijk&pp=x', 'abcdefghijk'],
    ['/shorts/abcdefghijk', 'abcdefghijk'],
    ['https://www.youtube.com/watch?v=abcdefghijk', 'abcdefghijk'],
    ['/watch?v=short', null],
    ['/playlist?list=PL1', null],
    [null, null],
  ])('%s → %s', (href, id) => {
    expect(readVideoId(href)).toBe(id);
  });
});

describe('OccurrenceRegistry', () => {
  let registry: OccurrenceRegistry;
  beforeEach(() => {
    registry = new OccurrenceRegistry('s1', englishParser, REF);
  });

  it('scans across sections in DOM order with default CSS orders', () => {
    const list = mount(
      searchPage([
        section([video({ id: 'video000001' }), adSlot(), playlist('playlist001')]),
        section([video({ id: 'video000002' })]),
        continuation(),
      ]),
    );
    const { items, added } = registry.scan(list);
    expect(items.map((i) => [i.kind, i.originalIndex, i.defaultOrder])).toEqual([
      ['video', 0, 10_101],
      ['sponsored', 1, 10_102],
      ['playlist', 2, 10_103],
      ['video', 3, 20_101],
    ]);
    expect(added).toHaveLength(4);
  });

  it('gives duplicate videos distinct occurrence identities', () => {
    const list = mount(
      searchPage([section([video({ id: 'samevideo01' }), video({ id: 'samevideo01' })])]),
    );
    const [a, b] = registry.scan(list).items;
    expect(a?.metadata?.videoId).toBe('samevideo01');
    expect(b?.metadata?.videoId).toBe('samevideo01');
    expect(a?.id).not.toBe(b?.id);
  });

  it('skips hidden sections and does not count pooled items as added', () => {
    const list = mount(
      searchPage([
        section([video({ id: 'visible0001' }), video({ id: 'stalepool01', hidden: true })]),
        section([video({ id: 'oldsection1' })], { hidden: true }),
      ]),
    );
    const { items, added } = registry.scan(list);
    expect(items.map((i) => i.kind)).toEqual(['video', 'pooled']);
    expect(added.map((i) => i.kind)).toEqual(['video']);
  });

  it('keeps identity when YouTube fills in late data, and re-extracts it', () => {
    const list = mount(
      searchPage([section([video({ id: 'latedata001', meta: ['1K', '1d ago'] })])]),
    );
    const first = registry.scan(list).items[0];
    expect(first?.metadata?.durationSeconds).toBeNull();

    const badge = list.querySelector('.ytBadgeShapeText');
    if (badge) badge.textContent = '12:30';
    const second = registry.scan(list);
    expect(second.added).toHaveLength(0);
    expect(second.items[0]?.id).toBe(first?.id);
    expect(second.items[0]?.metadata?.durationSeconds).toBe(750);
  });

  it('assigns a new identity when YouTube re-stamps an element with another result', () => {
    const list = mount(searchPage([section([video({ id: 'original001' })])]));
    const first = registry.scan(list).items[0];
    for (const link of list.querySelectorAll('a#thumbnail, a#video-title')) {
      link.setAttribute('href', '/watch?v=restamped01');
    }
    const second = registry.scan(list);
    expect(second.items[0]?.id).not.toBe(first?.id);
    expect(second.items[0]?.metadata?.videoId).toBe('restamped01');
    expect(second.added).toHaveLength(1);
  });

  it('reports only newly appended items on rescan', () => {
    const list = mount(searchPage([section([video({ id: 'firstpage01' })]), continuation()]));
    registry.scan(list);
    appendSection(list, [video({ id: 'secondpage1' }), video({ id: 'secondpage2' })]);
    const { items, added } = registry.scan(list);
    expect(items).toHaveLength(3);
    expect(added.map((i) => i.metadata?.videoId)).toEqual(['secondpage1', 'secondpage2']);
  });
});
