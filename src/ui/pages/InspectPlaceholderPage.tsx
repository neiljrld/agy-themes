import type { MouseEvent } from 'react';

interface InspectPlaceholderPageProps {
  readonly onNavigate: (to: string) => void;
}

const WORKFLOW_STEPS = [
  {
    step: '01',
    title: 'Inspect Locally',
    description:
      'Drop your theme plugin folder or paste a theme JSONC file. Our pure-TypeScript engine audits schema rules, SVG safety, and WCAG contrast locally with zero network upload.',
  },
  {
    step: '02',
    title: 'Live Antigravity Preview',
    description:
      'Stress-test your Home and Chat wallpapers, chatColumn framing, Prism syntax tokens, and Dark/Light modes before sharing with the community.',
  },
  {
    step: '03',
    title: 'Generate & Submit',
    description:
      'Pick a license, generate a clean submission.json in one click, and open a GitHub PR or no-Git Issue submission.',
  },
] as const;

export function InspectPlaceholderPage({
  onNavigate,
}: InspectPlaceholderPageProps) {
  const handleBack = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate('/');
  };

  return (
    <section className="mx-auto max-w-4xl px-4 py-12 sm:px-6 sm:py-16">
      <div className="rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)] sm:p-10">
        <p className="font-mono text-[11px] font-medium tracking-[0.14em] text-brand uppercase">
          Local Client-Side Validator · Creator Workflow
        </p>
        <h1 className="mt-2.5 text-2xl font-bold tracking-tight text-ink sm:text-3xl">
          Inspect &amp; Submit a Theme Pack
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-ink-muted">
          This workspace lets theme creators verify their declarative Google
          Antigravity plugin packs directly in the browser before submitting
          them to the unofficial community gallery.
        </p>

        {/* Clear 3-step explanation of what Inspect & Submit does */}
        <ol className="mt-7 grid gap-4 sm:grid-cols-3">
          {WORKFLOW_STEPS.map((item) => (
            <li
              key={item.step}
              className="rounded-xl border border-line bg-canvas p-4"
            >
              <p className="font-mono text-[11px] font-semibold tracking-widest text-ink-muted">
                {item.step}
              </p>
              <h2 className="mt-2 text-sm font-semibold text-ink">
                {item.title}
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-ink-muted">
                {item.description}
              </p>
            </li>
          ))}
        </ol>

        <div className="mt-7 rounded-xl border border-line bg-surface-raised/60 p-4 text-xs leading-relaxed text-ink-muted">
          <strong className="font-semibold text-ink">
            Browser Dropzone Coming in Next Build Slice:
          </strong>{' '}
          Interactive folder drop-to-preview and 1-click{' '}
          <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink">
            submission.json
          </code>{' '}
          export are landing next. Right now, you can validate packs locally via{' '}
          <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink">
            npm run validate:packs
          </code>{' '}
          or{' '}
          <code className="rounded bg-canvas px-1.5 py-0.5 font-mono text-[11px] text-ink">
            agy plugin validate &lt;path&gt; --strict
          </code>
          .
        </div>

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <a
            href="/"
            onClick={handleBack}
            className="inline-flex min-h-11 items-center rounded-xl bg-accent px-5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Back to Gallery
          </a>
          <a
            href="https://github.com/neiljrld/agy-themes/blob/main/docs/SUBMISSION_SPEC.md"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-11 items-center rounded-xl border border-line bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            Read Submission Spec
          </a>
        </div>
      </div>
    </section>
  );
}
