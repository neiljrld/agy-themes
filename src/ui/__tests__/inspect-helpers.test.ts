import { describe, expect, it } from 'vitest';
import { SUPPORTED_LICENSES } from '../../core/licenses';
import { SIZE_LIMITS } from '../../core/spec';
import { validatePack } from '../../core/validator';
import {
  inspectDroppedEntries,
  inspectPastedThemeJsonc,
  inspectVirtualFiles,
  MAX_DROPPED_FILES,
  SAMPLE_BROKEN_THEME_JSONC,
  SAMPLE_VALID_THEME_JSONC,
  selectFileListEntries,
} from '../lib/local-pack-loader';
import {
  LICENSE_DROPDOWN_OPTIONS,
  sanitizeTag,
  sanitizeTags,
  serializeSubmissionJson,
} from '../lib/submission-generator';

const VALID_PLUGIN_JSON = JSON.stringify({
  name: 'cozy-tea-room',
  displayName: 'Cozy Tea Room',
  description: 'Warm matcha and ceramic tones for Antigravity.',
  version: '1.0.0',
  author: 'Creator',
});

const VALID_SUBMISSION_JSON = JSON.stringify({
  schemaVersion: 1,
  license: 'MIT',
  tags: ['dark', 'cozy'],
});

const MINIMAL_VALID_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#1e1b18"/></svg>';

const MINIMAL_PNG_BYTES = new Uint8Array([
  0x89,
  0x50,
  0x4e,
  0x47,
  0x0d,
  0x0a,
  0x1a,
  0x0a, // PNG signature
  0x00,
  0x00,
  0x00,
  0x0d, // IHDR length 13
  0x49,
  0x48,
  0x44,
  0x52, // IHDR
  0x00,
  0x00,
  0x00,
  0x01, // width 1
  0x00,
  0x00,
  0x00,
  0x01, // height 1
  0x08,
  0x02,
  0x00,
  0x00,
  0x00, // bit depth, color, etc.
]);

const FAKE_GIF_BYTES = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00,
]);

const encoder = new TextEncoder();

describe('submission-generator', () => {
  it('exposes every supported SPDX license with plain-English labels', () => {
    expect(LICENSE_DROPDOWN_OPTIONS).toHaveLength(SUPPORTED_LICENSES.length);
    const ids = new Set(LICENSE_DROPDOWN_OPTIONS.map((opt) => opt.value));
    for (const lic of SUPPORTED_LICENSES) {
      expect(ids.has(lic.id)).toBe(true);
    }
    expect(LICENSE_DROPDOWN_OPTIONS[0]?.value).toBe('MIT');
  });

  it('sanitizes tags to lowercase kebab-case, deduplicates, and caps length/count', () => {
    expect(sanitizeTag('  Cozy_Dark!! Theme  ')).toBe('cozy-dark-theme');
    expect(sanitizeTag('---Animated SVG---')).toBe('animated-svg');
    expect(sanitizeTag('A'.repeat(60)).length).toBe(40);
    expect(sanitizeTag('!!!')).toBe('');

    const many = Array.from({ length: 30 }, (_, i) => `Tag ${i}`);
    const sanitized = sanitizeTags(['Dark Mode', 'dark-mode', '', ...many]);
    expect(sanitized.length).toBe(20);
    expect(sanitized[0]).toBe('dark-mode');
    expect(new Set(sanitized).size).toBe(sanitized.length);
  });

  it('serializes valid deterministic submission.json passing validatePack() for every SPDX license', () => {
    for (const lic of SUPPORTED_LICENSES) {
      const json = serializeSubmissionJson({
        license: lic.id,
        tags: ['Dark Mode', 'cozy', 'cozy'],
        desktopAppVersion: '2.42.0',
        cliCompatible: true,
      });

      expect(json.endsWith('\n')).toBe(true);
      const parsed = JSON.parse(json) as {
        schemaVersion: number;
        license: string;
        tags: string[];
        testedOn?: { desktopAppVersion?: string; cliCompatible?: boolean };
      };
      expect(parsed.schemaVersion).toBe(1);
      expect(parsed.license).toBe(lic.id);
      expect(parsed.tags).toEqual(['dark-mode', 'cozy']);
      expect(parsed.testedOn).toEqual({
        desktopAppVersion: '2.42.0',
        cliCompatible: true,
      });

      const check = validatePack('cozy-tea-room', {
        'plugin.json': VALID_PLUGIN_JSON,
        'submission.json': json,
        'themes/pasted-theme.json': SAMPLE_VALID_THEME_JSONC,
      });
      expect(check.ok, `License ${lic.id} failed validation`).toBe(true);
      expect(check.errors).toHaveLength(0);
      expect(check.summary.submission?.bundleEligible).toBe(lic.bundleEligible);
    }
  });
});

