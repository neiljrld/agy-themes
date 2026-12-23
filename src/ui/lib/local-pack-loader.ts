/**
 * Bounded, zero-upload local pack intake engine for `/inspect`.
 *
 * Treats every dropped folder, filename, JSONC string, SVG, and pasted snippet
 * strictly as untrusted data. Reuses `src/core/` validation identically to CI
 * and outputs `PreviewThemeData` + `PreviewAssetSource` (`Uint8Array` bytes)
 * directly for `ThemePreviewer` with zero `fetch()` calls.
 */

import { classifyPackFilePath } from '../../core/paths';
import { SIZE_LIMITS } from '../../core/spec';
import {
  type PackFileMap,
  type PackValidationResult,
  type ValidationIssue,
  validatePack,
} from '../../core/validator';
import type { PreviewAssetSource, PreviewThemeData } from '../preview/types';

export const MAX_DROPPED_FILES = 128;
export const MAX_DOC_FILE_BYTES = 256 * 1024;
export const MAX_PASTE_BYTES = SIZE_LIMITS.MAX_THEME_JSON_BYTES;

const SKIPPED_DIR_NAMES = new Set(['.git', 'node_modules']);
const OS_METADATA_FILENAMES = new Set([
  '.ds_store',
  'thumbs.db',
  'desktop.ini',
]);
const PACK_ROOT_DIRS = new Set(['themes', 'assets']);

const textEncoder = new TextEncoder();

export interface DroppedFileEntry {
  readonly relativePath: string;
  readonly size: number;
  readonly readBytes: () => Promise<Uint8Array>;
}

export interface LocalPackInspection {
  readonly sourceKind: 'folder' | 'paste';
  readonly slug: string;
  readonly validation: PackValidationResult;
  readonly preErrors: readonly ValidationIssue[];
  readonly allErrors: readonly ValidationIssue[];
  readonly canGenerateSubmission: boolean;
  readonly themes: readonly PreviewThemeData[];
  readonly assets: Readonly<Record<string, PreviewAssetSource>>;
  readonly packDisplayName: string;
  readonly suggestedPrompts?: readonly string[];
}

export const SAMPLE_VALID_THEME_JSONC = `{
  // Cozy sample theme — comments and trailing commas are supported
  "id": "matcha-espresso",
  "label": "Matcha Espresso",
  "mode": "dark",
  "seeds": {
    "background": "#161412",
    "foreground": "#f2ece1",
    "primary": "#d99b66",
    "primaryForeground": "#161412",
    "codeForeground": "#e8dfd1",
    "sidebar": "#110f0d",
    "card": "#201d1a",
    "homeGlow": "#d99b6626",
    "border": "#f2ece11a",
    "cardBorder": "#f2ece126",
    "link": "#8ac4e6",
    "success": "#86c993",
    "warning": "#e6bc6a",
    "error": "#eb8a82",
    "sidebarStrong": "#0d0b0a",
    "cardStrong": "#282420",
    "borderStrong": "#f2ece133",
    "cardBorderStrong": "#f2ece140"
  },
  "syntax": {
    "comment": "#9c9286",
    "punctuation": "#bfb5a6",
    "property": "#9cc8b0",
    "deleted": "#eb8a82",
    "inserted": "#86c993",
    "tag": "#e3a272",
    "constant": "#d8b48e",
    "number": "#e6bc6a",
    "string": "#9ec99b",
    "attrName": "#e3a272",
    "builtin": "#8ac4e6",
    "operator": "#cfc3b4",
    "variable": "#f2ece1",
    "attrValue": "#9ec99b",
    "keyword": "#d99b66",
    "function": "#8ac4e6",
    "className": "#e6bc6a",
    "regex": "#c9a0dc"
  }
}
`;

export const SAMPLE_BROKEN_THEME_JSONC = `{
  // Intentional defects to verify /inspect diagnostics
  "id": "broken-sample",
  "label": "Tokyo Night",
  "mode": "dark",
  "seeds": {
    "background": "#1a1b26cc",
    "foreground": "#c0caf5",
    "primary": "#7aa2f7",
    "primaryForeground": "#1a1b26",
    "codeForeground": "#c0caf5"
  },
  "wallpapers": {
    "home": {
      "src": "assets/missing.svg",
      "opacity": 1.5
    }
  }
}
`;

function toUint8Array(value: Uint8Array | string): Uint8Array {
  return typeof value === 'string' ? textEncoder.encode(value) : value;
}

