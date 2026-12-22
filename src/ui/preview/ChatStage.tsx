import { useMemo, useState } from 'react';
import { STRONG_CONTRAST_CHAT_VEIL_OPACITY } from '../../core/spec';
import type { ValidatedWallpaperSlot } from '../../core/validator';
import {
  LOCKED_PRISM_LANGUAGES,
  type PrismLanguage,
  SAMPLE_CODE_SNIPPETS,
  tokenizeCode,
} from '../lib/prism-tokens';
import type { ResolvedThemePalette } from './types';

interface ChatStageProps {
  readonly palette: ResolvedThemePalette;
  readonly syntax: Readonly<Record<string, string>>;
  readonly themeLabel: string;
  readonly mode: 'dark' | 'light';
  readonly strongContrast: boolean;
  readonly chatSlot?: ValidatedWallpaperSlot;
  readonly chatWallpaperSrc: string | null;
  readonly chatColumnSlot?: ValidatedWallpaperSlot;
  readonly chatColumnSrc: string | null;
  readonly chatColumnIsSvg: boolean;
  readonly compactWidth: boolean;
  readonly showSidebar?: boolean;
  readonly showArtifact?: boolean;
}

export function ChatStage({
  palette,
  syntax,
  themeLabel,
  mode,
  strongContrast,
  chatSlot,
  chatWallpaperSrc,
  chatColumnSlot,
  chatColumnSrc,
  chatColumnIsSvg,
  compactWidth,
  showSidebar = true,
  showArtifact = false,
}: ChatStageProps) {
  const [language, setLanguage] = useState<PrismLanguage>('typescript');
  const [failedChatSrc, setFailedChatSrc] = useState<string | null>(null);
  const [failedColSrc, setFailedColSrc] = useState<string | null>(null);

  const chatImgErrored =
    chatWallpaperSrc !== null && failedChatSrc === chatWallpaperSrc;
  const colImgErrored =
    chatColumnSrc !== null && failedColSrc === chatColumnSrc;

  const tokens = useMemo(
    () => tokenizeCode(SAMPLE_CODE_SNIPPETS[language].code, language),
    [language],
  );

  return (
    <div
      className="relative flex min-h-[560px] w-full overflow-hidden rounded-xl border"
      style={{
        backgroundColor: palette.background,
        color: palette.foreground,
        borderColor: palette.border,
      }}
    >
      {/* Sidebar */}
      {!compactWidth && showSidebar && (
        <aside
          aria-label="Chat preview sidebar"
          className="hidden w-48 shrink-0 flex-col justify-between border-r p-3.5 text-xs md:flex"
          style={{
            backgroundColor: palette.sidebar,
            borderColor: palette.border,
          }}
        >
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Antigravity</span>
              <span className="text-[10px] uppercase opacity-70">{mode}</span>
            </div>
            <div
              className="rounded-lg border px-2.5 py-1.5 font-medium"
              style={{
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
              }}
            >
              Chat · {themeLabel}
            </div>
            <div className="space-y-1 pt-1 text-[11px] opacity-75">
              <p className="truncate px-2 py-1">Wallpaper gutter check</p>
              <p className="truncate px-2 py-1">Prism syntax tokens</p>
            </div>
          </div>

          <div className="space-y-1 text-[11px]">
            <p style={{ color: palette.success }}>● Validator: Pass</p>
            <p style={{ color: palette.warning }}>▲ 0 warnings</p>
          </div>
        </aside>
      )}

      {/* Conversation Pane */}
      <div className="relative flex flex-1 flex-col overflow-hidden">
        {/* Layer 1: wallpapers.chat (full pane, object-cover) */}
        {chatSlot && chatWallpaperSrc && !chatImgErrored && (
          <img
            src={chatWallpaperSrc}
            alt={`${themeLabel} Chat wallpaper`}
            onError={() => setFailedChatSrc(chatWallpaperSrc)}
            className={`pointer-events-none absolute inset-0 h-full w-full object-cover object-center ${
              chatSlot.rendering === 'pixelated' ? 'rendering-pixelated' : ''
            }`}
            style={{ opacity: chatSlot.opacity }}
          />
        )}

        {/* Layer 2: wallpapers.chatColumn (anchored 3rem wider than reading column on each side) */}
        {chatColumnSlot && chatColumnSrc && !colImgErrored && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2 overflow-hidden"
            style={{
              width: 'min(100%, calc(38rem + 6rem))',
            }}
          >
            <img
              src={chatColumnSrc}
              alt=""
              onError={() => setFailedColSrc(chatColumnSrc)}
              className={`h-full w-full ${
                chatColumnIsSvg ? 'object-fill' : 'object-cover object-center'
              } ${
                chatColumnSlot.rendering === 'pixelated'
                  ? 'rendering-pixelated'
                  : ''
              }`}
              style={{ opacity: chatColumnSlot.opacity }}
            />
          </div>
        )}

        {/* Layer 3: Strong Contrast 55% background veil */}
        {strongContrast && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0"
            style={{
              backgroundColor: palette.background,
              opacity: STRONG_CONTRAST_CHAT_VEIL_OPACITY,
            }}
          />
        )}

        {/* Foreground Reading Column */}
        <div className="relative z-10 mx-auto flex w-full max-w-[38rem] flex-1 flex-col justify-between gap-4 px-5 py-5">
          <div className="space-y-4">
            {/* User Prompt (sits on card) */}
            <div className="flex justify-end">
              <div
                className="max-w-[85%] rounded-2xl border px-3.5 py-2.5 text-xs leading-relaxed shadow-sm"
                style={{
                  backgroundColor: palette.card,
                  borderColor: palette.cardBorder,
                  color: palette.foreground,
                }}
              >
                Verify our theme contrast ratios and confirm the Prism syntax
                palette stays legible over the Chat wallpaper.
              </div>
            </div>

            {/* Thinking Row (directly over wallpaper — zero opaque bubble) */}
            <div className="flex items-center gap-2 text-[11px] opacity-80">
              <span style={{ color: palette.primary }}>▸</span>
              <span>Thought for 2s · Checked 18 seeds and 18 Prism tokens</span>
            </div>

            {/* Tool Row (directly over wallpaper — zero opaque bubble) */}
            <div
              className="flex flex-wrap items-center gap-2 border-l-2 pl-3 text-[11px]"
              style={{ borderColor: palette.border }}
            >
              <span
                className="font-mono font-semibold"
                style={{ color: palette.success }}
              >
                ✓ validate_pack
              </span>
              <span className="opacity-80">
                0 errors ·{' '}
                <span style={{ color: palette.warning }}>0 warnings</span> ·{' '}
                <span style={{ color: palette.error }}>0 blocked assets</span>
              </span>
            </div>

            {/* Assistant Prose (directly over wallpaper — zero opaque bubble) */}
            <div className="space-y-2 text-xs leading-relaxed">
              <p>
                All core seeds and syntax tokens resolved cleanly. Inline code
                like{' '}
                <code
                  className="rounded px-1.5 py-0.5 font-mono text-[11px]"
                  style={{
                    backgroundColor: palette.mutedCodeBg,
                    color: palette.codeForeground,
                  }}
                >
                  wallpapers.chatColumn
                </code>{' '}
                and links such as{' '}
                <span
                  className="underline underline-offset-2"
                  style={{ color: palette.link }}
                >
                  docs/SUBMISSION_SPEC.md
                </span>{' '}
                sit directly over the conversation surface.
              </p>
            </div>

            {/* Fenced Prism Code Block (sits on translucent ~4% bg-muted) */}
            <div
              className="overflow-hidden rounded-xl border"
              style={{
                backgroundColor: palette.mutedCodeBg,
                borderColor: palette.border,
              }}
            >
              <div
                className="flex items-center justify-between border-b px-3 py-1.5"
                style={{ borderColor: palette.border }}
              >
                <div
                  className="flex items-center gap-1"
                  role="tablist"
                  aria-label="Preview code language"
                >
                  {LOCKED_PRISM_LANGUAGES.map((lang) => {
                    const active = lang === language;
                    return (
                      <button
                        key={lang}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setLanguage(lang)}
                        className="rounded px-2 py-0.5 text-[11px] font-medium transition-opacity focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-current"
                        style={
                          active
                            ? {
                                backgroundColor: palette.primary,
                                color: palette.primaryForeground,
                              }
                            : {
                                color: palette.foreground,
                                opacity: 0.75,
                              }
                        }
                      >
                        {SAMPLE_CODE_SNIPPETS[lang].label}
                      </button>
                    );
                  })}
                </div>
                <span className="font-mono text-[10px] opacity-65">Prism</span>
              </div>

              <pre
                className="overflow-x-auto p-3 font-mono text-[11.5px] leading-relaxed"
                style={{ color: palette.codeForeground }}
              >
                <code>
                  {tokens.map((tok) => (
                    <span
                      key={`${language}-${tok.offset}`}
                      style={
                        tok.tokenKey && syntax[tok.tokenKey]
                          ? { color: syntax[tok.tokenKey] }
                          : undefined
                      }
                    >
                      {tok.text}
                    </span>
                  ))}
                </code>
              </pre>
            </div>
          </div>

          {/* Chat Composer (sits on card) */}
          <div
            className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs shadow-sm"
            style={{
              backgroundColor: palette.card,
              borderColor: palette.cardBorder,
            }}
          >
            <span className="truncate opacity-70">
              Follow up in {themeLabel}...
            </span>
            <span
              className="shrink-0 rounded-md px-2.5 py-1 text-[11px] font-semibold"
              style={{
                backgroundColor: palette.primary,
                color: palette.primaryForeground,
              }}
            >
              Send
            </span>
          </div>
        </div>
      </div>

      {/* Right Artifact Pane (independent toggle for 3-pane Antigravity Desktop testing) */}
      {!compactWidth && showArtifact && (
        <aside
          aria-label="Artifact preview pane"
          className="hidden w-64 shrink-0 flex-col border-l text-xs lg:flex"
          style={{
            backgroundColor: palette.sidebar,
            borderColor: palette.border,
          }}
        >
          <div
            className="flex items-center justify-between border-b px-3.5 py-2.5"
            style={{ borderColor: palette.border }}
          >
            <span className="font-mono text-[11px] font-semibold">
              theme-summary.md
            </span>
            <span
              className="rounded px-1.5 py-0.5 text-[10px] font-medium"
              style={{
                backgroundColor: palette.card,
                color: palette.primary,
                border: `1px solid ${palette.cardBorder}`,
              }}
            >
              Artifact
            </span>
          </div>

          <div className="flex-1 space-y-3 p-3.5 leading-relaxed">
            <p className="font-semibold">Surface Contrast Audit</p>
            <p className="text-[11px] opacity-80">
              Previewing{' '}
              <code
                className="rounded px-1 py-0.5 font-mono text-[10.5px]"
                style={{
                  backgroundColor: palette.mutedCodeBg,
                  color: palette.codeForeground,
                }}
              >
                {themeLabel}
              </code>{' '}
              with side-by-side panes active.
            </p>

            <div
              className="space-y-1.5 rounded-lg border p-2.5 font-mono text-[10.5px]"
              style={{
                backgroundColor: palette.card,
                borderColor: palette.cardBorder,
              }}
            >
              <div className="flex justify-between">
                <span className="opacity-70">mode</span>
                <span>{mode}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">background</span>
                <span>{palette.background}</span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">primary</span>
                <span style={{ color: palette.primary }}>
                  {palette.primary}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="opacity-70">status</span>
                <span style={{ color: palette.success }}>clean</span>
              </div>
            </div>

            <div
              className="border-t pt-2.5 text-[11px] opacity-75"
              style={{ borderColor: palette.border }}
            >
              Tip: Toggle both Sidebar and Artifact to verify how narrow reading
              columns handle wallpapers.
            </div>
          </div>
        </aside>
      )}
    </div>
  );
}
