import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { auditSvgBytes } from '../../core/svg-audit';
import { validatePack } from '../../core/validator';
import {
  inspectDroppedEntries,
  inspectPastedThemeJsonc,
  inspectVirtualFiles,
} from '../lib/local-pack-loader';
import { buildStaticPackZip } from '../lib/static-zip';

const encoder = new TextEncoder();

const VALID_PLUGIN = JSON.stringify({
  name: 'persona-demo',
  displayName: 'Persona Demo',
  description: 'Pack used by persona-based E2E matrix tests.',
});

const VALID_SUBMISSION = JSON.stringify({
  schemaVersion: 1,
  license: 'MIT',
  tags: ['dark', 'qa'],
});

const VALID_THEME = JSON.stringify({
  id: 'persona-dark',
  label: 'Persona Dark',
  mode: 'dark',
  seeds: {
    background: '#0b0d12',
    foreground: '#f1f4f9',
    primary: '#5fa2ff',
    primaryForeground: '#0b0d12',
    codeForeground: '#cfe2ff',
  },
});

const VALID_SVG =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" fill="#0b0d12"/></svg>';

const GIF_HEADER = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x00, 0x00,
]);

describe('Persona Matrix — Newbie Creator', () => {
  it('reports clear human-readable diagnostics for broken JSONC, missing manifests, reserved labels, alpha core seeds, invalid opacity, and unknown keys', () => {
    const brokenJsonc = inspectPastedThemeJsonc('{ "id": "oops", ');
    expect(brokenJsonc.allErrors.some((e) => e.code === 'INVALID_JSONC')).toBe(
      true,
    );

    const missingManifests = inspectVirtualFiles('persona-demo', {
      'themes/main.json': VALID_THEME,
    });
    const missingCodes = new Set(missingManifests.allErrors.map((e) => e.code));
    expect(missingCodes.has('MISSING_PLUGIN_MANIFEST')).toBe(true);
    expect(missingCodes.has('MISSING_SUBMISSION_MANIFEST')).toBe(true);

    const reservedDracula = inspectVirtualFiles('persona-demo', {
      'plugin.json': VALID_PLUGIN,
      'submission.json': VALID_SUBMISSION,
      'themes/a.json': JSON.stringify({
        id: 'a',
        label: 'Dracula',
        mode: 'dark',
      }),
      'themes/b.json': JSON.stringify({
        id: 'b',
        label: 'Default',
        mode: 'light',
      }),
    });
    const reservedErrors = reservedDracula.allErrors.filter(
      (e) => e.code === 'RESERVED_THEME_LABEL',
    );
    expect(reservedErrors).toHaveLength(2);
    expect(reservedErrors.every((e) => e.message.length > 10)).toBe(true);

    const newbieMistakes = inspectVirtualFiles('persona-demo', {
      'plugin.json': VALID_PLUGIN,
      'submission.json': VALID_SUBMISSION,
      'themes/a.json': JSON.stringify({
        id: 'alpha-seed',
        label: 'Alpha Seed Test',
        mode: 'dark',
        unknownTopLevelKey: true,
        seeds: {
          background: '#0b0d12cc',
          foreground: '#f1f4f9',
          primary: '#5fa2ff',
          primaryForeground: '#0b0d12',
          codeForeground: '#cfe2ff',
        },
        wallpapers: {
          home: { src: 'assets/bg.svg', opacity: 0 },
          chat: { src: 'assets/bg.svg', opacity: 1.5 },
        },
      }),
      'assets/bg.svg': VALID_SVG,
    });
    const messages = newbieMistakes.allErrors.map((e) => e.message).join('\n');
    expect(messages.toLowerCase()).toContain('opaque');
    expect(messages.toLowerCase()).toContain('opacity');
    expect(messages.toLowerCase()).toContain('unknown');
    expect(newbieMistakes.canGenerateSubmission).toBe(false);
  });
});

