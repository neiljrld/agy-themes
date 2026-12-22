(() => {
  try {
    const stored = window.localStorage.getItem('agythemes-theme');
    const isLight = stored === 'light';
    document.documentElement.classList.toggle('dark', !isLight);
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      meta.setAttribute('content', isLight ? 'light' : 'dark');
    }
  } catch {
    // Fallback to default dark museum canvas when storage is unavailable
  }
})();
