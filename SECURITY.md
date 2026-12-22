# Security Policy

## Security Posture

AgyThemes is engineered as a 100% static gallery for official, declarative Google Antigravity UI Theme Plugins. Every submitted pack and deployment is protected by layered controls:

- **Declarative-Only Allowlist:** CI hard-rejects symlinks, executables, scripts, and any agent-capable plugin files (`hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`). Only `plugin.json`, `submission.json`, `themes/*.json`, `assets/*.{svg,webp,png,jpg,jpeg}`, and optional `README.md` / `LICENSE` files are permitted inside `packs/`.
- **XML-Parsed SVG Audit:** Every `.svg` asset is validated with a strict XML parser/tokenizer verifying root `<svg xmlns="http://www.w3.org/2000/svg">` and rejecting DTD internal subsets (`<!ENTITY`), `<script>`, `on*=` event handlers, `<foreignObject>`, `javascript:` URIs, external `http(s)://` references, and namespace-prefixed bypasses.
- **Browser Secure Image Mode:** User-submitted SVGs are never injected via `dangerouslySetInnerHTML`, `<object>`, or `<iframe>`. They render exclusively via `<img src="data:image/svg+xml,...">`, disabling scripts and subresource fetches natively while allowing inline CSS `@keyframes` and `prefers-reduced-motion`.
- **Strict HTTP Security Headers:** Cloudflare Pages `_headers` enforces a strict SPA `Content-Security-Policy` (`script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`), `Permissions-Policy`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy: default-src 'none'; sandbox` on `/catalog/*` and `/downloads/*`, and `Content-Disposition: attachment` on `/downloads/*`.
- **Human-Reviewed Merges & Code Ownership:** All changes to `main` require maintainer review (`CODEOWNERS`), and production/preview deployments execute exclusively via controlled GitHub Actions workflows.

## Reporting a Vulnerability

Please **do not** open a public GitHub Issue for security vulnerabilities.

Report vulnerabilities privately through **GitHub Security Advisories** (**Security → Advisories → Report a vulnerability** on this repository). Include:

- Affected component, file path, or URL
- Clear reproduction steps or minimal proof-of-concept payload
- Estimated impact

Confirmed issues are prioritized promptly, patched in `main`, and published with credit unless anonymity is requested.
