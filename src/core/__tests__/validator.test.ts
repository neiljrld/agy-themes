import { describe, expect, it } from 'vitest';
import { RESERVED_LABELS, SIZE_LIMITS } from '../spec';
import {
  type PackFileMap,
  validateGlobalPluginNames,
  validatePack,
} from '../validator';

const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x02,
  0x00, 0x00, 0x00,
]);

function makeAnimatedWebp(): Uint8Array {
  // RIFF (12) + VP8X (8 + 10) + ANIM (8 + 6) = 44 bytes (riffSize = 36)
  const buf = new Uint8Array(44);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf[4] = 36;
  buf.set([0x57, 0x45, 0x50, 0x50], 8); // WEBP (note: W E B P is 0x57 0x45 0x42 0x50!)
  buf[10] = 0x42; // fix 'B'
  buf.set([0x56, 0x50, 0x38, 0x58], 12); // VP8X
  buf[16] = 10;
  buf[20] = 0x02; // animation flag
  buf.set([0x41, 0x4e, 0x49, 0x4d], 30); // ANIM
  buf[34] = 6;
  return buf;
}

const VALID_STATIC_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="#14121d"/></svg>';

const VALID_ANIMATED_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><style>@keyframes glow { 0% { opacity: 0.4; } 100% { opacity: 1; } }</style><rect width="100" height="100" fill="#f59e3d"/></svg>';

function makeMinimalPack(
  overrides: Record<string, Uint8Array | string | undefined> = {},
): PackFileMap {
  const base: Record<string, Uint8Array | string> = {
    'plugin.json': JSON.stringify(
      {
        name: 'midnight-ink',
        description: 'Clean dark palette pack for AgyThemes tests.',
      },
      null,
      2,
    ),
    'submission.json': JSON.stringify(
      {
        schemaVersion: 1,
        license: 'MIT',
        tags: ['dark', 'minimal'],
      },
      null,
      2,
    ),
    'themes/midnight.json': JSON.stringify(
      {
        id: 'midnight',
        label: 'Midnight Ink',
        mode: 'dark',
        seeds: {
          background: '#11131a',
          foreground: '#eef2f6',
          primary: '#60a5fa',
          primaryForeground: '#0b1020',
          codeForeground: '#93c5fd',
          card: '#1b1f2b',
        },
        syntax: {
          comment: '#8b95a7',
        },
      },
      null,
      2,
    ),
  };

  for (const [key, value] of Object.entries(overrides)) {
    if (value === undefined) {
      delete base[key];
    } else {
      base[key] = value;
    }
  }
  return base;
}

