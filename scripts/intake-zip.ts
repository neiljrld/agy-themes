/**
 * Safe, bounded in-memory `.zip` intake CLI for the No-Git Issue Form lane.
 *
 * Inspects untrusted `.zip` archives entirely in memory using `fflate` with
 * pre-decompression entry/byte limits, strips optional single `<slug>/` wrapper
 * folders, delegates 100% of schema, path, binary, SVG, and global plugin name
 * validation to `src/core/validator.ts`, and only writes verified pack files to
 * `packs/<slug>/` when all checks pass (unless `--dry-run` is set).
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { unzipSync } from 'fflate';
import { classifyPackFilePath, isValidPackSlug } from '../src/core/paths';
import { SIZE_LIMITS } from '../src/core/spec';
import {
  type PackValidationResult,
  type ValidationIssue,
  validateGlobalPluginNames,
  validatePack,
} from '../src/core/validator';
import { type CliIo, validatePacksDirectory } from './validate-packs';

export const MAX_INTAKE_ZIP_ENTRIES = 512;

export interface IntakeZipOptions {
  readonly slug: string;
  readonly zipBytes: Uint8Array;
  readonly packsDir: string;
  readonly dryRun?: boolean;
}

export interface IntakeZipResult {
  readonly ok: boolean;
  readonly slug: string;
  readonly filesWritten: number;
  readonly targetDir: string;
  readonly errors: readonly ValidationIssue[];
  readonly warnings: readonly ValidationIssue[];
  readonly validation?: PackValidationResult;
}

function failIntake(
  slug: string,
  targetDir: string,
  errors: readonly ValidationIssue[],
): IntakeZipResult {
  return {
    ok: false,
    slug,
    filesWritten: 0,
    targetDir,
    errors,
    warnings: [],
  };
}

function hasRawPathHazard(rawPath: string): boolean {
  return (
    rawPath.includes('\\') ||
    rawPath.includes('\0') ||
    rawPath.startsWith('/') ||
    rawPath.split('/').some((seg) => seg === '..')
  );
}

function normalizeIntakeEntries(
  rawMap: Readonly<Record<string, Uint8Array>>,
  slug: string,
): Record<string, Uint8Array> {
  const fileEntries = Object.entries(rawMap).filter(
    ([entryPath, bytes]) =>
      !(entryPath.endsWith('/') && bytes.byteLength === 0),
  );

  if (fileEntries.length === 0) {
    return {};
  }

  let commonRoot: string | null = null;
  let allShareSingleWrapper = true;

  for (const [rawPath] of fileEntries) {
    if (hasRawPathHazard(rawPath)) {
      allShareSingleWrapper = false;
      break;
    }
    const slashIdx = rawPath.indexOf('/');
    if (slashIdx <= 0) {
      allShareSingleWrapper = false;
      break;
    }
    const first = rawPath.slice(0, slashIdx);
    if (first === 'themes' || first === 'assets') {
      allShareSingleWrapper = false;
      break;
    }
    if (commonRoot === null) {
      commonRoot = first;
    } else if (commonRoot !== first) {
      allShareSingleWrapper = false;
      break;
    }
  }

  const out: Record<string, Uint8Array> = {};
  if (allShareSingleWrapper && commonRoot === slug) {
    const prefixLen = commonRoot.length + 1;
    for (const [rawPath, bytes] of fileEntries) {
      out[rawPath.slice(prefixLen)] = bytes;
    }
    return out;
  }

  for (const [rawPath, bytes] of fileEntries) {
    out[rawPath] = bytes;
  }
  return out;
}

export function intakeZipArchive(options: IntakeZipOptions): IntakeZipResult {
  const { slug, zipBytes, packsDir, dryRun = false } = options;
  const resolvedPacksDir = resolve(packsDir);
  const targetDir = resolve(resolvedPacksDir, slug);

  if (!isValidPackSlug(slug)) {
    return failIntake(slug, targetDir, [
      {
        code: 'INVALID_PACK_SLUG',
        message: `Pack slug "${slug}" must be lowercase kebab-case (a-z, 0-9, "-") and <= 64 chars.`,
      },
    ]);
  }

  if (!targetDir.startsWith(`${resolvedPacksDir}${sep}`)) {
    return failIntake(slug, targetDir, [
      {
        code: 'TRAVERSAL',
        message: `Target directory "${targetDir}" escapes packs root.`,
      },
    ]);
  }

  if (existsSync(targetDir)) {
    return failIntake(slug, targetDir, [
      {
        code: 'PACK_ALREADY_EXISTS',
        path: slug,
        message: `Pack directory "packs/${slug}/" already exists. Refusing to overwrite existing pack.`,
      },
    ]);
  }

  if (zipBytes.byteLength === 0) {
    return failIntake(slug, targetDir, [
      { code: 'EMPTY_ZIP', message: 'Zip archive is empty.' },
    ]);
  }

  if (zipBytes.byteLength > SIZE_LIMITS.MAX_ZIP_BYTES) {
    return failIntake(slug, targetDir, [
      {
        code: 'ZIP_SIZE_EXCEEDED',
        message: `Zip archive (${zipBytes.byteLength} bytes) exceeds the ${SIZE_LIMITS.MAX_ZIP_BYTES} byte (25 MiB) safety limit.`,
      },
    ]);
  }

  let seenEntries = 0;
  let projectedDecompressed = 0;
  let unzipped: Record<string, Uint8Array>;
  try {
    unzipped = unzipSync(zipBytes, {
      filter(file) {
        seenEntries += 1;
        if (seenEntries > MAX_INTAKE_ZIP_ENTRIES) {
          throw new Error(
            `Archive exceeds maximum entry count (${MAX_INTAKE_ZIP_ENTRIES}).`,
          );
        }
        projectedDecompressed += file.originalSize;
        if (projectedDecompressed > SIZE_LIMITS.MAX_PACK_TOTAL_BYTES) {
          throw new Error(
            `Decompressed archive exceeds the ${SIZE_LIMITS.MAX_PACK_TOTAL_BYTES} byte (20 MiB) pack cap.`,
          );
        }
        return true;
      },
    });
  } catch (err) {
    return failIntake(slug, targetDir, [
      {
        code: 'UNSAFE_OR_CORRUPT_ZIP',
        message:
          err instanceof Error ? err.message : 'Failed to read zip archive.',
      },
    ]);
  }

  const normalizedFiles = normalizeIntakeEntries(unzipped, slug);
  if (Object.keys(normalizedFiles).length === 0) {
    return failIntake(slug, targetDir, [
      {
        code: 'EMPTY_ZIP',
        message: 'Zip archive contains no installable pack files.',
      },
    ]);
  }

  const validation = validatePack(slug, normalizedFiles);
  const errors: ValidationIssue[] = [...validation.errors];

  const existingReport = validatePacksDirectory(resolvedPacksDir);
  if (!existingReport.ok) {
    errors.push({
      code: 'EXISTING_PACKS_INVALID',
      message: `Existing packs directory "${resolvedPacksDir}" contains validation errors.`,
    });
  } else if (validation.summary.plugin) {
    const names = existingReport.packs
      .filter((p) => p.validation.summary.plugin !== undefined)
      .map((p) => ({
        slug: p.slug,
        pluginName: p.validation.summary.plugin?.name ?? '',
      }));
    names.push({ slug, pluginName: validation.summary.plugin.name });
    errors.push(...validateGlobalPluginNames(names));
  }

  if (errors.length > 0) {
    return {
      ok: false,
      slug,
      filesWritten: 0,
      targetDir,
      errors,
      warnings: validation.warnings,
      validation,
    };
  }

  const sortedPaths = Object.keys(normalizedFiles).sort();
  if (!dryRun) {
    mkdirSync(targetDir, { recursive: true });
    for (const relPath of sortedPaths) {
      const classified = classifyPackFilePath(relPath);
      if (!classified.ok) {
        continue;
      }
      const bytes = normalizedFiles[relPath];
      if (!bytes) continue;
      const destPath = resolve(targetDir, ...classified.path.split('/'));
      if (!destPath.startsWith(`${targetDir}${sep}`)) {
        return failIntake(slug, targetDir, [
          {
            code: 'TRAVERSAL',
            path: relPath,
            message: `Resolved file path escapes "${targetDir}".`,
          },
        ]);
      }
      mkdirSync(dirname(destPath), { recursive: true });
      writeFileSync(destPath, bytes);
    }
  }

  return {
    ok: true,
    slug,
    filesWritten: dryRun ? 0 : sortedPaths.length,
    targetDir,
    errors: [],
    warnings: validation.warnings,
    validation,
  };
}

export function runIntakeZipCli(
  argv: readonly string[],
  io: CliIo = {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  },
): number {
  let dryRun = false;
  let packsDir = resolve(process.cwd(), 'packs');
  const positional: string[] = [];

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i] ?? '';
    if (arg === '--dry-run') {
      dryRun = true;
    } else if (arg === '--packs-dir') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        io.stderr('Missing value for --packs-dir.\n');
        return 1;
      }
      packsDir = resolve(next);
      i += 1;
    } else if (arg.startsWith('--')) {
      io.stderr(
        `Unknown option "${arg}". Usage: intake-zip <zipPath> <slug> [--packs-dir <path>] [--dry-run]\n`,
      );
      return 1;
    } else {
      positional.push(arg);
    }
  }

  const [zipPath, slug] = positional;
  if (!zipPath || !slug) {
    io.stderr(
      'Usage: intake-zip <zipPath> <slug> [--packs-dir <path>] [--dry-run]\n',
    );
    return 1;
  }

  const zipBytes = new Uint8Array(readFileSync(resolve(zipPath)));
  const result = intakeZipArchive({ slug, zipBytes, packsDir, dryRun });

  if (!result.ok) {
    io.stderr(
      `FAIL: Rejected "${slug}" (${result.errors.length} error(s), 0 files written).\n`,
    );
    for (const err of result.errors) {
      const loc = err.path ? ` [${err.path}]` : '';
      io.stderr(`  ERROR ${err.code}${loc}: ${err.message}\n`);
    }
    return 1;
  }

  io.stdout(
    `PASS: Verified "${slug}" (${result.validation?.summary.themes.length ?? 0} theme(s), ${dryRun ? 'dry-run, 0 written' : `${result.filesWritten} file(s) written to ${join('packs', slug)}`}).\n`,
  );
  for (const warn of result.warnings) {
    const loc = warn.path ? ` [${warn.path}]` : '';
    io.stdout(`  WARN ${warn.code}${loc}: ${warn.message}\n`);
  }
  return 0;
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
  process.exitCode = runIntakeZipCli(process.argv.slice(2));
}
