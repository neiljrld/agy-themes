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
        className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-700 dark:text-emerald-300"
        title="Informational alpha-composited WCAG 2.1 AA contrast check passed"
      >
        <span aria-hidden="true">✓</span>
        <span>WCAG AA Pass{ratioText}</span>
      </span>
    );
  }

  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-800 dark:text-amber-300"
      title="Informational contrast notice: one or more color pairs are below WCAG AA thresholds"
    >
      <span aria-hidden="true">⚠</span>
      <span>Low Contrast{ratioText}</span>
    </span>
  );
}
