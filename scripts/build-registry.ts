/**
 * Deterministic, idempotent static catalog & clean `.zip` builder.
 *
 * Validates all packs via `scripts/validate-packs.ts` (delegating to pure
 * `src/core/validator.ts`) first, aborts without mutating output if ANY pack
 * fails, purges stale artifacts, and emits:
 *   - `<outDir>/registry.json`
 *   - `<outDir>/catalog/<slug>/...`   (sanitized; `submission.json` stripped)
 *   - `<outDir>/downloads/<slug>.zip` (flat root; `submission.json` stripped)
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { type Zippable, zipSync } from 'fflate';
import type { ThemeMode } from '../src/core/contrast';
import type {
  RegistryIndex,
  RegistryPack,
  RegistryTheme,
  RegistryWallpaperSlot,
} from '../src/core/registry';
import { SIZE_LIMITS, SPEC_VERSION } from '../src/core/spec';
import type {
  ValidatedAssetSummary,
  ValidatedWallpaperSlot,
} from '../src/core/validator';
import {
  type CliIo,
  compareAscii,
  type DiskWalkerFs,
  formatValidationText,
  type LoadedPackValidation,
  type ValidatePacksReport,
  validatePacksDirectory,
} from './validate-packs';

export interface BuildRegistryOptions {
  readonly packsDir: string;
  readonly outDir: string;
  readonly fsImpl?: DiskWalkerFs;
}

export interface BuildRegistryResult {
  readonly ok: boolean;
  readonly report: ValidatePacksReport;
  readonly index?: RegistryIndex;
  readonly errors: readonly string[];
}

interface PreparedPackArtifact {
  readonly slug: string;
  readonly catalogFiles: ReadonlyArray<readonly [string, Uint8Array]>;
  readonly zipBytes: Uint8Array;
  readonly registryPack: RegistryPack;
}

/**
 * Local calendar timestamp so fflate's DOS header writer (which reads local
 * getFullYear/getHours getters) writes identical DOS date/time bytes in every
 * timezone (Manila UTC+8, GitHub Actions UTC, etc.).
 */
const DETERMINISTIC_ZIP_MTIME = new Date(2026, 0, 1, 0, 0, 0);

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function resolvePackUpdatedAtUtc(
  packsDir: string,
  slug: string,
): string | undefined {
  try {
    const raw = execFileSync(
      'git',
      ['-C', packsDir, 'log', '-1', '--format=%cI', '--', slug],
      {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      },
    ).trim();
    if (!raw) return undefined;
    const ms = Date.parse(raw);
    if (!Number.isFinite(ms)) return undefined;
    return new Date(ms).toISOString();
  } catch {
    return undefined;
  }
}

function toCatalogUrl(slug: string, relPath: string): string {
  const encodedPath = relPath
    .split('/')
    .map((segment) => encodeURIComponent(segment))
    .join('/');
  return `/catalog/${encodeURIComponent(slug)}/${encodedPath}`;
}

function buildWallpaperSlot(
  slug: string,
  slot: ValidatedWallpaperSlot | undefined,
  assets: Readonly<Record<string, ValidatedAssetSummary>>,
): RegistryWallpaperSlot | undefined {
  if (!slot) return undefined;
  const assetMeta = assets[slot.src];
  return {
    src: slot.src,
    url: toCatalogUrl(slug, slot.src),
    kind: assetMeta?.kind ?? 'svg',
    animated: assetMeta?.animated ?? false,
    rendering: slot.rendering,
    opacity: slot.opacity,
  };
}

