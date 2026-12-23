import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { afterEach, describe, expect, it } from 'vitest';
import { buildRegistry } from '../build-registry';
import { intakeZipArchive, MAX_INTAKE_ZIP_ENTRIES } from '../intake-zip';
import { validatePacksDirectory } from '../validate-packs';

const encoder = new TextEncoder();
const tempDirs: string[] = [];

function makeTempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) {
      rmSync(dir, { recursive: true, force: true });
    }
  }
});

const SAMPLE_PLUGIN = JSON.stringify({
  name: 'solar-drift',
  displayName: 'Solar Drift',
  description: 'Community simulation test theme pack.',
  version: '1.0.0',
  author: { name: 'Community Tester', url: 'https://github.com/example' },
  repository: 'https://github.com/example/solar-drift',
});

const SAMPLE_SUBMISSION = JSON.stringify({
  schemaVersion: 1,
  license: 'MIT',
  tags: ['dark', 'minimal'],
  testedOn: { desktopAppVersion: '2.42.0', cliCompatible: true },
});

const SAMPLE_THEME = JSON.stringify({
  id: 'solar-drift-dark',
  label: 'Solar Drift',
  mode: 'dark',
  seeds: {
    background: '#141218',
    foreground: '#f4efe8',
    primary: '#f59e0b',
    primaryForeground: '#141218',
    codeForeground: '#fde68a',
  },
  wallpapers: {
    home: { src: 'assets/horizon.svg', rendering: 'auto', opacity: 0.9 },
  },
});

const SAMPLE_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 80"><style>@keyframes glow { 0% { opacity: 0.7; } 100% { opacity: 1; } }</style><rect width="120" height="80" fill="#141218"/><circle class="sun" cx="60" cy="40" r="14" fill="#f59e0b" style="animation: glow 4s ease-in-out infinite alternate;"/></svg>';

const GIF_MAGIC = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00,
]);

