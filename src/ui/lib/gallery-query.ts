import type { RegistryPack } from '../../core/registry';

export type ModeFilter = 'all' | 'dark' | 'light';
export type SortOption =
  'featured' | 'recent' | 'most-presets' | 'az' | 'smallest';

export const SORT_OPTIONS: ReadonlyArray<{
  readonly value: SortOption;
  readonly label: string;
}> = [
  { value: 'featured', label: 'Featured' },
  { value: 'recent', label: 'Recent' },
  { value: 'most-presets', label: 'Most variants' },
  { value: 'az', label: 'A–Z' },
  { value: 'smallest', label: 'Smallest .zip' },
];

export const DEFAULT_PAGE_SIZE = 6;
export const PAGE_SIZE_OPTIONS = [6, 12, 24] as const;

export interface GalleryQueryState {
  readonly search: string;
  readonly modeFilter: ModeFilter;
  readonly wallpaperOnly: boolean;
  readonly animatedOnly: boolean;
  readonly wcagOnly: boolean;
  readonly bundleEligibleOnly: boolean;
  readonly selectedTag: string;
  readonly sort: SortOption;
  readonly pageSize: number;
  readonly page: number;
}

export const DEFAULT_GALLERY_QUERY: GalleryQueryState = {
  search: '',
  modeFilter: 'all',
  wallpaperOnly: false,
  animatedOnly: false,
  wcagOnly: false,
  bundleEligibleOnly: false,
  selectedTag: '',
  sort: 'featured',
  pageSize: DEFAULT_PAGE_SIZE,
  page: 1,
};

function parsePageSize(raw: string | null): number {
  if (!raw) return DEFAULT_PAGE_SIZE;
  const parsed = Number(raw);
  return (PAGE_SIZE_OPTIONS as readonly number[]).includes(parsed)
    ? parsed
    : DEFAULT_PAGE_SIZE;
}

function parsePage(raw: string | null): number {
  if (!raw) return 1;
  const parsed = Number(raw);
  return Number.isInteger(parsed) && parsed >= 1 ? parsed : 1;
}

function parseSort(raw: string | null): SortOption {
  if (
    raw === 'recent' ||
    raw === 'most-presets' ||
    raw === 'az' ||
    raw === 'smallest'
  ) {
    return raw;
  }
  return 'featured';
}

function parseTimestampMs(iso: string | undefined): number {
  if (!iso) return 0;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms : 0;
}

export function sortGalleryPacks(
  packs: readonly RegistryPack[],
  sort: SortOption,
): RegistryPack[] {
  if (sort === 'recent') {
    return [...packs].sort(
      (a, b) =>
        parseTimestampMs(b.updatedAt) - parseTimestampMs(a.updatedAt) ||
        a.displayName.localeCompare(b.displayName),
    );
  }
  if (sort === 'most-presets') {
    return [...packs].sort(
      (a, b) =>
        b.themes.length - a.themes.length ||
        a.displayName.localeCompare(b.displayName),
    );
  }
  if (sort === 'az') {
    return [...packs].sort((a, b) =>
      a.displayName.localeCompare(b.displayName),
    );
  }
  if (sort === 'smallest') {
    return [...packs].sort((a, b) => a.zipBytes - b.zipBytes);
  }
  // Featured default: lead with voxel-biomes (Overworld Sunset)
  return [...packs].sort((a, b) => {
    if (a.slug === 'voxel-biomes') return -1;
    if (b.slug === 'voxel-biomes') return 1;
    return 0;
  });
}

export function parseGalleryQuery(rawSearch: string): GalleryQueryState {
  const params = new URLSearchParams(
    rawSearch.startsWith('?') ? rawSearch.slice(1) : rawSearch,
  );
  const rawMode = params.get('mode');
  const modeFilter: ModeFilter =
    rawMode === 'dark' || rawMode === 'light' ? rawMode : 'all';

  return {
    search: params.get('q') ?? '',
    modeFilter,
    wallpaperOnly: params.get('wallpapers') === '1',
    animatedOnly: params.get('animated') === '1',
    wcagOnly: params.get('wcag') === '1',
    bundleEligibleOnly: params.get('bundle') === '1',
    selectedTag: (params.get('tag') ?? '').trim().toLowerCase(),
    sort: parseSort(params.get('sort')),
    pageSize: parsePageSize(params.get('perPage')),
    page: parsePage(params.get('page')),
  };
}

export function serializeGalleryQuery(state: GalleryQueryState): string {
  const params = new URLSearchParams();

  if (state.search.trim().length > 0) {
    params.set('q', state.search.trim());
  }
  if (state.modeFilter !== 'all') {
    params.set('mode', state.modeFilter);
  }
  if (state.wallpaperOnly) {
    params.set('wallpapers', '1');
  }
  if (state.animatedOnly) {
    params.set('animated', '1');
  }
  if (state.wcagOnly) {
    params.set('wcag', '1');
  }
  if (state.bundleEligibleOnly) {
    params.set('bundle', '1');
  }
  if (state.selectedTag.length > 0) {
    params.set('tag', state.selectedTag);
  }
  if (state.sort !== 'featured') {
    params.set('sort', state.sort);
  }
  if (state.pageSize !== DEFAULT_PAGE_SIZE) {
    params.set('perPage', String(state.pageSize));
  }
  if (state.page > 1) {
    params.set('page', String(state.page));
  }

  const encoded = params.toString();
  return encoded.length > 0 ? `?${encoded}` : '';
}