function buildPreviewFromValidation(
  validation: PackValidationResult,
  files: PackFileMap,
): {
  readonly themes: readonly PreviewThemeData[];
  readonly assets: Readonly<Record<string, PreviewAssetSource>>;
} {
  const themes: PreviewThemeData[] = validation.summary.themes.map((t) => ({
    id: t.id,
    label: t.label,
    mode: t.mode,
    seeds: t.seeds,
    syntax: t.syntax,
    wallpapers: t.wallpapers,
    contrast: t.contrast,
  }));

  const assets: Record<string, PreviewAssetSource> = {};
  for (const [assetPath, meta] of Object.entries(validation.summary.assets)) {
    const raw = files[assetPath];
    if (raw === undefined) continue;
    assets[assetPath] = {
      kind: meta.kind,
      animated: meta.animated,
      bytes: toUint8Array(raw),
    };
  }

  return { themes, assets };
}

function computeCanGenerateSubmission(
  allErrors: readonly ValidationIssue[],
  themeCount: number,
): boolean {
  if (themeCount === 0) return false;
  return allErrors.every((err) => err.code === 'MISSING_SUBMISSION_MANIFEST');
}

export function inspectVirtualFiles(
  slug: string,
  rawFiles: PackFileMap,
  preErrors: readonly ValidationIssue[] = [],
  sourceKind: 'folder' | 'paste' = 'folder',
): LocalPackInspection {
  const validation = validatePack(slug, rawFiles);
  const allErrors = [...preErrors, ...validation.errors];
  const { themes, assets } = buildPreviewFromValidation(validation, rawFiles);
  const plugin = validation.summary.plugin;

  return {
    sourceKind,
    slug,
    validation,
    preErrors,
    allErrors,
    canGenerateSubmission: computeCanGenerateSubmission(
      allErrors,
      themes.length,
    ),
    themes,
    assets,
    packDisplayName: plugin?.displayName ?? plugin?.name ?? slug,
    ...(plugin?.suggestedPrompts
      ? { suggestedPrompts: plugin.suggestedPrompts }
      : {}),
  };
}

export function inspectPastedThemeJsonc(rawText: string): LocalPackInspection {
  const preErrors: ValidationIssue[] = [];
  const trimmed = rawText.trim();

  if (trimmed.length === 0) {
    preErrors.push({
      code: 'EMPTY_PASTE',
      path: 'themes/pasted-theme.json',
      message: 'Paste a theme JSONC object (or load a sample) to validate.',
    });
  }

  const encodedBytes = textEncoder.encode(rawText);
  if (encodedBytes.byteLength > MAX_PASTE_BYTES) {
    preErrors.push({
      code: 'PASTE_SIZE_EXCEEDED',
      path: 'themes/pasted-theme.json',
      message: `Pasted theme (${encodedBytes.byteLength} bytes) exceeds the ${MAX_PASTE_BYTES} byte (64 KiB) limit.`,
    });
    const validation = validatePack('local-preview', {
      'plugin.json': JSON.stringify({
        name: 'local-preview',
        description: 'Local /inspect theme preview.',
      }),
      'submission.json': JSON.stringify({
        schemaVersion: 1,
        license: 'MIT',
        tags: ['custom'],
      }),
    });
    return {
      sourceKind: 'paste',
      slug: 'local-preview',
      validation,
      preErrors,
      allErrors: [...preErrors, ...validation.errors],
      canGenerateSubmission: false,
      themes: [],
      assets: {},
      packDisplayName: 'Local Preview',
    };
  }

  if (preErrors.length > 0) {
    const emptyValidation = validatePack('local-preview', {});
    return {
      sourceKind: 'paste',
      slug: 'local-preview',
      validation: emptyValidation,
      preErrors,
      allErrors: preErrors,
      canGenerateSubmission: false,
      themes: [],
      assets: {},
      packDisplayName: 'Local Preview',
    };
  }

  const virtualFiles: PackFileMap = {
    'plugin.json': JSON.stringify({
      name: 'local-preview',
      displayName: 'Local Preview',
      description: 'Local single-theme JSONC preview in /inspect.',
    }),
    'submission.json': JSON.stringify({
      schemaVersion: 1,
      license: 'MIT',
      tags: ['custom'],
    }),
    'themes/pasted-theme.json': encodedBytes,
  };

  return inspectVirtualFiles('local-preview', virtualFiles, [], 'paste');
}

