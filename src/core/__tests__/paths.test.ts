import { describe, expect, it } from 'vitest';
import {
  assertSafeAssetPath,
  classifyPackFilePath,
  isValidPackSlug,
  normalizeSafeRelativePath,
} from '../paths';

describe('src/core/paths.ts — Pack Slugs', () => {
  it.each([
    'voxel-biomes',
    'japan',
    'cozy-2026',
    'a',
    'theme-1-dark',
    'a'.repeat(64),
  ])('accepts valid lowercase kebab-case slug "%s"', (slug) => {
    expect(isValidPackSlug(slug)).toBe(true);
  });

  it.each([
    '',
    'Voxel-Biomes',
    '-leading-dash',
    'trailing-dash-',
    'double--dash',
    'has_underscore',
    'has space',
    '../escape',
    'sub/dir',
    'a'.repeat(65),
  ])('rejects invalid pack slug "%s"', (slug) => {
    expect(isValidPackSlug(slug)).toBe(false);
  });
});

describe('src/core/paths.ts — normalizeSafeRelativePath (Adversarial Traversal & Zip Slip)', () => {
  it.each([
    'plugin.json',
    'submission.json',
    'README.md',
    'LICENSE',
    'themes/sunset.json',
    'assets/home.svg',
    'assets/voxel/night-sky.webp',
  ])('accepts canonical pack-relative POSIX path "%s"', (input) => {
    const result = normalizeSafeRelativePath(input);
    expect(result).toEqual({ ok: true, path: input });
  });

  it.each([
    ['', 'EMPTY_PATH'],
    ['   ', 'EMPTY_PATH'],
    [' assets/bg.svg', 'INVALID_CHAR'],
    ['assets/bg.svg ', 'INVALID_CHAR'],
    ['assets/bg.svg\0.png', 'INVALID_CHAR'],
    ['assets/bg\n.svg', 'INVALID_CHAR'],
    ['assets/bg\t.svg', 'INVALID_CHAR'],
    ['assets/\u202egnp.svg', 'INVALID_CHAR'],
    ['assets\\bg.svg', 'INVALID_CHAR'],
    ['C:\\Windows\\win.ini', 'INVALID_CHAR'],
    ['d:/secret.png', 'ABSOLUTE_OR_URL'],
    ['assets/bg.png:Zone.Identifier', 'ABSOLUTE_OR_URL'],
    ['/etc/passwd', 'ABSOLUTE_OR_URL'],
    ['~user/secret.svg', 'ABSOLUTE_OR_URL'],
    ['~/secret.svg', 'ABSOLUTE_OR_URL'],
    ['https://evil.com/x.png', 'ABSOLUTE_OR_URL'],
    ['http://evil.com/x.png', 'ABSOLUTE_OR_URL'],
    ['data:image/png;base64,AAAA', 'ABSOLUTE_OR_URL'],
    ['file:///etc/passwd', 'ABSOLUTE_OR_URL'],
    ['//cdn.evil.com/x.png', 'ABSOLUTE_OR_URL'],
    ['../evil.svg', 'TRAVERSAL'],
    ['assets/../../secret.txt', 'TRAVERSAL'],
    ['assets/sub/../../secret.txt', 'TRAVERSAL'],
    ['.', 'TRAVERSAL'],
    ['./assets/bg.svg', 'TRAVERSAL'],
    ['assets/./bg.svg', 'TRAVERSAL'],
    ['assets//bg.svg', 'TRAVERSAL'],
    ['assets/', 'TRAVERSAL'],
    ['assets/%2e%2e/secret.png', 'TRAVERSAL'],
    ['assets/%2fsecret.png', 'TRAVERSAL'],
    ['assets/%5csecret.png', 'TRAVERSAL'],
    ['assets/bg.svg%00.png', 'TRAVERSAL'],
    ['assets/.git/bg.svg', 'INVALID_CHAR'],
    ['assets/.hidden/bg.png', 'INVALID_CHAR'],
    ['assets/bg?v=1.svg', 'INVALID_CHAR'],
    ['assets/bg#1.png', 'INVALID_CHAR'],
    ['assets/a<b.svg', 'INVALID_CHAR'],
    ['assets/a>b.svg', 'INVALID_CHAR'],
    ['assets/a"b.svg', 'INVALID_CHAR'],
    ['assets/a|b.svg', 'INVALID_CHAR'],
    ['assets/a*b.svg', 'INVALID_CHAR'],
    ['assets/dir./bg.svg', 'INVALID_CHAR'],
    ['assets/dir /bg.svg', 'INVALID_CHAR'],
    ['assets/CON.png', 'INVALID_CHAR'],
    ['themes/NUL.json', 'INVALID_CHAR'],
    ['assets/sub/aux.svg', 'INVALID_CHAR'],
    ['assets/COM1.webp', 'INVALID_CHAR'],
    ['assets/lpt9.png', 'INVALID_CHAR'],
  ] as const)('rejects unsafe path %j with code %s', (input, expectedCode) => {
    const result = normalizeSafeRelativePath(input);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(expectedCode);
      expect(result.error.length).toBeGreaterThan(0);
    }
  });

  it('gives an actionable canonical-path hint when rejecting leading "./" or "././"', () => {
    for (const input of ['./assets/bg.svg', '././assets/bg.svg']) {
      const result = normalizeSafeRelativePath(input);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('TRAVERSAL');
        expect(result.error).toContain('"assets/bg.svg"');
      }
    }
  });
});

