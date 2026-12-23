/**
 * Node.js CLI & reusable pack disk-walker/validator for `packs/<slug>/`.
 *
 * Enforces zero-symlink `fs.lstatSync` traversal, pre-read byte caps, and
 * delegates 100% of manifest, schema, license, path, SVG, raster, contrast,
 * and global uniqueness validation to pure `src/core/validator.ts`.
 */

import { lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { normalizeSafeRelativePath } from '../src/core/paths';
import { SIZE_LIMITS } from '../src/core/spec';
import {
  type PackValidationResult,
  type ValidationIssue,
  validateGlobalPluginNames,
  validatePack,
} from '../src/core/validator';

export interface DiskWalkerFs {
  readonly lstatSync: typeof lstatSync;
  readonly readdirSync: typeof readdirSync;
  readonly readFileSync: typeof readFileSync;
}

export interface LoadedPackValidation {
  readonly slug: string;
  readonly files: Readonly<Record<string, Uint8Array>>;
  readonly validation: PackValidationResult;
  readonly ioErrors: readonly ValidationIssue[];
  readonly ok: boolean;
}

export interface ValidatePacksReport {
  readonly ok: boolean;
  readonly packsDir: string;
  readonly packsDirExists: boolean;
  readonly packs: readonly LoadedPackValidation[];
  readonly globalErrors: readonly ValidationIssue[];
  readonly totalErrors: number;
  readonly totalWarnings: number;
}

export interface CliIo {
  readonly stdout: (text: string) => void;
  readonly stderr: (text: string) => void;
}

const DEFAULT_FS: DiskWalkerFs = {
  lstatSync,
  readdirSync,
  readFileSync,
};

const MAX_WALK_DEPTH = 16;
const MAX_FILES_PER_PACK = 512;
const MAX_DIRS_PER_PACK = 64;

export function compareAscii(a: string, b: string): number {
  if (a < b) return -1;
  if (a > b) return 1;
  return 0;
}

function isErrnoCode(error: unknown, code: string): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as NodeJS.ErrnoException).code === code
  );
}

function isAllowedPackDirectory(relDirPath: string): boolean {
  const safe = normalizeSafeRelativePath(relDirPath);
  if (!safe.ok) {
    return false;
  }
  const segments = safe.path.split('/');
  const root = segments[0];
  if (root === 'themes') {
    return segments.length === 1;
  }
  if (root === 'assets') {
    return segments.length >= 1;
  }
  return false;
}

function createSkippedPackValidation(slug: string): PackValidationResult {
  return {
    ok: false,
    slug,
    errors: [],
    warnings: [],
    summary: {
      slug,
      totalBytes: 0,
      fileCount: 0,
      hasReadme: false,
      hasWallpapers: false,
      hasAnimatedAssets: false,
      assets: {},
      themes: [],
    },
  };
}