describe('local-pack-loader DoS bounds & untrusted drop defense', () => {
  it('rejects > MAX_DROPPED_FILES before calling readBytes past the cap', async () => {
    let readCalls = 0;
    const entries = Array.from({ length: MAX_DROPPED_FILES + 10 }, (_, i) => ({
      relativePath: `my-pack/assets/f-${i}.svg`,
      size: 64,
      readBytes: async () => {
        readCalls += 1;
        return encoder.encode(MINIMAL_VALID_SVG);
      },
    }));

    const result = await inspectDroppedEntries(entries);
    expect(result.allErrors.some((e) => e.code === 'FILE_COUNT_EXCEEDED')).toBe(
      true,
    );
    expect(readCalls).toBeLessThanOrEqual(MAX_DROPPED_FILES);
    expect(result.canGenerateSubmission).toBe(false);
  });

  it('rejects packs exceeding 20 MiB BEFORE reading file #6 and rejects single > 4 MiB PNGs', async () => {
    let sixthFileRead = false;
    const fourMiB = SIZE_LIMITS.MAX_RASTER_BYTES;
    const multiEntries = [
      {
        relativePath: 'big-pack/plugin.json',
        size: VALID_PLUGIN_JSON.length,
        readBytes: async () => encoder.encode(VALID_PLUGIN_JSON),
      },
      ...Array.from({ length: 5 }, (_, i) => ({
        relativePath: `big-pack/assets/p-${i}.png`,
        size: fourMiB,
        readBytes: async () => new Uint8Array(fourMiB),
      })),
      {
        relativePath: 'big-pack/assets/p-5.png',
        size: fourMiB,
        readBytes: async () => {
          sixthFileRead = true;
          return new Uint8Array(16);
        },
      },
    ];

    const multiResult = await inspectDroppedEntries(multiEntries);
    expect(sixthFileRead).toBe(false);
    expect(
      multiResult.allErrors.some((e) => e.code === 'PACK_SIZE_EXCEEDED'),
    ).toBe(true);
    expect(multiResult.canGenerateSubmission).toBe(false);

    let singleOversizedRead = false;
    const singleResult = await inspectDroppedEntries([
      {
        relativePath: 'big-pack/assets/huge.png',
        size: SIZE_LIMITS.MAX_RASTER_BYTES + 1,
        readBytes: async () => {
          singleOversizedRead = true;
          return new Uint8Array(16);
        },
      },
    ]);
    expect(singleOversizedRead).toBe(false);
    expect(
      singleResult.allErrors.some((e) => e.code === 'ASSET_SIZE_EXCEEDED'),
    ).toBe(true);
  });

  it('skips .git/ and node_modules/ without reading their bytes and flags DISALLOWED_PATH', async () => {
    let forbiddenRead = false;
    const entries = [
      {
        relativePath: 'cozy-tea-room/plugin.json',
        size: VALID_PLUGIN_JSON.length,
        readBytes: async () => encoder.encode(VALID_PLUGIN_JSON),
      },
      {
        relativePath: 'cozy-tea-room/themes/tea.json',
        size: SAMPLE_VALID_THEME_JSONC.length,
        readBytes: async () => encoder.encode(SAMPLE_VALID_THEME_JSONC),
      },
      {
        relativePath: 'cozy-tea-room/.git/config',
        size: 120,
        readBytes: async () => {
          forbiddenRead = true;
          return encoder.encode('secret');
        },
      },
      {
        relativePath: 'cozy-tea-room/node_modules/pkg/index.js',
        size: 120,
        readBytes: async () => {
          forbiddenRead = true;
          return encoder.encode('evil()');
        },
      },
    ];

    const result = await inspectDroppedEntries(entries);
    expect(forbiddenRead).toBe(false);
    const disallowed = result.preErrors.filter(
      (e) => e.code === 'DISALLOWED_PATH',
    );
    expect(disallowed).toHaveLength(2);
    expect(result.canGenerateSubmission).toBe(false);
  });

  it('does not truncate real pack files when 200+ .git/ entries precede them in file lists', async () => {
    let gitReadCalls = 0;
    const rawEntries = [
      ...Array.from({ length: 200 }, (_, i) => ({
        relativePath: `cozy-tea-room/.git/objects/ab/obj-${i}`,
        size: 64,
        readBytes: async () => {
          gitReadCalls += 1;
          return encoder.encode('git-blob');
        },
      })),
      {
        relativePath: 'cozy-tea-room/plugin.json',
        size: VALID_PLUGIN_JSON.length,
        readBytes: async () => encoder.encode(VALID_PLUGIN_JSON),
      },
      {
        relativePath: 'cozy-tea-room/themes/tea.json',
        size: SAMPLE_VALID_THEME_JSONC.length,
        readBytes: async () => encoder.encode(SAMPLE_VALID_THEME_JSONC),
      },
    ];

    const selected = selectFileListEntries(rawEntries);
    const result = await inspectDroppedEntries(selected);
    expect(gitReadCalls).toBe(0);
    expect(result.themes).toHaveLength(1);
    expect(
      result.preErrors.filter((e) => e.code === 'DISALLOWED_PATH'),
    ).toHaveLength(1);
    expect(result.allErrors.some((e) => e.code === 'FILE_COUNT_EXCEEDED')).toBe(
      false,
    );
  });

  it('rejects Zip-Slip traversal, Windows backslashes, NUL bytes, and executable payloads', () => {
    const result = inspectVirtualFiles('cozy-tea-room', {
      'plugin.json': VALID_PLUGIN_JSON,
      'submission.json': VALID_SUBMISSION_JSON,
      'themes/tea.json': SAMPLE_VALID_THEME_JSONC,
      '../escape.svg': MINIMAL_VALID_SVG,
      'assets\\win.svg': MINIMAL_VALID_SVG,
      'assets/nul.svg\0.png': MINIMAL_PNG_BYTES,
      'hooks.json': '{}',
      'mcp_config.json': '{}',
      'skills/evil/SKILL.md': '# bad',
    });

    const codes = new Set(result.allErrors.map((e) => e.code));
    expect(codes.has('TRAVERSAL')).toBe(true);
    expect(codes.has('INVALID_CHAR')).toBe(true);
    expect(codes.has('DISALLOWED_PATH')).toBe(true);
    expect(result.canGenerateSubmission).toBe(false);
  });

  it('rejects malicious SVGs (<script>, <svg:script>, onload=) and disguised .gif renamed .png', () => {
    const result = inspectVirtualFiles('cozy-tea-room', {
      'plugin.json': VALID_PLUGIN_JSON,
      'submission.json': VALID_SUBMISSION_JSON,
      'themes/tea.json': SAMPLE_VALID_THEME_JSONC,
      'assets/a.svg':
        '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      'assets/b.svg':
        '<svg xmlns="http://www.w3.org/2000/svg"><svg:script>alert(1)</svg:script></svg>',
      'assets/c.svg':
        '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"><rect width="1" height="1"/></svg>',
      'assets/disguised.png': FAKE_GIF_BYTES,
    });

    const paths = new Set(result.allErrors.map((e) => e.path));
    expect(paths.has('assets/a.svg')).toBe(true);
    expect(paths.has('assets/b.svg')).toBe(true);
    expect(paths.has('assets/c.svg')).toBe(true);
    expect(paths.has('assets/disguised.png')).toBe(true);
    expect(
      result.allErrors.some((e) => e.code === 'RASTER_UNSUPPORTED_GIF'),
    ).toBe(true);
  });

  it('unlocks submission.json generator when valid folder only lacks submission.json and passes Uint8Array assets', () => {
    const themeWithAssets = JSON.stringify({
      id: 'matcha-room',
      label: 'Matcha Room',
      mode: 'dark',
      seeds: {
        background: '#161b17',
        foreground: '#ecebe4',
        primary: '#97c29f',
        primaryForeground: '#141a15',
        codeForeground: '#ecebe4',
      },
      wallpapers: {
        home: { src: 'assets/home.svg', rendering: 'auto', opacity: 1 },
        chat: { src: 'assets/chat.png', rendering: 'auto', opacity: 0.9 },
      },
    });

    const result = inspectVirtualFiles('cozy-tea-room', {
      'plugin.json': VALID_PLUGIN_JSON,
      'themes/matcha-room.json': themeWithAssets,
      'assets/home.svg': encoder.encode(MINIMAL_VALID_SVG),
      'assets/chat.png': MINIMAL_PNG_BYTES,
    });

    expect(result.allErrors).toHaveLength(1);
    expect(result.allErrors[0]?.code).toBe('MISSING_SUBMISSION_MANIFEST');
    expect(result.canGenerateSubmission).toBe(true);
    expect(result.themes).toHaveLength(1);
    expect(result.assets['assets/home.svg']?.kind).toBe('svg');
    expect(result.assets['assets/home.svg']?.bytes).toBeInstanceOf(Uint8Array);
    expect(result.assets['assets/chat.png']?.kind).toBe('png');
    expect(result.assets['assets/chat.png']?.bytes).toBeInstanceOf(Uint8Array);
  });

  it('detects duplicate theme IDs and malformed JSONC', () => {
    const dupTheme = JSON.stringify({
      id: 'same-id',
      label: 'First Theme',
      mode: 'dark',
    });
    const dupThemeTwo = JSON.stringify({
      id: 'same-id',
      label: 'Second Theme',
      mode: 'dark',
    });

    const result = inspectVirtualFiles('cozy-tea-room', {
      'plugin.json': VALID_PLUGIN_JSON,
      'submission.json': VALID_SUBMISSION_JSON,
      'themes/one.json': dupTheme,
      'themes/two.json': dupThemeTwo,
      'themes/broken.json': '{ not valid jsonc',
    });

    const codes = new Set(result.allErrors.map((e) => e.code));
    expect(codes.has('DUPLICATE_THEME_ID')).toBe(true);
    expect(codes.has('INVALID_JSONC')).toBe(true);
  });
});