describe('src/core/paths.ts — Strict Pack File Allowlist & Asset Guard', () => {
  it.each([
    ['plugin.json', 'plugin-manifest', undefined],
    ['submission.json', 'submission-manifest', undefined],
    ['README.md', 'readme', undefined],
    ['LICENSE', 'license', undefined],
    ['LICENSE.md', 'license', undefined],
    ['LICENSE.txt', 'license', undefined],
    ['themes/sunset.json', 'theme', '.json'],
    ['assets/home.svg', 'asset', '.svg'],
    ['assets/voxel/chat.webp', 'asset', '.webp'],
    ['assets/a/b/logo.png', 'asset', '.png'],
    ['assets/photo.jpg', 'asset', '.jpg'],
    ['assets/photo.jpeg', 'asset', '.jpeg'],
  ] as const)(
    'classifies allowlisted pack file "%s" as %s',
    (path, expectedKind, expectedExt) => {
      const result = classifyPackFilePath(path);
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.path).toBe(path);
        expect(result.kind).toBe(expectedKind);
        expect(result.extension).toBe(expectedExt);
      }
    },
  );

  it.each([
    'hooks.json',
    'mcp_config.json',
    'skills/evil/SKILL.md',
    'agents/evil.md',
    'rules/evil.md',
    'install.sh',
    'script.js',
    'LICENSE.html',
    'readme.md',
    'themes/nested/sunset.json',
    'themes/sunset.jsonc',
    'assets/anim.gif',
    'assets/page.html',
    'assets/HOME.SVG',
    'package.json',
  ])('hard-rejects disallowed pack file "%s"', (path) => {
    const result = classifyPackFilePath(path);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('DISALLOWED_PATH');
    }
  });

  it.each(['themes/.json', 'assets/.svg', 'assets/sub/.png', '.git/config'])(
    'hard-rejects hidden dotfile path "%s" as INVALID_CHAR',
    (path) => {
      const result = classifyPackFilePath(path);
      expect(result.ok).toBe(false);
      if (!result.ok) {
        expect(result.code).toBe('INVALID_CHAR');
      }
    },
  );

  it('assertSafeAssetPath accepts valid flat and nested assets and rejects non-assets', () => {
    expect(assertSafeAssetPath('assets/home.svg')).toEqual({
      ok: true,
      path: 'assets/home.svg',
    });
    expect(assertSafeAssetPath('assets/biomes/nether.webp')).toEqual({
      ok: true,
      path: 'assets/biomes/nether.webp',
    });

    const themeFile = assertSafeAssetPath('themes/sunset.json');
    expect(themeFile.ok).toBe(false);

    const traversal = assertSafeAssetPath('../assets/home.svg');
    expect(traversal.ok).toBe(false);

    const gif = assertSafeAssetPath('assets/loop.gif');
    expect(gif.ok).toBe(false);
  });
});