function loadPackFromDisk(
  packDir: string,
  slug: string,
  fsImpl: DiskWalkerFs,
): LoadedPackValidation {
  const files: Record<string, Uint8Array> = {};
  const ioErrors: ValidationIssue[] = [];
  let accumulatedBytes = 0;
  let fileCount = 0;
  let dirCount = 0;
  let walkAborted = false;
  let sizeCapExceeded = false;

  const walk = (currentDir: string, relPrefix: string, depth: number): void => {
    if (walkAborted) {
      return;
    }
    if (depth > MAX_WALK_DEPTH) {
      ioErrors.push({
        code: 'MAX_DIRECTORY_DEPTH_EXCEEDED',
        path: relPrefix || slug,
        message: `Directory depth exceeded maximum limit (${MAX_WALK_DEPTH}) inside pack "${slug}".`,
      });
      return;
    }

    const entries = [...fsImpl.readdirSync(currentDir)].sort(compareAscii);

    for (const entryName of entries) {
      if (walkAborted) {
        return;
      }
      const fullPath = join(currentDir, entryName);
      const relPath = relPrefix ? `${relPrefix}/${entryName}` : entryName;
      const stat = fsImpl.lstatSync(fullPath);

      if (stat.isSymbolicLink()) {
        ioErrors.push({
          code: 'SYMLINK_REJECTED',
          path: relPath,
          message: `Symlink "${relPath}" is forbidden inside theme packs.`,
        });
        continue;
      }

      if (stat.isDirectory()) {
        if (!isAllowedPackDirectory(relPath)) {
          ioErrors.push({
            code: 'DISALLOWED_DIRECTORY',
            path: relPath,
            message: `Directory "${relPath}" is outside the strict pack allowlist ("themes/" or "assets/").`,
          });
          continue;
        }
        dirCount += 1;
        if (dirCount > MAX_DIRS_PER_PACK) {
          walkAborted = true;
          ioErrors.push({
            code: 'MAX_DIRECTORIES_EXCEEDED',
            path: relPath,
            message: `Pack "${slug}" exceeds the maximum directory count limit (${MAX_DIRS_PER_PACK}).`,
          });
          return;
        }
        walk(fullPath, relPath, depth + 1);
        continue;
      }

      if (!stat.isFile()) {
        ioErrors.push({
          code: 'NON_REGULAR_FILE',
          path: relPath,
          message: `Non-regular filesystem entry "${relPath}" (FIFO, socket, or device) is forbidden.`,
        });
        continue;
      }

      fileCount += 1;
      if (fileCount > MAX_FILES_PER_PACK) {
        walkAborted = true;
        ioErrors.push({
          code: 'MAX_FILES_EXCEEDED',
          path: relPath,
          message: `Pack "${slug}" exceeds the maximum file count limit (${MAX_FILES_PER_PACK}).`,
        });
        return;
      }

      const fileSize = Number(stat.size);
      if (
        !Number.isFinite(fileSize) ||
        fileSize < 0 ||
        fileSize > SIZE_LIMITS.MAX_PACK_TOTAL_BYTES ||
        accumulatedBytes + fileSize > SIZE_LIMITS.MAX_PACK_TOTAL_BYTES
      ) {
        sizeCapExceeded = true;
        ioErrors.push({
          code: 'PACK_SIZE_EXCEEDED',
          path: relPath,
          message: `File "${relPath}" (${fileSize} bytes) causes pack "${slug}" to exceed the ${SIZE_LIMITS.MAX_PACK_TOTAL_BYTES} byte (20 MiB) limit before reading.`,
        });
        continue;
      }

      const rawBuffer = fsImpl.readFileSync(fullPath);
      const actualSize = Math.max(fileSize, rawBuffer.byteLength);
      if (accumulatedBytes + actualSize > SIZE_LIMITS.MAX_PACK_TOTAL_BYTES) {
        sizeCapExceeded = true;
        ioErrors.push({
          code: 'PACK_SIZE_EXCEEDED',
          path: relPath,
          message: `File "${relPath}" (${actualSize} bytes) causes pack "${slug}" to exceed the ${SIZE_LIMITS.MAX_PACK_TOTAL_BYTES} byte (20 MiB) limit.`,
        });
        continue;
      }

      accumulatedBytes += actualSize;
      files[relPath] = new Uint8Array(
        rawBuffer.buffer,
        rawBuffer.byteOffset,
        rawBuffer.byteLength,
      );
    }
  };

  walk(packDir, '', 0);

  const validation = walkAborted
    ? createSkippedPackValidation(slug)
    : validatePack(slug, files);
  const dedupedValidationErrors = sizeCapExceeded
    ? validation.errors.filter((issue) => issue.code !== 'PACK_SIZE_EXCEEDED')
    : validation.errors;

  const finalValidation: PackValidationResult =
    dedupedValidationErrors.length === validation.errors.length
      ? validation
      : {
          ...validation,
          errors: dedupedValidationErrors,
          ok: dedupedValidationErrors.length === 0,
        };

  return {
    slug,
    files,
    validation: finalValidation,
    ioErrors,
    ok: ioErrors.length === 0 && finalValidation.ok,
  };
}