describe('inspectPastedThemeJsonc', () => {
  it('validates SAMPLE_VALID_THEME_JSONC with zero errors and provides live preview data', () => {
    const result = inspectPastedThemeJsonc(SAMPLE_VALID_THEME_JSONC);
    expect(result.sourceKind).toBe('paste');
    expect(result.allErrors).toHaveLength(0);
    expect(result.themes).toHaveLength(1);
    expect(result.canGenerateSubmission).toBe(true);
  });

  it('catches alpha core seed and invalid opacity in SAMPLE_BROKEN_THEME_JSONC and reserved built-in labels', () => {
    const broken = inspectPastedThemeJsonc(SAMPLE_BROKEN_THEME_JSONC);
    expect(broken.allErrors.length).toBeGreaterThanOrEqual(2);
    const brokenMessages = broken.allErrors.map((e) => e.message).join('\n');
    expect(brokenMessages.toLowerCase()).toContain('opaque');
    expect(brokenMessages).toContain('opacity');
    expect(broken.canGenerateSubmission).toBe(false);

    const reserved = inspectPastedThemeJsonc(
      JSON.stringify({
        id: 'my-reserved',
        label: 'Tokyo Night',
        mode: 'dark',
        seeds: {
          background: '#1a1b26',
          foreground: '#c0caf5',
          primary: '#7aa2f7',
          primaryForeground: '#1a1b26',
          codeForeground: '#c0caf5',
        },
      }),
    );
    expect(
      reserved.allErrors.some((e) => e.code === 'RESERVED_THEME_LABEL'),
    ).toBe(true);
    expect(reserved.canGenerateSubmission).toBe(false);
  });

  it('rejects empty paste and paste exceeding 64 KiB', () => {
    const empty = inspectPastedThemeJsonc('   ');
    expect(empty.allErrors.some((e) => e.code === 'EMPTY_PASTE')).toBe(true);

    const oversized = inspectPastedThemeJsonc(
      `// ${'a'.repeat(SIZE_LIMITS.MAX_THEME_JSON_BYTES + 5)}\n{}`,
    );
    expect(
      oversized.allErrors.some((e) => e.code === 'PASTE_SIZE_EXCEEDED'),
    ).toBe(true);
  });
});
