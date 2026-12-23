import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  type Stats,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { SIZE_LIMITS } from '../../src/core/spec';
import {
  type DiskWalkerFs,
  formatValidationMarkdown,
  formatValidationText,
  runValidatePacksCli,
  validatePacksDirectory,
} from '../validate-packs';

const tempDirs: string[] = [];

function createTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

function writeFileTree(
  rootDir: string,
  files: Readonly<Record<string, string | Uint8Array>>,
): void {
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = join(rootDir, ...relPath.split('/'));
    const parentDir = join(fullPath, '..');
    mkdirSync(parentDir, { recursive: true });
    writeFileSync(fullPath, content);
  }
}

const VALID_ANIMATED_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
  '  <style>@keyframes drift { from { opacity: 0.4; } to { opacity: 1; } }</style>',
  '  <rect width="100" height="100" fill="#111827" />',
  '</svg>',
].join('\n');

function createValidPackFiles(overrides?: {
  pluginName?: string;
  themeLabel?: string;
  themeMode?: 'dark' | 'light';
  withWallpaper?: boolean;
  withLowContrast?: boolean;
  withOrphanAsset?: boolean;
  license?: string;
}): Record<string, string> {
  const pluginName = overrides?.pluginName ?? 'midnight-slate';
  const themeLabel = overrides?.themeLabel ?? 'Midnight Slate';
  const themeMode = overrides?.themeMode ?? 'dark';
  const license = overrides?.license ?? 'MIT';

  const seeds = overrides?.withLowContrast
    ? {
        background: '#1e1e1e',
        foreground: '#2b2b2b',
        primary: '#222222',
        primaryForeground: '#2a2a2a',
        codeForeground: '#262626',
      }
    : {
        background: '#0f172a',
        foreground: '#f8fafc',
        primary: '#38bdf8',
        primaryForeground: '#0f172a',
        codeForeground: '#e2e8f0',
        card: '#1e293bcc',
      };

  const themeObj: Record<string, unknown> = {
    id: `${pluginName}-dark`,
    label: themeLabel,
    mode: themeMode,
    seeds,
    ...(overrides?.withWallpaper
      ? {
          wallpapers: {
            home: {
              src: 'assets/home.svg',
              rendering: 'auto',
              opacity: 0.85,
            },
          },
        }
      : {}),
  };

  const files: Record<string, string> = {
    'plugin.json': JSON.stringify(
      {
        name: pluginName,
        displayName: themeLabel,
        description: 'A clean test theme pack for AgyThemes.',
        version: '1.0.0',
        author: 'Test Creator',
      },
      null,
      2,
    ),
    'submission.json': JSON.stringify(
      {
        schemaVersion: 1,
        license,
        tags: ['dark', 'minimal'],
        testedOn: {
          desktopAppVersion: '2.42.0',
          cliCompatible: true,
        },
      },
      null,
      2,
    ),
    [`themes/${pluginName}-dark.json`]: JSON.stringify(themeObj, null, 2),
  };

  if (overrides?.withWallpaper) {
    files['assets/home.svg'] = VALID_ANIMATED_SVG;
  }

  if (overrides?.withOrphanAsset) {
    files['assets/unused.svg'] =
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>';
  }

  return files;
}