export function validatePacksDirectory(
  packsDir: string,
  fsImpl: DiskWalkerFs = DEFAULT_FS,
): ValidatePacksReport {
  const resolvedDir = resolve(packsDir);
  const globalErrors: ValidationIssue[] = [];

  let rootStat: ReturnType<typeof lstatSync>;
  try {
    rootStat = fsImpl.lstatSync(resolvedDir);
  } catch (error) {
    if (isErrnoCode(error, 'ENOENT')) {
      return {
        ok: true,
        packsDir: resolvedDir,
        packsDirExists: false,
        packs: [],
        globalErrors: [],
        totalErrors: 0,
        totalWarnings: 0,
      };
    }
    throw error;
  }

  if (rootStat.isSymbolicLink()) {
    globalErrors.push({
      code: 'SYMLINK_REJECTED',
      path: resolvedDir,
      message: `Packs root "${resolvedDir}" must not be a symbolic link.`,
    });
    return {
      ok: false,
      packsDir: resolvedDir,
      packsDirExists: true,
      packs: [],
      globalErrors,
      totalErrors: globalErrors.length,
      totalWarnings: 0,
    };
  }

  if (!rootStat.isDirectory()) {
    globalErrors.push({
      code: 'INVALID_PACKS_ROOT',
      path: resolvedDir,
      message: `Packs root "${resolvedDir}" must be a directory.`,
    });
    return {
      ok: false,
      packsDir: resolvedDir,
      packsDirExists: true,
      packs: [],
      globalErrors,
      totalErrors: globalErrors.length,
      totalWarnings: 0,
    };
  }

  const topEntries = [...fsImpl.readdirSync(resolvedDir)].sort(compareAscii);
  const packs: LoadedPackValidation[] = [];
  const globalNameChecks: Array<{
    readonly slug: string;
    readonly pluginName: string;
  }> = [];

  for (const entryName of topEntries) {
    const entryPath = join(resolvedDir, entryName);
    const stat = fsImpl.lstatSync(entryPath);

    if (stat.isSymbolicLink()) {
      const symlinkError: ValidationIssue = {
        code: 'SYMLINK_REJECTED',
        path: entryName,
        message: `Pack directory "${entryName}" must not be a symbolic link.`,
      };
      packs.push({
        slug: entryName,
        files: {},
        validation: createSkippedPackValidation(entryName),
        ioErrors: [symlinkError],
        ok: false,
      });
      continue;
    }

    if (!stat.isDirectory()) {
      globalErrors.push({
        code: 'NON_DIRECTORY_PACK_ENTRY',
        path: entryName,
        message: `Unexpected non-directory entry "${entryName}" directly inside packs/. Every pack must live under packs/<pack-slug>/.`,
      });
      continue;
    }

    const loaded = loadPackFromDisk(entryPath, entryName, fsImpl);
    packs.push(loaded);
    if (loaded.validation.summary.plugin) {
      globalNameChecks.push({
        slug: loaded.slug,
        pluginName: loaded.validation.summary.plugin.name,
      });
    }
  }

  const nameCollisions = validateGlobalPluginNames(globalNameChecks);
  globalErrors.push(...nameCollisions);

  const packErrorCount = packs.reduce(
    (sum, pack) => sum + pack.ioErrors.length + pack.validation.errors.length,
    0,
  );
  const totalWarnings = packs.reduce(
    (sum, pack) => sum + pack.validation.warnings.length,
    0,
  );
  const totalErrors = globalErrors.length + packErrorCount;

  return {
    ok: totalErrors === 0,
    packsDir: resolvedDir,
    packsDirExists: true,
    packs,
    globalErrors,
    totalErrors,
    totalWarnings,
  };
}

