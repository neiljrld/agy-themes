import { describe, expect, it } from 'vitest';
import { SIZE_LIMITS } from '../spec';
import { auditSvgBytes, svgBytesToDataUri } from '../svg-audit';

const encoder = new TextEncoder();

function toBytes(text: string): Uint8Array {
  return encoder.encode(text);
}

describe('auditSvgBytes — valid SVGs', () => {
  it('accepts a valid static SVG with gradients, internal #fragment refs, nested svg, and XML declaration', () => {
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- Safe static wallpaper -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 1600 900" preserveAspectRatio="none">
  <defs>
    <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="#131024"/>
      <stop offset="100%" stop-color="#ffe296"/>
    </linearGradient>
    <rect id="tile" width="16" height="16" fill="#fff"/>
  </defs>
  <rect width="1600" height="900" fill="url(#sky)"/>
  <use href="#tile" x="10" y="10"/>
  <use xlink:href="#tile" x="40" y="10"/>
  <svg x="0" y="0" width="200" height="200" viewBox="0 0 200 200">
    <circle cx="100" cy="100" r="50" style="fill: url('#sky'); opacity: 0.9;"/>
  </svg>
</svg>`;
    const result = auditSvgBytes(toBytes(svg));
    expect(result).toEqual({
      ok: true,
      animated: false,
      bytes: toBytes(svg).byteLength,
    });
  });

  it('detects inline CSS @keyframes and supports @media (prefers-reduced-motion: reduce)', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <style>
    @keyframes floatCloud {
      0% { transform: translateX(0px); }
      100% { transform: translateX(20px); }
    }
    .cloud { animation: floatCloud 8s ease-in-out infinite; }
    @media (prefers-reduced-motion: reduce) {
      .cloud { animation: none; }
    }
  </style>
  <rect class="cloud" width="20" height="10" fill="#ffffff"/>
</svg>`;
    const result = auditSvgBytes(toBytes(svg));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.animated).toBe(true);
    }
  });

  it('allows benign CSS inside CDATA and detects @keyframes inside CDATA style blocks', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <style><![CDATA[
    g > rect { fill: #f59e3d; }
    @keyframes pulse { 0% { opacity: 0.5; } 100% { opacity: 1; } }
  ]]></style>
  <g><rect width="10" height="10"/></g>
</svg>`;
    const result = auditSvgBytes(toBytes(svg));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.animated).toBe(true);
    }
  });

  it('ignores @keyframes inside CSS comments when determining animated flag', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10">
  <style>/* @keyframes disabled { 0% { opacity: 0; } } */ rect { fill: #000; }</style>
  <rect width="10" height="10"/>
</svg>`;
    const result = auditSvgBytes(toBytes(svg));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.animated).toBe(false);
    }
  });

  it('accepts an optional UTF-8 BOM and enforces exact 512 KiB boundary', () => {
    const bomSvg = `\uFEFF<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10"/></svg>`;
    expect(auditSvgBytes(toBytes(bomSvg)).ok).toBe(true);

    const prefix = '<svg xmlns="http://www.w3.org/2000/svg"><!--';
    const suffix = '--></svg>';
    const exactPad = SIZE_LIMITS.MAX_SVG_BYTES - prefix.length - suffix.length;
    const exactBytes = toBytes(`${prefix}${'a'.repeat(exactPad)}${suffix}`);
    expect(exactBytes.byteLength).toBe(SIZE_LIMITS.MAX_SVG_BYTES);
    expect(auditSvgBytes(exactBytes).ok).toBe(true);

    const overBytes = toBytes(`${prefix}${'a'.repeat(exactPad + 1)}${suffix}`);
    const overResult = auditSvgBytes(overBytes);
    expect(overResult.ok).toBe(false);
    if (!overResult.ok) {
      expect(overResult.code).toBe('SIZE_EXCEEDED');
    }
  });
});