function getPreReadByteLimit(
  kind:
    | 'plugin-manifest'
    | 'submission-manifest'
    | 'theme'
    | 'asset'
    | 'readme'
    | 'license',
  extension: string | undefined,
): number {
  if (kind === 'asset') {
    return extension === '.svg'
      ? SIZE_LIMITS.MAX_SVG_BYTES
      : SIZE_LIMITS.MAX_RASTER_BYTES;
  }
  if (kind === 'readme' || kind === 'license') {
    return MAX_DOC_FILE_BYTES;
  }
  return SIZE_LIMITS.MAX_THEME_JSON_BYTES;
}

function findSkippedDir(relPath: string): string | null {
  const segments = relPath.split('/');
  for (let i = 0; i < segments.length - 1; i += 1) {
    const seg = segments[i];
    if (seg && SKIPPED_DIR_NAMES.has(seg.toLowerCase())) {
      return seg;
    }
  }
  return null;
}

function findOsMetadataFile(relPath: string): string | null {
  const segments = relPath.split('/');
  const baseName = segments[segments.length - 1] ?? '';
  if (OS_METADATA_FILENAMES.has(baseName.toLowerCase())) {
    return baseName;
  }
  return null;
}

function hasRawPathHazard(rawPath: string): boolean {
  return (
    rawPath.includes('\\') ||
    rawPath.includes('\0') ||
    rawPath.startsWith('/') ||
    rawPath.split('/').some((seg) => seg === '..')
  );
}

function stripCommonRootFolder(
  entries: readonly DroppedFileEntry[],
  fallbackSlug: string,
): {
  readonly slug: string;
  readonly normalized: ReadonlyArray<{
    readonly entry: DroppedFileEntry;
    readonly relPath: string;
  }>;
} {
  if (entries.length === 0) {
    return { slug: fallbackSlug, normalized: [] };
  }

  let commonRoot: string | null = null;
  let allShareRoot = true;

  for (const entry of entries) {
    const raw = entry.relativePath;
    if (hasRawPathHazard(raw)) {
      allShareRoot = false;
      break;
    }
    const slashIdx = raw.indexOf('/');
    if (slashIdx <= 0) {
      allShareRoot = false;
      break;
    }
    const first = raw.slice(0, slashIdx);
    if (PACK_ROOT_DIRS.has(first)) {
      allShareRoot = false;
      break;
    }
    if (commonRoot === null) {
      commonRoot = first;
    } else if (commonRoot !== first) {
      allShareRoot = false;
      break;
    }
  }

  if (allShareRoot && commonRoot !== null) {
    const prefixLen = commonRoot.length + 1;
    return {
      slug: commonRoot,
      normalized: entries.map((entry) => ({
        entry,
        relPath: entry.relativePath.slice(prefixLen),
      })),
    };
  }

  return {
    slug: fallbackSlug,
    normalized: entries.map((entry) => ({
      entry,
      relPath: entry.relativePath,
    })),
  };
}

