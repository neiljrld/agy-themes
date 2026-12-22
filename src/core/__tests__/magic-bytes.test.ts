import { describe, expect, it } from 'vitest';
import { detectRasterFormat, verifyRasterAsset } from '../magic-bytes';

function asciiBytes(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) {
    bytes[i] = text.charCodeAt(i);
  }
  return bytes;
}

function concatBytes(...parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function u32le(value: number): Uint8Array {
  return new Uint8Array([
    value & 0xff,
    (value >>> 8) & 0xff,
    (value >>> 16) & 0xff,
    (value >>> 24) & 0xff,
  ]);
}

function makeRiffChunk(fourCC: string, payload: Uint8Array): Uint8Array {
  const pad =
    payload.length % 2 === 1 ? new Uint8Array([0x00]) : new Uint8Array();
  return concatBytes(asciiBytes(fourCC), u32le(payload.length), payload, pad);
}

function makeWebp(chunks: readonly Uint8Array[]): Uint8Array {
  const body = concatBytes(asciiBytes('WEBP'), ...chunks);
  return concatBytes(asciiBytes('RIFF'), u32le(body.length), body);
}

const VALID_PNG = new Uint8Array([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52,
]);

const VALID_JPEG = new Uint8Array([
  0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01,
]);

const GIF89A = concatBytes(asciiBytes('GIF89a'), new Uint8Array(10));
const GIF87A = concatBytes(asciiBytes('GIF87a'), new Uint8Array(10));

describe('src/core/magic-bytes.ts — detectRasterFormat', () => {
  it('detects valid PNG signature', () => {
    expect(detectRasterFormat(VALID_PNG)).toEqual({
      ok: true,
      format: 'png',
      animated: false,
    });
  });

  it('detects valid JPEG signature', () => {
    expect(detectRasterFormat(VALID_JPEG)).toEqual({
      ok: true,
      format: 'jpeg',
      animated: false,
    });
  });

  it('detects static lossy WebP (VP8 )', () => {
    const webp = makeWebp([makeRiffChunk('VP8 ', new Uint8Array(12))]);
    expect(detectRasterFormat(webp)).toEqual({
      ok: true,
      format: 'webp',
      animated: false,
    });
  });

  it('detects static lossless WebP (VP8L)', () => {
    const webp = makeWebp([makeRiffChunk('VP8L', new Uint8Array(12))]);
    expect(detectRasterFormat(webp)).toEqual({
      ok: true,
      format: 'webp',
      animated: false,
    });
  });

  it('does NOT false-positive on "ANIM" bytes inside a non-animated WebP EXIF chunk', () => {
    const vp8xPayload = new Uint8Array(10);
    vp8xPayload[0] = 0x08; // EXIF bit set, Animation bit (0x02) NOT set
    const exifPayload = asciiBytes('CAMERA_ANIMAL_ANIM_TAG_ODD'); // odd length (26? let's make it 25)
    const webp = makeWebp([
      makeRiffChunk('VP8X', vp8xPayload),
      makeRiffChunk('EXIF', exifPayload.subarray(0, 25)),
      makeRiffChunk('VP8 ', new Uint8Array(12)),
    ]);

    expect(detectRasterFormat(webp)).toEqual({
      ok: true,
      format: 'webp',
      animated: false,
    });
  });

  it('detects animated WebP via VP8X animation flag (0x02)', () => {
    const vp8xPayload = new Uint8Array(10);
    vp8xPayload[0] = 0x02; // Animation bit set
    const webp = makeWebp([
      makeRiffChunk('VP8X', vp8xPayload),
      makeRiffChunk('ANIM', new Uint8Array(6)),
    ]);

    expect(detectRasterFormat(webp)).toEqual({
      ok: true,
      format: 'webp',
      animated: true,
    });
  });

  it('detects animated WebP via real top-level ANIM chunk after an odd-length chunk', () => {
    const vp8xPayload = new Uint8Array(10);
    vp8xPayload[0] = 0x00;
    const webp = makeWebp([
      makeRiffChunk('VP8X', vp8xPayload),
      makeRiffChunk('EXIF', asciiBytes('ODD')), // 3 bytes + 1 RIFF pad byte
      makeRiffChunk('ANIM', new Uint8Array(6)),
    ]);

    expect(detectRasterFormat(webp)).toEqual({
      ok: true,
      format: 'webp',
      animated: true,
    });
  });

  it.each([
    ['GIF89a', GIF89A],
    ['GIF87a', GIF87A],
    ['tiny 6-byte GIF89a', asciiBytes('GIF89a')],
  ])('explicitly rejects %s as UNSUPPORTED_GIF', (_label, bytes) => {
    const result = detectRasterFormat(bytes);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('UNSUPPORTED_GIF');
    }
  });

  it.each([
    ['empty buffer', new Uint8Array(0)],
    ['truncated 4-byte buffer', new Uint8Array([0x89, 0x50, 0x4e, 0x47])],
    ['truncated 11-byte buffer', VALID_PNG.subarray(0, 11)],
  ])('rejects %s as TRUNCATED_HEADER', (_label, bytes) => {
    const result = detectRasterFormat(bytes);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('TRUNCATED_HEADER');
    }
  });

  it('rejects malformed or truncated WebP containers', () => {
    const headerOnly = concatBytes(
      asciiBytes('RIFF'),
      u32le(4),
      asciiBytes('WEBP'),
    );
    const truncatedChunk = concatBytes(
      asciiBytes('RIFF'),
      u32le(200),
      asciiBytes('WEBP'),
      asciiBytes('VP8 '),
      u32le(100),
      new Uint8Array(4),
    );
    const badFirstChunk = makeWebp([makeRiffChunk('JUNK', new Uint8Array(8))]);
    const badVp8xSize = makeWebp([makeRiffChunk('VP8X', new Uint8Array(4))]);
    // RIFF declares 100 bytes, but file is truncated cleanly right after VP8X (before ANIM)
    const truncatedAfterVp8x = concatBytes(
      asciiBytes('RIFF'),
      u32le(100),
      asciiBytes('WEBP'),
      makeRiffChunk('VP8X', new Uint8Array(10)),
    );
    // RIFF declares smaller size (16) than VP8X chunk end (22) even though buffer has extra bytes
    const chunkExceedsRiffSize = concatBytes(
      asciiBytes('RIFF'),
      u32le(16),
      asciiBytes('WEBP'),
      makeRiffChunk('VP8X', new Uint8Array(10)),
      new Uint8Array(16),
    );
    // Trailing 4 stray bytes inside RIFF container that cannot form an 8-byte chunk header
    const trailingPartialChunk = concatBytes(
      asciiBytes('RIFF'),
      u32le(4 + 18 + 4),
      asciiBytes('WEBP'),
      makeRiffChunk('VP8X', new Uint8Array(10)),
      new Uint8Array([0x41, 0x4e, 0x49, 0x4d]),
    );

    for (const bad of [
      headerOnly,
      truncatedChunk,
      badFirstChunk,
      badVp8xSize,
      truncatedAfterVp8x,
      chunkExceedsRiffSize,
      trailingPartialChunk,
    ]) {
      const result = detectRasterFormat(bad);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('MALFORMED_WEBP');
      }
    }
  });

  it('rejects spoofed or truncated PNG headers missing a valid 13-byte IHDR chunk', () => {
    const sigOnly12 = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x00,
    ]);
    const wrongChunkType = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x4a, 0x55, 0x4e, 0x4b,
    ]);
    const wrongIhdrLen = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x05,
      0x49, 0x48, 0x44, 0x52,
    ]);

    for (const badPng of [sigOnly12, wrongChunkType, wrongIhdrLen]) {
      const result = detectRasterFormat(badPng);
      expect(result.ok).toBe(false);
    }
  });

  it('rejects HTML and SVG text disguised as raster bytes', () => {
    const html = asciiBytes('<!DOCTYPE html><script>alert(1)</script>');
    const svg = asciiBytes('<svg xmlns="http://www.w3.org/2000/svg"></svg>');

    for (const disguised of [html, svg]) {
      const result = detectRasterFormat(disguised);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('UNSUPPORTED_FORMAT');
      }
    }
  });
});

