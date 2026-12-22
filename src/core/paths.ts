/**
 * Pure POSIX relative path guard, Zip-Slip blocker, and strict pack file allowlist.
 *
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

import { ALLOWED_ASSET_EXTENSIONS, MAX_PACK_SLUG_LENGTH } from './spec';

export type PathErrorCode =
  | 'EMPTY_PATH'
  | 'INVALID_CHAR'
  | 'ABSOLUTE_OR_URL'
  | 'TRAVERSAL'
  | 'DISALLOWED_PATH';

export type PathResult =
  | { readonly ok: true; readonly path: string }
  | {
      readonly ok: false;
      readonly code: PathErrorCode;
      readonly error: string;
    };

export type PackFileKind =
  | 'plugin-manifest'
  | 'submission-manifest'
  | 'theme'
  | 'asset'
  | 'readme'
  | 'license';

export type PackFileClassification =
  | {
      readonly ok: true;
      readonly path: string;
      readonly kind: PackFileKind;
      readonly extension?: string;
    }
  | {
      readonly ok: false;
      readonly code: PathErrorCode;
      readonly error: string;
    };

const PACK_SLUG_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const ENCODED_TRAVERSAL_REGEX = /%(?:2e|2f|5c|00)/i;
const UNSAFE_FILENAME_CHAR_REGEX = /[<>"|?*#]/;
const WINDOWS_RESERVED_NAME_REGEX =
  /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i;
const ALLOWED_ASSET_EXT_SET: ReadonlySet<string> = new Set(
  ALLOWED_ASSET_EXTENSIONS,
);
const ALLOWED_LICENSE_FILES: ReadonlySet<string> = new Set([
  'LICENSE',
  'LICENSE.md',
  'LICENSE.txt',
]);

function hasControlOrBidiChar(value: string): boolean {
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (
      code <= 0x1f ||
      code === 0x7f ||
      (code >= 0x202a && code <= 0x202e) ||
      (code >= 0x2066 && code <= 0x2069)
    ) {
      return true;
    }
  }
  return false;
}

export function isValidPackSlug(slug: string): boolean {
  return (
    slug.length > 0 &&
    slug.length <= MAX_PACK_SLUG_LENGTH &&
    PACK_SLUG_REGEX.test(slug)
  );
}

export function normalizeSafeRelativePath(rawPath: string): PathResult {
  if (rawPath.trim().length === 0) {
    return {
      ok: false,
      code: 'EMPTY_PATH',
      error: 'Path must not be empty.',
    };
  }

  if (rawPath !== rawPath.trim()) {
    return {
      ok: false,
      code: 'INVALID_CHAR',
      error: `Path "${rawPath}" must not have leading or trailing whitespace.`,
    };
  }

  if (hasControlOrBidiChar(rawPath)) {
    return {
      ok: false,
      code: 'INVALID_CHAR',
      error:
        'Path contains forbidden NUL, ASCII control, or Unicode BiDi override characters.',
    };
  }

  if (rawPath.includes('\\')) {
    return {
      ok: false,
      code: 'INVALID_CHAR',
      error: `Path "${rawPath}" uses backslashes. Use canonical POSIX forward slashes (e.g., "assets/bg.svg").`,
    };
  }

  if (
    rawPath.startsWith('/') ||
    rawPath.startsWith('~') ||
    rawPath.includes(':')
  ) {
    return {
      ok: false,
      code: 'ABSOLUTE_OR_URL',
      error: `Path "${rawPath}" must be a pack-relative POSIX path, not an absolute path, drive path, or URL.`,
    };
  }

  if (UNSAFE_FILENAME_CHAR_REGEX.test(rawPath)) {
    return {
      ok: false,
      code: 'INVALID_CHAR',
      error: `Path "${rawPath}" contains characters unsafe for Windows extraction or CDN URLs (<, >, ", |, ?, *, #).`,
    };
  }

  if (rawPath.endsWith('/')) {
    return {
      ok: false,
      code: 'TRAVERSAL',
      error: `Path "${rawPath}" must point to a file and must not end with "/".`,
    };
  }

  if (ENCODED_TRAVERSAL_REGEX.test(rawPath)) {
    return {
      ok: false,
      code: 'TRAVERSAL',
      error: `Path "${rawPath}" contains forbidden percent-encoded traversal or separator sequences.`,
    };
  }

  const segments = rawPath.split('/');
  for (const segment of segments) {
    if (segment === '') {
      return {
        ok: false,
        code: 'TRAVERSAL',
        error: `Path "${rawPath}" contains empty "//" segments.`,
      };
    }

    if (segment === '.') {
      const stripped = rawPath.replace(/^(?:\.\/)+/, '');
      const suggestion =
        stripped.length > 0 && stripped !== rawPath
          ? stripped
          : 'assets/bg.svg';
      return {
        ok: false,
        code: 'TRAVERSAL',
        error: `Path "${rawPath}" must not contain "." segments. Use a canonical pack-relative path like "${suggestion}".`,
      };
    }

    if (segment === '..') {
      return {
        ok: false,
        code: 'TRAVERSAL',
        error: `Path "${rawPath}" attempts parent-directory traversal ("..").`,
      };
    }

    if (segment.startsWith('.')) {
      return {
        ok: false,
        code: 'INVALID_CHAR',
        error: `Path "${rawPath}" must not contain hidden dot-prefixed segments ("${segment}").`,
      };
    }

    if (segment.endsWith('.') || segment.endsWith(' ')) {
      return {
        ok: false,
        code: 'INVALID_CHAR',
        error: `Path segment "${segment}" in "${rawPath}" must not end with a dot or space.`,
      };
    }

    if (WINDOWS_RESERVED_NAME_REGEX.test(segment)) {
      return {
        ok: false,
        code: 'INVALID_CHAR',
        error: `Path segment "${segment}" in "${rawPath}" uses a Windows-reserved device name.`,
      };
    }
  }

  return { ok: true, path: rawPath };
}

export function classifyPackFilePath(rawPath: string): PackFileClassification {
  const normalized = normalizeSafeRelativePath(rawPath);
  if (!normalized.ok) {
    return normalized;
  }

  const safePath = normalized.path;
  if (safePath === 'plugin.json') {
    return { ok: true, path: safePath, kind: 'plugin-manifest' };
  }
  if (safePath === 'submission.json') {
    return { ok: true, path: safePath, kind: 'submission-manifest' };
  }
  if (safePath === 'README.md') {
    return { ok: true, path: safePath, kind: 'readme' };
  }
  if (ALLOWED_LICENSE_FILES.has(safePath)) {
    return { ok: true, path: safePath, kind: 'license' };
  }

  const segments = safePath.split('/');
  const rootDir = segments[0];
  const fileName = segments[segments.length - 1] ?? '';

  if (rootDir === 'themes') {
    if (
      segments.length === 2 &&
      fileName.endsWith('.json') &&
      fileName.length > '.json'.length &&
      !fileName.startsWith('.')
    ) {
      return { ok: true, path: safePath, kind: 'theme', extension: '.json' };
    }
    return {
      ok: false,
      code: 'DISALLOWED_PATH',
      error: `Theme files must live directly under "themes/<id>.json" (got "${safePath}").`,
    };
  }

  if (rootDir === 'assets' && segments.length >= 2) {
    const dotIndex = fileName.lastIndexOf('.');
    if (dotIndex > 0) {
      const extension = fileName.slice(dotIndex);
      if (ALLOWED_ASSET_EXT_SET.has(extension)) {
        return { ok: true, path: safePath, kind: 'asset', extension };
      }
    }
    return {
      ok: false,
      code: 'DISALLOWED_PATH',
      error: `Asset "${safePath}" must use a lowercase allowlisted extension (${ALLOWED_ASSET_EXTENSIONS.join(', ')}).`,
    };
  }

  return {
    ok: false,
    code: 'DISALLOWED_PATH',
    error: `File "${safePath}" is outside the strict theme pack allowlist.`,
  };
}

export function assertSafeAssetPath(rawPath: string): PathResult {
  const classified = classifyPackFilePath(rawPath);
  if (!classified.ok) {
    return classified;
  }

  if (classified.kind !== 'asset') {
    return {
      ok: false,
      code: 'DISALLOWED_PATH',
      error: `Asset reference "${classified.path}" must point to an allowlisted file inside "assets/".`,
    };
  }

  return { ok: true, path: classified.path };
}
