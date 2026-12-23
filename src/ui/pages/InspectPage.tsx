import {
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import type { SupportedSpdxId } from '../../core/licenses';
import { SIZE_LIMITS } from '../../core/spec';
import { DropdownSelect } from '../components/DropdownSelect';
import {
  collectFromDataTransfer,
  collectFromFileList,
  inspectPastedThemeJsonc,
  type LocalPackInspection,
  MAX_PASTE_BYTES,
  SAMPLE_BROKEN_THEME_JSONC,
  SAMPLE_VALID_THEME_JSONC,
} from '../lib/local-pack-loader';
import {
  downloadSubmissionJson,
  getLicenseDetail,
  LICENSE_DROPDOWN_OPTIONS,
  sanitizeTag,
  sanitizeTags,
  serializeSubmissionJson,
} from '../lib/submission-generator';
import { ContrastInspector } from '../preview/ContrastInspector';
import { ThemePreviewer } from '../preview/ThemePreviewer';

interface InspectPageProps {
  readonly onNavigate: (to: string) => void;
}

type InspectMode = 'folder' | 'paste';

const ISSUE_FORM_URL =
  'https://github.com/neiljrld/agy-themes/issues/new?template=submit-theme-zip.yml';

const PR_STEPS = [
  {
    step: '01',
    title: 'Check Locally (Optional Draft)',
    body: 'Drop your plugin folder above to catch schema, SVG, or reserved-name errors — or paste one theme JSONC just to test its colors. Nothing is uploaded.',
  },
  {
    step: '02',
    title: 'Add submission.json',
    body: 'Download submission.json and place it beside plugin.json in your pack folder. It holds gallery metadata and is stripped automatically before zipping.',
  },
  {
    step: '03',
    title: 'Send One Way: PR or .zip',
    body: 'Open a Pull Request touching only packs/<your-slug>/ — or skip Git completely and attach your zipped pack via the Issue Form below.',
  },
] as const;

const FAQ_ITEMS = [
  {
    question:
      'Do I have to drop a folder, generate submission.json, AND open a PR?',
    answer:
      'Dropping your folder is just a local pre-flight check so CI does not bounce your submission over a typo, unsafe SVG, or reserved name. Download submission.json once and put it beside plugin.json, then pick ONE way to submit: a GitHub PR or the no-Git .zip Issue Form.',
  },
  {
    question:
      'What is the difference between Drop Plugin Folder and Paste Theme JSONC?',
    answer:
      'Drop Plugin Folder audits an entire pack (plugin.json, themes/*.json, assets/*, file limits, and SVG safety). Paste Theme JSONC is a quick scratchpad for testing a single theme file and seeing its live Home/Chat preview without creating a folder yet. Neither tab uploads or submits anything.',
  },
  {
    question: 'Why is submission.json separate from plugin.json?',
    answer:
      'Official Antigravity plugin.json only allows official manifest keys — extra custom fields are rejected by strict validation. AgyThemes keeps gallery metadata (SPDX license, tags, tested version) in submission.json and strips it automatically before building public .zip downloads.',
  },
  {
    question: 'What are the exact pack rules and limits?',
    answer:
      'Use lowercase kebab-case pack slugs (<= 20 MiB total). Allowed files: plugin.json, submission.json, themes/*.json (1–32 files, <= 64 KiB each), assets/*.{svg,webp,png,jpg,jpeg} (SVG <= 512 KiB, rasters <= 4 MiB, no .gif), and optional README.md or LICENSE. Zero hooks.json, mcp_config.json, skills/, agents/, rules/, symlinks, or scripts. Core seeds (background, foreground, primary, primaryForeground, codeForeground) must be opaque #rgb or #rrggbb hex, and the 17 built-in Antigravity labels (such as Tokyo Night or Dracula) are reserved.',
  },
  {
    question:
      'When someone clicks Download .zip, does it auto-install into Antigravity?',
    answer:
      'No. A static website cannot write directly into your computer’s config folder. Downloading saves a normal .zip file to your Downloads folder. Extract it into ~/.gemini/config/plugins/<slug>/ (or copy the quoted extract command inside the Install dialog), then activate it under Customizations / Plugins → Themes → Apply.',
  },
  {
    question: 'Can I submit a theme without using Git or Pull Requests?',
    answer:
      'Yes. Optionally validate your pack here first and remove .git/, node_modules/, .DS_Store, Thumbs.db, and desktop.ini. Zip it (either flat root or one <slug>/ folder works, <= 20 MiB) — including submission.json speeds up review, or fill in the license/tags fields on the Submit .zip (No Git) GitHub Issue Form. Maintainers inspect it safely in memory and publish it with full creator attribution (typical review: 24–48 hours).',
  },
] as const;

const byteEncoder = new TextEncoder();

function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
  }
  if (bytes >= 1024) {
    return `${(bytes / 1024).toFixed(1)} KiB`;
  }
  return `${bytes} B`;
}

