#!/usr/bin/env node
'use strict';
// slop-gates denetleyici: node tools/gates.js <dosya|klasör> [--json]
// Statik kontrol; PASS/FAIL/WARN. Görsel/işlevsel doğrulamanın yerine geçmez.
const fs = require('fs');
const path = require('path');

const EXT = new Set(['.html', '.htm', '.php', '.css', '.js']);
const SKIP = new Set(['node_modules', '.git', 'vendor', 'dist', 'bin', 'obj', 'storage', 'cache']);

function walk(p, out) {
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    for (const n of fs.readdirSync(p)) if (!SKIP.has(n)) walk(path.join(p, n), out);
  } else if (EXT.has(path.extname(p).toLowerCase()) && !/\.min\.(css|js)$/i.test(p)) out.push(p);
  return out;
}

const lineOf = (s, i) => s.slice(0, i).split('\n').length;

function checkMarkup(file, raw, add) {
  // PHP bloklarını at, satır sayısını koru
  const src = raw.replace(/<\?(?:php|=)[\s\S]*?\?>/g, m => m.replace(/[^\n]/g, ' '));
  const noLd = src.replace(/<script\b[^>]*type\s*=\s*["']application\/(?:ld\+)?json["'][^>]*>[\s\S]*?<\/script>/gi, m => m.replace(/[^\n]/g, ' '));
  let m;
  const re1 = /\sstyle\s*=\s*["']/gi;
  while ((m = re1.exec(noLd))) add('FAIL', 'inline-css', lineOf(noLd, m.index), 'style="" niteliği');
  const re2 = /<style\b/gi;
  while ((m = re2.exec(noLd))) add('FAIL', 'inline-css', lineOf(noLd, m.index), '<style> bloğu');
  const re3 = /\son[a-z]{3,}\s*=\s*["']/gi;
  while ((m = re3.exec(noLd))) add('FAIL', 'inline-js', lineOf(noLd, m.index), 'olay niteliği');
  const re4 = /href\s*=\s*["']\s*javascript:/gi;
  while ((m = re4.exec(noLd))) add('FAIL', 'inline-js', lineOf(noLd, m.index), 'javascript: bağlantısı');
  const re5 = /<script\b(?![^>]*\bsrc\s*=)[^>]*>\s*\S/gi;
  while ((m = re5.exec(noLd))) add('FAIL', 'inline-js', lineOf(noLd, m.index), 'satır içi <script> gövdesi');

  const re6 = /<img\b[^>]*>/gi;
  while ((m = re6.exec(src))) if (!/\salt\s*=/.test(m[0])) add('FAIL', 'semantik', lineOf(src, m.index), '<img> alt yok');

  const page = /<html\b|<head\b/i.test(src);
  if (!page) return; // parça dosya: sayfa düzeyi kontroller atlanır
  if (!/<html\b[^>]*\blang\s*=\s*["']tr/i.test(src)) add('FAIL', 'semantik', 1, 'html lang="tr" yok');
  const cs = src.search(/<meta\b[^>]*charset\s*=\s*["']?utf-8/i);
  if (cs < 0) add('FAIL', 'semantik', 1, 'meta charset UTF-8 yok');
  const h1 = (src.match(/<h1\b/gi) || []).length;
  if (h1 !== 1) add('FAIL', 'semantik', 1, `H1 sayısı ${h1} (1 olmalı)`);
  const mains = (src.match(/<main\b/gi) || []).length;
  if (mains !== 1) add('FAIL', 'semantik', 1, `<main> sayısı ${mains} (1 olmalı)`);
  if (!/<header\b/i.test(src)) add('WARN', 'semantik', 1, '<header> yok');
  if (!/<nav\b/i.test(src)) add('WARN', 'semantik', 1, '<nav> yok');
  if (!/<footer\b/i.test(src)) add('WARN', 'semantik', 1, '<footer> yok');
  if (!/class\s*=\s*["'][^"']*skip|href\s*=\s*["']#(main|icerik|content)/i.test(src)) add('WARN', 'semantik', 1, 'ana içeriğe atla bağlantısı yok');
  let prev = 0;
  const reH = /<h([1-6])\b/gi;
  while ((m = reH.exec(src))) {
    const l = +m[1];
    if (prev && l > prev + 1) add('FAIL', 'semantik', lineOf(src, m.index), `başlık seviyesi atlandı H${prev} → H${l}`);
    prev = l;
  }
  // head / schema
  if (!/<meta\b[^>]*name\s*=\s*["']viewport["']/i.test(src)) add('FAIL', 'html5', 1, 'meta viewport yok');
  const reImg = /<img\b[^>]*>/gi;
  while ((m = reImg.exec(src))) if (!/\swidth\s*=/.test(m[0]) || !/\sheight\s*=/.test(m[0])) add('WARN', 'html5', lineOf(src, m.index), '<img> width/height yok (CLS)');
  const reBtn = /<button\b[^>]*>/gi;
  while ((m = reBtn.exec(src))) if (!/\stype\s*=/.test(m[0])) add('WARN', 'html5', lineOf(src, m.index), '<button type> yok');
  const reIn = /<input\b[^>]*>/gi;
  while ((m = reIn.exec(src))) {
    if (/type\s*=\s*["'](hidden|submit|button|image|reset)["']/i.test(m[0])) continue;
    const id = (m[0].match(/\sid\s*=\s*["']([^"']+)["']/i) || [])[1];
    const hasLabel = id && (src.indexOf('for="' + id + '"') >= 0 || src.indexOf("for='" + id + "'") >= 0);
    if (!/aria-label/i.test(m[0]) && !hasLabel) add('FAIL', 'html5', lineOf(src, m.index), '<input> için label yok');
  }
  const reA = /<a\b[^>]*target\s*=\s*["']_blank["'][^>]*>/gi;
  while ((m = reA.exec(src))) if (!/noopener/i.test(m[0])) add('WARN', 'html5', lineOf(src, m.index), 'target=_blank rel=noopener yok');
  if (!/<title\b[^>]*>\s*\S/i.test(src) && !/<title\b/i.test(src)) add('FAIL', 'schema', 1, '<title> yok');
  if (!/<meta\b[^>]*name\s*=\s*["']description["']/i.test(src)) add('FAIL', 'schema', 1, 'meta description yok');
  if (!/<link\b[^>]*rel\s*=\s*["']canonical["']/i.test(src)) add('FAIL', 'schema', 1, 'canonical yok');
  for (const og of ['og:title', 'og:type', 'og:image', 'og:url'])
    if (!new RegExp(`property\\s*=\\s*["']${og}["']`, 'i').test(src)) add('FAIL', 'schema', 1, `${og} yok`);
  const ld = [...raw.matchAll(/<script\b[^>]*type\s*=\s*["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (!ld.length) add('FAIL', 'schema', 1, 'JSON-LD yok');
  for (const b of ld) {
    if (/<\?(php|=)/.test(b[1])) { add('WARN', 'schema', lineOf(raw, b.index), 'JSON-LD PHP ile üretiliyor; çıktıyı canlıda parse et'); continue; }
    try { JSON.parse(b[1]); } catch (e) { add('FAIL', 'schema', lineOf(raw, b.index), 'JSON-LD parse edilemiyor'); }
  }
}

function checkCss(file, raw, add) {
  const css = raw.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, ' '));
  let m;
  const re1 = /transition\s*:\s*all\b/gi;
  while ((m = re1.exec(css))) add('FAIL', 'floor', lineOf(css, m.index), 'transition: all');
  const re2 = /\b100vw\b/g;
  while ((m = re2.exec(css))) add('FAIL', 'floor', lineOf(css, m.index), '100vw');
  const re3 = /overflow-x\s*:\s*hidden/gi;
  while ((m = re3.exec(css))) add('WARN', 'floor', lineOf(css, m.index), 'overflow-x: hidden (html/body için clip)');
  const re4 = /text-transform\s*:\s*uppercase[^}]*letter-spacing|letter-spacing[^}]*text-transform\s*:\s*uppercase/gi;
  while ((m = re4.exec(css))) add('FAIL', 'floor', lineOf(css, m.index), 'tracked büyük harf etiket');
  const re5 = /linear-gradient\([^)]*(purple|violet|#[89a][0-9a-f]{2}[0-9a-f]{3}[^)]*(blue|#[0-4]))/gi;
  while ((m = re5.exec(css))) add('WARN', 'floor', lineOf(css, m.index), 'mor-mavi gradyan şüphesi');
  const re6 = /\banimation\s*:|\btransition\s*:/i;
  if (re6.test(css) && !/prefers-reduced-motion/i.test(css)) add('FAIL', 'floor', 1, 'animasyon var, prefers-reduced-motion yok');
  if (/:focus\b(?!-)/.test(css) && !/:focus-visible/.test(css)) add('WARN', 'floor', 1, ':focus-visible yok');
  const after = css.replace(/:root\s*\{[\s\S]*?\}/g, m => m.replace(/[^\n]/g, ' '));
  const re7 = /#[0-9a-f]{3,8}\b|\brgba?\(|\bhsla?\(/gi;
  let n = 0;
  while ((m = re7.exec(after))) { if (++n <= 3) add('WARN', 'floor', lineOf(after, m.index), 'token dışı sabit renk'); }
  if (n > 3) add('WARN', 'floor', 1, `token dışı sabit renk toplam ${n}`);
}

function checkJs(file, raw, add) {
  let m;
  const re = /\bdocument\.write\s*\(|\binnerHTML\s*=\s*[^;]*\+/g;
  while ((m = re.exec(raw))) add('WARN', 'js', lineOf(raw, m.index), 'document.write / birleştirmeli innerHTML');
}

function run(target) {
  const files = walk(path.resolve(target), []);
  const res = [];
  for (const f of files) {
    const raw = fs.readFileSync(f, 'utf8');
    const ext = path.extname(f).toLowerCase();
    const add = (level, gate, line, msg) => res.push({ level, gate, file: f, line, msg });
    if (ext === '.css') checkCss(f, raw, add);
    else if (ext === '.js') checkJs(f, raw, add);
    else checkMarkup(f, raw, add);
  }
  return { files: files.length, results: res };
}

if (require.main === module) {
  const args = process.argv.slice(2);
  const json = args.includes('--json');
  const t = args.find(a => !a.startsWith('--'));
  if (!t) { console.error('kullanım: node tools/gates.js <dosya|klasör> [--json]'); process.exit(2); }
  const { files, results } = run(t);
  const fail = results.filter(r => r.level === 'FAIL').length;
  const warn = results.filter(r => r.level === 'WARN').length;
  if (json) console.log(JSON.stringify({ files, fail, warn, results }, null, 2));
  else {
    for (const r of results.slice(0, 200)) console.log(`${r.level} [${r.gate}] ${r.file}:${r.line} ${r.msg}`);
    if (results.length > 200) console.log(`… ${results.length - 200} satır daha (--json)`);
    console.log(`SONUÇ: dosya=${files} FAIL=${fail} WARN=${warn} → ${fail ? 'FAIL' : 'PASS'}`);
  }
  process.exit(fail ? 1 : 0);
}
module.exports = { run };
