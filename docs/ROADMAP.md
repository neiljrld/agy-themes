# AgyThemes — Phase-by-Phase Execution Roadmap

> **Canonical Public Tracker** (merges plan, tasks, and acceptance criteria into one lean file).
> Grounded in [`docs/ARCHITECTURE.md`](ARCHITECTURE.md) and [`docs/SUBMISSION_SPEC.md`](SUBMISSION_SPEC.md). Never mark a checkbox done until its verification checks pass with real output.

---

## Phase 1 — Foundation, Public Docs, Governance & Hardened Scaffold

**Goal:** Establish canonical public specifications, security headers, linting/formatting hygiene, code ownership, and a verified green Vite + React 19 + TS Strict + Tailwind v4 + Vitest scaffold.

- [x] Verify local toolchain (`git 2.54`, `node v24.16`, `npm 11.13`, `agy plugin` CLI) and audit `voxel-biomes` (`1.33 MiB`, 27 files)
- [x] Initialize Git repository (`main`) with strict `CODEOWNERS` (`* @neiljrld`) and clean `.gitignore`
- [x] Author public specifications & community governance: `docs/ROADMAP.md`, `docs/ARCHITECTURE.md`, `docs/SUBMISSION_SPEC.md`, `README.md`, `LICENSE` (MIT), `CONTRIBUTING.md`, `SECURITY.md`, `CODE_OF_CONDUCT.md`, `TAKEDOWN.md`, PR template, and no-Git `.zip` Issue Form (`.github/ISSUE_TEMPLATE/submit-theme-zip.yml`)
- [x] Scaffold Vite 6 + React 19 + TypeScript 5.7 Strict + Tailwind CSS v4 (`@custom-variant dark` + `color-scheme` + CSP-safe `public/theme-init.js`) + Vitest 5 + Biome 2 (`css.parser.tailwindDirectives: true`)
- [x] Harden `public/_headers` (strict SPA CSP, `Permissions-Policy`, `! Content-Security-Policy` detach + sandbox CSP on `/catalog/*` and `/downloads/*`, `Content-Disposition: attachment` on `/downloads/*`)
- [x] Implement `src/core/spec.ts` and strengthened architectural, UI XSS, and public documentation hygiene tests (`src/core/__tests__/architecture.test.ts`)
- [x] Resolve npm security advisories (`0` vulnerabilities across production and development dependencies)
- [x] **Definition of Done:** `npm run lint`, `npm run format:check`, `npm run typecheck`, `npm test`, `npm run build`, and `npm audit --omit=dev` all pass cleanly.

---

## Phase 2 — Pure `src/core/` Engine (Red-Green TDD)

**Goal:** Build and torture-test the 100% pure TypeScript validation, security, and contrast engine shared identically by GitHub Actions CI and the browser `/inspect` tool.

- [x] `src/core/spec.ts` — Single source of truth for Antigravity limits (`64 KiB` JSONC, `512 KiB` SVG, `4 MiB` raster, `20 MiB` pack cap, `32` themes max), 17 reserved built-in labels, core/extra seed keys, 18 Prism syntax tokens, and Home 5-stop fade mask constants
- [x] `src/core/licenses.ts` — Validated SPDX allowlist + `bundleEligible` permissive license classifier
- [x] `src/core/paths.ts` — POSIX relative path normalizer blocking `..`, leading `/`, backslashes, drive letters, NUL bytes, and escape attempts
- [x] `src/core/svg-audit.ts` — Pure-TS XML parser/tokenizer + node walk enforcing UTF-8 XML well-formedness, root `<svg xmlns="http://www.w3.org/2000/svg">`, zero DTD internal subsets (`<!ENTITY`), zero active content (`<script>`, `on*=`, `<foreignObject>`, namespace-prefixed bypasses, `javascript:`, external `http(s)://`), `@keyframes` detection, plus pure UTF-8-safe `svgBytesToDataUri(bytes: Uint8Array)`
- [x] `src/core/magic-bytes.ts` — Binary magic-byte inspection for `.webp` (including `ANIM` chunk detection), `.png`, `.jpg`/`.jpeg`, and hard rejection of `.gif` (even if renamed)
- [x] `src/core/contrast.ts` — `#rgb`/`#rrggbb`/`#rrggbbaa` parser, alpha-compositing (`card` over `background`), WCAG 2.1 contrast ratio math (soft warning output, zero hard fail)
- [x] `src/core/validator.ts` — Pure virtual-file-map validator using `jsonc-parser` + `zod` `.strict()` covering `plugin.json`, `submission.json`, `themes/*.json`, `assets/*`, duplicate ID/label checks, reserved labels, orphan asset soft warnings, and cross-pack global `plugin.json` `name` uniqueness
- [x] `src/core/__tests__/` — Expanded architectural import guard + adversarial security fuzz suites (XML namespace bypasses, CDATA, Unicode SVGs, Zip Slip, disguised `.gif`)
- [x] **Definition of Done:** 100% of `src/core/` Red-Green tests pass in Vitest; zero Node/DOM/network leakage in `src/core/`.

