/**
 * Single source of truth for verified Google Antigravity Theme Plugin constants
 * and AgyThemes repository limits.
 *
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

export const SPEC_VERSION = '2026-12-22';

export const SIZE_LIMITS = {
  MAX_THEMES_PER_PLUGIN: 32,
  MAX_THEME_JSON_BYTES: 64 * 1024, // 64 KiB
  MAX_SVG_BYTES: 512 * 1024, // 512 KiB
  MAX_RASTER_BYTES: 4 * 1024 * 1024, // 4 MiB
  MAX_PACK_TOTAL_BYTES: 20 * 1024 * 1024, // 20 MiB (safely under CF Pages 25 MiB single-file cap)
  MAX_ZIP_BYTES: 25 * 1024 * 1024, // 25 MiB (Cloudflare Pages single-file limit)
} as const;

export const MAX_PACK_SLUG_LENGTH = 64;

export const RASTER_ASSET_EXTENSIONS = [
  '.webp',
  '.png',
  '.jpg',
  '.jpeg',
] as const;

export const ALLOWED_ASSET_EXTENSIONS = [
  '.svg',
  ...RASTER_ASSET_EXTENSIONS,
] as const;

export const CORE_SEED_KEYS = [
  'background',
  'foreground',
  'primary',
  'primaryForeground',
  'codeForeground',
] as const;

export const EXTRA_SEED_KEYS = [
  'sidebar',
  'card',
  'homeGlow',
  'border',
  'cardBorder',
  'link',
  'success',
  'warning',
  'error',
  'sidebarStrong',
  'cardStrong',
  'borderStrong',
  'cardBorderStrong',
] as const;

export const SYNTAX_TOKEN_KEYS = [
  'comment',
  'punctuation',
  'property',
  'deleted',
  'inserted',
  'tag',
  'constant',
  'number',
  'string',
  'attrName',
  'builtin',
  'operator',
  'variable',
  'attrValue',
  'keyword',
  'function',
  'className',
  'regex',
] as const;

export const RESERVED_LABELS = {
  both: ['Default', 'Catppuccin', 'Everforest', 'Gruvbox Material'],
  light: ['Default Light', 'Legacy Light', 'One Light', 'Solarized Light'],
  dark: [
    'Default Dark',
    'Legacy Dark',
    'Dracula',
    'Monokai',
    'Nord',
    'One Dark Pro',
    'Solarized Dark',
    'Tokyo Night',
    'Vesper',
  ],
} as const;

export const HOME_FADE_MASK_STOPS = [
  { offsetPercent: 0, opacity: 1 },
  { offsetPercent: 12, opacity: 1 },
  { offsetPercent: 35, opacity: 0.6 },
  { offsetPercent: 55, opacity: 0.25 },
  { offsetPercent: 72, opacity: 0.07 },
  { offsetPercent: 85, opacity: 0 },
  { offsetPercent: 100, opacity: 0 },
] as const;

export const STRONG_CONTRAST_CHAT_VEIL_OPACITY = 0.55;
