<p align="center">
  <img src="public/favicon.svg" width="64" height="64" alt="AgyThemes mascot logo" />
</p>

<h1 align="center">AgyThemes</h1>

<p align="center">
  <strong>Live Gallery: <a href="https://agy-themes.pages.dev">https://agy-themes.pages.dev</a></strong>
</p>

<p align="center">
  A <strong>$0/month</strong>, open-source community gallery, true-to-app live previewer, and zero-upload validator for <strong>official, declarative Google Antigravity UI Theme Plugins</strong>.
</p>

<p align="center">
  <strong>8 Starter Packs</strong> · <strong>36 Curated Themes</strong> · <strong>Zero Scripts</strong> · <strong>MIT Licensed</strong> · <strong>Node.js &gt;= 22</strong>
</p>

![AgyThemes Gallery — Smoked Obsidian](docs/screenshots/gallery-dark.png)

## Why AgyThemes?

- **Zero `app.asar` patching** — 100% official declarative plugins that survive every Antigravity update.
- **Safe for corporate and work machines** — pure JSONC plus audited `.svg`/`.webp`/`.png`/`.jpg`/`.jpeg` assets; CI hard-rejects `hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`, symlinks, `.gif`, and scripts.
- **True-to-App Live Previewer** — test `wallpapers.home` 5-stop vertical fade + frosted greeting pill, `wallpapers.chat` & `chatColumn` side gutters, translucent Prism code blocks (`typescript`, `json`, `bash`, `css`), `55%` Strong Contrast veil, animated `.svg`/`.webp`, and Dark/Light pairs directly in your browser.
- **Zero-Upload `/inspect` Validator & `submission.json` Generator** — drop a local plugin folder or paste a single theme JSONC file to run the exact same pure-TypeScript validator that powers CI, preview live, and export `submission.json` locally.

> While the official Antigravity Marketplace distributes full agent plugins and MCP integrations, AgyThemes focuses exclusively on **zero-code declarative themes** with live Home/Chat/`chatColumn` previews, WCAG contrast badges, and pre-submission browser validation.

---

## Gallery & Preview Showcase

| Warm Apricot Linen (Light Mode)                                               | Live Home Preview (5-Stop Fade)                                            |
| ----------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| ![AgyThemes Gallery — Warm Apricot Light](docs/screenshots/gallery-light.png) | ![Live Home Preview — Overworld Sunset](docs/screenshots/preview-home.png) |

| Live 3-Pane Chat Preview (Sidebar + Gutter + Artifact)                     | `/inspect` Submission Rules & FAQ                            |
| -------------------------------------------------------------------------- | ------------------------------------------------------------ |
| ![Live Chat Preview — Overworld Sunset](docs/screenshots/preview-chat.png) | ![Inspect Validator & FAQ](docs/screenshots/inspect-faq.png) |

---

## Install a Theme Pack (30 Seconds)

Downloading a `.zip` saves a normal archive to your Downloads folder — a static website cannot write directly into your local Antigravity config directory.

1. Click **Install** on any pack in the gallery and download `<slug>.zip` (or toggle **Static mode** to strip inline SVG `@keyframes` locally).
2. Extract it into `~/.gemini/config/plugins/<slug>/` (or copy the quoted **PowerShell** / **macOS / Linux** command inside the Install dialog — zero `iex` or `curl | bash`).
3. Open Antigravity Desktop App → **Customizations / Plugins → Themes → Apply**.

**Revert anytime:** **Settings → Appearance → Preset → Default**, or disable/uninstall the plugin under **Customizations / Plugins**.

---

## Submit a Theme Pack

The `/inspect` page is a **local pre-flight check** (nothing is uploaded). Follow three quick steps:

1. **Check locally (optional):** Drop your plugin folder into **`/inspect`** (or paste one `themes/*.json` file just to test colors & live preview).
2. **Export `submission.json`:** Pick an SPDX license and tags, download `submission.json`, and place it beside `plugin.json`. It is stripped automatically before public `.zip` downloads are built.
3. **Submit one way:** Open a **Pull Request** touching only `packs/<slug>/` — **or** skip Git completely and attach a `.zip` (`<= 20 MiB`) via the **[Submit Theme Pack (.zip)](.github/ISSUE_TEMPLATE/submit-theme-zip.yml)** Issue Form.

Full schema, size caps, and reserved-label rules live in [`docs/SUBMISSION_SPEC.md`](docs/SUBMISSION_SPEC.md) and [`CONTRIBUTING.md`](CONTRIBUTING.md).

