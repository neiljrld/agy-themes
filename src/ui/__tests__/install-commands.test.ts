import { describe, expect, it } from 'vitest';
import { buildInstallCommands } from '../lib/install-commands';

describe('buildInstallCommands', () => {
  it('generates quoted PowerShell and POSIX commands with zero iex or curl|bash', () => {
    const cmds = buildInstallCommands(
      'voxel-biomes',
      'https://agy-themes.pages.dev',
    );

    expect(cmds.downloadUrl).toBe(
      'https://agy-themes.pages.dev/downloads/voxel-biomes.zip',
    );
    expect(cmds.powerShell).toContain(
      '"https://agy-themes.pages.dev/downloads/voxel-biomes.zip"',
    );
    expect(cmds.powerShell).toContain(
      '"$HOME\\.gemini\\config\\plugins\\voxel-biomes"',
    );
    expect(cmds.powerShell.toLowerCase()).not.toContain('iex');

    expect(cmds.posix).toContain(
      '"https://agy-themes.pages.dev/downloads/voxel-biomes.zip"',
    );
    expect(cmds.posix).toContain('"$HOME/.gemini/config/plugins/voxel-biomes"');
    expect(cmds.posix).not.toMatch(/\|\s*(?:ba)?sh/);

    expect(cmds.agyCliNote).toBe('agy plugin install "./voxel-biomes"');
    expect(cmds.uninstallNote).toContain('Default');
  });

  it('rejects invalid or injection-prone pack slugs', () => {
    expect(() => buildInstallCommands('../evil')).toThrow(/Invalid pack slug/);
    expect(() => buildInstallCommands('foo; rm -rf /')).toThrow(
      /Invalid pack slug/,
    );
    expect(() => buildInstallCommands('UPPERCASE')).toThrow(
      /Invalid pack slug/,
    );
  });
});
