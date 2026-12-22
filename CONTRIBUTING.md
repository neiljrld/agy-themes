# Contributing to AgyThemes

Thank you for contributing official declarative themes and improvements to AgyThemes!

## Submitting a Theme Pack

Before submitting, drop your local plugin folder into AgyThemes' **`/inspect`** page to validate every file locally (zero upload) and download a ready-to-use `submission.json`. Full technical rules live in [`docs/SUBMISSION_SPEC.md`](docs/SUBMISSION_SPEC.md).

### Option 1: GitHub Pull Request (Recommended)

1. Fork this repository and add your pack under `packs/<your-pack-slug>/`:
   - `plugin.json` (pure official Antigravity manifest)
   - `submission.json` (SPDX `license`, `tags`, optional `testedOn`)
   - `themes/*.json` (`1..32` files, `<= 64 KiB` each)
   - `assets/*` (optional `.svg <= 512 KiB`, `.webp`/`.png`/`.jpg`/`.jpeg <= 4 MiB`; no `.gif`; `<= 20 MiB` total pack cap)
   - `README.md` / `LICENSE` (both optional)
2. Optionally double-check locally with `npm run validate:packs` and `agy plugin validate <path> --strict`.
3. Open a Pull Request touching **only** `packs/<your-pack-slug>/` and complete the PR checklist.

### Option 2: No-Git `.zip` Submission (GitHub Issue Form)

Prefer not to use Git or Pull Requests? Go to **Issues → New Issue → Submit Theme Pack (.zip)** on GitHub, attach your validated `.zip` archive (`<= 20 MiB`), pick your SPDX license, and complete the attestations. A maintainer will validate the archive and commit it under `packs/<slug>/` with full creator attribution.

### What to Expect After Submitting

- **Review Window:** Typical maintainer review turnaround is **24–48 hours**.
- **First-Time Contributors:** GitHub Actions pauses CI briefly on first-time contributor PRs until a maintainer approves the run.
- **1-Pass Maintainer Review:**
  - Automated CI verifies objective technical & security rules (file allowlist, JSONC schema, byte caps, magic bytes, XML-parsed SVG safety, reserved labels, SPDX license, and informational WCAG contrast report).
  - **Palette-only packs** proceed straight to merge once CI passes.
  - **Packs with wallpapers or animated assets** optionally receive an isolated live preview URL (`safe-to-preview`) so both creator and maintainer can verify Home/Chat rendering before merge.

## Contributing Application Code

Code improvements, bug fixes, and accessibility enhancements are welcome! Please open an Issue first to align on non-trivial changes. PRs that modify files outside `packs/` trigger a lightweight Scope Gate check—your PR stays open and visible while `@neiljrld` reviews the scope and adds the `code-pr` label to unlock CI and merge.

## Maintainer Growth & Delegation

As community submission volume grows, routine pack reviews will expand to a dedicated GitHub Triage / `/packs/` reviewer team, while core security modules, headers, lockfiles, and CI workflows remain protected by `CODEOWNERS` (`@neiljrld`).