function formatBytesKiB(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MiB`;
}

const MAX_MARKDOWN_COMMENT_CHARS = 48_000;

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeMarkdownCell(value: string): string {
  return escapeHtml(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('|', '\\|')
    .replaceAll('[', '\\[')
    .replaceAll(']', '\\]')
    .replaceAll('(', '\\(')
    .replaceAll(')', '\\)')
    .replaceAll('!', '\\!')
    .replaceAll('@', '&#64;')
    .replace(/\r?\n/g, ' ');
}

function escapeInlineCode(value: string): string {
  return escapeHtml(value)
    .replaceAll('`', "'")
    .replaceAll('@', '&#64;')
    .replace(/\r?\n/g, ' ');
}

export function formatValidationText(report: ValidatePacksReport): string {
  const lines: string[] = [];
  if (!report.packsDirExists) {
    lines.push(
      `PASS: No packs directory found at ${report.packsDir} (0 packs validated).`,
    );
    return `${lines.join('\n')}\n`;
  }

  const status = report.ok ? 'PASS' : 'FAIL';
  lines.push(
    `${status}: Validated ${report.packs.length} pack${report.packs.length === 1 ? '' : 's'} (${report.totalErrors} errors, ${report.totalWarnings} warnings).`,
  );

  for (const issue of report.globalErrors) {
    const loc = issue.path ? ` [${issue.path}]` : '';
    lines.push(`  ERROR ${issue.code}${loc}: ${issue.message}`);
  }

  for (const pack of report.packs) {
    const allErrors = [...pack.ioErrors, ...pack.validation.errors];
    const packStatus = pack.ok ? 'OK' : 'FAIL';
    lines.push(
      `- ${packStatus} ${pack.slug}: ${pack.validation.summary.themes.length} theme(s), ${formatBytesKiB(pack.validation.summary.totalBytes)}, ${allErrors.length} error(s), ${pack.validation.warnings.length} warning(s)`,
    );
    for (const issue of allErrors) {
      const loc = issue.path ? ` (${issue.path})` : '';
      lines.push(`    ERROR [${issue.code}]${loc}: ${issue.message}`);
    }
    for (const warning of pack.validation.warnings) {
      const loc = warning.path ? ` (${warning.path})` : '';
      lines.push(`    WARN  [${warning.code}]${loc}: ${warning.message}`);
    }
  }

  const output = `${lines.join('\n')}\n`;
  if (output.length <= MAX_MARKDOWN_COMMENT_CHARS) {
    return output;
  }

  const notice =
    '\n\n> _Diagnostic output truncated to stay within GitHub comment limits. Inspect the full Actions job log for remaining items._\n';
  const budget = Math.max(0, MAX_MARKDOWN_COMMENT_CHARS - notice.length);
  return `${output.slice(0, budget)}${notice}`;
}