describe('auditSvgBytes — encoding, well-formedness & root guards', () => {
  it('rejects empty buffers, invalid UTF-8 bytes, and NUL/control bytes', () => {
    const empty = auditSvgBytes(new Uint8Array(0));
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.code).toBe('EMPTY_SVG');

    const invalidUtf8 = auditSvgBytes(new Uint8Array([0xff, 0xfe, 0x3c]));
    expect(invalidUtf8.ok).toBe(false);
    if (!invalidUtf8.ok) expect(invalidUtf8.code).toBe('INVALID_UTF8');

    const withNul = auditSvgBytes(
      toBytes('<svg xmlns="http://www.w3.org/2000/svg">\0</svg>'),
    );
    expect(withNul.ok).toBe(false);
    if (!withNul.ok) expect(withNul.code).toBe('INVALID_CONTROL_CHAR');
  });

  it.each([
    ['unclosed root tag', '<svg xmlns="http://www.w3.org/2000/svg"><rect/>'],
    [
      'mismatched closing tag',
      '<svg xmlns="http://www.w3.org/2000/svg"><g></rect></svg>',
    ],
    [
      'unquoted attribute',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect width=10/></svg>',
    ],
    [
      'duplicate attribute',
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="#ok" href="javascript:alert(1)"/></svg>',
    ],
    [
      'unescaped < in attribute',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect data-x="<script>"/></svg>',
    ],
    [
      'unclosed comment',
      '<svg xmlns="http://www.w3.org/2000/svg"><!-- unclosed</svg>',
    ],
    [
      'double dash in comment',
      '<svg xmlns="http://www.w3.org/2000/svg"><!-- bad -- comment --></svg>',
    ],
    [
      'unclosed CDATA',
      '<svg xmlns="http://www.w3.org/2000/svg"><style><![CDATA[rect{}</style></svg>',
    ],
    [
      'trailing second root',
      '<svg xmlns="http://www.w3.org/2000/svg"/><svg xmlns="http://www.w3.org/2000/svg"/>',
    ],
    [
      'unknown XML named entity',
      '<svg xmlns="http://www.w3.org/2000/svg"><title>&xxe;</title></svg>',
    ],
    [
      'unterminated opening tag at EOF',
      '<svg xmlns="http://www.w3.org/2000/svg" width="10"',
    ],
  ])('rejects malformed XML: %s', (_label, payload) => {
    const result = auditSvgBytes(toBytes(payload));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('MALFORMED_XML');
    }
  });

  it.each([
    ['missing xmlns', '<svg viewBox="0 0 10 10"><rect width="10"/></svg>'],
    [
      'wrong xmlns',
      '<svg xmlns="http://www.w3.org/1999/xhtml"><rect width="10"/></svg>',
    ],
    [
      'html root element',
      '<html xmlns="http://www.w3.org/2000/svg"><body>hi</body></html>',
    ],
  ])('rejects invalid root element: %s', (_label, payload) => {
    const result = auditSvgBytes(toBytes(payload));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('INVALID_ROOT');
    }
  });

  it('rejects excessive nesting depth', () => {
    const open = '<g>'.repeat(140);
    const close = '</g>'.repeat(140);
    const svg = `<svg xmlns="http://www.w3.org/2000/svg">${open}${close}</svg>`;
    const result = auditSvgBytes(toBytes(svg));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe('MAX_DEPTH_EXCEEDED');
    }
  });
});

