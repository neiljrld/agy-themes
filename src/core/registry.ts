/**
 * Pure TypeScript schema contracts for generated `public/registry.json`.
 *
 * Shared identically by `scripts/build-registry.ts` (producer) and `src/ui/`
 * (consumer) so gallery, previewer, and v1.1 bundler stay compile-time synced.
 *
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

import type { ThemeMode } from './contrast';
import type { SupportedSpdxId } from './licenses';
import type { RasterFormat } from './magic-bytes';
import type { WallpaperRendering } from './validator';

export interface RegistryWallpaperSlot {
  readonly src: string;
  readonly url: string;
  readonly kind: 'svg' | RasterFormat;
  readonly animated: boolean;
  readonly rendering: WallpaperRendering;
  readonly opacity: number;
}

export interface RegistryContrastSummary {
  readonly passesAA: boolean;
  readonly minRatio: number;
  readonly warnings: readonly string[];
}

export interface RegistryTheme {
  readonly id: string;
  readonly label: string;
  readonly mode: ThemeMode;
  readonly filePath: string;
  readonly jsonUrl: string;
  readonly previewSeeds: Readonly<Record<string, string>>;
  readonly wallpapers: {
    readonly home?: RegistryWallpaperSlot;
    readonly chat?: RegistryWallpaperSlot;
    readonly chatColumn?: RegistryWallpaperSlot;
  };
  readonly hasWallpapers: boolean;
  readonly animated: boolean;
  readonly contrast: RegistryContrastSummary;
}

export interface RegistryPack {
  readonly slug: string;
  readonly name: string;
  readonly displayName: string;
  readonly description: string;
  readonly version?: string;
  readonly author?: string | { readonly name: string; readonly url?: string };
  readonly homepage?: string;
  readonly repository?: string | { readonly type: 'git'; readonly url: string };
  readonly logoUrl?: string;
  readonly suggestedPrompts?: readonly string[];
  readonly license: SupportedSpdxId;
  readonly bundleEligible: boolean;
  readonly tags: readonly string[];
  readonly testedOn?: {
    readonly desktopAppVersion?: string;
    readonly cliCompatible?: boolean;
  };
  readonly hasReadme: boolean;
  readonly readmeUrl?: string;
  readonly licenseFile?: string;
  readonly licenseUrl?: string;
  readonly hasWallpapers: boolean;
  readonly hasAnimatedAssets: boolean;
  readonly modes: readonly ThemeMode[];
  readonly passesAA: boolean;
  readonly totalBytes: number;
  readonly zipBytes: number;
  readonly zipSha256: string;
  readonly updatedAt?: string;
  readonly catalogBaseUrl: string;
  readonly downloadUrl: string;
  readonly themes: readonly RegistryTheme[];
}

export interface RegistryIndex {
  readonly schemaVersion: 1;
  readonly specVersion: string;
  readonly packCount: number;
  readonly themeCount: number;
  readonly packs: readonly RegistryPack[];
}