---

## Phase 3 — Build Pipeline, Day-1 Starter Packs & CI/CD Workflows

**Goal:** Compile validated `packs/` into static CDN artifacts (`public/registry.json`, `public/catalog/<slug>/`, `public/downloads/<slug>.zip`), populate the Day-1 catalog, and lock down GitHub Actions CI/CD.

- [x] `scripts/validate-packs.ts` — Node CLI performing `fs.lstatSync` zero-symlink checks + file-path allowlist + delegating byte buffers to `src/core/validator.ts` (outputs markdown diagnostic summary for PR comments)
- [x] `scripts/build-registry.ts` — Generates `public/registry.json`, copies sanitized pack assets to `public/catalog/<slug>/`, builds clean single-pack `.zip`s to `public/downloads/<slug>.zip` (strictly excluding `submission.json`), using `fflate`
- [x] Day-1 Starter Packs under `packs/` (`>= 30` distinct themes total — `8` curated packs / `36` distinct themes, crafted to `voxel-biomes` polish with smooth GPU-composited animations, distraction-free chat side gutters, paired Dark/Light modes, complete 18-seed + 18-token Prism syntax, `*Strong` overrides, and WCAG AA contrast):
  - [x] Import & polish `packs/voxel-biomes/` (from local `minecraft-sunset` / `agy-voxel-biomes`, `submission.json` `"license": "MIT"`, `8` themes)
  - [x] Author original MIT/CC0 starter packs: **Japan** (`kyoto-horizons`, 4 themes), **Famous Landmarks** (`world-wonders`, 4 themes), **Cute / Cozy** (`cozy-nook`, 4 themes), **Cinema Aesthetics** (`cinema-reels`, 4 unpaired 16-bit retro arcade pixel moods (2 dark + 2 light), zero trademarks), **Cosmic / Galaxy** (`cosmic-observatory`, 4 paired 16-bit pixel themes + lossless animated pixel `.webp` spiral galaxy showcase), **Living Nature** (`living-wilds`, 4 paired 16-bit pixel sanctuaries), and **Minimal Studio** (`studio-minimal`, 4 paired minimalist 16-bit pixel themes, `CC0-1.0`)
- [x] GitHub Actions Workflows (`.github/workflows/`):
  - [x] `validate-pr.yml` — **PR Scope Gate** (hard fail on edits outside `packs/` unless `@neiljrld` adds `code-pr` label) + `npm run validate:packs` + `npm run lint` + `npm run typecheck` + `npm test` + `npm run build` + diagnostic PR comment
  - [x] `preview-pr.yml` — Triggered **ONLY** when `@neiljrld` adds `safe-to-preview` label on same-repo PRs or runs manual `workflow_dispatch` (`pr_number`) for fork PRs (checks out trusted `main` and overlays only verified regular files inside `packs/`, zero `pull_request_target`) -> builds & runs `wrangler pages deploy` (`agy-themes`)
  - [x] `deploy-prod.yml` — Triggered **ONLY** on `main` merge -> full build & `wrangler pages deploy` to production
