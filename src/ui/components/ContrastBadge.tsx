interface ContrastBadgeProps {
  readonly passesAA: boolean;
  readonly minRatio?: number;
}

export function ContrastBadge({ passesAA, minRatio }: ContrastBadgeProps) {
  const ratioText =
    typeof minRatio === 'number' ? ` · ${minRatio.toFixed(1)}:1` : '';

  if (passesAA) {
    return (
      <span
        className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-medium whitespace-nowrap text-ink-muted"
        title="Informational alpha-composited WCAG 2.1 AA contrast check passed"
      >
        <span
          aria-hidden="true"
          className="text-[11px] leading-none text-emerald-700 dark:text-emerald-400"
        >
          ✓
        </span>
        <span>WCAG AA Pass{ratioText}</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 font-mono text-[11px] font-medium whitespace-nowrap text-amber-800 dark:text-amber-300"
      title="Informational contrast notice: one or more color pairs are below WCAG AA thresholds"
    >
      <span aria-hidden="true" className="text-[11px] leading-none">
        ▲
      </span>
      <span>Low Contrast{ratioText}</span>
    </span>
  );
}
