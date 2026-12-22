/**
 * Validated SPDX license registry and v1.1 custom pack bundler eligibility guard.
 *
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

export type LicenseCategory = 'permissive' | 'copyleft' | 'proprietary';

export const SUPPORTED_LICENSES = [
  {
    id: 'MIT',
    label: 'MIT License',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'Apache-2.0',
    label: 'Apache License 2.0',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'BSD-2-Clause',
    label: 'BSD 2-Clause "Simplified" License',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'BSD-3-Clause',
    label: 'BSD 3-Clause "New" or "Revised" License',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'ISC',
    label: 'ISC License',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'CC0-1.0',
    label: 'Creative Commons Zero v1.0 Universal',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'CC-BY-4.0',
    label: 'Creative Commons Attribution 4.0 International',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'Unlicense',
    label: 'The Unlicense',
    category: 'permissive',
    bundleEligible: true,
  },
  {
    id: 'GPL-3.0-only',
    label: 'GNU General Public License v3.0 only',
    category: 'copyleft',
    bundleEligible: false,
  },
  {
    id: 'CC-BY-SA-4.0',
    label: 'Creative Commons Attribution Share Alike 4.0 International',
    category: 'copyleft',
    bundleEligible: false,
  },
  {
    id: 'LicenseRef-All-Rights-Reserved',
    label: 'All Rights Reserved (Single-Pack Distribution Only)',
    category: 'proprietary',
    bundleEligible: false,
  },
] as const;

export type SupportedSpdxId = (typeof SUPPORTED_LICENSES)[number]['id'];

export interface LicenseInfo {
  readonly id: SupportedSpdxId;
  readonly label: string;
  readonly category: LicenseCategory;
  readonly bundleEligible: boolean;
}

export type LicenseValidationResult =
  | {
      readonly ok: true;
      readonly license: SupportedSpdxId;
      readonly bundleEligible: boolean;
      readonly label: string;
      readonly category: LicenseCategory;
    }
  | {
      readonly ok: false;
      readonly error: string;
    };

const LICENSE_BY_ID: ReadonlyMap<string, LicenseInfo> = new Map(
  SUPPORTED_LICENSES.map((entry) => [entry.id, entry]),
);

const LICENSE_BY_LOWER_ID: ReadonlyMap<string, LicenseInfo> = new Map(
  SUPPORTED_LICENSES.map((entry) => [entry.id.toLowerCase(), entry]),
);

export function isValidSpdxLicense(id: string): id is SupportedSpdxId {
  return LICENSE_BY_ID.has(id);
}

export function isBundleEligibleLicense(id: string): boolean {
  return LICENSE_BY_ID.get(id)?.bundleEligible === true;
}

export function validateLicense(id: string): LicenseValidationResult {
  const exact = LICENSE_BY_ID.get(id);
  if (exact) {
    return {
      ok: true,
      license: exact.id,
      bundleEligible: exact.bundleEligible,
      label: exact.label,
      category: exact.category,
    };
  }

  const normalizedMatch = LICENSE_BY_LOWER_ID.get(id.trim().toLowerCase());
  if (normalizedMatch) {
    return {
      ok: false,
      error: `License "${id}" must match exact SPDX casing without extra whitespace. Did you mean "${normalizedMatch.id}"?`,
    };
  }

  const supportedList = SUPPORTED_LICENSES.map((entry) => entry.id).join(', ');
  return {
    ok: false,
    error: `Unsupported license "${id}". Use one of the accepted SPDX identifiers: ${supportedList}.`,
  };
}