function preparePackArtifact(
  loaded: LoadedPackValidation,
  updatedAt?: string,
):
  | { readonly ok: true; readonly artifact: PreparedPackArtifact }
  | { readonly ok: false; readonly error: string } {
  const { slug, files, validation } = loaded;
  const { summary } = validation;
  const plugin = summary.plugin;
  const submission = summary.submission;

  if (!plugin || !submission) {
    return {
      ok: false,
      error: `Pack "${slug}" is missing validated plugin.json or submission.json metadata.`,
    };
  }

  // Strictly exclude submission.json from BOTH downloads/<slug>.zip and catalog/<slug>/
  const sanitizedEntries = Object.entries(files)
    .filter(([relPath]) => relPath !== 'submission.json')
    .sort(([pathA], [pathB]) => compareAscii(pathA, pathB));

  const zipInput: Zippable = {};
  for (const [relPath, bytes] of sanitizedEntries) {
    zipInput[relPath] = [bytes, { level: 6, mtime: DETERMINISTIC_ZIP_MTIME }];
  }

  const zipBytes = zipSync(zipInput, {
    level: 6,
    mtime: DETERMINISTIC_ZIP_MTIME,
  });

  if (zipBytes.byteLength >= SIZE_LIMITS.MAX_ZIP_BYTES) {
    return {
      ok: false,
      error: `Built archive for "${slug}" (${zipBytes.byteLength} bytes) reaches or exceeds the ${SIZE_LIMITS.MAX_ZIP_BYTES} byte (25 MiB) Cloudflare Pages single-file limit.`,
    };
  }

  const sortedThemes = [...summary.themes].sort((a, b) =>
    compareAscii(a.id, b.id),
  );

  const registryThemes: RegistryTheme[] = sortedThemes.map((theme) => {
    const home = buildWallpaperSlot(
      slug,
      theme.wallpapers.home,
      summary.assets,
    );
    const chat = buildWallpaperSlot(
      slug,
      theme.wallpapers.chat,
      summary.assets,
    );
    const chatColumn = buildWallpaperSlot(
      slug,
      theme.wallpapers.chatColumn,
      summary.assets,
    );

    const wallpapers: {
      home?: RegistryWallpaperSlot;
      chat?: RegistryWallpaperSlot;
      chatColumn?: RegistryWallpaperSlot;
    } = {};
    if (home) wallpapers.home = home;
    if (chat) wallpapers.chat = chat;
    if (chatColumn) wallpapers.chatColumn = chatColumn;

    return {
      id: theme.id,
      label: theme.label,
      mode: theme.mode,
      filePath: theme.filePath,
      jsonUrl: toCatalogUrl(slug, theme.filePath),
      previewSeeds: theme.seeds,
      wallpapers,
      hasWallpapers:
        home !== undefined || chat !== undefined || chatColumn !== undefined,
      animated: theme.animated,
      contrast: {
        passesAA: theme.contrast.passesAA,
        minRatio: theme.contrast.minRatio,
        warnings: theme.contrast.warnings,
      },
    };
  });

  const modes: ThemeMode[] = [];
  if (registryThemes.some((t) => t.mode === 'dark')) modes.push('dark');
  if (registryThemes.some((t) => t.mode === 'light')) modes.push('light');

  const passesAA =
    registryThemes.length > 0 &&
    registryThemes.every((theme) => theme.contrast.passesAA);

  const registryPack: RegistryPack = {
    slug,
    name: plugin.name,
    displayName: plugin.displayName ?? plugin.name,
    description: plugin.description,
    ...(plugin.version !== undefined ? { version: plugin.version } : {}),
    ...(plugin.author !== undefined ? { author: plugin.author } : {}),
    ...(plugin.homepage !== undefined ? { homepage: plugin.homepage } : {}),
    ...(plugin.repository !== undefined
      ? { repository: plugin.repository }
      : {}),
    ...(plugin.logo !== undefined
      ? { logoUrl: toCatalogUrl(slug, plugin.logo) }
      : {}),
    ...(plugin.suggestedPrompts !== undefined
      ? { suggestedPrompts: plugin.suggestedPrompts }
      : {}),
    license: submission.license,
    bundleEligible: submission.bundleEligible,
    tags: submission.tags,
    ...(submission.testedOn !== undefined
      ? { testedOn: submission.testedOn }
      : {}),
    hasReadme: summary.hasReadme,
    ...(summary.hasReadme
      ? { readmeUrl: toCatalogUrl(slug, 'README.md') }
      : {}),
    ...(summary.licenseFile !== undefined
      ? {
          licenseFile: summary.licenseFile,
          licenseUrl: toCatalogUrl(slug, summary.licenseFile),
        }
      : {}),
    hasWallpapers: summary.hasWallpapers,
    hasAnimatedAssets: summary.hasAnimatedAssets,
    modes,
    passesAA,
    totalBytes: summary.totalBytes,
    zipBytes: zipBytes.byteLength,
    zipSha256: sha256Hex(zipBytes),
    ...(updatedAt !== undefined ? { updatedAt } : {}),
    catalogBaseUrl: `/catalog/${slug}`,
    downloadUrl: `/downloads/${slug}.zip`,
    themes: registryThemes,
  };

  return {
    ok: true,
    artifact: {
      slug,
      catalogFiles: sanitizedEntries,
      zipBytes,
      registryPack,
    },
  };
}

