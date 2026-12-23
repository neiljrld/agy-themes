import {
  CORE_SEED_KEYS,
  EXTRA_SEED_KEYS,
  SYNTAX_TOKEN_KEYS,
} from '../../core/spec';
import { ContrastBadge } from '../components/ContrastBadge';
import type { PreviewThemeData } from './types';

interface ContrastInspectorProps {
  readonly theme: PreviewThemeData;
  readonly collapsibleReport?: boolean;
}

function ContrastRatioTable({ theme }: { readonly theme: PreviewThemeData }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-left text-xs">
        <thead>
          <tr className="border-b border-line text-[11px] text-ink-muted">
            <th className="py-1.5 pr-2 font-medium">Pair</th>
            <th className="py-1.5 pr-2 font-medium">Ratio</th>
            <th className="py-1.5 font-medium">Status</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {theme.contrast.checks.map((check) => (
            <tr key={check.id}>
              <td className="py-1.5 pr-2">
                <div className="flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="inline-block h-3.5 w-3.5 shrink-0 rounded-sm border border-line"
                    style={{
                      background: `linear-gradient(135deg, ${check.foregroundHex} 50%, ${check.backgroundHex} 50%)`,
                    }}
                  />
                  <span className="font-mono text-[11px] text-ink">
                    {check.foregroundToken} / {check.backgroundToken}
                  </span>
                </div>
              </td>
              <td className="py-1.5 pr-2 font-mono text-[11px] text-ink">
                {check.ratio.toFixed(2)}:1
              </td>
              <td className="py-1.5 text-[11px]">
                {check.passed ? (
                  <span className="font-medium text-emerald-700 dark:text-emerald-300">
                    ✓ Pass (&ge;{check.threshold.toFixed(1)})
                  </span>
                ) : (
                  <span className="font-medium text-amber-800 dark:text-amber-300">
                    ⚠ Low (&lt;{check.threshold.toFixed(1)})
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function TokenSwatchesPanel({ theme }: { readonly theme: PreviewThemeData }) {
  const allSeedKeys = [...CORE_SEED_KEYS, ...EXTRA_SEED_KEYS];

  return (
    <div className="space-y-4 rounded-xl border border-line bg-surface p-4">
      <div>
        <h3 className="text-sm font-semibold text-ink">
          Theme Seeds ({Object.keys(theme.seeds).length} / {allSeedKeys.length})
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
          {allSeedKeys.map((key) => {
            const hex = theme.seeds[key];
            return (
              <div
                key={key}
                className="flex items-center gap-2 rounded-md border border-line bg-surface-raised/60 px-2 py-1.5"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-sm border border-line"
                  style={{
                    backgroundColor: hex ?? 'transparent',
                  }}
                />
                <div className="min-w-0">
                  <p className="truncate font-mono text-[10.5px] font-medium text-ink">
                    {key}
                  </p>
                  <p className="truncate font-mono text-[10px] text-ink-muted">
                    {hex ?? 'default'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-ink">
          Prism Syntax Tokens ({Object.keys(theme.syntax).length} /{' '}
          {SYNTAX_TOKEN_KEYS.length})
        </h3>
        <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:grid-cols-3 lg:grid-cols-4">
          {SYNTAX_TOKEN_KEYS.map((key) => {
            const hex = theme.syntax[key];
            return (
              <div
                key={key}
                className="flex items-center gap-2 rounded-md border border-line bg-surface-raised/60 px-2 py-1.5"
              >
                <span
                  aria-hidden="true"
                  className="h-4 w-4 shrink-0 rounded-sm border border-line"
                  style={{
                    backgroundColor: hex ?? 'transparent',
                  }}
                />
                <div className="min-w-0">
                  <p className="truncate font-mono text-[10.5px] font-medium text-ink">
                    {key}
                  </p>
                  <p className="truncate font-mono text-[10px] text-ink-muted">
                    {hex ?? 'inherited'}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

export function ContrastInspector({
  theme,
  collapsibleReport = false,
}: ContrastInspectorProps) {
  if (collapsibleReport) {
    return (
      <section
        aria-label="Theme tokens and contrast inspector"
        className="space-y-4"
      >
        {/* Visible Theme Seeds & Prism Syntax Swatches */}
        <TokenSwatchesPanel theme={theme} />

        {/* Compact Clickable Contrast Report Disclosure */}
        <details className="agy-faq-item rounded-xl border border-line bg-surface">
          <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand">
            <span className="flex items-center gap-2">
              <span
                aria-hidden="true"
                className="agy-faq-chevron inline-block text-ink-muted"
              >
                ▾
              </span>
              <span>Contrast Inspector</span>
              <span className="hidden font-normal text-ink-muted sm:inline">
                — Alpha-composited WCAG 2.1 ratios
              </span>
            </span>
            <ContrastBadge
              passesAA={theme.contrast.passesAA}
              minRatio={theme.contrast.minRatio}
            />
          </summary>
          <div className="border-t border-line p-4">
            <ContrastRatioTable theme={theme} />
          </div>
        </details>
      </section>
    );
  }

  return (
    <section
      aria-label="Contrast and token inspector"
      className="grid grid-cols-1 gap-5 lg:grid-cols-12"
    >
      {/* WCAG AA Contrast Report */}
      <div className="rounded-xl border border-line bg-surface p-4 lg:col-span-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-ink">
              Contrast Inspector
            </h3>
            <p className="text-xs text-ink-muted">
              Alpha-composited WCAG 2.1 ratios (informational only)
            </p>
          </div>
          <ContrastBadge
            passesAA={theme.contrast.passesAA}
            minRatio={theme.contrast.minRatio}
          />
        </div>

        <div className="mt-3">
          <ContrastRatioTable theme={theme} />
        </div>
      </div>

      {/* Seeds & Prism Syntax Swatches */}
      <div className="lg:col-span-7">
        <TokenSwatchesPanel theme={theme} />
      </div>
    </section>
  );
}
