interface AgyLogoProps {
  readonly className?: string;
}

/**
 * Minimal frameless AgyThemes glyph: a crisp weightless circle intersected by
 * a warm horizon stroke. Zero boxed container, renders cleanly beside the
 * editorial serif `AgyThemes` wordmark.
 */
export function AgyLogo({ className = 'h-6 w-6' }: AgyLogoProps) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={`agy-logo-float ${className}`}
    >
      <circle
        cx="14"
        cy="12.5"
        r="7.5"
        className="stroke-ink"
        strokeWidth="2"
      />
      <path
        d="M4 21.5C7.8 19.2 20.2 19.2 24 21.5"
        className="stroke-brand"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
    </svg>
  );
}
