import {
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useState,
} from 'react';
import type { RegistryPack, RegistryTheme } from '../../core/registry';
import { HOME_FADE_MASK_STOPS } from '../../core/spec';
import {
  encodeSvgBytesForPreview,
  fetchSvgAssetBytes,
  getCachedSvgBytes,
} from '../lib/wallpaper-loader';

interface FeaturedDeckProps {
  readonly packs: readonly RegistryPack[];
  readonly onOpenPack: (slug: string) => void;
  readonly onOpenInstall: (pack: RegistryPack) => void;
}

const FEATURED_DEFAULT_THEME: Readonly<Record<string, string>> = {
  'voxel-biomes': 'voxel-sunset',
  'cosmic-observatory': 'brass-observatory-dark',
  'kyoto-horizons': 'fuji-sakura-dark',
  'cinema-reels': 'midnight-synthwave',
};

const HOME_MASK_GRADIENT = `linear-gradient(to bottom, ${HOME_FADE_MASK_STOPS.map(
  (stop) => `rgba(0, 0, 0, ${stop.opacity}) ${stop.offsetPercent}%`,
).join(', ')})`;

function pickFeaturedTheme(pack: RegistryPack): RegistryTheme | undefined {
  const preferredId = FEATURED_DEFAULT_THEME[pack.slug];
  return (
    (preferredId ? pack.themes.find((t) => t.id === preferredId) : undefined) ??
    pack.themes.find((t) => t.mode === 'dark') ??
    pack.themes[0]
  );
}