export function InspectPage({ onNavigate }: InspectPageProps) {
  const [mode, setMode] = useState<InspectMode>('folder');
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [pasteText, setPasteText] = useState('');
  const [inspection, setInspection] = useState<LocalPackInspection | null>(
    null,
  );
  const [activeThemeId, setActiveThemeId] = useState('');

  // Submission generator state
  const [license, setLicense] = useState<SupportedSpdxId>('MIT');
  const [tags, setTags] = useState<string[]>(['dark', 'custom']);
  const [tagDraft, setTagDraft] = useState('');
  const [desktopAppVersion, setDesktopAppVersion] = useState('');
  const [cliCompatible, setCliCompatible] = useState(true);
  const [copiedState, setCopiedState] = useState<'idle' | 'copied' | 'error'>(
    'idle',
  );
  const [downloadedOnce, setDownloadedOnce] = useState(false);

  const folderInputRef = useRef<HTMLInputElement>(null);
  const folderTabRef = useRef<HTMLButtonElement>(null);
  const pasteTabRef = useRef<HTMLButtonElement>(null);
  const pasteTextareaId = useId();
  const pasteHintId = useId();
  const tagInputId = useId();
  const desktopVersionId = useId();
  const folderTabId = useId();
  const pasteTabId = useId();
  const faqHeadingId = useId();

  // Apply non-standard directory picker attributes cleanly without `as any`
  useEffect(() => {
    const input = folderInputRef.current;
    if (!input) return;
    input.setAttribute('webkitdirectory', '');
    input.setAttribute('directory', '');
  }, []);

  const applyInspection = (next: LocalPackInspection) => {
    setInspection(next);
    setActiveThemeId(next.themes[0]?.id ?? '');
    setDownloadedOnce(false);
    setCopiedState('idle');

    const existing = next.validation.summary.submission;
    if (existing && next.sourceKind === 'folder') {
      setLicense(existing.license);
      setTags(sanitizeTags(existing.tags));
      setDesktopAppVersion(existing.testedOn?.desktopAppVersion ?? '');
      setCliCompatible(existing.testedOn?.cliCompatible ?? true);
    } else if (next.themes.length > 0) {
      const hasDark = next.themes.some((t) => t.mode === 'dark');
      const hasLight = next.themes.some((t) => t.mode === 'light');
      const derivedTags =
        hasDark && hasLight
          ? ['paired', 'dark', 'light']
          : hasLight
            ? ['light', 'custom']
            : ['dark', 'custom'];
      setTags(derivedTags);
    }
  };

  const handleBack = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0) {
      return;
    }
    e.preventDefault();
    onNavigate('/');
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next: InspectMode = mode === 'folder' ? 'paste' : 'folder';
      setMode(next);
      if (next === 'folder') {
        folderTabRef.current?.focus();
      } else {
        pasteTabRef.current?.focus();
      }
    }
  };

  const handleDragOver = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isDragging) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
    setIsDragging(false);
  };

  const handleDrop = async (e: DragEvent<HTMLElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    setIsProcessing(true);
    try {
      const next = await collectFromDataTransfer(e.dataTransfer);
      applyInspection(next);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFolderPick = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setIsProcessing(true);
    try {
      const next = await collectFromFileList(files);
      applyInspection(next);
    } finally {
      setIsProcessing(false);
      if (folderInputRef.current) {
        folderInputRef.current.value = '';
      }
    }
  };

  const handleValidatePaste = (textOverride?: string) => {
    const target = textOverride ?? pasteText;
    const next = inspectPastedThemeJsonc(target);
    applyInspection(next);
  };

  const handleLoadSample = (sample: string) => {
    setPasteText(sample);
    handleValidatePaste(sample);
  };

  const pasteBytes = useMemo(
    () => byteEncoder.encode(pasteText).byteLength,
    [pasteText],
  );
  const pasteOverLimit = pasteBytes > MAX_PASTE_BYTES;

  const activeTheme = useMemo(() => {
    if (!inspection || inspection.themes.length === 0) return undefined;
    return (
      inspection.themes.find((t) => t.id === activeThemeId) ??
      inspection.themes[0]
    );
  }, [inspection, activeThemeId]);

  const licenseInfo = getLicenseDetail(license);

  const generatedJson = useMemo(
    () =>
      serializeSubmissionJson({
        license,
        tags,
        desktopAppVersion,
        cliCompatible,
      }),
    [license, tags, desktopAppVersion, cliCompatible],
  );

  const commitTagsFromDraft = (raw: string) => {
    const parts = raw
      .split(',')
      .map((chunk) => sanitizeTag(chunk))
      .filter((chunk) => chunk.length > 0);
    if (parts.length === 0) {
      setTagDraft('');
      return;
    }
    setTags((prev) => sanitizeTags([...prev, ...parts]));
    setTagDraft('');
    setDownloadedOnce(false);
  };

  const removeTag = (target: string) => {
    setTags((prev) => prev.filter((item) => item !== target));
    setDownloadedOnce(false);
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(generatedJson);
      setCopiedState('copied');
      window.setTimeout(() => setCopiedState('idle'), 2000);
    } catch {
      setCopiedState('error');
    }
  };

  const handleDownloadJson = () => {
    downloadSubmissionJson(generatedJson);
    setDownloadedOnce(true);
  };

  const blockingCount = inspection?.allErrors.length ?? 0;
  const warningCount = inspection?.validation.warnings.length ?? 0;
  const missingSubmissionOnly =
    inspection !== null &&
    inspection.allErrors.length === 1 &&
    inspection.allErrors[0]?.code === 'MISSING_SUBMISSION_MANIFEST';

  return (
    <div className="mx-auto max-w-6xl space-y-8 px-4 pt-6 pb-20 sm:px-6">
      {/* Editorial Header */}
      <header className="agy-enter space-y-3 border-b border-line pb-6">
        <a
          href="/"
          onClick={handleBack}
          className="inline-flex min-h-11 items-center gap-1.5 text-xs font-medium text-ink-muted transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-9"
        >
          <span aria-hidden="true">←</span>
          <span>All Theme Packs</span>
        </a>

        <div className="max-w-3xl space-y-2">
          <h1 className="text-3xl font-bold tracking-[-0.03em] text-balance text-ink sm:text-4xl lg:text-[2.65rem] lg:leading-[1.08]">
            Inspect &amp; Submit a Theme Pack
          </h1>
          <p className="text-sm leading-relaxed text-pretty text-ink-muted sm:text-[15px]">
            Check locally, export{' '}
            <code className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-ink">
              submission.json
            </code>
            , then submit via PR or a no-Git{' '}
            <code className="rounded bg-surface-raised px-1.5 py-0.5 font-mono text-xs text-ink">
              .zip
            </code>
            . Everything runs in your browser — files never leave your device.
          </p>
        </div>
      </header>

      {/* Mode Tabs + Intake Workspace */}
      <section className="agy-enter-delay-1 space-y-5">
        <div
          role="tablist"
          aria-label="Inspection input mode"
          onKeyDown={handleTabKeyDown}
          className="flex items-center gap-6 overflow-x-auto border-b border-line"
        >
          <button
            ref={folderTabRef}
            id={folderTabId}
            type="button"
            role="tab"
            aria-selected={mode === 'folder'}
            tabIndex={mode === 'folder' ? 0 : -1}
            onClick={() => setMode('folder')}
            className={`relative inline-flex min-h-11 shrink-0 cursor-pointer items-center text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${
              mode === 'folder'
                ? 'font-semibold text-ink'
                : 'font-medium text-ink-muted hover:text-ink'
            }`}
          >
            Drop Plugin Folder
            {mode === 'folder' && (
              <span
                aria-hidden="true"
                className="agy-underline-in absolute inset-x-0 bottom-0 border-b-2 border-brand"
              />
            )}
          </button>

          <button
            ref={pasteTabRef}
            id={pasteTabId}
            type="button"
            role="tab"
            aria-selected={mode === 'paste'}
            tabIndex={mode === 'paste' ? 0 : -1}
            onClick={() => setMode('paste')}
            className={`relative inline-flex min-h-11 shrink-0 cursor-pointer items-center text-[13px] whitespace-nowrap transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand ${
              mode === 'paste'
                ? 'font-semibold text-ink'
                : 'font-medium text-ink-muted hover:text-ink'
            }`}
          >
            Paste Theme JSONC
            {mode === 'paste' && (
              <span
                aria-hidden="true"
                className="agy-underline-in absolute inset-x-0 bottom-0 border-b-2 border-brand"
              />
            )}
          </button>
        </div>

        {/* Folder Drop Panel */}
        <div
          role="tabpanel"
          aria-labelledby={folderTabId}
          hidden={mode !== 'folder'}
        >
          <section
            aria-label="Theme plugin folder drop zone"
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={(e) => {
              void handleDrop(e);
            }}
            className={`rounded-2xl border border-dashed p-6 text-center transition-all duration-200 sm:p-10 ${
              isDragging
                ? 'scale-[1.01] border-brand bg-brand-soft/60'
                : 'border-line-strong/80 bg-surface'
            }`}
          >
            <input
              ref={folderInputRef}
              type="file"
              multiple
              onChange={(e) => {
                void handleFolderPick(e.target.files);
              }}
              className="sr-only"
              aria-label="Choose local theme plugin folder"
            />

            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-line bg-surface-raised text-brand">
              <svg
                className="h-5 w-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.75"
                aria-hidden="true"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 7.5A2.5 2.5 0 0 1 5.5 5H9l2 2h7.5A2.5 2.5 0 0 1 21 9.5v7A2.5 2.5 0 0 1 18.5 19h-13A2.5 2.5 0 0 1 3 16.5v-9Z"
                />
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M12 10.5v5m0-5-2 2m2-2 2 2"
                />
              </svg>
            </div>

            <h2 className="mt-4 text-base font-semibold text-ink">
              {isProcessing
                ? 'Auditing pack files locally...'
                : isDragging
                  ? 'Release to inspect your folder'
                  : 'Drop your local plugin folder here'}
            </h2>
            <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-ink-muted">
              Accepts <code className="font-mono text-ink">plugin.json</code>,{' '}
              <code className="font-mono text-ink">themes/*.json</code>,{' '}
              <code className="font-mono text-ink">assets/*</code>, and optional{' '}
              <code className="font-mono text-ink">submission.json</code> /{' '}
              <code className="font-mono text-ink">README.md</code> /{' '}
              <code className="font-mono text-ink">LICENSE</code>. Bounded to
              128 files and 20 MiB total.
            </p>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                disabled={isProcessing}
                onClick={() => folderInputRef.current?.click()}
                className="agy-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-accent px-5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Choose Folder
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('paste');
                  handleLoadSample(SAMPLE_VALID_THEME_JSONC);
                }}
                className="agy-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-canvas px-4 text-xs font-medium text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
              >
                Try Sample Theme
              </button>
            </div>

            <p className="mt-4 text-[11px] leading-relaxed text-ink-muted">
              Browser note: local File APIs cannot inspect OS symlink metadata (
              <code className="font-mono">lstat</code>), so PR CI enforces
              zero-symlink rejection on GitHub.
            </p>
          </section>
        </div>

        {/* JSONC Paste Panel */}
        <div
          role="tabpanel"
          aria-labelledby={pasteTabId}
          hidden={mode !== 'paste'}
        >
          <div className="space-y-4 rounded-2xl border border-line bg-surface p-4 sm:p-6">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <label
                  htmlFor={pasteTextareaId}
                  className="block text-sm font-semibold text-ink"
                >
                  Paste a single{' '}
                  <code className="font-mono">themes/*.json</code> file
                </label>
                <p id={pasteHintId} className="mt-1 text-xs text-ink-muted">
                  Comments and trailing commas are allowed. Wrapped in an
                  in-memory virtual pack for instant diagnostics &amp; live
                  preview.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleLoadSample(SAMPLE_VALID_THEME_JSONC)}
                  className="agy-press inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-9"
                >
                  Load valid sample
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadSample(SAMPLE_BROKEN_THEME_JSONC)}
                  className="agy-press inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-line bg-canvas px-3 text-xs font-medium text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-9"
                >
                  Load broken sample
                </button>
              </div>
            </div>

            <textarea
              id={pasteTextareaId}
              aria-describedby={pasteHintId}
              rows={12}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              spellCheck={false}
              placeholder={
                '{\n  "id": "my-theme",\n  "label": "My Theme",\n  "mode": "dark",\n  "seeds": { ... }\n}'
              }
              className="w-full rounded-xl border border-line bg-canvas p-3.5 font-mono text-xs leading-relaxed text-ink placeholder:text-ink-muted/70 focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  pasteOverLimit
                    ? 'font-semibold text-rose-700 dark:text-rose-300'
                    : 'text-ink-muted'
                }`}
              >
                {formatBytes(pasteBytes)} /{' '}
                {formatBytes(SIZE_LIMITS.MAX_THEME_JSON_BYTES)}
              </span>

              <div className="flex items-center gap-2">
                {pasteText.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPasteText('');
                      setInspection(null);
                      setActiveThemeId('');
                    }}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-xl px-3 text-xs font-medium text-ink-muted underline underline-offset-4 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-10"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleValidatePaste()}
                  className="agy-press inline-flex min-h-11 cursor-pointer items-center rounded-xl bg-accent px-5 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  Validate JSONC
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Diagnostics Strip (hairline editorial layout, zero green AI boxes) */}
      {inspection && (
        <section
          aria-live="polite"
          aria-label="Validation diagnostics"
          className="agy-enter space-y-5 border-t border-line pt-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-2">
            <div>
              <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink">
                {blockingCount === 0
                  ? 'All checks passed'
                  : missingSubmissionOnly
                    ? 'Ready for submission.json'
                    : `${blockingCount} ${blockingCount === 1 ? 'issue' : 'issues'} to fix`}
              </h2>
              <p className="mt-1 font-mono text-[11px] text-ink-muted">
                {inspection.slug} · {inspection.validation.summary.fileCount}{' '}
                {inspection.validation.summary.fileCount === 1
                  ? 'file'
                  : 'files'}{' '}
                · {formatBytes(inspection.validation.summary.totalBytes)} ·{' '}
                {inspection.themes.length}{' '}
                {inspection.themes.length === 1 ? 'theme' : 'themes'}
                {warningCount > 0
                  ? ` · ${warningCount} ${warningCount === 1 ? 'warning' : 'warnings'}`
                  : ''}
              </p>
            </div>

            {inspection.sourceKind === 'folder' && (
              <button
                type="button"
                onClick={() => {
                  setInspection(null);
                  setActiveThemeId('');
                }}
                className="inline-flex min-h-11 cursor-pointer items-center text-xs font-medium text-ink-muted underline underline-offset-4 transition-colors hover:text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:min-h-9"
              >
                Clear loaded folder
              </button>
            )}
          </div>

          {blockingCount > 0 && (
            <div className="space-y-2 border-l-2 border-rose-600 pl-4 dark:border-rose-400">
              <h3 className="text-xs font-semibold tracking-wide text-rose-700 uppercase dark:text-rose-300">
                Blocking errors ({blockingCount})
              </h3>
              <ul className="divide-y divide-line">
                {inspection.allErrors.map((issue) => (
                  <li
                    key={`${issue.code}-${issue.path ?? 'root'}-${issue.message}`}
                    className="py-2.5 text-xs leading-relaxed"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <code className="font-mono text-[11px] font-semibold text-rose-700 dark:text-rose-300">
                        {issue.code}
                      </code>
                      {issue.path && (
                        <code className="font-mono text-[11px] text-ink-muted">
                          {issue.path}
                        </code>
                      )}
                    </div>
                    <p className="mt-1 text-ink">{issue.message}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {warningCount > 0 && (
            <div className="space-y-2 border-l-2 border-amber-600 pl-4 dark:border-amber-400">
              <h3 className="text-xs font-semibold tracking-wide text-amber-800 uppercase dark:text-amber-300">
                Informational warnings ({warningCount})
              </h3>
              <ul className="divide-y divide-line">
                {inspection.validation.warnings.map((warning) => (
                  <li
                    key={`${warning.code}-${warning.path ?? 'root'}-${warning.message}`}
                    className="py-2 text-xs leading-relaxed"
                  >
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <code className="font-mono text-[11px] font-semibold text-amber-800 dark:text-amber-300">
                        {warning.code}
                      </code>
                      {warning.path && (
                        <code className="font-mono text-[11px] text-ink-muted">
                          {warning.path}
                        </code>
                      )}
                    </div>
                    <p className="mt-0.5 text-ink-muted">{warning.message}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {/* Embedded Live Previewer + Contrast Inspector */}
      {inspection && inspection.themes.length > 0 && (
        <section
          aria-label="Local live theme preview"
          className="agy-enter space-y-6 border-t border-line pt-6"
        >
          <ThemePreviewer
            themes={inspection.themes}
            activeThemeId={activeTheme?.id ?? ''}
            onSelectTheme={setActiveThemeId}
            assets={inspection.assets}
            packName={inspection.packDisplayName}
            suggestedPrompts={inspection.suggestedPrompts}
          />
          {activeTheme && <ContrastInspector theme={activeTheme} />}
        </section>
      )}

      {/* submission.json Generator */}
      <section
        aria-label="submission.json generator"
        className="agy-enter-delay-2 space-y-5 border-t border-line pt-8"
      >
        <div className="space-y-1.5">
          <h2 className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl">
            Generate{' '}
            <code className="font-mono text-lg sm:text-xl">
              submission.json
            </code>
          </h2>
          <p className="max-w-2xl text-xs leading-relaxed text-ink-muted">
            {inspection && !inspection.canGenerateSubmission
              ? 'Resolve the blocking errors above to unlock export, or prepare your metadata draft once your pack passes.'
              : 'Metadata lives outside pure plugin.json and is stripped automatically before public .zip archives are built.'}
          </p>
        </div>

        {inspection && !inspection.canGenerateSubmission ? (
          <div className="rounded-xl border border-line bg-surface p-5 text-xs leading-relaxed text-ink-muted">
            <p className="font-semibold text-ink">
              Fix {blockingCount} blocking{' '}
              {blockingCount === 1 ? 'error' : 'errors'} before exporting
            </p>
            <p className="mt-1">
              Once your folder or pasted theme passes validation (or only needs{' '}
              <code className="font-mono text-ink">submission.json</code>), this
              form unlocks your 1-click download.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Form Controls */}
            <div className="flex flex-col justify-between space-y-5 rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-7">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-ink">
                  License (SPDX identifier)
                </p>
                <DropdownSelect
                  label="Choose SPDX license"
                  value={license}
                  options={LICENSE_DROPDOWN_OPTIONS}
                  onChange={(next) => {
                    setLicense(next);
                    setDownloadedOnce(false);
                  }}
                  fullWidth
                />
                <p className="text-[11px] leading-relaxed text-ink-muted">
                  <strong className="font-medium text-ink">
                    {licenseInfo.label}.
                  </strong>{' '}
                  {licenseInfo.bundleEligible
                    ? 'Permissive — eligible for future multi-creator custom bundles with credit.'
                    : 'Single-pack distribution only — cannot be merged into multi-creator bundles.'}
                </p>
              </div>

              {/* Tag Chips */}
              <div className="space-y-2">
                <label
                  htmlFor={tagInputId}
                  className="block text-xs font-semibold text-ink"
                >
                  Tags ({tags.length} / 20)
                </label>
                <div className="flex gap-2">
                  <input
                    id={tagInputId}
                    type="text"
                    value={tagDraft}
                    onChange={(e) => setTagDraft(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ',') {
                        e.preventDefault();
                        commitTagsFromDraft(tagDraft);
                      }
                    }}
                    placeholder="e.g. cozy, dark, animated-svg"
                    className="min-h-11 min-w-0 flex-1 rounded-xl border border-line bg-canvas px-3 text-xs text-ink placeholder:text-ink-muted/75 focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 sm:min-h-10"
                  />
                  <button
                    type="button"
                    onClick={() => commitTagsFromDraft(tagDraft)}
                    className="agy-press inline-flex min-h-11 shrink-0 cursor-pointer items-center rounded-xl border border-line bg-surface-raised px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-10"
                  >
                    Add
                  </button>
                </div>
                {tags.length > 0 && (
                  <ul className="flex flex-wrap gap-1.5 pt-1">
                    {tags.map((tag) => (
                      <li key={tag}>
                        <button
                          type="button"
                          onClick={() => removeTag(tag)}
                          aria-label={`Remove tag ${tag}`}
                          className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-canvas px-3 font-mono text-[11px] text-ink transition-colors hover:border-line-strong hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand sm:min-h-9 sm:px-2.5"
                        >
                          <span>{tag}</span>
                          <span aria-hidden="true" className="text-ink-muted">
                            ×
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Optional testedOn */}
              <div className="grid grid-cols-1 gap-4 border-t border-line pt-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <label
                    htmlFor={desktopVersionId}
                    className="block text-xs font-semibold text-ink"
                  >
                    Desktop App version (optional)
                  </label>
                  <input
                    id={desktopVersionId}
                    type="text"
                    value={desktopAppVersion}
                    onChange={(e) => {
                      setDesktopAppVersion(e.target.value);
                      setDownloadedOnce(false);
                    }}
                    placeholder="e.g. 2.42.0"
                    className="min-h-11 w-full rounded-xl border border-line bg-canvas px-3 font-mono text-xs text-ink placeholder:text-ink-muted/75 focus:border-brand focus:outline-none focus-visible:ring-2 focus-visible:ring-brand/30 sm:min-h-10"
                  />
                </div>

                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-end rounded-xl border border-line bg-canvas px-3 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    checked={cliCompatible}
                    onChange={(e) => {
                      setCliCompatible(e.target.checked);
                      setDownloadedOnce(false);
                    }}
                    className="h-4 w-4 accent-brand"
                  />
                  <span>CLI palette compatible</span>
                </label>
              </div>
            </div>

            {/* Live JSON Output + Actions */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-line bg-surface p-5 sm:p-6 lg:col-span-5">
              <div className="space-y-2">
                <p className="font-mono text-[11px] font-semibold tracking-wider text-ink-muted uppercase">
                  submission.json preview
                </p>
                <pre className="max-h-64 overflow-auto rounded-xl border border-line bg-canvas p-3.5 font-mono text-[11.5px] leading-relaxed text-ink">
                  <code>{generatedJson}</code>
                </pre>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleDownloadJson}
                  className="agy-press inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center rounded-xl bg-accent px-4 text-xs font-semibold text-accent-ink transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {downloadedOnce
                    ? 'Downloaded submission.json'
                    : 'Download submission.json'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyJson();
                  }}
                  className="agy-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl border border-line bg-canvas px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
                >
                  {copiedState === 'copied'
                    ? 'Copied'
                    : copiedState === 'error'
                      ? 'Copy failed'
                      : 'Copy JSON'}
                </button>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Concise 3-Step PR Guide + No-Git .zip Lane */}
      <section
        aria-label="How to submit your theme pack"
        className="space-y-5 border-t border-line pt-8"
      >
        <ol className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {PR_STEPS.map((item) => (
            <li
              key={item.step}
              className="space-y-1.5 border-t border-line/80 pt-3 md:border-t-0 md:pt-0"
            >
              <p className="font-mono text-[11px] font-semibold tracking-widest text-brand">
                {item.step}
              </p>
              <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
              <p className="text-xs leading-relaxed text-ink-muted">
                {item.body}
              </p>
            </li>
          ))}
        </ol>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4 text-xs text-ink-muted">
          <p>
            Prefer not to use Git or Pull Requests? Upload your validated{' '}
            <code className="font-mono text-ink">.zip</code> archive via the
            community Issue Form.
          </p>
          <a
            href={ISSUE_FORM_URL}
            target="_blank"
            rel="noopener noreferrer"
            className="agy-press inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-line-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
          >
            <span>Submit .zip (No Git)</span>
            <span aria-hidden="true">↗</span>
          </a>
        </div>
      </section>

      {/* Editorial Hairline FAQ (native <details>, zero card bloat) */}
      <section
        aria-labelledby={faqHeadingId}
        className="space-y-4 border-t border-line pt-8"
      >
        <div className="space-y-1">
          <h2
            id={faqHeadingId}
            className="text-xl font-semibold tracking-[-0.02em] text-ink sm:text-2xl"
          >
            Submission Rules &amp; FAQ
          </h2>
          <p className="text-xs text-ink-muted">
            Straight answers on how validation, packaging, and installing work.
          </p>
        </div>

        <div className="divide-y divide-line border-y border-line">
          {FAQ_ITEMS.map((item) => (
            <details key={item.question} className="agy-faq-item group">
              <summary className="flex min-h-12 cursor-pointer items-center gap-3 py-3 text-[13px] font-medium text-ink transition-colors hover:text-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <svg
                  className="agy-faq-chevron h-3.5 w-3.5 shrink-0 text-brand"
                  viewBox="0 0 20 20"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  aria-hidden="true"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="m6 8 4 4 4-4"
                  />
                </svg>
                <span>{item.question}</span>
              </summary>
              <p className="pb-4 pl-[26px] text-xs leading-relaxed text-ink-muted">
                {item.answer}
              </p>
            </details>
          ))}
        </div>
      </section>
    </div>
  );
}