describe('src/core/magic-bytes.ts — verifyRasterAsset (Extension vs Magic Bytes)', () => {
  it('passes when file extension matches binary signature', () => {
    expect(verifyRasterAsset('assets/bg.png', VALID_PNG)).toEqual({
      ok: true,
      format: 'png',
      animated: false,
    });
    expect(verifyRasterAsset('assets/bg.jpg', VALID_JPEG)).toEqual({
      ok: true,
      format: 'jpeg',
      animated: false,
    });
    expect(verifyRasterAsset('assets/bg.jpeg', VALID_JPEG)).toEqual({
      ok: true,
      format: 'jpeg',
      animated: false,
    });
  });

  it('rejects GIF renamed to .png as UNSUPPORTED_GIF', () => {
    const result = verifyRasterAsset('assets/sneaky.png', GIF89A);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('UNSUPPORTED_GIF');
    }
  });

  it('rejects .gif extension regardless of payload', () => {
    const result = verifyRasterAsset('assets/anim.gif', VALID_PNG);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('UNSUPPORTED_GIF');
    }
  });

  it('rejects PNG bytes renamed to .jpg as EXTENSION_MISMATCH', () => {
    const result = verifyRasterAsset('assets/wrong.jpg', VALID_PNG);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('EXTENSION_MISMATCH');
      expect(result.detectedFormat).toBe('png');
      expect(result.expectedFormat).toBe('jpeg');
    }
  });

  it('rejects non-raster extension such as .svg or .bmp as DISALLOWED_EXTENSION', () => {
    const svgResult = verifyRasterAsset('assets/icon.svg', VALID_PNG);
    expect(svgResult.ok).toBe(false);
    if (!svgResult.ok) {
      expect(svgResult.code).toBe('DISALLOWED_EXTENSION');
    }
  });
});
