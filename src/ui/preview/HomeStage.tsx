import { useEffect, useState } from 'react';
import { HOME_FADE_MASK_STOPS } from '../../core/spec';
import type { ValidatedWallpaperSlot } from '../../core/validator';
import type { ResolvedThemePalette } from './types';

interface HomeStageProps {
  readonly palette: ResolvedThemePalette;
  readonly themeLabel: string;
  readonly mode: 'dark' | 'light';
  readonly packName: string;
  readonly homeSlot?: ValidatedWallpaperSlot;
  readonly homeWallpaperSrc: string | null;
  readonly suggestedPrompts?: readonly string[];
  readonly compactWidth: boolean;
  readonly showSidebar?: boolean;
}

const HOME_MASK_GRADIENT = `linear-gradient(to bottom, ${HOME_FADE_MASK_STOPS.map(
  (stop) => `rgba(0, 0, 0, ${stop.opacity}) ${stop.offsetPercent}%`,
).join(', ')})`;

const DEFAULT_PROMPTS = [
  'Inspect theme contrast and token coverage',
  'Preview Home and Chat wallpaper surfaces',
  'Generate clean Antigravity plugin package',
];

export function HomeStage({
  palette,
  themeLabel,
  mode,
  packName,
  homeSlot,
  homeWallpaperSrc,
  suggestedPrompts,
  compactWidth,
  showSidebar = true,
}: HomeStageProps) {
  const [imgState, setImgState] = useState<'idle' | 'loaded' | 'error'>('idle');

  useEffect(() => {
    setImgState(homeWallpaperSrc ? 'idle' : 'error');
  }, [homeWallpaperSrc]);

  // Show frosted greeting pill and hide watermark only when wallpaper is actively loaded
  const hasActiveWallpaper = Boolean(
    homeSlot && homeWallpaperSrc && imgState !== 'error',
  );
  const prompts =
    suggestedPrompts && suggestedPrompts.length > 0
      ? suggestedPrompts
      : DEFAULT_PROMPTS;

  return (
    <div
      className="relative flex min-h-[520px] w-full overflow-hidden rounded-xl border"
      style={{
        backgroundColor: palette.background,
        color: palette.foreground,
        borderColor: palette.border,
      }}
    >
      {/* Antigravity Sidebar */}
      {!compactWidth && showSidebar && (
        <aside
          aria-label="Preview sidebar"
          className="hidden w-52 shrink-0 flex-col justify-between border-r p-3.5 text-xs md:flex"
          style={{
            backgroundColor: palette.sidebar,
            borderColor: palette.border,
          }}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold tracking-tight">Antigravity</span>
              <span
                className="rounded px-1.5 py-0.5 text-[10px] font-medium uppercase"
                style={{
                  backgroundColor: palette.card,
                  border: `1px solid ${palette.cardBorder}`,
                }}
              >
                {mode}
              </span>
            </div>

            <div
              className="rounded-lg px-2.5 py-2 font-medium"
              style={{
                backgroundColor: palette.card,
                border: `1px solid ${palette.cardBorder}`,
              }}
            >
              + New Conversation
            </div>

            <div className="space-y-1 pt-1 opacity-80">
              <p className="px-2 text-[10px] font-semibold tracking-wider uppercase opacity-65">
                Recent
              </p>
              <p className="truncate rounded px-2 py-1.5 font-medium">
                {packName}
              </p>
              <p className="truncate rounded px-2 py-1.5 opacity-75">
                Theme contrast check
              </p>
              <p className="truncate rounded px-2 py-1.5 opacity-75">
                Plugin packaging
              </p>
            </div>
          </div>

          <div
            className="rounded-lg border px-2.5 py-2 text-[11px] opacity-85"
            style={{ borderColor: palette.border }}
          >
            Preset: <strong className="font-semibold">{themeLabel}</strong>
          </div>
        </aside>
      )}

      {/* Home Surface */}
      <div className="relative flex flex-1 flex-col items-center justify-end px-5 pt-16 pb-10">
        {/* Ambient homeGlow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-56"
          style={{
            background: `radial-gradient(ellipse 68% 55% at 50% 0%, ${palette.homeGlow}, transparent 75%)`,
          }}
        />

        {/* Home Wallpaper with exact 5-stop vertical fade mask */}
        {homeSlot && homeWallpaperSrc && imgState !== 'error' && (
          <img
            src={homeWallpaperSrc}
            alt={`${themeLabel} Home wallpaper`}
            onLoad={() => setImgState('loaded')}
            onError={() => setImgState('error')}
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center ${
              homeSlot.rendering === 'pixelated' ? 'rendering-pixelated' : ''
            }`}
            style={{
              opacity: homeSlot.opacity,
              maskImage: HOME_MASK_GRADIENT,
              WebkitMaskImage: HOME_MASK_GRADIENT,
            }}
          />
        )}

        {/* Foreground Home Content */}
        <div className="relative z-10 flex w-full max-w-xl flex-col items-center gap-4">
          {!hasActiveWallpaper && (
            <div
              role="img"
              aria-label="Antigravity watermark"
              className="grid h-12 w-12 place-items-center rounded-2xl border text-base font-bold tracking-tight opacity-75"
              style={{
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
                color: palette.primary,
              }}
            >
              AG
            </div>
          )}

          {/* Frosted greeting pill when wallpaper is loaded; plain heading on fallback */}
          <div
            className={
              hasActiveWallpaper
                ? 'rounded-full border px-4 py-1.5 text-center text-sm font-medium shadow-sm backdrop-blur-md'
                : 'text-center text-lg font-semibold tracking-tight'
            }
            style={
              hasActiveWallpaper
                ? {
                    backgroundColor:
                      mode === 'dark'
                        ? 'rgba(15, 17, 23, 0.56)'
                        : 'rgba(255, 255, 255, 0.72)',
                    borderColor: palette.cardBorder,
                    color: palette.foreground,
                  }
                : undefined
            }
          >
            What are we building today?
          </div>

          {/* Composer Card */}
          <div
            className="w-full rounded-2xl border p-3.5 shadow-lg"
            style={{
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
            }}
          >
            <p className="min-h-10 text-sm opacity-75">
              Ask Antigravity to edit files, run checks, or inspect themes...
            </p>
            <div className="mt-2 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-[11px] opacity-75">
                <span
                  className="rounded-md border px-2 py-0.5"
                  style={{ borderColor: palette.border }}
                >
                  Workspace: agy-themes
                </span>
              </div>
              <span
                className="rounded-lg px-3 py-1.5 text-xs font-semibold"
                style={{
                  backgroundColor: palette.primary,
                  color: palette.primaryForeground,
                }}
              >
                Send
              </span>
            </div>
          </div>

          {/* Suggested Prompts */}
          <div className="flex flex-wrap justify-center gap-2">
            {prompts.slice(0, 3).map((prompt) => (
              <span
                key={prompt}
                className="rounded-full border px-3 py-1 text-[11px] font-medium"
                style={{
                  backgroundColor: palette.card,
                  borderColor: palette.cardBorder,
                  color: palette.foreground,
                }}
              >
                {prompt}
              </span>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
