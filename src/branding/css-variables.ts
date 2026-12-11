import { tokens } from './brand';

export type ColorScheme = 'light' | 'dark';

/**
 * CSS custom-property declarations generated from the design tokens, so the toolbar and the popup
 * share one source of colours, type and spacing. Values come only from `tokens` (no user data).
 */
export function themeDeclarations(scheme: ColorScheme): string {
  const palette = tokens.color[scheme];
  return [
    `color-scheme: ${scheme}`,
    `--ts-accent: ${scheme === 'dark' ? tokens.color.accentOnDark : tokens.color.accentUi}`,
    `--ts-accent-hover: ${scheme === 'dark' ? tokens.color.accentOnDarkHover : tokens.color.accentHover}`,
    `--ts-accent-strong: ${tokens.color.accentUi}`,
    `--ts-accent-contrast: ${tokens.color.accentContrastText}`,
    `--ts-surface: ${palette.surface}`,
    `--ts-surface-raised: ${palette.surfaceRaised}`,
    `--ts-border: ${palette.border}`,
    `--ts-text: ${palette.text}`,
    `--ts-text-muted: ${palette.textMuted}`,
    `--ts-focus: ${palette.focus}`,
    `--ts-danger: ${palette.danger}`,
  ].join('; ');
}

/** Declarations that do not depend on the colour scheme. */
export function baseDeclarations(): string {
  return [
    `--ts-font: ${tokens.font.family}`,
    `--ts-size-sm: ${tokens.font.sizeSm}`,
    `--ts-size-md: ${tokens.font.sizeMd}`,
    `--ts-size-lg: ${tokens.font.sizeLg}`,
    `--ts-radius-sm: ${tokens.radius.sm}`,
    `--ts-radius-md: ${tokens.radius.md}`,
    `--ts-radius-pill: ${tokens.radius.pill}`,
    `--ts-space-xs: ${tokens.space.xs}`,
    `--ts-space-sm: ${tokens.space.sm}`,
    `--ts-space-md: ${tokens.space.md}`,
    `--ts-space-lg: ${tokens.space.lg}`,
  ].join('; ');
}

/**
 * Stylesheet text that defines the variables on `selector`, switching palette with a
 * `data-theme="light|dark"` attribute on that element.
 */
export function themeStylesheet(selector: string): string {
  return `${selector} { ${baseDeclarations()}; ${themeDeclarations('light')}; }
${selector}[data-theme="dark"] { ${themeDeclarations('dark')}; }`;
}
