/**
 * Pure TypeScript XML SVG security auditor and UTF-8-safe data URI encoder.
 *
 * Uses a real XML tokenizer + iterative tag-stack node walk and CSS unescaping
 * scanner (never regex-only auditing).
 *
 * Pure TypeScript module: zero React, DOM, or Node.js imports permitted.
 */

import { SIZE_LIMITS } from './spec';

export type SvgAuditErrorCode =
  | 'EMPTY_SVG'
  | 'SIZE_EXCEEDED'
  | 'INVALID_UTF8'
  | 'INVALID_CONTROL_CHAR'
  | 'MALFORMED_XML'
  | 'DISALLOWED_DTD'
  | 'DISALLOWED_PI'
  | 'INVALID_ROOT'
  | 'DISALLOWED_ELEMENT'
  | 'DISALLOWED_ATTRIBUTE'
  | 'DISALLOWED_URI'
  | 'DISALLOWED_CSS'
  | 'SUSPICIOUS_CDATA'
  | 'MAX_DEPTH_EXCEEDED';

export type SvgAuditResult =
  | {
      readonly ok: true;
      readonly animated: boolean;
      readonly bytes: number;
    }
  | {
      readonly ok: false;
      readonly code: SvgAuditErrorCode;
      readonly error: string;
    };

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';
const MAX_XML_DEPTH = 128;

const DISALLOWED_ELEMENTS: ReadonlySet<string> = new Set([
  'script',
  'foreignobject',
  'iframe',
  'embed',
  'object',
  'applet',
  'audio',
  'video',
  'source',
  'track',
  'link',
  'meta',
  'base',
  'form',
  'input',
  'button',
  'textarea',
  'select',
  'handler',
  'listener',
]);

const DISALLOWED_ATTRIBUTES: ReadonlySet<string> = new Set([
  'src',
  'action',
  'formaction',
  'poster',
  'srcdoc',
  'ping',
  'dynsrc',
  'lowsrc',
  'base',
]);

const SMIL_VALUE_ATTRIBUTES: ReadonlySet<string> = new Set([
  'from',
  'to',
  'values',
  'by',
]);

const SMIL_BLOCKED_TARGET_ATTRS: ReadonlySet<string> = new Set([
  'href',
  'src',
  'style',
  'action',
  'formaction',
  'poster',
  'srcdoc',
  'from',
  'to',
  'values',
  'by',
]);

const BASE64_ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function fail(code: SvgAuditErrorCode, error: string): SvgAuditResult {
  return { ok: false, code, error };
}

function isIllegalXmlControlCode(code: number): boolean {
  return (
    code <= 0x08 ||
    code === 0x0b ||
    code === 0x0c ||
    (code >= 0x0e && code <= 0x1f) ||
    code === 0x7f
  );
}

function isXmlWhitespace(ch: string): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

function isXmlNameStartCode(code: number): boolean {
  return (
    (code >= 0x41 && code <= 0x5a) || // A-Z
    (code >= 0x61 && code <= 0x7a) || // a-z
    code === 0x5f || // _
    code === 0x3a || // :
    (code >= 0xc0 && code <= 0xd6) ||
    (code >= 0xd8 && code <= 0xf6) ||
    (code >= 0xf8 && code <= 0x2ff) ||
    (code >= 0x370 && code <= 0x37d) ||
    (code >= 0x37f && code <= 0x1fff) ||
    (code >= 0x200c && code <= 0x200d) ||
    (code >= 0x2070 && code <= 0x218f) ||
    (code >= 0x2c00 && code <= 0x2fef) ||
    (code >= 0x3001 && code <= 0xd7ff) ||
    (code >= 0xf900 && code <= 0xfdcf) ||
    (code >= 0xfdf0 && code <= 0xfffd)
  );
}

function isXmlNameCharCode(code: number): boolean {
  return (
    isXmlNameStartCode(code) ||
    (code >= 0x30 && code <= 0x39) || // 0-9
    code === 0x2d || // -
    code === 0x2e || // .
    code === 0xb7 ||
    (code >= 0x0300 && code <= 0x036f) ||
    (code >= 0x203f && code <= 0x2040)
  );
}

function validateQualifiedName(name: string): boolean {
  if (name.length === 0) return false;
  if (name.startsWith(':') || name.endsWith(':')) return false;
  const firstColon = name.indexOf(':');
  if (firstColon !== -1 && name.indexOf(':', firstColon + 1) !== -1) {
    return false;
  }
  return true;
}

