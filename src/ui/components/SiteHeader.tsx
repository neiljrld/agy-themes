import type { MouseEvent } from 'react';
import type { CanvasTheme } from '../lib/theme-mode';
import type { AppRoute } from '../router';
import { AgyLogo } from './AgyLogo';

interface SiteHeaderProps {
  readonly route: AppRoute;
  readonly onNavigate: (to: string) => void;
  readonly canvasTheme: CanvasTheme;
  readonly onToggleCanvasTheme: () => void;
}

export function SiteHeader({
  route,
  onNavigate,
  canvasTheme,
  onToggleCanvasTheme,
}: SiteHeaderProps) {
  const handleLink = (e: MouseEvent<HTMLAnchorElement>, to: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate(to);
  };

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-canvas/95">
      <div className="mx-auto grid h-16 max-w-6xl grid-cols-[1fr_auto] items-center gap-3 px-4 sm:px-6 md:grid-cols-[1fr_auto_1fr]">
        {/* Brand Identity (Left) */}
        <div className="flex items-center justify-self-start">
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            className="inline-flex min-h-11 shrink-0 items-center gap-2.5 rounded-lg pr-1 text-sm font-semibold tracking-tight text-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <AgyLogo className="h-6 w-6 shrink-0" />
            <span
              className="text-[19px] font-semibold tracking-tight text-ink"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              AgyThemes
            </span>
          </a>
        </div>

        {/* Centered Minimal Underline Navigation (Desktop) */}
        <nav
          aria-label="Primary"
          className="hidden items-center justify-self-center gap-6 md:flex"
        >
          <a
            href="/"
            onClick={(e) => handleLink(e, '/')}
            aria-current={route.kind === 'gallery' ? 'page' : undefined}
            className={`relative inline-flex h-16 items-center text-[13px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-brand ${
              route.kind === 'gallery'
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Gallery</span>
            {route.kind === 'gallery' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-brand transition-all duration-200"
              />
            )}
          </a>
          <a
            href="/inspect"
            onClick={(e) => handleLink(e, '/inspect')}
            aria-current={route.kind === 'inspect' ? 'page' : undefined}
            className={`relative inline-flex h-16 items-center text-[13px] font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-4px] focus-visible:outline-brand ${
              route.kind === 'inspect'
                ? 'text-ink'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <span>Submit a Theme</span>
            {route.kind === 'inspect' && (
              <span
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 h-[2px] rounded-full bg-brand transition-all duration-200"
              />
            )}
          </a>
        </nav>

        {/* Utility Actions (Right) */}
        <div className="flex items-center gap-2 justify-self-end">
          {/* Compact mobile route switch */}
          <nav
            aria-label="Mobile navigation"
            className="flex items-center gap-1 md:hidden"
          >
            <a
              href={route.kind === 'inspect' ? '/' : '/inspect'}
              onClick={(e) =>
                handleLink(e, route.kind === 'inspect' ? '/' : '/inspect')
              }
              className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              {route.kind === 'inspect' ? 'Gallery' : 'Submit'}
            </a>
          </nav>

          <a
            href="https://github.com/neiljrld/agy-themes"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="AgyThemes on GitHub"
            className="hidden min-h-10 items-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink-muted shadow-[var(--shadow-control)] transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:inline-flex"
          >
            <svg
              className="h-4 w-4"
              viewBox="0 0 24 24"
              fill="currentColor"
              aria-hidden="true"
            >
              <path
                fillRule="evenodd"
                clipRule="evenodd"
                d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2Z"
              />
            </svg>
            <span>GitHub</span>
          </a>

          <button
            type="button"
            onClick={onToggleCanvasTheme}
            aria-label={
              canvasTheme === 'dark'
                ? 'Switch site chrome to light mode'
                : 'Switch site chrome to dark mode'
            }
            className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg border border-line bg-surface px-3 text-xs font-medium text-ink shadow-[var(--shadow-control)] transition-colors hover:border-line-strong hover:bg-surface-raised focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-10 sm:min-w-10"
          >
            {canvasTheme === 'dark' ? (
              <svg
                className="h-4 w-4 text-ink-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="4" />
                <path
                  strokeLinecap="round"
                  d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"
                />
              </svg>
            ) : (
              <svg
                className="h-4 w-4 text-ink-muted"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79Z"
                />
              </svg>
            )}
            <span className="hidden sm:inline">
              {canvasTheme === 'dark' ? 'Light' : 'Dark'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
