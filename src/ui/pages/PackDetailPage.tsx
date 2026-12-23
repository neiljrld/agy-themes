import { parse as parseJsonc } from 'jsonc-parser';
import { type MouseEvent, useEffect, useMemo, useState } from 'react';
import {
  type ContrastSeedInput,
  evaluateThemeContrast,
} from '../../core/contrast';
import type { RegistryPack } from '../../core/registry';
import type { ValidatedWallpapers } from '../../core/validator';
import { ContrastBadge } from '../components/ContrastBadge';
import { fetchSvgAssetBytes } from '../lib/wallpaper-loader';
import { ContrastInspector } from '../preview/ContrastInspector';
import { ThemePreviewer } from '../preview/ThemePreviewer';
import type { PreviewAssetSource, PreviewThemeData } from '../preview/types';

interface PackDetailPageProps {
  readonly pack: RegistryPack | undefined;
  readonly slug: string;
  readonly registryLoading: boolean;
  readonly onNavigate: (to: string) => void;
  readonly onOpenInstall: (pack: RegistryPack) => void;
}

function extractStringRecord(value: unknown): Readonly<Record<string, string>> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(value)) {
    if (typeof v === 'string') {
      out[k] = v;
    }
  }
  return out;
}

export function PackDetailPage({
  pack,
  slug,
  registryLoading,
  onNavigate,
  onOpenInstall,
}: PackDetailPageProps) {
  const [activeThemeId, setActiveThemeId] = useState<string>('');
  const [themes, setThemes] = useState<readonly PreviewThemeData[]>([]);
  const [assets, setAssets] = useState<
    Readonly<Record<string, PreviewAssetSource>>
  >({});
  const [loadingPack, setLoadingPack] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [shaCopied, setShaCopied] = useState<'idle' | 'copied' | 'failed'>(
    'idle',
  );

  useEffect(() => {
    if (!pack) {
      setThemes([]);
      setAssets({});
      setActiveThemeId('');
      return;
    }

    const preferredId =
      pack.slug === 'voxel-biomes' ? 'voxel-sunset' : undefined;
    const defaultTheme =
      (preferredId
        ? pack.themes.find((t) => t.id === preferredId)
        : undefined) ??
      pack.themes.find((t) => t.mode === 'dark') ??
      pack.themes[0];
    setActiveThemeId(defaultTheme?.id ?? '');
    setLoadingPack(true);
    setLoadError(null);

    let cancelled = false;

    const loadAll = async () => {
      try {
        // 1. Fetch & parse every theme JSONC file in parallel
        const loadedThemes = await Promise.all(
          pack.themes.map(async (regTheme): Promise<PreviewThemeData> => {
            let seeds: Readonly<Record<string, string>> = regTheme.previewSeeds;
            let syntax: Readonly<Record<string, string>> = {};

            try {
              const res = await fetch(regTheme.jsonUrl);
              if (res.ok) {
                const rawText = await res.text();
                const parsed: unknown = parseJsonc(rawText, [], {
                  allowTrailingComma: true,
                  disallowComments: false,
                });
                if (
                  typeof parsed === 'object' &&
                  parsed !== null &&
                  !Array.isArray(parsed)
                ) {
                  const obj = parsed as Record<string, unknown>;
                  const parsedSeeds = extractStringRecord(obj.seeds);
                  if (Object.keys(parsedSeeds).length > 0) {
                    seeds = parsedSeeds;
                  }
                  syntax = extractStringRecord(obj.syntax);
                }
              }
            } catch {
              // Fallback to registry previewSeeds if theme JSONC fetch fails
            }

            const wallpapers: ValidatedWallpapers = {
              ...(regTheme.wallpapers.home
                ? {
                    home: {
                      src: regTheme.wallpapers.home.src,
                      rendering: regTheme.wallpapers.home.rendering,
                      opacity: regTheme.wallpapers.home.opacity,
                    },
                  }
                : {}),
              ...(regTheme.wallpapers.chat
                ? {
                    chat: {
                      src: regTheme.wallpapers.chat.src,
                      rendering: regTheme.wallpapers.chat.rendering,
                      opacity: regTheme.wallpapers.chat.opacity,
                    },
                  }
                : {}),
              ...(regTheme.wallpapers.chatColumn
                ? {
                    chatColumn: {
                      src: regTheme.wallpapers.chatColumn.src,
                      rendering: regTheme.wallpapers.chatColumn.rendering,
                      opacity: regTheme.wallpapers.chatColumn.opacity,
                    },
                  }
                : {}),
            };

            const contrast = evaluateThemeContrast(
              seeds as ContrastSeedInput,
              syntax,
              regTheme.mode,
            );

            return {
              id: regTheme.id,
              label: regTheme.label,
              mode: regTheme.mode,
              seeds,
              syntax,
              wallpapers,
              contrast,
            };
          }),
        );

        // 2. Collect unique wallpaper assets & fetch SVGs into Uint8Array for secure data URI encoding
        const uniqueSlots = new Map<
          string,
          {
            readonly url: string;
            readonly kind: PreviewAssetSource['kind'];
            readonly animated: boolean;
          }
        >();

        for (const regTheme of pack.themes) {
          for (const slot of Object.values(regTheme.wallpapers)) {
            if (!slot) continue;
            uniqueSlots.set(slot.src, {
              url: slot.url,
              kind: slot.kind,
              animated: slot.animated,
            });
          }
        }

        const assetEntries = await Promise.all(
          Array.from(uniqueSlots.entries()).map(
            async ([src, meta]): Promise<
              readonly [string, PreviewAssetSource]
            > => {
              if (meta.kind === 'svg') {
                try {
                  const bytes = await fetchSvgAssetBytes(meta.url);
                  return [
                    src,
                    { kind: 'svg', animated: meta.animated, bytes },
                  ] as const;
                } catch {
                  return [
                    src,
                    { kind: 'svg', animated: meta.animated },
                  ] as const;
                }
              }

              return [
                src,
                { kind: meta.kind, animated: meta.animated, url: meta.url },
              ] as const;
            },
          ),
        );

        if (!cancelled) {
          setThemes(loadedThemes);
          setAssets(Object.fromEntries(assetEntries));
          setLoadingPack(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(
            err instanceof Error ? err.message : 'Failed to load theme pack.',
          );
          setLoadingPack(false);
        }
      }
    };

    void loadAll();
    return () => {
      cancelled = true;
    };
  }, [pack]);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === activeThemeId) ?? themes[0],
    [themes, activeThemeId],
  );

  const handleBack = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate('/');
  };

  if (registryLoading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="h-96 rounded-2xl border border-line bg-surface" />
      </div>
    );
  }

  if (!pack) {
    return (
      <section className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <div className="rounded-xl border border-line bg-surface p-8 text-center">
          <h1 className="text-xl font-semibold text-ink">
            Theme pack not found
          </h1>
          <p className="mt-2 text-sm text-ink-muted">
            No published theme pack matches{' '}
            <code className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-ink">
              /pack/{slug}
            </code>
            .
          </p>
          <a
            href="/"
            onClick={handleBack}
            className="mt-5 inline-flex min-h-11 items-center rounded-lg bg-accent px-4 text-xs font-semibold text-accent-ink"
          >
            Back to Gallery
          </a>
        </div>
      </section>
    );
  }

  const authorName =
    typeof pack.author === 'string' ? pack.author : pack.author?.name;
  const authorUrl =
    typeof pack.author === 'object' ? pack.author.url : undefined;
  const rawRepoUrl =
    typeof pack.repository === 'string'
      ? pack.repository
      : pack.repository?.url;
  const repoUrl = rawRepoUrl?.startsWith('https://') ? rawRepoUrl : undefined;
  const homepageUrl = pack.homepage?.startsWith('https://')
    ? pack.homepage
    : undefined;
  const sourceLink = repoUrl ?? homepageUrl;

  const copySha256 = async () => {
    if (!pack) return;
    try {
      await navigator.clipboard.writeText(pack.zipSha256);
      setShaCopied('copied');
      window.setTimeout(() => setShaCopied('idle'), 1800);
    } catch {
      setShaCopied('failed');
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 pt-6 pb-16 sm:px-6">
      {/* Breadcrumb & Pack Header */}
      <div className="agy-enter flex flex-col justify-between gap-4 border-b border-line pb-5 md:flex-row md:items-end">
        <div className="space-y-2">
          <a
            href="/"
            onClick={handleBack}
            className="inline-flex min-h-9 items-center gap-1.5 text-xs font-medium text-ink-muted hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            <span aria-hidden="true">←</span>
            <span>All Theme Packs</span>
          </a>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <h1 className="text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {pack.displayName}
            </h1>
            <ContrastBadge passesAA={pack.passesAA} />
            {pack.bundleEligible && (
              <span className="text-xs font-medium text-ink-muted">
                · Bundle Eligible
              </span>
            )}
          </div>

          <p className="max-w-3xl text-sm leading-relaxed text-ink-muted">
            {pack.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenInstall(pack)}
            className="agy-press inline-flex min-h-11 items-center justify-center rounded-lg bg-accent px-5 text-xs font-semibold text-accent-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Install Pack (.zip)
          </button>
          <a
            href={pack.downloadUrl}
            download={`${pack.slug}.zip`}
            className="agy-press inline-flex min-h-11 items-center justify-center rounded-lg border border-line bg-surface px-4 text-xs font-semibold text-ink hover:border-ink-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink"
          >
            Direct .zip
          </a>
        </div>
      </div>

      {loadError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-4 text-xs text-rose-700 dark:text-rose-300"
        >
          {loadError}
        </div>
      )}

      {/* Live Antigravity Previewer */}
      {loadingPack && themes.length === 0 ? (
        <div className="h-[540px] rounded-2xl border border-line bg-surface" />
      ) : (
        <ThemePreviewer
          themes={themes}
          activeThemeId={activeThemeId}
          onSelectTheme={setActiveThemeId}
          assets={assets}
          packName={pack.displayName}
          suggestedPrompts={pack.suggestedPrompts}
        />
      )}

      {/* Clean Hairline Safety & Provenance Strip (zero green box / AI clutter) */}
      <aside
        aria-label="Pack safety and provenance"
        className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-y border-line py-3 text-xs text-ink-muted"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-medium text-ink">Safety check</span>
          <span>Zero scripts</span>
          <span aria-hidden="true" className="text-line-strong">
            ·
          </span>
          <span>Audited SVGs</span>
          <span aria-hidden="true" className="text-line-strong">
            ·
          </span>
          <span>Declarative JSON</span>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono text-[11px]">
          <span
            className="font-sans text-xs text-ink-muted"
            title={`SHA-256: ${pack.zipSha256}`}
          >
            SHA-256 verified
          </span>
          <span aria-hidden="true" className="text-line-strong">
            ·
          </span>
          <span>
            {pack.zipBytes >= 1024 * 1024
              ? `${(pack.zipBytes / (1024 * 1024)).toFixed(1)} MiB`
              : `${Math.max(1, Math.round(pack.zipBytes / 1024))} KiB`}
          </span>
        </div>
      </aside>

      {/* Quick Start + About & Source (real static metadata — even height cards) */}
      <section
        aria-label="Quick start and pack details"
        className="grid grid-cols-1 items-stretch gap-4 md:grid-cols-12"
      >
        <div className="flex h-full flex-col justify-between rounded-xl border border-line bg-surface p-5 md:col-span-7">
          <div>
            <h2 className="text-sm font-semibold text-ink">
              Quick Start (3 steps)
            </h2>
            <ol className="mt-3 space-y-2 text-xs leading-relaxed text-ink-muted list-decimal list-inside">
              <li>
                <strong className="font-medium text-ink">Get the pack:</strong>{' '}
                Click{' '}
                <button
                  type="button"
                  onClick={() => onOpenInstall(pack)}
                  className="font-medium text-brand underline underline-offset-2 hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Install Pack (.zip)
                </button>{' '}
                for either manual download or the 1-line terminal command.
              </li>
              <li>
                <strong className="font-medium text-ink">Activate:</strong> Open
                Antigravity Desktop →{' '}
                <span className="text-ink">
                  Customizations / Plugins → Themes → {pack.displayName} → Apply
                </span>
                .
              </li>
              <li>
                <strong className="font-medium text-ink">
                  Revert anytime:
                </strong>{' '}
                Settings → Appearance → Preset → Default.
              </li>
            </ol>
          </div>
        </div>

        <div className="flex h-full flex-col justify-between gap-3 rounded-xl border border-line bg-surface p-5 md:col-span-5">
          <div className="space-y-1.5 text-xs text-ink-muted">
            <h2 className="text-sm font-semibold text-ink">
              About &amp; Source
            </h2>
            <p>
              Creator:{' '}
              {authorName ? (
                authorUrl?.startsWith('https://') ? (
                  <a
                    href={authorUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-ink underline underline-offset-2 hover:text-brand"
                  >
                    {authorName}
                  </a>
                ) : (
                  <strong className="font-medium text-ink">{authorName}</strong>
                )
              ) : (
                <span className="text-ink">Community contributor</span>
              )}
              {pack.version ? (
                <span className="ml-2 font-mono text-[11px]">
                  v{pack.version}
                </span>
              ) : null}
            </p>
            <p>
              Variants:{' '}
              <strong className="font-medium text-ink">
                {pack.themes.length}
              </strong>{' '}
              · License:{' '}
              <span className="font-mono text-ink">{pack.license}</span>
              {pack.testedOn?.desktopAppVersion ? (
                <>
                  {' '}
                  · Tested:{' '}
                  <span className="font-mono text-ink">
                    {pack.testedOn.desktopAppVersion}
                  </span>
                </>
              ) : null}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sourceLink && (
              <a
                href={sourceLink}
                target="_blank"
                rel="noopener noreferrer"
                className="agy-press inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                <span>{repoUrl ? 'View Source' : 'Homepage'}</span>
                <span aria-hidden="true">↗</span>
              </a>
            )}
            <button
              type="button"
              onClick={copySha256}
              className="agy-press inline-flex min-h-10 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 font-mono text-[11px] font-medium text-ink-muted hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {shaCopied === 'copied'
                ? '✓ SHA-256 copied'
                : shaCopied === 'failed'
                  ? 'Copy failed'
                  : 'Copy SHA-256'}
            </button>
          </div>
        </div>
      </section>

      {/* Visible Theme Seeds & Prism Syntax Swatches + Compact Clickable Contrast Report */}
      {activeTheme && (
        <ContrastInspector theme={activeTheme} collapsibleReport />
      )}
    </div>
  );
}
