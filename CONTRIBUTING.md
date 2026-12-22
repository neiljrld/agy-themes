# Contributing to AgyThemes

Thank you for contributing official declarative themes and improvements to AgyThemes!

## Before You Start: The 3-Step Flow

1. **Check locally (optional):** Drop your local plugin folder into **`/inspect`** to catch schema errors, unsafe SVGs, bad hex colors, or reserved names before submitting. Nothing is uploaded — `/inspect` runs 100% in your browser. _(Use **Paste Theme JSONC** if you just want to test one theme file quickly without a full folder.)_
2. **Add `submission.json`:** Pick an SPDX license and tags in `/inspect`, download `submission.json`, and place it beside `plugin.json`. Never put custom AgyThemes fields inside official `plugin.json` — `submission.json` is stripped automatically before public `.zip` downloads are built.
3. **Choose one submission path below:** GitHub Pull Request **or** No-Git `.zip` Issue Form.

Full technical rules live in [`docs/SUBMISSION_SPEC.md`](docs/SUBMISSION_SPEC.md).

---

## Option 1: GitHub Pull Request (Recommended)

1. Fork this repository and create your folder at `packs/<your-pack-slug>/` (`lowercase kebab-case`):
   - `plugin.json` — pure official Antigravity manifest
   - `submission.json` — required gallery sidecar (`schemaVersion: 1`, SPDX `license`, `tags`, optional `testedOn`)
   - `themes/*.json` — `1..32` JSONC theme files (`<= 64 KiB` each)
   - `assets/*` — optional `.svg` (`<= 512 KiB`) or `.webp`/`.png`/`.jpg`/`.jpeg` (`<= 4 MiB`); no `.gif`; **`<= 20 MiB` total pack cap**
   - `README.md` / `LICENSE` — both optional
2. **Keep the folder clean:** Remove `.git/`, `node_modules/`, `.DS_Store`, `Thumbs.db`, `desktop.ini`, symlinks, and any executable files (`hooks.json`, `mcp_config.json`, `skills/`, `agents/`, `rules/`, scripts).
3. Optionally verify locally with `npm run validate:packs` and `agy plugin validate <path> --strict`.
4. Open a Pull Request touching **only** `packs/<your-pack-slug>/` and complete the auto-filled PR checklist.

## Option 2: No-Git `.zip` Submission (GitHub Issue Form)

Prefer not to use Git or Pull Requests?

1. Go to **Issues → New Issue → Submit Theme Pack (.zip)** on GitHub.
2. Zip your pack folder (either flat root with `plugin.json` at top level, or wrapped in a single `<slug>/` folder — both work). Remove `.git/`, `node_modules/`, and OS junk files (`.DS_Store`, `Thumbs.db`, `desktop.ini`) first.
3. Including `submission.json` inside the `.zip` speeds up review, or simply fill in the license and tags fields on the form.
4. Drag your `<slug>.zip` (`<= 20 MiB`) into the upload box and complete the attestations. A maintainer will inspect it safely in memory and commit it under `packs/<slug>/` with full creator attribution.

---

## What to Expect After Submitting

- **Review Window:** Typical maintainer review turnaround is **24–48 hours**.
- **First-Time Contributors:** GitHub Actions pauses CI briefly on first-time contributor PRs until a maintainer approves the run.
- **1-Pass Maintainer Review:**
  - Automated CI verifies objective technical & security rules (file allowlist, zero symlinks, JSONC schema, byte caps, binary magic bytes, XML-parsed SVG safety, reserved built-in labels, SPDX license, and informational WCAG contrast report).
  - **Palette-only packs** merge straight to `main` once CI passes.
  - **Packs with wallpapers or animated assets** optionally receive an isolated live preview URL (`safe-to-preview`) so both creator and maintainer can confirm Home and Chat rendering before merge.

## Contributing Application Code

Code improvements, bug fixes, and accessibility enhancements are welcome! Please open an Issue first to align on non-trivial changes. PRs that modify files outside `packs/` trigger a lightweight Scope Gate check — your PR stays open and visible while `@neiljrld` reviews the scope and adds the `code-pr` label to unlock CI and merge.

## Maintainer Growth & Delegation

As community submission volume grows, routine pack reviews will expand to a dedicated GitHub Triage / `/packs/` reviewer team, while core security modules, headers, lockfiles, and CI workflows remain protected by `CODEOWNERS` (`@neiljrld`).