---

## Platform Compatibility

| Surface                                  | Support                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| **Antigravity Desktop App** (`v2.42.0+`) | Full support (palettes, Prism syntax, Home/Chat/`chatColumn` wallpapers) |
| **Antigravity CLI (`agy`)** (`v1.6.1+`)  | Palettes & Prism syntax (no desktop wallpapers)                          |
| **Antigravity Web**                      | Not supported yet                                                        |
| **Antigravity IDE**                      | Not compatible (uses IDE-level themes)                                   |

---

## Starter Catalog (`packs/` — 8 Packs · 36 Themes)

| Pack                 | Themes | Highlights                                                                                                                        | License   |
| -------------------- | ------ | --------------------------------------------------------------------------------------------------------------------------------- | --------- |
| `voxel-biomes`       | 8      | Cherry Grove, Starlit End, Crimson Nether & Overworld Sunset — Dark/Light pairs with animated SVG wildlife & `chatColumn` gutters | `MIT`     |
| `kyoto-horizons`     | 4      | Fuji Sakura & Kyoto Torii — Dark/Light pairs                                                                                      | `MIT`     |
| `world-wonders`      | 4      | Parisian Twilight & Santorini Caldera — Dark/Light pairs                                                                          | `MIT`     |
| `cozy-nook`          | 4      | Matcha Cat Cafe & Rainy Study Nook — Dark/Light pairs + fairy-light `chatColumn`                                                  | `MIT`     |
| `cinema-reels`       | 4      | 16-bit retro moods: Midnight Synthwave & Neon Rain Noir (dark), Golden Dune Horizon & Grand Pastel Hotel (light)                  | `MIT`     |
| `cosmic-observatory` | 4      | Brass Observatory & Carina Nebula — Dark/Light pairs + animated `.webp` galaxy                                                    | `MIT`     |
| `living-wilds`       | 4      | Bioluminescent Canopy & Tidepool Cove — Dark/Light pairs                                                                          | `MIT`     |
| `studio-minimal`     | 4      | Alpine Slate & Editorial Ink — minimalist Dark/Light pairs                                                                        | `CC0-1.0` |

---

## Local Development (`Node.js >= 22`)

```bash
npm install
npm run dev              # Vite dev server
npm run validate:packs   # Run pure-TS validator across packs/*
npm run intake:zip       # Safely inspect & unpack a No-Git .zip in memory
npm run build:registry   # Compile public/registry.json, catalog/, downloads/
npm run lint             # Biome lint & checks
npm run format:check     # Biome formatting check
npm run typecheck        # TypeScript strict check
npm test                 # Vitest unit, security fuzz, and CI guard suite
npm run build            # Production SPA build -> dist/
```

---

## Security & Architecture Highlights

- **Pure-Core Boundary:** `src/core/` has zero React, DOM, Node.js, storage, or network dependencies — CI and browser `/inspect` execute the exact same validator.
- **XML-Parsed SVG Audit:** Rejects DTD internal subsets (`<!ENTITY`), `<script>`, `on*=` handlers, `<foreignObject>`, namespace-prefixed bypasses, `javascript:`, and external URIs.
- **Secure Image Rendering:** Every `.svg` renders exclusively via `<img src="data:image/svg+xml,...">` — never `dangerouslySetInnerHTML`, `<object>`, or `<iframe>`.
- **Hardened Static Hosting:** Strict `script-src 'self'` SPA CSP, `default-src 'none'; sandbox` on `/catalog/*` and `/downloads/*`, `Content-Disposition: attachment` on `/downloads/*`, and zero `pull_request_target` workflows.
- **Hardened Submission Pipeline:** Pre-`npm ci` PR Scope Gate rejects non-`100644` blobs (`120000` symlinks, `160000` submodules, `100755` executables), `> 512` files, and `> 20 MiB` blobs; diagnostic PR comments escape Markdown links/mentions; No-Git `.zip` submissions run in memory via `scripts/intake-zip.ts` before touching disk.

---

## Documentation

- [Roadmap](docs/ROADMAP.md)
- [Technical Architecture](docs/ARCHITECTURE.md)
- [Theme Submission Specification](docs/SUBMISSION_SPEC.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Takedown Policy](TAKEDOWN.md)

## License

AgyThemes application source code is licensed under [MIT](LICENSE). Community theme packs under `packs/` retain their respective creator licenses declared in each pack's `submission.json`.
