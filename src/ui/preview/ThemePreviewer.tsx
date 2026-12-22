import { useEffect, useMemo, useState } from 'react';
import { encodeSvgBytesForPreview } from '../lib/wallpaper-loader';
import { ChatStage } from './ChatStage';
import { HomeStage } from './HomeStage';
import {
  type PreviewAssetSource,
  resolveThemePalette,
  type ThemePreviewerProps,
} from './types';

function useResolvedWallpaperSrc(
  asset: PreviewAssetSource | undefined,
  reducedMotion: boolean,
): string | null {
  const [frozenRasterUrl, setFrozenRasterUrl] = useState<string | null>(null);

  const baseSrc = useMemo(() => {
    if (!asset) return null;
    if (asset.kind === 'svg') {
      if (asset.bytes) {
        return encodeSvgBytesForPreview(asset.bytes, reducedMotion);
      }
      return null;
    }

    if (asset.url) {
      return asset.url;
    }

    return null;
  }, [asset, reducedMotion]);

  // Support local Uint8Array rasters (for P4c /inspect) via Blob URL with clean revocation
  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!asset || asset.kind === 'svg' || asset.url || !asset.bytes) {
      setBlobUrl(null);
      return;
    }
    const mime =
      asset.kind === 'webp'
        ? 'image/webp'
        : asset.kind === 'png'
          ? 'image/png'
          : 'image/jpeg';
    const copy = new Uint8Array(asset.bytes.byteLength);
    copy.set(asset.bytes);
    const created = URL.createObjectURL(new Blob([copy], { type: mime }));
    setBlobUrl(created);
    return () => URL.revokeObjectURL(created);
  }, [asset]);

  const effectiveRasterUrl = baseSrc ?? blobUrl;

  // Freeze animated .webp on frame 0 when Reduced Motion is toggled in the previewer
  useEffect(() => {
    if (
      !reducedMotion ||
      !asset ||
      asset.kind === 'svg' ||
      !asset.animated ||
      !effectiveRasterUrl
    ) {
      setFrozenRasterUrl(null);
      return;
    }

    let cancelled = false;
    const img = new Image();
    img.onload = () => {
      if (cancelled) return;
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 640;
        canvas.height = img.naturalHeight || 360;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          setFrozenRasterUrl(canvas.toDataURL('image/png'));
        }
      } catch {
        setFrozenRasterUrl(null);
      }
    };
    img.src = effectiveRasterUrl;

    return () => {
      cancelled = true;
    };
  }, [asset, reducedMotion, effectiveRasterUrl]);

  if (!asset) return null;
  if (asset.kind === 'svg') return baseSrc;
  return reducedMotion && frozenRasterUrl
    ? frozenRasterUrl
    : effectiveRasterUrl;
}

