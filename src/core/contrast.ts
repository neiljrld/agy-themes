/**
 * Alpha-composited WCAG 2.1 color contrast calculator.
 *
 * Strictly informational (soft warning badges only; never hard-fails CI per D4).
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

export type ThemeMode = 'dark' | 'light';

export interface RgbaColor {
  readonly r: number; // 0..255
  readonly g: number; // 0..255
  readonly b: number; // 0..255
  readonly a: number; // 0..1
}

export interface ContrastCheck {
  readonly id: string;
  readonly foregroundToken: string;
  readonly backgroundToken: string;
  readonly foregroundHex: string;
  readonly backgroundHex: string;
  readonly ratio: number;
  readonly threshold: 4.5 | 3.0;
  readonly passed: boolean;
}

export interface ThemeContrastReport {
  readonly passesAA: boolean;
  readonly minRatio: number;
  readonly checks: readonly ContrastCheck[];
  readonly warnings: readonly string[];
}

export interface ContrastSeedInput {
  readonly background?: string;
  readonly foreground?: string;
  readonly primary?: string;
  readonly primaryForeground?: string;
  readonly codeForeground?: string;
  readonly card?: string;
  readonly link?: string;
  readonly success?: string;
  readonly warning?: string;
  readonly error?: string;
}

export interface ContrastSyntaxInput {
  readonly comment?: string;
}

const OPAQUE_HEX_REGEX = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const ALPHA_CAPABLE_HEX_REGEX =
  /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

const MODE_DEFAULT_CORE_SEEDS: Readonly<
  Record<
    ThemeMode,
    {
      readonly background: string;
      readonly foreground: string;
      readonly primary: string;
      readonly primaryForeground: string;
      readonly codeForeground: string;
    }
  >
> = {
  dark: {
    background: '#0f1117',
    foreground: '#e6edf3',
    primary: '#60a5fa',
    primaryForeground: '#0f1117',
    codeForeground: '#e6edf3',
  },
  light: {
    background: '#ffffff',
    foreground: '#1f2328',
    primary: '#2563eb',
    primaryForeground: '#ffffff',
    codeForeground: '#1f2328',
  },
};

export function isOpaqueHexColor(value: string): boolean {
  return OPAQUE_HEX_REGEX.test(value);
}

export function isHexColor(value: string): boolean {
  return ALPHA_CAPABLE_HEX_REGEX.test(value);
}

export function parseHexColor(hex: string): RgbaColor | null {
  if (!ALPHA_CAPABLE_HEX_REGEX.test(hex)) {
    return null;
  }

  const digits = hex.slice(1);
  if (digits.length === 3) {
    const r = Number.parseInt((digits[0] ?? '0') + (digits[0] ?? '0'), 16);
    const g = Number.parseInt((digits[1] ?? '0') + (digits[1] ?? '0'), 16);
    const b = Number.parseInt((digits[2] ?? '0') + (digits[2] ?? '0'), 16);
    return { r, g, b, a: 1 };
  }

  const r = Number.parseInt(digits.slice(0, 2), 16);
  const g = Number.parseInt(digits.slice(2, 4), 16);
  const b = Number.parseInt(digits.slice(4, 6), 16);
  const a =
    digits.length === 8 ? Number.parseInt(digits.slice(6, 8), 16) / 255 : 1;

  return { r, g, b, a };
}

export function compositeOver(
  foreground: RgbaColor,
  background: RgbaColor,
): RgbaColor {
  const outAlpha = foreground.a + background.a * (1 - foreground.a);
  if (outAlpha <= 0) {
    return { r: 0, g: 0, b: 0, a: 0 };
  }

  const invFg = 1 - foreground.a;
  return {
    r:
      (foreground.r * foreground.a + background.r * background.a * invFg) /
      outAlpha,
    g:
      (foreground.g * foreground.a + background.g * background.a * invFg) /
      outAlpha,
    b:
      (foreground.b * foreground.a + background.b * background.a * invFg) /
      outAlpha,
    a: outAlpha,
  };
}

function linearizeChannel(channel255: number): number {
  const srgb = Math.min(Math.max(channel255 / 255, 0), 1);
  return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: RgbaColor): number {
  const r = linearizeChannel(color.r);
  const g = linearizeChannel(color.g);
  const b = linearizeChannel(color.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(fg: RgbaColor, bg: RgbaColor): number {
  const resolvedFg = fg.a < 1 ? compositeOver(fg, bg) : fg;
  const l1 = relativeLuminance(resolvedFg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function roundRatio(ratio: number): number {
  return Math.floor((ratio + 1e-9) * 100) / 100;
}

function resolveColor(
  candidate: string | undefined,
  fallbackHex: string,
): { readonly hex: string; readonly rgba: RgbaColor } {
  if (candidate) {
    const parsed = parseHexColor(candidate);
    if (parsed) {
      return { hex: candidate, rgba: parsed };
    }
  }
  const fallback = parseHexColor(fallbackHex) ?? { r: 0, g: 0, b: 0, a: 1 };
  return { hex: fallbackHex, rgba: fallback };
}

export function evaluateThemeContrast(
  seeds: ContrastSeedInput | undefined,
  syntax: ContrastSyntaxInput | undefined,
  mode: ThemeMode = 'dark',
): ThemeContrastReport {
  const defaults = MODE_DEFAULT_CORE_SEEDS[mode];

  const background = resolveColor(seeds?.background, defaults.background);
  const foreground = resolveColor(seeds?.foreground, defaults.foreground);
  const primary = resolveColor(seeds?.primary, defaults.primary);
  const primaryForeground = resolveColor(
    seeds?.primaryForeground,
    defaults.primaryForeground,
  );
  const codeForeground = resolveColor(
    seeds?.codeForeground,
    defaults.codeForeground,
  );

  const cardParsed = seeds?.card ? parseHexColor(seeds.card) : null;
  const cardSurface =
    seeds?.card && cardParsed
      ? {
          hex: seeds.card,
          rgba: compositeOver(cardParsed, background.rgba),
        }
      : null;

  const surfaces: ReadonlyArray<{
    readonly token: string;
    readonly hex: string;
    readonly rgba: RgbaColor;
  }> = cardSurface
    ? [
        { token: 'background', hex: background.hex, rgba: background.rgba },
        { token: 'card', hex: cardSurface.hex, rgba: cardSurface.rgba },
      ]
    : [{ token: 'background', hex: background.hex, rgba: background.rgba }];

  const checks: ContrastCheck[] = [];
  const warnings: string[] = [];

  const recordCheck = (
    foregroundToken: string,
    fgHex: string,
    fgRgba: RgbaColor,
    backgroundToken: string,
    bgHex: string,
    bgRgba: RgbaColor,
    threshold: 4.5 | 3.0,
  ): void => {
    const rawRatio = contrastRatio(fgRgba, bgRgba);
    const ratio = roundRatio(rawRatio);
    const passed = rawRatio >= threshold;
    checks.push({
      id: `${foregroundToken}-on-${backgroundToken}`,
      foregroundToken,
      backgroundToken,
      foregroundHex: fgHex,
      backgroundHex: bgHex,
      ratio,
      threshold,
      passed,
    });
    if (!passed) {
      warnings.push(
        `Low contrast: ${foregroundToken} (${fgHex}) on ${backgroundToken} (${bgHex}) is ${ratio.toFixed(2)}:1 (recommended >= ${threshold.toFixed(1)}:1).`,
      );
    }
  };

  // Body text (>= 4.5:1)
  for (const surface of surfaces) {
    recordCheck(
      'foreground',
      foreground.hex,
      foreground.rgba,
      surface.token,
      surface.hex,
      surface.rgba,
      4.5,
    );
  }

  // Primary button text (>= 4.5:1)
  recordCheck(
    'primaryForeground',
    primaryForeground.hex,
    primaryForeground.rgba,
    'primary',
    primary.hex,
    primary.rgba,
    4.5,
  );

  // Inline code foreground (>= 3.0:1)
  for (const surface of surfaces) {
    recordCheck(
      'codeForeground',
      codeForeground.hex,
      codeForeground.rgba,
      surface.token,
      surface.hex,
      surface.rgba,
      3.0,
    );
  }

  // Optional accents & syntax comment (>= 3.0:1, evaluated only when declared)
  const optionalAccents: ReadonlyArray<readonly [string, string | undefined]> =
    [
      ['link', seeds?.link],
      ['success', seeds?.success],
      ['warning', seeds?.warning],
      ['error', seeds?.error],
      ['syntax.comment', syntax?.comment],
    ];

  for (const [token, hex] of optionalAccents) {
    if (!hex) continue;
    const parsed = parseHexColor(hex);
    if (!parsed) continue;
    for (const surface of surfaces) {
      recordCheck(
        token,
        hex,
        parsed,
        surface.token,
        surface.hex,
        surface.rgba,
        3.0,
      );
    }
  }

  const minRatio =
    checks.length > 0 ? Math.min(...checks.map((check) => check.ratio)) : 21;

  return {
    passesAA: warnings.length === 0,
    minRatio,
    checks,
    warnings,
  };
}