describe('validatePack — valid packs & metadata', () => {
  it('accepts a valid minimal palette-only pack with JSONC comments and trailing commas', () => {
    const files = makeMinimalPack({
      'plugin.json': `{
        // JSONC comment allowed in official plugin.json
        "name": "midnight-ink",
        "displayName": "Midnight Ink",
        "description": "Minimal dark palette.",
        "version": "1.0.0",
        "author": { "name": "Creator", "url": "https://github.com/creator" },
        "homepage": "https://example.com/midnight-ink",
        "repository": { "type": "git", "url": "https://github.com/creator/midnight-ink" },
        "suggestedPrompts": ["Apply Midnight Ink"],
      }`,
      'themes/midnight.json': `{
        /* Defaults id from filename and mode to dark */
        "label": "Midnight Ink",
        "seeds": {
          "background": "#111",
          "foreground": "#eee",
          "primary": "#60a5fa",
          "primaryForeground": "#000",
          "codeForeground": "#93c5fd",
          "card": "#1a1e2acc",
        },
      }`,
      'README.md': '# Midnight Ink\n',
      'LICENSE.md': 'MIT License\n',
    });

    const result = validatePack('midnight-ink', files);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.summary).toBeDefined();
    expect(result.summary?.submission?.bundleEligible).toBe(true);
    expect(result.summary?.hasReadme).toBe(true);
    expect(result.summary?.licenseFile).toBe('LICENSE.md');
    expect(result.summary?.themes[0]?.id).toBe('midnight');
    expect(result.summary?.themes[0]?.mode).toBe('dark');
    expect(result.summary?.themes[0]?.contrast.passesAA).toBe(true);
  });

  it('allows paired Dark + Light themes sharing the same label and detects animated SVG/WebP wallpapers', () => {
    const files = makeMinimalPack({
      'plugin.json': JSON.stringify({
        name: 'sunset-duo',
        description: 'Paired dark and light sunset themes.',
        logo: 'assets/logo.svg',
      }),
      'submission.json': JSON.stringify({
        schemaVersion: 1,
        license: 'GPL-3.0-only',
        tags: ['sunset', 'animated-svg'],
        testedOn: { desktopAppVersion: '2.42.0', cliCompatible: true },
      }),
      'themes/midnight.json': undefined,
      'themes/sunset-dark.json': JSON.stringify({
        id: 'sunset-dark',
        label: 'Overworld Sunset',
        mode: 'dark',
        seeds: {
          background: '#14121d',
          foreground: '#f2ece4',
          primary: '#f59e3d',
          primaryForeground: '#14121d',
          codeForeground: '#f7c96e',
        },
        wallpapers: {
          home: {
            src: 'assets/home.svg',
            rendering: 'auto',
            opacity: 1,
          },
          chat: {
            src: 'assets/chat.webp',
            rendering: 'pixelated',
            opacity: 0.85,
          },
        },
      }),
      'themes/sunset-light.json': JSON.stringify({
        id: 'sunset-light',
        label: 'Overworld Sunset',
        mode: 'light',
        seeds: {
          background: '#faf6f0',
          foreground: '#1f1a24',
          primary: '#c2410c',
          primaryForeground: '#ffffff',
          codeForeground: '#9a3412',
        },
        wallpapers: {
          chatColumn: {
            src: 'assets/gutter.png',
            opacity: 0.5,
          },
        },
      }),
      'assets/logo.svg': VALID_STATIC_SVG,
      'assets/home.svg': VALID_ANIMATED_SVG,
      'assets/chat.webp': makeAnimatedWebp(),
      'assets/gutter.png': VALID_PNG,
      LICENSE: 'GPLv3 text',
    });

    const result = validatePack('sunset-duo', files);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual([]);
    expect(result.summary?.submission?.bundleEligible).toBe(false);
    expect(result.summary?.hasWallpapers).toBe(true);
    expect(result.summary?.hasAnimatedAssets).toBe(true);
    expect(result.summary?.themes).toHaveLength(2);
    const dark = result.summary?.themes.find((t) => t.id === 'sunset-dark');
    const light = result.summary?.themes.find((t) => t.id === 'sunset-light');
    expect(dark?.animated).toBe(true);
    expect(light?.animated).toBe(false);
  });

  it('accepts optional LICENSE.txt and emits non-blocking soft warnings for orphan assets and low contrast', () => {
    const files = makeMinimalPack({
      'LICENSE.txt': 'MIT License',
      'assets/unused-frame.svg': VALID_STATIC_SVG,
      'themes/midnight.json': JSON.stringify({
        id: 'midnight',
        label: 'Subtle Fog',
        mode: 'dark',
        seeds: {
          background: '#222222',
          foreground: '#333333',
          primary: '#444444',
          primaryForeground: '#555555',
          codeForeground: '#333333',
        },
      }),
    });

    const result = validatePack('midnight-ink', files);
    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.warnings.some((w) => w.code === 'ORPHAN_ASSET')).toBe(true);
    expect(result.warnings.some((w) => w.code === 'LOW_CONTRAST')).toBe(true);
    expect(result.summary?.themes[0]?.contrast.passesAA).toBe(false);
  });
});

