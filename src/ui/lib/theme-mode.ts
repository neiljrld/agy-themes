import { useCallback, useEffect, useState } from 'react';

export type CanvasTheme = 'dark' | 'light';

const STORAGE_KEY = 'agythemes-theme';

function readInitialCanvasTheme(): CanvasTheme {
  if (typeof document === 'undefined') return 'dark';
  return document.documentElement.classList.contains('dark') ? 'dark' : 'light';
}

function applyCanvasThemeToDom(theme: CanvasTheme): void {
  if (typeof document === 'undefined') return;
  const isDark = theme === 'dark';
  document.documentElement.classList.toggle('dark', isDark);
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) {
    meta.setAttribute('content', theme);
  }
}

export function useCanvasTheme(): {
  readonly theme: CanvasTheme;
  readonly toggleTheme: () => void;
} {
  const [theme, setTheme] = useState<CanvasTheme>(readInitialCanvasTheme);

  useEffect(() => {
    applyCanvasThemeToDom(theme);
  }, [theme]);

  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key !== STORAGE_KEY) return;
      const next: CanvasTheme = event.newValue === 'light' ? 'light' : 'dark';
      setTheme(next);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: CanvasTheme = prev === 'dark' ? 'light' : 'dark';
      applyCanvasThemeToDom(next);
      try {
        window.localStorage.setItem(STORAGE_KEY, next);
      } catch {
        // Storage blocked or unavailable; DOM state still updates cleanly.
      }
      return next;
    });
  }, []);

  return { theme, toggleTheme };
}