export function buildRegistry(
  options: BuildRegistryOptions,
): BuildRegistryResult {
  const report = validatePacksDirectory(options.packsDir, options.fsImpl);
  if (!report.ok) {
    return {
      ok: false,
      report,
      errors: [formatValidationText(report).trimEnd()],
    };
  }

  const sortedPacks = [...report.packs].sort((a, b) =>
    compareAscii(a.slug, b.slug),
  );

  // Prepare every pack & zip in memory first so a zip-limit error aborts cleanly
  // before mutating any output files on disk.
  const prepared: PreparedPackArtifact[] = [];
  const buildErrors: string[] = [];

  const resolvedPacksDir = resolve(options.packsDir);

  for (const loaded of sortedPacks) {
    const updatedAt = resolvePackUpdatedAtUtc(resolvedPacksDir, loaded.slug);
    const prep = preparePackArtifact(loaded, updatedAt);
    if (!prep.ok) {
      buildErrors.push(prep.error);
    } else {
      prepared.push(prep.artifact);
    }
  }

  if (buildErrors.length > 0) {
    return {
      ok: false,
      report,
      errors: buildErrors,
    };
  }

  const resolvedOutDir = resolve(options.outDir);
  const catalogRoot = join(resolvedOutDir, 'catalog');
  const downloadsRoot = join(resolvedOutDir, 'downloads');

  // Idempotent clean purge of stale catalog & download artifacts
  mkdirSync(resolvedOutDir, { recursive: true });
  rmSync(catalogRoot, { recursive: true, force: true });
  rmSync(downloadsRoot, { recursive: true, force: true });
  mkdirSync(catalogRoot, { recursive: true });
  mkdirSync(downloadsRoot, { recursive: true });

  for (const item of prepared) {
    const packCatalogDir = join(catalogRoot, item.slug);
    mkdirSync(packCatalogDir, { recursive: true });

    for (const [relPath, bytes] of item.catalogFiles) {
      const destPath = join(packCatalogDir, ...relPath.split('/'));
      mkdirSync(dirname(destPath), { recursive: true });
      writeFileSync(destPath, bytes);
    }

    writeFileSync(join(downloadsRoot, `${item.slug}.zip`), item.zipBytes);
  }

  const registryPacks = prepared.map((item) => item.registryPack);
  const themeCount = registryPacks.reduce(
    (sum, pack) => sum + pack.themes.length,
    0,
  );

  const index: RegistryIndex = {
    schemaVersion: 1,
    specVersion: SPEC_VERSION,
    packCount: registryPacks.length,
    themeCount,
    packs: registryPacks,
  };

  writeFileSync(
    join(resolvedOutDir, 'registry.json'),
    `${JSON.stringify(index, null, 2)}\n`,
    'utf8',
  );

  return {
    ok: true,
    report,
    index,
    errors: [],
  };
}

export function runBuildRegistryCli(
  argv: readonly string[],
  io: CliIo = {
    stdout: (text) => process.stdout.write(text),
    stderr: (text) => process.stderr.write(text),
  },
): number {
  let packsDir = resolve(process.cwd(), 'packs');
  let outDir = resolve(process.cwd(), 'public');

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--packs-dir') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        io.stderr('Missing value for --packs-dir.\n');
        return 1;
      }
      packsDir = resolve(next);
      i += 1;
    } else if (arg === '--out-dir') {
      const next = argv[i + 1];
      if (!next || next.startsWith('--')) {
        io.stderr('Missing value for --out-dir.\n');
        return 1;
      }
      outDir = resolve(next);
      i += 1;
    } else {
      io.stderr(
        `Unknown option "${arg}". Usage: build-registry [--packs-dir <path>] [--out-dir <path>]\n`,
      );
      return 1;
    }
  }

  const result = buildRegistry({ packsDir, outDir });
  if (!result.ok) {
    for (const err of result.errors) {
      io.stderr(`${err}\n`);
    }
    return 1;
  }

  const packCount = result.index?.packCount ?? 0;
  const themeCount = result.index?.themeCount ?? 0;
  io.stdout(
    `Built registry: ${packCount} pack${packCount === 1 ? '' : 's'}, ${themeCount} theme${themeCount === 1 ? '' : 's'} -> ${outDir}\n`,
  );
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
  process.exitCode = runBuildRegistryCli(process.argv.slice(2));
}
