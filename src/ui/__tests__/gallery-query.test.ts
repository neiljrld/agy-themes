import { describe, expect, it } from 'vitest';
import type { RegistryPack } from '../../core/registry';
import {
  DEFAULT_GALLERY_QUERY,
  parseGalleryQuery,
  SORT_OPTIONS,
  serializeGalleryQuery,
  sortGalleryPacks,
} from '../lib/gallery-query';

function makeMockPack(
  slug: string,
  displayName: string,
  updatedAt?: string,
): RegistryPack {
  return {
    slug,
    name: slug,
    displayName,
    description: `${displayName} description.`,
    license: 'MIT',
    bundleEligible: true,
    tags: ['dark'],
    hasReadme: false,
    hasWallpapers: false,
    hasAnimatedAssets: false,
    modes: ['dark'],
    passesAA: true,
    totalBytes: 1024,
    zipBytes: 512,
    zipSha256: '0'.repeat(64),
    catalogBaseUrl: `/catalog/${slug}`,
    downloadUrl: `/downloads/${slug}.zip`,
    ...(updatedAt !== undefined ? { updatedAt } : {}),
    themes: [],
  };
}

describe('gallery-query Recent sort & URL serialization', () => {
  it('exposes recent in SORT_OPTIONS and round-trips ?sort=recent cleanly', () => {
    expect(SORT_OPTIONS.some((opt) => opt.value === 'recent')).toBe(true);
    const parsed = parseGalleryQuery('?sort=recent&mode=dark');
    expect(parsed.sort).toBe('recent');
    expect(parsed.modeFilter).toBe('dark');

    const serialized = serializeGalleryQuery({
      ...DEFAULT_GALLERY_QUERY,
      sort: 'recent',
    });
    expect(serialized).toBe('?sort=recent');
  });

  it('sorts newest updatedAt packs first under recent sort with deterministic tie-breaking', () => {
    const packs = [
      makeMockPack('alpha-old', 'Alpha Old', '2026-12-01T00:00:00.000Z'),
      makeMockPack('voxel-biomes', 'Voxel Biomes', '2026-12-10T00:00:00.000Z'),
      makeMockPack('zeta-newest', 'Zeta Newest', '2026-12-23T12:00:00.000Z'),
      makeMockPack('beta-same', 'Beta Same', '2026-12-10T00:00:00.000Z'),
    ];

    const sorted = sortGalleryPacks(packs, 'recent');
    expect(sorted.map((p) => p.slug)).toEqual([
      'zeta-newest',
      'beta-same',
      'voxel-biomes',
      'alpha-old',
    ]);
  });
});
