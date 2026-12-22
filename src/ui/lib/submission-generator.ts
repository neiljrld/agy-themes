/**
 * Pure `submission.json` (schemaVersion 1) generator, SPDX option mapper,
 * and safe client-side Blob download helper for `/inspect`.
 */

import {
  type LicenseInfo,
  SUPPORTED_LICENSES,
  type SupportedSpdxId,
} from '../../core/licenses';
import type { DropdownOption } from '../components/DropdownSelect';

const MAX_TAGS = 20;
const MAX_TAG_LENGTH = 40;

const LICENSE_DISPLAY_ORDER: readonly SupportedSpdxId[] = [
  'MIT',
  'CC0-1.0',
  'Apache-2.0',
  'BSD-3-Clause',
  'CC-BY-4.0',
  'BSD-2-Clause',
  'ISC',
  'Unlicense',
  'GPL-3.0-only',
  'CC-BY-SA-4.0',
  'LicenseRef-All-Rights-Reserved',
];

const SHORT_LICENSE_LABELS: Readonly<Record<SupportedSpdxId, string>> = {
  MIT: 'MIT — Recommended (bundle ready)',
  'CC0-1.0': 'CC0-1.0 — Public Domain (bundle ready)',
  'Apache-2.0': 'Apache-2.0 — Permissive (bundle ready)',
  'BSD-3-Clause': 'BSD-3-Clause — Permissive (bundle ready)',
  'CC-BY-4.0': 'CC-BY-4.0 — Attribution (bundle ready)',
  'BSD-2-Clause': 'BSD-2-Clause — Simplified (bundle ready)',
  ISC: 'ISC — Permissive (bundle ready)',
  Unlicense: 'Unlicense — Public Domain (bundle ready)',
  'GPL-3.0-only': 'GPL-3.0-only — Copyleft (single pack)',
  'CC-BY-SA-4.0': 'CC-BY-SA-4.0 — Share Alike (single pack)',
  'LicenseRef-All-Rights-Reserved': 'All Rights Reserved (single pack)',
};

const LICENSE_MAP: ReadonlyMap<SupportedSpdxId, LicenseInfo> = new Map(
  SUPPORTED_LICENSES.map((entry) => [entry.id, entry]),
);

export const LICENSE_DROPDOWN_OPTIONS: ReadonlyArray<
  DropdownOption<SupportedSpdxId>
> = LICENSE_DISPLAY_ORDER.map((id) => ({
  value: id,
  label: SHORT_LICENSE_LABELS[id],
}));

export function getLicenseDetail(id: SupportedSpdxId): LicenseInfo {
  return LICENSE_MAP.get(id) ?? SUPPORTED_LICENSES[0];
}

export function sanitizeTag(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_TAG_LENGTH)
    .replace(/-+$/g, '');
}

export function sanitizeTags(tags: readonly string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const clean = sanitizeTag(raw);
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= MAX_TAGS) break;
  }
  return out;
}

export interface SubmissionDraft {
  readonly license: SupportedSpdxId;
  readonly tags: readonly string[];
  readonly desktopAppVersion?: string;
  readonly cliCompatible?: boolean;
}

export function serializeSubmissionJson(draft: SubmissionDraft): string {
  const trimmedVersion = draft.desktopAppVersion?.trim() ?? '';
  const hasTestedOn =
    trimmedVersion.length > 0 || draft.cliCompatible !== undefined;

  const payload: {
    schemaVersion: 1;
    license: SupportedSpdxId;
    tags: string[];
    testedOn?: {
      desktopAppVersion?: string;
      cliCompatible?: boolean;
    };
  } = {
    schemaVersion: 1,
    license: draft.license,
    tags: sanitizeTags(draft.tags),
  };

  if (hasTestedOn) {
    payload.testedOn = {
      ...(trimmedVersion.length > 0
        ? { desktopAppVersion: trimmedVersion }
        : {}),
      ...(draft.cliCompatible !== undefined
        ? { cliCompatible: draft.cliCompatible }
        : {}),
    };
  }

  return `${JSON.stringify(payload, null, 2)}\n`;
}

export function downloadSubmissionJson(jsonText: string): void {
  const blob = new Blob([jsonText], {
    type: 'application/json;charset=utf-8',
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'submission.json';
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
