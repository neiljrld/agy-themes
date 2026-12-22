# Security Policy

## Security Posture

AgyThemes is engineered as a 100% static, `$0`/month gallery for official, declarative Google Antigravity UI Theme Plugins — with **zero accounts, zero tracking/analytics, zero server database, and zero external font or script CDNs**.

Every submitted pack, workflow run, and deployed asset is protected by layered controls:

- **Declarative-Only Allowlist:** CI hard-rejects symlinks (`fs.lstatSync`), executables, scripts, and any agent-capable plugin files (`hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`). Only `plugin.json`, `submission.json`, `themes/*.json`, `assets/*.{svg,webp,png,jpg,jpeg}`, and optional `README.md` / `LICENSE` files are permitted inside `packs/`.
- **XML-Parsed SVG Audit:** Every `.svg` asset is validated with a strict pure-TypeScript XML parser/tokenizer verifying root `<svg xmlns="http://www.w3.org/2000/svg">` and rejecting DTD internal subsets (`<!ENTITY`), `<script>`, `on*=` event handlers, `<foreignObject>`, `javascript:` URIs, external `http(s)://` references, and namespace-prefixed bypasses.
- **Browser Secure Image Mode:** User-submitted SVGs are never injected via `dangerouslySetInnerHTML`, `<object>`, or `<iframe>`. They render exclusively via `<img src="data:image/svg+xml,...">`, disabling scripts and subresource fetches natively while allowing inline CSS `@keyframes` and `prefers-reduced-motion`.
- **Binary Magic-Byte Checks:** Raster assets are verified by binary file headers (including animated WebP detection); `.gif` files are hard-rejected even if renamed to `.png` or `.webp`.
- **Strict HTTP Security Headers:** Cloudflare Pages `_headers` enforces a strict SPA `Content-Security-Policy` (`default-src 'self'`, `script-src 'self'`, `font-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` on `/catalog/*` and `/downloads/*`, and `Content-Disposition: attachment` on `/downloads/*`.
- **Hardened CI/CD & Code Ownership:** All changes to `main` require maintainer review (`CODEOWNERS: * @neiljrld`). Workflows never use `pull_request_target`, never interpolate untrusted `${{ ... }}` expressions inside `run:` scripts, and hold non-`packs/` PRs via the Scope Gate until `@neiljrld` adds `code-pr`. Fork PR previews execute only via manual `workflow_dispatch` overlaying verified `100644` blobs inside `packs/`.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for security vulnerabilities.

Report vulnerabilities privately through **GitHub Security Advisories** (**Security → Advisories → Report a vulnerability** on this repository). Include:

- Affected component, file path, or URL
- Clear reproduction steps or minimal proof-of-concept payload
- Estimated impact

Confirmed issues are prioritized promptly, patched in `main`, and published with credit unless anonymity is requested.
