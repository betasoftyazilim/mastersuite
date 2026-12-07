/**
 * Web tools: web_fetch (HTTP request + HTML-to-text conversion). Uses the built-in fetch (Node 18+).
 * Bodies are streamed and cut at 5 MB, redirects are followed by hand (max 5, every hop re-checked), cloud-metadata and
 * link-local hosts are refused (MASTER_SUITE_ALLOW_LINK_LOCAL=1 lifts that), loopback/private hosts stay allowed on purpose.
 */

'use strict';

const { text, fail, image, truncate } = require('./common');

const MAX_BYTES = 5 * 1024 * 1024;
const MAX_REDIRECTS = 5;

const ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©', reg: '®', trade: '™', euro: '€', times: '×', deg: '°',
  mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', laquo: '«', raquo: '»', middot: '·', bull: '•',
  ccedil: 'ç', Ccedil: 'Ç', ouml: 'ö', Ouml: 'Ö', uuml: 'ü', Uuml: 'Ü', gbreve: 'ğ', Gbreve: 'Ğ', scedil: 'ş', Scedil: 'Ş', imath: 'ı', Idot: 'İ'
};

function decodeEntities(s) {
  return s
    .replace(/&#(\d+);/g, (m, n) => { try { return String.fromCodePoint(Number(n)); } catch { return m; } })
    .replace(/&#x([0-9a-f]+);/gi, (m, n) => { try { return String.fromCodePoint(parseInt(n, 16)); } catch { return m; } })
    .replace(/&([a-zA-Z]+);/g, (m, n) => (Object.prototype.hasOwnProperty.call(ENTITIES, n) ? ENTITIES[n] : m));
}

function htmlToText(html, baseUrl) {
  const title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1];
  let s = html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|noscript|svg|template|head)\b[\s\S]*?<\/\1>/gi, '')
    .replace(/<a\b[^>]*?href\s*=\s*["']([^"'#][^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi, (m, href, inner) => {
      const label = inner.replace(/<[^>]+>/g, '').trim();
      let abs = href;
      try { abs = new URL(href, baseUrl).href; } catch { /* keep as is */ }
      return label ? `${label} (${abs})` : '';
    })
    .replace(/<h([1-6])\b[^>]*>/gi, (m, n) => `\n\n${'#'.repeat(Number(n))} `)
    .replace(/<\/h[1-6]>/gi, '\n')
    .replace(/<li\b[^>]*>/gi, '\n- ')
    .replace(/<(br|hr)\b[^>]*>/gi, '\n')
    .replace(/<\/(p|div|section|article|header|footer|main|nav|aside|ul|ol|table|tr|form|blockquote|pre)>/gi, '\n')
    .replace(/<\/t[dh]>/gi, ' | ')
    .replace(/<[^>]+>/g, '');
  s = decodeEntities(s)
    .replace(/[ \t\f\v]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return (title ? `Başlık: ${decodeEntities(title).trim()}\n\n` : '') + s;
}

