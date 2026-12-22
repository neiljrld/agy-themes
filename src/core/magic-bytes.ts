/**
 * Binary magic-byte inspection for raster wallpaper/logo assets (.png, .jpg, .jpeg, .webp)
 * with RIFF chunk-walk animated WebP detection and strict GIF/spoof rejection.
 *
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

import { RASTER_ASSET_EXTENSIONS } from './spec';

export type RasterFormat = 'png' | 'jpeg' | 'webp';

export type MagicBytesErrorCode =
  | 'TRUNCATED_HEADER'
  | 'UNSUPPORTED_GIF'
  | 'MALFORMED_WEBP'
  | 'UNSUPPORTED_FORMAT'
  | 'DISALLOWED_EXTENSION'
  | 'EXTENSION_MISMATCH';

export type RasterDetectionResult =
  | {
      readonly ok: true;
      readonly format: RasterFormat;
      readonly animated: boolean;
    }
  | {
      readonly ok: false;
      readonly code: MagicBytesErrorCode;
      readonly error: string;
    };

export type RasterVerificationResult =
  | {
      readonly ok: true;
      readonly format: RasterFormat;
      readonly animated: boolean;
    }
  | {
      readonly ok: false;
      readonly code: MagicBytesErrorCode;
      readonly error: string;
      readonly detectedFormat?: RasterFormat;
      readonly expectedFormat?: RasterFormat;
    };

const MIN_RASTER_HEADER_BYTES = 12;
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;
const VP8X_ANIMATION_FLAG = 0x02;
const RASTER_EXT_SET: ReadonlySet<string> = new Set(RASTER_ASSET_EXTENSIONS);

function readAscii(bytes: Uint8Array, offset: number, length: number): string {
  let out = '';
  for (let i = 0; i < length; i += 1) {
    out += String.fromCharCode(bytes[offset + i] ?? 0);
  }
  return out;
}

function readU32LE(bytes: Uint8Array, offset: number): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  const b3 = bytes[offset + 3] ?? 0;
  return (b0 | (b1 << 8) | (b2 << 16) | (b3 << 24)) >>> 0;
}

function readU32BE(bytes: Uint8Array, offset: number): number {
  const b0 = bytes[offset] ?? 0;
  const b1 = bytes[offset + 1] ?? 0;
  const b2 = bytes[offset + 2] ?? 0;
  const b3 = bytes[offset + 3] ?? 0;
  return ((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0;
}

function isGifHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 6) {
    return false;
  }
  const sig = readAscii(bytes, 0, 6);
  return sig === 'GIF87a' || sig === 'GIF89a';
}

function isPngHeader(bytes: Uint8Array): boolean {
  if (bytes.length < 16) {
    return false;
  }
  for (let i = 0; i < PNG_SIGNATURE.length; i += 1) {
    if (bytes[i] !== PNG_SIGNATURE[i]) {
      return false;
    }
  }
  return readU32BE(bytes, 8) === 13 && readAscii(bytes, 12, 4) === 'IHDR';
}

function isJpegHeader(bytes: Uint8Array): boolean {
  const marker = bytes[3];
  return (
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff &&
    marker !== undefined &&
    marker !== 0x00 &&
    marker !== 0xff
  );
}

function inspectWebpContainer(bytes: Uint8Array): RasterDetectionResult {
  const riffSize = readU32LE(bytes, 4);
  const containerEnd = 8 + riffSize;
  if (riffSize < 4 || containerEnd > bytes.length) {
    return {
      ok: false,
      code: 'MALFORMED_WEBP',
      error: `WebP RIFF container declares ${containerEnd} bytes, which is invalid or exceeds buffer length (${bytes.length}).`,
    };
  }

  let offset = 12;
  let chunkIndex = 0;
  let animated = false;

  while (offset + 8 <= containerEnd) {
    const fourCC = readAscii(bytes, offset, 4);
    const chunkSize = readU32LE(bytes, offset + 4);
    const payloadStart = offset + 8;
    const payloadEnd = payloadStart + chunkSize;

    if (payloadEnd > containerEnd) {
      return {
        ok: false,
        code: 'MALFORMED_WEBP',
        error: `WebP chunk "${fourCC}" declares ${chunkSize} bytes, exceeding RIFF container bounds.`,
      };
    }

    if (chunkIndex === 0) {
      if (fourCC !== 'VP8 ' && fourCC !== 'VP8L' && fourCC !== 'VP8X') {
        return {
          ok: false,
          code: 'MALFORMED_WEBP',
          error: `WebP container starts with unexpected chunk "${fourCC}".`,
        };
      }

      if (fourCC === 'VP8X') {
        if (chunkSize !== 10) {
          return {
            ok: false,
            code: 'MALFORMED_WEBP',
            error: `WebP VP8X chunk must be 10 bytes (got ${chunkSize}).`,
          };
        }
        const flags = bytes[payloadStart] ?? 0;
        if ((flags & VP8X_ANIMATION_FLAG) !== 0) {
          animated = true;
        }
      }
    } else if (fourCC === 'ANIM') {
      animated = true;
    }

    offset = payloadEnd + (chunkSize & 1);
    chunkIndex += 1;
  }

  if (chunkIndex === 0 || offset < containerEnd) {
    return {
      ok: false,
      code: 'MALFORMED_WEBP',
      error:
        chunkIndex === 0
          ? 'WebP container contains no image chunks.'
          : 'WebP container has trailing truncated chunk bytes.',
    };
  }

  return { ok: true, format: 'webp', animated };
}

export function detectRasterFormat(bytes: Uint8Array): RasterDetectionResult {
  if (isGifHeader(bytes)) {
    return {
      ok: false,
      code: 'UNSUPPORTED_GIF',
      error:
        'GIF images are not supported by Antigravity. Convert animations to animated WebP (.webp) or animated SVG (.svg).',
    };
  }

  if (bytes.length < MIN_RASTER_HEADER_BYTES) {
    return {
      ok: false,
      code: 'TRUNCATED_HEADER',
      error: `Raster asset is too small (${bytes.length} bytes) to contain a valid image header.`,
    };
  }

  if (isPngHeader(bytes)) {
    return { ok: true, format: 'png', animated: false };
  }

  if (isJpegHeader(bytes)) {
    return { ok: true, format: 'jpeg', animated: false };
  }

  if (readAscii(bytes, 0, 4) === 'RIFF' && readAscii(bytes, 8, 4) === 'WEBP') {
    return inspectWebpContainer(bytes);
  }

  return {
    ok: false,
    code: 'UNSUPPORTED_FORMAT',
    error:
      'File binary signature does not match a supported raster format (PNG, JPEG, or WebP).',
  };
}

function getExpectedFormatFromPath(assetPath: string): {
  readonly ext: string;
  readonly format?: RasterFormat;
} {
  const lastSlash = assetPath.lastIndexOf('/');
  const fileName = lastSlash >= 0 ? assetPath.slice(lastSlash + 1) : assetPath;
  const dotIndex = fileName.lastIndexOf('.');
  if (dotIndex <= 0) {
    return { ext: '' };
  }
  const ext = fileName.slice(dotIndex).toLowerCase();
  if (ext === '.png') return { ext, format: 'png' };
  if (ext === '.jpg' || ext === '.jpeg') return { ext, format: 'jpeg' };
  if (ext === '.webp') return { ext, format: 'webp' };
  return { ext };
}

export function verifyRasterAsset(
  assetPath: string,
  bytes: Uint8Array,
): RasterVerificationResult {
  const { ext, format: expectedFormat } = getExpectedFormatFromPath(assetPath);

  if (ext === '.gif') {
    return {
      ok: false,
      code: 'UNSUPPORTED_GIF',
      error: `GIF file "${assetPath}" is not supported by Antigravity. Use animated .webp or .svg instead.`,
    };
  }

  if (!expectedFormat || !RASTER_EXT_SET.has(ext)) {
    return {
      ok: false,
      code: 'DISALLOWED_EXTENSION',
      error: `File "${assetPath}" does not have a supported raster extension (${RASTER_ASSET_EXTENSIONS.join(', ')}).`,
    };
  }

  const detected = detectRasterFormat(bytes);
  if (!detected.ok) {
    return detected;
  }

  if (detected.format !== expectedFormat) {
    return {
      ok: false,
      code: 'EXTENSION_MISMATCH',
      detectedFormat: detected.format,
      expectedFormat,
      error: `File "${assetPath}" has extension "${ext}" (expected ${expectedFormat}), but its binary header is ${detected.format}.`,
    };
  }

  return detected;
}
