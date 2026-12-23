import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT_DIR = resolve(__dirname, '../..');
const WORKFLOWS_DIR = join(ROOT_DIR, '.github', 'workflows');
const HEADERS_PATH = join(ROOT_DIR, 'public', '_headers');
const CODEOWNERS_PATH = join(ROOT_DIR, '.github', 'CODEOWNERS');

function readWorkflow(name: string): string {
  const fullPath = join(WORKFLOWS_DIR, name);
  expect(existsSync(fullPath), `Missing workflow ${name}`).toBe(true);
  return readFileSync(fullPath, 'utf8');
}

/**
 * Extracts every `run:` command body (single-line or YAML block scalar) from a
 * GitHub Actions workflow file so we can assert zero `${{ ... }}` interpolation.
 */
function extractRunBlocks(yaml: string): string[] {
  const lines = yaml.split(/\r?\n/);
  const blocks: string[] = [];

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? '';
    const match = /^(\s*)(?:-\s+)?run:\s*(.*)$/.exec(line);
    if (!match) continue;

    const baseIndent = (match[1] ?? '').length;
    const rest = (match[2] ?? '').trim();

    if (/^[|>][+-]?$/.test(rest)) {
      const bodyLines: string[] = [];
      for (let j = i + 1; j < lines.length; j += 1) {
        const nextLine = lines[j] ?? '';
        if (nextLine.trim().length === 0) {
          bodyLines.push('');
          continue;
        }
        const nextIndent = /^(\s*)/.exec(nextLine)?.[1]?.length ?? 0;
        if (nextIndent <= baseIndent) {
          i = j - 1;
          break;
        }
        bodyLines.push(nextLine);
        if (j === lines.length - 1) {
          i = j;
        }
      }
      blocks.push(bodyLines.join('\n'));
    } else {
      blocks.push(rest);
    }
  }

  return blocks;
}

/**
 * Parses Cloudflare Pages `public/_headers` into route -> ordered header lines.
 */
function parseHeadersFile(content: string): Map<string, string[]> {
  const routes = new Map<string, string[]>();
  let currentRoute: string | null = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (trimmed.length === 0 || trimmed.startsWith('#')) continue;

    if (!rawLine.startsWith(' ') && !rawLine.startsWith('\t')) {
      currentRoute = trimmed;
      routes.set(currentRoute, []);
    } else if (currentRoute !== null) {
      routes.get(currentRoute)?.push(trimmed);
    }
  }

  return routes;
}

