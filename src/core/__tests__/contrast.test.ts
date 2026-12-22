import { describe, expect, it } from 'vitest';
import {
  compositeOver,
  contrastRatio,
  evaluateThemeContrast,
  isHexColor,
  isOpaqueHexColor,
  parseHexColor,
} from '../contrast';

describe('Hex color parsing & validation helpers', () => {
  it('parses #rgb, #rrggbb, and #rrggbbaa case-insensitively', () => {
    expect(parseHexColor('#fff')).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseHexColor('#000')).toEqual({ r: 0, g: 0, b: 0, a: 1 });
    expect(parseHexColor('#f59E3d')).toEqual({ r: 245, g: 158, b: 61, a: 1 });
    expect(parseHexColor('#11223300')).toEqual({ r: 17, g: 34, b: 51, a: 0 });
    const half = parseHexColor('#ffffff80');
    expect(half).not.toBeNull();
    expect(half?.a).toBeCloseTo(128 / 255, 5);
  });

  it('rejects malformed hex values and 4-digit #rgba', () => {
    for (const invalid of [
      '',
      '#',
      '#12',
      '#1234',
      '#12345',
      '#1234567',
      '#123456789',
      'ffffff',
      '#gggggg',
      'rgb(0,0,0)',
    ]) {
      expect(parseHexColor(invalid)).toBeNull();
      expect(isHexColor(invalid)).toBe(false);
    }
  });

  it('distinguishes opaque (#rgb/#rrggbb) from alpha-bearing (#rrggbbaa) hex strings', () => {
    expect(isOpaqueHexColor('#fff')).toBe(true);
    expect(isOpaqueHexColor('#14121d')).toBe(true);
    expect(isOpaqueHexColor('#14121dff')).toBe(false);
    expect(isHexColor('#14121dff')).toBe(true);
    expect(isHexColor('#14121d80')).toBe(true);
  });
});

describe('Alpha compositing & WCAG 2.1 contrast math', () => {
  it('computes exact 21:1 for black/white and 1:1 for identical colors', () => {
    const white = parseHexColor('#fff');
    const black = parseHexColor('#000');
    expect(white).not.toBeNull();
    expect(black).not.toBeNull();
    if (!white || !black) return;
    expect(contrastRatio(white, black)).toBeCloseTo(21, 2);
    expect(contrastRatio(black, white)).toBeCloseTo(21, 2);
    expect(contrastRatio(white, white)).toBeCloseTo(1, 5);
    expect(contrastRatio(black, black)).toBeCloseTo(1, 5);
  });

  it('alpha-composites semi-transparent card over opaque background', () => {
    const black = parseHexColor('#000000');
    const whiteHalf = parseHexColor('#ffffff80');
    expect(black).not.toBeNull();
    expect(whiteHalf).not.toBeNull();
    if (!black || !whiteHalf) return;
    const composited = compositeOver(whiteHalf, black);
    expect(composited.a).toBe(1);
    expect(composited.r).toBeCloseTo(128, 0);
    expect(composited.g).toBeCloseTo(128, 0);
    expect(composited.b).toBeCloseTo(128, 0);
  });
});

describe('evaluateThemeContrast', () => {
  it('passes AA on a well-contrasted dark theme with zero warnings', () => {
    const report = evaluateThemeContrast(
      {
        background: '#14121d',
        foreground: '#f2ece4',
        primary: '#f59e3d',
        primaryForeground: '#14121d',
        codeForeground: '#f7c96e',
        card: '#1d1a29',
        link: '#67d4f1',
        success: '#6ee07b',
        warning: '#f7b955',
        error: '#f27474',
      },
      { comment: '#8e86a8' },
      'dark',
    );
    expect(report.passesAA).toBe(true);
    expect(report.warnings).toHaveLength(0);
    expect(report.checks.length).toBeGreaterThanOrEqual(10);
  });

  it('composites translucent card (#rrggbbaa) over background before evaluating card contrast', () => {
    // Light foreground on dark background passes, but a bright 85% opaque white card
    // over dark background makes light foreground unreadable on card.
    const report = evaluateThemeContrast(
      {
        background: '#101018',
        foreground: '#f5f5f5',
        primary: '#2563eb',
        primaryForeground: '#ffffff',
        codeForeground: '#93c5fd',
        card: '#ffffffd9',
      },
      undefined,
      'dark',
    );
    expect(report.passesAA).toBe(false);
    const cardCheck = report.checks.find(
      (check) =>
        check.foregroundToken === 'foreground' &&
        check.backgroundToken === 'card',
    );
    expect(cardCheck).toBeDefined();
    expect(cardCheck?.passed).toBe(false);
    expect(cardCheck?.threshold).toBe(4.5);
    expect(report.warnings.length).toBeGreaterThan(0);
  });

  it('enforces 4.5:1 for body/primary and 3.0:1 for accents/comments as informational soft warnings only', () => {
    // #767676 on #ffffff is ~4.54:1 (passes 4.5); #888888 on #ffffff is ~3.54:1 (fails 4.5, passes 3.0)
    const report = evaluateThemeContrast(
      {
        background: '#fff',
        foreground: '#888888',
        primary: '#000',
        primaryForeground: '#fff',
        codeForeground: '#888888',
        link: '#888888',
      },
      { comment: '#888888' },
      'light',
    );
    const fgCheck = report.checks.find(
      (c) =>
        c.foregroundToken === 'foreground' &&
        c.backgroundToken === 'background',
    );
    const codeCheck = report.checks.find(
      (c) =>
        c.foregroundToken === 'codeForeground' &&
        c.backgroundToken === 'background',
    );
    const commentCheck = report.checks.find(
      (c) =>
        c.foregroundToken === 'syntax.comment' &&
        c.backgroundToken === 'background',
    );

    expect(fgCheck?.threshold).toBe(4.5);
    expect(fgCheck?.passed).toBe(false);
    expect(codeCheck?.threshold).toBe(3.0);
    expect(codeCheck?.passed).toBe(true);
    expect(commentCheck?.threshold).toBe(3.0);
    expect(commentCheck?.passed).toBe(true);
    expect(report.passesAA).toBe(false);
    expect(report.warnings).toHaveLength(1);
  });

  it('falls back gracefully when optional seeds and syntax are omitted', () => {
    const darkReport = evaluateThemeContrast(
      { background: '#111111', foreground: '#eeeeee' },
      undefined,
      'dark',
    );
    expect(darkReport.passesAA).toBe(true);
    expect(darkReport.warnings).toHaveLength(0);

    const lightReport = evaluateThemeContrast(undefined, undefined, 'light');
    expect(lightReport.passesAA).toBe(true);
    expect(lightReport.checks.length).toBeGreaterThan(0);
  });

  it('never displays 4.50:1 on a failing borderline check (floors display ratio)', () => {
    // #767776 on #ffffff is ~4.4964:1 (fails 4.5:1; must display 4.49, not 4.50)
    const report = evaluateThemeContrast(
      {
        background: '#ffffff',
        foreground: '#767776',
        primary: '#000000',
        primaryForeground: '#ffffff',
        codeForeground: '#000000',
      },
      undefined,
      'light',
    );
    const fgCheck = report.checks.find(
      (c) =>
        c.foregroundToken === 'foreground' &&
        c.backgroundToken === 'background',
    );
    expect(fgCheck?.passed).toBe(false);
    expect(fgCheck?.ratio).toBe(4.49);
    expect(report.warnings[0]).toContain('4.49:1');
    expect(report.warnings[0]).not.toContain('4.50:1');
  });
});
