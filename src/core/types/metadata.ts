/** How trustworthy a normalised value is. Abbreviated or relative source text is approximate. */
export type Precision = 'exact' | 'approximate' | 'unknown';

/**
 * Metadata observed for one video result. Values that are missing or could not be parsed are
 * `null`, never `0`: an unknown view count must not be confused with a video that has no views.
 */
export interface VideoMetadata {
  readonly videoId: string | null;
  readonly title: string;
  readonly channelName: string | null;
  readonly channelId: string | null;
  readonly videoUrl: string | null;

  readonly viewCount: number | null;
  readonly viewCountPrecision: Precision;

  readonly durationSeconds: number | null;

  /** Epoch milliseconds. */
  readonly publishedAt: number | null;
  readonly publishedText: string | null;
  readonly publishedPrecision: Precision;

  readonly isShort: boolean;
  readonly isLive: boolean;
  readonly isUpcoming: boolean;
}
