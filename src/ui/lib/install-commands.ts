import { isValidPackSlug } from '../../core/paths';

export interface InstallCommands {
  readonly downloadUrl: string;
  readonly powerShell: string;
  readonly posix: string;
  readonly agyCliNote: string;
  readonly uninstallNote: string;
}

const DEFAULT_ORIGIN = 'https://agy-themes.pages.dev';

function sanitizeOrigin(rawOrigin: string): string {
  try {
    const parsed = new URL(rawOrigin);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.origin;
    }
  } catch {
    // Fallback to production origin
  }
  return DEFAULT_ORIGIN;
}

export function buildInstallCommands(
  slug: string,
  rawOrigin: string = DEFAULT_ORIGIN,
): InstallCommands {
  if (!isValidPackSlug(slug)) {
    throw new Error(
      `Invalid pack slug "${slug}". Expected lowercase kebab-case.`,
    );
  }

  const origin = sanitizeOrigin(rawOrigin);
  const downloadUrl = `${origin}/downloads/${slug}.zip`;

  const powerShell = [
    `Invoke-WebRequest -Uri "${downloadUrl}" -OutFile "$env:TEMP\\${slug}.zip";`,
    `Expand-Archive -Path "$env:TEMP\\${slug}.zip" -DestinationPath "$HOME\\.gemini\\config\\plugins\\${slug}" -Force;`,
    `Remove-Item -Path "$env:TEMP\\${slug}.zip" -Force`,
  ].join(' ');

  const posix = [
    `curl -fsSL "${downloadUrl}" -o "/tmp/${slug}.zip"`,
    `&& mkdir -p "$HOME/.gemini/config/plugins/${slug}"`,
    `&& unzip -oq "/tmp/${slug}.zip" -d "$HOME/.gemini/config/plugins/${slug}"`,
    `&& rm -f "/tmp/${slug}.zip"`,
  ].join(' ');

  const agyCliNote = `agy plugin install "./${slug}"`;

  const uninstallNote =
    'Revert to Default anytime via Settings -> Appearance -> Preset -> Default, or disable/uninstall the plugin under Customizations / Plugins.';

  return {
    downloadUrl,
    powerShell,
    posix,
    agyCliNote,
    uninstallNote,
  };
}