describe('End-to-End Theme Submission Simulations (No-Git .zip + PR Folder + Attacker Payloads)', () => {
  it('accepts a valid community .zip (both wrapped <slug>/ and flat root), writes to packs/, passes validate:packs, and builds clean registry + download zip', () => {
    const workspace = makeTempDir('agy-sim-valid-');
    const packsDir = join(workspace, 'packs');
    const outDir = join(workspace, 'public');
    mkdirSync(packsDir, { recursive: true });

    // Wrapped <slug>/ archive as submitted on GitHub Issue Form
    const wrappedZip = zipSync({
      'solar-drift/plugin.json': encoder.encode(SAMPLE_PLUGIN),
      'solar-drift/submission.json': encoder.encode(SAMPLE_SUBMISSION),
      'solar-drift/themes/solar-drift.json': encoder.encode(SAMPLE_THEME),
      'solar-drift/assets/horizon.svg': encoder.encode(SAMPLE_SVG),
    });

    const intake = intakeZipArchive({
      slug: 'solar-drift',
      zipBytes: wrappedZip,
      packsDir,
    });

    expect(intake.ok).toBe(true);
    expect(intake.filesWritten).toBe(4);
    expect(existsSync(join(packsDir, 'solar-drift', 'plugin.json'))).toBe(true);

    // Downstream CI validator + registry builder pass end-to-end
    const report = validatePacksDirectory(packsDir);
    expect(report.ok).toBe(true);
    expect(report.totalErrors).toBe(0);

    const built = buildRegistry({ packsDir, outDir });
    expect(built.ok).toBe(true);
    expect(built.index?.packCount).toBe(1);
    expect(built.index?.packs[0]?.hasAnimatedAssets).toBe(true);
    // submission.json stripped from public catalog & downloadable zip
    expect(
      existsSync(join(outDir, 'catalog', 'solar-drift', 'submission.json')),
    ).toBe(false);
    expect(existsSync(join(outDir, 'downloads', 'solar-drift.zip'))).toBe(true);
  });

  it('rejects global plugin.json name collision against existing packs in packs/ without writing files', () => {
    const workspace = makeTempDir('agy-sim-collision-');
    const packsDir = join(workspace, 'packs');
    const existingDir = join(packsDir, 'voxel-biomes');
    mkdirSync(join(existingDir, 'themes'), { recursive: true });
    writeFileSync(
      join(existingDir, 'plugin.json'),
      JSON.stringify({
        name: 'voxel-biomes',
        description: 'Existing pack.',
      }),
    );
    writeFileSync(join(existingDir, 'submission.json'), SAMPLE_SUBMISSION);
    writeFileSync(
      join(existingDir, 'themes', 'main.json'),
      JSON.stringify({ id: 'main', label: 'Voxel Main', mode: 'dark' }),
    );

    const collidingZip = zipSync({
      'plugin.json': encoder.encode(
        JSON.stringify({
          name: 'voxel-biomes',
          description: 'Spoofing existing plugin name!',
        }),
      ),
      'submission.json': encoder.encode(SAMPLE_SUBMISSION),
      'themes/custom.json': encoder.encode(
        JSON.stringify({ id: 'custom', label: 'Custom Dark', mode: 'dark' }),
      ),
    });

    const result = intakeZipArchive({
      slug: 'impostor-pack',
      zipBytes: collidingZip,
      packsDir,
    });

    expect(result.ok).toBe(false);
    expect(
      result.errors.some((e) => e.code === 'GLOBAL_PLUGIN_NAME_COLLISION'),
    ).toBe(true);
    expect(result.filesWritten).toBe(0);
    expect(existsSync(join(packsDir, 'impostor-pack'))).toBe(false);
  });

  it('blocks Zip Slip, hooks.json, <svg:script>, disguised .gif, and entry-bomb archives in memory with zero disk writes', () => {
    const workspace = makeTempDir('agy-sim-attack-');
    const packsDir = join(workspace, 'packs');
    mkdirSync(packsDir, { recursive: true });

    const hostileZip = zipSync({
      'plugin.json': encoder.encode(SAMPLE_PLUGIN),
      'submission.json': encoder.encode(SAMPLE_SUBMISSION),
      'themes/solar-drift.json': encoder.encode(SAMPLE_THEME),
      '../../.github/workflows/pwn.yml': encoder.encode('on: push'),
      'hooks.json': encoder.encode('{"PreToolUse":[]}'),
      'assets/horizon.svg': encoder.encode(
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg"><svg:script>alert(1)</svg:script></svg>',
      ),
      'assets/disguised.png': GIF_MAGIC,
    });

    const hostileResult = intakeZipArchive({
      slug: 'evil-pack',
      zipBytes: hostileZip,
      packsDir,
    });

    expect(hostileResult.ok).toBe(false);
    expect(hostileResult.filesWritten).toBe(0);
    expect(existsSync(join(packsDir, 'evil-pack'))).toBe(false);
    expect(hostileResult.errors.some((e) => e.code === 'TRAVERSAL')).toBe(true);
    expect(hostileResult.errors.some((e) => e.code === 'DISALLOWED_PATH')).toBe(
      true,
    );
    expect(
      hostileResult.errors.some((e) => e.code === 'SVG_DISALLOWED_ELEMENT'),
    ).toBe(true);
    expect(
      hostileResult.errors.some((e) => e.code === 'RASTER_UNSUPPORTED_GIF'),
    ).toBe(true);

    // Entry-count zip bomb check
    const bombEntries: Record<string, Uint8Array> = {};
    for (let i = 0; i <= MAX_INTAKE_ZIP_ENTRIES; i += 1) {
      bombEntries[`themes/t-${i}.json`] = encoder.encode('{}');
    }
    const bombResult = intakeZipArchive({
      slug: 'bomb-pack',
      zipBytes: zipSync(bombEntries),
      packsDir,
    });
    expect(bombResult.ok).toBe(false);
    expect(
      bombResult.errors.some((e) => e.code === 'UNSAFE_OR_CORRUPT_ZIP'),
    ).toBe(true);
    expect(existsSync(join(packsDir, 'bomb-pack'))).toBe(false);
  });
});
