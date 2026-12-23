import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import type { RegistryIndex } from '../../src/core/registry';
import { SIZE_LIMITS, SPEC_VERSION } from '../../src/core/spec';
import { buildRegistry, runBuildRegistryCli } from '../build-registry';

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
    mkdirSync(join(fullPath, '..'), { recursive: true });
    writeFileSync(fullPath, content);
  }
}

function sha256Hex(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

const ANIMATED_HOME_SVG = [
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80">',
  '  <style>@keyframes shimmer { 0% { opacity: 0.5; } 100% { opacity: 1; } }</style>',
  '  <rect width="120" height="80" fill="#0f172a" />',
  '</svg>',
].join('\n');

const LOGO_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><circle cx="16" cy="16" r="14" fill="#38bdf8"/></svg>';

function makeStarterPack(options: {
  pluginName: string;
  displayName: string;
  license?: string;
  withWallpaper?: boolean;
}): Record<string, string> {
  const license = options.license ?? 'MIT';
  const files: Record<string, string> = {
    'plugin.json': JSON.stringify(
      {
        name: options.pluginName,
        displayName: options.displayName,
        description: `${options.displayName} theme pack for Antigravity.`,
        version: '1.0.0',
        author: { name: 'AgyThemes QA', url: 'https://example.com' },
        logo: 'assets/logo.svg',
      },
      null,
      2,
    ),
    'submission.json': JSON.stringify(
      {
        schemaVersion: 1,
        license,
        tags: options.withWallpaper
          ? ['dark', 'wallpaper', 'animated-svg']
          : ['dark', 'minimal'],
        testedOn: {
          desktopAppVersion: '2.42.0',
          cliCompatible: true,
        },
      },
      null,
      2,
    ),
    'README.md': `# ${options.displayName}\n\nClean test pack.\n`,
    LICENSE: 'MIT License\n',
    'assets/logo.svg': LOGO_SVG,
    [`themes/${options.pluginName}-dark.json`]: JSON.stringify(
      {
        id: `${options.pluginName}-dark`,
        label: `${options.displayName} Dark`,
        mode: 'dark',
        seeds: {
          background: '#0f172a',
          foreground: '#f8fafc',
          primary: '#38bdf8',
          primaryForeground: '#0f172a',
          codeForeground: '#e2e8f0',
          card: '#1e293bcc',
        },
        ...(options.withWallpaper
          ? {
              wallpapers: {
                home: {
                  src: 'assets/home.svg',
                  rendering: 'auto',
                  opacity: 0.9,
                },
              },
            }
          : {}),
      },
      null,
      2,
    ),
  };

  if (options.withWallpaper) {
    files['assets/home.svg'] = ANIMATED_HOME_SVG;
  }

  return files;
}

const HAS_AGY_CLI =
  spawnSync('agy', ['--version'], { stdio: 'ignore' }).status === 0;

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('scripts/build-registry.ts', () => {
  it('generates registry.json, sanitized catalog/<slug>/, and flat downloads/<slug>.zip strictly excluding submission.json', () => {
    const root = createTempDir('agy-build-full-');
    const packsDir = join(root, 'packs');
    const outDir = join(root, 'public');

    writeFileTree(
      join(packsDir, 'aurora-pack'),
      makeStarterPack({
        pluginName: 'aurora-pack',
        displayName: 'Aurora Pack',
        license: 'MIT',
        withWallpaper: true,
      }),
    );
    writeFileTree(
      join(packsDir, 'copyleft-pack'),
      makeStarterPack({
        pluginName: 'copyleft-pack',
        displayName: 'Copyleft Pack',
        license: 'GPL-3.0-only',
        withWallpaper: false,
      }),
    );

    const result = buildRegistry({ packsDir, outDir });
    expect(result.ok).toBe(true);
    expect(result.errors).toHaveLength(0);

    const registryPath = join(outDir, 'registry.json');
    expect(existsSync(registryPath)).toBe(true);

    const parsed = JSON.parse(
      readFileSync(registryPath, 'utf8'),
    ) as RegistryIndex;
    expect(parsed.schemaVersion).toBe(1);
    expect(parsed.specVersion).toBe(SPEC_VERSION);
    expect(parsed.packCount).toBe(2);
    expect(parsed.themeCount).toBe(2);
    expect(parsed.packs.map((p) => p.slug)).toEqual([
      'aurora-pack',
      'copyleft-pack',
    ]);

    const aurora = parsed.packs[0];
    expect(aurora).toBeDefined();
    expect(aurora?.bundleEligible).toBe(true);
    expect(aurora?.hasWallpapers).toBe(true);
    expect(aurora?.hasAnimatedAssets).toBe(true);
    expect(aurora?.modes).toEqual(['dark']);
    expect(aurora?.passesAA).toBe(true);
    expect(aurora?.catalogBaseUrl).toBe('/catalog/aurora-pack');
    expect(aurora?.downloadUrl).toBe('/downloads/aurora-pack.zip');
    expect(aurora?.logoUrl).toBe('/catalog/aurora-pack/assets/logo.svg');
    expect(aurora?.readmeUrl).toBe('/catalog/aurora-pack/README.md');
    expect(aurora?.licenseUrl).toBe('/catalog/aurora-pack/LICENSE');

    const auroraTheme = aurora?.themes[0];
    expect(auroraTheme?.previewSeeds.background).toBe('#0f172a');
    expect(auroraTheme?.jsonUrl).toBe(
      '/catalog/aurora-pack/themes/aurora-pack-dark.json',
    );
    expect(auroraTheme?.animated).toBe(true);
    expect(auroraTheme?.wallpapers.home).toEqual({
      src: 'assets/home.svg',
      url: '/catalog/aurora-pack/assets/home.svg',
      kind: 'svg',
      animated: true,
      rendering: 'auto',
      opacity: 0.9,
    });

    const copyleft = parsed.packs[1];
    expect(copyleft?.bundleEligible).toBe(false);

    // Verify catalog/<slug>/ strips submission.json and keeps sanitized files
    expect(
      existsSync(join(outDir, 'catalog', 'aurora-pack', 'submission.json')),
    ).toBe(false);
    expect(
      existsSync(join(outDir, 'catalog', 'aurora-pack', 'plugin.json')),
    ).toBe(true);
    expect(
      existsSync(join(outDir, 'catalog', 'aurora-pack', 'assets', 'home.svg')),
    ).toBe(true);

    // Verify flat zip layout and zero submission.json
    const zipPath = join(outDir, 'downloads', 'aurora-pack.zip');
    const zipBytes = readFileSync(zipPath);
    expect(zipBytes.byteLength).toBeLessThan(SIZE_LIMITS.MAX_ZIP_BYTES);
    expect(aurora?.zipBytes).toBe(zipBytes.byteLength);
    expect(aurora?.zipSha256).toBe(sha256Hex(zipBytes));

    const unzipped = unzipSync(new Uint8Array(zipBytes));
    const entryNames = Object.keys(unzipped).sort();
    expect(entryNames).toEqual([
      'LICENSE',
      'README.md',
      'assets/home.svg',
      'assets/logo.svg',
      'plugin.json',
      'themes/aurora-pack-dark.json',
    ]);
    expect(entryNames).not.toContain('submission.json');
    expect(entryNames.some((n) => n.startsWith('aurora-pack/'))).toBe(false);
  });

  it('purges stale catalog and download artifacts when a pack is removed', () => {
    const root = createTempDir('agy-build-purge-');
    const packsDir = join(root, 'packs');
    const outDir = join(root, 'public');

    writeFileTree(
      join(packsDir, 'pack-one'),
      makeStarterPack({ pluginName: 'pack-one', displayName: 'Pack One' }),
    );
    writeFileTree(
      join(packsDir, 'pack-two'),
      makeStarterPack({ pluginName: 'pack-two', displayName: 'Pack Two' }),
    );

    expect(buildRegistry({ packsDir, outDir }).ok).toBe(true);
    expect(existsSync(join(outDir, 'catalog', 'pack-one'))).toBe(true);
    expect(existsSync(join(outDir, 'downloads', 'pack-one.zip'))).toBe(true);

    // Remove pack-one and rebuild
    rmSync(join(packsDir, 'pack-one'), { recursive: true, force: true });
    expect(buildRegistry({ packsDir, outDir }).ok).toBe(true);

    expect(existsSync(join(outDir, 'catalog', 'pack-one'))).toBe(false);
    expect(existsSync(join(outDir, 'downloads', 'pack-one.zip'))).toBe(false);
    expect(existsSync(join(outDir, 'catalog', 'pack-two'))).toBe(true);
    expect(existsSync(join(outDir, 'downloads', 'pack-two.zip'))).toBe(true);
  });

  it('produces byte-identical registry.json and .zip files across repeated builds', () => {
    const root = createTempDir('agy-build-determinism-');
    const packsDir = join(root, 'packs');
    const outDirA = join(root, 'out-a');
    const outDirB = join(root, 'out-b');

    writeFileTree(
      join(packsDir, 'zen-pack'),
      makeStarterPack({
        pluginName: 'zen-pack',
        displayName: 'Zen Pack',
        withWallpaper: true,
      }),
    );

    expect(buildRegistry({ packsDir, outDir: outDirA }).ok).toBe(true);
    expect(buildRegistry({ packsDir, outDir: outDirB }).ok).toBe(true);

    const regA = readFileSync(join(outDirA, 'registry.json'));
    const regB = readFileSync(join(outDirB, 'registry.json'));
    expect(Buffer.compare(regA, regB)).toBe(0);

    const zipA = readFileSync(join(outDirA, 'downloads', 'zen-pack.zip'));
    const zipB = readFileSync(join(outDirB, 'downloads', 'zen-pack.zip'));
    expect(Buffer.compare(zipA, zipB)).toBe(0);
    expect(sha256Hex(zipA)).toBe(sha256Hex(zipB));
  });

  it('aborts cleanly on invalid packs without corrupting prior valid build outputs', () => {
    const root = createTempDir('agy-build-abort-');
    const packsDir = join(root, 'packs');
    const outDir = join(root, 'public');

    writeFileTree(
      join(packsDir, 'good-pack'),
      makeStarterPack({ pluginName: 'good-pack', displayName: 'Good Pack' }),
    );
    expect(buildRegistry({ packsDir, outDir }).ok).toBe(true);
    const priorRegistry = readFileSync(join(outDir, 'registry.json'), 'utf8');

    // Introduce an invalid pack with disallowed hooks.json
    writeFileTree(join(packsDir, 'bad-pack'), {
      ...makeStarterPack({ pluginName: 'bad-pack', displayName: 'Bad Pack' }),
      'hooks.json': '{}',
    });

    const stderr: string[] = [];
    const exitCode = runBuildRegistryCli(
      ['--packs-dir', packsDir, '--out-dir', outDir],
      {
        stdout: () => {},
        stderr: (s) => stderr.push(s),
      },
    );
    expect(exitCode).toBe(1);
    expect(stderr.join('')).toContain('bad-pack');

    // Prior valid artifacts remain intact
    expect(readFileSync(join(outDir, 'registry.json'), 'utf8')).toBe(
      priorRegistry,
    );
    expect(existsSync(join(outDir, 'downloads', 'bad-pack.zip'))).toBe(false);
  });

  it('handles missing/empty packs/ directory by emitting empty registry.json and purging stale outputs', () => {
    const root = createTempDir('agy-build-empty-');
    const missingPacksDir = join(root, 'packs');
    const outDir = join(root, 'public');

    // Seed stale artifacts
    writeFileTree(outDir, {
      'catalog/old-pack/plugin.json': '{}',
      'downloads/old-pack.zip': 'stale',
    });

    const stdout: string[] = [];
    const exitCode = runBuildRegistryCli(
      ['--packs-dir', missingPacksDir, '--out-dir', outDir],
      {
        stdout: (s) => stdout.push(s),
        stderr: () => {},
      },
    );
    expect(exitCode).toBe(0);
    expect(existsSync(join(outDir, 'catalog', 'old-pack'))).toBe(false);
    expect(existsSync(join(outDir, 'downloads', 'old-pack.zip'))).toBe(false);

    const index = JSON.parse(
      readFileSync(join(outDir, 'registry.json'), 'utf8'),
    ) as RegistryIndex;
    expect(index).toEqual({
      schemaVersion: 1,
      specVersion: SPEC_VERSION,
      packCount: 0,
      themeCount: 0,
      packs: [],
    });
  });

  it.runIf(HAS_AGY_CLI)(
    'produces a clean .zip that extracts flat and passes real "agy plugin validate --strict"',
    () => {
      const root = createTempDir('agy-build-agy-cli-');
      const packsDir = join(root, 'packs');
      const outDir = join(root, 'public');
      const extractedDir = join(root, 'extracted-aurora');

      writeFileTree(
        join(packsDir, 'aurora-strict'),
        makeStarterPack({
          pluginName: 'aurora-strict',
          displayName: 'Aurora Strict',
          withWallpaper: true,
        }),
      );

      const buildRes = buildRegistry({ packsDir, outDir });
      expect(buildRes.ok).toBe(true);

      const zipBytes = readFileSync(
        join(outDir, 'downloads', 'aurora-strict.zip'),
      );
      const unzipped = unzipSync(new Uint8Array(zipBytes));
      for (const [entryPath, content] of Object.entries(unzipped)) {
        const targetPath = join(extractedDir, ...entryPath.split('/'));
        mkdirSync(join(targetPath, '..'), { recursive: true });
        writeFileSync(targetPath, content);
      }

      expect(existsSync(join(extractedDir, 'plugin.json'))).toBe(true);
      expect(existsSync(join(extractedDir, 'submission.json'))).toBe(false);

      const cliOutput = execFileSync(
        'agy',
        ['plugin', 'validate', extractedDir, '--strict'],
        { encoding: 'utf8' },
      );
      expect(cliOutput.length).toBeGreaterThanOrEqual(0);
    },
  );

  it('percent-encodes CDN asset URLs in registry.json when filenames contain spaces while preserving raw zip/src paths', () => {
    const root = createTempDir('agy-build-encode-url-');
    const packsDir = join(root, 'packs');
    const outDir = join(root, 'public');

    const packFiles = makeStarterPack({
      pluginName: 'space-asset',
      displayName: 'Space Asset',
      withWallpaper: false,
    });
    packFiles['assets/my sky.svg'] = ANIMATED_HOME_SVG;
    packFiles['themes/space-asset-dark.json'] = JSON.stringify(
      {
        id: 'space-asset-dark',
        label: 'Space Asset Dark',
        mode: 'dark',
        seeds: {
          background: '#0f172a',
          foreground: '#f8fafc',
          primary: '#38bdf8',
          primaryForeground: '#0f172a',
          codeForeground: '#e2e8f0',
        },
        wallpapers: {
          home: {
            src: 'assets/my sky.svg',
            rendering: 'auto',
            opacity: 1,
          },
        },
      },
      null,
      2,
    );
    writeFileTree(join(packsDir, 'space-asset'), packFiles);

    const res = buildRegistry({ packsDir, outDir });
    expect(res.ok).toBe(true);
    const homeSlot = res.index?.packs[0]?.themes[0]?.wallpapers.home;
    expect(homeSlot?.src).toBe('assets/my sky.svg');
    expect(homeSlot?.url).toBe('/catalog/space-asset/assets/my%20sky.svg');

    const unzipped = unzipSync(
      new Uint8Array(
        readFileSync(join(outDir, 'downloads', 'space-asset.zip')),
      ),
    );
    expect(Object.keys(unzipped)).toContain('assets/my sky.svg');
  });

  it('returns exit code 1 on unknown CLI flags', () => {
    const stderr: string[] = [];
    const exitCode = runBuildRegistryCli(['--unknown-flag'], {
      stdout: () => {},
      stderr: (s) => stderr.push(s),
    });
    expect(exitCode).toBe(1);
    expect(stderr.join('')).toContain('Unknown option');
  });

  it('populates deterministic UTC updatedAt from git history inside git repositories', () => {
    const root = createTempDir('agy-build-git-dates-');
    const packsDir = join(root, 'packs');
    const outDir = join(root, 'public');

    execFileSync('git', ['init'], { cwd: root, stdio: 'ignore' });
    execFileSync('git', ['config', 'user.email', 'qa@example.com'], {
      cwd: root,
      stdio: 'ignore',
    });
    execFileSync('git', ['config', 'user.name', 'AgyThemes QA'], {
      cwd: root,
      stdio: 'ignore',
    });

    writeFileTree(
      join(packsDir, 'older-pack'),
      makeStarterPack({ pluginName: 'older-pack', displayName: 'Older Pack' }),
    );
    execFileSync('git', ['add', '.'], { cwd: root, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'add older'], {
      cwd: root,
      stdio: 'ignore',
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: '2026-12-01T10:00:00Z',
        GIT_COMMITTER_DATE: '2026-12-01T10:00:00Z',
      },
    });

    writeFileTree(
      join(packsDir, 'newer-pack'),
      makeStarterPack({ pluginName: 'newer-pack', displayName: 'Newer Pack' }),
    );
    execFileSync('git', ['add', '.'], { cwd: root, stdio: 'ignore' });
    execFileSync('git', ['commit', '-m', 'add newer'], {
      cwd: root,
      stdio: 'ignore',
      env: {
        ...process.env,
        GIT_AUTHOR_DATE: '2026-12-20T15:30:00+08:00',
        GIT_COMMITTER_DATE: '2026-12-20T15:30:00+08:00',
      },
    });

    const res = buildRegistry({ packsDir, outDir });
    expect(res.ok).toBe(true);
    const bySlug = new Map(res.index?.packs.map((p) => [p.slug, p]));
    expect(bySlug.get('older-pack')?.updatedAt).toBe(
      '2026-12-01T10:00:00.000Z',
    );
    expect(bySlug.get('newer-pack')?.updatedAt).toBe(
      '2026-12-20T07:30:00.000Z',
    );
  });
});
