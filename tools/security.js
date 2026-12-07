#!/usr/bin/env node
'use strict';

/**
 * security.js — ONE security audit (merges security_audit.js + security_headers_check.js; the static secret scan
 * now lives in tools/scan.js and is called in-process, no child processes).
 *
 *   node tools/security.js <file-or-dir>                       static scan: secrets, crypto, injection, deserialization
 *   node tools/security.js <https://site>                      live: security headers, cookie flags, TLS cert, HTTP->HTTPS
 *                                                              redirect, mixed content, secrets shipped in the page source
 *   node tools/security.js <path> --url=<https://site>         both
 *   options: --only=secrets,crypto,injection,deserialization,forbidden   --max-per-file=N --max-total=N --json --verbose
 *
 * Exit: 0 = no FAIL, 1 = at least one FAIL, 2 = usage error. An unreachable network is SKIPPED, never FAIL.
 * Severity rules (live): FAIL = missing HSTS on https, CORS wildcard+credentials, cookie that carries a session/auth
 * name without Secure/HttpOnly, SameSite=None without Secure, certificate expired/invalid, plain HTTP not redirecting
 * to HTTPS, secret in page source. WARN = every other missing hardening header / flag / leak. Exported check functions
 * take a report plus plain data so they can be reused (and unit-tested) without a network.
 */