export async function inspectDroppedEntries(
  entries: readonly DroppedFileEntry[],
  fallbackSlug = 'my-theme-pack',
): Promise<LocalPackInspection> {
  const preErrors: ValidationIssue[] = [];

  if (entries.length === 0) {
    preErrors.push({
      code: 'EMPTY_DROP',
      message:
        'No files were found. Drop a plugin folder or choose a directory.',
    });
    return inspectVirtualFiles(fallbackSlug, {}, preErrors, 'folder');
  }

  const { slug, normalized } = stripCommonRootFolder(entries, fallbackSlug);
  const fileMap: Record<string, Uint8Array | string> = {};
  const reportedSkippedDirs = new Set<string>();

  let acceptedCount = 0;
  let totalBytes = 0;
  let fileCapExceeded = false;
  let packCapExceeded = false;

  for (const { entry, relPath } of normalized) {
    const skippedDir = findSkippedDir(relPath);
    if (skippedDir) {
      const key = skippedDir.toLowerCase();
      if (!reportedSkippedDirs.has(key)) {
        reportedSkippedDirs.add(key);
        preErrors.push({
          code: 'DISALLOWED_PATH',
          path: `${skippedDir}/`,
          message: `Skipped "${skippedDir}/" directory without reading it. Remove "${skippedDir}/" before submitting your pack.`,
        });
      }
      continue;
    }

    const osJunkName = findOsMetadataFile(relPath);
    if (osJunkName) {
      preErrors.push({
        code: 'OS_METADATA_FILE',
        path: relPath,
        message: `Skipped OS metadata file "${relPath}" without reading it. Remove "${osJunkName}" before submitting your pack.`,
      });
      continue;
    }

    acceptedCount += 1;
    if (acceptedCount > MAX_DROPPED_FILES) {
      if (!fileCapExceeded) {
        fileCapExceeded = true;
        preErrors.push({
          code: 'FILE_COUNT_EXCEEDED',
          message: `Folder exceeds the ${MAX_DROPPED_FILES}-file browser intake limit. Remove unused files before inspecting.`,
        });
      }
      continue;
    }

    const classified = classifyPackFilePath(relPath);
    if (!classified.ok) {
      // Pass empty bytes so validatePack reports exact path/allowlist error without reading untrusted binaries
      fileMap[relPath] = new Uint8Array(0);
      continue;
    }

    const perFileLimit = getPreReadByteLimit(
      classified.kind,
      classified.extension,
    );
    if (entry.size > perFileLimit) {
      const code =
        classified.kind === 'asset'
          ? 'ASSET_SIZE_EXCEEDED'
          : classified.kind === 'theme'
            ? 'THEME_SIZE_EXCEEDED'
            : 'MANIFEST_SIZE_EXCEEDED';
      preErrors.push({
        code,
        path: relPath,
        message: `File "${relPath}" (${entry.size} bytes) exceeds the ${perFileLimit} byte limit (skipped before loading into memory).`,
      });
      continue;
    }

    if (totalBytes + entry.size > SIZE_LIMITS.MAX_PACK_TOTAL_BYTES) {
      if (!packCapExceeded) {
        packCapExceeded = true;
        preErrors.push({
          code: 'PACK_SIZE_EXCEEDED',
          path: relPath,
          message: `Total pack size exceeds the ${SIZE_LIMITS.MAX_PACK_TOTAL_BYTES} byte (20 MiB) cap (remaining files skipped before reading).`,
        });
      }
      continue;
    }

    const bytes = await entry.readBytes();
    if (bytes.byteLength > perFileLimit) {
      const code =
        classified.kind === 'asset'
          ? 'ASSET_SIZE_EXCEEDED'
          : classified.kind === 'theme'
            ? 'THEME_SIZE_EXCEEDED'
            : 'MANIFEST_SIZE_EXCEEDED';
      preErrors.push({
        code,
        path: relPath,
        message: `File "${relPath}" (${bytes.byteLength} bytes) exceeds the ${perFileLimit} byte limit.`,
      });
      continue;
    }

    totalBytes += bytes.byteLength;
    if (totalBytes > SIZE_LIMITS.MAX_PACK_TOTAL_BYTES) {
      if (!packCapExceeded) {
        packCapExceeded = true;
        preErrors.push({
          code: 'PACK_SIZE_EXCEEDED',
          path: relPath,
          message: `Total pack size exceeds the ${SIZE_LIMITS.MAX_PACK_TOTAL_BYTES} byte (20 MiB) cap.`,
        });
      }
      break;
    }

    fileMap[relPath] = bytes;
  }

  return inspectVirtualFiles(slug, fileMap, preErrors, 'folder');
}

interface WebkitEntryLike {
  readonly isFile: boolean;
  readonly isDirectory: boolean;
  readonly name: string;
  readonly fullPath: string;
  file?: (
    success: (file: File) => void,
    error?: (err: DOMException) => void,
  ) => void;
  createReader?: () => {
    readEntries: (
      success: (entries: WebkitEntryLike[]) => void,
      error?: (err: DOMException) => void,
    ) => void;
  };
}

function readAllDirectoryEntries(
  dirEntry: WebkitEntryLike,
): Promise<WebkitEntryLike[]> {
  return new Promise((resolve) => {
    const reader = dirEntry.createReader?.();
    if (!reader) {
      resolve([]);
      return;
    }
    const collected: WebkitEntryLike[] = [];
    const readBatch = () => {
      reader.readEntries(
        (batch) => {
          if (batch.length === 0) {
            resolve(collected);
            return;
          }
          collected.push(...batch);
          if (collected.length > MAX_DROPPED_FILES + 32) {
            resolve(collected);
            return;
          }
          readBatch();
        },
        () => resolve(collected),
      );
    };
    readBatch();
  });
}

function getEntryFile(fileEntry: WebkitEntryLike): Promise<File | null> {
  return new Promise((resolve) => {
    if (!fileEntry.file) {
      resolve(null);
      return;
    }
    fileEntry.file(
      (file) => resolve(file),
      () => resolve(null),
    );
  });
}

