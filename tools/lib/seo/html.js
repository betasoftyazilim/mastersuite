'use strict';

/**
 * Small, dependency-free HTML/text helpers shared by the SEO check modules.
 *
 * rx / first / stripTags / attr / extractJsonLd / flattenNodes moved here from the old
 * tools/lib/seo_lib.js. Differences from the originals (all accuracy/safety fixes):
 *  - every quantifier is bounded, so a missing closing tag can no longer cause quadratic scans
 *  - attr() no longer matches "data-alt=" when asked for "alt"
 *  - extractJsonLd() is backed by the linear tokenizer in doc.js (attribute order is irrelevant)
 * The checks themselves use ctx.doc (doc.js); these helpers exist for callers that only hold a string.
 */

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '\u00a9', reg: '\u00ae',
  hellip: '\u2026', mdash: '\u2014', ndash: '\u2013', laquo: '\u00ab', raquo: '\u00bb', trade: '\u2122',
  euro: '\u20ac', lsquo: '\u2018', rsquo: '\u2019', ldquo: '\u201c', rdquo: '\u201d',
  ccedil: 'ç', Ccedil: 'Ç', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', scedil: 'ş', Scedil: 'Ş'
};

/** Decodes the common named + numeric character references. Unknown references are kept as-is. */
function decodeEntities(s) {
  if (!s || s.indexOf('&') === -1) return s || '';
  return s.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z][a-z0-9]{1,9});/gi, (m, e) => {
    if (e[0] === '#') {
      const cp = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      if (!(cp > 0 && cp <= 0x10ffff)) return m;
      try { return String.fromCodePoint(cp); } catch { return m; }
    }
    return Object.prototype.hasOwnProperty.call(NAMED, e) ? NAMED[e] : m;
  });
}

function collapse(s) { return String(s == null ? '' : s).replace(/\s+/g, ' ').trim(); }

function stripTags(s) {
  return collapse(decodeEntities(String(s || '').replace(/<[^<>]{0,4000}>/g, ' ')));
}

function first(re, s) {
  const m = String(s || '').match(re);
  return m && m[1] != null ? m[1].trim() : null;
}

/** Value of attribute `name` inside a single tag string, or null. */
function attr(tag, name) {
  const re = new RegExp('(?:^|[\\s"\'/])' + name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*=\\s*(?:"([^"]*)"|\'([^\']*)\'|([^\\s>]+))', 'i');
  const m = String(tag || '').match(re);
  if (!m) return null;
  return decodeEntities(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
}

// Bounded legacy patterns (kept for callers that still want a quick regex).
const rx = {
  title: /<title[^>]*>([^<]{0,2000})<\/title>/i,
  htmlLang: /<html[^>]{0,2000}\blang=["']([^"']+)["']/i,
  metaName: (n) => new RegExp('<meta[^>]{0,2000}name=["\']' + n + '["\'][^>]{0,2000}content=["\']([^"\']*)["\']', 'i'),
  metaProp: (p) => new RegExp('<meta[^>]{0,2000}property=["\']' + p + '["\'][^>]{0,2000}content=["\']([^"\']*)["\']', 'i'),
  linkRel: (r) => new RegExp('<link[^>]{0,2000}rel=["\']' + r + '["\'][^>]{0,2000}href=["\']([^"\']*)["\']', 'i'),
  headings: /<(h[1-6])[^>]{0,500}>([\s\S]{0,5000}?)<\/\1>/gi,
  imgTag: /<img\b[^>]{0,3000}>/gi,
  scriptSrc: /<script\b[^>]{0,2000}\bsrc=["']([^"']+)["'][^>]{0,2000}>/gi,
  aHref: /<a\b[^>]{0,2000}\bhref=["']([^"']+)["'][^>]{0,2000}>([\s\S]{0,5000}?)<\/a>/gi,
  jsonLd: /<script[^>]{0,500}type=["']application\/ld\+json["'][^>]{0,500}>([\s\S]{0,4000000}?)<\/script>/gi
};

/** Parses raw JSON-LD strings -> [{ ok, raw, data, error, start, index }]. */
function parseLdBlocks(blocks) {
  return blocks.map((b, index) => {
    const raw = b.raw.trim();
    try { return { ok: true, raw, data: JSON.parse(raw), start: b.start, index, dynamic: Boolean(b.dynamic) }; }
    catch (e) { return { ok: false, raw, error: e.message, start: b.start, index, dynamic: Boolean(b.dynamic) }; }
  });
}

/** Every JSON-LD block of an HTML string (or of an already parsed doc), parsed. */
function extractJsonLd(htmlOrDoc) {
  const doc = typeof htmlOrDoc === 'string' ? require('./doc').parseDoc(htmlOrDoc) : htmlOrDoc;
  return parseLdBlocks(doc.ldBlocks);
}

/** Flattens @graph containers and top-level arrays into one list of nodes. */
function flattenNodes(parsedBlocks) {
  const nodes = [];
  const add = (d, depth) => {
    if (!d || typeof d !== 'object' || depth > 4) return;
    if (Array.isArray(d)) { d.forEach((x) => add(x, depth + 1)); return; }
    if (Array.isArray(d['@graph'])) {
      const { '@graph': g, ...rest } = d;
      if (rest['@type']) nodes.push(rest);
      g.forEach((x) => add(x, depth + 1));
      return;
    }
    nodes.push(d);
  };
  for (const b of parsedBlocks) if (b.ok) add(b.data, 0);
  return nodes;
}

function trunc(s, n) {
  s = String(s == null ? '' : s);
  return s.length > n ? s.slice(0, Math.max(0, n - 1)) + '…' : s;
}

/** "a, b, c (+2)" */
function list(arr, max = 3, fmt = String) {
  const shown = arr.slice(0, max).map(fmt).join(', ');
  return arr.length > max ? `${shown} (+${arr.length - max})` : shown;
}

/** origin + path, lowercase host, no default port, no hash, no trailing slash (query optional). */
function normalizeUrl(u, keepQuery = false) {
  try {
    const x = new URL(u);
    let p = x.pathname.replace(/\/+$/, '') || '/';
    return x.protocol + '//' + x.host.toLowerCase() + p + (keepQuery ? x.search : '');
  } catch { return String(u || ''); }
}

function sameUrl(a, b, keepQuery = false) { return normalizeUrl(a, keepQuery) === normalizeUrl(b, keepQuery); }

module.exports = {
  decodeEntities, collapse, stripTags, first, attr, rx, parseLdBlocks, extractJsonLd, flattenNodes,
  trunc, list, normalizeUrl, sameUrl
};
