'use strict';

/**
 * Module "dom" — UTF-8 + DOM sanity: doctype, charset declaration (meta + HTTP header), UTF-8 BOM, invalid UTF-8,
 * mojibake (UTF-8 read as Windows-1252, Turkish ISO-8859-9 leftovers), unclosed / stray tags, duplicate ids.
 * (Replaces dom_utf8_full_test.js, which only checked a hard-coded list of one project's files.)
 *
 * Everything here breaks the page itself, so most findings are FAIL. PHP templates (<?php ... ?>) produce
 * conditional markup that a static pass cannot balance, so structure problems in them are WARN.
 */

const { trunc, list } = require('./html');

const name = 'dom';
const scope = 'page';

// UTF-8 bytes shown through a Windows-1252 lens: lead char (Â Ã Ä Å â) + a continuation glyph.
const CP1252_SPECIALS = '\\u0152\\u0153\\u0160\\u0161\\u0178\\u017D\\u017E\\u0192\\u02C6\\u02DC\\u2013\\u2014\\u2018-\\u201E\\u2020-\\u2022\\u2026\\u2030\\u2039\\u203A\\u20AC\\u2122';
const MOJIBAKE = new RegExp(`[ÂÃÄÅ][\\u0080-\\u00BF${CP1252_SPECIALS}]|â€[\\u0080-\\u00BF${CP1252_SPECIALS}]`, 'g');
const TR_LEGACY = /[\xDD\xDE\xD0\xFD\xFE\xF0]/;
const FFFD_RE = new RegExp(String.fromCharCode(0xfffd), 'g');

function charset(ctx, rep) {
  const d = ctx.doc;
  const meta = d.metas.find((m) => m.charset !== null || (m.httpEquiv === 'content-type' && /charset=/i.test(m.content)));
  let declared = null;
  if (meta) declared = meta.charset !== null ? meta.charset : (/charset=\s*([\w-]+)/i.exec(meta.content) || [])[1];
  const header = ctx.isUrl ? (/charset=\s*"?([\w-]+)/i.exec(ctx.headers['content-type'] || '') || [])[1] : null;

  if (header && !/^utf-?8$/i.test(header)) rep.fail('seo.dom.charset-header', `HTTP Content-Type charset=${header} (UTF-8 olmalı)`);
  else if (ctx.isUrl && header) rep.pass('seo.dom.charset-header', 'HTTP charset=utf-8');

  if (!declared && !header) {
    // A template may get its <head> (and so its <meta charset>) from an include: absence is not proof there.
    if (ctx.isTemplate) rep.warn('seo.dom.charset', 'Karakter kodlaması bildirilmemiş (şablon: include ile gelebilir)');
    else rep.fail('seo.dom.charset', 'Karakter kodlaması bildirilmemiş (<meta charset> veya HTTP charset yok) — Türkçe karakterler bozulabilir');
    return;
  }
  if (declared && !/^utf-?8$/i.test(declared)) { rep.fail('seo.dom.charset', `<meta charset="${trunc(declared, 20)}"> UTF-8 değil`); return; }
  if (!declared) { rep.warn('seo.dom.charset', '<meta charset="UTF-8"> yok (yalnız HTTP başlığı bildiriyor)'); return; }
  const at = d.byteAt(meta.start);
  const early = d.titles.length && d.titles[0].start < meta.start;
  if (at > 1024) rep.warn('seo.dom.charset', `<meta charset> ilk 1024 baytın dışında (bayt ${at})`);
  else if (early) rep.warn('seo.dom.charset', '<meta charset> <title>\'dan sonra geliyor — <head>\'in ilk etiketi olmalı');
  else rep.pass('seo.dom.charset', '<meta charset="UTF-8">');
}

function encoding(ctx, rep) {
  if (ctx.bom) rep.fail('seo.dom.bom', 'Başta UTF-8 BOM var (PHP\'de "headers already sent", bozuk çıktı) — BOM\'suz kaydedin');
  else rep.pass('seo.dom.bom', 'BOM yok');
  const bad = (ctx.html.match(FFFD_RE) || []).length;
  const other = ctx.sourceCharset && ctx.sourceCharset !== 'utf-8';
  if (bad) rep.fail('seo.dom.utf8', `${bad} geçersiz bayt dizisi (U+FFFD) — dosya ${other ? ctx.sourceCharset : 'UTF-8'} olarak çözüldü ve bozuk`);
  // The declared (non-UTF-8) charset decoded the bytes cleanly: the defect is the charset itself, already a FAIL in
  // seo.dom.charset / seo.dom.charset-header - do not repeat it as "invalid UTF-8".
  else if (other) rep.info('seo.dom.utf8', `İçerik ${ctx.sourceCharset} olarak temiz çözüldü (UTF-8 değil — kodlama bildirimi/dönüşüm için seo.dom.charset)`);
  else rep.pass('seo.dom.utf8', 'Geçerli UTF-8');

  const hits = [];
  MOJIBAKE.lastIndex = 0;
  let m;
  while ((m = MOJIBAKE.exec(ctx.html)) && hits.length < 40) hits.push(m[0]);
  if (hits.length) rep.fail('seo.dom.mojibake', `Bozuk karakter (UTF-8 yanlış çözülmüş) ×${hits.length >= 40 ? '40+' : hits.length}: ${list([...new Set(hits)], 5, (h) => `"${h}"`)}`);
  else if ((ctx.lang || '').toLowerCase().startsWith('tr') && TR_LEGACY.test(ctx.doc.bodyText)) {
    rep.warn('seo.dom.mojibake', 'ISO-8859-9 kalıntısı (Ý Þ Ð ý þ ð) — İ Ş Ğ ı ş ğ olmalı');
  } else rep.pass('seo.dom.mojibake', 'Bozuk karakter yok');
}

function structure(ctx, rep) {
  const d = ctx.doc;
  const problems = [
    ...d.unclosed.map((u) => `kapanmamış <${u.name}> (satır ${d.lineOf(u.start)})`),
    ...d.stray.map((s) => `fazladan </${s.name}> (satır ${d.lineOf(s.start)})`)
  ];
  if (problems.length) {
    const php = d.phpBlocks > 0;
    (php ? rep.warn : rep.fail)('seo.dom.structure', `${problems.length} etiket sorunu${php ? ' (PHP şablonu — koşullu etiketler yanlış alarm verebilir)' : ''}: ${list(problems, 4)}`);
  } else rep.pass('seo.dom.structure', 'Etiketler dengeli');

  const count = new Map();
  for (const { id } of d.ids) count.set(id, (count.get(id) || 0) + 1);
  const dup = [...count].filter(([, c]) => c > 1);
  if (dup.length) rep.warn('seo.dom.duplicate-id', `${dup.length} yinelenen id: ${list(dup, 3, ([id, c]) => `"${trunc(id, 25)}" ×${c}`)}`);
}

function run(ctx, rep) {
  if (!ctx.isFragment) {
    if (!ctx.doc.doctype) rep.warn('seo.dom.doctype', '<!DOCTYPE html> yok (quirks mode)');
    else rep.pass('seo.dom.doctype', '<!DOCTYPE> var');
    charset(ctx, rep);
  }
  encoding(ctx, rep);
  if (!ctx.isFragment) structure(ctx, rep);
}

module.exports = { name, scope, run };