describe('validatePack — exact byte & count boundaries', () => {
  it('enforces exact 64 KiB theme JSON boundary', () => {
    const prefix = '{"id":"t","label":"Exact","mode":"dark"/*';
    const suffix = '*/}';
    const padLen =
      SIZE_LIMITS.MAX_THEME_JSON_BYTES - prefix.length - suffix.length;
    const exactJson = `${prefix}${'a'.repeat(padLen)}${suffix}`;
    expect(new TextEncoder().encode(exactJson).byteLength).toBe(
      SIZE_LIMITS.MAX_THEME_JSON_BYTES,
    );

    expect(
      validatePack(
        'ok-pack',
        makeMinimalPack({ 'themes/midnight.json': exactJson }),
      ).ok,
    ).toBe(true);

    const overJson = `${prefix}${'a'.repeat(padLen + 1)}${suffix}`;
    const overResult = validatePack(
      'ok-pack',
      makeMinimalPack({ 'themes/midnight.json': overJson }),
    );
    expect(overResult.ok).toBe(false);
    expect(
      overResult.errors.some((e) => e.code === 'THEME_SIZE_EXCEEDED'),
    ).toBe(true);
  });

  it('enforces 1..32 themes per pack', () => {
    const zeroResult = validatePack(
      'empty-themes',
      makeMinimalPack({ 'themes/midnight.json': undefined }),
    );
    expect(zeroResult.ok).toBe(false);
    expect(
      zeroResult.errors.some((e) => e.code === 'THEME_COUNT_INVALID'),
    ).toBe(true);

    const files32 = makeMinimalPack({ 'themes/midnight.json': undefined });
    const map32: Record<string, Uint8Array | string> = { ...files32 };
    for (let i = 1; i <= 32; i += 1) {
      map32[`themes/t-${i}.json`] = JSON.stringify({
        id: `t-${i}`,
        label: `Theme ${i}`,
        mode: 'dark',
      });
    }
    expect(validatePack('pack-32', map32).ok).toBe(true);

    const map33: Record<string, Uint8Array | string> = {
      ...map32,
      'themes/t-33.json': JSON.stringify({
        id: 't-33',
        label: 'Theme 33',
        mode: 'dark',
      }),
    };
    const res33 = validatePack('pack-33', map33);
    expect(res33.ok).toBe(false);
    expect(res33.errors.some((e) => e.code === 'THEME_COUNT_INVALID')).toBe(
      true,
    );
  });

  it('enforces 512 KiB SVG, 4 MiB raster, and 20 MiB total pack caps', () => {
    const overSvg = `<svg xmlns="http://www.w3.org/2000/svg"><!--${'x'.repeat(SIZE_LIMITS.MAX_SVG_BYTES)}--></svg>`;
    const svgRes = validatePack(
      'svg-cap',
      makeMinimalPack({ 'assets/big.svg': overSvg }),
    );
    expect(svgRes.ok).toBe(false);
    expect(svgRes.errors.some((e) => e.code === 'ASSET_SIZE_EXCEEDED')).toBe(
      true,
    );

    const exactRaster = new Uint8Array(SIZE_LIMITS.MAX_RASTER_BYTES);
    exactRaster.set(VALID_PNG, 0);
    expect(
      validatePack(
        'raster-exact',
        makeMinimalPack({ 'assets/bg.png': exactRaster }),
      ).ok,
    ).toBe(true);

    const overRaster = new Uint8Array(SIZE_LIMITS.MAX_RASTER_BYTES + 1);
    overRaster.set(VALID_PNG, 0);
    const rasterRes = validatePack(
      'raster-over',
      makeMinimalPack({ 'assets/bg.png': overRaster }),
    );
    expect(rasterRes.ok).toBe(false);
    expect(rasterRes.errors.some((e) => e.code === 'ASSET_SIZE_EXCEEDED')).toBe(
      true,
    );

    // 6 valid 3.5 MiB PNGs = 21 MiB > 20 MiB pack cap (each individually <= 4 MiB)
    const chunk = new Uint8Array(3.5 * 1024 * 1024);
    chunk.set(VALID_PNG, 0);
    const bigPack: Record<string, Uint8Array | string> = {
      ...makeMinimalPack(),
      'assets/a1.png': chunk,
      'assets/a2.png': chunk,
      'assets/a3.png': chunk,
      'assets/a4.png': chunk,
      'assets/a5.png': chunk,
      'assets/a6.png': chunk,
    };
    const packCapRes = validatePack('too-heavy', bigPack);
    expect(packCapRes.ok).toBe(false);
    expect(packCapRes.errors.some((e) => e.code === 'PACK_SIZE_EXCEEDED')).toBe(
      true,
    );
  });
});