export function formatValidationMarkdown(report: ValidatePacksReport): string {
  const lines: string[] = [];
  const heading = report.ok
    ? '### AgyThemes Pack Validation: PASS'
    : '### AgyThemes Pack Validation: FAIL';
  lines.push(heading);
  lines.push('');

  if (!report.packsDirExists || report.packs.length === 0) {
    lines.push(
      `Validated **0 packs** (${report.totalErrors} errors, ${report.totalWarnings} warnings).`,
    );
  } else {
    lines.push(
      `Validated **${report.packs.length} pack${report.packs.length === 1 ? '' : 's'}** — **${report.totalErrors} errors**, **${report.totalWarnings} warnings**.`,
    );
    lines.push('');
    lines.push(
      '| Pack | Status | Themes | Size | Wallpapers | Animated | WCAG AA | Errors | Warnings |',
    );
    lines.push('| --- | --- | ---: | ---: | --- | --- | --- | ---: | ---: |');

    for (const pack of report.packs) {
      const allErrors = [...pack.ioErrors, ...pack.validation.errors];
      const summary = pack.validation.summary;
      const passesAA =
        summary.themes.length > 0 &&
        summary.themes.every((theme) => theme.contrast.passesAA);
      const wcagStatus =
        summary.themes.length === 0
          ? 'N/A'
          : passesAA
            ? 'Pass'
            : 'Low Contrast';
      lines.push(
        `| \`${escapeMarkdownCell(pack.slug).replaceAll('`', "'")}\` | ${pack.ok ? 'PASS' : 'FAIL'} | ${summary.themes.length} | ${formatBytesKiB(summary.totalBytes)} | ${summary.hasWallpapers ? 'Yes' : 'No'} | ${summary.hasAnimatedAssets ? 'Yes' : 'No'} | ${wcagStatus} | ${allErrors.length} | ${pack.validation.warnings.length} |`,
      );
    }
  }

  if (report.globalErrors.length > 0) {
    lines.push('');
    lines.push('#### Global Errors');
    for (const issue of report.globalErrors) {
      const loc = issue.path ? ` (\`${escapeInlineCode(issue.path)}\`)` : '';
      lines.push(
        `- **\`${escapeInlineCode(issue.code)}\`**${loc}: ${escapeMarkdownCell(issue.message)}`,
      );
    }
  }

  for (const pack of report.packs) {
    const allErrors = [...pack.ioErrors, ...pack.validation.errors];
    if (allErrors.length === 0 && pack.validation.warnings.length === 0) {
      continue;
    }
    lines.push('');
    lines.push(
      `<details><summary><code>${escapeInlineCode(pack.slug)}</code> — ${allErrors.length} error(s), ${pack.validation.warnings.length} warning(s)</summary>`,
    );
    lines.push('');
    for (const issue of allErrors) {
      const loc = issue.path ? ` (\`${escapeInlineCode(issue.path)}\`)` : '';
      lines.push(
        `- ERROR **\`${escapeInlineCode(issue.code)}\`**${loc}: ${escapeMarkdownCell(issue.message)}`,
      );
    }
    for (const warning of pack.validation.warnings) {
      const loc = warning.path
        ? ` (\`${escapeInlineCode(warning.path)}\`)`
        : '';
      lines.push(
        `- WARN **\`${escapeInlineCode(warning.code)}\`**${loc}: ${escapeMarkdownCell(warning.message)}`,
      );
    }
    lines.push('');
    lines.push('</details>');
  }

  const output = `${lines.join('\n')}\n`;
  if (output.length <= MAX_MARKDOWN_COMMENT_CHARS) {
    return output;
  }

  const notice =
    '\n\n> _Diagnostic output truncated to stay within GitHub comment limits. Inspect the full Actions job log for remaining items._\n';
  const budget = Math.max(0, MAX_MARKDOWN_COMMENT_CHARS - notice.length);
  return `${output.slice(0, budget)}${notice}`;
}

export function runValidatePacksCli(
  argv: readonly string[],
  io: CliIo = {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  },
): number {
  let markdown = false;
  let packsDir = resolve(process.cwd(), 'packs');

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--markdown') {
      markdown = true;
    } else if (arg === '--packs-dir') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        io.stderr('Missing value for --packs-dir.\n');
        return 1;
      }
      packsDir = resolve(next);
      i += 1;
    } else {
      io.stderr(
        `Unknown option "${arg}". Usage: validate-packs [--markdown] [--packs-dir <path>]\n`,
      );
      return 1;
    }
  }

  const report = validatePacksDirectory(packsDir);
  const formatted = markdown
    ? formatValidationMarkdown(report)
    : formatValidationText(report);

  if (report.ok) {
    io.stdout(formatted);
    return 0;
  }

  if (markdown) {
    io.stdout(formatted);
  } else {
    io.stderr(formatted);
  }
  return 1;
}

function isDirectCliInvocation(moduleUrl: string): boolean {
  const entryArg = process.argv[1];
  if (!entryArg) return false;
  const resolvedEntry = resolve(entryArg);
  const resolvedSelf = resolve(fileURLToPath(moduleUrl));
  return process.platform === 'win32'
    ? resolvedEntry.toLowerCase() === resolvedSelf.toLowerCase()
    : resolvedEntry === resolvedSelf;
}

if (isDirectCliInvocation(import.meta.url)) {
  process.exitCode = runValidatePacksCli(process.argv.slice(2));
}
