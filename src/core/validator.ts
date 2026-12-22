/**
 * Pure virtual-file-map Theme Pack validator shared identically by Node CI
 * (`scripts/validate-packs.ts`) and browser `/inspect`.
 *
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

import {
  type ParseError,
  parse as parseJsonc,
  printParseErrorCode,
} from 'jsonc-parser';
import { z } from 'zod';
import {
  type ContrastSeedInput,
  evaluateThemeContrast,
  isHexColor,
  isOpaqueHexColor,
  type ThemeContrastReport,
  type ThemeMode,
} from './contrast';
import { type SupportedSpdxId, validateLicense } from './licenses';
import { type RasterFormat, verifyRasterAsset } from './magic-bytes';
import {
  assertSafeAssetPath,
  classifyPackFilePath,
  isValidPackSlug,
} from './paths';
import {
  CORE_SEED_KEYS,
  EXTRA_SEED_KEYS,
  RESERVED_LABELS,
  SIZE_LIMITS,
  SYNTAX_TOKEN_KEYS,
} from './spec';
import { auditSvgBytes } from './svg-audit';

export type PackFileMap = Readonly<Record<string, Uint8Array | string>>;

export interface ValidationIssue {
  readonly code: string;
  readonly message: string;
  readonly path?: string;
}

export type WallpaperRendering = 'auto' | 'pixelated';

export interface ValidatedWallpaperSlot {
  readonly src: string;
  readonly rendering: WallpaperRendering;
  readonly opacity: number;
}

export interface ValidatedWallpapers {
  readonly home?: ValidatedWallpaperSlot;
  readonly chat?: ValidatedWallpaperSlot;
  readonly chatColumn?: ValidatedWallpaperSlot;
}

export interface ValidatedThemeSummary {
  readonly filePath: string;
  readonly id: string;
  readonly label: string;
  readonly mode: ThemeMode;
  readonly bytes: number;
  readonly seeds: Readonly<Record<string, string>>;
  readonly syntax: Readonly<Record<string, string>>;
  readonly wallpapers: ValidatedWallpapers;
  readonly animated: boolean;
  readonly contrast: ThemeContrastReport;
}

export interface ValidatedAssetSummary {
  readonly bytes: number;
  readonly kind: 'svg' | RasterFormat;
  readonly animated: boolean;
  readonly referenced: boolean;
}

export interface ValidatedPluginManifest {
  readonly name: string;
  readonly description: string;
  readonly displayName?: string;
  readonly version?: string;
  readonly author?: string | { readonly name: string; readonly url?: string };
  readonly homepage?: string;
  readonly repository?: string | { readonly type: 'git'; readonly url: string };
  readonly logo?: string;
  readonly suggestedPrompts?: readonly string[];
}

export interface ValidatedSubmissionManifest {
  readonly schemaVersion: 1;
  readonly license: SupportedSpdxId;
  readonly bundleEligible: boolean;
  readonly tags: readonly string[];
  readonly testedOn?: {
    readonly desktopAppVersion?: string;
    readonly cliCompatible?: boolean;
  };
}

export interface PackValidationSummary {
  readonly slug: string;
  readonly totalBytes: number;
  readonly fileCount: number;
  readonly plugin?: ValidatedPluginManifest;
  readonly submission?: ValidatedSubmissionManifest;
  readonly hasReadme: boolean;
  readonly licenseFile?: string;
  readonly hasWallpapers: boolean;
  readonly hasAnimatedAssets: boolean;
  readonly assets: Readonly<Record<string, ValidatedAssetSummary>>;
  readonly themes: readonly ValidatedThemeSummary[];
}

export interface PackValidationResult {
  readonly ok: boolean;
  readonly slug: string;
  readonly errors: readonly ValidationIssue[];
  readonly warnings: readonly ValidationIssue[];
  readonly summary: PackValidationSummary;
}

const textEncoder = new TextEncoder();

const RESERVED_BOTH_SET: ReadonlySet<string> = new Set(
  RESERVED_LABELS.both.map((label) => label.toLowerCase()),
);
const RESERVED_LIGHT_SET: ReadonlySet<string> = new Set(
  RESERVED_LABELS.light.map((label) => label.toLowerCase()),
);
const RESERVED_DARK_SET: ReadonlySet<string> = new Set(
  RESERVED_LABELS.dark.map((label) => label.toLowerCase()),
);

const nonEmptyTrimmedString = z
  .string()
  .refine((value) => value.trim().length > 0, {
    message: 'Value must be a non-empty string.',
  });

const httpsUrlSchema = z.string().refine(
  (value) => {
    const trimmed = value.trim();
    if (trimmed !== value) return false;
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'https:';
    } catch {
      return false;
    }
  },
  { message: 'URL must be a valid https:// URL.' },
);

const opaqueHexSchema = z.string().refine(isOpaqueHexColor, {
  message:
    'Core seed color must be opaque #rgb or #rrggbb hex (alpha #rrggbbaa is rejected because Antigravity silently drops it).',
});

const alphaCapableHexSchema = z.string().refine(isHexColor, {
  message: 'Color must be valid #rgb, #rrggbb, or #rrggbbaa hex.',
});

const pluginManifestSchema = z.strictObject({
  name: z.string().refine(isValidPackSlug, {
    message:
      'plugin.json "name" must be lowercase kebab-case (a-z, 0-9, "-") and <= 64 characters.',
  }),
  description: nonEmptyTrimmedString,
  displayName: nonEmptyTrimmedString.optional(),
  version: nonEmptyTrimmedString.optional(),
  author: z
    .union([
      nonEmptyTrimmedString,
      z.strictObject({
        name: nonEmptyTrimmedString,
        url: httpsUrlSchema.optional(),
      }),
    ])
    .optional(),
  homepage: httpsUrlSchema.optional(),
  repository: z
    .union([
      httpsUrlSchema,
      z.strictObject({
        type: z.literal('git'),
        url: httpsUrlSchema,
      }),
    ])
    .optional(),
  logo: nonEmptyTrimmedString.optional(),
  suggestedPrompts: z.array(nonEmptyTrimmedString).max(3).optional(),
  disabled: z.boolean().optional(),
});

const submissionManifestSchema = z.strictObject({
  schemaVersion: z.literal(1),
  license: nonEmptyTrimmedString,
  tags: z.array(nonEmptyTrimmedString.max(40)).max(20),
  testedOn: z
    .strictObject({
      desktopAppVersion: nonEmptyTrimmedString.optional(),
      cliCompatible: z.boolean().optional(),
    })
    .optional(),
});

const seedShape: Record<string, z.ZodTypeAny> = {};
for (const key of CORE_SEED_KEYS) {
  seedShape[key] = opaqueHexSchema.optional();
}
for (const key of EXTRA_SEED_KEYS) {
  seedShape[key] = alphaCapableHexSchema.optional();
}
const themeSeedsSchema = z.strictObject(seedShape);

const syntaxShape: Record<string, z.ZodTypeAny> = {};
for (const key of SYNTAX_TOKEN_KEYS) {
  syntaxShape[key] = alphaCapableHexSchema.optional();
}
const themeSyntaxSchema = z.strictObject(syntaxShape);

const wallpaperSlotSchema = z.strictObject({
  src: nonEmptyTrimmedString,
  rendering: z.enum(['auto', 'pixelated']).optional(),
  opacity: z
    .number()
    .finite()
    .gt(0, { message: 'Wallpaper opacity must be strictly greater than 0.' })
    .lte(1, { message: 'Wallpaper opacity must be <= 1.' })
    .optional(),
});

const themeWallpapersSchema = z.strictObject({
  home: wallpaperSlotSchema.optional(),
  chat: wallpaperSlotSchema.optional(),
  chatColumn: wallpaperSlotSchema.optional(),
});

const SAFE_THEME_ID_REGEX = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/;

const safeThemeIdSchema = z
  .string()
  .refine((value) => SAFE_THEME_ID_REGEX.test(value) && !value.includes('..'), {
    message:
      'Theme "id" must be 1..64 safe identifier characters (a-z, A-Z, 0-9, ".", "_", "-") with no ".." or slashes.',
  });

const themeFileSchema = z.strictObject({
  id: safeThemeIdSchema.optional(),
  label: nonEmptyTrimmedString.optional(),
  mode: z
    .string()
    .refine(
      (value) => {
        const lower = value.trim().toLowerCase();
        return lower === 'dark' || lower === 'light';
      },
      { message: 'Theme "mode" must be "dark" or "light".' },
    )
    .optional(),
  seeds: themeSeedsSchema.optional(),
  syntax: themeSyntaxSchema.optional(),
  wallpapers: themeWallpapersSchema.optional(),
});

function toBytes(content: Uint8Array | string): Uint8Array {
  return typeof content === 'string' ? textEncoder.encode(content) : content;
}

function decodeUtf8Strict(
  bytes: Uint8Array,
):
  | { readonly ok: true; readonly text: string }
  | { readonly ok: false; readonly error: string } {
  try {
    return {
      ok: true,
      text: new TextDecoder('utf-8', { fatal: true }).decode(bytes),
    };
  } catch {
    return { ok: false, error: 'File is not valid UTF-8.' };
  }
}

function parseJsoncObject(
  bytes: Uint8Array,
):
  | { readonly ok: true; readonly value: Record<string, unknown> }
  | { readonly ok: false; readonly error: string } {
  const decoded = decodeUtf8Strict(bytes);
  if (!decoded.ok) {
    return decoded;
  }

  const parseErrors: ParseError[] = [];
  const parsed: unknown = parseJsonc(decoded.text, parseErrors, {
    allowTrailingComma: true,
    disallowComments: false,
  });

  if (parseErrors.length > 0) {
    const first = parseErrors[0];
    const detail = first
      ? `${printParseErrorCode(first.error)} at offset ${first.offset}`
      : 'syntax error';
    return { ok: false, error: `Invalid JSONC (${detail}).` };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return {
      ok: false,
      error: 'JSONC document root must be a JSON object.',
    };
  }

  return { ok: true, value: parsed as Record<string, unknown> };
}

function pushZodIssues(
  errors: ValidationIssue[],
  code: string,
  filePath: string,
  zodError: z.ZodError,
): void {
  for (const issue of zodError.issues) {
    const fieldPath = issue.path.length > 0 ? `${issue.path.join('.')}: ` : '';
    errors.push({
      code,
      path: filePath,
      message: `${fieldPath}${issue.message}`,
    });
  }
}

function isReservedBuiltInLabel(label: string, mode: ThemeMode): boolean {
  const lower = label.trim().toLowerCase();
  if (RESERVED_BOTH_SET.has(lower)) {
    return true;
  }
  return mode === 'light'
    ? RESERVED_LIGHT_SET.has(lower)
    : RESERVED_DARK_SET.has(lower);
}

function filterDefinedRecord(
  obj: Readonly<Record<string, unknown>> | undefined,
): Record<string, string> {
  const result: Record<string, string> = {};
  if (!obj) return result;
  for (const [key, value] of Object.entries(obj)) {
    if (typeof value === 'string') {
      result[key] = value;
    }
  }
  return result;
}

export function validatePack(
  slug: string,
  files: PackFileMap,
): PackValidationResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];

  if (!isValidPackSlug(slug)) {
    errors.push({
      code: 'INVALID_PACK_SLUG',
      message: `Pack slug "${slug}" must be lowercase kebab-case (a-z, 0-9, "-") and <= 64 characters.`,
    });
  }

  const fileEntries = Object.entries(files);
  const seenLowerPaths = new Map<string, string>();
  let totalBytes = 0;

  let pluginBytes: Uint8Array | undefined;
  let submissionBytes: Uint8Array | undefined;
  let hasReadme = false;
  let licenseFile: string | undefined;
  const themeFiles: Array<{
    readonly path: string;
    readonly bytes: Uint8Array;
  }> = [];
  const assetFiles = new Map<
    string,
    { readonly bytes: Uint8Array; readonly extension: string }
  >();

  for (const [rawPath, rawContent] of fileEntries) {
    const bytes = toBytes(rawContent);
    totalBytes += bytes.byteLength;

    const lowerPath = rawPath.toLowerCase();
    const existingCase = seenLowerPaths.get(lowerPath);
    if (existingCase && existingCase !== rawPath) {
      errors.push({
        code: 'CASE_PATH_COLLISION',
        path: rawPath,
        message: `Path "${rawPath}" collides case-insensitively with "${existingCase}" (unsafe on Windows/macOS).`,
      });
    } else {
      seenLowerPaths.set(lowerPath, rawPath);
    }

    const classified = classifyPackFilePath(rawPath);
    if (!classified.ok) {
      errors.push({
        code: classified.code,
        path: rawPath,
        message: classified.error,
      });
      continue;
    }

    switch (classified.kind) {
      case 'plugin-manifest':
        pluginBytes = bytes;
        break;
      case 'submission-manifest':
        submissionBytes = bytes;
        break;
      case 'readme':
        hasReadme = true;
        break;
      case 'license':
        licenseFile = classified.path;
        break;
      case 'theme':
        themeFiles.push({ path: classified.path, bytes });
        break;
      case 'asset':
        assetFiles.set(classified.path, {
          bytes,
          extension: classified.extension ?? '',
        });
        break;
    }
  }

  if (totalBytes > SIZE_LIMITS.MAX_PACK_TOTAL_BYTES) {
    errors.push({
      code: 'PACK_SIZE_EXCEEDED',
      message: `Total pack size (${totalBytes} bytes) exceeds the ${SIZE_LIMITS.MAX_PACK_TOTAL_BYTES} byte (20 MiB) cap.`,
    });
  }

  // Audit every asset in assets/ (independent of manifest errors so all issues surface in one pass)
  const assetMeta = new Map<
    string,
    {
      bytes: number;
      kind: 'svg' | RasterFormat;
      animated: boolean;
      referenced: boolean;
    }
  >();

  const sortedAssetPaths = Array.from(assetFiles.keys()).sort();
  for (const assetPath of sortedAssetPaths) {
    const entry = assetFiles.get(assetPath);
    if (!entry) continue;

    if (entry.extension === '.svg') {
      if (entry.bytes.byteLength > SIZE_LIMITS.MAX_SVG_BYTES) {
        errors.push({
          code: 'ASSET_SIZE_EXCEEDED',
          path: assetPath,
          message: `SVG asset "${assetPath}" (${entry.bytes.byteLength} bytes) exceeds the ${SIZE_LIMITS.MAX_SVG_BYTES} byte (512 KiB) limit.`,
        });
        continue;
      }
      const svgResult = auditSvgBytes(entry.bytes);
      if (!svgResult.ok) {
        errors.push({
          code: `SVG_${svgResult.code}`,
          path: assetPath,
          message: svgResult.error,
        });
      } else {
        assetMeta.set(assetPath, {
          bytes: entry.bytes.byteLength,
          kind: 'svg',
          animated: svgResult.animated,
          referenced: false,
        });
      }
    } else {
      if (entry.bytes.byteLength > SIZE_LIMITS.MAX_RASTER_BYTES) {
        errors.push({
          code: 'ASSET_SIZE_EXCEEDED',
          path: assetPath,
          message: `Raster asset "${assetPath}" (${entry.bytes.byteLength} bytes) exceeds the ${SIZE_LIMITS.MAX_RASTER_BYTES} byte (4 MiB) limit.`,
        });
        continue;
      }
      const rasterResult = verifyRasterAsset(assetPath, entry.bytes);
      if (!rasterResult.ok) {
        errors.push({
          code: `RASTER_${rasterResult.code}`,
          path: assetPath,
          message: rasterResult.error,
        });
      } else {
        assetMeta.set(assetPath, {
          bytes: entry.bytes.byteLength,
          kind: rasterResult.format,
          animated: rasterResult.animated,
          referenced: false,
        });
      }
    }
  }

  // Parse & validate plugin.json
  let validatedPlugin: ValidatedPluginManifest | undefined;
  if (!pluginBytes) {
    errors.push({
      code: 'MISSING_PLUGIN_MANIFEST',
      path: 'plugin.json',
      message: 'Required file "plugin.json" is missing.',
    });
  } else if (pluginBytes.byteLength > SIZE_LIMITS.MAX_THEME_JSON_BYTES) {
    errors.push({
      code: 'MANIFEST_SIZE_EXCEEDED',
      path: 'plugin.json',
      message: `plugin.json (${pluginBytes.byteLength} bytes) exceeds the ${SIZE_LIMITS.MAX_THEME_JSON_BYTES} byte (64 KiB) manifest limit.`,
    });
  } else {
    const parsed = parseJsoncObject(pluginBytes);
    if (!parsed.ok) {
      errors.push({
        code: 'INVALID_JSONC',
        path: 'plugin.json',
        message: parsed.error,
      });
    } else {
      const checked = pluginManifestSchema.safeParse(parsed.value);
      if (!checked.success) {
        pushZodIssues(
          errors,
          'INVALID_PLUGIN_MANIFEST',
          'plugin.json',
          checked.error,
        );
      } else {
        const data = checked.data;
        if (data.disabled === true) {
          errors.push({
            code: 'PLUGIN_DISABLED',
            path: 'plugin.json',
            message:
              'Submitted theme packs must not set "disabled": true in plugin.json.',
          });
        }

        if (data.logo !== undefined) {
          const safeLogo = assertSafeAssetPath(data.logo);
          if (!safeLogo.ok) {
            errors.push({
              code: 'INVALID_ASSET_PATH',
              path: 'plugin.json',
              message: `plugin.json logo: ${safeLogo.error}`,
            });
          } else if (!assetFiles.has(safeLogo.path)) {
            errors.push({
              code: 'MISSING_ASSET',
              path: 'plugin.json',
              message: `plugin.json logo references "${safeLogo.path}", which does not exist in the pack.`,
            });
          } else {
            const meta = assetMeta.get(safeLogo.path);
            if (meta) {
              meta.referenced = true;
            }
          }
        }

        validatedPlugin = {
          name: data.name,
          description: data.description,
          ...(data.displayName !== undefined
            ? { displayName: data.displayName }
            : {}),
          ...(data.version !== undefined ? { version: data.version } : {}),
          ...(data.author !== undefined ? { author: data.author } : {}),
          ...(data.homepage !== undefined ? { homepage: data.homepage } : {}),
          ...(data.repository !== undefined
            ? { repository: data.repository }
            : {}),
          ...(data.logo !== undefined ? { logo: data.logo } : {}),
          ...(data.suggestedPrompts !== undefined
            ? { suggestedPrompts: data.suggestedPrompts }
            : {}),
        };
      }
    }
  }

  // Parse & validate submission.json
  let validatedSubmission: ValidatedSubmissionManifest | undefined;
  if (!submissionBytes) {
    errors.push({
      code: 'MISSING_SUBMISSION_MANIFEST',
      path: 'submission.json',
      message: 'Required file "submission.json" is missing.',
    });
  } else if (submissionBytes.byteLength > SIZE_LIMITS.MAX_THEME_JSON_BYTES) {
    errors.push({
      code: 'MANIFEST_SIZE_EXCEEDED',
      path: 'submission.json',
      message: `submission.json (${submissionBytes.byteLength} bytes) exceeds the ${SIZE_LIMITS.MAX_THEME_JSON_BYTES} byte (64 KiB) manifest limit.`,
    });
  } else {
    const parsed = parseJsoncObject(submissionBytes);
    if (!parsed.ok) {
      errors.push({
        code: 'INVALID_JSONC',
        path: 'submission.json',
        message: parsed.error,
      });
    } else {
      const checked = submissionManifestSchema.safeParse(parsed.value);
      if (!checked.success) {
        pushZodIssues(
          errors,
          'INVALID_SUBMISSION_MANIFEST',
          'submission.json',
          checked.error,
        );
      } else {
        const licenseCheck = validateLicense(checked.data.license);
        if (!licenseCheck.ok) {
          errors.push({
            code: 'INVALID_LICENSE',
            path: 'submission.json',
            message: licenseCheck.error,
          });
        } else {
          validatedSubmission = {
            schemaVersion: checked.data.schemaVersion,
            license: licenseCheck.license,
            bundleEligible: licenseCheck.bundleEligible,
            tags: checked.data.tags,
            ...(checked.data.testedOn !== undefined
              ? { testedOn: checked.data.testedOn }
              : {}),
          };
        }
      }
    }
  }

  // Validate theme count (1..32)
  themeFiles.sort((a, b) => a.path.localeCompare(b.path));
  if (
    themeFiles.length === 0 ||
    themeFiles.length > SIZE_LIMITS.MAX_THEMES_PER_PLUGIN
  ) {
    errors.push({
      code: 'THEME_COUNT_INVALID',
      message: `Pack must contain between 1 and ${SIZE_LIMITS.MAX_THEMES_PER_PLUGIN} theme files under "themes/" (found ${themeFiles.length}).`,
    });
  }

  // Validate each themes/<id>.json
  const seenThemeIds = new Map<string, string>();
  const seenModeLabels = new Map<string, string>();
  const validatedThemes: ValidatedThemeSummary[] = [];

  for (const themeFile of themeFiles) {
    if (themeFile.bytes.byteLength > SIZE_LIMITS.MAX_THEME_JSON_BYTES) {
      errors.push({
        code: 'THEME_SIZE_EXCEEDED',
        path: themeFile.path,
        message: `Theme file "${themeFile.path}" (${themeFile.bytes.byteLength} bytes) exceeds the ${SIZE_LIMITS.MAX_THEME_JSON_BYTES} byte (64 KiB) limit.`,
      });
      continue;
    }

    const parsed = parseJsoncObject(themeFile.bytes);
    if (!parsed.ok) {
      errors.push({
        code: 'INVALID_JSONC',
        path: themeFile.path,
        message: parsed.error,
      });
      continue;
    }

    const checked = themeFileSchema.safeParse(parsed.value);
    if (!checked.success) {
      pushZodIssues(errors, 'INVALID_THEME', themeFile.path, checked.error);
      continue;
    }

    const data = checked.data;
    const fileStem = themeFile.path.slice(
      'themes/'.length,
      themeFile.path.length - '.json'.length,
    );
    const id = (data.id ?? fileStem).trim();
    if (!SAFE_THEME_ID_REGEX.test(id) || id.includes('..')) {
      errors.push({
        code: 'INVALID_THEME',
        path: themeFile.path,
        message: `Resolved theme id "${id}" must be 1..64 safe identifier characters with no ".." or slashes.`,
      });
      continue;
    }
    const label = (data.label ?? id).trim();
    const mode: ThemeMode =
      data.mode?.trim().toLowerCase() === 'light' ? 'light' : 'dark';

    const existingIdFile = seenThemeIds.get(id);
    if (existingIdFile) {
      errors.push({
        code: 'DUPLICATE_THEME_ID',
        path: themeFile.path,
        message: `Duplicate theme id "${id}" (already declared in "${existingIdFile}").`,
      });
    } else {
      seenThemeIds.set(id, themeFile.path);
    }

    const modeLabelKey = `${mode}:${label.toLowerCase()}`;
    const existingLabelFile = seenModeLabels.get(modeLabelKey);
    if (existingLabelFile) {
      errors.push({
        code: 'DUPLICATE_THEME_LABEL',
        path: themeFile.path,
        message: `Duplicate theme label "${label}" for "${mode}" mode (already declared in "${existingLabelFile}").`,
      });
    } else {
      seenModeLabels.set(modeLabelKey, themeFile.path);
    }

    if (isReservedBuiltInLabel(label, mode)) {
      errors.push({
        code: 'RESERVED_THEME_LABEL',
        path: themeFile.path,
        message: `Theme label "${label}" is a reserved Antigravity built-in preset name for "${mode}" mode.`,
      });
    }

    const wallpapersOut: {
      home?: ValidatedWallpaperSlot;
      chat?: ValidatedWallpaperSlot;
      chatColumn?: ValidatedWallpaperSlot;
    } = {};
    let themeAnimated = false;

    const slots = ['home', 'chat', 'chatColumn'] as const;
    for (const slot of slots) {
      const slotValue = data.wallpapers?.[slot];
      if (!slotValue) continue;

      const safeRef = assertSafeAssetPath(slotValue.src);
      if (!safeRef.ok) {
        errors.push({
          code: 'INVALID_ASSET_PATH',
          path: themeFile.path,
          message: `wallpapers.${slot}.src: ${safeRef.error}`,
        });
        continue;
      }

      if (!assetFiles.has(safeRef.path)) {
        errors.push({
          code: 'MISSING_ASSET',
          path: themeFile.path,
          message: `wallpapers.${slot}.src references "${safeRef.path}", which does not exist in the pack.`,
        });
        continue;
      }

      const meta = assetMeta.get(safeRef.path);
      if (meta) {
        meta.referenced = true;
        if (meta.animated) {
          themeAnimated = true;
        }
      }

      wallpapersOut[slot] = {
        src: safeRef.path,
        rendering: slotValue.rendering ?? 'auto',
        opacity: slotValue.opacity ?? 1,
      };
    }

    const seeds = filterDefinedRecord(data.seeds);
    const syntax = filterDefinedRecord(data.syntax);
    const contrast = evaluateThemeContrast(
      seeds as ContrastSeedInput,
      syntax,
      mode,
    );

    for (const warningText of contrast.warnings) {
      warnings.push({
        code: 'LOW_CONTRAST',
        path: themeFile.path,
        message: warningText,
      });
    }

    validatedThemes.push({
      filePath: themeFile.path,
      id,
      label,
      mode,
      bytes: themeFile.bytes.byteLength,
      seeds,
      syntax,
      wallpapers: wallpapersOut,
      animated: themeAnimated,
      contrast,
    });
  }

  validatedThemes.sort((a, b) => a.id.localeCompare(b.id));

  // Soft warning for unreferenced orphan files in assets/
  const assetsRecord: Record<string, ValidatedAssetSummary> = {};
  let hasAnimatedAssets = false;
  for (const [assetPath, meta] of assetMeta.entries()) {
    assetsRecord[assetPath] = { ...meta };
    if (meta.animated) {
      hasAnimatedAssets = true;
    }
    if (!meta.referenced) {
      warnings.push({
        code: 'ORPHAN_ASSET',
        path: assetPath,
        message: `Asset "${assetPath}" is not referenced by plugin.json logo or any theme wallpaper.`,
      });
    }
  }

  const hasWallpapers = validatedThemes.some(
    (theme) =>
      theme.wallpapers.home !== undefined ||
      theme.wallpapers.chat !== undefined ||
      theme.wallpapers.chatColumn !== undefined,
  );

  return {
    ok: errors.length === 0,
    slug,
    errors,
    warnings,
    summary: {
      slug,
      totalBytes,
      fileCount: fileEntries.length,
      ...(validatedPlugin ? { plugin: validatedPlugin } : {}),
      ...(validatedSubmission ? { submission: validatedSubmission } : {}),
      hasReadme,
      ...(licenseFile ? { licenseFile } : {}),
      hasWallpapers,
      hasAnimatedAssets,
      assets: assetsRecord,
      themes: validatedThemes,
    },
  };
}

export function validateGlobalPluginNames(
  packs: readonly { readonly slug: string; readonly pluginName: string }[],
): ValidationIssue[] {
  const seen = new Map<string, string>();
  const issues: ValidationIssue[] = [];

  for (const pack of packs) {
    const normalized = pack.pluginName.trim().toLowerCase();
    const firstSlug = seen.get(normalized);
    if (firstSlug) {
      issues.push({
        code: 'GLOBAL_PLUGIN_NAME_COLLISION',
        path: pack.slug,
        message: `Duplicate global plugin.json name "${pack.pluginName}" declared by packs "${firstSlug}" and "${pack.slug}".`,
      });
    } else {
      seen.set(normalized, pack.slug);
    }
  }

  return issues;
}
