'use strict';

/**
 * Thin helpers over the ONE shared HTTP client (tools/lib/common.js fetchUrl):
 *  - an overall deadline on top of fetchUrl's idle-socket timeout (a trickling server cannot hang the audit)
 *  - HEAD-then-GET status probing
 *  - status classification (a bot wall is not a broken link)
 *  - a tiny bounded-concurrency map
 *  - getBuffer(): raw response bytes (charset decoding, gzip sitemaps) through the built-in fetch(), because
 *    common.fetchUrl only returns the body as a UTF-8 string (see sharedLibRequests: expose `buffer` there).
 * No second HTTP client lives here for text; everything else goes through common.fetchUrl.
 */

const { fetchUrl } = require('../common');

const UA = 'master-suite-tools/3.0 (+audit)';

function deadline(promise, ms, label) {
  let timer;
  const t = new Promise((_, reject) => { timer = setTimeout(() => reject(new Error(label || 'timeout')), ms); });
  return Promise.race([promise, t]).finally(() => clearTimeout(timer));
}

/** GET (or opts.method) with a hard deadline. Rejects on network errors / timeout. */
function get(url, opts = {}) {
  const timeout = opts.timeout || 15000;
  return deadline(fetchUrl(url, Object.assign({ timeout, maxBytes: 5 * 1024 * 1024 }, opts)), timeout + 5000, 'timeout');
}

/**
 * Raw bytes of a response. Resolves { status, headers (lower-case keys), buffer, url, truncated }.
 * fetch() undoes Content-Encoding itself; a *.gz file served as a plain download arrives still compressed.
 * opts: { method, timeout, maxBytes, headers, headersOnly } — headersOnly stops after the response head.
 */
async function getBuffer(url, opts = {}) {
  const timeout = opts.timeout || 15000;
  const maxBytes = opts.maxBytes || 5 * 1024 * 1024;
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), timeout);
  try {
    const res = await fetch(url, {
      method: opts.method || 'GET',
      redirect: 'follow',
      signal: ac.signal,
      headers: Object.assign({ 'User-Agent': UA, Accept: '*/*' }, opts.headers || {})
    });
    const headers = {};
    res.headers.forEach((v, k) => { headers[k] = v; });
    const out = { status: res.status, headers, buffer: Buffer.alloc(0), url: res.url || url, truncated: false };
    if (opts.headersOnly || !res.body || opts.method === 'HEAD') {
      if (res.body) { try { await res.body.cancel(); } catch { /* already closed */ } }
      return out;
    }
    const chunks = [];
    let size = 0;
    for await (const c of res.body) {
      size += c.length;
      if (size > maxBytes) { out.truncated = true; break; }
      chunks.push(c);
    }
    out.buffer = Buffer.concat(chunks);
    return out;
  } catch (e) {
    const code = e && e.cause && (e.cause.code || e.cause.message);
    throw new Error(e && e.name === 'AbortError' ? 'timeout' : String(code || (e && e.message) || e));
  } finally { clearTimeout(timer); }
}

/**
 * Status probe: HEAD first, GET when HEAD fails or is refused (many servers answer HEAD with 403/404/405).
 * Resolves { status, url, error } — never rejects. status 0 = network error.
 */
async function probe(url, opts = {}) {
  try {
    const r = await get(url, Object.assign({}, opts, { method: 'HEAD', timeout: opts.timeout || 8000 }));
    if (r.status < 400) return { status: r.status, url: r.url, headers: r.headers };
  } catch { /* fall through to GET */ }
  try {
    const r = await get(url, Object.assign({}, opts, { method: 'GET', timeout: opts.timeout || 8000, maxBytes: 256 * 1024 }));
    return { status: r.status, url: r.url, headers: r.headers };
  } catch (e) {
    return { status: 0, url, error: e.message };
  }
}

/**
 * How a probe result must be reported:
 *  'ok' (<400) | 'broken' (404, 410 and other client errors) | 'restricted' (401/403/429/999, 503 with Retry-After:
 *  bot walls and rate limits — the page may be fine) | 'server' (other 5xx) | 'error' (network failure, status 0).
 */
function classify(status, headers) {
  if (!status) return 'error';
  if (status < 400) return 'ok';
  if (status === 401 || status === 403 || status === 429 || status === 999) return 'restricted';
  if (status === 503 && headers && headers['retry-after']) return 'restricted';
  if (status >= 500) return 'server';
  return 'broken';
}

/** probe() that asks a second time when the first answer is a plain 5xx (transient errors are common). */
async function probeRetry(url, opts = {}) {
  let r = await probe(url, opts);
  if (classify(r.status, r.headers) === 'server') {
    await new Promise((resolve) => setTimeout(resolve, 400));
    r = await probe(url, opts);
  }
  return r;
}

/** True for loopback / dev hosts where HTTPS is not expected. */
function isDevHost(hostname) {
  return /^(localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|.*\.(localhost|test|local))$/i.test(hostname || '');
}

/** Loopback, private-range, link-local and single-label hosts: a public service (PageSpeed) cannot reach them. */
function isPrivateHost(hostname) {
  const h = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!h) return true;
  if (isDevHost(h) || (h.indexOf('.') === -1 && h.indexOf(':') === -1)) return true;
  const m = /^(\d+)\.(\d+)\.\d+\.\d+$/.exec(h);
  if (m) {
    const a = Number(m[1]); const b = Number(m[2]);
    return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
  }
  return h === '::1' || /^f[cd][0-9a-f]{2}:/.test(h) || /^fe[89ab][0-9a-f]:/.test(h);
}

/**
 * Runs fn over items with at most `limit` in flight; keeps result order.
 * Items that would START after `stopAt` (epoch ms) are skipped and left undefined — an overall time budget,
 * so a site whose links all hang cannot stall the audit.
 */
async function pmap(items, limit, fn, stopAt) {
  const out = new Array(items.length);
  let next = 0;
  const worker = async () => {
    while (next < items.length) {
      if (stopAt && Date.now() > stopAt) return;
      const i = next++;
      out[i] = await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

module.exports = { deadline, get, getBuffer, probe, probeRetry, classify, pmap, isDevHost, isPrivateHost };
