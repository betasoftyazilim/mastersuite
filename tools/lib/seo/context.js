'use strict';

/**
 * Builds the context object every SEO check module receives:
 *   { kind:'url'|'file', isUrl, target, args, html, bytes, status, headers, finalUrl, requestedUrl,
 *     url, origin, filePath, siteRoot, bom, sourceCharset, out,
 *     doc (lazy parsed document), jsonld (lazy parsed blocks), nodes (lazy flattened @graph), isFragment (lazy),
 *     isTemplate (lazy: PHP/Twig/Blade/... source whose head or body may come from an include) }
 * `out` is scratch space a module can use to hand data to the directory scanner / other modules
 * (e.g. resolved link targets, crawled internal links, sitemap URLs).
 * `sourceCharset` is the WHATWG label the bytes were decoded with (BOM > HTTP header > <meta> in the first 1024 bytes > utf-8).
 */

const fs = require('fs');
const path = require('path');
const { loadHtml } = require('../common');
const net = require('./net');
const { parseDoc } = require('./doc');
const { parseLdBlocks, flattenNodes } = require('./html');

const TEMPLATE_EXT = /\.(php[0-9]?|phtml|twig|blade\.php|tpl|njk|ejs|hbs|handlebars|liquid|erb|jsp|cshtml|razor)$/i;

function lazy(obj, key, fn) {
  Object.defineProperty(obj, key, {
    configurable: true,
    enumerable: true,
    get() {
      const value = fn();
      Object.defineProperty(obj, key, { value, enumerable: true, configurable: true });
      return value;
    }
  });
}

function finish(base, args) {
  const ctx = Object.assign({ args: args || {}, out: {}, siteRoot: null, bom: false, sourceCharset: 'utf-8' }, base);
  ctx.bytes = ctx.rawBytes || (Buffer.byteLength(ctx.html, 'utf8') + (ctx.bom ? 3 : 0));
  lazy(ctx, 'doc', () => parseDoc(ctx.html));
  lazy(ctx, 'jsonld', () => parseLdBlocks(ctx.doc.ldBlocks));
  lazy(ctx, 'nodes', () => flattenNodes(ctx.jsonld));
  lazy(ctx, 'isTemplate', () => ctx.doc.phpBlocks > 0 || Boolean(ctx.filePath && TEMPLATE_EXT.test(ctx.filePath)));
  // A head-only partial (no <html>, no <body>, hardly any text) or a markup snippet is not a page of its own.
  lazy(ctx, 'isFragment', () => {
    const d = ctx.doc;
    if (d.htmlAt >= 0 || d.doctype) return false;
    if (d.headAt < 0 && d.titles.length === 0) return true;
    return d.bodyAt < 0 && d.words < 20 && d.headings.length === 0;
  });
  lazy(ctx, 'lang', () => {
    const a = ctx.doc.htmlAttrs;
    return a && a.lang ? String(a.lang).trim() : '';
  });
  return ctx;
}

/** charset=... of a Content-Type header value, or ''. */
function headerCharset(contentType) {
  const m = /charset\s*=\s*"?([A-Za-z0-9_.:-]+)/i.exec(String(contentType || ''));
  return m ? m[1] : '';
}

