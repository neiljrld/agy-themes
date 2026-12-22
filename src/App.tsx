import { lazy, Suspense, useEffect, useState } from 'react';
import type { RegistryIndex, RegistryPack } from './core/registry';
import { AgyLogo } from './ui/components/AgyLogo';
import { InstallModal } from './ui/components/InstallModal';
import { SiteHeader } from './ui/components/SiteHeader';
import { useCanvasTheme } from './ui/lib/theme-mode';
import { GalleryPage } from './ui/pages/GalleryPage';
import { PackDetailPage } from './ui/pages/PackDetailPage';
import { useRoute } from './ui/router';

const InspectPage = lazy(() =>
  import('./ui/pages/InspectPage').then((mod) => ({
    default: mod.InspectPage,
  })),
);

export function App() {
  const { route, search: locationSearch, navigate } = useRoute();
  const { theme: canvasTheme, toggleTheme: toggleCanvasTheme } =
    useCanvasTheme();

  const [registry, setRegistry] = useState<RegistryIndex | null>(null);
  const [registryLoading, setRegistryLoading] = useState(true);
  const [registryError, setRegistryError] = useState<string | null>(null);
  const [installPack, setInstallPack] = useState<RegistryPack | null>(null);

  useEffect(() => {
    let cancelled = false;

    const loadRegistry = async () => {
      try {
        const res = await fetch('/registry.json');
        if (!res.ok) {
          throw new Error(`HTTP ${res.status} loading /registry.json`);
        }
        const data = (await res.json()) as RegistryIndex;
        if (!cancelled) {
          setRegistry(data);
          setRegistryLoading(false);
        }
      } catch (err) {
        if (!cancelled) {
          setRegistryError(
            err instanceof Error ? err.message : 'Failed to load registry.',
          );
          setRegistryLoading(false);
        }
      }
    };

    void loadRegistry();
    return () => {
      cancelled = true;
    };
  }, []);

  const activePack =
    route.kind === 'pack'
      ? registry?.packs.find((p) => p.slug === route.slug)
      : undefined;

  useEffect(() => {
    if (typeof document === 'undefined') return;
    if (route.kind === 'gallery') {
      document.title = 'AgyThemes — Unofficial Antigravity Theme Gallery';
    } else if (route.kind === 'inspect') {
      document.title = 'Inspect & Submit — AgyThemes';
    } else if (route.kind === 'pack') {
      document.title = activePack
        ? `${activePack.displayName} — AgyThemes`
        : 'Theme Pack — AgyThemes';
    } else {
      document.title = 'Not Found — AgyThemes';
    }
  }, [route.kind, activePack]);

  return (
    <div className="agy-page-backdrop flex min-h-screen flex-col bg-canvas text-ink">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-accent-ink focus:shadow-lg"
      >
        Skip to main content
      </a>

      <SiteHeader
        route={route}
        onNavigate={navigate}
        canvasTheme={canvasTheme}
        onToggleCanvasTheme={toggleCanvasTheme}
      />

      <main id="main-content" className="flex-1">
        {route.kind === 'gallery' && (
          <GalleryPage
            registry={registry}
            loading={registryLoading}
            error={registryError}
            locationSearch={locationSearch}
            onOpenInstall={setInstallPack}
            onNavigate={navigate}
          />
        )}

        {route.kind === 'pack' && (
          <PackDetailPage
            pack={activePack}
            slug={route.slug}
            registryLoading={registryLoading}
            onNavigate={navigate}
            onOpenInstall={setInstallPack}
          />
        )}

        {route.kind === 'inspect' && (
          <Suspense
            fallback={
              <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
                <div className="h-96 rounded-2xl border border-line bg-surface" />
              </div>
            }
          >
            <InspectPage onNavigate={navigate} />
          </Suspense>
        )}

        {route.kind === 'not-found' && (
          <section className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
            <div className="rounded-2xl border border-line bg-surface p-8 text-center shadow-[var(--shadow-card)]">
              <p className="font-mono text-[11px] font-medium tracking-widest text-ink-muted uppercase">
                404 · Not Found
              </p>
              <h1 className="mt-2 text-xl font-semibold tracking-tight text-ink">
                Page not found
              </h1>
              <p className="mt-2 text-sm text-ink-muted">
                No route matches{' '}
                <code className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-ink">
                  {route.pathname}
                </code>
                .
              </p>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="mt-6 inline-flex min-h-11 items-center rounded-lg bg-accent px-5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Back to Gallery
              </button>
            </div>
          </section>
        )}
      </main>

      <footer className="border-t border-line bg-surface/60 py-8 text-xs text-ink-muted">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 sm:flex-row sm:items-center sm:px-6">
          <div className="flex items-center gap-3">
            <AgyLogo className="h-6 w-6 shrink-0" />
            <p className="leading-relaxed">
              <strong className="font-semibold text-ink">AgyThemes</strong> ·
              Unofficial open-source community gallery for declarative Google
              Antigravity UI Theme Plugins. Not affiliated with Google.
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-5 font-mono text-[11px]">
            <a
              href="https://github.com/neiljrld/agy-themes/blob/main/SECURITY.md"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center transition-colors hover:text-ink sm:min-h-0"
            >
              Security
            </a>
            <a
              href="https://github.com/neiljrld/agy-themes/blob/main/docs/SUBMISSION_SPEC.md"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center transition-colors hover:text-ink sm:min-h-0"
            >
              Spec
            </a>
            <a
              href="https://github.com/neiljrld/agy-themes"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-11 items-center transition-colors hover:text-ink sm:min-h-0"
            >
              GitHub
            </a>
          </div>
        </div>
      </footer>

      <InstallModal pack={installPack} onClose={() => setInstallPack(null)} />
    </div>
  );
}