describe('auditSvgBytes — XSS, DTD, namespace, URI & CSS attack vectors', () => {
  it.each([
    [
      'DTD internal subset XXE',
      '<!DOCTYPE svg [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"/>',
      'DISALLOWED_DTD',
    ],
    [
      'DTD external PUBLIC',
      '<!DOCTYPE svg PUBLIC "-//W3C//DTD SVG 1.1//EN" "http://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd"><svg xmlns="http://www.w3.org/2000/svg"/>',
      'DISALLOWED_DTD',
    ],
    [
      'xml-stylesheet PI',
      '<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="https://evil.com/x.xsl"?><svg xmlns="http://www.w3.org/2000/svg"/>',
      'DISALLOWED_PI',
    ],
    [
      'misplaced xml declaration after comment',
      '<!-- leading --><?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>',
      'DISALLOWED_PI',
    ],
    [
      'misplaced xml declaration after leading whitespace',
      ' <?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>',
      'DISALLOWED_PI',
    ],
    [
      'direct script element',
      '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'namespace-prefixed svg:script',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg"><svg:script>alert(1)</svg:script></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'namespace-prefixed a:foreignObject',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:a="http://www.w3.org/2000/svg"><a:foreignObject><div/></a:foreignObject></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'namespace-prefixed x:iframe',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xhtml"><x:iframe src="https://evil.com"/></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'namespace-prefixed x:embed',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xhtml"><x:embed/></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'namespace-prefixed x:object',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xhtml"><x:object/></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'namespace-prefixed x:audio',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xhtml"><x:audio/></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'namespace-prefixed x:video',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://www.w3.org/1999/xhtml"><x:video/></svg>',
      'DISALLOWED_ELEMENT',
    ],
    [
      'onload event attribute',
      '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>',
      'DISALLOWED_ATTRIBUTE',
    ],
    [
      'prefixed x:onclick attribute',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:x="http://example.com"><rect x:onclick="alert(1)"/></svg>',
      'DISALLOWED_ATTRIBUTE',
    ],
    [
      'SMIL set targeting href',
      '<svg xmlns="http://www.w3.org/2000/svg"><set attributeName="href" to="javascript:alert(1)"/></svg>',
      'DISALLOWED_ATTRIBUTE',
    ],
    [
      'javascript: href',
      '<svg xmlns="http://www.w3.org/2000/svg"><a href="javascript:alert(1)"><rect/></a></svg>',
      'DISALLOWED_URI',
    ],
    [
      'entity-encoded javascript: href',
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="&#106;avascript:alert(1)"/></svg>',
      'DISALLOWED_URI',
    ],
    [
      'hex entity-encoded javascript: xlink:href',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="&#x6a;avascript:alert(1)"/></svg>',
      'DISALLOWED_URI',
    ],
    [
      'vbscript: href',
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="vbscript:msgbox(1)"/></svg>',
      'DISALLOWED_URI',
    ],
    [
      'data: URI in href',
      '<svg xmlns="http://www.w3.org/2000/svg"><image href="data:image/svg+xml;base64,PHN2Zz4="/></svg>',
      'DISALLOWED_URI',
    ],
    [
      'external https:// in use href',
      '<svg xmlns="http://www.w3.org/2000/svg"><use href="https://evil.com/sprite.svg#x"/></svg>',
      'DISALLOWED_URI',
    ],
    [
      'protocol-relative // in xlink:href',
      '<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink"><use xlink:href="//evil.com/sprite.svg#x"/></svg>',
      'DISALLOWED_URI',
    ],
    [
      'external url() in fill attribute',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect fill="url(https://evil.com/x.svg#g)"/></svg>',
      'DISALLOWED_URI',
    ],
    [
      'CSS @import inside style',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>@import url("https://evil.com/a.css");</style></svg>',
      'DISALLOWED_CSS',
    ],
    [
      'CSS backslash-escaped @import',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>@\\69 mport "https://evil.com/a.css";</style></svg>',
      'DISALLOWED_CSS',
    ],
    [
      'CSS backslash-escaped url(https://...)',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>rect { fill: \\75 rl(\\68 ttps://evil.com/x.svg#a); }</style></svg>',
      'DISALLOWED_CSS',
    ],
    [
      'CSS backslash-escaped javascript:',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>rect { background: url(\\6a avascript:alert(1)); }</style></svg>',
      'DISALLOWED_CSS',
    ],
    [
      'CSS expression()',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>rect { width: expression(alert(1)); }</style></svg>',
      'DISALLOWED_CSS',
    ],
    [
      'inline style attribute external url()',
      '<svg xmlns="http://www.w3.org/2000/svg"><rect style="background-image: url(https://evil.com/track.png)"/></svg>',
      'DISALLOWED_CSS',
    ],
    [
      'CDATA script smuggling',
      '<svg xmlns="http://www.w3.org/2000/svg"><desc><![CDATA[<script>alert(1)</script>]]></desc></svg>',
      'SUSPICIOUS_CDATA',
    ],
    [
      'CDATA javascript URI smuggling',
      '<svg xmlns="http://www.w3.org/2000/svg"><style><![CDATA[rect { fill: url(javascript:alert(1)); }]]></style></svg>',
      'SUSPICIOUS_CDATA',
    ],
    [
      'CDATA event handler smuggling',
      '<svg xmlns="http://www.w3.org/2000/svg"><desc><![CDATA[onload=alert(1)]]></desc></svg>',
      'SUSPICIOUS_CDATA',
    ],
    [
      'CDATA namespace-prefixed svg:script smuggling',
      '<svg xmlns="http://www.w3.org/2000/svg"><desc><![CDATA[<svg:script>alert(1)</svg:script>]]></desc></svg>',
      'SUSPICIOUS_CDATA',
    ],
    [
      'CDATA whitespace-split javascript URI smuggling',
      '<svg xmlns="http://www.w3.org/2000/svg"><desc><![CDATA[java\tscript:alert(1)]]></desc></svg>',
      'SUSPICIOUS_CDATA',
    ],
    [
      'xml:base external hijack attribute',
      '<svg xmlns="http://www.w3.org/2000/svg" xml:base="https://evil.com/"><rect width="10" height="10"/></svg>',
      'DISALLOWED_ATTRIBUTE',
    ],
    [
      'CSS image-set() external fetch',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>rect { background: image-set("track.png" 1x); }</style></svg>',
      'DISALLOWED_CSS',
    ],
    [
      'CSS @font-face rule',
      '<svg xmlns="http://www.w3.org/2000/svg"><style>@font-face { font-family: x; src: local("Arial"); }</style></svg>',
      'DISALLOWED_CSS',
    ],
  ])('rejects %s', (_label, payload, expectedCode) => {
    const result = auditSvgBytes(toBytes(payload));
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.code).toBe(expectedCode);
    }
  });
});

describe('svgBytesToDataUri', () => {
  it('encodes multi-byte UTF-8 SVGs (emoji, CJK, accented chars) without Latin-1 crashes and round-trips identically', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><title>桜 Café 🌇 #100%</title><rect width="100" height="100" fill="#14121d"/></svg>`;
    const bytes = toBytes(svg);
    const dataUri = svgBytesToDataUri(bytes);

    expect(dataUri.startsWith('data:image/svg+xml;base64,')).toBe(true);
    const base64Part = dataUri.slice('data:image/svg+xml;base64,'.length);
    const decoded = Buffer.from(base64Part, 'base64');
    expect(new Uint8Array(decoded)).toEqual(bytes);
    expect(decoded.toString('utf8')).toBe(svg);
  });
});