export function ThemePreviewer({
  themes,
  activeThemeId,
  onSelectTheme,
  assets,
  packName,
  suggestedPrompts,
}: ThemePreviewerProps) {
  const [viewMode, setViewMode] = useState<'home' | 'chat'>('home');
  const [showSidebar, setShowSidebar] = useState(false);
  const [showArtifact, setShowArtifact] = useState(false);
  const [strongContrast, setStrongContrast] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [viewportPercent, setViewportPercent] = useState(100);

  const activeTheme = useMemo(
    () => themes.find((t) => t.id === activeThemeId) ?? themes[0],
    [themes, activeThemeId],
  );

  const pairedCounterpart = useMemo(() => {
    if (!activeTheme) return null;
    const targetMode = activeTheme.mode === 'dark' ? 'light' : 'dark';
    const exactLabelMatch = themes.find(
      (t) =>
        t.mode === targetMode &&
        t.label.toLowerCase() === activeTheme.label.toLowerCase(),
    );
    if (exactLabelMatch) return exactLabelMatch;
    return themes.find((t) => t.mode === targetMode) ?? null;
  }, [themes, activeTheme]);

  const homeAsset = activeTheme?.wallpapers.home
    ? assets[activeTheme.wallpapers.home.src]
    : undefined;
  const chatAsset = activeTheme?.wallpapers.chat
    ? assets[activeTheme.wallpapers.chat.src]
    : undefined;
  const chatColumnAsset = activeTheme?.wallpapers.chatColumn
    ? assets[activeTheme.wallpapers.chatColumn.src]
    : undefined;

  const homeWallpaperSrc = useResolvedWallpaperSrc(homeAsset, reducedMotion);
  const chatWallpaperSrc = useResolvedWallpaperSrc(chatAsset, reducedMotion);
  const chatColumnSrc = useResolvedWallpaperSrc(chatColumnAsset, reducedMotion);

  if (!activeTheme) {
    return null;
  }

  const palette = resolveThemePalette(activeTheme, strongContrast);
  const compactWidth = viewportPercent <= 62;

  return (
    <div className="agy-enter space-y-3">
      {/* Theme Variants Selector Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 font-mono text-[11px] font-semibold tracking-[0.12em] text-ink uppercase">
            Variants
            <span className="ml-1.5 text-brand">{themes.length}</span>
          </span>
          <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
            <legend className="sr-only">Theme variants in pack</legend>
            {themes.map((theme) => {
              const selected = theme.id === activeTheme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => onSelectTheme(theme.id)}
                  aria-pressed={selected}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-all duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-9 sm:min-h-0 ${
                    selected
                      ? 'scale-[1.03] border-brand/70 bg-accent font-semibold text-accent-ink shadow-sm ring-1 ring-brand/40'
                      : 'border-line bg-surface text-ink-muted hover:-translate-y-[1px] hover:border-line-strong hover:text-ink'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`h-3 w-3 shrink-0 rounded-full border border-line transition-transform duration-200 ${
                      selected ? 'scale-110' : ''
                    }`}
                    style={{
                      backgroundColor: theme.seeds.background ?? '#111',
                      boxShadow: `inset 0 0 0 2.5px ${theme.seeds.primary ?? '#888'}`,
                    }}
                  />
                  <span>{theme.label}</span>
                  <span className="text-[10px] tracking-wide uppercase opacity-65">
                    {theme.mode}
                  </span>
                </button>
              );
            })}
          </fieldset>
        </div>

        {/* Paired Dark/Light Switcher */}
        {pairedCounterpart && (
          <button
            type="button"
            onClick={() => onSelectTheme(pairedCounterpart.id)}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium whitespace-nowrap text-ink transition-all duration-150 hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-9 sm:min-h-0"
          >
            <span aria-hidden="true">
              {pairedCounterpart.mode === 'light' ? '☀' : '☾'}
            </span>
            <span>Switch to {pairedCounterpart.mode}</span>
          </button>
        )}
      </div>

      {/* Previewer Controls Bar (uniform h-9 alignment) */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-line bg-surface px-3 py-2.5 shadow-[var(--shadow-control)]">
        <div className="flex flex-wrap items-center gap-2">
          {/* Home / Chat View Switcher */}
          <fieldset className="m-0 inline-flex min-h-11 items-center rounded-lg border border-line bg-canvas p-0.5 sm:h-9 sm:min-h-0">
            <legend className="sr-only">Antigravity preview surface</legend>
            {(['home', 'chat'] as const).map((surface) => (
              <button
                key={surface}
                type="button"
                onClick={() => setViewMode(surface)}
                aria-pressed={viewMode === surface}
                className={`inline-flex min-h-11 items-center rounded-md px-3 text-xs font-medium whitespace-nowrap capitalize transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-full sm:min-h-0 ${
                  viewMode === surface
                    ? 'bg-accent font-semibold text-accent-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {surface} View
              </button>
            ))}
          </fieldset>

          {/* Left Sidebar toggle (both Home & Chat View) */}
          <button
            type="button"
            onClick={() => setShowSidebar((v) => !v)}
            aria-pressed={showSidebar}
            className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-9 sm:min-h-0 ${
              showSidebar
                ? 'border-accent bg-accent text-accent-ink shadow-xs'
                : 'border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            {showSidebar ? 'Hide Sidebar' : 'Show Sidebar'}
          </button>

          {/* Right Artifact Pane toggle (Chat View 3-pane preview) */}
          {viewMode === 'chat' && (
            <button
              type="button"
              onClick={() => setShowArtifact((v) => !v)}
              aria-pressed={showArtifact}
              className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-9 sm:min-h-0 ${
                showArtifact
                  ? 'border-accent bg-accent text-accent-ink shadow-xs'
                  : 'border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink'
              }`}
            >
              {showArtifact ? 'Hide Artifact' : 'Show Artifact'}
            </button>
          )}

          {/* Strong Contrast Toggle */}
          <button
            type="button"
            onClick={() => setStrongContrast((v) => !v)}
            aria-pressed={strongContrast}
            className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-9 sm:min-h-0 ${
              strongContrast
                ? 'border-accent bg-accent text-accent-ink shadow-xs'
                : 'border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            Strong Contrast
          </button>

          {/* Reduced Motion Toggle */}
          <button
            type="button"
            onClick={() => setReducedMotion((v) => !v)}
            aria-pressed={reducedMotion}
            className={`inline-flex min-h-11 items-center rounded-lg border px-3 text-xs font-medium whitespace-nowrap transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-9 sm:min-h-0 ${
              reducedMotion
                ? 'border-accent bg-accent text-accent-ink shadow-xs'
                : 'border-line bg-surface-raised text-ink-muted hover:border-line-strong hover:text-ink'
            }`}
          >
            Reduced Motion
          </button>
        </div>

        {/* Viewport Width Slider */}
        <label className="flex h-9 items-center gap-2.5 text-xs text-ink-muted">
          <span className="font-medium text-ink">Width</span>
          <input
            type="range"
            min={45}
            max={100}
            step={5}
            value={viewportPercent}
            onChange={(e) => setViewportPercent(Number(e.target.value))}
            aria-label="Preview viewport width percentage"
            className="w-28 accent-brand sm:w-32"
          />
          <span className="w-9 text-right font-mono text-[11px] tabular-nums">
            {viewportPercent}%
          </span>
        </label>
      </div>

      {/* Live Antigravity Stage */}
      <div className="flex justify-center rounded-2xl border border-line bg-surface-raised/40 p-2 sm:p-4">
        <div
          className="w-full transition-[max-width] duration-200 ease-out"
          style={{ maxWidth: `${viewportPercent}%` }}
        >
          {viewMode === 'home' ? (
            <HomeStage
              palette={palette}
              themeLabel={activeTheme.label}
              mode={activeTheme.mode}
              packName={packName}
              homeSlot={activeTheme.wallpapers.home}
              homeWallpaperSrc={homeWallpaperSrc}
              suggestedPrompts={suggestedPrompts}
              compactWidth={compactWidth}
              showSidebar={showSidebar}
            />
          ) : (
            <ChatStage
              palette={palette}
              syntax={activeTheme.syntax}
              themeLabel={activeTheme.label}
              mode={activeTheme.mode}
              strongContrast={strongContrast}
              chatSlot={activeTheme.wallpapers.chat}
              chatWallpaperSrc={chatWallpaperSrc}
              chatColumnSlot={activeTheme.wallpapers.chatColumn}
              chatColumnSrc={chatColumnSrc}
              chatColumnIsSvg={chatColumnAsset?.kind === 'svg'}
              compactWidth={compactWidth}
              showSidebar={showSidebar}
              showArtifact={showArtifact}
            />
          )}
        </div>
      </div>
    </div>
  );
}