function createDirSymlinkOrJunction(target: string, linkPath: string): void {
  const linkType = process.platform === 'win32' ? 'junction' : 'dir';
  symlinkSync(target, linkPath, linkType);
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('scripts/validate-packs.ts', () => {
  it('handles missing and empty packs/ directories gracefully with exit code 0', () => {
    const root = createTempDir('agy-validate-empty-');
    const missingPacksDir = join(root, 'packs');

    const missingReport = validatePacksDirectory(missingPacksDir);
    expect(missingReport.ok).toBe(true);
    expect(missingReport.packsDirExists).toBe(false);
    expect(missingReport.packs).toHaveLength(0);
    expect(missingReport.totalErrors).toBe(0);

    const out: string[] = [];
    const err: string[] = [];
    const missingExit = runValidatePacksCli(['--packs-dir', missingPacksDir], {
      stdout: (s) => out.push(s),
      stderr: (s) => err.push(s),
    });
    expect(missingExit).toBe(0);
    expect(err).toHaveLength(0);
    expect(out.join('')).toContain('0 packs');

    mkdirSync(missingPacksDir, { recursive: true });
    const emptyReport = validatePacksDirectory(missingPacksDir);
    expect(emptyReport.ok).toBe(true);
    expect(emptyReport.packsDirExists).toBe(true);
    expect(emptyReport.packs).toHaveLength(0);
  });

  it('validates palette-only and animated-SVG wallpaper packs cleanly', () => {
    const root = createTempDir('agy-validate-ok-');
    const packsDir = join(root, 'packs');

    writeFileTree(
      join(packsDir, 'palette-pack'),
      createValidPackFiles({
        pluginName: 'palette-pack',
        themeLabel: 'Palette Pack',
      }),
    );
    writeFileTree(
      join(packsDir, 'wallpaper-pack'),
      createValidPackFiles({
        pluginName: 'wallpaper-pack',
        themeLabel: 'Wallpaper Pack',
        withWallpaper: true,
      }),
    );

    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(true);
    expect(report.totalErrors).toBe(0);
    expect(report.totalWarnings).toBe(0);
    expect(report.packs.map((p) => p.slug)).toEqual([
      'palette-pack',
      'wallpaper-pack',
    ]);

    const wallpaperPack = report.packs.find((p) => p.slug === 'wallpaper-pack');
    expect(wallpaperPack?.validation.summary.hasWallpapers).toBe(true);
    expect(wallpaperPack?.validation.summary.hasAnimatedAssets).toBe(true);

    const stdout: string[] = [];
    const exitCode = runValidatePacksCli(['--packs-dir', packsDir], {
      stdout: (s) => stdout.push(s),
      stderr: () => {},
    });
    expect(exitCode).toBe(0);
    expect(stdout.join('')).toContain('2 packs');
  });

  it('exits 0 on warning-only packs (ORPHAN_ASSET and LOW_CONTRAST) and formats markdown summary', () => {
    const root = createTempDir('agy-validate-warn-');
    const packsDir = join(root, 'packs');

    writeFileTree(
      join(packsDir, 'soft-warn-pack'),
      createValidPackFiles({
        pluginName: 'soft-warn-pack',
        themeLabel: 'Soft Warn Pack',
        withLowContrast: true,
        withOrphanAsset: true,
      }),
    );

    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(true);
    expect(report.totalErrors).toBe(0);
    expect(report.totalWarnings).toBeGreaterThanOrEqual(2);

    const stdout: string[] = [];
    const exitCode = runValidatePacksCli(
      ['--packs-dir', packsDir, '--markdown'],
      {
        stdout: (s) => stdout.push(s),
        stderr: () => {},
      },
    );
    expect(exitCode).toBe(0);

    const md = stdout.join('');
    expect(md).toContain('soft-warn-pack');
    expect(md).toContain('ORPHAN_ASSET');
    expect(md).toContain('LOW_CONTRAST');
    expect(formatValidationMarkdown(report)).toBe(md);
    expect(formatValidationText(report)).toContain('ORPHAN_ASSET');
  });

  it('hard-rejects directory symlinks/junctions at packs root, pack root, and nested inside a pack', () => {
    const root = createTempDir('agy-validate-dir-symlink-');
    const externalTarget = join(root, 'external-secret');
    mkdirSync(externalTarget, { recursive: true });
    writeFileSync(join(externalTarget, 'secret.txt'), 'top-secret');

    // Case 1: packs/ itself is a symlink/junction
    const linkedPacksRoot = join(root, 'linked-packs');
    createDirSymlinkOrJunction(externalTarget, linkedPacksRoot);
    const rootReport = validatePacksDirectory(linkedPacksRoot);
    expect(rootReport.ok).toBe(false);
    expect(
      rootReport.globalErrors.some((e) => e.code === 'SYMLINK_REJECTED'),
    ).toBe(true);

    // Case 2: packs/<slug> is a symlink/junction
    const packsDir = join(root, 'packs');
    mkdirSync(packsDir, { recursive: true });
    createDirSymlinkOrJunction(externalTarget, join(packsDir, 'linked-pack'));

    // Case 3: nested dir symlink inside a valid pack's assets/
    writeFileTree(
      join(packsDir, 'nested-link-pack'),
      createValidPackFiles({
        pluginName: 'nested-link-pack',
        themeLabel: 'Nested Link Pack',
      }),
    );
    mkdirSync(join(packsDir, 'nested-link-pack', 'assets'), {
      recursive: true,
    });
    createDirSymlinkOrJunction(
      externalTarget,
      join(packsDir, 'nested-link-pack', 'assets', 'escape'),
    );

    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(false);

    const linkedPack = report.packs.find((p) => p.slug === 'linked-pack');
    expect(linkedPack?.ok).toBe(false);
    expect(
      linkedPack?.ioErrors.some((e) => e.code === 'SYMLINK_REJECTED'),
    ).toBe(true);
    expect(linkedPack?.validation.errors).toHaveLength(0);

    const nestedPack = report.packs.find((p) => p.slug === 'nested-link-pack');
    expect(nestedPack?.ok).toBe(false);
    expect(
      nestedPack?.ioErrors.some(
        (e) => e.code === 'SYMLINK_REJECTED' && e.path === 'assets/escape',
      ),
    ).toBe(true);
  });

  it('hard-rejects file symlinks and non-regular files (FIFO/socket) without reading them', () => {
    const root = createTempDir('agy-validate-file-symlink-');
    const packsDir = join(root, 'packs');
    writeFileTree(
      join(packsDir, 'link-test'),
      createValidPackFiles({
        pluginName: 'link-test',
        themeLabel: 'Link Test',
      }),
    );
    writeFileSync(
      join(packsDir, 'link-test', 'assets-placeholder.txt'),
      'dummy',
    );
    const evilTarget = join(root, 'outside.svg');
    writeFileSync(evilTarget, VALID_ANIMATED_SVG);
    mkdirSync(join(packsDir, 'link-test', 'assets'), { recursive: true });

    // Real file symlink check whenever OS grants symlink creation privilege
    const realFileLink = join(packsDir, 'link-test', 'assets', 'real-link.svg');
    let createdRealFileSymlink = false;
    try {
      symlinkSync(evilTarget, realFileLink, 'file');
      createdRealFileSymlink = true;
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code !== 'EPERM' && code !== 'EACCES') {
        throw error;
      }
    }

    if (createdRealFileSymlink) {
      const realReport = validatePacksDirectory(packsDir);
      expect(realReport.ok).toBe(false);
      expect(
        realReport.packs[0]?.ioErrors.some(
          (e) =>
            e.code === 'SYMLINK_REJECTED' && e.path === 'assets/real-link.svg',
        ),
      ).toBe(true);
      rmSync(realFileLink, { force: true });
    }

    // Deterministic lstat seam verifying both file symlink and non-regular FIFO/socket
    // on every OS (including unprivileged Windows) AND guaranteeing readFileSync is never called.
    rmSync(join(packsDir, 'link-test', 'assets-placeholder.txt'), {
      force: true,
    });
    const fakeSymlinkPath = join(
      packsDir,
      'link-test',
      'assets',
      'fake-link.svg',
    );
    const fakeFifoPath = join(packsDir, 'link-test', 'assets', 'fake-fifo.svg');
    writeFileSync(fakeSymlinkPath, 'do-not-read');
    writeFileSync(fakeFifoPath, 'do-not-read');

    const readSpy = vi.fn(readFileSync);
    const injectedFs: DiskWalkerFs = {
      lstatSync: ((p: Parameters<typeof lstatSync>[0]) => {
        const str = String(p);
        const real = lstatSync(p);
        if (str === fakeSymlinkPath) {
          return {
            ...real,
            isSymbolicLink: () => true,
            isDirectory: () => false,
            isFile: () => false,
          } as unknown as Stats;
        }
        if (str === fakeFifoPath) {
          return {
            ...real,
            isSymbolicLink: () => false,
            isDirectory: () => false,
            isFile: () => false,
          } as unknown as Stats;
        }
        return real;
      }) as typeof lstatSync,
      readdirSync,
      readFileSync: readSpy as unknown as typeof readFileSync,
    };

    const report = validatePacksDirectory(packsDir, injectedFs);
    expect(report.ok).toBe(false);
    const ioErrors = report.packs[0]?.ioErrors ?? [];
    expect(
      ioErrors.some(
        (e) =>
          e.code === 'SYMLINK_REJECTED' && e.path === 'assets/fake-link.svg',
      ),
    ).toBe(true);
    expect(
      ioErrors.some(
        (e) =>
          e.code === 'NON_REGULAR_FILE' && e.path === 'assets/fake-fifo.svg',
      ),
    ).toBe(true);

    const readPaths = readSpy.mock.calls.map((call) => String(call[0]));
    expect(readPaths).not.toContain(fakeSymlinkPath);
    expect(readPaths).not.toContain(fakeFifoPath);
  });

  it('rejects disallowed payloads (hooks.json, mcp_config.json, empty skills/ dir, stray files in packs/)', () => {
    const root = createTempDir('agy-validate-disallowed-');
    const packsDir = join(root, 'packs');

    writeFileTree(join(packsDir, 'evil-pack'), {
      ...createValidPackFiles({
        pluginName: 'evil-pack',
        themeLabel: 'Evil Pack',
      }),
      'hooks.json': '{"hooks":[]}',
      'mcp_config.json': '{"mcpServers":{}}',
    });
    mkdirSync(join(packsDir, 'evil-pack', 'skills'), { recursive: true });
    writeFileSync(join(packsDir, 'stray-file.txt'), 'not a pack directory');

    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(false);
    expect(
      report.globalErrors.some((e) => e.code === 'NON_DIRECTORY_PACK_ENTRY'),
    ).toBe(true);

    const evilPack = report.packs.find((p) => p.slug === 'evil-pack');
    expect(evilPack?.ok).toBe(false);
    expect(
      evilPack?.ioErrors.some(
        (e) => e.code === 'DISALLOWED_DIRECTORY' && e.path === 'skills',
      ),
    ).toBe(true);
    expect(
      evilPack?.validation.errors.some((e) => e.path === 'hooks.json'),
    ).toBe(true);
    expect(
      evilPack?.validation.errors.some((e) => e.path === 'mcp_config.json'),
    ).toBe(true);
  });

  it('enforces pre-read lstat.size 20 MiB guard BEFORE calling readFileSync', () => {
    const root = createTempDir('agy-validate-oom-');
    const packsDir = join(root, 'packs');
    writeFileTree(
      join(packsDir, 'giant-pack'),
      createValidPackFiles({
        pluginName: 'giant-pack',
        themeLabel: 'Giant Pack',
        withWallpaper: true,
      }),
    );

    const giantAssetPath = join(packsDir, 'giant-pack', 'assets', 'home.svg');
    const readSpy = vi.fn(readFileSync);

    const injectedFs: DiskWalkerFs = {
      lstatSync: ((p: Parameters<typeof lstatSync>[0]) => {
        const real = lstatSync(p);
        if (String(p) === giantAssetPath) {
          return {
            ...real,
            size: SIZE_LIMITS.MAX_PACK_TOTAL_BYTES + 1,
            isSymbolicLink: () => false,
            isDirectory: () => false,
            isFile: () => true,
          } as unknown as Stats;
        }
        return real;
      }) as typeof lstatSync,
      readdirSync,
      readFileSync: readSpy as unknown as typeof readFileSync,
    };

    const report = validatePacksDirectory(packsDir, injectedFs);
    expect(report.ok).toBe(false);
    const pack = report.packs[0];
    expect(
      pack?.ioErrors.some(
        (e) => e.code === 'PACK_SIZE_EXCEEDED' && e.path === 'assets/home.svg',
      ),
    ).toBe(true);
    expect(readSpy.mock.calls.map((c) => String(c[0]))).not.toContain(
      giantAssetPath,
    );
  });

  it('rejects global plugin.json name collisions across two pack directories with exit code 1', () => {
    const root = createTempDir('agy-validate-collision-');
    const packsDir = join(root, 'packs');

    writeFileTree(
      join(packsDir, 'pack-alpha'),
      createValidPackFiles({
        pluginName: 'duplicate-plugin',
        themeLabel: 'Alpha Theme',
      }),
    );
    writeFileTree(
      join(packsDir, 'pack-beta'),
      createValidPackFiles({
        pluginName: 'duplicate-plugin',
        themeLabel: 'Beta Theme',
      }),
    );

    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(false);
    expect(
      report.globalErrors.some(
        (e) => e.code === 'GLOBAL_PLUGIN_NAME_COLLISION',
      ),
    ).toBe(true);

    const stderr: string[] = [];
    const exitCode = runValidatePacksCli(['--packs-dir', packsDir], {
      stdout: () => {},
      stderr: (s) => stderr.push(s),
    });
    expect(exitCode).toBe(1);
    expect(stderr.join('')).toContain('GLOBAL_PLUGIN_NAME_COLLISION');
  });

  it('returns exit code 1 on unknown CLI flags', () => {
    const stderr: string[] = [];
    const exitCode = runValidatePacksCli(['--bogus-flag'], {
      stdout: () => {},
      stderr: (s) => stderr.push(s),
    });
    expect(exitCode).toBe(1);
    expect(stderr.join('')).toContain('Unknown option');
  });

  it('escapes HTML-special characters in --markdown output and emits failing markdown to stdout with exit 1', () => {
    const root = createTempDir('agy-validate-md-escape-');
    const packsDir = join(root, 'packs');

    // Use injected fs so we can simulate an adversarial folder name containing `<img ...>` even on Windows
    const fakePackName = 'evil<img src=x onerror=alert(1)>';
    mkdirSync(packsDir, { recursive: true });
    const fakeDir = join(packsDir, 'placeholder');
    mkdirSync(fakeDir, { recursive: true });

    const injectedFs: DiskWalkerFs = {
      lstatSync: ((p: Parameters<typeof lstatSync>[0]) => {
        if (String(p) === join(packsDir, fakePackName)) {
          return lstatSync(fakeDir);
        }
        return lstatSync(p);
      }) as typeof lstatSync,
      readdirSync: ((p: Parameters<typeof readdirSync>[0]) => {
        if (String(p) === packsDir) {
          return [fakePackName] as unknown as ReturnType<typeof readdirSync>;
        }
        if (String(p) === join(packsDir, fakePackName)) {
          return [] as unknown as ReturnType<typeof readdirSync>;
        }
        return readdirSync(p);
      }) as typeof readdirSync,
      readFileSync,
    };

    const report = validatePacksDirectory(packsDir, injectedFs);
    expect(report.ok).toBe(false);
    const md = formatValidationMarkdown(report);
    expect(md).not.toContain('<img ');
    expect(md).toContain('&lt;img ');
    expect(md).toContain('| N/A |');
    expect(md).not.toContain('| Low Contrast |');

    // Also verify failing CLI with --markdown writes report to stdout and exits 1
    writeFileTree(join(packsDir, 'broken-pack'), { 'plugin.json': '{}' });
    rmSync(fakeDir, { recursive: true, force: true });
    const stdout: string[] = [];
    const stderr: string[] = [];
    const exitCode = runValidatePacksCli(
      ['--packs-dir', packsDir, '--markdown'],
      {
        stdout: (s) => stdout.push(s),
        stderr: (s) => stderr.push(s),
      },
    );
    expect(exitCode).toBe(1);
    expect(stderr).toHaveLength(0);
    expect(stdout.join('')).toContain('FAIL');
    expect(stdout.join('')).toContain('broken-pack');
  });

  it('rejects empty directories under assets/ with unsafe characters or percent-encoded traversal', () => {
    const root = createTempDir('agy-validate-unsafe-dir-');
    const packsDir = join(root, 'packs');
    writeFileTree(
      join(packsDir, 'unsafe-dir-pack'),
      createValidPackFiles({
        pluginName: 'unsafe-dir-pack',
        themeLabel: 'Unsafe Dir Pack',
      }),
    );
    mkdirSync(join(packsDir, 'unsafe-dir-pack', 'assets', 'bad#hash'), {
      recursive: true,
    });
    mkdirSync(join(packsDir, 'unsafe-dir-pack', 'assets', '%2e%2e'), {
      recursive: true,
    });

    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(false);
    const ioErrors = report.packs[0]?.ioErrors ?? [];
    expect(
      ioErrors.some(
        (e) =>
          e.code === 'DISALLOWED_DIRECTORY' && e.path === 'assets/bad#hash',
      ),
    ).toBe(true);
    expect(
      ioErrors.some(
        (e) => e.code === 'DISALLOWED_DIRECTORY' && e.path === 'assets/%2e%2e',
      ),
    ).toBe(true);
  });

  it('rejects cumulative multi-file pack size exceeding 20 MiB BEFORE reading the overflowing file', () => {
    const root = createTempDir('agy-validate-cum-oom-');
    const packsDir = join(root, 'packs');
    writeFileTree(join(packsDir, 'cum-pack'), {
      ...createValidPackFiles({
        pluginName: 'cum-pack',
        themeLabel: 'Cum Pack',
        withWallpaper: true,
      }),
      'assets/second.svg': VALID_ANIMATED_SVG,
    });

    const firstAsset = join(packsDir, 'cum-pack', 'assets', 'home.svg');
    const secondAsset = join(packsDir, 'cum-pack', 'assets', 'second.svg');
    const readSpy = vi.fn(readFileSync);

    const injectedFs: DiskWalkerFs = {
      lstatSync: ((p: Parameters<typeof lstatSync>[0]) => {
        const real = lstatSync(p);
        const str = String(p);
        if (str === firstAsset || str === secondAsset) {
          return {
            ...real,
            size: 12 * 1024 * 1024, // 12 MiB each -> cumulative 24 MiB > 20 MiB
            isSymbolicLink: () => false,
            isDirectory: () => false,
            isFile: () => true,
          } as unknown as Stats;
        }
        return real;
      }) as typeof lstatSync,
      readdirSync,
      readFileSync: readSpy as unknown as typeof readFileSync,
    };

    const report = validatePacksDirectory(packsDir, injectedFs);
    expect(report.ok).toBe(false);
    expect(
      report.packs[0]?.ioErrors.some(
        (e) =>
          e.code === 'PACK_SIZE_EXCEEDED' && e.path === 'assets/second.svg',
      ),
    ).toBe(true);
    expect(readSpy.mock.calls.map((c) => String(c[0]))).not.toContain(
      secondAsset,
    );
  });

  it('halts and rejects empty directory bombs exceeding MAX_DIRS_PER_PACK', () => {
    const root = createTempDir('agy-validate-dir-bomb-');
    const packsDir = join(root, 'packs');
    writeFileTree(
      join(packsDir, 'dir-bomb'),
      createValidPackFiles({
        pluginName: 'dir-bomb',
        themeLabel: 'Dir Bomb',
      }),
    );

    // Create 70 empty subdirectories under assets/ (> 64 cap)
    for (let i = 0; i < 70; i += 1) {
      mkdirSync(join(packsDir, 'dir-bomb', 'assets', `dir-${i}`), {
        recursive: true,
      });
    }

    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(false);
    const dirCapErrors = (report.packs[0]?.ioErrors ?? []).filter(
      (e) => e.code === 'MAX_DIRECTORIES_EXCEEDED',
    );
    expect(dirCapErrors).toHaveLength(1);
    expect(report.packs[0]?.validation.errors).toHaveLength(0);
    expect(report.packs[0]?.validation.warnings).toHaveLength(0);
  });

  it('escapes Markdown links/images/mentions and caps diagnostic PR comments under GitHub limits', () => {
    const md = formatValidationMarkdown({
      ok: false,
      packsDir: '/tmp/packs',
      packsDirExists: true,
      packs: [
        {
          slug: 'evil-@everyone-[click](https://evil.example)',
          files: {},
          ok: false,
          ioErrors: Array.from({ length: 450 }, (_, idx) => ({
            code: 'DISALLOWED_PATH',
            path: `assets/p-${idx}.png`,
            message: `Injected ![beacon](https://evil.example/pixel-${idx}.png) @here ${'x'.repeat(120)}`,
          })),
          validation: {
            ok: false,
            slug: 'evil',
            errors: [],
            warnings: [],
            summary: {
              slug: 'evil',
              totalBytes: 0,
              fileCount: 0,
              hasReadme: false,
              hasWallpapers: false,
              hasAnimatedAssets: false,
              assets: {},
              themes: [],
            },
          },
        },
      ],
      globalErrors: [],
      totalErrors: 450,
      totalWarnings: 0,
    });

    expect(md.length).toBeLessThanOrEqual(48_000);
    expect(md).not.toContain('![beacon](');
    expect(md).not.toContain('@everyone');
    expect(md).not.toContain('@here');
  });
});
