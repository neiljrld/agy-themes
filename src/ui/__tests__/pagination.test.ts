import { describe, expect, it } from 'vitest';
import { getVisiblePages, paginateItems } from '../components/Pagination';
import {
  DEFAULT_GALLERY_QUERY,
  parseGalleryQuery,
  serializeGalleryQuery,
} from '../lib/gallery-query';

describe('paginateItems', () => {
  it('handles empty collections cleanly', () => {
    const result = paginateItems([], 1, 6);
    expect(result).toEqual({
      items: [],
      page: 1,
      pageSize: 6,
      totalItems: 0,
      totalPages: 1,
      startIndex: 0,
      endIndex: 0,
    });
  });

  it('paginates 8 items across 2 pages when pageSize is 6', () => {
    const items = ['p1', 'p2', 'p3', 'p4', 'p5', 'p6', 'p7', 'p8'];

    const page1 = paginateItems(items, 1, 6);
    expect(page1.items).toEqual(['p1', 'p2', 'p3', 'p4', 'p5', 'p6']);
    expect(page1.page).toBe(1);
    expect(page1.totalPages).toBe(2);
    expect(page1.startIndex).toBe(1);
    expect(page1.endIndex).toBe(6);

    const page2 = paginateItems(items, 2, 6);
    expect(page2.items).toEqual(['p7', 'p8']);
    expect(page2.page).toBe(2);
    expect(page2.totalPages).toBe(2);
    expect(page2.startIndex).toBe(7);
    expect(page2.endIndex).toBe(8);
  });

  it('clamps out-of-range page numbers and guards invalid pageSize', () => {
    const items = [1, 2, 3, 4];

    expect(paginateItems(items, 99, 2).page).toBe(2);
    expect(paginateItems(items, 99, 2).items).toEqual([3, 4]);
    expect(paginateItems(items, -5, 2).page).toBe(1);
    expect(paginateItems(items, 0, 0).pageSize).toBe(1);
    expect(paginateItems(items, 0, 0).totalPages).toBe(4);
    expect(paginateItems(items, Number.NaN, Number.NaN)).toEqual({
      items: [1],
      page: 1,
      pageSize: 1,
      totalItems: 4,
      totalPages: 4,
      startIndex: 1,
      endIndex: 1,
    });
    expect(
      paginateItems(items, Number.POSITIVE_INFINITY, Number.POSITIVE_INFINITY),
    ).toEqual({
      items: [1],
      page: 1,
      pageSize: 1,
      totalItems: 4,
      totalPages: 4,
      startIndex: 1,
      endIndex: 1,
    });
  });
});

describe('getVisiblePages', () => {
  it('returns all page numbers when totalPages <= 7', () => {
    expect(getVisiblePages(1, 1)).toEqual([1]);
    expect(getVisiblePages(2, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(getVisiblePages(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('inserts ellipsis tokens cleanly for large page counts without hiding a single page', () => {
    expect(getVisiblePages(1, 12)).toEqual([1, 2, 'ellipsis-end', 12]);
    expect(getVisiblePages(4, 8)).toEqual([1, 2, 3, 4, 5, 'ellipsis-end', 8]);
    expect(getVisiblePages(5, 8)).toEqual([1, 'ellipsis-start', 4, 5, 6, 7, 8]);
    expect(getVisiblePages(6, 12)).toEqual([
      1,
      'ellipsis-start',
      5,
      6,
      7,
      'ellipsis-end',
      12,
    ]);
    expect(getVisiblePages(12, 12)).toEqual([1, 'ellipsis-start', 11, 12]);
  });
});

describe('gallery URL query state', () => {
  it('omits defaults so the base gallery URL stays clean', () => {
    expect(serializeGalleryQuery(DEFAULT_GALLERY_QUERY)).toBe('');
    expect(parseGalleryQuery('')).toEqual(DEFAULT_GALLERY_QUERY);
  });

  it('round-trips active filters, sort, page, and perPage cleanly', () => {
    const query = serializeGalleryQuery({
      search: '  voxel  ',
      modeFilter: 'dark',
      wallpaperOnly: true,
      animatedOnly: true,
      wcagOnly: false,
      bundleEligibleOnly: true,
      selectedTag: 'nature',
      sort: 'smallest',
      pageSize: 12,
      page: 2,
    });

    expect(query).toBe(
      '?q=voxel&mode=dark&wallpapers=1&animated=1&bundle=1&tag=nature&sort=smallest&perPage=12&page=2',
    );
    expect(parseGalleryQuery(query)).toEqual({
      search: 'voxel',
      modeFilter: 'dark',
      wallpaperOnly: true,
      animatedOnly: true,
      wcagOnly: false,
      bundleEligibleOnly: true,
      selectedTag: 'nature',
      sort: 'smallest',
      pageSize: 12,
      page: 2,
    });
  });

  it('falls back safely on malformed or out-of-range query params', () => {
    expect(
      parseGalleryQuery(
        '?mode=invalid&sort=bogus&perPage=999&page=-3&wallpapers=true',
      ),
    ).toEqual(DEFAULT_GALLERY_QUERY);
    expect(parseGalleryQuery('?perPage=abc&page=NaN')).toEqual(
      DEFAULT_GALLERY_QUERY,
    );
  });
});
