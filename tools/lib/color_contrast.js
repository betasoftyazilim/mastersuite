'use strict';

/**
 * Real WCAG 2.x contrast-ratio math (relative luminance -> contrast ratio), not an approximation.
 * Formula source: https://www.w3.org/TR/WCAG21/#dfn-relative-luminance
 *
 * parseColor understands #rgb / #rgba / #rrggbb / #rrggbbaa, rgb()/rgba() (comma or space syntax, % channels,
 * "/ alpha"), hsl()/hsla() and the common CSS named colours. `transparent`, `currentcolor`, `inherit`, var()
 * and gradients return null (caller skips - never a false failure).
 */

const NAMED = {
  black: '#000000', silver: '#c0c0c0', gray: '#808080', grey: '#808080', white: '#ffffff', maroon: '#800000', red: '#ff0000',
  purple: '#800080', fuchsia: '#ff00ff', magenta: '#ff00ff', green: '#008000', lime: '#00ff00', olive: '#808000', yellow: '#ffff00',
  navy: '#000080', blue: '#0000ff', teal: '#008080', aqua: '#00ffff', cyan: '#00ffff', orange: '#ffa500', lightgray: '#d3d3d3',
  lightgrey: '#d3d3d3', darkgray: '#a9a9a9', darkgrey: '#a9a9a9', dimgray: '#696969', dimgrey: '#696969', whitesmoke: '#f5f5f5',
  gainsboro: '#dcdcdc', lightyellow: '#ffffe0', pink: '#ffc0cb', gold: '#ffd700', brown: '#a52a2a', coral: '#ff7f50',
  crimson: '#dc143c', darkblue: '#00008b', darkgreen: '#006400', darkred: '#8b0000', lightblue: '#add8e6', lightgreen: '#90ee90',
  skyblue: '#87ceeb', ivory: '#fffff0', beige: '#f5f5dc', tomato: '#ff6347', indigo: '#4b0082', violet: '#ee82ee'
};

function clamp255(v) { return Math.max(0, Math.min(255, v)); }

function hslToRgb(h, s, l) {
  h = (((h % 360) + 360) % 360) / 360; s = Math.max(0, Math.min(1, s)); l = Math.max(0, Math.min(1, l));
  if (s === 0) { const v = Math.round(l * 255); return { r: v, g: v, b: v }; }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const f = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return { r: Math.round(f(h + 1 / 3) * 255), g: Math.round(f(h) * 255), b: Math.round(f(h - 1 / 3) * 255) };
}

function channel(token) {
  const t = String(token).trim();
  return t.endsWith('%') ? clamp255(parseFloat(t) * 2.55) : clamp255(parseFloat(t));
}
function alphaOf(token) {
  if (token === undefined) return 1;
  const t = String(token).trim();
  const v = t.endsWith('%') ? parseFloat(t) / 100 : parseFloat(t);
  return Number.isNaN(v) ? 1 : Math.max(0, Math.min(1, v));
}

function parseColor(raw) {
  if (typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase().replace(/\s*!important$/, '');
  if (NAMED[s]) return parseColor(NAMED[s]);

  let m = s.match(/^#([0-9a-f]{3,4})$/);
  if (m) {
    const [r, g, b, a] = m[1].split('').map((c) => parseInt(c + c, 16));
    return a === undefined ? { r, g, b } : { r, g, b, a: a / 255 };
  }
  m = s.match(/^#([0-9a-f]{6})([0-9a-f]{2})?$/);
  if (m) {
    const hex = m[1];
    const c = { r: parseInt(hex.slice(0, 2), 16), g: parseInt(hex.slice(2, 4), 16), b: parseInt(hex.slice(4, 6), 16) };
    if (m[2]) c.a = parseInt(m[2], 16) / 255;
    return c;
  }
  m = s.match(/^rgba?\(\s*([^)]+?)\s*\)$/);
  if (m) {
    const parts = m[1].split(/\s*[,\/]\s*|\s+/).filter(Boolean);
    if (parts.length < 3) return null;
    const c = { r: channel(parts[0]), g: channel(parts[1]), b: channel(parts[2]) };
    if (parts[3] !== undefined) c.a = alphaOf(parts[3]);
    return Number.isNaN(c.r + c.g + c.b) ? null : c;
  }
  m = s.match(/^hsla?\(\s*([^)]+?)\s*\)$/);
  if (m) {
    const parts = m[1].split(/\s*[,\/]\s*|\s+/).filter(Boolean);
    if (parts.length < 3) return null;
    const rgb = hslToRgb(parseFloat(parts[0]), parseFloat(parts[1]) / 100, parseFloat(parts[2]) / 100);
    if (Number.isNaN(rgb.r + rgb.g + rgb.b)) return null;
    if (parts[3] !== undefined) rgb.a = alphaOf(parts[3]);
    return rgb;
  }
  return null;
}

/** Composites a (possibly translucent) foreground colour over an opaque background. */
function blend(fg, bg) {
  const a = fg.a === undefined ? 1 : fg.a;
  if (a >= 1) return { r: fg.r, g: fg.g, b: fg.b };
  return { r: fg.r * a + bg.r * (1 - a), g: fg.g * a + bg.g * (1 - a), b: fg.b * a + bg.b * (1 - a) };
}

function relativeLuminance({ r, g, b }) {
  const toLinear = (c) => {
    const cs = c / 255;
    return cs <= 0.03928 ? cs / 12.92 : Math.pow((cs + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

/**
 * WCAG contrast ratio (1..21) between foreground and background, or null if either fails to parse.
 * A translucent background is composited over white (assumed page colour); a translucent foreground over that background.
 */
function contrastRatio(colorA, colorB) {
  let fg = typeof colorA === 'string' ? parseColor(colorA) : colorA;
  let bg = typeof colorB === 'string' ? parseColor(colorB) : colorB;
  if (!fg || !bg) return null;
  bg = blend(bg, { r: 255, g: 255, b: 255 });
  fg = blend(fg, bg);
  const L1 = relativeLuminance(fg);
  const L2 = relativeLuminance(bg);
  return (Math.max(L1, L2) + 0.05) / (Math.min(L1, L2) + 0.05);
}

/** WCAG 2.1 AA thresholds. Large text = 18pt+ (24px+) or 14pt+ (18.66px+) bold. */
function meetsAA(ratio, isLargeText) {
  return ratio >= (isLargeText ? 3 : 4.5);
}

module.exports = { parseColor, blend, relativeLuminance, contrastRatio, meetsAA, NAMED };