/** Charset label declared by <meta charset> / <meta http-equiv=Content-Type> within the first 1024 bytes, or ''. */
function metaCharset(buf) {
  const head = buf.subarray(0, 1024).toString('latin1');
  const m = /<meta\s[^>]*?charset\s*=\s*["']?\s*([A-Za-z0-9_.:-]+)/i.exec(head);
  return m ? m[1] : '';
}

/** Normalised decoder for a label, or null when the label is unknown. */
function decoderFor(label) {
  if (!label) return null;
  try { return new TextDecoder(label); } catch { return null; }
}

/**
 * Raw bytes -> { text, charset, bom (UTF-8 BOM), source: 'bom'|'header'|'meta'|'default' }.
 * Precedence follows the HTML standard's encoding sniffing: BOM, then the HTTP charset, then the <meta> prescan,
 * then UTF-8. A <meta> that names UTF-16 means UTF-8 (the document is ASCII-compatible by definition).
 */
function decodeHtml(buf, httpCharset) {
  if (buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) {
    return { text: new TextDecoder('utf-8', { ignoreBOM: true }).decode(buf.subarray(3)), charset: 'utf-8', bom: true, source: 'bom' };
  }
  if (buf.length >= 2 && buf[0] === 0xff && buf[1] === 0xfe) {
    return { text: new TextDecoder('utf-16le', { ignoreBOM: true }).decode(buf.subarray(2)), charset: 'utf-16le', bom: false, source: 'bom' };
  }
  if (buf.length >= 2 && buf[0] === 0xfe && buf[1] === 0xff) {
    return { text: new TextDecoder('utf-16be', { ignoreBOM: true }).decode(buf.subarray(2)), charset: 'utf-16be', bom: false, source: 'bom' };
  }
  let source = 'default';
  let dec = decoderFor(httpCharset);
  if (dec) source = 'header';
  else {
    dec = decoderFor(metaCharset(buf));
    if (dec) source = 'meta';
  }
  if (dec && /^utf-16/.test(dec.encoding) && source === 'meta') dec = null;
  if (!dec) { dec = new TextDecoder('utf-8'); source = 'default'; }
  return { text: dec.decode(buf), charset: dec.encoding, bom: false, source };
}

/** Local file -> context (sync). Reads raw bytes so the BOM and the declared charset are honoured. */
function fileContext(filePath, args, siteRoot) {
  const abs = path.resolve(filePath);
  const buf = fs.readFileSync(abs);
  const d = decodeHtml(buf, '');
  return finish({
    kind: 'file', isUrl: false, target: abs, html: d.text, bom: d.bom, sourceCharset: d.charset, rawBytes: buf.length, status: 200, headers: {},
    finalUrl: 'file://' + abs, requestedUrl: null, filePath: abs, siteRoot: siteRoot || null
  }, args);
}

/** http(s) URL -> context (async). Network failures reject with a short Error. */
async function urlContext(target, args) {
  const t0 = Date.now();
  const r = await net.deadline(loadHtml(target), 25000, 'timeout (25 sn)');
  let html = r.html || '';
  let bom = html.charCodeAt(0) === 0xfeff;
  if (bom) html = html.slice(1);
  let sourceCharset = 'utf-8';
  let rawBytes = 0;
  // loadHtml() decodes the body as UTF-8. A page that declares another charset (windows-1254, iso-8859-9 ...) would be
  // garbled, so fetch the bytes once more and decode them properly (only when U+FFFD proves the UTF-8 reading broke).
  const declared = headerCharset((r.headers || {})['content-type']) || metaCharset(Buffer.from(html.slice(0, 2048), 'utf8'));
  const dec = decoderFor(declared);
  if (dec && dec.encoding !== 'utf-8' && html.indexOf(String.fromCharCode(0xfffd)) !== -1) {
    try {
      const raw = await net.getBuffer(r.finalUrl, { timeout: 20000, maxBytes: 5 * 1024 * 1024 });
      if (raw.status < 400) {
        const d = decodeHtml(raw.buffer, headerCharset(raw.headers['content-type']));
        html = d.text; bom = d.bom; sourceCharset = d.charset; rawBytes = raw.buffer.length;
      } else sourceCharset = dec.encoding;
    } catch { sourceCharset = dec.encoding; }
  }
  const url = new URL(r.finalUrl);
  const ctx = finish({
    kind: 'url', isUrl: true, target, html, bom, sourceCharset, rawBytes, status: r.status, headers: r.headers || {},
    finalUrl: r.finalUrl, requestedUrl: target, url, origin: url.origin, filePath: null
  }, args);
  ctx.fetchMs = Date.now() - t0;
  return ctx;
}

async function buildContext(target, args) {
  if (/^https?:\/\//i.test(target)) return urlContext(target, args);
  return fileContext(target, args, null);
}

module.exports = { buildContext, fileContext, urlContext, decodeHtml, headerCharset, metaCharset, TEMPLATE_EXT };
