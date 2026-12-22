import { type MouseEvent, useEffect, useMemo, useRef, useState } from 'react';
import type { RegistryPack, RegistryTheme } from '../../core/registry';
import { HOME_FADE_MASK_STOPS } from '../../core/spec';
import {
  encodeSvgBytesForPreview,
  fetchSvgAssetBytes,
  getCachedSvgBytes,
} from '../lib/wallpaper-loader';
import { ContrastBadge } from './ContrastBadge';

interface PackCardProps {
  readonly pack: RegistryPack;
  readonly onOpenPack: (slug: string) => void;
  readonly onOpenInstall: (pack: RegistryPack) => void;
  readonly staggerIndex?: number;
}

const HOME_MASK_GRADIENT = `linear-gradient(to bottom, ${HOME_FADE_MASK_STOPS.map(
  (stop) => `rgba(0, 0, 0, ${stop.opacity}) ${stop.offsetPercent}%`,
).join(', ')})`;

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KiB`;
}

const PREFERRED_DEFAULT_THEME_BY_PACK: Readonly<Record<string, string>> = {
  'voxel-biomes': 'voxel-sunset',
};

export function PackCard({
  pack,
  onOpenPack,
  onOpenInstall,
  staggerIndex = 0,
}: PackCardProps) {
  const preferredId = PREFERRED_DEFAULT_THEME_BY_PACK[pack.slug];
  const defaultTheme: RegistryTheme | undefined =
    (preferredId ? pack.themes.find((t) => t.id === preferredId) : undefined) ??
    pack.themes.find((t) => t.mode === 'dark') ??
    pack.themes[0];
  const [selectedThemeId, setSelectedThemeId] = useState<string>(
    defaultTheme?.id ?? '',
  );
  const [isVisible, setIsVisible] = useState(false);
  const [svgDataUri, setSvgDataUri] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const cardRef = useRef<HTMLElement>(null);

  const activeTheme = useMemo(
    () =>
      pack.themes.find((t) => t.id === selectedThemeId) ??
      defaultTheme ??
      pack.themes[0],
    [pack.themes, selectedThemeId, defaultTheme],
  );

  const homeSlot = activeTheme?.wallpapers.home;

  useEffect(() => {
    const el = cardRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { rootMargin: '160px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    setImgFailed(false);
    if (homeSlot?.kind !== 'svg') {
      setSvgDataUri(null);
      return;
    }

    const cached = getCachedSvgBytes(homeSlot.url);
    if (cached) {
      setSvgDataUri(encodeSvgBytesForPreview(cached, false));
      return;
    }

    if (!isVisible) {
      setSvgDataUri(null);
      return;
    }

    let cancelled = false;
    fetchSvgAssetBytes(homeSlot.url)
      .then((bytes) => {
        if (!cancelled) {
          setSvgDataUri(encodeSvgBytesForPreview(bytes, false));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setImgFailed(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [homeSlot, isVisible]);

  if (!activeTheme) return null;

  const seeds = activeTheme.previewSeeds;
  const bg = seeds.background ?? '#0f1117';
  const fg = seeds.foreground ?? '#e6edf3';
  const primary = seeds.primary ?? '#60a5fa';
  const primaryFg = seeds.primaryForeground ?? '#0f1117';
  const card = seeds.card ?? bg;
  const sidebar = seeds.sidebar ?? bg;
  const border = seeds.cardBorder ?? seeds.border ?? 'rgba(128,128,128,0.25)';

  const resolvedImgSrc =
    homeSlot && !imgFailed
      ? homeSlot.kind === 'svg'
        ? svgDataUri
        : isVisible
          ? homeSlot.url
          : null
      : null;

  const handlePackClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onOpenPack(pack.slug);
  };

  return (
    <article
      ref={cardRef}
      style={{ animationDelay: `${Math.min(staggerIndex, 8) * 55}ms` }}
      className="card-hover-lift pack-card-perf agy-card-enter flex flex-col overflow-hidden rounded-xl border border-line bg-surface"
    >
      {/* Live Theme Preview Thumbnail */}
      <a
        href={`/pack/${pack.slug}`}
        onClick={handlePackClick}
        aria-label={`Preview ${pack.displayName} theme pack`}
        className="group relative block aspect-[16/10] w-full overflow-hidden border-b border-line focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand"
        style={{ backgroundColor: bg }}
      >
        {resolvedImgSrc && homeSlot && (
          <img
            src={resolvedImgSrc}
            alt={`${activeTheme.label} Home wallpaper preview`}
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={`absolute inset-0 h-full w-full object-cover object-center transition-transform duration-500 ease-out motion-safe:group-hover:scale-[1.035] ${
              homeSlot.rendering === 'pixelated' ? 'rendering-pixelated' : ''
            }`}
            style={{
              opacity: homeSlot.opacity,
              maskImage: HOME_MASK_GRADIENT,
              WebkitMaskImage: HOME_MASK_GRADIENT,
            }}
          />
        )}

        {/* Mini Antigravity Home UI chrome overlay (no backdrop-blur for 60fps scroll) */}
        <div className="relative z-10 flex h-full flex-col justify-between p-3">
          <div className="flex items-center justify-between gap-2">
            <span
              className="rounded px-2 py-0.5 text-[11px] font-medium"
              style={{
                backgroundColor: `color-mix(in srgb, ${bg} 88%, transparent)`,
                color: fg,
                border: `1px solid ${border}`,
              }}
            >
              {activeTheme.label} · {activeTheme.mode}
            </span>
            {pack.hasAnimatedAssets && (
              <span
                className="rounded px-1.5 py-0.5 font-mono text-[10px] font-medium tracking-wider uppercase"
                style={{
                  backgroundColor: `color-mix(in srgb, ${bg} 88%, transparent)`,
                  color: primary,
                  border: `1px solid ${border}`,
                }}
              >
                Animated
              </span>
            )}
          </div>

          <div
            className="mx-auto flex w-[84%] items-center justify-between rounded-md px-2.5 py-1.5 text-[11px]"
            style={{
              backgroundColor: card,
              color: fg,
              border: `1px solid ${border}`,
            }}
          >
            <span className="truncate opacity-80">Ask Antigravity...</span>
            <span
              className="ml-2 shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
              style={{ backgroundColor: primary, color: primaryFg }}
            >
              Run
            </span>
          </div>
        </div>
      </a>

      {/* Pack Metadata & Controls (compact, zero description bloat) */}
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="truncate text-[15px] font-semibold tracking-tight text-ink">
              <a
                href={`/pack/${pack.slug}`}
                onClick={handlePackClick}
                className="hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                {pack.displayName}
              </a>
            </h2>
            <p className="mt-0.5 font-mono text-[11px] text-ink-muted">
              {pack.themes.length}{' '}
              {pack.themes.length === 1 ? 'variant' : 'variants'} ·{' '}
              {pack.license} · {formatBytes(pack.zipBytes)}
            </p>
          </div>
          <ContrastBadge passesAA={pack.passesAA} />
        </div>

        {/* Live CSS-swatch strip + quick theme selector */}
        <div className="flex items-center justify-between gap-2 border-t border-line pt-3">
          <ul
            className="flex items-center gap-1"
            aria-label="Theme color swatches"
          >
            {(
              [
                ['background', bg],
                ['sidebar', sidebar],
                ['card', card],
                ['primary', primary],
                ['foreground', fg],
              ] as const
            ).map(([tokenName, swatchHex]) => (
              <li
                key={`${activeTheme.id}-${tokenName}`}
                title={`${tokenName}: ${swatchHex}`}
                className="h-4 w-4 rounded-[4px] border border-line-strong/60"
                style={{ backgroundColor: swatchHex }}
              />
            ))}
          </ul>

          {pack.themes.length > 1 && (
            <fieldset className="m-0 flex items-center gap-1.5 border-0 p-0">
              <legend className="sr-only">
                Quick switch themes in {pack.displayName}
              </legend>
              {pack.themes.slice(0, 4).map((t) => {
                const isSelected = t.id === activeTheme.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setSelectedThemeId(t.id)}
                    title={`${t.label} (${t.mode})`}
                    aria-label={`Show ${t.label} (${t.mode})`}
                    aria-pressed={isSelected}
                    className={`h-6 w-6 rounded-full border transition-transform focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ${
                      isSelected
                        ? 'scale-110 border-ink ring-1 ring-ink'
                        : 'border-line-strong opacity-75 hover:opacity-100'
                    }`}
                    style={{
                      backgroundColor: t.previewSeeds.background ?? '#111',
                      boxShadow: `inset 0 0 0 3px ${t.previewSeeds.primary ?? '#888'}`,
                    }}
                  />
                );
              })}
              {pack.themes.length > 4 && (
                <span className="pl-0.5 font-mono text-[10px] text-ink-muted">
                  +{pack.themes.length - 4}
                </span>
              )}
            </fieldset>
          )}
        </div>

        {/* Always-visible primary actions (never hidden behind :hover) */}
        <div className="mt-auto flex items-center gap-2 pt-1">
          <a
            href={`/pack/${pack.slug}`}
            onClick={handlePackClick}
            className="agy-press inline-flex min-h-11 flex-1 items-center justify-center rounded-lg bg-accent px-3.5 text-xs font-semibold text-accent-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Live Preview
          </a>
          <button
            type="button"
            onClick={() => onOpenInstall(pack)}
            className="agy-press inline-flex min-h-11 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface-raised px-3.5 text-xs font-semibold text-ink hover:border-line-strong hover:bg-canvas focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <svg
              className="h-3.5 w-3.5 text-ink-muted"
              viewBox="0 0 20 20"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M10 3v10m0 0-3.5-3.5M10 13l3.5-3.5M4 16.5h12"
              />
            </svg>
            <span>Install</span>
          </button>
        </div>
      </div>
    </article>
  );
}
