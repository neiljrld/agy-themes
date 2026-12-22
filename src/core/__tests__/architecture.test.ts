import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CORE_SEED_KEYS,
  EXTRA_SEED_KEYS,
  RESERVED_LABELS,
  SIZE_LIMITS,
  SYNTAX_TOKEN_KEYS,
} from '../spec';

const ROOT_DIR = resolve(__dirname, '../../..');
const SRC_DIR = resolve(ROOT_DIR, 'src');
const CORE_DIR = resolve(SRC_DIR, 'core');

function collectFiles(
  dir: string,
  extensions: readonly string[],
  skipDirs: ReadonlySet<string> = new Set(),
): string[] {
  if (!existsSync(dir)) return [];
  const results: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue;
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectFiles(full, extensions, skipDirs));
    } else if (extensions.some((ext) => entry.name.endsWith(ext))) {
      results.push(full);
    }
  }
  return results;
}

/**
 * Strips single-line and block comments from JS/TS source while preserving string literals
 * so JSDoc mentions (e.g. "zero React/DOM/Node imports") never trigger false positives.
 */
function stripJsComments(source: string): string {
  return source.replace(
    /\/\*[\s\S]*?\*\/|\/\/[^\r\n]*|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g,
    (match) => (match.startsWith('/') ? '' : match),
  );
}

describe('Architectural Boundary Guard: src/core/', () => {
  const forbiddenPatterns: ReadonlyArray<{ label: string; regex: RegExp }> = [
    { label: 'React import', regex: /\bfrom\s+['"]react(?:-dom)?['"]/ },
    { label: 'node: protocol import', regex: /\bfrom\s+['"]node:/ },
    {
      label: 'bare Node builtin import',
      regex: /\bfrom\s+['"](?:fs|path|url|child_process)['"]/,
    },
    { label: 'CommonJS require()', regex: /\brequire\s*\(/ },
    { label: 'dynamic node: import', regex: /\bimport\s*\(\s*['"]node:/ },
    { label: 'window global access', regex: /\bwindow\./ },
    { label: 'document global access', regex: /\bdocument\./ },
    { label: 'process global access', regex: /\bprocess\./ },
    { label: 'Buffer global access', regex: /\bBuffer\./ },
    { label: 'localStorage access', regex: /\blocalStorage\b/ },
    { label: 'sessionStorage access', regex: /\bsessionStorage\b/ },
    { label: 'fetch() network call', regex: /\bfetch\s*\(/ },
    { label: 'DOMParser global access', regex: /\bDOMParser\b/ },
    { label: 'btoa() Latin-1 encoder', regex: /\bbtoa\s*\(/ },
    { label: 'atob() Latin-1 decoder', regex: /\batob\s*\(/ },
  ];

  it('contains zero React, DOM, Node.js, storage, or network dependencies', () => {
    const files = collectFiles(CORE_DIR, ['.ts'], new Set(['__tests__']));
    expect(files.length).toBeGreaterThan(0);

    for (const file of files) {
      const code = stripJsComments(readFileSync(file, 'utf8'));
      for (const { label, regex } of forbiddenPatterns) {
        expect(code, `Forbidden ${label} in ${file}`).not.toMatch(regex);
      }
    }
  });
});

describe('UI XSS & Secure Rendering Guard', () => {
  const forbiddenUiPatterns: ReadonlyArray<{ label: string; regex: RegExp }> = [
    { label: 'dangerouslySetInnerHTML', regex: /\bdangerouslySetInnerHTML\b/ },
    { label: '<object> embed tag', regex: /<object\b/i },
    { label: '<iframe> embed tag', regex: /<iframe\b/i },
  ];

  it('forbids unsafe HTML/SVG injection primitives across src/App.tsx, src/main.tsx, and src/ui/', () => {
    const uiFiles: string[] = [];
    for (const entryFile of ['App.tsx', 'main.tsx']) {
      const candidate = join(SRC_DIR, entryFile);
      if (existsSync(candidate)) uiFiles.push(candidate);
    }
    const uiDir = join(SRC_DIR, 'ui');
    if (existsSync(uiDir)) {
      uiFiles.push(
        ...collectFiles(uiDir, ['.ts', '.tsx'], new Set(['__tests__'])),
      );
    }
    expect(uiFiles.length).toBeGreaterThan(0);

    for (const file of uiFiles) {
      const code = stripJsComments(readFileSync(file, 'utf8'));
      for (const { label, regex } of forbiddenUiPatterns) {
        expect(code, `Forbidden ${label} in ${file}`).not.toMatch(regex);
      }
    }
  });
});

describe('Public Documentation Integrity Guard', () => {
  it('contains zero scratchpad markers or broken relative local links', () => {
    const publicDocs: string[] = [
      'README.md',
      'CONTRIBUTING.md',
      'SECURITY.md',
      'CODE_OF_CONDUCT.md',
      'TAKEDOWN.md',
    ]
      .map((name) => join(ROOT_DIR, name))
      .filter((file) => existsSync(file));

    const docsDir = join(ROOT_DIR, 'docs');
    if (existsSync(docsDir)) {
      publicDocs.push(...collectFiles(docsDir, ['.md']));
    }
    expect(publicDocs.length).toBeGreaterThan(0);

    const relativeLinkRegex =
      /\[[^\]]+\]\((?!https?:\/\/|mailto:|#)([^)#]+)(?:#[^)]*)?\)/g;

    for (const file of publicDocs) {
      const content = readFileSync(file, 'utf8');
      expect(content, `Internal scratchpad marker in ${file}`).not.toMatch(
        /\[Unverified\b|\bTODO:|\bFIXME:/i,
      );

      for (const match of content.matchAll(relativeLinkRegex)) {
        const target = match[1];
        if (!target) continue;
        const resolved = resolve(file, '..', target);
        expect(
          existsSync(resolved),
          `Broken markdown link "${target}" in ${file}`,
        ).toBe(true);
      }
    }
  });
});

describe('Antigravity Specification Constants', () => {
  it('enforces exact verified byte and theme limits', () => {
    expect(SIZE_LIMITS.MAX_THEMES_PER_PLUGIN).toBe(32);
    expect(SIZE_LIMITS.MAX_THEME_JSON_BYTES).toBe(65_536);
    expect(SIZE_LIMITS.MAX_SVG_BYTES).toBe(524_288);
    expect(SIZE_LIMITS.MAX_RASTER_BYTES).toBe(4_194_304);
    expect(SIZE_LIMITS.MAX_PACK_TOTAL_BYTES).toBe(20_971_520);
    expect(SIZE_LIMITS.MAX_ZIP_BYTES).toBe(26_214_400);
  });

  it('declares all 5 core seeds, 13 extra seeds, 18 Prism syntax tokens, and 17 reserved labels', () => {
    expect(CORE_SEED_KEYS).toHaveLength(5);
    expect(EXTRA_SEED_KEYS).toHaveLength(13);
    expect(SYNTAX_TOKEN_KEYS).toHaveLength(18);
    const totalReserved =
      RESERVED_LABELS.both.length +
      RESERVED_LABELS.light.length +
      RESERVED_LABELS.dark.length;
    expect(totalReserved).toBe(17);
  });
});
