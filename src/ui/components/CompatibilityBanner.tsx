interface CompatibilityBannerProps {
  readonly compact?: boolean;
  readonly inline?: boolean;
}

export function CompatibilityBanner({
  compact = false,
  inline = false,
}: CompatibilityBannerProps) {
  if (inline) {
    return (
      <aside
        aria-label="Antigravity platform compatibility"
        className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-xs text-ink-muted sm:gap-x-2"
      >
        <span>
          <span className="font-medium text-ink">Desktop App</span> full
        </span>
        <span aria-hidden="true" className="hidden text-line-strong sm:inline">
          ·
        </span>
        <span>
          <span className="font-medium text-ink">CLI</span> palettes &amp;
          syntax
        </span>
        <span aria-hidden="true" className="hidden text-line-strong sm:inline">
          ·
        </span>
        <span>Web unsupported</span>
        <span aria-hidden="true" className="hidden text-line-strong sm:inline">
          ·
        </span>
        <span>IDE incompatible</span>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Antigravity platform compatibility"
      className={`text-xs text-ink-muted ${
        compact
          ? 'border-t border-line pt-3'
          : 'mx-auto max-w-6xl border-b border-line px-4 py-2 sm:px-6'
      }`}
    >
      <span className="font-medium text-ink">Desktop App</span> full ·{' '}
      <span className="font-medium text-ink">CLI</span> palettes &amp; syntax ·
      Web unsupported · IDE incompatible
    </aside>
  );
}
