# Takedown & Copyright Removal Policy

AgyThemes hosts community-submitted declarative theme packs and respects intellectual property rights and safe-for-work standards.

## Requesting Rapid Removal

If a theme pack under `packs/` infringes your copyright, misstates a license, or contains harmful or non-SFW content:

1. Open a GitHub Issue (or contact `@neiljrld` via GitHub profile contact) referencing the exact `packs/<pack-slug>/` directory and specific file path(s).
2. Include proof of ownership or a clear description of the violation.

## Response & Action

- Confirmed violations are removed from `main` promptly.
- The build pipeline (`scripts/build-registry.ts`) deterministically purges deleted packs from `/registry.json`, `/catalog/<slug>/`, and `/downloads/<slug>.zip` on the very next production deploy.
- Repeat violators will be blocked from future submissions.
