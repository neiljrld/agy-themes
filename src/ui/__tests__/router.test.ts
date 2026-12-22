import { describe, expect, it } from 'vitest';
import { parseRoute } from '../router';

describe('parseRoute', () => {
  it('parses gallery, pack detail, and inspect routes', () => {
    expect(parseRoute('/')).toEqual({ kind: 'gallery' });
    expect(parseRoute('/index.html')).toEqual({ kind: 'gallery' });
    expect(parseRoute('/inspect')).toEqual({ kind: 'inspect' });
    expect(parseRoute('/inspect/')).toEqual({ kind: 'inspect' });
    expect(parseRoute('/pack/voxel-biomes')).toEqual({
      kind: 'pack',
      slug: 'voxel-biomes',
    });
    expect(parseRoute('/pack/cozy-nook/')).toEqual({
      kind: 'pack',
      slug: 'cozy-nook',
    });
  });

  it('returns not-found for invalid slugs or unknown routes', () => {
    expect(parseRoute('/pack/Invalid_Slug')).toEqual({
      kind: 'not-found',
      pathname: '/pack/Invalid_Slug',
    });
    expect(parseRoute('/pack/foo/bar')).toEqual({
      kind: 'not-found',
      pathname: '/pack/foo/bar',
    });
    expect(parseRoute('/unknown')).toEqual({
      kind: 'not-found',
      pathname: '/unknown',
    });
  });
});