function useSlideWallpaperSrc(theme: RegistryTheme | undefined): string | null {
  const slot = theme?.wallpapers.home;
  const [src, setSrc] = useState<string | null>(() => {
    if (!slot) return null;
    if (slot.kind !== 'svg') return slot.url;
    const cached = getCachedSvgBytes(slot.url);
    return cached ? encodeSvgBytesForPreview(cached, false) : null;
  });

  useEffect(() => {
    if (!slot) {
      setSrc(null);
      return;
    }
    if (slot.kind !== 'svg') {
      setSrc(slot.url);
      return;
    }
    const cached = getCachedSvgBytes(slot.url);
    if (cached) {
      setSrc(encodeSvgBytesForPreview(cached, false));
      return;
    }

    let cancelled = false;
    fetchSvgAssetBytes(slot.url)
      .then((bytes) => {
        if (!cancelled) {
          setSrc(encodeSvgBytesForPreview(bytes, false));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSrc(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [slot]);

  return src;
}

function FeaturedDeckCard({
  pack,
  relOffset,
  isActive,
  onSelect,
  onOpenPack,
  onOpenInstall,
}: {
  readonly pack: RegistryPack;
  readonly relOffset: number;
  readonly isActive: boolean;
  readonly onSelect: () => void;
  readonly onOpenPack: (slug: string) => void;
  readonly onOpenInstall: (pack: RegistryPack) => void;
}) {
  const theme = pickFeaturedTheme(pack);
  const wallpaperSrc = useSlideWallpaperSrc(theme);
  const homeSlot = theme?.wallpapers.home;
  const [imgFailed, setImgFailed] = useState(false);

  const bg = theme?.previewSeeds.background ?? '#131720';
  const fg = theme?.previewSeeds.foreground ?? '#f1f4f9';
  const primary = theme?.previewSeeds.primary ?? '#5fa2ff';
  const primaryFg = theme?.previewSeeds.primaryForeground ?? '#0b0d12';
  const border =
    theme?.previewSeeds.cardBorder ??
    theme?.previewSeeds.border ??
    'rgba(255,255,255,0.18)';

  // Compute fanned stacked deck transform (0 = front, 1 = right peek, 2 = deep right, -1 = left peek)
  let transform = 'translate3d(0, 0, 0) scale(1) rotate(0deg)';
  let opacity = 1;
  let zIndex = 30;
  let pointerEvents: 'auto' | 'none' = 'auto';

  if (relOffset === 1) {
    transform = 'translate3d(14%, 5%, 0) scale(0.91) rotate(4.2deg)';
    opacity = 0.82;
    zIndex = 20;
  } else if (relOffset === -1) {
    transform = 'translate3d(-12%, 6%, 0) scale(0.9) rotate(-4deg)';
    opacity = 0.72;
    zIndex = 15;
  } else if (relOffset !== 0) {
    transform = 'translate3d(21%, 9%, 0) scale(0.83) rotate(7deg)';
    opacity = 0.42;
    zIndex = 10;
    pointerEvents = 'none';
  }

  const handleOpen = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onOpenPack(pack.slug);
  };

  return (
    <div
      className="agy-deck-card absolute inset-0 mx-auto w-[84%] sm:w-[82%]"
      style={{
        transform,
        opacity,
        zIndex,
        pointerEvents,
      }}
    >
      {isActive ? (
        <article
          className="flex h-full flex-col overflow-hidden rounded-2xl border border-line-strong/80 shadow-[var(--shadow-card)]"
          style={{ backgroundColor: bg, color: fg }}
        >
          <a
            href={`/pack/${pack.slug}`}
            onClick={handleOpen}
            className="relative flex flex-1 flex-col justify-between overflow-hidden p-4 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
          >
            {wallpaperSrc && homeSlot && !imgFailed && (
              <img
                src={wallpaperSrc}
                alt={`${pack.displayName} — ${theme?.label ?? 'featured'} Home wallpaper`}
                onError={() => setImgFailed(true)}
                className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center ${
                  homeSlot.rendering === 'pixelated'
                    ? 'rendering-pixelated'
                    : ''
                }`}
                style={{
                  opacity: homeSlot.opacity,
                  maskImage: HOME_MASK_GRADIENT,
                  WebkitMaskImage: HOME_MASK_GRADIENT,
                }}
              />
            )}

            <div className="relative z-10 flex items-center justify-between gap-2">
              <span
                className="rounded px-2 py-0.5 font-mono text-[10px] font-semibold tracking-wider uppercase"
                style={{
                  backgroundColor: `color-mix(in srgb, ${bg} 84%, transparent)`,
                  color: primary,
                  border: `1px solid ${border}`,
                }}
              >
                Featured
              </span>
              {theme && (
                <span
                  className="truncate rounded px-2 py-0.5 font-mono text-[10.5px]"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${bg} 82%, transparent)`,
                    color: fg,
                    border: `1px solid ${border}`,
                  }}
                >
                  {theme.label} · {theme.mode}
                </span>
              )}
            </div>

            <div className="relative z-10 mt-auto flex flex-wrap items-end justify-between gap-2 pt-8">
              <div className="min-w-0">
                <h2 className="truncate text-lg font-semibold tracking-tight drop-shadow-sm">
                  {pack.displayName}
                </h2>
                <p className="text-[11px] opacity-85">
                  {pack.themes.length} living themes · {pack.license}
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className="rounded-lg px-3 py-1.5 text-[11px] font-semibold shadow-sm"
                  style={{ backgroundColor: primary, color: primaryFg }}
                >
                  Preview
                </span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenInstall(pack);
                  }}
                  className="agy-press rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                  style={{
                    backgroundColor: `color-mix(in srgb, ${bg} 88%, transparent)`,
                    color: fg,
                    borderColor: border,
                  }}
                >
                  Install
                </button>
              </div>
            </div>
          </a>
        </article>
      ) : (
        <button
          type="button"
          onClick={onSelect}
          aria-label={`Bring ${pack.displayName} to front of featured deck`}
          className="relative flex h-full w-full cursor-pointer flex-col justify-between overflow-hidden rounded-2xl border border-line text-left shadow-[var(--shadow-card)] hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          style={{ backgroundColor: bg, color: fg }}
        >
          {wallpaperSrc && homeSlot && !imgFailed && (
            <img
              src={wallpaperSrc}
              alt=""
              onError={() => setImgFailed(true)}
              className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center ${
                homeSlot.rendering === 'pixelated' ? 'rendering-pixelated' : ''
              }`}
              style={{
                opacity: homeSlot.opacity * 0.9,
                maskImage: HOME_MASK_GRADIENT,
                WebkitMaskImage: HOME_MASK_GRADIENT,
              }}
            />
          )}
          <span
            className="relative z-10 m-3 inline-flex w-fit rounded-full px-2 py-0.5 font-mono text-[10px]"
            style={{
              backgroundColor: `color-mix(in srgb, ${bg} 82%, transparent)`,
              color: fg,
              border: `1px solid ${border}`,
            }}
          >
            {pack.displayName}
          </span>
        </button>
      )}
    </div>
  );
}

export function FeaturedDeck({
  packs,
  onOpenPack,
  onOpenInstall,
}: FeaturedDeckProps) {
  const [activeIndex, setActiveIndex] = useState(0);
  const count = packs.length;

  if (count === 0) {
    return (
      <div className="aspect-[16/10] w-full rounded-2xl border border-line bg-surface" />
    );
  }

  const safeIndex = activeIndex % count;
  const goPrev = () => setActiveIndex((prev) => (prev - 1 + count) % count);
  const goNext = () => setActiveIndex((prev) => (prev + 1) % count);

  const handleKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  return (
    <section
      aria-label="Featured theme packs"
      aria-roledescription="carousel"
      tabIndex={-1}
      onKeyDown={handleKeyDown}
      className="relative mx-auto w-full max-w-[430px] space-y-3 focus:outline-none focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-brand lg:mr-0 lg:ml-auto"
    >
      {/* Subtle warm radial spotlight behind stacked deck */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 -z-10 rounded-full opacity-55"
        style={{
          background:
            'radial-gradient(ellipse 68% 62% at 52% 48%, color-mix(in oklab, var(--color-brand) 24%, transparent), transparent 72%)',
        }}
      />

      {/* Fanned Stacked Deck Stage */}
      <div className="relative h-[228px] w-full sm:h-[256px]">
        {packs.map((pack, idx) => {
          // Compute shortest circular signed offset in [-floor(n/2), +ceil(n/2)]
          let relOffset = idx - safeIndex;
          if (relOffset > count / 2) relOffset -= count;
          if (relOffset < -count / 2) relOffset += count;

          return (
            <FeaturedDeckCard
              key={pack.slug}
              pack={pack}
              relOffset={relOffset}
              isActive={idx === safeIndex}
              onSelect={() => setActiveIndex(idx)}
              onOpenPack={onOpenPack}
              onOpenInstall={onOpenInstall}
            />
          );
        })}
      </div>

      {/* Subtle Controls: Prev / Minimal Progress Dots / Counter / Next (zero pill clutter) */}
      <div className="flex items-center justify-center gap-3 pt-0.5">
        <button
          type="button"
          onClick={goPrev}
          aria-label="Previous featured pack"
          className="agy-press inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-xs text-ink-muted hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-8 sm:w-8"
        >
          <span aria-hidden="true">←</span>
        </button>

        <div
          className="flex items-center gap-1.5"
          role="tablist"
          aria-label="Select featured pack"
        >
          {packs.map((pack, idx) => {
            const active = idx === safeIndex;
            return (
              <button
                key={pack.slug}
                type="button"
                role="tab"
                aria-selected={active}
                aria-label={`${pack.displayName} (slide ${idx + 1} of ${count})`}
                onClick={() => setActiveIndex(idx)}
                className="inline-flex h-11 cursor-pointer items-center justify-center px-0.5 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-7"
              >
                <span
                  aria-hidden="true"
                  className={`block h-1.5 rounded-full transition-all duration-200 ${
                    active
                      ? 'w-5 bg-ink'
                      : 'w-1.5 bg-line-strong hover:bg-ink-muted'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <span className="font-mono text-[11px] tabular-nums text-ink-muted">
          {safeIndex + 1} / {count}
        </span>

        <button
          type="button"
          onClick={goNext}
          aria-label="Next featured pack"
          className="agy-press inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-full border border-line bg-surface text-xs text-ink-muted hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-8 sm:w-8"
        >
          <span aria-hidden="true">→</span>
        </button>
      </div>
    </section>
  );
}