function getLocalName(qname: string): string {
  const colonIdx = qname.indexOf(':');
  return colonIdx >= 0 ? qname.slice(colonIdx + 1) : qname;
}

function decodeXmlEntities(
  raw: string,
):
  | { readonly ok: true; readonly value: string }
  | { readonly ok: false; readonly error: string } {
  if (!raw.includes('&')) {
    return { ok: true, value: raw };
  }

  let out = '';
  let i = 0;
  while (i < raw.length) {
    const ch = raw[i];
    if (ch !== '&') {
      out += ch;
      i += 1;
      continue;
    }

    const semi = raw.indexOf(';', i + 1);
    if (semi === -1) {
      return { ok: false, error: 'Unterminated XML entity reference.' };
    }

    const entity = raw.slice(i + 1, semi);
    if (entity === 'amp') {
      out += '&';
    } else if (entity === 'lt') {
      out += '<';
    } else if (entity === 'gt') {
      out += '>';
    } else if (entity === 'quot') {
      out += '"';
    } else if (entity === 'apos') {
      out += "'";
    } else if (entity.startsWith('#')) {
      const isHex = entity[1] === 'x' || entity[1] === 'X';
      const digits = isHex ? entity.slice(2) : entity.slice(1);
      if (
        digits.length === 0 ||
        (isHex ? !/^[0-9a-fA-F]+$/.test(digits) : !/^[0-9]+$/.test(digits))
      ) {
        return {
          ok: false,
          error: `Invalid numeric XML character reference "&${entity};".`,
        };
      }
      const cp = Number.parseInt(digits, isHex ? 16 : 10);
      if (
        !Number.isFinite(cp) ||
        cp <= 0 ||
        cp > 0x10ffff ||
        (cp >= 0xd800 && cp <= 0xdfff) ||
        isIllegalXmlControlCode(cp)
      ) {
        return {
          ok: false,
          error: `Disallowed XML character code point "&${entity};".`,
        };
      }
      out += String.fromCodePoint(cp);
    } else {
      return {
        ok: false,
        error: `Unknown or DTD-dependent XML entity "&${entity};" is not permitted.`,
      };
    }

    i = semi + 1;
  }

  return { ok: true, value: out };
}

function stripAsciiWhitespace(value: string): string {
  let out = '';
  for (let i = 0; i < value.length; i += 1) {
    const code = value.charCodeAt(i);
    if (code > 0x20 && code !== 0x7f) {
      out += value[i];
    }
  }
  return out;
}

function containsActiveOrExternalScheme(value: string): boolean {
  const compact = stripAsciiWhitespace(value).toLowerCase();
  return (
    compact.includes('javascript:') ||
    compact.includes('vbscript:') ||
    compact.includes('data:') ||
    compact.includes('http://') ||
    compact.includes('https://') ||
    compact.includes('file:') ||
    compact.startsWith('//')
  );
}

function isSafeFragmentReference(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed.startsWith('#') || trimmed.length < 2) {
    return false;
  }
  if (containsActiveOrExternalScheme(trimmed)) {
    return false;
  }
  return !/[\s"'()\\<>]/.test(trimmed);
}

