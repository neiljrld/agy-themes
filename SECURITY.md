# Security Policy

## Security Posture

AgyThemes is engineered as a 100% static, `$0`/month gallery for official, declarative Google Antigravity UI Theme Plugins — with **zero accounts, zero tracking/analytics, zero server database, and zero external font or script CDNs**.

Every submitted pack, workflow run, and deployed asset is protected by layered controls:

- **Declarative-Only Allowlist:** CI hard-rejects symlinks (`fs.lstatSync`), executables, scripts, and any agent-capable plugin files (`hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`). Only `plugin.json`, `submission.json`, `themes/*.json`, `assets/*.{svg,webp,png,jpg,jpeg}`, and optional `README.md` / `LICENSE` files are permitted inside `packs/`.
- **XML-Parsed SVG Audit:** Every `.svg` asset is validated with a strict pure-TypeScript XML parser/tokenizer verifying root `<svg xmlns="http://www.w3.org/2000/svg">` and rejecting DTD internal subsets (`<!ENTITY`), `<script>`, `on*=` event handlers, `<foreignObject>`, `javascript:` URIs, external `http(s)://` references, and namespace-prefixed bypasses.
- **Browser Secure Image Mode:** User-submitted SVGs are never injected via `dangerouslySetInnerHTML`, `<object>`, or `<iframe>`. They render exclusively via `<img src="data:image/svg+xml,...">`, disabling scripts and subresource fetches natively while allowing inline CSS `@keyframes` and `prefers-reduced-motion`.
- **Binary Magic-Byte Checks:** Raster assets are verified by binary file headers (including animated WebP detection); `.gif` files are hard-rejected even if renamed to `.png` or `.webp`.
- **Strict HTTP Security Headers:** Cloudflare Pages `_headers` enforces a strict SPA `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `font-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` on `/catalog/*` and `/downloads/*`, and `Content-Disposition: attachment` on `/downloads/*`.
- **Hardened CI/CD & Code Ownership:** All changes to `main` require maintainer review (`CODEOWNERS: * @neiljrld`). Workflows never use `pull_request_target`, never interpolate untrusted `${{ ... }}` expressions inside `run:` scripts, and enforce a pre-`npm ci` Scope Gate rejecting non-`100644` file modes (`120000` symlinks, `160000` submodules, `100755` executables), `> 512` changed files, `> 20 MiB` blobs, and non-`packs/` edits without `code-pr`. Diagnostic PR comments escape Markdown links/images/mentions and truncate safely under GitHub comment limits.
- **Bounded In-Memory `.zip` Intake:** No-Git Issue Form submissions are validated entirely in memory by `scripts/intake-zip.ts` (`fflate` pre-decompression `512`-entry and `20 MiB` caps, path/allowlist checks, SVG/raster checks, and global `plugin.json` name collision checks) before writing any file under `packs/`.
- **Abuse & Traffic Posture (No Custom Backend Rate Limiter):** As a 100% static `$0` SPA with zero API routes, database, or server-side compute, public traffic relies on Cloudflare Pages' built-in edge DDoS/CDN protection (`agy-themes.pages.dev`). Browser `/inspect` enforces strict client-side bounds (`128` files, `20 MiB` total, skipping `.git/`, `node_modules/`, and OS metadata files before reading bytes). GitHub Actions CI relies on GitHub's native API/rate limits plus First-Time Contributor CI approval pauses so unapproved fork PRs cannot consume runner minutes or access secrets.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for security vulnerabilities.

Report vulnerabilities privately through **GitHub Security Advisories** (**Security → Advisories → Report a vulnerability** on this repository). Include:

- Affected component, file path, or URL
- Clear reproduction steps or minimal proof-of-concept payload
- Estimated impact

Confirmed issues are prioritized promptly, patched in `main`, and published with credit unless anonymity is requested.
