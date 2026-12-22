/**
 * Client-side bounded Static (Zero-Motion) `.zip` pack generator.
 *
 * Takes an official downloaded single-pack `.zip`, enforces strict DoS bounds
 * (zip size, entry count, decompressed byte cap, and `classifyPackFilePath`),
 * strips `@keyframes` from animated `.svg` assets, verifies every modified SVG
 * still passes `auditSvgBytes`, and re-zips deterministically via `fflate`.
 */

import { unzipSync, zipSync } from 'fflate';
import { classifyPackFilePath } from '../../core/paths';
import { SIZE_LIMITS } from '../../core/spec';
import { auditSvgBytes } from '../../core/svg-audit';
import { stripSvgKeyframes } from './svg-motion';

export const MAX_STATIC_ZIP_ENTRIES = 128;

export interface StaticZipBuildResult {
  readonly zipBytes: Uint8Array;
  readonly strippedSvgCount: number;
  readonly fileCount: number;
}

export function buildStaticPackZip(
  rawZipBytes: Uint8Array,
): StaticZipBuildResult {
  if (rawZipBytes.byteLength === 0) {
    throw new Error('Archive is empty.');
  }

  if (rawZipBytes.byteLength > SIZE_LIMITS.MAX_ZIP_BYTES) {
    throw new Error(
      `Archive exceeds the ${SIZE_LIMITS.MAX_ZIP_BYTES} byte (25 MiB) safety limit.`,
    );
  }

  let seenEntries = 0;
  let projectedBytes = 0;
  const unzipped = unzipSync(rawZipBytes, {
    filter(file) {
      seenEntries += 1;
      if (seenEntries > MAX_STATIC_ZIP_ENTRIES) {
        throw new Error(
          `Archive contains more than ${MAX_STATIC_ZIP_ENTRIES} entries.`,
        );
      }
      projectedBytes += file.originalSize;
      if (projectedBytes > SIZE_LIMITS.MAX_ZIP_BYTES) {
        throw new Error(
          `Decompressed archive exceeds the ${SIZE_LIMITS.MAX_ZIP_BYTES} byte (25 MiB) safety limit.`,
        );
      }
      return true;
    },
  });
  const entryNames = Object.keys(unzipped).sort();

  if (entryNames.length === 0) {
    throw new Error('Archive contains no files.');
  }

  if (entryNames.length > MAX_STATIC_ZIP_ENTRIES) {
    throw new Error(
      `Archive contains ${entryNames.length} entries (max ${MAX_STATIC_ZIP_ENTRIES}).`,
    );
  }

  let totalDecompressed = 0;
  let strippedSvgCount = 0;
  const outputEntries: Record<string, [Uint8Array, { mtime: Date }]> = {};
  const fixedMtime = new Date(Date.UTC(2026, 0, 1, 0, 0, 0));

  for (const entryPath of entryNames) {
    const data = unzipped[entryPath];
    if (!data) continue;

    // Ignore explicit directory marker entries
    if (entryPath.endsWith('/') && data.byteLength === 0) {
      continue;
    }

    const classified = classifyPackFilePath(entryPath);
    if (!classified.ok) {
      throw new Error(
        `Unsafe or disallowed zip entry "${entryPath}": ${classified.error}`,
      );
    }

    // Never leak submission.json into downloadable archives
    if (classified.kind === 'submission-manifest') {
      continue;
    }

    totalDecompressed += data.byteLength;
    if (totalDecompressed > SIZE_LIMITS.MAX_ZIP_BYTES) {
      throw new Error(
        `Decompressed archive exceeds the ${SIZE_LIMITS.MAX_ZIP_BYTES} byte (25 MiB) safety limit.`,
      );
    }

    let finalBytes: Uint8Array = data;
    if (classified.kind === 'asset' && classified.extension === '.svg') {
      const audit = auditSvgBytes(data);
      if (!audit.ok) {
        throw new Error(
          `SVG asset "${classified.path}" failed security audit: ${audit.error}`,
        );
      }
      if (audit.animated) {
        const stripped = stripSvgKeyframes(data);
        const postAudit = auditSvgBytes(stripped);
        if (!postAudit.ok) {
          throw new Error(
            `Static SVG output for "${classified.path}" failed XML verification: ${postAudit.error}`,
          );
        }
        finalBytes = stripped;
        strippedSvgCount += 1;
      }
    }

    outputEntries[classified.path] = [finalBytes, { mtime: fixedMtime }];
  }

  const fileCount = Object.keys(outputEntries).length;
  if (fileCount === 0) {
    throw new Error('Archive produced no installable pack files.');
  }

  const zipBytes = zipSync(outputEntries, { level: 6 });
  return {
    zipBytes,
    strippedSvgCount,
    fileCount,
  };
}