- [x] **Definition of Done:** `npm run validate:packs` and `npm run build:registry` pass on all Day-1 starter packs; generated `.zip` extracts cleanly into `~/.gemini/config/plugins/<slug>/` and passes `agy plugin validate <path> --strict`.

---

## Phase 4 — Live Gallery, Interactive Previewer & `/inspect` UI (v1.0)

**Goal:** Ship a fast, museum-canvas neutral SPA delivering true-to-Antigravity live theme previews and instant client-side creator validation.

- [x] Neutral museum-canvas layout (dark default + light toggle via Tailwind v4 tokens + CSP-safe `theme-init.js`) + permanent Antigravity compatibility banner (Desktop App full / CLI palettes / Web unsupported / IDE incompatible)
- [x] Landing Gallery: compact hero with theme cards peeking above the fold -> sticky search & multi-facet filter bar (`Dark/Light`, `Wallpaper`, `Animated`, `WCAG AA Pass`, `Bundle Eligible`, `Tags`) -> live CSS-swatch + lazy-asset theme grid
- [x] Live Interactive Previewer (`/pack/<slug>`):
  - [x] **Home View:** `wallpapers.home` (`object-cover`) + exact 5-stop vertical fade mask (`100%` 0–12%, `60%` 35%, `25%` 55%, `7%` 72%, `0%` 85–100%) + frosted greeting pill + watermark hide-on-load / fallback-on-error
  - [x] **Chat View:** `wallpapers.chat` + `wallpapers.chatColumn` (`3rem` gutter; SVG `object-fill` vs raster `object-cover`), prose/thinking/tool rows over wallpaper, fenced Prism code block (`typescript`, `json`, `bash`, `css`) on `~4%` `bg-muted` tint, user prompt & composer on `card`, **Strong Contrast toggle** (`55% background` veil + `*Strong` seeds), **Viewport Aspect Slider**, **Paired Dark/Light toggle**
  - [x] Secure animated `.svg` (`<img src="data:image/svg+xml,...">`) & animated `.webp` rendering + `prefers-reduced-motion` support
  - [x] Live Contrast & Token Inspector (`WCAG AA Pass` green vs `Low Contrast` amber badge — informational only)
- [x] Safe Install Modal: 1-click `.zip` download + optional **"Download Static (Zero-Motion) `.zip`"** toggle (strips inline SVG `@keyframes` client-side via `fflate` for animated packs without duplicating presets) + copyable quoted PowerShell / macOS / Linux extract commands (zero `iex`/`curl|bash`) + optional `agy plugin install ./<slug>` CLI note + Antigravity apply steps + 1-line **Uninstall / Revert to Default** instruction
- [x] Browser `/inspect` Drop-to-Preview Validator & Submission Generator:
  - [x] Drag-and-drop local plugin folder or paste `themes/<id>.json` JSONC -> runs `src/core/validator.ts` locally (zero upload) + instant Home/Chat live preview + diagnostics
  - [x] On valid pack: plain-English License dropdown (`MIT`, `CC0-1.0`, `All Rights Reserved`, etc.) + tag chips + 1-click **"Download `submission.json`"** button + concise 3-step PR guide (plus link to no-Git Issue Form `.zip` lane)
- [x] **Definition of Done:** Real browser verification across `1440px`, `768px`, `390px`, `320px`; keyboard navigation, `Escape` modals, Tactile Parity (`>= 44x44px` touch targets), zero console/CSP errors, and live `voxel-biomes` animated SVGs render with exact fidelity.

---

## Phase 5 — E2E QA, Security Audit & `$0` Production Launch

**Goal:** Final adversarial security review, GitHub repository hardening, and live `$0` Cloudflare Pages launch.

