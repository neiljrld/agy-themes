/**
 * Prism syntax highlighter strictly locked to 4 official preview languages
 * (`typescript`, `json`, `bash`, `css`).
 *
 * Uses `Prism.tokenize()` -> pure React token descriptors (ZERO `dangerouslySetInnerHTML`)
 * mapped cleanly to all 18 official `SYNTAX_TOKEN_KEYS` from `src/core/spec.ts`.
 */

import Prism from 'prismjs/components/prism-core';
import 'prismjs/components/prism-clike';
import 'prismjs/components/prism-javascript';
import 'prismjs/components/prism-typescript';
import 'prismjs/components/prism-json';
import 'prismjs/components/prism-bash';
import 'prismjs/components/prism-css';
import { SYNTAX_TOKEN_KEYS } from '../../core/spec';

export type SyntaxTokenKey = (typeof SYNTAX_TOKEN_KEYS)[number];

export const LOCKED_PRISM_LANGUAGES = [
  'typescript',
  'json',
  'bash',
  'css',
] as const;

export type PrismLanguage = (typeof LOCKED_PRISM_LANGUAGES)[number];

export interface HighlightToken {
  readonly offset: number;
  readonly text: string;
  readonly tokenKey: SyntaxTokenKey | null;
}

const OFFICIAL_KEY_SET: ReadonlySet<string> = new Set(SYNTAX_TOKEN_KEYS);

const PRISM_TYPE_TO_SYNTAX_KEY: Readonly<Record<string, SyntaxTokenKey>> = {
  comment: 'comment',
  prolog: 'comment',
  doctype: 'comment',
  cdata: 'comment',
  shebang: 'comment',
  punctuation: 'punctuation',
  property: 'property',
  'property-access': 'property',
  deleted: 'deleted',
  inserted: 'inserted',
  tag: 'tag',
  selector: 'tag',
  constant: 'constant',
  boolean: 'constant',
  symbol: 'constant',
  environment: 'constant',
  number: 'number',
  string: 'string',
  char: 'string',
  'template-string': 'string',
  url: 'string',
  'attr-name': 'attrName',
  builtin: 'builtin',
  operator: 'operator',
  entity: 'operator',
  variable: 'variable',
  'assign-left': 'variable',
  parameter: 'variable',
  'attr-value': 'attrValue',
  keyword: 'keyword',
  atrule: 'keyword',
  important: 'keyword',
  function: 'function',
  'function-name': 'function',
  'class-name': 'className',
  'maybe-class-name': 'className',
  regex: 'regex',
};

function resolveTokenKey(
  type: string,
  alias?: string | string[],
): SyntaxTokenKey | null {
  const direct = PRISM_TYPE_TO_SYNTAX_KEY[type];
  if (direct) return direct;
  if (OFFICIAL_KEY_SET.has(type)) return type as SyntaxTokenKey;

  const aliases = Array.isArray(alias) ? alias : alias ? [alias] : [];
  for (const a of aliases) {
    const mapped = PRISM_TYPE_TO_SYNTAX_KEY[a];
    if (mapped) return mapped;
    if (OFFICIAL_KEY_SET.has(a)) return a as SyntaxTokenKey;
  }

  return null;
}

function flattenPrismTokens(
  tokens: ReadonlyArray<string | Prism.Token>,
  inheritedKey: SyntaxTokenKey | null,
  out: HighlightToken[],
  cursor: { value: number },
): void {
  for (const item of tokens) {
    if (typeof item === 'string') {
      if (item.length > 0) {
        out.push({
          offset: cursor.value,
          text: item,
          tokenKey: inheritedKey,
        });
        cursor.value += item.length;
      }
      continue;
    }

    const resolved =
      resolveTokenKey(item.type, item.alias) ?? inheritedKey ?? null;

    if (typeof item.content === 'string') {
      if (item.content.length > 0) {
        out.push({
          offset: cursor.value,
          text: item.content,
          tokenKey: resolved,
        });
        cursor.value += item.content.length;
      }
    } else if (Array.isArray(item.content)) {
      flattenPrismTokens(item.content, resolved, out, cursor);
    } else if (item.content) {
      flattenPrismTokens([item.content], resolved, out, cursor);
    }
  }
}

export function tokenizeCode(
  code: string,
  language: PrismLanguage,
): readonly HighlightToken[] {
  const grammar = Prism.languages[language];
  if (!grammar) {
    return [{ offset: 0, text: code, tokenKey: null }];
  }

  const rawTokens = Prism.tokenize(code, grammar);
  const flat: HighlightToken[] = [];
  flattenPrismTokens(rawTokens, null, flat, { value: 0 });
  return flat;
}

export const SAMPLE_CODE_SNIPPETS: Readonly<
  Record<PrismLanguage, { readonly label: string; readonly code: string }>
> = {
  typescript: {
    label: 'TypeScript',
    code: `// Verify Antigravity theme palette & contrast ratio
export interface ThemeCheck {
  readonly id: string;
  readonly ratio: number;
  readonly passesAA: boolean;
}

const HEX_PATTERN = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

export function verifySeed(id: string, hex: string): ThemeCheck {
  const valid = HEX_PATTERN.test(hex);
  const ratio = valid ? 7.42 : 1.0;
  return { id, ratio, passesAA: ratio >= 4.5 };
}`,
  },
  json: {
    label: 'JSON',
    code: `{
  "id": "overworld-day",
  "label": "Overworld",
  "mode": "light",
  "seeds": {
    "background": "#f5f8fc",
    "primary": "#2f6b2f"
  },
  "wallpapers": {
    "home": { "src": "assets/overworld-home.svg", "opacity": 1.0 }
  }
}`,
  },
  bash: {
    label: 'Bash',
    code: `# Validate a local Antigravity theme plugin before submitting
PACK_DIR="$HOME/.gemini/config/plugins/voxel-biomes"
agy plugin validate "$PACK_DIR" --strict
echo "Ready for Antigravity Desktop App (v2.42+)"`,
  },
  css: {
    label: 'CSS',
    code: `/* Home wallpaper 5-stop vertical fade into theme background */
.home-wallpaper {
  image-rendering: pixelated;
  mask-image: linear-gradient(
    to bottom,
    rgba(0, 0, 0, 1) 12%,
    rgba(0, 0, 0, 0.6) 35%,
    rgba(0, 0, 0, 0) 85%
  );
}`,
  },
};