/** Charset: Content-Type header, then BOM, then <meta charset> / http-equiv / <?xml encoding?> of an HTML/XML page, else UTF-8. */
function sniffCharset(type, buf) {
  const m = /charset\s*=\s*["']?([\w.:-]+)/i.exec(type);
  if (m) return m[1];
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return 'utf-8';
  if (buf[0] === 0xff && buf[1] === 0xfe) return 'utf-16le';
  if (buf[0] === 0xfe && buf[1] === 0xff) return 'utf-16be';
  if (/html|xml/i.test(type)) {
    const head = buf.subarray(0, 2048).toString('latin1');
    const meta = /<meta[^>]+charset\s*=\s*["']?\s*([\w.:-]+)/i.exec(head) || /<\?xml[^>]+encoding\s*=\s*["']([\w.:-]+)/i.exec(head);
    if (meta) return meta[1];
  }
  return 'utf-8';
}

function decodeBody(buf, type) {
  const charset = sniffCharset(type, buf);
  try { return new TextDecoder(charset).decode(buf); } catch { return buf.toString('utf8'); }
}

/** Why a URL must not be fetched (cloud metadata / link-local), or null. */
function blockedHost(u) {
  if (process.env.MASTER_SUITE_ALLOW_LINK_LOCAL === '1') return null;
  const h = u.hostname.toLowerCase();
  if (/^169\.254\.\d{1,3}\.\d{1,3}$/.test(h)) return 'link-local 169.254.0.0/16 (bulut metadata)';
  if (/^\[(fd00:ec2::254|::ffff:a9fe:[0-9a-f]{1,4}|fe[89ab][0-9a-f]:[0-9a-f:]*)\]$/.test(h)) return 'link-local/metadata IPv6';
  if (h === 'metadata.google.internal' || h === 'metadata') return 'bulut metadata ana bilgisayarı';
  return null;
}

/** Reads at most `max` bytes of the body (the stream is cancelled beyond that, so huge responses never fill memory). */
async function readBody(res, max) {
  if (!res.body) return { buf: Buffer.alloc(0), truncated: false };
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  let truncated = false;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
    size += value.byteLength;
    if (size > max) { truncated = true; try { await reader.cancel(); } catch { /* closed */ } break; }
  }
  const buf = Buffer.concat(chunks);
  return { buf: truncated ? buf.subarray(0, max) : buf, truncated };
}

/** fetch with manual redirects (<= 5): every hop is protocol- and host-checked, credentials are dropped on cross-origin hops. */
async function request(startUrl, method, headers, body, signal) {
  let url = startUrl;
  let verb = method;
  let payload = body;
  let hdrs = { ...headers };
  for (let hop = 0; ; hop++) {
    const why = blockedHost(url);
    if (why) throw Object.assign(new Error(`Engellendi: ${why}. İzin için MASTER_SUITE_ALLOW_LINK_LOCAL=1.`), { blocked: true });
    const res = await fetch(url, { method: verb, headers: hdrs, body: verb === 'GET' || verb === 'HEAD' ? undefined : payload, signal, redirect: 'manual' });
    const loc = res.status >= 300 && res.status < 400 ? res.headers.get('location') : null;
    if (!loc) return { res, url };
    if (hop >= MAX_REDIRECTS) throw Object.assign(new Error(`Çok fazla yönlendirme (${MAX_REDIRECTS}): ${url.href}`), { blocked: true });
    const next = new URL(loc, url);
    if (next.protocol !== 'http:' && next.protocol !== 'https:') throw Object.assign(new Error(`Yönlendirme desteklenmeyen şemaya: ${next.protocol}`), { blocked: true });
    try { if (res.body) await res.body.cancel(); } catch { /* ignore */ }
    if (res.status === 303 || ((res.status === 301 || res.status === 302) && verb === 'POST')) {
      verb = verb === 'HEAD' ? 'HEAD' : 'GET';
      payload = undefined;
      delete hdrs['content-type'];
      delete hdrs['content-length'];
    }
    if (next.origin !== url.origin) { delete hdrs.authorization; delete hdrs.cookie; delete hdrs['proxy-authorization']; }
    url = next;
  }
}

const tools = [
  {
    name: 'web_fetch',
    description: 'HTTP request (GET default). HTML becomes text; raw:true keeps the body.',
    annotations: { openWorldHint: true },
    inputSchema: {
      type: 'object',
      properties: {
        url: { type: 'string', description: 'http(s) URL' },
        method: { type: 'string', description: 'HTTP method (default GET)' },
        headers: { type: 'object', description: 'Extra request headers', additionalProperties: { type: 'string' } },
        body: { type: 'string', description: 'Request body (POST/PUT/PATCH)' },
        raw: { type: 'boolean', description: 'Unconverted body (default false)' },
        max_chars: { type: 'number', description: 'Max characters returned (default 8000)' },
        timeout_ms: { type: 'number', description: 'Timeout, default 30000' }
      },
      required: ['url']
    },
    async handler({ url, method = 'GET', headers, body, raw = false, max_chars: maxChars = 8000, timeout_ms: timeoutMs = 30000 }, signal) {
      let u;
      try { u = new URL(url); } catch { return fail(`Geçersiz URL: ${url}`); }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return fail('Yalnızca http/https desteklenir.');
      const verb = String(method).toUpperCase();
      if (!/^[A-Z]{3,10}$/.test(verb)) return fail(`Geçersiz HTTP yöntemi: ${method}`);
      const lowered = {};
      for (const [k, v] of Object.entries(headers || {})) lowered[String(k).toLowerCase()] = String(v);
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), Math.min(120000, Math.max(1000, Number(timeoutMs) || 30000)));
      const onAbort = () => ctrl.abort();
      if (signal) { if (signal.aborted) ctrl.abort(); else signal.addEventListener('abort', onAbort, { once: true }); }
      try {
        const { res, url: finalUrl } = await request(u, verb, { 'user-agent': 'master-suite-mcp/2.1 (+local)', 'accept-language': 'tr,en;q=0.8', ...lowered }, body, ctrl.signal);
        const type = res.headers.get('content-type') || '';
        const status = `HTTP ${res.status} ${res.statusText} — ${finalUrl.href}\n${type || 'content-type yok'}`;
        if (/^(audio|video)\/|application\/(octet-stream|zip|pdf)/i.test(type)) {
          try { if (res.body) await res.body.cancel(); } catch { /* ignore */ }
          return text(`${status} — ${res.headers.get('content-length') || '?'} bayt\n(ikili içerik gösterilmedi)`);
        }
        const { buf, truncated } = await readBody(res, MAX_BYTES);
        const head = `${status} — ${truncated ? `>${MAX_BYTES} bayt (5 MB'ta kesildi)` : `${buf.length} bayt`}\n`;
        if (/^image\/(png|jpe?g|gif|webp)/i.test(type)) {
          if (truncated) return fail(head + 'Görsel 5 MB sınırını aşıyor.');
          return { content: [{ type: 'text', text: head }, image(buf, type.split(';')[0].trim())] };
        }
        const decoded = decodeBody(buf, type);
        const converted = !raw && /html/i.test(type) ? htmlToText(decoded, finalUrl.href) : decoded;
        const result = text(head + '\n' + truncate(converted, Math.max(500, maxChars)));
        if (!res.ok) result.isError = true;
        return result;
      } catch (err) {
        if (err.blocked) return fail(err.message);
        return fail(err.name === 'AbortError' ? `Zaman aşımı veya iptal: ${u.href}` : `İstek başarısız: ${err.cause ? err.cause.message || err.cause : err.message}`);
      } finally {
        clearTimeout(timer);
        if (signal) signal.removeEventListener('abort', onAbort);
      }
    }
  }
];

module.exports = { tools, sniffCharset, htmlToText, blockedHost };