describe('Persona Matrix — Windows / macOS Folder Dropper', () => {
  it('skips OS metadata junk files (.DS_Store, Thumbs.db, desktop.ini) without reading their bytes and shows a clear removal message', async () => {
    const readSpy: string[] = [];
    const entries = [
      {
        relativePath: 'persona-demo/plugin.json',
        size: VALID_PLUGIN.length,
        readBytes: async () => encoder.encode(VALID_PLUGIN),
      },
      {
        relativePath: 'persona-demo/submission.json',
        size: VALID_SUBMISSION.length,
        readBytes: async () => encoder.encode(VALID_SUBMISSION),
      },
      {
        relativePath: 'persona-demo/themes/main.json',
        size: VALID_THEME.length,
        readBytes: async () => encoder.encode(VALID_THEME),
      },
      {
        relativePath: 'persona-demo/.DS_Store',
        size: 6148,
        readBytes: async () => {
          readSpy.push('.DS_Store');
          return new Uint8Array(16);
        },
      },
      {
        relativePath: 'persona-demo/assets/Thumbs.db',
        size: 16384,
        readBytes: async () => {
          readSpy.push('Thumbs.db');
          return new Uint8Array(16);
        },
      },
      {
        relativePath: 'persona-demo/desktop.ini',
        size: 282,
        readBytes: async () => {
          readSpy.push('desktop.ini');
          return new Uint8Array(16);
        },
      },
    ];

    const result = await inspectDroppedEntries(entries);
    expect(readSpy).toEqual([]);
    const osJunkErrors = result.preErrors.filter(
      (e) => e.code === 'OS_METADATA_FILE',
    );
    expect(osJunkErrors).toHaveLength(3);
    expect(osJunkErrors.map((e) => e.message).join('\n')).toMatch(/remove/i);
    expect(result.canGenerateSubmission).toBe(false);
  });

  it('flags case-insensitive asset collisions (Bg.svg vs bg.svg)', () => {
    const result = inspectVirtualFiles('persona-demo', {
      'plugin.json': VALID_PLUGIN,
      'submission.json': VALID_SUBMISSION,
      'themes/main.json': VALID_THEME,
      'assets/Bg.svg': VALID_SVG,
      'assets/bg.svg': VALID_SVG,
    });
    expect(result.allErrors.some((e) => e.code === 'CASE_PATH_COLLISION')).toBe(
      true,
    );
  });
});

describe('Persona Matrix — Motion-Sensitive / Power User', () => {
  it('excludes submission.json and strips CSS @keyframes + inline animation while keeping valid static XML', () => {
    const animatedSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">
      <style>
        .hill { fill: #25334a; }
        .star { fill: #ffe432; animation: twinkle 3s ease-in-out infinite; }
        @keyframes twinkle { 0% { opacity: 0.4; } 100% { opacity: 1; } }
      </style>
      <rect class="hill" width="64" height="64" />
      <circle class="star" cx="12" cy="12" r="2" style="animation: twinkle 2s infinite;" />
    </svg>`;

    const zipBytes = zipSync({
      'plugin.json': encoder.encode(VALID_PLUGIN),
      'submission.json': encoder.encode(VALID_SUBMISSION),
      'themes/main.json': encoder.encode(VALID_THEME),
      'assets/sky.svg': encoder.encode(animatedSvg),
    });

    const built = buildStaticPackZip(zipBytes);
    const extracted = unzipSync(built.zipBytes);
    expect(extracted['submission.json']).toBeUndefined();
    expect(extracted['plugin.json']).toBeDefined();
    expect(built.strippedSvgCount).toBe(1);

    const skyBytes = extracted['assets/sky.svg'];
    expect(skyBytes).toBeDefined();
    if (skyBytes) {
      const audit = auditSvgBytes(skyBytes);
      expect(audit.ok).toBe(true);
      if (audit.ok) expect(audit.animated).toBe(false);
    }
  });
});

describe('Persona Matrix — Malicious Uploader', () => {
  it('blocks SVG namespace XSS, DTD/XXE, CDATA-split @import, SMIL attributeName, Zip Slip, BiDi override, disguised GIF, and executable smuggling', () => {
    const res = validatePack('persona-demo', {
      'plugin.json': VALID_PLUGIN,
      'submission.json': VALID_SUBMISSION,
      'themes/main.json': VALID_THEME,
      '../evil.svg': VALID_SVG,
      '%2e%2e/secret.svg': VALID_SVG,
      'assets/spoof\u202egnp.svg': VALID_SVG,
      'hooks.json': '{}',
      'skills/inject/SKILL.md': '# bad',
      'assets/fake.png': GIF_HEADER,
      'assets/ns.svg':
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg"><svg:script>alert(1)</svg:script></svg>',
      'assets/onload.svg':
        '<svg xmlns="http://www.w3.org/2000/svg" xmlns:svg="http://www.w3.org/2000/svg" svg:onload="alert(1)"/>',
      'assets/xxe.svg':
        '<!DOCTYPE svg [<!ENTITY x SYSTEM "file:///etc/passwd">]><svg xmlns="http://www.w3.org/2000/svg"><title>&x;</title></svg>',
      'assets/cdata.svg':
        '<svg xmlns="http://www.w3.org/2000/svg"><style><![CDATA[@imp]]>ort url("https://evil.example/x.css");</style></svg>',
      'assets/smil.svg':
        '<svg xmlns="http://www.w3.org/2000/svg"><a href="#ok"><set attributeName="href" to="javascript:alert(1)"/></a></svg>',
    });

    expect(res.ok).toBe(false);
    const badPaths = new Set(res.errors.map((e) => e.path));
    for (const expected of [
      '../evil.svg',
      '%2e%2e/secret.svg',
      'assets/spoof\u202egnp.svg',
      'hooks.json',
      'skills/inject/SKILL.md',
      'assets/fake.png',
      'assets/ns.svg',
      'assets/onload.svg',
      'assets/xxe.svg',
      'assets/cdata.svg',
      'assets/smil.svg',
    ]) {
      expect(badPaths.has(expected), `Expected rejection for ${expected}`).toBe(
        true,
      );
    }
  });
});