export function selectFileListEntries(
  files: readonly DroppedFileEntry[],
): DroppedFileEntry[] {
  const selected: DroppedFileEntry[] = [];
  const seenSkippedDirs = new Set<string>();
  const seenOsMetadata = new Set<string>();
  let nonSkippedCount = 0;

  for (const entry of files) {
    const skippedDir = findSkippedDir(entry.relativePath);
    if (skippedDir) {
      const key = skippedDir.toLowerCase();
      if (!seenSkippedDirs.has(key)) {
        seenSkippedDirs.add(key);
        selected.push(entry);
      }
      continue;
    }

    const osJunk = findOsMetadataFile(entry.relativePath);
    if (osJunk) {
      const key = osJunk.toLowerCase();
      if (!seenOsMetadata.has(key)) {
        seenOsMetadata.add(key);
        selected.push(entry);
      }
      continue;
    }

    nonSkippedCount += 1;
    selected.push(entry);
    if (nonSkippedCount > MAX_DROPPED_FILES + 2) {
      break;
    }
  }

  return selected;
}

export async function collectFromFileList(
  fileList: FileList,
): Promise<LocalPackInspection> {
  const rawEntries: DroppedFileEntry[] = [];
  for (let i = 0; i < fileList.length; i += 1) {
    const file = fileList.item(i);
    if (!file) continue;
    const relativePath =
      file.webkitRelativePath && file.webkitRelativePath.length > 0
        ? file.webkitRelativePath
        : file.name;
    rawEntries.push({
      relativePath,
      size: file.size,
      readBytes: async () => new Uint8Array(await file.arrayBuffer()),
    });
  }
  return inspectDroppedEntries(selectFileListEntries(rawEntries));
}

export async function collectFromDataTransfer(
  dataTransfer: DataTransfer,
): Promise<LocalPackInspection> {
  const items = dataTransfer.items;
  const collectedEntries: DroppedFileEntry[] = [];
  const skippedDirErrors: ValidationIssue[] = [];
  const seenSkipped = new Set<string>();
  let usedWebkitEntries = false;

  const walkEntry = async (
    entry: WebkitEntryLike,
    prefix: string,
  ): Promise<void> => {
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;

    if (entry.isDirectory) {
      const lower = entry.name.toLowerCase();
      if (SKIPPED_DIR_NAMES.has(lower)) {
        if (!seenSkipped.has(lower)) {
          seenSkipped.add(lower);
          skippedDirErrors.push({
            code: 'DISALLOWED_PATH',
            path: `${entry.name}/`,
            message: `Skipped "${entry.name}/" directory without reading it. Remove "${entry.name}/" before submitting your pack.`,
          });
        }
        return;
      }

      const children = await readAllDirectoryEntries(entry);
      for (const child of children) {
        if (collectedEntries.length > MAX_DROPPED_FILES + 2) return;
        await walkEntry(child, relPath);
      }
      return;
    }

    if (entry.isFile) {
      if (collectedEntries.length > MAX_DROPPED_FILES + 2) return;
      const file = await getEntryFile(entry);
      if (!file) return;
      collectedEntries.push({
        relativePath: relPath,
        size: file.size,
        readBytes: async () => new Uint8Array(await file.arrayBuffer()),
      });
    }
  };

  if (items && items.length > 0) {
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item?.kind !== 'file') continue;
      const getter = (
        item as DataTransferItem & {
          webkitGetAsEntry?: () => WebkitEntryLike | null;
        }
      ).webkitGetAsEntry;
      const entry = typeof getter === 'function' ? getter.call(item) : null;
      if (entry) {
        usedWebkitEntries = true;
        await walkEntry(entry, '');
      }
    }
  }

  if (!usedWebkitEntries && dataTransfer.files.length > 0) {
    return collectFromFileList(dataTransfer.files);
  }

  const inspection = await inspectDroppedEntries(collectedEntries);
  if (skippedDirErrors.length === 0) {
    return inspection;
  }

  const mergedPre = [...skippedDirErrors, ...inspection.preErrors];
  const mergedAll = [...mergedPre, ...inspection.validation.errors];
  return {
    ...inspection,
    preErrors: mergedPre,
    allErrors: mergedAll,
    canGenerateSubmission: computeCanGenerateSubmission(
      mergedAll,
      inspection.themes.length,
    ),
  };
}
