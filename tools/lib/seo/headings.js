'use strict';

/**
 * Module "headings" — heading hierarchy + landmarks.
 * (Merges heading_semantics_check.js, the heading half of seo_html_audit.js and the H2/H3 "section matrix"
 * check of seo-folder-scanner.js.) Single H1 and no skipped levels are FAIL (project rule); the rest is WARN.
 */

const { trunc, list } = require('./html');

const name = 'headings';
const scope = 'page';

function run(ctx, rep) {
  if (ctx.isFragment) return;
  const d = ctx.doc;
  const hs = d.headings;

  const h1 = hs.filter((h) => h.level === 1);
  if (h1.length === 0) (ctx.isTemplate ? rep.warn : rep.fail).call(rep, 'seo.headings.h1', 'H1 yok' + (ctx.isTemplate ? ' (şablon: include ile gelebilir)' : ''));
  else if (h1.length > 1) rep.fail('seo.headings.h1', `${h1.length} adet H1 (tek olmalı): ${list(h1, 3, (h) => `"${trunc(h.text, 40)}"`)}`);
  else rep.pass('seo.headings.h1', h1[0].dynamic && !h1[0].text ? 'Tek H1 (dinamik içerik — şablon)' : `Tek H1: "${trunc(h1[0].text, 70)}"`);

  const skips = [];
  let prev = 0;
  for (const h of hs) {
    if (prev && h.level > prev + 1) skips.push(`H${prev}→H${h.level} (satır ${d.lineOf(h.start)})`);
    prev = h.level;
  }
  if (skips.length) rep.fail('seo.headings.skip', `${skips.length} seviye atlaması: ${list(skips, 3)}`);
  else if (hs.length) rep.pass('seo.headings.skip', 'Başlık seviyesi atlaması yok');

  const empty = hs.filter((h) => !h.text && !h.dynamic);
  if (empty.length) rep.warn('seo.headings.empty', `${empty.length} boş başlık: ${list(empty, 3, (h) => `H${h.level} satır ${d.lineOf(h.start)}`)}`);

  const seen = new Map();
  for (const h of hs) {
    if (h.text.length < 3 || h.dynamic) continue;
    const key = h.level + '|' + h.text.toLocaleLowerCase('tr-TR');
    seen.set(key, (seen.get(key) || 0) + 1);
  }
  const dups = [...seen].filter(([, c]) => c > 1).map(([k, c]) => `"${trunc(k.split('|')[1], 30)}" ×${c}`);
  if (dups.length) rep.warn('seo.headings.duplicate', `Yinelenen başlık: ${list(dups, 3)}`);

  if (d.words >= 250) {
    const sections = hs.filter((h) => h.level === 2 || h.level === 3).length;
    if (sections < 3) rep.warn('seo.headings.matrix', `${d.words} kelimelik içerikte yalnız ${sections} H2/H3 — bölümleme zayıf (≥3)`);
    else rep.pass('seo.headings.matrix', `${sections} H2/H3 bölüm başlığı`);
  }

  const L = d.landmarks;
  const present = [];
  const absent = [];
  for (const [k, c] of [['header', L.header], ['nav', L.nav], ['main', L.main.length], ['footer', L.footer]]) (c ? present : absent).push(c ? `${k}×${c}` : k);
  if (L.main.length !== 1) rep.warn('seo.headings.landmarks', `<main> ${L.main.length} adet (tam 1 olmalı)${absent.length ? '; eksik: ' + absent.filter((x) => x !== 'main').join(', ') : ''}`);
  else rep.pass('seo.headings.landmarks', present.join(', ') + (absent.length ? ` (eksik: ${absent.join(', ')})` : ''));

  if (hs.length) {
    const outline = hs.slice(0, 40).map((h) => '  '.repeat(h.level - 1) + 'H' + h.level + ' ' + trunc(h.text, 60)).join(' | ');
    rep.info('seo.headings.outline', outline + (hs.length > 40 ? ` … (+${hs.length - 40})` : ''));
  }
}

module.exports = { name, scope, run };
