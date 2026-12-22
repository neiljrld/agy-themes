import { SIZE_LIMITS } from '../../core/spec';
import { svgBytesToDataUri } from '../../core/svg-audit';
import { stripSvgKeyframes } from './svg-motion';

const svgBytesCache = new Map<string, Uint8Array>();
const inFlightCache = new Map<string, Promise<Uint8Array>>();
const dataUriCache = new WeakMap<
  Uint8Array,
  { animated?: string; static?: string }
>();

export function getCachedSvgBytes(url: string): Uint8Array | undefined {
  return svgBytesCache.get(url);
}

/**
 * Fetches a same-origin static SVG under `/catalog/` into a bounded `Uint8Array`
 * with in-memory deduplication so Gallery -> Pack Detail transitions are instant.
 */
export async function fetchSvgAssetBytes(url: string): Promise<Uint8Array> {
  if (!url.startsWith('/catalog/') || !url.endsWith('.svg')) {
    throw new Error(`Refusing non-catalog SVG URL "${url}".`);
  }

  const cached = svgBytesCache.get(url);
  if (cached) {
    return cached;
  }

  const pending = inFlightCache.get(url);
  if (pending) {
    return pending;
  }

  const promise = (async () => {
    const response = await fetch(url);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status} loading "${url}".`);
    }
    const buffer = await response.arrayBuffer();
    if (buffer.byteLength > SIZE_LIMITS.MAX_SVG_BYTES) {
      throw new Error(
        `SVG "${url}" exceeds ${SIZE_LIMITS.MAX_SVG_BYTES} byte limit.`,
      );
    }
    const bytes = new Uint8Array(buffer);
    svgBytesCache.set(url, bytes);
    return bytes;
  })();

  inFlightCache.set(url, promise);
  try {
    return await promise;
  } finally {
    inFlightCache.delete(url);
  }
}

/**
 * Encodes SVG bytes to a secure `data:image/svg+xml;base64,...` URI using pure
 * `svgBytesToDataUri`. When `reducedMotion` is true, strips `@keyframes` first
 * so the animation freezes reliably inside `<img>` even without OS reduced-motion.
 */
export function encodeSvgBytesForPreview(
  bytes: Uint8Array,
  reducedMotion: boolean,
): string {
  let entry = dataUriCache.get(bytes);
  if (!entry) {
    entry = {};
    dataUriCache.set(bytes, entry);
  }

  if (reducedMotion) {
    if (!entry.static) {
      entry.static = svgBytesToDataUri(stripSvgKeyframes(bytes));
    }
    return entry.static;
  }

  if (!entry.animated) {
    entry.animated = svgBytesToDataUri(bytes);
  }
  return entry.animated;
}