function normalizeCss(rawCss: string):
  | {
      readonly ok: true;
      readonly normalized: string;
    }
  | {
      readonly ok: false;
      readonly error: string;
    } {
  // 1. Strip CSS comments /* ... */ (reject unclosed comments)
  let withoutComments = '';
  let i = 0;
  while (i < rawCss.length) {
    if (rawCss[i] === '/' && rawCss[i + 1] === '*') {
      const closeIdx = rawCss.indexOf('*/', i + 2);
      if (closeIdx === -1) {
        return {
          ok: false,
          error: 'Unterminated CSS comment inside SVG style.',
        };
      }
      withoutComments += ' ';
      i = closeIdx + 2;
    } else {
      withoutComments += rawCss[i];
      i += 1;
    }
  }

  // 2. Unescape CSS Syntax Level 3 backslash escapes (\6a , \000068, \u, escaped newlines)
  let decoded = '';
  let j = 0;
  while (j < withoutComments.length) {
    const ch = withoutComments[j];
    if (ch !== '\\') {
      decoded += ch;
      j += 1;
      continue;
    }

    const next = withoutComments[j + 1];
    if (next === undefined) {
      decoded += '\\';
      j += 1;
      continue;
    }

    // Escaped newline inside CSS string/declaration
    if (next === '\n' || next === '\f') {
      j += 2;
      continue;
    }
    if (next === '\r') {
      j += withoutComments[j + 2] === '\n' ? 3 : 2;
      continue;
    }

    // Hex escape: 1 to 6 hex digits + optional single whitespace char
    if (/^[0-9a-fA-F]$/.test(next)) {
      let end = j + 1;
      while (
        end < withoutComments.length &&
        end - (j + 1) < 6 &&
        /^[0-9a-fA-F]$/.test(withoutComments[end] ?? '')
      ) {
        end += 1;
      }
      const hex = withoutComments.slice(j + 1, end);
      const cp = Number.parseInt(hex, 16);
      if (cp === 0 || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        decoded += '\ufffd';
      } else {
        decoded += String.fromCodePoint(cp);
      }
      j = end;
      // Consume optional single trailing whitespace per CSS spec
      if (withoutComments[j] === '\r' && withoutComments[j + 1] === '\n') {
        j += 2;
      } else if (
        withoutComments[j] === ' ' ||
        withoutComments[j] === '\t' ||
        withoutComments[j] === '\n' ||
        withoutComments[j] === '\r' ||
        withoutComments[j] === '\f'
      ) {
        j += 1;
      }
      continue;
    }

    decoded += next;
    j += 2;
  }

  return { ok: true, normalized: decoded };
}

