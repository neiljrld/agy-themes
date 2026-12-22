import {
  isHexColor,
  isOpaqueHexColor,
  type ThemeContrastReport,
  type ThemeMode,
} from '../../core/contrast';
import type { RasterFormat } from '../../core/magic-bytes';
import type { ValidatedWallpapers } from '../../core/validator';

/**
 * Pure asset source accepted by `ThemePreviewer`.
 * Designed with zero `fetch()` coupling so `/pack/<slug>` and `/inspect`
 * (local dropped `Uint8Array` files) share the exact same previewer component.
 */
export interface PreviewAssetSource {
  readonly kind: 'svg' | RasterFormat;
  readonly animated: boolean;
  readonly bytes?: Uint8Array;
  readonly url?: string;
}

export interface PreviewThemeData {
  readonly id: string;
  readonly label: string;
  readonly mode: ThemeMode;
  readonly seeds: Readonly<Record<string, string>>;
  readonly syntax: Readonly<Record<string, string>>;
  readonly wallpapers: ValidatedWallpapers;
  readonly contrast: ThemeContrastReport;
}

export interface ThemePreviewerProps {
  readonly themes: readonly PreviewThemeData[];
  readonly activeThemeId: string;
  readonly onSelectTheme: (themeId: string) => void;
  readonly assets: Readonly<Record<string, PreviewAssetSource>>;
  readonly packName: string;
  readonly suggestedPrompts?: readonly string[];
}

export interface ResolvedThemePalette {
  readonly background: string;
  readonly foreground: string;
  readonly primary: string;
  readonly primaryForeground: string;
  readonly codeForeground: string;
  readonly sidebar: string;
  readonly card: string;
  readonly homeGlow: string;
  readonly border: string;
  readonly cardBorder: string;
  readonly link: string;
  readonly success: string;
  readonly warning: string;
  readonly error: string;
  readonly mutedCodeBg: string;
}

const MODE_DEFAULTS: Readonly<
  Record<
    ThemeMode,
    {
      readonly background: string;
      readonly foreground: string;
      readonly primary: string;
      readonly primaryForeground: string;
      readonly codeForeground: string;
      readonly sidebar: string;
      readonly card: string;
      readonly homeGlow: string;
      readonly border: string;
      readonly cardBorder: string;
      readonly link: string;
      readonly success: string;
      readonly warning: string;
      readonly error: string;
      readonly mutedCodeBg: string;
    }
  >
> = {
  dark: {
    background: '#0f1117',
    foreground: '#e6edf3',
    primary: '#60a5fa',
    primaryForeground: '#0f1117',
    codeForeground: '#e6edf3',
    sidebar: '#0b0d12',
    card: '#161a23',
    homeGlow: '#60a5fa22',
    border: '#ffffff1c',
    cardBorder: '#ffffff24',
    link: '#7dd3fc',
    success: '#4ade80',
    warning: '#fbbf24',
    error: '#f87171',
    mutedCodeBg: 'rgba(255, 255, 255, 0.04)',
  },
  light: {
    background: '#ffffff',
    foreground: '#1f2328',
    primary: '#2563eb',
    primaryForeground: '#ffffff',
    codeForeground: '#1f2328',
    sidebar: '#f6f8fa',
    card: '#ffffff',
    homeGlow: '#2563eb1c',
    border: '#1f23281c',
    cardBorder: '#1f232826',
    link: '#0969da',
    success: '#1a7f37',
    warning: '#9a6700',
    error: '#cf222e',
    mutedCodeBg: 'rgba(0, 0, 0, 0.04)',
  },
};

function pickOpaque(value: string | undefined, fallback: string): string {
  return value && isOpaqueHexColor(value) ? value : fallback;
}

function pickHex(value: string | undefined, fallback: string): string {
  return value && isHexColor(value) ? value : fallback;
}

export function resolveThemePalette(
  theme: PreviewThemeData,
  strongContrast: boolean,
): ResolvedThemePalette {
  const d = MODE_DEFAULTS[theme.mode];
  const s = theme.seeds;

  const sidebarBase = pickHex(s.sidebar, d.sidebar);
  const cardBase = pickHex(s.card, d.card);
  const borderBase = pickHex(s.border, d.border);
  const cardBorderBase = pickHex(s.cardBorder, d.cardBorder);

  return {
    background: pickOpaque(s.background, d.background),
    foreground: pickOpaque(s.foreground, d.foreground),
    primary: pickOpaque(s.primary, d.primary),
    primaryForeground: pickOpaque(s.primaryForeground, d.primaryForeground),
    codeForeground: pickOpaque(s.codeForeground, d.codeForeground),
    sidebar: strongContrast
      ? pickHex(s.sidebarStrong, sidebarBase)
      : sidebarBase,
    card: strongContrast ? pickHex(s.cardStrong, cardBase) : cardBase,
    homeGlow: pickHex(s.homeGlow, d.homeGlow),
    border: strongContrast ? pickHex(s.borderStrong, borderBase) : borderBase,
    cardBorder: strongContrast
      ? pickHex(s.cardBorderStrong, cardBorderBase)
      : cardBorderBase,
    link: pickHex(s.link, d.link),
    success: pickHex(s.success, d.success),
    warning: pickHex(s.warning, d.warning),
    error: pickHex(s.error, d.error),
    mutedCodeBg: d.mutedCodeBg,
  };
}