const fs = require('fs');
const net = require('net');
const tls = require('tls');
const { URL } = require('url');
const { parseArgs, fetchUrl, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const scan = require('./scan');

const SECURITY_CATEGORIES = ['secrets', 'crypto', 'injection', 'deserialization'];
const CERT_ERR = /CERT|SELF_SIGNED|UNABLE_TO_(?:VERIFY|GET)|ALTNAME|ERR_TLS|SSL/i;
const SENSITIVE_COOKIE = /sess|sid|auth|token|jwt|login|remember|user|csrf|xsrf/i;
const JS_READABLE_COOKIE = /csrf|xsrf/i;

const isUrl = (s) => /^https?:\/\//i.test(s);
const isLocalHost = (h) => /^(?:localhost|127\.\d+\.\d+\.\d+|\[?::1\]?|.*\.localhost)$/i.test(h);
const lower = (h) => { const o = {}; for (const [k, v] of Object.entries(h || {})) o[k.toLowerCase()] = v; return o; };
const netCode = (e) => (e && (e.code || e.message)) || 'error';

/** Pure: response headers -> rows. ctx: { url, status } */
function checkHeaders(rep, headers, ctx = {}) {
  const h = lower(headers);
  const url = ctx.url || '';
  const isHttps = /^https:/i.test(url);
  const local = (() => { try { return isLocalHost(new URL(url).hostname); } catch { return false; } })();

  const csp = h['content-security-policy'];
  if (!csp) rep.warn('CSP', 'No Content-Security-Policy - strongest defense-in-depth header against XSS (start permissive if needed)');
  else {
    const issues = [];
    if (/'unsafe-eval'/.test(csp)) issues.push("'unsafe-eval'");
    if (/script-src[^;]*'unsafe-inline'/.test(csp) && !/script-src[^;]*(?:'nonce-|'sha(?:256|384|512)-)/.test(csp)) issues.push("script-src 'unsafe-inline' without nonce/hash");
    if (/(?:default|script)-src[^;]*(?:\s|^)\*(?:\s|;|$)/.test(csp)) issues.push('wildcard * source');
    if (issues.length) rep.warn('CSP', 'CSP present but weak: ' + issues.join(', '));
    else rep.pass('CSP', 'Content-Security-Policy present');
  }

  const hsts = h['strict-transport-security'];
  if (isHttps) {
    if (!hsts) rep.fail('HSTS', 'HTTPS site without Strict-Transport-Security - browsers still allow a downgrade to HTTP');
    else {
      const age = Number((/max-age=(\d+)/i.exec(hsts) || [])[1] || 0);
      if (age < 15552000) rep.warn('HSTS', `max-age=${age} is short (< 180 days): ${hsts}`);
      else rep.pass('HSTS', hsts);
    }
  } else if (local) rep.info('TRANSPORT', 'Local development host over plain HTTP - HSTS/HTTPS not applicable');
  else rep.warn('TRANSPORT', 'Served over plain HTTP - move to HTTPS first; HSTS is meaningless until then');

  if (String(h['x-content-type-options']).toLowerCase() === 'nosniff') rep.pass('X-CONTENT-TYPE-OPTIONS', 'nosniff');
  else rep.warn('X-CONTENT-TYPE-OPTIONS', 'Missing or not "nosniff" - browsers may MIME-sniff a response into an executable type');

  const xfo = h['x-frame-options'];
  const frameAncestors = csp && /frame-ancestors/i.test(csp);
  if (xfo || frameAncestors) rep.pass('CLICKJACKING', xfo ? 'X-Frame-Options: ' + xfo : 'CSP frame-ancestors present');
  else rep.warn('CLICKJACKING', 'No X-Frame-Options and no CSP frame-ancestors - the page can be framed by any site');

  const rp = h['referrer-policy'];
  if (!rp) rep.info('REFERRER-POLICY', 'Not set - full URLs (with query strings) may leak to third parties on outbound links');
  else if (/unsafe-url/i.test(rp)) rep.warn('REFERRER-POLICY', 'unsafe-url leaks full URLs cross-origin: ' + rp);
  else rep.pass('REFERRER-POLICY', rp);

  if (!h['permissions-policy']) rep.info('PERMISSIONS-POLICY', 'Not set - consider restricting camera/microphone/geolocation');

  for (const name of ['server', 'x-powered-by', 'x-aspnet-version']) {
    if (h[name] && /\d/.test(h[name])) rep.warn('INFO-DISCLOSURE', `"${name}: ${h[name]}" leaks version info (helps target known CVEs)`);
  }

  const acao = h['access-control-allow-origin'];
  if (acao === '*' && String(h['access-control-allow-credentials']).toLowerCase() === 'true') {
    rep.fail('CORS', 'Access-Control-Allow-Origin: * with Allow-Credentials: true - invalid and a sign of a broken CORS policy; list trusted origins');
  } else if (acao === '*') rep.info('CORS', 'Access-Control-Allow-Origin: * (no credentials) - fine only for a fully public API');

  checkCookies(rep, h['set-cookie'], { isHttps });
}

/** Pure: Set-Cookie header (string | string[]) -> rows. ctx: { isHttps } */
function checkCookies(rep, setCookie, ctx = {}) {
  if (!setCookie || (Array.isArray(setCookie) && !setCookie.length)) {
    rep.info('COOKIE-FLAGS', 'No Set-Cookie on this response (cookies may be set after login)');
    return;
  }
  for (const c of Array.isArray(setCookie) ? setCookie : [setCookie]) {
    const name = c.split('=')[0].trim();
    const sensitive = SENSITIVE_COOKIE.test(name);
    const missing = [];
    let definite = false;
    if (ctx.isHttps && !/;\s*secure\b/i.test(c)) { missing.push('Secure'); if (sensitive) definite = true; }
    if (!/;\s*httponly\b/i.test(c)) { missing.push('HttpOnly'); if (sensitive && !JS_READABLE_COOKIE.test(name)) definite = true; }
    const ss = /;\s*samesite\s*=\s*(\w+)/i.exec(c);
    if (!ss) missing.push('SameSite');
    if (ss && ss[1].toLowerCase() === 'none' && !/;\s*secure\b/i.test(c)) { missing.push('Secure(required by SameSite=None)'); definite = true; }
    if (!missing.length) rep.pass('COOKIE-FLAGS', `Cookie "${name}" has Secure/HttpOnly/SameSite`);
    else (definite ? rep.fail : rep.warn)('COOKIE-FLAGS', `Cookie "${name}" missing: ${missing.join(', ')}`);
  }
}

/** Pure: active mixed content (http:// script/css/iframe on an https page). */
function checkMixedContent(rep, body, url) {
  if (!/^https:/i.test(url)) return;
  const m = /<(?:script|link|iframe)\b[^>]*(?:src|href)\s*=\s*["']http:\/\/[^"']+/i.exec(body);
  if (m) rep.warn('MIXED-CONTENT', 'Active resource loaded over http:// on an https page: ' + m[0].replace(/\s+/g, ' ').slice(0, 100));
}

/** Pure: hardcoded secrets/tokens shipped in the delivered page source (client-side exposure). */
function checkClientSecrets(rep, body, url) {
  const found = scan.scanText(url, body, { lang: 'html', only: ['secrets'] });
  const { shown, notes } = scan.capFindings(found, { perRule: 10 });
  for (const f of shown) rep[f.severity === 'FAIL' ? 'fail' : f.severity === 'WARN' ? 'warn' : 'info'](f.id, scan.formatFinding(f));
  for (const n of notes) rep[n.severity === 'FAIL' ? 'fail' : 'warn'](n.id, n.msg);
  if (!found.length) rep.pass('CLIENT-SECRETS', 'No secrets/tokens in the delivered page source');
}

/** http:// variant of an https URL must answer with a redirect to https. */
async function checkHttpsRedirect(rep, u) {
  if (isLocalHost(u.hostname)) return;
  const httpUrl = 'http://' + u.hostname + (u.pathname || '/') + (u.search || '');
  try {
    // third argument = redirect budget already used: fetchUrl returns the first response instead of following it
    const r = await fetchUrl(httpUrl, { timeout: 8000, maxBytes: 65536 }, 6);
    const loc = r.headers.location;
    if (r.status >= 300 && r.status < 400 && loc) {
      const next = new URL(loc, httpUrl);
      if (next.protocol === 'https:') {
        if (r.status === 301 || r.status === 308) rep.pass('HTTPS-REDIRECT', `http -> ${r.status} ${next.href}`);
        else rep.warn('HTTPS-REDIRECT', `http -> ${r.status} (temporary) ${next.href}; use a permanent 301/308 so HSTS/preload can rely on it`);
      } else rep.warn('HTTPS-REDIRECT', `http redirects to another http URL (${next.href}); first hop should go straight to https`);
    } else rep.fail('HTTPS-REDIRECT', `http://${u.hostname} answers ${r.status} over plain HTTP without redirecting to HTTPS`);
  } catch (e) {
    if (/ECONNREFUSED|ECONNRESET|EHOSTUNREACH|ETIMEDOUT|timeout/i.test(netCode(e)) || /timeout/i.test(String(e.message))) rep.info('HTTPS-REDIRECT', `Port 80 not reachable (${netCode(e)}) - no plaintext endpoint to redirect`);
    else rep.skipped('HTTPS-REDIRECT', `Could not test http variant: ${netCode(e)}`);
  }
}

/** Certificate validity / expiry / protocol via a direct TLS handshake (no HTTP). Resolves true when the cert is rejected. */
function checkTlsCertificate(rep, u) {
  return new Promise((resolve) => {
    if (isLocalHost(u.hostname)) { rep.info('TLS-CERT', 'Local host - certificate check skipped'); return resolve(false); }
    let done = false, bad = false;
    const finish = () => { if (!done) { done = true; resolve(bad); } };
    const sock = tls.connect({
      host: u.hostname, port: Number(u.port) || 443, servername: net.isIP(u.hostname) ? undefined : u.hostname,
      rejectUnauthorized: false, timeout: 10000      // scan:ignore=CRYPTO-TLS-VERIFY-OFF (inspection only: the verdict is read from authorized/authorizationError)
    }, () => {
      const cert = sock.getPeerCertificate();
      const proto = sock.getProtocol();
      const authorized = sock.authorized, err = sock.authorizationError;
      sock.end();
      if (!authorized) { bad = true; rep.fail('TLS-CERT', `Certificate not trusted: ${err}`); }
      else {
        const days = Math.floor((Date.parse(cert.valid_to) - Date.now()) / 86400000);
        const who = (cert.issuer && (cert.issuer.O || cert.issuer.CN)) || 'unknown issuer';
        if (days < 0) { bad = true; rep.fail('TLS-CERT', `Certificate expired ${-days} day(s) ago (${who})`); }
        else if (days < 14) rep.warn('TLS-CERT', `Certificate expires in ${days} day(s) (${who})`);
        else rep.pass('TLS-CERT', `Valid for ${days} more day(s) (${who}), ${proto}`);
      }
      finish();
    });
    sock.on('error', (e) => { rep.skipped('TLS-CERT', `TLS handshake not possible: ${netCode(e)}`); finish(); });
    sock.on('timeout', () => { sock.destroy(); rep.skipped('TLS-CERT', 'TLS handshake timed out'); finish(); });
  });
}

/** Live audit of one URL. Network failures become SKIPPED; certificate problems are FAIL. */
async function liveAudit(rep, target, opts = {}) {
  let u;
  try { u = new URL(target); } catch { rep.fail('URL', 'Invalid URL: ' + target); return; }
  if (u.protocol === 'https:' && await checkTlsCertificate(rep, u)) {
    rep.skipped('LIVE', `${u.host}: header checks not run - the certificate is rejected, so the client cannot complete a verified request`);
    return;
  }
  let res;
  try {
    res = await (opts.fetch || fetchUrl)(target, { timeout: 15000 });
  } catch (e) {
    if (CERT_ERR.test(netCode(e))) rep.fail('TLS-CERT', `${u.host}: certificate rejected (${netCode(e)})`);
    else rep.skipped('LIVE', `${u.host} not reachable (${netCode(e)}) - live header checks skipped`);
    return;
  }
  rep.info('LIVE', `${res.url} -> HTTP ${res.status}`);
  checkHeaders(rep, res.headers, { url: res.url, status: res.status });
  if (u.protocol === 'https:') await checkHttpsRedirect(rep, u);
  checkMixedContent(rep, res.body || '', res.url);
  checkClientSecrets(rep, res.body || '', res.url);
}

/**
 * Static scan of paths via scan.js (in-process). Default categories: secrets, crypto, injection, deserialization
 * (the security slice; `forbidden` style patterns are opt-in with only:['forbidden',...]).
 * opts: { only, quick, includeGenerated, includeTests, perRule, total }
 */
function staticAudit(rep, targets, opts = {}) {
  const only = opts.only && opts.only.length ? opts.only : SECURITY_CATEGORIES;
  const scanOpts = Object.assign({}, opts, { only });
  const result = scan.scanPaths(targets, scanOpts);
  scan.addToReport(rep, result, { only: scan.effectiveOnly(scanOpts), perRule: opts.perRule, total: opts.total });
  return result;
}

/**
 * Library entry point: security(targets, opts) -> Promise<report>. targets = paths and/or http(s) URLs.
 * opts: same as staticAudit + { title }. Network failures become SKIPPED rows, never FAIL.
 */
async function security(targets, opts = {}) {
  const list = Array.isArray(targets) ? targets : [targets];
  const urls = list.filter(isUrl), paths = list.filter((t) => !isUrl(t));
  const rep = makeReport(opts.title || 'SECURITY — ' + list.join(', '));
  if (paths.length) staticAudit(rep, paths, opts);
  for (const u of urls) await liveAudit(rep, u, opts);
  return rep;
}

const USAGE = 'Usage: node tools/security.js <file-or-dir|https://url> [more paths] [--url=https://...] [--only=secrets,crypto,injection,deserialization,forbidden] [--quick] [--include-generated] [--include-tests] [--max-per-rule=10] [--max-total=100] [--json] [--verbose]';

async function run(argv = process.argv.slice(2)) {
  const args = parseArgs(scan.argvWithValues(argv));
  if (args.help || args.h) { console.log(USAGE); return 0; }
  const urls = [], paths = [];
  for (const a of args._) (isUrl(a) ? urls : paths).push(a);
  if (typeof args.url === 'string') urls.push(args.url);
  const po = scan.parseOnly(args.only);
  if ((!urls.length && !paths.length) || po.error || args.url === true) { console.error((po.error ? 'ERROR: ' + po.error + '\n' : '') + USAGE); return 2; }
  const bad = paths.filter((p) => !fs.existsSync(p));
  if (bad.length) { console.error('ERROR: path not found: ' + bad.join(', ')); return 2; }
  for (const u of urls) { try { new URL(u); } catch { console.error('ERROR: invalid URL: ' + u); return 2; } }

  const rep = await security([...paths, ...urls], Object.assign({ only: po.only }, scan.optsFromArgs(args)));
  return emit(rep, args);
}

module.exports = { SECURITY_CATEGORIES, security, checkHeaders, checkCookies, checkMixedContent, checkClientSecrets, checkHttpsRedirect, checkTlsCertificate, liveAudit, staticAudit, run };

if (require.main === module) run().then((code) => { process.exitCode = code; }, (e) => { console.error('ERROR:', e.message); process.exitCode = 2; });
