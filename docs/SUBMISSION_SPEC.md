# AgyThemes — Theme Pack Submission Specification

This specification defines every technical rule enforced by AgyThemes' automated CI validator (`npm run validate:packs`) and local browser inspector (`/inspect`).

---

## 1. Required Directory Layout (`packs/<pack-slug>/`)

Submit your pack as a single directory under `packs/<pack-slug>/` where `<pack-slug>` is lowercase kebab-case (`a-z`, `0-9`, `-`).

```text
packs/<pack-slug>/
├── plugin.json             # REQUIRED — Pure official Antigravity plugin manifest (JSONC)
├── submission.json         # REQUIRED — AgyThemes registry metadata (stripped from downloadable .zip)
├── themes/
│   └── <id>.json           # REQUIRED — 1 to 32 JSONC theme files (<= 64 KiB each)
├── assets/                 # OPTIONAL — Wallpaper & logo assets
│   └── <file>.{svg,webp,png,jpg,jpeg}
├── README.md               # OPTIONAL — Pack documentation
└── LICENSE                 # OPTIONAL — Full license text (`LICENSE`, `LICENSE.md`, or `LICENSE.txt`; SPDX ID in submission.json is required)
```

### Strict File Allowlist (Zero Executable Code)

To guarantee every pack is safe for corporate and work machines, **any file outside the structure above is hard-rejected by CI**, including:

- `hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`
- Any symlinks, scripts (`.js`, `.ts`, `.sh`, `.ps1`, `.bat`), executables, or unsupported media (`.gif`, `.mp4`, `.html`)

---

## 2. Manifest Rules (`plugin.json` & `submission.json`)

### `plugin.json` (Pure Official Antigravity Manifest)

Parsed as JSONC (comments and trailing commas allowed). **Unknown top-level keys are rejected** to prevent silent loader drops.

- **Required:** `name` (lowercase kebab-case, globally unique across all packs in `packs/`), `description`
- **Optional:** `displayName`, `version`, `author` (string or `{ name, url }`), `homepage` (`https://`), `repository` (`https://` or `{ type: "git", url }`), `logo` (relative path in `assets/`), `suggestedPrompts` (up to 3 strings)
- **Disallowed value:** `"disabled": true` is rejected on submitted theme packs.

### `submission.json` (Registry Sidecar — Stripped Before Zipping)

Tip: Drop your local plugin folder into **`/inspect`** to generate this file automatically with one click.

```json
{
  "schemaVersion": 1,
  "license": "MIT",
  "tags": ["dark", "minimal", "animated-svg"],
  "testedOn": {
    "desktopAppVersion": "2.42.0",
    "cliCompatible": true
  }
}
```

- **`license` (Required):** Valid SPDX identifier (e.g., `MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `CC0-1.0`, `CC-BY-4.0`, `Unlicense`, `GPL-3.0-only`, `CC-BY-SA-4.0`, or `LicenseRef-All-Rights-Reserved`). A separate `LICENSE` text file in the pack folder is optional.
- **Custom Pack Bundling Eligibility (v1.1):** Packs using permissive SPDX licenses (`MIT`, `Apache-2.0`, `BSD-2-Clause`, `BSD-3-Clause`, `ISC`, `CC0-1.0`, `CC-BY-4.0`, `Unlicense`) are marked `bundleEligible: true`. Copyleft and All-Rights-Reserved packs remain fully listable and downloadable as single packs.

---

## 3. Theme Rules (`themes/<id>.json`)

- **Limits:** `1..32` themes per pack; each file `<= 64 KiB`; parsed as JSONC; unknown top-level keys rejected.
- **Identifiers:** `id` defaults to filename stem; `label` defaults to `id`; `mode` is `"dark"` (default) or `"light"`.
- **Collision Bans:**
  - No duplicate `id` within a pack.
  - No duplicate `(mode, label)` within a pack (paired Dark + Light themes _may_ share one `label`).
  - **Reserved Built-In Labels (Blocked):**
    - Both modes: `Default`, `Catppuccin`, `Everforest`, `Gruvbox Material`
    - Light mode: `Default Light`, `Legacy Light`, `One Light`, `Solarized Light`
    - Dark mode: `Default Dark`, `Legacy Dark`, `Dracula`, `Monokai`, `Nord`, `One Dark Pro`, `Solarized Dark`, `Tokyo Night`, `Vesper`
- **Color `seeds`:**
  - **Core (`background`, `foreground`, `primary`, `primaryForeground`, `codeForeground`):** Opaque `#rgb` or `#rrggbb` **only** (`#rrggbbaa` fails CI because Antigravity silently drops it).
  - **Extra (`sidebar`, `card`, `homeGlow`, `border`, `cardBorder`, `link`, `success`, `warning`, `error`, `sidebarStrong`, `cardStrong`, `borderStrong`, `cardBorderStrong`):** `#rgb`, `#rrggbb`, or `#rrggbbaa`.
- **Contrast (Informational Badge Only):** CI computes alpha-composited WCAG 2.1 contrast ratios (`>= 4.5:1` body/primary button, `>= 3.0:1` accents/comments). Low-contrast themes are **never hard-rejected by CI**—they receive an informational `Low Contrast` badge so users can filter by `WCAG AA Verified`.

---

## 4. Asset & Size Budgets (`assets/*`)

- **Per-Pack Total Cap:** **`<= 20 MiB`** across all files in `packs/<pack-slug>/` (keeps pre-built `.zip` downloads safely under Cloudflare Pages' `25 MiB` single-file limit).
- **SVG (`.svg`):** `<= 512 KiB`; well-formed UTF-8 XML with root `<svg xmlns="http://www.w3.org/2000/svg">`; audited via a strict XML parser rejecting DTD internal subsets (`<!ENTITY`), `<script>`, `on*=` attributes, `<foreignObject>`, namespace-prefixed bypasses, `javascript:`, or external `http(s)://` references. Inline `<style>` `@keyframes` and `@media (prefers-reduced-motion: reduce)` are supported.
- **Rasters (`.webp`, `.png`, `.jpg`, `.jpeg`):** `<= 4 MiB` each; animated `.webp` supported; **`.gif` is not supported** (enforced via binary magic bytes, not just filename).
- **Paths & Wallpaper Options:** `src` must be a relative POSIX path inside the pack (no `..`, no leading `/`, no URLs). `rendering` must be `"auto"` or `"pixelated"`. `opacity` must satisfy `0 < opacity <= 1`.
- **Orphan Asset Warning:** Unreferenced files in `assets/` trigger a non-blocking CI warning to keep packs lean.

---

## 5. Submission Channels & Review Flow

1. **Validate Locally:** Drop your local plugin folder into **`/inspect`** (validates everything locally and generates `submission.json`), or run `npm run validate:packs` / `agy plugin validate <path> --strict`.
2. **Submit:** Open a Pull Request touching only `packs/<pack-slug>/`, or use the no-Git **Submit Theme Pack (.zip)** Issue Form if you prefer uploading an archive directly.
3. **1-Pass Review:** After first-time contributor CI approval (typical window: **24–48 hours**), palette-only packs merge directly on green CI; wallpaper/animated packs optionally receive a live `safe-to-preview` URL for visual confirmation before merge. Published static pack assets are served from `/catalog/<pack-slug>/` and `/downloads/<pack-slug>.zip`.
