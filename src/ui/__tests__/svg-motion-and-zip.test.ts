import { unzipSync, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { auditSvgBytes } from '../../core/svg-audit';
import { buildStaticPackZip, MAX_STATIC_ZIP_ENTRIES } from '../lib/static-zip';
import { stripCssKeyframes, stripSvgKeyframes } from '../lib/svg-motion';

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const ANIMATED_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
  <style>
    .cloud { fill: #fff; animation: drift 12s linear infinite; }
    @keyframes drift {
      0% { transform: translateX(0); }
      50% { transform: translateX(20px); }
      100% { transform: translateX(0); }
    }
    @-webkit-keyframes pulse {
      from { opacity: 0.5; }
      to { opacity: 1; }
    }
    .star { opacity: 0.8; -webkit-animation-name: pulse; animation-duration: 4s; }
  </style>
  <rect class="cloud" width="20" height="10" />
  <circle class="star" cx="50" cy="50" r="2" />
</svg>`;

describe('stripCssKeyframes & stripSvgKeyframes', () => {
  it('removes nested @keyframes blocks and animation declarations while keeping static styles', () => {
    const cleaned = stripCssKeyframes(
      '.a { fill: red; animation: spin 2s linear infinite; } @keyframes spin { 0% { opacity: 0; } 100% { opacity: 1; } } .b { stroke: blue; }',
    );
    expect(cleaned).not.toContain('@keyframes');
    expect(cleaned).not.toContain('animation:');
    expect(cleaned).toContain('fill: red;');
    expect(cleaned).toContain('stroke: blue;');
  });

  it('produces valid non-animated XML that passes auditSvgBytes', () => {
    const originalBytes = encoder.encode(ANIMATED_SVG);
    const before = auditSvgBytes(originalBytes);
    expect(before.ok).toBe(true);
    if (before.ok) expect(before.animated).toBe(true);

    const strippedBytes = stripSvgKeyframes(originalBytes);
    const after = auditSvgBytes(strippedBytes);
    expect(after.ok).toBe(true);
    if (after.ok) expect(after.animated).toBe(false);

    const text = decoder.decode(strippedBytes);
    expect(text).toContain('fill: #fff;');
    expect(text).toContain('opacity: 0.8;');
    expect(text).not.toContain('@keyframes');
  });
});

describe('buildStaticPackZip', () => {
  it('strips @keyframes from animated SVGs and preserves valid pack structure', () => {
    const sourceZip = zipSync({
      'plugin.json': encoder.encode(
        '{"name":"demo-pack","description":"Demo"}',
      ),
      'themes/demo.json': encoder.encode('{"id":"demo","mode":"dark"}'),
      'assets/bg.svg': encoder.encode(ANIMATED_SVG),
    });

    const result = buildStaticPackZip(sourceZip);
    expect(result.strippedSvgCount).toBe(1);
    expect(result.fileCount).toBe(3);

    const extracted = unzipSync(result.zipBytes);
    const bgBytes = extracted['assets/bg.svg'];
    expect(bgBytes).toBeDefined();
    if (bgBytes) {
      const audit = auditSvgBytes(bgBytes);
      expect(audit.ok).toBe(true);
      if (audit.ok) expect(audit.animated).toBe(false);
    }
  });

  it('rejects Zip Slip traversal and disallowed files', () => {
    const evilZip = zipSync({
      '../escape.txt': encoder.encode('pwned'),
    });
    expect(() => buildStaticPackZip(evilZip)).toThrow(/Unsafe or disallowed/);

    const hookZip = zipSync({
      'hooks.json': encoder.encode('{}'),
    });
    expect(() => buildStaticPackZip(hookZip)).toThrow(/Unsafe or disallowed/);
  });

  it('enforces entry count cap against archive bombs', () => {
    const entries: Record<string, Uint8Array> = {};
    for (let i = 0; i <= MAX_STATIC_ZIP_ENTRIES; i += 1) {
      entries[`themes/t${i}.json`] = encoder.encode('{}');
    }
    const bombZip = zipSync(entries);
    expect(() => buildStaticPackZip(bombZip)).toThrow(/128/);
  });

  it('rejects empty archives', () => {
    expect(() => buildStaticPackZip(new Uint8Array(0))).toThrow(/empty/i);
  });
});
