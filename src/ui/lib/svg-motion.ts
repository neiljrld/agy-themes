/**
 * Deterministic SVG CSS @keyframes and animation declaration stripper.
 *
 * Used identically by:
 * 1. The Live Previewer's Reduced Motion toggle (freezes animated SVGs inside
 *    `<img src="data:image/svg+xml;base64,...">`).
 * 2. The Install Modal's client-side "Download Static (Zero-Motion) .zip" builder.
 */

const textEncoder = new TextEncoder();

/**
 * Strips balanced `@keyframes` / `@-webkit-keyframes` / `@-moz-keyframes` blocks
 * and `animation` / `animation-*` declarations from a CSS string while leaving
 * static layout/fill rules intact.
 */
export function stripCssKeyframes(css: string): string {
  let result = '';
  let i = 0;
  const len = css.length;

  while (i < len) {
    if (css[i] === '@') {
      const slice = css.slice(i);
      const kfMatch = /^@(?:-[a-z]+-)?keyframes\s+[^\s{]+\s*\{/i.exec(slice);
      if (kfMatch) {
        let cursor = i + kfMatch[0].length;
        let depth = 1;
        while (cursor < len && depth > 0) {
          const ch = css[cursor];
          if (ch === '{') {
            depth += 1;
          } else if (ch === '}') {
            depth -= 1;
          }
          cursor += 1;
        }
        i = cursor;
        continue;
      }
    }

    result += css[i];
    i += 1;
  }

  // Strip animation shorthand and sub-properties (`animation`, `animation-name`, etc.)
  return result.replace(
    /(?:^|(?<=[;{\s]))(?:-webkit-|-moz-)?animation(?:-[a-z-]+)?\s*:[^;{}]+;?/gi,
    '',
  );
}

/**
 * Strips inline `<style>` `@keyframes` + `animation*` declarations and SMIL
 * animation elements from a UTF-8 SVG byte buffer, returning valid UTF-8 XML.
 */
export function stripSvgKeyframes(bytes: Uint8Array): Uint8Array {
  const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);

  const withoutStyleMotion = source.replace(
    /(<style\b[^>]*>)([\s\S]*?)(<\/style\s*>)/gi,
    (_full, openTag: string, cssBody: string, closeTag: string) =>
      `${openTag}${stripCssKeyframes(cssBody)}${closeTag}`,
  );

  // Also strip inline style="...animation:..." declarations if any exist
  const withoutInlineAnim = withoutStyleMotion.replace(
    /(\bstyle\s*=\s*")([^"]*)(")/gi,
    (_full, pre: string, cssBody: string, post: string) =>
      `${pre}${stripCssKeyframes(cssBody)}${post}`,
  );

  // Strip SMIL animation elements (<animate>, <animateTransform>, <animateMotion>, <set>)
  const withoutSmil = withoutInlineAnim.replace(
    /<(?:[a-z0-9_-]+:)?(?:animate|animateTransform|animateMotion|set)\b[^>]*(?:\/>|>[\s\S]*?<\/(?:[a-z0-9_-]+:)?(?:animate|animateTransform|animateMotion|set)\s*>)/gi,
    '',
  );

  return textEncoder.encode(withoutSmil);
}
