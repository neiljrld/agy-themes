# AgyThemes — Technical Architecture & Rendering Spec

## 1. Strict Module Dependency Boundaries

```text
scripts/ (Node.js I/O, fs.lstatSync, disk reads/writes, zip output)
   │
   ▼ imports pure functions/types
src/core/ (PURE TypeScript — ZERO react, react-dom, node:fs, window, document, fetch)
   ▲
   │ imports pure functions/types
src/ui/ (React 19 + Tailwind CSS v4 SPA presentation & browser FileReader)
```

### Non-Negotiable Boundary Rules

1. **`src/core/` is 100% Environment-Agnostic:** Operates exclusively on strings, plain objects, `Uint8Array`, and virtual file maps (`Record<string, Uint8Array | string>`). Enforced via automated Vitest architectural guard tests (`src/core/__tests__/architecture.test.ts`) so the exact same validator runs in GitHub Actions CI and the browser `/inspect` page.
2. **Single Source of Truth (`src/core/spec.ts`):** Every Antigravity platform constant (size caps, 17 reserved labels, 5 core seed keys, 13 extra seed keys, 18 Prism syntax tokens, Home fade stops) lives in `src/core/spec.ts`. Neither `scripts/` nor `src/ui/` duplicates these constants.
3. **JSONC & XML Parsing:** Parse JSONC strictly via `jsonc-parser` (never regex comment stripping). Audit `.svg` files via a pure-TS XML parser/tokenizer + node walk (never regex-only matching) and encode SVG bytes to data URIs via a pure UTF-8-safe helper in `src/core/`.
4. **Pure `plugin.json`:** Never inject custom AgyThemes fields into `plugin.json` or `themes/*.json`. Registry metadata lives solely in `submission.json`, which `scripts/build-registry.ts` strips before creating `public/downloads/<slug>.zip`.

---

## 2. Static Asset Paths vs SPA Routing (Zero Route Collisions)

Cloudflare Pages serves matching static directories ahead of SPA fallback routes. To prevent directory/route collisions permanently, static CDN pack files and SPA client routes use disjoint top-level prefixes:

| Path Prefix             | Owner                                      | Purpose                                                                       |
| ----------------------- | ------------------------------------------ | ----------------------------------------------------------------------------- |
| `/catalog/<slug>/*`     | Static CDN (`public/catalog/<slug>/`)      | Sanitized pack JSONC + wallpaper/logo assets fetched by the SPA and previewer |
| `/downloads/<slug>.zip` | Static CDN (`public/downloads/<slug>.zip`) | Clean, pre-built official single-pack archives (`submission.json` stripped)   |
| `/registry.json`        | Static CDN (`public/registry.json`)        | Build-time catalog index                                                      |
| `/pack/<slug>`          | React SPA Route                            | Pack detail & live interactive preview page                                   |
| `/inspect`              | React SPA Route                            | Client-side drop-to-preview validator & `submission.json` generator           |

---

## 3. Antigravity Theme Rendering Fidelity Contract (`src/ui/preview/`)

The browser Live Previewer replicates Antigravity Desktop App's verified rendering behavior:

### 3.1 Seed & Token Resolution

- **Core `seeds`** (`background`, `foreground`, `primary`, `primaryForeground`, `codeForeground`): opaque `#rgb` or `#rrggbb` only. Invalid or `#rrggbbaa` values fall back to mode defaults in preview (and hard-fail in `src/core/validator.ts`).
- **Extra `seeds`** (`sidebar`, `card`, `homeGlow`, `border`, `cardBorder`, `link`, `success`, `warning`, `error`, `sidebarStrong`, `cardStrong`, `borderStrong`, `cardBorderStrong`): supports `#rgb`, `#rrggbb`, and `#rrggbbaa`. `*Strong` overrides activate when the **Strong Contrast** toggle is enabled.
- **Syntax Tokens (Prism):** Maps all 18 official Prism keys (`comment`, `punctuation`, `property`, `deleted`, `inserted`, `tag`, `constant`, `number`, `string`, `attrName`, `builtin`, `operator`, `variable`, `attrValue`, `keyword`, `function`, `className`, `regex`) across locked sample languages (`typescript`, `json`, `bash`, `css`).

### 3.2 Wallpaper Surfaces & Secure SVG Rendering

- **Secure SVG Mode (Mandatory):** Render every `.svg` wallpaper **exclusively** via `<img src="data:image/svg+xml,...">` (never `dangerouslySetInnerHTML`, `<object>`, or `<iframe>`). Browser secure image mode blocks scripts and external subresources while allowing inline CSS `@keyframes` and `@media (prefers-reduced-motion: reduce)` to run natively.
- **Rendering & Opacity:** `rendering: "pixelated"` applies `image-rendering: pixelated`; `opacity` applies `(0, 1]` directly to the wallpaper layer.
- **`wallpapers.home`:**
  - `object-cover`, centered, behind Home content.
  - Vertical fade mask into `background` at exact stops: `100%` (`0–12%`), `60%` (`35%`), `25%` (`55%`), `7%` (`72%`), `0%` (`85–100%`).
  - While loaded, hides the watermark logo and renders the greeting centered above the composer inside a frosted pill; reverts automatically on `onError`.
- **`wallpapers.chat` & `wallpapers.chatColumn`:**
  - `chat` fills the full conversation pane (`object-cover`, centered).
  - `chatColumn` layers above `chat`, anchored to reading-column bounds (`3rem` wider than the text column on each side). SVGs render with `object-fill` (honoring `preserveAspectRatio="none"` + nested `<svg>` anchors or `"xMidYMid slice"`), while rasters use `object-cover`.
  - Assistant prose, thinking rows, and tool rows sit directly over the wallpaper with no opaque bubble; fenced code blocks sit on translucent `bg-muted` (`~4%` tint); user prompts and composer sit on `card`.
  - **Strong Contrast Veil:** Adds a `55% background` veil over the chat wallpaper stack.

---

## 4. Hosting & HTTP Security Headers (`public/_headers`)

Deployed exclusively via GitHub Actions `wrangler pages deploy` to Cloudflare Pages (`dist/`):

- **SPA Root (`/*`):** Strict `Content-Security-Policy` (`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; form-action 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'`), `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`.
- **Vite Hashed Assets (`/assets/*`):** `Cache-Control: public, max-age=31536000, immutable`.
- **Anti-FOUC Theme Initialization:** `public/theme-init.js` loads via `<script src="/theme-init.js"></script>` (zero inline `<script>`, fully `script-src 'self'` compliant) with `try { ... } catch {}` storage protection.
- **Pack Assets (`/catalog/*`) & Archives (`/downloads/*`):** Uses Cloudflare Pages' `! Content-Security-Policy` detach syntax followed by `Content-Security-Policy: default-src 'none'; sandbox` so only one clean sandbox CSP header is emitted, plus `Content-Disposition: attachment` on `/downloads/*`.
- **Registry Index (`/registry.json`):** `Cache-Control: public, max-age=60, must-revalidate`.
