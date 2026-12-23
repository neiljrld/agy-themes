import { useEffect, useId, useMemo, useRef, useState } from 'react';
import type { RegistryPack } from '../../core/registry';
import { SIZE_LIMITS } from '../../core/spec';
import { buildInstallCommands } from '../lib/install-commands';
import { buildStaticPackZip } from '../lib/static-zip';
import { CompatibilityBanner } from './CompatibilityBanner';

interface InstallModalProps {
  readonly pack: RegistryPack | null;
  readonly onClose: () => void;
}

export function InstallModal({ pack, onClose }: InstallModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const psTabRef = useRef<HTMLButtonElement>(null);
  const posixTabRef = useRef<HTMLButtonElement>(null);
  const [osTab, setOsTab] = useState<'powershell' | 'posix'>('powershell');
  const [staticMode, setStaticMode] = useState(false);
  const [buildingStatic, setBuildingStatic] = useState(false);
  const [staticStatus, setStaticStatus] = useState<string | null>(null);
  const [staticError, setStaticError] = useState<string | null>(null);
  const [activeSlug, setActiveSlug] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  if (pack && pack.slug !== activeSlug) {
    setActiveSlug(pack.slug);
    setStaticMode(false);
    setBuildingStatic(false);
    setStaticStatus(null);
    setStaticError(null);
    setCopiedKey(null);
  }

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (pack && !dialog.open) {
      dialog.showModal();
    } else if (!pack && dialog.open) {
      dialog.close();
    }
  }, [pack]);

  // Fallback light-dismiss for browsers without native `closedby="any"` (Modern Web Guidance)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    let pressedOutside = false;
    const onPointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onPointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
      pressedOutside = false;
    };

    dialog.addEventListener('pointerdown', onPointerDown);
    dialog.addEventListener('pointerup', onPointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', onPointerDown);
      dialog.removeEventListener('pointerup', onPointerUp);
    };
  }, []);

  const commands = useMemo(() => {
    if (!pack) return null;
    const origin =
      typeof window !== 'undefined'
        ? window.location.origin
        : 'https://agy-themes.pages.dev';
    return buildInstallCommands(pack.slug, origin);
  }, [pack]);

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 1800);
    } catch {
      setCopiedKey('failed');
    }
  };

  const handleStaticZipDownload = async () => {
    if (!pack || buildingStatic) return;
    setBuildingStatic(true);
    setStaticError(null);
    setStaticStatus(null);

    try {
      const response = await fetch(pack.downloadUrl);
      if (!response.ok) {
        throw new Error(`Download failed (HTTP ${response.status}).`);
      }
      const buffer = await response.arrayBuffer();
      if (buffer.byteLength > SIZE_LIMITS.MAX_ZIP_BYTES) {
        throw new Error('Archive exceeds 25 MiB limit.');
      }

      const built = buildStaticPackZip(new Uint8Array(buffer));
      const copy = new Uint8Array(built.zipBytes.byteLength);
      copy.set(built.zipBytes);
      const blob = new Blob([copy], { type: 'application/zip' });
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = `${pack.slug}-static.zip`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);

      setStaticStatus(
        `${pack.slug}-static.zip ready (${built.strippedSvgCount} SVG${built.strippedSvgCount === 1 ? '' : 's'} frozen).`,
      );
    } catch (err) {
      setStaticError(
        err instanceof Error ? err.message : 'Failed to build static archive.',
      );
    } finally {
      setBuildingStatic(false);
    }
  };

  const hasAnimatedSvgs = Boolean(
    pack?.themes.some((theme) =>
      Object.values(theme.wallpapers).some(
        (slot) => slot && slot.kind === 'svg' && slot.animated,
      ),
    ),
  );

  const activeCommand = commands
    ? osTab === 'powershell'
      ? commands.powerShell
      : commands.posix
    : '';

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = '';
        }
        onClose();
      }}
      className="m-auto w-[min(94vw,36rem)] max-h-[90vh] overflow-y-auto rounded-2xl border border-line-strong/80 bg-surface p-0 text-ink shadow-2xl"
    >
      {pack && commands && (
        <div className="space-y-4 p-5 sm:p-6">
          {/* Header */}
          <div className="flex items-start justify-between gap-4 border-b border-line pb-3.5">
            <div className="min-w-0">
              <h1
                id={titleId}
                className="truncate text-xl font-semibold tracking-tight text-ink sm:text-2xl"
              >
                Install {pack.displayName}
              </h1>
              <p className="mt-0.5 text-xs text-ink-muted">
                Choose <strong className="font-medium text-ink">either</strong>{' '}
                Option A or Option B below — {pack.themes.length}{' '}
                {pack.themes.length === 1 ? 'variant' : 'variants'} ·{' '}
                {pack.license}
              </p>
            </div>

            <form method="dialog" className="shrink-0">
              <button
                type="submit"
                aria-label="Close install dialog"
                className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg border border-line bg-surface-raised text-sm text-ink-muted transition-colors hover:border-line-strong hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-9 sm:w-9 sm:min-h-0 sm:min-w-0"
              >
                ✕
              </button>
            </form>
          </div>

          {/* Option A: Manual .zip Download + Post-Download Steps */}
          <div className="space-y-3 rounded-xl border border-line bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="font-mono text-[10.5px] font-semibold tracking-wider text-brand uppercase">
                  Option A · Manual
                </p>
                <p className="text-sm font-semibold text-ink">
                  Download .zip file
                </p>
              </div>

              {staticMode && hasAnimatedSvgs ? (
                <button
                  type="button"
                  disabled={buildingStatic}
                  onClick={handleStaticZipDownload}
                  className="agy-press inline-flex min-h-11 shrink-0 cursor-pointer items-center justify-center rounded-lg bg-accent px-4 text-xs font-semibold whitespace-nowrap text-accent-ink hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-10 sm:min-h-0"
                >
                  {buildingStatic ? 'Building...' : 'Static .zip'}
                </button>
              ) : (
                <a
                  href={pack.downloadUrl}
                  download={`${pack.slug}.zip`}
                  className="agy-press inline-flex min-h-11 shrink-0 items-center justify-center rounded-lg bg-accent px-4 text-xs font-semibold whitespace-nowrap text-accent-ink hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:h-10 sm:min-h-0"
                >
                  Download .zip
                </a>
              )}
            </div>

            <ol className="space-y-1 border-t border-line pt-2.5 text-xs leading-relaxed text-ink-muted list-decimal list-inside">
              <li>
                Unzip the folder into{' '}
                <code className="rounded bg-surface-raised px-1 py-0.5 font-mono text-[11px] text-ink">
                  ~/.gemini/config/plugins/{pack.slug}
                </code>
              </li>
              <li>
                Open Antigravity Desktop →{' '}
                <strong className="font-medium text-ink">
                  Customizations / Plugins → Themes → {pack.displayName} → Apply
                </strong>
              </li>
            </ol>

            {hasAnimatedSvgs && (
              <label className="flex cursor-pointer items-center gap-2.5 border-t border-line pt-2.5 text-xs text-ink-muted">
                <input
                  type="checkbox"
                  checked={staticMode}
                  onChange={(e) => {
                    setStaticMode(e.target.checked);
                    setStaticError(null);
                    setStaticStatus(null);
                  }}
                  className="h-4 w-4 shrink-0 accent-brand"
                />
                <span>
                  <strong className="font-medium text-ink">Static mode</strong>{' '}
                  — pause SVG animations locally before saving
                </span>
              </label>
            )}

            {staticStatus && (
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                ✓ {staticStatus}
              </p>
            )}
            {staticError && (
              <p
                role="alert"
                className="text-xs font-medium text-rose-700 dark:text-rose-300"
              >
                ✕ {staticError}
              </p>
            )}
          </div>

          {/* Option B: 1-Line Terminal Install + What Happens After */}
          <div className="space-y-2.5 rounded-xl border border-line bg-canvas p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="font-mono text-[10.5px] font-semibold tracking-wider text-brand uppercase">
                  Option B · Fastest
                </p>
                <p className="text-sm font-semibold text-ink">
                  {staticMode && hasAnimatedSvgs
                    ? 'Install original animated pack via terminal'
                    : 'Install via terminal (1 command)'}
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Operating system command"
                onKeyDown={(e) => {
                  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
                    e.preventDefault();
                    const next =
                      osTab === 'powershell' ? 'posix' : 'powershell';
                    setOsTab(next);
                    if (next === 'powershell') {
                      psTabRef.current?.focus();
                    } else {
                      posixTabRef.current?.focus();
                    }
                  }
                }}
                className="inline-flex min-h-11 items-center rounded-lg border border-line bg-surface p-0.5 sm:h-8 sm:min-h-0"
              >
                <button
                  ref={psTabRef}
                  type="button"
                  role="tab"
                  aria-selected={osTab === 'powershell'}
                  onClick={() => setOsTab('powershell')}
                  className={`inline-flex min-h-11 cursor-pointer items-center rounded-md px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-full sm:min-h-0 ${
                    osTab === 'powershell'
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  PowerShell
                </button>
                <button
                  ref={posixTabRef}
                  type="button"
                  role="tab"
                  aria-selected={osTab === 'posix'}
                  onClick={() => setOsTab('posix')}
                  className={`inline-flex min-h-11 cursor-pointer items-center rounded-md px-2.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-full sm:min-h-0 ${
                    osTab === 'posix'
                      ? 'bg-accent text-accent-ink'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  macOS / Linux
                </button>
              </div>
            </div>

            <div className="rounded-lg border border-line bg-surface p-3">
              <pre className="overflow-x-auto font-mono text-[11px] leading-relaxed text-ink">
                <code>{activeCommand}</code>
              </pre>
              <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
                <span className="truncate font-mono text-[10.5px] text-ink-muted">
                  CLI: {commands.agyCliNote}
                </span>
                <button
                  type="button"
                  onClick={() => copyText(osTab, activeCommand)}
                  className="agy-press inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-md border border-line bg-canvas px-3 text-[11px] font-medium whitespace-nowrap text-ink hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:h-8 sm:min-h-0"
                >
                  {copiedKey === osTab
                    ? '✓ Copied'
                    : copiedKey === 'failed'
                      ? 'Failed'
                      : 'Copy'}
                </button>
              </div>
            </div>

            <p className="text-xs leading-relaxed text-ink-muted">
              <strong className="font-medium text-ink">
                What happens after:
              </strong>{' '}
              Downloads the verified archive, extracts it straight into your
              plugins folder, and deletes the temporary zip. Open{' '}
              <em>Themes</em> in Antigravity Desktop to apply.
            </p>
          </div>

          {/* Revert Instruction */}
          <p className="text-xs text-ink-muted">
            <strong className="font-medium text-ink">Revert anytime:</strong>{' '}
            Settings → Appearance → Preset → Default (or disable in
            Customizations / Plugins).
          </p>

          {/* Minimal Compatibility Line (zero boxy pill clutter) */}
          <CompatibilityBanner compact />
        </div>
      )}
    </dialog>
  );
}
