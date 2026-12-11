import { describe, expect, it } from 'vitest';
import { tokens } from '@/branding/brand';

/** WCAG 2.x relative luminance and contrast ratio. */
function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const lin = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r ?? 0) + 0.7152 * lin(g ?? 0) + 0.0722 * lin(b ?? 0);
}
function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return ((hi ?? 0) + 0.05) / ((lo ?? 0) + 0.05);
}

describe('design token contrast (WCAG AA, 4.5:1 for text)', () => {
  const { light, dark } = tokens.color;
  it.each([
    ['light text on surface', light.text, light.surface],
    ['light text on raised', light.text, light.surfaceRaised],
    ['light muted on surface', light.textMuted, light.surface],
    ['light muted on raised', light.textMuted, light.surfaceRaised],
    ['light danger on raised', light.danger, light.surfaceRaised],
    ['light accent on surface', tokens.color.accentUi, light.surface],
    ['light accent on raised', tokens.color.accentUi, light.surfaceRaised],
    ['dark text on surface', dark.text, dark.surface],
    ['dark muted on surface', dark.textMuted, dark.surface],
    ['dark muted on raised', dark.textMuted, dark.surfaceRaised],
    ['dark danger on raised', dark.danger, dark.surfaceRaised],
    ['dark accent on surface', tokens.color.accentOnDark, dark.surface],
    ['dark accent on raised', tokens.color.accentOnDark, dark.surfaceRaised],
    ['button text on accent', tokens.color.accentContrastText, tokens.color.accentUi],
  ])('%s', (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['light focus ring', light.focus, light.surface],
    ['dark focus ring', dark.focus, dark.surface],
  ])('%s has 3:1 non-text contrast', (_label, fg, bg) => {
    expect(contrast(fg, bg)).toBeGreaterThanOrEqual(3);
  });
});