describe('GitHub Actions CI/CD Security Guard (.github/workflows/)', () => {
  const expectedWorkflows = [
    'validate-pr.yml',
    'preview-pr.yml',
    'deploy-prod.yml',
  ] as const;

  it('contains all three required hardened workflows and no unexpected workflow files', () => {
    expect(existsSync(WORKFLOWS_DIR)).toBe(true);
    const files = readdirSync(WORKFLOWS_DIR)
      .filter((f) => f.endsWith('.yml') || f.endsWith('.yaml'))
      .sort();
    expect(files).toEqual([...expectedWorkflows].sort());
  });

  it('enforces baseline zero-trust invariants across every workflow', () => {
    for (const name of expectedWorkflows) {
      const yaml = readWorkflow(name);

      // Zero pull_request_target anywhere in the repository
      expect(yaml, `${name} must never use pull_request_target`).not.toMatch(
        /\bpull_request_target\b/,
      );

      // Zero `${{ ... }}` expression interpolation inside any `run:` block
      const runBlocks = extractRunBlocks(yaml);
      expect(
        runBlocks.length,
        `${name} should contain run: steps`,
      ).toBeGreaterThan(0);
      for (const block of runBlocks) {
        expect(
          block,
          `${name} must pass untrusted values via env:, never \${{ ... }} in run:`,
        ).not.toContain('${{');
      }

      // Explicit top-level permissions, concurrency, timeout-minutes, Node 22, npm ci
      expect(yaml, `${name} must declare top-level permissions:`).toMatch(
        /^permissions:\s*\r?\n\s+contents:\s*read/m,
      );
      expect(yaml, `${name} must declare concurrency:`).toMatch(
        /^concurrency:/m,
      );
      expect(yaml, `${name} must declare timeout-minutes:`).toMatch(
        /^\s+timeout-minutes:\s*\d+/m,
      );
      expect(yaml, `${name} must use npm ci`).toMatch(/\bnpm ci\b/);
      expect(yaml, `${name} must never use npm install`).not.toMatch(
        /\bnpm install\b/,
      );
      expect(yaml, `${name} must pin Node 22`).toMatch(
        /node-version:\s*['"]22['"]/,
      );

      // Every non-local uses: must be pinned to a verified 40-char lowercase hex commit SHA with a version comment
      const usesLines = yaml
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(
          (line) => line.startsWith('uses:') || line.startsWith('- uses:'),
        );
      expect(
        usesLines.length,
        `${name} should contain uses: steps`,
      ).toBeGreaterThan(0);
      for (const usesLine of usesLines) {
        const refMatch = /uses:\s*([^\s#]+)/.exec(usesLine);
        const ref = refMatch?.[1] ?? '';
        if (ref.startsWith('./')) continue;
        expect(
          usesLine,
          `${name} must pin "${ref}" to a full 40-char hex SHA with a # vX.Y.Z comment`,
        ).toMatch(
          /uses:\s+[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*@[0-9a-f]{40}\s+#\s*v\d+\.\d+\.\d+/,
        );
      }

      // Every actions/checkout step must set persist-credentials: false
      const checkoutCount = (yaml.match(/uses:\s*actions\/checkout@/g) ?? [])
        .length;
      const persistFalseCount = (
        yaml.match(/persist-credentials:\s*false/g) ?? []
      ).length;
      expect(
        checkoutCount,
        `${name} must use actions/checkout`,
      ).toBeGreaterThan(0);
      expect(
        persistFalseCount,
        `${name} must set persist-credentials: false on every checkout`,
      ).toBe(checkoutCount);
    }
  });

  it('keeps validate-pr.yml strictly secret-free with an airtight PR Scope Gate', () => {
    const yaml = readWorkflow('validate-pr.yml');

    expect(yaml).toMatch(/\bpull_request:/);
    expect(yaml).not.toContain('CLOUDFLARE_API_TOKEN');
    expect(yaml).not.toContain('CLOUDFLARE_ACCOUNT_ID');
    expect(yaml).toContain('--no-renames');
    expect(yaml).toContain('120000');
    expect(yaml).toContain('160000');
    expect(yaml).toContain('100644');
    expect(yaml).toContain('MAX_CHANGED_FILES');
    expect(yaml).toContain('MAX_BLOB_BYTES');
    expect(yaml).toContain('code-pr');
    expect(yaml).toContain('npm run --silent validate:packs -- --markdown');
    expect(yaml).toContain('npm run lint');
    expect(yaml).toContain('npm run format:check');
    expect(yaml).toContain('npm run typecheck');
    expect(yaml).toContain('npm test');
    expect(yaml).toContain('npm run build:registry');
    expect(yaml).toContain('npm run build');
    expect(yaml).toContain('cmp -s public/_headers dist/_headers');
    expect(yaml).toContain('npm audit --omit=dev');
  });

  it('gates preview-pr.yml on safe-to-preview + maintainer actor and isolates Cloudflare secrets to deploy step', () => {
    const yaml = readWorkflow('preview-pr.yml');

    expect(yaml).toMatch(/\bpull_request:\s*\r?\n\s+types:\s*\[labeled\]/);
    expect(yaml).toMatch(/\bworkflow_dispatch:/);
    expect(yaml).toContain('fetch-depth: 0');
    expect(yaml).toContain("github.event.label.name == 'safe-to-preview'");
    expect(yaml).toContain("github.actor == 'neiljrld'");
    expect(yaml).toContain('ref: main');
    expect(yaml).toContain("mode !== '100644'");
    expect(yaml).toContain('--project-name=agy-themes');

    // Secrets referenced strictly once each (in the final wrangler deploy step)
    expect(yaml.match(/secrets\.CLOUDFLARE_API_TOKEN/g) ?? []).toHaveLength(1);
    expect(yaml.match(/secrets\.CLOUDFLARE_ACCOUNT_ID/g) ?? []).toHaveLength(1);
  });

  it('restricts deploy-prod.yml to main pushes with cancel-in-progress: false and isolated secrets', () => {
    const yaml = readWorkflow('deploy-prod.yml');

    expect(yaml).toMatch(/\bpush:\s*\r?\n\s+branches:\s*\[main\]/);
    expect(yaml).toMatch(/cancel-in-progress:\s*false/);
    expect(yaml).toContain('fetch-depth: 0');
    expect(yaml).toContain('--project-name=agy-themes --branch=main');
    expect(yaml).toContain('cmp -s public/_headers dist/_headers');
    expect(yaml).toContain('npm audit --omit=dev');

    expect(yaml.match(/secrets\.CLOUDFLARE_API_TOKEN/g) ?? []).toHaveLength(1);
    expect(yaml.match(/secrets\.CLOUDFLARE_ACCOUNT_ID/g) ?? []).toHaveLength(1);
  });
});

describe('Cloudflare Pages public/_headers & CODEOWNERS Security Guard', () => {
  it('enforces strict SPA CSP, ! Content-Security-Policy detach + sandbox on /catalog/* and /downloads/*, and registry cache parity', () => {
    expect(existsSync(HEADERS_PATH)).toBe(true);
    const routes = parseHeadersFile(readFileSync(HEADERS_PATH, 'utf8'));

    const rootHeaders = routes.get('/*') ?? [];
    const rootCsp = rootHeaders.find((h) =>
      h.startsWith('Content-Security-Policy:'),
    );
    expect(rootCsp).toBeDefined();
    expect(rootCsp).toContain("default-src 'self'");
    expect(rootCsp).toContain("script-src 'self'");
    expect(rootCsp).toContain("object-src 'none'");
    expect(rootCsp).toContain("base-uri 'self'");
    expect(rootCsp).toContain("frame-ancestors 'none'");
    expect(rootHeaders).toContain('X-Content-Type-Options: nosniff');
    expect(rootHeaders).toContain('X-Frame-Options: DENY');
    expect(rootHeaders.some((h) => h.startsWith('Permissions-Policy:'))).toBe(
      true,
    );

    for (const route of ['/catalog/*', '/downloads/*'] as const) {
      const headers = routes.get(route) ?? [];
      const detachIdx = headers.indexOf('! Content-Security-Policy');
      const sandboxIdx = headers.indexOf(
        "Content-Security-Policy: default-src 'none'; sandbox",
      );
      expect(
        detachIdx,
        `${route} must detach parent CSP via ! Content-Security-Policy`,
      ).toBeGreaterThanOrEqual(0);
      expect(
        sandboxIdx,
        `${route} must set sandbox CSP after detaching parent CSP`,
      ).toBeGreaterThan(detachIdx);
      expect(
        headers,
        `${route} must inherit X-Content-Type-Options: nosniff from /* without duplicating it`,
      ).not.toContain('X-Content-Type-Options: nosniff');
    }

    const downloadHeaders = routes.get('/downloads/*') ?? [];
    expect(downloadHeaders).toContain('Content-Disposition: attachment');

    const assetsHeaders = routes.get('/assets/*') ?? [];
    expect(assetsHeaders.some((h) => h.includes('immutable'))).toBe(true);

    const registryHeaders = routes.get('/registry.json') ?? [];
    expect(registryHeaders.some((h) => h.includes('must-revalidate'))).toBe(
      true,
    );
  });

  it('locks repo-wide CODEOWNERS to @neiljrld', () => {
    expect(existsSync(CODEOWNERS_PATH)).toBe(true);
    const content = readFileSync(CODEOWNERS_PATH, 'utf8');
    expect(content).toMatch(/^\*\s+@neiljrld\s*$/m);
  });

  it('configures weekly GitHub Actions Dependabot updates', () => {
    const dependabotPath = join(ROOT_DIR, '.github', 'dependabot.yml');
    expect(existsSync(dependabotPath)).toBe(true);
    const content = readFileSync(dependabotPath, 'utf8');
    expect(content).toContain('package-ecosystem: "github-actions"');
    expect(content).toContain('interval: "weekly"');
  });
});
