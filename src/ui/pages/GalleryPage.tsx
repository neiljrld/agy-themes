import { useEffect, useMemo, useRef, useState } from 'react';
import type { RegistryIndex, RegistryPack } from '../../core/registry';
import { CompatibilityBanner } from '../components/CompatibilityBanner';
import { DropdownSelect } from '../components/DropdownSelect';
import { FeaturedDeck } from '../components/FeaturedDeck';
import { PackCard } from '../components/PackCard';
import { Pagination, paginateItems } from '../components/Pagination';
import {
  DEFAULT_GALLERY_QUERY,
  type GalleryQueryState,
  PAGE_SIZE_OPTIONS,
  parseGalleryQuery,
  SORT_OPTIONS,
  type SortOption,
  serializeGalleryQuery,
} from '../lib/gallery-query';

const FEATURED_SLUGS = [
  'voxel-biomes',
  'cosmic-observatory',
  'kyoto-horizons',
  'cinema-reels',
] as const;

interface GalleryPageProps {
  readonly registry: RegistryIndex | null;
  readonly loading: boolean;
  readonly error: string | null;
  readonly locationSearch: string;
  readonly onNavigate: (to: string) => void;
  readonly onOpenInstall: (pack: RegistryPack) => void;
}

export function GalleryPage({
  registry,
  loading,
  error,
  locationSearch,
  onNavigate,
  onOpenInstall,
}: GalleryPageProps) {
  const [queryState, setQueryState] = useState<GalleryQueryState>(() =>
    parseGalleryQuery(locationSearch),
  );
  const {
    search,
    modeFilter,
    wallpaperOnly,
    animatedOnly,
    wcagOnly,
    bundleEligibleOnly,
    selectedTag,
    sort,
    pageSize,
    page,
  } = queryState;

  const searchInputRef = useRef<HTMLInputElement>(null);
  const gallerySectionRef = useRef<HTMLElement>(null);
  const lastWrittenSearchRef = useRef<string>(locationSearch);

  // Sync external URL changes (browser Back/Forward or clicking Logo/Gallery)
  useEffect(() => {
    if (locationSearch === lastWrittenSearchRef.current) return;
    lastWrittenSearchRef.current = locationSearch;
    setQueryState(parseGalleryQuery(locationSearch));
  }, [locationSearch]);

  // Persist active filters & pagination to URL query string without spamming history
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const nextSearch = serializeGalleryQuery(queryState);
    if (window.location.search === nextSearch) {
      lastWrittenSearchRef.current = nextSearch;
      return;
    }
    lastWrittenSearchRef.current = nextSearch;
    window.history.replaceState(
      {},
      '',
      `${window.location.pathname}${nextSearch}`,
    );
  }, [queryState]);

  // Focus spotlight search when user presses "/" outside an input/textarea
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const featuredPacks = useMemo(() => {
    if (!registry) return [];
    const bySlug = new Map(registry.packs.map((p) => [p.slug, p]));
    const ordered: RegistryPack[] = [];
    for (const slug of FEATURED_SLUGS) {
      const found = bySlug.get(slug);
      if (found) ordered.push(found);
    }
    return ordered.length > 0 ? ordered : registry.packs.slice(0, 4);
  }, [registry]);

  const allTags = useMemo(() => {
    if (!registry) return [];
    const counts = new Map<string, number>();
    for (const pack of registry.packs) {
      for (const tag of pack.tags) {
        const lower = tag.toLowerCase();
        counts.set(lower, (counts.get(lower) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort(
      (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
    );
  }, [registry]);

  const filteredPacks = useMemo(() => {
    if (!registry) return [];
    const query = search.trim().toLowerCase();

    const matched = registry.packs.filter((pack) => {
      if (modeFilter !== 'all' && !pack.modes.includes(modeFilter)) {
        return false;
      }
      if (wallpaperOnly && !pack.hasWallpapers) return false;
      if (animatedOnly && !pack.hasAnimatedAssets) return false;
      if (wcagOnly && !pack.passesAA) return false;
      if (bundleEligibleOnly && !pack.bundleEligible) return false;
      if (
        selectedTag.length > 0 &&
        !pack.tags.some((t) => t.toLowerCase() === selectedTag)
      ) {
        return false;
      }

      if (query.length > 0) {
        const haystack = [
          pack.slug,
          pack.displayName,
          pack.description,
          pack.license,
          ...pack.tags,
          ...pack.themes.map((t) => t.label),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(query)) return false;
      }

      return true;
    });

    if (sort === 'most-presets') {
      return [...matched].sort(
        (a, b) =>
          b.themes.length - a.themes.length ||
          a.displayName.localeCompare(b.displayName),
      );
    }
    if (sort === 'az') {
      return [...matched].sort((a, b) =>
        a.displayName.localeCompare(b.displayName),
      );
    }
    if (sort === 'smallest') {
      return [...matched].sort((a, b) => a.zipBytes - b.zipBytes);
    }
    // Featured default: lead with voxel-biomes (Overworld Sunset)
    return [...matched].sort((a, b) => {
      if (a.slug === 'voxel-biomes') return -1;
      if (b.slug === 'voxel-biomes') return 1;
      return 0;
    });
  }, [
    registry,
    search,
    modeFilter,
    wallpaperOnly,
    animatedOnly,
    wcagOnly,
    bundleEligibleOnly,
    selectedTag,
    sort,
  ]);

  const paginated = useMemo(
    () => paginateItems(filteredPacks, page, pageSize),
    [filteredPacks, page, pageSize],
  );

  const hasActiveFilters =
    search.trim().length > 0 ||
    modeFilter !== 'all' ||
    wallpaperOnly ||
    animatedOnly ||
    wcagOnly ||
    bundleEligibleOnly ||
    selectedTag.length > 0 ||
    sort !== 'featured';

  const updateFilter = (
    updater: (prev: GalleryQueryState) => Partial<GalleryQueryState>,
  ) => {
    setQueryState((prev) => ({
      ...prev,
      ...updater(prev),
      page: 1,
    }));
  };

  const clearFilters = () => {
    setQueryState((prev) => ({
      ...DEFAULT_GALLERY_QUERY,
      pageSize: prev.pageSize,
    }));
  };

  const handlePageChange = (nextPage: number) => {
    setQueryState((prev) => ({ ...prev, page: nextPage }));
    if (gallerySectionRef.current) {
      const reducedMotion =
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      gallerySectionRef.current.scrollIntoView({
        behavior: reducedMotion ? 'auto' : 'smooth',
        block: 'start',
      });
    }
  };

  const totalThemesMatching = filteredPacks.reduce(
    (sum, pack) => sum + pack.themes.length,
    0,
  );

  const featureToggles = [
    {
      key: 'wallpapers',
      label: 'Wallpapers',
      active: wallpaperOnly,
      onToggle: () =>
        updateFilter((prev) => ({ wallpaperOnly: !prev.wallpaperOnly })),
    },
    {
      key: 'animated',
      label: 'Animated',
      active: animatedOnly,
      onToggle: () =>
        updateFilter((prev) => ({ animatedOnly: !prev.animatedOnly })),
    },
    {
      key: 'wcag',
      label: 'WCAG AA',
      active: wcagOnly,
      onToggle: () => updateFilter((prev) => ({ wcagOnly: !prev.wcagOnly })),
    },
    {
      key: 'bundle',
      label: 'Bundle Ready',
      active: bundleEligibleOnly,
      onToggle: () =>
        updateFilter((prev) => ({
          bundleEligibleOnly: !prev.bundleEligibleOnly,
        })),
    },
  ] as const;

  return (
    <div className="pb-20">
      {/* Clean Antigravity Split Hero: Left = Bold Commanding Display Title; Right = Flush Stacked Deck */}
      <section className="relative overflow-hidden border-b border-line">
        <div
          aria-hidden="true"
          className="agy-ambient-bg pointer-events-none absolute inset-0"
        />

        <div className="relative mx-auto grid max-w-6xl grid-cols-1 items-center gap-8 px-4 pt-10 pb-10 sm:px-6 sm:pt-12 sm:pb-12 lg:grid-cols-12 lg:gap-6">
          {/* Left: Dominant Large Display Title + Compact Description */}
          <div className="space-y-4 text-center lg:col-span-7 lg:text-left">
            <h1 className="agy-enter text-[2.65rem] font-semibold leading-[1.06] tracking-[-0.045em] text-ink sm:text-6xl lg:text-[4.75rem] xl:text-[5.35rem]">
              <strong className="agy-hero-accent block font-extrabold">
                Antigravity
              </strong>
              <span className="block text-ink sm:whitespace-nowrap">
                Theme Gallery
              </span>
            </h1>

            <p className="agy-enter-delay-1 mx-auto max-w-md text-[13.5px] leading-relaxed text-pretty text-ink-muted sm:text-sm lg:mx-0">
              Open-source community themes and living wallpapers — statically
              audited for safe SVGs and zero scripts before you install.
            </p>

            <div className="agy-enter-delay-2 flex justify-center pt-0.5 lg:justify-start">
              <CompatibilityBanner inline />
            </div>
          </div>

          {/* Right: Interactive Fanned Stacked Deck (Aligned Flush Right) */}
          <div className="agy-enter-delay-1 px-3 sm:px-0 lg:col-span-5">
            <FeaturedDeck
              packs={featuredPacks}
              onOpenPack={(slug) => onNavigate(`/pack/${slug}`)}
              onOpenInstall={onOpenInstall}
            />
          </div>
        </div>
      </section>

      {/* Centralized Search + Filter Toolbar + Paginated Gallery Grid */}
      <section
        ref={gallerySectionRef}
        aria-label="Browse theme packs"
        className="mx-auto max-w-6xl scroll-mt-20 px-4 pt-7 sm:px-6"
      >
        {/* Centralized Spotlight Search Bar directly above Filters */}
        <div className="mx-auto mb-6 max-w-2xl">
          <label className="group relative flex items-center">
            <span className="sr-only">
              Search theme packs, presets, or tags
            </span>
            <svg
              className="pointer-events-none absolute left-4 h-4 w-4 text-ink-muted transition-colors group-focus-within:text-ink"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7.5" />
              <path strokeLinecap="round" d="m20 20-3.8-3.8" />
            </svg>
            <input
              ref={searchInputRef}
              type="search"
              value={search}
              onChange={(e) => updateFilter(() => ({ search: e.target.value }))}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  if (search.length > 0) {
                    updateFilter(() => ({ search: '' }));
                  } else {
                    e.currentTarget.blur();
                  }
                }
              }}
              placeholder="Search packs, presets, or licenses..."
              className={`h-11 w-full rounded-full border border-line-strong/80 bg-surface pl-11 text-sm text-ink shadow-[var(--shadow-control)] transition-colors placeholder:text-ink-muted hover:border-line-strong focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 ${
                search.length > 0 ? 'pr-20' : 'pr-4 sm:pr-12'
              }`}
            />
            {search.length > 0 ? (
              <button
                type="button"
                onClick={() => updateFilter(() => ({ search: '' }))}
                aria-label="Clear search"
                className="absolute right-2.5 inline-flex h-7 items-center rounded-full border border-line bg-surface-raised px-2.5 font-mono text-[11px] font-medium text-ink-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand"
              >
                Clear
              </button>
            ) : (
              <kbd
                title="Press / to search"
                className="pointer-events-none absolute right-3.5 hidden rounded border border-line bg-surface-raised px-1.5 py-0.5 font-mono text-[10.5px] text-ink-muted sm:inline-block"
              >
                /
              </kbd>
            )}
          </label>
        </div>
        {/* Open Hairline Filter Toolbar (zero outer box clutter) */}
        <div className="mb-7 flex flex-col gap-3 border-b border-line pb-3.5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2.5">
            {/* Minimal Underline Mode Tabs */}
            <fieldset className="m-0 flex items-center gap-2 border-0 p-0 sm:gap-4">
              <legend className="sr-only">Filter by theme mode</legend>
              {(['all', 'dark', 'light'] as const).map((mode) => {
                const active = modeFilter === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => updateFilter(() => ({ modeFilter: mode }))}
                    aria-pressed={active}
                    className={`relative min-h-11 min-w-11 cursor-pointer px-2 text-[13px] font-medium capitalize transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-9 sm:min-h-0 sm:min-w-0 sm:px-0.5 ${
                      active
                        ? 'text-ink font-semibold'
                        : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <span>{mode}</span>
                    {active && (
                      <span
                        aria-hidden="true"
                        className="agy-underline-in absolute inset-x-0 -bottom-[1px] h-[2px] rounded-full bg-brand"
                      />
                    )}
                  </button>
                );
              })}
            </fieldset>

            <span
              aria-hidden="true"
              className="hidden h-4 w-px bg-line sm:inline-block"
            />

            {/* Lightweight Feature Filter Chips */}
            <div className="flex flex-wrap items-center gap-1.5">
              {featureToggles.map((facet) => (
                <button
                  key={facet.key}
                  type="button"
                  onClick={facet.onToggle}
                  aria-pressed={facet.active}
                  className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-md px-3 text-xs font-medium transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-8 sm:min-h-0 sm:px-2.5 ${
                    facet.active
                      ? 'bg-brand-soft font-semibold text-ink ring-1 ring-brand/50'
                      : 'text-ink-muted hover:bg-surface-raised hover:text-ink'
                  }`}
                >
                  {facet.active && (
                    <span aria-hidden="true" className="text-brand text-[10px]">
                      ●
                    </span>
                  )}
                  <span>{facet.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Right Controls: Custom Sort + Tag + Per-Page Dropdowns + Reset */}
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-2.5 lg:border-t-0 lg:pt-0">
            <DropdownSelect
              label="Sort theme packs"
              value={sort}
              options={SORT_OPTIONS}
              onChange={(nextSort) =>
                updateFilter(() => ({ sort: nextSort as SortOption }))
              }
            />

            {allTags.length > 0 && (
              <DropdownSelect
                label="Filter by tag"
                value={selectedTag}
                options={[
                  { value: '', label: `All tags (${allTags.length})` },
                  ...allTags.map(([tag, count]) => ({
                    value: tag,
                    label: `${tag} (${count})`,
                  })),
                ]}
                onChange={(nextTag) =>
                  updateFilter(() => ({ selectedTag: nextTag }))
                }
              />
            )}

            <DropdownSelect
              label="Packs per page"
              value={pageSize}
              mono
              align="right"
              options={PAGE_SIZE_OPTIONS.map((size) => ({
                value: size,
                label: `${size} / page`,
              }))}
              onChange={(nextSize) =>
                updateFilter(() => ({ pageSize: nextSize }))
              }
            />

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="inline-flex min-h-11 items-center rounded-xl px-2.5 text-xs font-medium text-ink-muted underline underline-offset-4 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-10"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Loading Skeleton */}
        {loading && (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[0, 1, 2, 3, 4, 5].map((i) => (
              <div
                key={i}
                className="h-88 rounded-2xl border border-line bg-surface"
              />
            ))}
          </div>
        )}

        {/* Registry Error */}
        {error && (
          <div
            role="alert"
            className="rounded-2xl border border-rose-500/40 bg-rose-500/10 p-6 text-sm text-rose-700 dark:text-rose-300"
          >
            <p className="font-semibold">Unable to load theme registry</p>
            <p className="mt-1 text-xs opacity-90">{error}</p>
          </div>
        )}

        {/* Empty Filter State */}
        {!loading && !error && filteredPacks.length === 0 && (
          <div className="rounded-2xl border border-line bg-surface p-12 text-center shadow-[var(--shadow-card)]">
            <p className="font-mono text-[11px] font-medium tracking-widest text-ink-muted uppercase">
              0 Matches
            </p>
            <p className="mt-2 text-base font-semibold text-ink">
              No theme packs match those filters
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              Try adjusting your search query or resetting active filter facets
              to browse all {registry?.packCount ?? 0} packs.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-5 inline-flex min-h-11 items-center rounded-xl bg-accent px-5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Reset all filters
              </button>
            )}
          </div>
        )}

        {/* Paginated Live Pack Grid */}
        {!loading && !error && paginated.items.length > 0 && (
          <>
            <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
              {paginated.items.map((pack, idx) => (
                <PackCard
                  key={pack.slug}
                  pack={pack}
                  staggerIndex={idx}
                  onOpenPack={(slug) => onNavigate(`/pack/${slug}`)}
                  onOpenInstall={onOpenInstall}
                />
              ))}
            </div>

            <Pagination
              page={paginated.page}
              totalPages={paginated.totalPages}
              startIndex={paginated.startIndex}
              endIndex={paginated.endIndex}
              totalItems={paginated.totalItems}
              itemLabel="packs"
              extraSummary={`${totalThemesMatching} presets`}
              onPageChange={handlePageChange}
            />
          </>
        )}
      </section>
    </div>
  );
}