describe('validatePack — strict schemas, silent drops, collisions & reserved labels', () => {
  it('rejects alpha hex (#rrggbbaa) in core seeds, invalid opacity/rendering, disabled:true, and unknown keys', () => {
    const coreAlpha = validatePack(
      'alpha-core',
      makeMinimalPack({
        'themes/midnight.json': JSON.stringify({
          id: 'midnight',
          label: 'Alpha Core',
          seeds: { background: '#112233aa' },
        }),
      }),
    );
    expect(coreAlpha.ok).toBe(false);

    const zeroOpacity = validatePack(
      'op-0',
      makeMinimalPack({
        'assets/bg.svg': VALID_STATIC_SVG,
        'themes/midnight.json': JSON.stringify({
          id: 'midnight',
          label: 'Zero Op',
          wallpapers: { home: { src: 'assets/bg.svg', opacity: 0 } },
        }),
      }),
    );
    expect(zeroOpacity.ok).toBe(false);

    const highOpacity = validatePack(
      'op-high',
      makeMinimalPack({
        'assets/bg.svg': VALID_STATIC_SVG,
        'themes/midnight.json': JSON.stringify({
          id: 'midnight',
          label: 'High Op',
          wallpapers: { home: { src: 'assets/bg.svg', opacity: 1.1 } },
        }),
      }),
    );
    expect(highOpacity.ok).toBe(false);

    const disabledPlugin = validatePack(
      'disabled-pack',
      makeMinimalPack({
        'plugin.json': JSON.stringify({
          name: 'disabled-pack',
          description: 'Should fail.',
          disabled: true,
        }),
      }),
    );
    expect(disabledPlugin.ok).toBe(false);
    expect(
      disabledPlugin.errors.some((e) => e.code === 'PLUGIN_DISABLED'),
    ).toBe(true);

    const unknownPluginKey = validatePack(
      'extra-plugin',
      makeMinimalPack({
        'plugin.json': JSON.stringify({
          name: 'extra-plugin',
          description: 'Unknown key test.',
          customField: 'dropped silently by Antigravity',
        }),
      }),
    );
    expect(unknownPluginKey.ok).toBe(false);

    const unknownThemeKey = validatePack(
      'extra-theme',
      makeMinimalPack({
        'themes/midnight.json': JSON.stringify({
          id: 'midnight',
          label: 'Unknown Key',
          unknownProp: true,
        }),
      }),
    );
    expect(unknownThemeKey.ok).toBe(false);

    const missingWallpaper = validatePack(
      'missing-asset',
      makeMinimalPack({
        'themes/midnight.json': JSON.stringify({
          id: 'midnight',
          label: 'Missing WP',
          wallpapers: { home: { src: 'assets/does-not-exist.svg' } },
        }),
      }),
    );
    expect(missingWallpaper.ok).toBe(false);
    expect(
      missingWallpaper.errors.some((e) => e.code === 'MISSING_ASSET'),
    ).toBe(true);

    const traversalThemeId = validatePack(
      'bad-theme-id',
      makeMinimalPack({
        'themes/midnight.json': JSON.stringify({
          id: '../escape',
          label: 'Escape Attempt',
        }),
      }),
    );
    expect(traversalThemeId.ok).toBe(false);

    const hugePluginJson = `{"name":"huge","description":"${'x'.repeat(SIZE_LIMITS.MAX_THEME_JSON_BYTES)}"}`;
    const oversizedManifest = validatePack(
      'huge-manifest',
      makeMinimalPack({ 'plugin.json': hugePluginJson }),
    );
    expect(oversizedManifest.ok).toBe(false);
    expect(
      oversizedManifest.errors.some((e) => e.code === 'MANIFEST_SIZE_EXCEEDED'),
    ).toBe(true);
  });

  it('rejects duplicate theme ids and same-mode duplicate labels', () => {
    const dupId = validatePack(
      'dup-id',
      makeMinimalPack({
        'themes/a.json': JSON.stringify({ id: 'same', label: 'First' }),
        'themes/b.json': JSON.stringify({ id: 'same', label: 'Second' }),
      }),
    );
    expect(dupId.ok).toBe(false);
    expect(dupId.errors.some((e) => e.code === 'DUPLICATE_THEME_ID')).toBe(
      true,
    );

    const dupLabel = validatePack(
      'dup-label',
      makeMinimalPack({
        'themes/a.json': JSON.stringify({
          id: 'a',
          label: 'Ocean Breeze',
          mode: 'dark',
        }),
        'themes/b.json': JSON.stringify({
          id: 'b',
          label: 'ocean breeze',
          mode: 'dark',
        }),
      }),
    );
    expect(dupLabel.ok).toBe(false);
    expect(
      dupLabel.errors.some((e) => e.code === 'DUPLICATE_THEME_LABEL'),
    ).toBe(true);
  });

  it('blocks all 17 reserved built-in labels case-insensitively in their scoped mode(s)', () => {
    for (const label of RESERVED_LABELS.both) {
      for (const mode of ['dark', 'light'] as const) {
        const res = validatePack(
          'reserved-both',
          makeMinimalPack({
            'themes/midnight.json': JSON.stringify({
              id: 'custom-id',
              label: label.toUpperCase(),
              mode,
            }),
          }),
        );
        expect(res.ok, `Expected "${label}" (${mode}) to fail`).toBe(false);
        expect(res.errors.some((e) => e.code === 'RESERVED_THEME_LABEL')).toBe(
          true,
        );
      }
    }

    for (const label of RESERVED_LABELS.light) {
      const res = validatePack(
        'reserved-light',
        makeMinimalPack({
          'themes/midnight.json': JSON.stringify({
            id: 'custom-id',
            label: label.toLowerCase(),
            mode: 'light',
          }),
        }),
      );
      expect(res.ok, `Expected "${label}" (light) to fail`).toBe(false);
      expect(res.errors.some((e) => e.code === 'RESERVED_THEME_LABEL')).toBe(
        true,
      );
    }

    for (const label of RESERVED_LABELS.dark) {
      const res = validatePack(
        'reserved-dark',
        makeMinimalPack({
          'themes/midnight.json': JSON.stringify({
            id: 'custom-id',
            label: label.toUpperCase(),
            mode: 'dark',
          }),
        }),
      );
      expect(res.ok, `Expected "${label}" (dark) to fail`).toBe(false);
      expect(res.errors.some((e) => e.code === 'RESERVED_THEME_LABEL')).toBe(
        true,
      );
    }

    // Dark-only reserved label ("Dracula") is NOT reserved in light mode per spec
    const draculaLight = validatePack(
      'dracula-light',
      makeMinimalPack({
        'themes/midnight.json': JSON.stringify({
          id: 'dracula-light',
          label: 'Dracula',
          mode: 'light',
        }),
      }),
    );
    expect(draculaLight.ok).toBe(true);
  });

  it('collects all errors in one pass even when submission.json is missing', () => {
    const res = validatePack(
      'no-sub',
      makeMinimalPack({
        'submission.json': undefined,
        'themes/midnight.json': JSON.stringify({
          id: 'midnight',
          label: 'Dracula',
          mode: 'dark',
        }),
      }),
    );
    expect(res.ok).toBe(false);
    expect(
      res.errors.some((e) => e.code === 'MISSING_SUBMISSION_MANIFEST'),
    ).toBe(true);
    expect(res.errors.some((e) => e.code === 'RESERVED_THEME_LABEL')).toBe(
      true,
    );
  });
});

describe('validateGlobalPluginNames', () => {
  it('passes for unique plugin names and flags global collisions across packs', () => {
    expect(
      validateGlobalPluginNames([
        { slug: 'voxel-biomes', pluginName: 'voxel-biomes' },
        { slug: 'kyoto-dusk', pluginName: 'kyoto-dusk' },
      ]),
    ).toEqual([]);

    const collisions = validateGlobalPluginNames([
      { slug: 'pack-a', pluginName: 'shared-name' },
      { slug: 'pack-b', pluginName: 'shared-name' },
    ]);
    expect(collisions).toHaveLength(1);
    expect(collisions[0]?.code).toBe('GLOBAL_PLUGIN_NAME_COLLISION');
    expect(collisions[0]?.message).toContain('pack-a');
    expect(collisions[0]?.message).toContain('pack-b');
  });
});
