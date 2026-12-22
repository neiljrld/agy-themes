import { describe, expect, it } from 'vitest';
import {
  isBundleEligibleLicense,
  isValidSpdxLicense,
  SUPPORTED_LICENSES,
  validateLicense,
} from '../licenses';

describe('src/core/licenses.ts — SPDX Allowlist & Bundler Eligibility', () => {
  const permissiveIds = [
    'MIT',
    'Apache-2.0',
    'BSD-2-Clause',
    'BSD-3-Clause',
    'ISC',
    'CC0-1.0',
    'CC-BY-4.0',
    'Unlicense',
  ] as const;

  const nonPermissiveIds = [
    'GPL-3.0-only',
    'CC-BY-SA-4.0',
    'LicenseRef-All-Rights-Reserved',
  ] as const;

  it('exposes the exact 11 supported licenses (8 permissive + 3 non-permissive)', () => {
    expect(SUPPORTED_LICENSES).toHaveLength(11);
    const ids = SUPPORTED_LICENSES.map((entry) => entry.id);
    expect(new Set(ids).size).toBe(11);
  });

  it.each(permissiveIds)(
    'accepts permissive SPDX license "%s" with bundleEligible: true',
    (id) => {
      expect(isValidSpdxLicense(id)).toBe(true);
      expect(isBundleEligibleLicense(id)).toBe(true);

      const result = validateLicense(id);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.license).toBe(id);
        expect(result.bundleEligible).toBe(true);
        expect(result.category).toBe('permissive');
        expect(result.label.length).toBeGreaterThan(0);
      }
    },
  );

  it.each(nonPermissiveIds)(
    'accepts non-permissive SPDX license "%s" for single-pack listing with bundleEligible: false',
    (id) => {
      expect(isValidSpdxLicense(id)).toBe(true);
      expect(isBundleEligibleLicense(id)).toBe(false);

      const result = validateLicense(id);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.license).toBe(id);
        expect(result.bundleEligible).toBe(false);
        expect(result.category).not.toBe('permissive');
        expect(result.label.length).toBeGreaterThan(0);
      }
    },
  );

  it.each([
    ['mit', 'MIT'],
    ['apache-2.0', 'Apache-2.0'],
    [' MIT ', 'MIT'],
    ['cc0-1.0', 'CC0-1.0'],
    ['licenseref-all-rights-reserved', 'LicenseRef-All-Rights-Reserved'],
  ])(
    'rejects non-canonical casing/whitespace "%s" and hints exact SPDX ID "%s"',
    (input, expectedHint) => {
      expect(isValidSpdxLicense(input)).toBe(false);
      expect(isBundleEligibleLicense(input)).toBe(false);

      const result = validateLicense(input);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.error).toContain(expectedHint);
      }
    },
  );

  it.each([
    '',
    '   ',
    'All Rights Reserved',
    'MIT OR Apache-2.0',
    'GPL-2.0-only',
    'WTFPL',
    'Proprietary',
    'UNLICENSED',
  ])('rejects unknown or unstructured license string "%s"', (input) => {
    expect(isValidSpdxLicense(input)).toBe(false);
    expect(isBundleEligibleLicense(input)).toBe(false);

    const result = validateLicense(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.length).toBeGreaterThan(0);
    }
  });
});
