# AgyThemes

A `$0`/month, open-source community gallery, live interactive previewer, and pack validator for **100% official, declarative Google Antigravity UI Theme Plugins**.

- **Zero `app.asar` patching** — survives every official Antigravity update.
- **Safe for corporate/work machines** — pure JSONC + SVG/WebP/PNG/JPG assets; CI hard-rejects executable plugin payloads (`hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`).
- **True-to-App Live Preview** — inspect `wallpapers.home` fade mask + frosted pill, `wallpapers.chat` & `chatColumn` side gutters, translucent `~4%` code blocks, Strong contrast `55%` veil, animated `.svg`/`.webp`, and Dark/Light pairs right in your browser.
- **Local `/inspect` Validator & Submission Generator** — drag-and-drop a local plugin folder to catch silent Antigravity loader drops and generate a ready-to-use `submission.json` before submitting.

### Why AgyThemes Alongside the Antigravity Marketplace?

While the official Antigravity Marketplace distributes full agent plugins and MCP integrations, AgyThemes is a dedicated visual showcase strictly for **zero-code declarative themes**—offering side-by-side Home/Chat/`chatColumn`/Strong-contrast live previews, WCAG contrast badges, and a browser `/inspect` validator before you install or publish.

## Platform Compatibility

| Surface                                  | Support                                                                  |
| ---------------------------------------- | ------------------------------------------------------------------------ |
| **Antigravity Desktop App** (`v2.42.0+`) | Full support (palettes, Prism syntax, Home/Chat/`chatColumn` wallpapers) |
| **Antigravity CLI (`agy`)** (`v1.6.1+`)  | Palettes & Prism syntax (no desktop wallpapers)                          |
| **Antigravity Web**                      | Not supported yet                                                        |
| **Antigravity IDE**                      | Not compatible (uses IDE-level themes)                                   |

## Local Development (Node.js >= 22)

```bash
npm install
npm run dev
npm run lint
npm run format:check
npm run typecheck
npm test
npm run build
```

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
