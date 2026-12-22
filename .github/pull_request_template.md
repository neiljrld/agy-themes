## Theme Pack Submission

Thanks for contributing to AgyThemes! Before opening this Pull Request, we recommend dropping your local plugin folder into **`/inspect`** to verify every file locally and download a ready-to-use `submission.json`.

- **Pack Slug (`packs/<slug>/`):**
- **SPDX License (matches `submission.json`):**
- **Surface(s) Included:** [ ] Palettes only [ ] Home wallpaper [ ] Chat / `chatColumn` wallpaper [ ] Animated `.svg`/`.webp`

### Pre-Submission Checklist

- [ ] This PR modifies **only** files inside `packs/<my-pack-slug>/`. _(Contributing app code instead? Totally welcome — your PR stays open and visible while a maintainer reviews the scope and adds the `code-pr` label.)_
- [ ] I verified my pack locally via AgyThemes **`/inspect`** (or `npm run validate:packs` / `agy plugin validate <path> --strict`).
- [ ] I removed `.git/`, `node_modules/`, and OS junk files (`.DS_Store`, `Thumbs.db`, `desktop.ini`).
- [ ] All artwork, SVGs, palettes, and text are **Safe For Work (SFW)** and follow the Code of Conduct.
- [ ] **Rights & License Attestation:** I am the original creator of this theme pack (or hold verified rights/permissions to all included assets) and grant AgyThemes permission to mirror and distribute it under the SPDX license declared in `submission.json` (including multi-pack bundling when a permissive SPDX license is selected).
- [ ] My pack contains **zero** executable plugin files (`hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`), **zero** symlinks, and stays under the `20 MiB` total pack cap.

### What to Expect Next

- First-time contributor CI checks pause briefly until a maintainer approves the run (typical review window: **24–48 hours**).
- Palette-only packs proceed directly to merge after CI passes. Packs with wallpapers or animated assets optionally receive an isolated live preview URL (`safe-to-preview`) so we can verify Home and Chat rendering together before merge.
