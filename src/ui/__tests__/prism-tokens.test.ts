import { describe, expect, it } from 'vitest';
import { SYNTAX_TOKEN_KEYS } from '../../core/spec';
import {
  LOCKED_PRISM_LANGUAGES,
  SAMPLE_CODE_SNIPPETS,
  tokenizeCode,
} from '../lib/prism-tokens';

const OFFICIAL_KEYS = new Set<string>(SYNTAX_TOKEN_KEYS);

describe('prism-tokens', () => {
  it('locks strictly to typescript, json, bash, and css', () => {
    expect(LOCKED_PRISM_LANGUAGES).toEqual([
      'typescript',
      'json',
      'bash',
      'css',
    ]);
  });

  it('tokenizes all 4 sample snippets cleanly using only official SYNTAX_TOKEN_KEYS', () => {
    for (const lang of LOCKED_PRISM_LANGUAGES) {
      const sample = SAMPLE_CODE_SNIPPETS[lang];
      const tokens = tokenizeCode(sample.code, lang);
      expect(tokens.length).toBeGreaterThan(5);

      // Reconstructed text must match original code byte-for-byte
      const reconstructed = tokens.map((t) => t.text).join('');
      expect(reconstructed).toBe(sample.code);

      // Every non-null tokenKey must be one of the 18 official Prism syntax keys
      const nonNullKeys = tokens
        .map((t) => t.tokenKey)
        .filter((k): k is NonNullable<typeof k> => k !== null);
      expect(nonNullKeys.length).toBeGreaterThan(0);
      for (const key of nonNullKeys) {
        expect(OFFICIAL_KEYS.has(key)).toBe(true);
      }
    }
  });
});