function unquoteCssArgument(raw: string): string {
  const trimmed = raw.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function checkUrlCallsInText(
  text: string,
): { readonly ok: true } | { readonly ok: false; readonly error: string } {
  const lower = text.toLowerCase();
  let searchFrom = 0;

  while (searchFrom < lower.length) {
    const idx = lower.indexOf('url', searchFrom);
    if (idx === -1) break;

    // Ensure "url" is not the suffix of an identifier (e.g. "curl(")
    const prev = idx > 0 ? (lower[idx - 1] ?? '') : '';
    if (/[a-z0-9_-]/.test(prev)) {
      searchFrom = idx + 3;
      continue;
    }

    let cursor = idx + 3;
    while (cursor < lower.length && isXmlWhitespace(lower[cursor] ?? '')) {
      cursor += 1;
    }

    if (lower[cursor] !== '(') {
      searchFrom = idx + 3;
      continue;
    }

    const closeParen = text.indexOf(')', cursor + 1);
    if (closeParen === -1) {
      return { ok: false, error: 'Unterminated url(...) expression in SVG.' };
    }

    const inner = unquoteCssArgument(text.slice(cursor + 1, closeParen));
    if (!isSafeFragmentReference(inner)) {
      return {
        ok: false,
        error: `External or active url("${inner}") reference is forbidden; only local "#id" fragment references are permitted.`,
      };
    }

    searchFrom = closeParen + 1;
  }

  return { ok: true };
}

function auditCssText(
  rawCss: string,
):
  | { readonly ok: true; readonly hasKeyframes: boolean }
  | { readonly ok: false; readonly error: string } {
  const norm = normalizeCss(rawCss);
  if (!norm.ok) {
    return norm;
  }

  const css = norm.normalized;
  if (/@import\b/i.test(css)) {
    return {
      ok: false,
      error: 'CSS @import directives are forbidden inside SVG styles.',
    };
  }

  if (/@font-face\b/i.test(css)) {
    return {
      ok: false,
      error: 'CSS @font-face rules are forbidden inside SVG styles.',
    };
  }

  if (/(?:^|[\s:;,])(?:-webkit-)?image-set\s*\(/i.test(css)) {
    return {
      ok: false,
      error: 'CSS image-set() calls are forbidden inside SVG styles.',
    };
  }

  if (/\bexpression\s*\(/i.test(css)) {
    return {
      ok: false,
      error: 'CSS expression() calls are forbidden inside SVG styles.',
    };
  }

  if (/-moz-binding\s*:|behavior\s*:/i.test(css)) {
    return {
      ok: false,
      error:
        'Legacy active CSS bindings (-moz-binding / behavior) are forbidden.',
    };
  }

  const urlCheck = checkUrlCallsInText(css);
  if (!urlCheck.ok) {
    return urlCheck;
  }

  if (containsActiveOrExternalScheme(css) || /(?:^|[\s"'(:;,])\/\//.test(css)) {
    return {
      ok: false,
      error: 'External or active URI schemes are forbidden inside SVG CSS.',
    };
  }

  const hasKeyframes = /(?:^|[\s{};])@(?:-[a-z]+-)?keyframes\s+[^\s{]+/i.test(
    css,
  );
  return { ok: true, hasKeyframes };
}

function inspectCdata(
  cdata: string,
): { readonly ok: true } | { readonly ok: false; readonly error: string } {
  const compact = cdata.toLowerCase();
  if (
    compact.includes('</style') ||
    /<(?:[a-z0-9_-]+:)?(?:script|iframe|foreignobject|embed|object)\b/i.test(
      cdata,
    ) ||
    containsActiveOrExternalScheme(cdata) ||
    /\bon[a-z]+\s*=/i.test(cdata) ||
    /\bexpression\s*\(/i.test(cdata)
  ) {
    return {
      ok: false,
      error:
        'Suspicious active or script-like payload detected inside CDATA section.',
    };
  }
  return { ok: true };
}

function auditElementAttributes(
  attrs: ReadonlyArray<readonly [string, string]>,
): SvgAuditResult | null {
  for (const [rawName, value] of attrs) {
    const localName = getLocalName(rawName).toLowerCase();

    if (localName.startsWith('on')) {
      return fail(
        'DISALLOWED_ATTRIBUTE',
        `Event handler attribute "${rawName}" is forbidden in SVGs.`,
      );
    }

    if (DISALLOWED_ATTRIBUTES.has(localName)) {
      return fail(
        'DISALLOWED_ATTRIBUTE',
        `Attribute "${rawName}" is forbidden in SVGs.`,
      );
    }

    if (localName === 'attributename') {
      const targetLocal = getLocalName(value.trim()).toLowerCase();
      if (
        targetLocal.startsWith('on') ||
        SMIL_BLOCKED_TARGET_ATTRS.has(targetLocal)
      ) {
        return fail(
          'DISALLOWED_ATTRIBUTE',
          `SMIL attributeName="${value}" targeting active/URI attributes is forbidden.`,
        );
      }
    }

    if (localName === 'href') {
      if (!isSafeFragmentReference(value)) {
        return fail(
          'DISALLOWED_URI',
          `Attribute "${rawName}" must reference a local "#id" fragment only (got "${value}").`,
        );
      }
      continue;
    }

    if (localName === 'style') {
      const cssCheck = auditCssText(value);
      if (!cssCheck.ok) {
        return fail('DISALLOWED_CSS', cssCheck.error);
      }
      continue;
    }

    const isXmlnsAttr =
      rawName === 'xmlns' || rawName.toLowerCase().startsWith('xmlns:');
    if (isXmlnsAttr) {
      const compact = stripAsciiWhitespace(value).toLowerCase();
      if (
        compact.startsWith('javascript:') ||
        compact.startsWith('vbscript:') ||
        compact.startsWith('data:')
      ) {
        return fail(
          'DISALLOWED_URI',
          `Disallowed active URI in namespace declaration "${rawName}".`,
        );
      }
      continue;
    }

    if (SMIL_VALUE_ATTRIBUTES.has(localName)) {
      if (
        containsActiveOrExternalScheme(value) ||
        /(?:^|[\s;])\/\//.test(value)
      ) {
        return fail(
          'DISALLOWED_URI',
          `External or active URI inside animation attribute "${rawName}" is forbidden.`,
        );
      }
    }

    const urlCheck = checkUrlCallsInText(value);
    if (!urlCheck.ok) {
      return fail('DISALLOWED_URI', urlCheck.error);
    }

    const compact = stripAsciiWhitespace(value).toLowerCase();
    if (
      compact.includes('javascript:') ||
      compact.includes('vbscript:') ||
      compact.includes('data:')
    ) {
      return fail(
        'DISALLOWED_URI',
        `Active URI scheme in attribute "${rawName}" is forbidden.`,
      );
    }
  }

  return null;
}

export function auditSvgBytes(bytes: Uint8Array): SvgAuditResult {
  if (bytes.byteLength === 0) {
    return fail('EMPTY_SVG', 'SVG file is empty.');
  }

  if (bytes.byteLength > SIZE_LIMITS.MAX_SVG_BYTES) {
    return fail(
      'SIZE_EXCEEDED',
      `SVG exceeds the ${SIZE_LIMITS.MAX_SVG_BYTES} byte (512 KiB) limit (got ${bytes.byteLength} bytes).`,
    );
  }

  let source: string;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return fail('INVALID_UTF8', 'SVG file is not valid UTF-8.');
  }

  if (source.startsWith('\uFEFF')) {
    source = source.slice(1);
  }

  for (let i = 0; i < source.length; i += 1) {
    const code = source.charCodeAt(i);
    if (isIllegalXmlControlCode(code)) {
      return fail(
        'INVALID_CONTROL_CHAR',
        `SVG contains forbidden NUL or ASCII control character (0x${code.toString(16).padStart(2, '0')}).`,
      );
    }
  }

  const len = source.length;
  let pos = 0;
  const stack: string[] = [];
  let sawRoot = false;
  let rootClosed = false;
  let sawXmlDecl = false;
  let inStyleDepth = 0;
  let styleChunks: string[] = [];
  let animated = false;

  const skipWs = (): void => {
    while (pos < len && isXmlWhitespace(source[pos] ?? '')) {
      pos += 1;
    }
  };

  const readName = (): string | null => {
    if (pos >= len || !isXmlNameStartCode(source.charCodeAt(pos))) {
      return null;
    }
    const start = pos;
    pos += 1;
    while (pos < len && isXmlNameCharCode(source.charCodeAt(pos))) {
      pos += 1;
    }
    const name = source.slice(start, pos);
    return validateQualifiedName(name) ? name : null;
  };

  while (pos < len) {
    if (source[pos] === '<') {
      // Comment <!-- ... -->
      if (source.startsWith('<!--', pos)) {
        const end = source.indexOf('-->', pos + 4);
        if (end === -1) {
          return fail('MALFORMED_XML', 'Unterminated XML comment.');
        }
        const body = source.slice(pos + 4, end);
        if (body.includes('--') || body.endsWith('-')) {
          return fail(
            'MALFORMED_XML',
            'XML comments must not contain "--" or end with "-".',
          );
        }
        pos = end + 3;
        continue;
      }

      // CDATA <![CDATA[ ... ]]>
      if (source.startsWith('<![CDATA[', pos)) {
        if (stack.length === 0) {
          return fail(
            'MALFORMED_XML',
            'CDATA section is not permitted outside the root <svg> element.',
          );
        }
        const end = source.indexOf(']]>', pos + 9);
        if (end === -1) {
          return fail('MALFORMED_XML', 'Unterminated CDATA section.');
        }
        const cdata = source.slice(pos + 9, end);
        const cdataCheck = inspectCdata(cdata);
        if (!cdataCheck.ok) {
          return fail('SUSPICIOUS_CDATA', cdataCheck.error);
        }
        if (inStyleDepth > 0) {
          styleChunks.push(cdata);
        }
        pos = end + 3;
        continue;
      }

      // DTD / declarations <!DOCTYPE, <!ENTITY, etc.
      if (source.startsWith('<!', pos)) {
        const upperSlice = source.slice(pos, pos + 16).toUpperCase();
        if (
          upperSlice.startsWith('<!DOCTYPE') ||
          upperSlice.startsWith('<!ENTITY') ||
          upperSlice.startsWith('<!ELEMENT') ||
          upperSlice.startsWith('<!ATTLIST') ||
          upperSlice.startsWith('<!NOTATION')
        ) {
          return fail(
            'DISALLOWED_DTD',
            'DTD declarations and internal subsets (<!DOCTYPE / <!ENTITY) are forbidden in SVGs.',
          );
        }
        return fail('MALFORMED_XML', 'Unexpected "<!" declaration in SVG.');
      }

      // Processing Instruction <? ... ?>
      if (source.startsWith('<?', pos)) {
        const end = source.indexOf('?>', pos + 2);
        if (end === -1) {
          return fail(
            'MALFORMED_XML',
            'Unterminated XML processing instruction.',
          );
        }
        const content = source.slice(pos + 2, end);
        const isXmlDecl =
          pos === 0 && /^xml(?:\s|$)/.test(content) && !sawRoot && !sawXmlDecl;
        if (!isXmlDecl) {
          return fail(
            'DISALLOWED_PI',
            `XML processing instruction "<?${content.split(/\s/, 1)[0] ?? ''} ...?>" is forbidden in SVGs.`,
          );
        }
        sawXmlDecl = true;
        pos = end + 2;
        continue;
      }

      // Closing tag </name>
      if (source.startsWith('</', pos)) {
        pos += 2;
        const closeName = readName();
        if (!closeName) {
          return fail('MALFORMED_XML', 'Invalid closing tag name in SVG.');
        }
        skipWs();
        if (source[pos] !== '>') {
          return fail(
            'MALFORMED_XML',
            `Expected ">" to close tag </${closeName}>.`,
          );
        }
        pos += 1;

        const expected = stack.pop();
        if (expected !== closeName) {
          return fail(
            'MALFORMED_XML',
            expected
              ? `Mismatched closing tag </${closeName}> (expected </${expected}>).`
              : `Unexpected closing tag </${closeName}> with no matching open tag.`,
          );
        }

        if (getLocalName(closeName).toLowerCase() === 'style') {
          inStyleDepth -= 1;
          if (inStyleDepth === 0) {
            const cssResult = auditCssText(styleChunks.join(''));
            if (!cssResult.ok) {
              return fail('DISALLOWED_CSS', cssResult.error);
            }
            if (cssResult.hasKeyframes) {
              animated = true;
            }
            styleChunks = [];
          }
        }

        if (stack.length === 0) {
          rootClosed = true;
        }
        continue;
      }

      // Opening or self-closing tag <name ...>
      if (rootClosed) {
        return fail(
          'MALFORMED_XML',
          'SVG must contain exactly one root <svg> element with no trailing elements.',
        );
      }

      pos += 1;
      const tagName = readName();
      if (!tagName) {
        return fail('MALFORMED_XML', 'Invalid opening tag name in SVG.');
      }

      const attrs: Array<readonly [string, string]> = [];
      const seenAttrs = new Set<string>();
      let selfClosing = false;
      let tagClosed = false;

      while (pos < len) {
        const wsStart = pos;
        skipWs();
        const hadWs = pos > wsStart;

        if (source[pos] === '>') {
          pos += 1;
          tagClosed = true;
          break;
        }
        if (source.startsWith('/>', pos)) {
          selfClosing = true;
          pos += 2;
          tagClosed = true;
          break;
        }

        if (!hadWs) {
          return fail(
            'MALFORMED_XML',
            `Missing whitespace before attribute on <${tagName}>.`,
          );
        }

        const attrName = readName();
        if (!attrName) {
          return fail(
            'MALFORMED_XML',
            `Invalid attribute name on <${tagName}>.`,
          );
        }
        if (seenAttrs.has(attrName)) {
          return fail(
            'MALFORMED_XML',
            `Duplicate attribute "${attrName}" on <${tagName}>.`,
          );
        }
        seenAttrs.add(attrName);

        skipWs();
        if (source[pos] !== '=') {
          return fail(
            'MALFORMED_XML',
            `Expected "=" after attribute "${attrName}" on <${tagName}>.`,
          );
        }
        pos += 1;
        skipWs();

        const quote = source[pos];
        if (quote !== '"' && quote !== "'") {
          return fail(
            'MALFORMED_XML',
            `Attribute "${attrName}" on <${tagName}> must be quoted.`,
          );
        }
        pos += 1;

        const valStart = pos;
        while (pos < len && source[pos] !== quote) {
          if (source[pos] === '<') {
            return fail(
              'MALFORMED_XML',
              `Unescaped "<" inside attribute "${attrName}" on <${tagName}>.`,
            );
          }
          pos += 1;
        }
        if (pos >= len) {
          return fail(
            'MALFORMED_XML',
            `Unterminated attribute value for "${attrName}" on <${tagName}>.`,
          );
        }
        const rawValue = source.slice(valStart, pos);
        pos += 1; // consume closing quote

        const decodedAttr = decodeXmlEntities(rawValue);
        if (!decodedAttr.ok) {
          return fail('MALFORMED_XML', decodedAttr.error);
        }
        attrs.push([attrName, decodedAttr.value]);
      }

      if (!tagClosed) {
        return fail('MALFORMED_XML', `Unterminated opening tag <${tagName}>.`);
      }

      if (!sawRoot) {
        sawRoot = true;
        const xmlnsAttr = attrs.find(([name]) => name === 'xmlns')?.[1];
        if (tagName !== 'svg' || xmlnsAttr !== SVG_NAMESPACE) {
          return fail(
            'INVALID_ROOT',
            `SVG root element must be <svg xmlns="${SVG_NAMESPACE}">.`,
          );
        }
      }

      const localTag = getLocalName(tagName).toLowerCase();
      if (DISALLOWED_ELEMENTS.has(localTag)) {
        return fail(
          'DISALLOWED_ELEMENT',
          `Element <${tagName}> is forbidden in SVGs.`,
        );
      }

      const attrFailure = auditElementAttributes(attrs);
      if (attrFailure) {
        return attrFailure;
      }

      if (!selfClosing) {
        if (stack.length + 1 > MAX_XML_DEPTH) {
          return fail(
            'MAX_DEPTH_EXCEEDED',
            `SVG XML nesting exceeds maximum allowed depth (${MAX_XML_DEPTH}).`,
          );
        }
        stack.push(tagName);
        if (localTag === 'style') {
          if (inStyleDepth === 0) {
            styleChunks = [];
          }
          inStyleDepth += 1;
        }
      } else if (stack.length === 0) {
        rootClosed = true;
      }

      continue;
    }

    // Text node
    const nextTag = source.indexOf('<', pos);
    const textEnd = nextTag === -1 ? len : nextTag;
    const rawText = source.slice(pos, textEnd);
    pos = textEnd;

    if (rawText.includes(']]>')) {
      return fail(
        'MALFORMED_XML',
        'Text content must not contain literal "]]>" outside CDATA.',
      );
    }

    if (stack.length === 0) {
      if (rawText.trim().length > 0) {
        return fail(
          'MALFORMED_XML',
          'Unexpected text content outside the root <svg> element.',
        );
      }
      continue;
    }

    const decodedText = decodeXmlEntities(rawText);
    if (!decodedText.ok) {
      return fail('MALFORMED_XML', decodedText.error);
    }

    if (inStyleDepth > 0) {
      styleChunks.push(decodedText.value);
    }
  }

  if (!sawRoot) {
    return fail(
      'INVALID_ROOT',
      `Missing root <svg xmlns="${SVG_NAMESPACE}"> element.`,
    );
  }

  if (stack.length > 0) {
    return fail(
      'MALFORMED_XML',
      `Unclosed XML element <${stack[stack.length - 1]}>.`,
    );
  }

  return {
    ok: true,
    animated,
    bytes: bytes.byteLength,
  };
}

function encodeBase64(bytes: Uint8Array): string {
  const chunks: string[] = [];
  let i = 0;

  for (; i + 2 < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const b2 = bytes[i + 2] ?? 0;
    const triplet = (b0 << 16) | (b1 << 8) | b2;
    chunks.push(
      `${BASE64_ALPHABET[(triplet >>> 18) & 0x3f] ?? ''}${BASE64_ALPHABET[(triplet >>> 12) & 0x3f] ?? ''}${BASE64_ALPHABET[(triplet >>> 6) & 0x3f] ?? ''}${BASE64_ALPHABET[triplet & 0x3f] ?? ''}`,
    );
  }

  const remaining = bytes.length - i;
  if (remaining === 1) {
    const b0 = bytes[i] ?? 0;
    chunks.push(
      `${BASE64_ALPHABET[(b0 >>> 2) & 0x3f] ?? ''}${BASE64_ALPHABET[(b0 & 0x03) << 4] ?? ''}==`,
    );
  } else if (remaining === 2) {
    const b0 = bytes[i] ?? 0;
    const b1 = bytes[i + 1] ?? 0;
    const pair = (b0 << 8) | b1;
    chunks.push(
      `${BASE64_ALPHABET[(pair >>> 10) & 0x3f] ?? ''}${BASE64_ALPHABET[(pair >>> 4) & 0x3f] ?? ''}${BASE64_ALPHABET[(pair & 0x0f) << 2] ?? ''}=`,
    );
  }

  return chunks.join('');
}

/**
 * Pure UTF-8-safe SVG bytes to data URI encoder (`data:image/svg+xml;base64,...`).
 * Avoids Node `Buffer` and browser `btoa()` Latin-1 crashes on multi-byte Unicode SVGs.
 */
export function svgBytesToDataUri(bytes: Uint8Array): string {
  return `data:image/svg+xml;base64,${encodeBase64(bytes)}`;
}
