import { useEffect, useState } from 'react';
import { isValidPackSlug } from '../core/paths';

export type AppRoute =
  | { readonly kind: 'gallery' }
  | { readonly kind: 'pack'; readonly slug: string }
  | { readonly kind: 'inspect' }
  | { readonly kind: 'not-found'; readonly pathname: string };

export function parseRoute(rawPathname: string): AppRoute {
  const withoutQuery = rawPathname.split(/[?#]/, 1)[0] ?? '/';
  const normalized =
    withoutQuery.length > 1 && withoutQuery.endsWith('/')
      ? withoutQuery.slice(0, -1)
      : withoutQuery || '/';

  if (normalized === '/' || normalized === '/index.html') {
    return { kind: 'gallery' };
  }

  if (normalized === '/inspect') {
    return { kind: 'inspect' };
  }

  if (normalized.startsWith('/pack/')) {
    const rest = normalized.slice('/pack/'.length);
    if (!rest.includes('/')) {
      try {
        const decoded = decodeURIComponent(rest);
        if (isValidPackSlug(decoded)) {
          return { kind: 'pack', slug: decoded };
        }
      } catch {
        return { kind: 'not-found', pathname: normalized };
      }
    }
  }

  return { kind: 'not-found', pathname: normalized };
}

type RouteListener = () => void;
const listeners = new Set<RouteListener>();

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

export function navigate(to: string, options?: { replace?: boolean }): void {
  if (typeof window === 'undefined') return;
  const current = `${window.location.pathname}${window.location.search}`;
  if (current === to) return;

  if (options?.replace) {
    window.history.replaceState({}, '', to);
  } else {
    window.history.pushState({}, '', to);
  }
  window.scrollTo({ top: 0, behavior: 'instant' });
  notifyListeners();
}

export function useRoute(): {
  readonly route: AppRoute;
  readonly search: string;
  readonly navigate: typeof navigate;
} {
  const [location, setLocation] = useState<{
    readonly pathname: string;
    readonly search: string;
  }>(() =>
    typeof window !== 'undefined'
      ? { pathname: window.location.pathname, search: window.location.search }
      : { pathname: '/', search: '' },
  );

  useEffect(() => {
    const sync = () =>
      setLocation({
        pathname: window.location.pathname,
        search: window.location.search,
      });
    listeners.add(sync);
    window.addEventListener('popstate', sync);
    return () => {
      listeners.delete(sync);
      window.removeEventListener('popstate', sync);
    };
  }, []);

  return {
    route: parseRoute(location.pathname),
    search: location.search,
    navigate,
  };
}