- [ ] Human security diff review by `@neiljrld` on `src/core/svg-audit.ts`, `src/core/paths.ts`, `src/core/magic-bytes.ts`, `public/_headers`, and `.github/workflows/*`
- [x] Verify deployed Cloudflare Pages `_headers` CSP (`default-src 'self'` on SPA, `default-src 'none'; sandbox` on `/catalog/*` and `/downloads/*`, `Content-Disposition: attachment` on `/downloads/*`)
- [x] Configure GitHub Repo Settings: Branch Protection on `main`, require `CODEOWNERS` review (`@neiljrld`), enable **First-time contributor CI approval pause**, create `safe-to-preview`, `code-pr`, and `theme-submission-zip` labels, configure `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID` repo secrets
- [x] Pin all GitHub Actions in `.github/workflows/*.yml` to full 40-char commit SHAs and add `.github/dependabot.yml` (`package-ecosystem: "github-actions"`, weekly interval) to prevent SHA rot
- [x] Smoke-test live production URL (`https://agy-themes.pages.dev`): live preview, animated SVG/WebP, `/inspect`, `.zip` downloads, and `agy plugin validate --strict` across all 8 extracted starter `.zip` packages
- [ ] Manual end-to-end visual verify inside Antigravity Desktop App UI (optional human final check on desktop canvas)

---

## Phase 5.5 — UI Polish, Persona QA & Launch Hardening

**Goal:** Refine landing hierarchy and cozy Smoked Obsidian / Warm Apricot Linen ergonomics, harden pre-`npm ci` PR & `.zip` intake security, and verify end-to-end submission simulations.

- [x] Cozy Smoked Obsidian (`#12100f`) + Warm Apricot Linen (`#f5ede3`/`#fbf6ee`) palette, global dotted studio backdrop, Antigravity A-arch + mole/paintbrush logo, clean Split Hero + 4-pack `FeaturedDeck`, wrapped Variants rail, equal-height Quick Start & About/Source cards, visible Theme Seeds + clickable `<details>` Contrast Inspector, and Option A/B Install Modal
- [x] Harden `validate-pr.yml` Scope Gate (`100644` regular-blob check, `<= 512` files, `<= 20 MiB` blob cap pre-`npm ci`), escape/cap Markdown PR comments in `scripts/validate-packs.ts`, and add bounded in-memory `scripts/intake-zip.ts`
- [x] Persona-based Vitest matrix (`src/ui/__tests__/persona-matrix.test.ts`) + end-to-end No-Git `.zip` & attacker submission simulations (`scripts/__tests__/intake-zip.test.ts`)
- [x] **Definition of Done:** `typecheck`, `340+` unit/security/simulation tests, `validate:packs`, `build`, and `npm audit --omit=dev` pass cleanly.

---

## Phase 6 — `v1.1` Custom `.zip` Pack Bundler & OpenGraph Deep Links

**Goal:** Enable multi-creator "Pick-Your-Own Pack" bundling (up to 32 themes) and rich social link embeds without schema migration.

- [ ] `src/core/bundler.ts` (Red-Green TDD): enforce `bundleEligible === true` (permissive SPDX only), enforce `<= 32` themes cap, namespace `id` (`<pack>__<id>`), suffix `(mode, label)` collisions (`<Label> (<Pack>)`), verify against reserved built-in labels, rewrite `assets/<pack>__<file>`, generate unique `agythemes-custom-<slug>` `plugin.json` + `THIRD_PARTY_NOTICES.md`, re-validate assembled bundle, zip via `fflate`
- [ ] Bundler Tray UI: floating `N / 32` selection bar, collision rename preview, custom pack name input, client-side `.zip` download
- [ ] Shareable deep links (`?pack=<slug>&theme=<id>&view=chat&strong=1`) + build-time static per-pack OpenGraph HTML stubs for OpenGraph social link previews
- [ ] **Definition of Done:** Bundled multi-creator `.zip` passes `agy plugin validate <path> --strict`, loads cleanly in Antigravity Desktop App without ID/label/asset collisions, and includes complete `THIRD_PARTY_NOTICES.md`.
