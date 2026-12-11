import { tokens } from '@/branding/brand';

/** The TubeSift mark (same geometry as assets/brand/icon-small.svg). Decorative by default. */
export function BrandMark({ size = 20 }: { size?: number }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
      focusable="false"
    >
      <rect x="0" y="0" width="16" height="16" rx="3.5" fill="#1c1f23" />
      <rect x="2" y="3" width="12" height="2" rx="1" fill="#eef0f2" />
      <rect x="4" y="7" width="8" height="2" rx="1" fill="#eef0f2" />
      <rect x="6" y="11" width="4" height="2" rx="1" fill={tokens.color.accent} />
    </svg>
  );
}
