'use strict';

/**
 * Module "psi" (--live) — REAL Core Web Vitals from the Google PageSpeed Insights API: Lighthouse category scores,
 * lab metrics and CrUX field data. Replaces seo_pagespeed_check.js (which used its own https client).
 *
 * Needs an API key (PSI_API_KEY env or --key=). Without a key, a non-public target, or when the API cannot be
 * reached the result is SKIPPED — never FAIL. Only the Lighthouse SEO category (crawlability / indexing audits)
 * can FAIL; performance, accessibility and best-practice scores are WARN at worst.
 */

const net = require('./net');
const { trunc } = require('./html');

const name = 'psi';
const scope = 'live';

const CATEGORIES = ['PERFORMANCE', 'SEO', 'ACCESSIBILITY', 'BEST_PRACTICES'];
const LAB = ['largest-contentful-paint', 'cumulative-layout-shift', 'total-blocking-time', 'first-contentful-paint', 'speed-index'];

async function run(ctx, rep) {
  if (!ctx.isUrl) { rep.skipped('seo.psi.scope', 'PageSpeed Insights yalnız herkese açık http(s) URL için çalışır'); return; }
  const args = ctx.args;
  let host = '';
  try { host = new URL(ctx.requestedUrl || ctx.finalUrl).hostname; } catch { /* keep empty */ }
  if (net.isPrivateHost(host)) { rep.skipped('seo.psi.scope', `PageSpeed Insights herkese açık adres ister (${trunc(host || '?', 40)} yerel/özel) — atlandı`); return; }
  const key = typeof args.key === 'string' && args.key ? args.key : process.env.PSI_API_KEY;
  const strategy = String(args.strategy || 'mobile').toLowerCase() === 'desktop' ? 'desktop' : 'mobile';

  const params = new URLSearchParams();
  params.set('url', ctx.requestedUrl || ctx.finalUrl);
  params.set('strategy', strategy);
  for (const c of CATEGORIES) params.append('category', c);
  if (key) params.set('key', key); // anahtarsız çağrı anonim kotayla denenir; 429/403 atlanır (SKIPPED)

  let r;
  try {
    r = await net.get('https://www.googleapis.com/pagespeedonline/v5/runPagespeed?' + params.toString(), { timeout: 90000, maxBytes: 16 * 1024 * 1024 });
  } catch (e) {
    rep.skipped('seo.psi.api', `PageSpeed Insights'a ulaşılamadı: ${trunc(e.message, 50)}`);
    return;
  }
  let json;
  try { json = JSON.parse(r.body); } catch { rep.warn('seo.psi.api', `PageSpeed Insights geçersiz yanıt döndürdü (HTTP ${r.status})`); return; }
  if (r.status !== 200) {
    const msg = json && json.error && json.error.message ? json.error.message : 'HTTP ' + r.status;
    (r.status === 429 || r.status === 403 ? rep.skipped : rep.warn)('seo.psi.api', `PageSpeed Insights hatası: ${trunc(msg, 90)}`);
    return;
  }
  const lr = json.lighthouseResult;
  if (!lr) { rep.warn('seo.psi.api', 'Yanıtta lighthouseResult yok — beklenmeyen API biçimi'); return; }
  // HTTP 200 with a runtimeError means Lighthouse could not load the page: the scores below would all be empty.
  if (lr.runtimeError) { rep.warn('seo.psi.runtime', `Lighthouse çalışma hatası: ${trunc(`${lr.runtimeError.code || ''} ${lr.runtimeError.message || ''}`.trim(), 120)}`); return; }
  rep.info('seo.psi.meta', `Lighthouse ${lr.lighthouseVersion || '?'} [${strategy}]`);

  for (const [k, cat] of Object.entries(lr.categories || {})) {
    const id = 'seo.psi.score.' + k.toLowerCase();
    if (cat.score == null) { rep.warn(id, `${cat.title}: skor yok`); continue; }
    const s = Math.round(cat.score * 100);
    const row = s >= 90 ? 'pass' : (s < 50 && k === 'seo') ? 'fail' : 'warn';
    rep[row](id, `${cat.title}: ${s}/100`);
  }
  const crawl = (lr.audits || {})['is-crawlable'];
  if (crawl && crawl.score === 0) rep.fail('seo.psi.crawlable', 'Lighthouse: sayfa taranamıyor (robots/noindex engeli)');

  for (const a of LAB) {
    const au = (lr.audits || {})[a];
    if (!au) continue;
    const row = au.score == null ? 'info' : au.score >= 0.9 ? 'pass' : 'warn';
    rep[row]('seo.psi.lab.' + a, `${au.title}: ${au.displayValue || au.numericValue}`);
  }

  // CrUX field data: the URL's own, else the whole origin's (loadingExperience.origin_fallback marks the API's own fallback).
  const hasMetrics = (x) => Boolean(x && x.metrics && Object.keys(x.metrics).length);
  let field = json.loadingExperience;
  let level = 'URL';
  if (hasMetrics(field) && field.origin_fallback) level = 'origin (URL için veri yok, API köken verisine döndü)';
  else if (!hasMetrics(field) && hasMetrics(json.originLoadingExperience)) { field = json.originLoadingExperience; level = 'origin (URL için veri yok)'; }
  if (hasMetrics(field)) {
    rep.info('seo.psi.field-level', `CrUX alan verisi düzeyi: ${level}`);
    for (const [metric, m] of Object.entries(field.metrics)) {
      const row = m.category === 'FAST' ? 'pass' : 'warn';
      rep[row]('seo.psi.crux.' + metric.toLowerCase(), `${m.category} (yüzdelik: ${fmtPercentile(metric, m.percentile)})`);
    }
  } else rep.info('seo.psi.field-data', 'CrUX alan verisi yok (URL ve köken için yeterli Chrome trafiği yok)');
}

/** CLS percentiles arrive multiplied by 100 (5 = 0.05); the *_MS metrics, INP and TTFB are milliseconds. */
function fmtPercentile(metric, value) {
  if (typeof value !== 'number') return String(value);
  if (/LAYOUT_SHIFT/i.test(metric)) return (value / 100).toFixed(2);
  if (/_MS$|INTERACTION_TO_NEXT_PAINT|TIME_TO_FIRST_BYTE/i.test(metric)) return `${value} ms`;
  return String(value);
}

module.exports = { name, scope, run };
