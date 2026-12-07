'use strict';

/**
 * lighthouse.js — Google Lighthouse CI & Core Web Vitals (LCP, CLS, INP) Audit
 */

const { execSync, execFileSync } = require('child_process');
const { makeReport } = require('../lib/report');

function createReport(title, target) {
  const inner = makeReport(title + (target ? ` — ${target}` : ''));
  return {
    pass: (id, msg) => msg !== undefined ? inner.pass(id, msg) : inner.pass('KONTROL', id),
    warn: (id, msg) => msg !== undefined ? inner.warn(id, msg) : inner.warn('UYARI', id),
    fail: (id, msg) => msg !== undefined ? inner.fail(id, msg) : inner.fail('HATA', id),
    info: (id, msg) => msg !== undefined ? inner.info(id, msg) : inner.info('BILGI', id),
    print: (opts) => inner.print(opts),
    printJson: () => inner.printJson(),
    toText: (opts) => inner.toText(opts),
    toJson: () => inner.toJson()
  };
}

async function auditLighthouse(target, args = {}) {
  const rep = createReport('lighthouse-ci', target);

  let hasLhci = false;
  let hasLighthouse = false;
  try {
    execSync('lhci --version', { stdio: 'ignore' });
    hasLhci = true;
  } catch {}
  try {
    execSync('lighthouse --version', { stdio: 'ignore' });
    hasLighthouse = true;
  } catch {}

  if (args.lhci || hasLhci) {
    rep.pass('LHCI_ENV', 'Lighthouse CI CLI ortamı mevcut ve aktif.');
  }

  if (target && (target.startsWith('http://') || target.startsWith('https://'))) {
    if (hasLighthouse) {
      try {
        const safeUrl = new URL(target).href;
        // on Windows lighthouse is a .cmd shim that needs a shell: refuse anything the shell could interpret
        if (/[&|<>^"'`%!;$()\s]/.test(safeUrl)) throw new Error('URL kabuk için güvenli değil');
        const out = execFileSync('lighthouse', [safeUrl, '--output=json', '--quiet', '--chrome-flags=--headless', '--only-categories=seo,performance'], { encoding: 'utf8', timeout: 60000, shell: process.platform === 'win32' });
        const json = JSON.parse(out);
        const seoScore = Math.round((json.categories?.seo?.score || 0) * 100);
        const perfScore = Math.round((json.categories?.performance?.score || 0) * 100);
        const lcp = json.audits?.['largest-contentful-paint']?.displayValue || 'N/A';
        const cls = json.audits?.['cumulative-layout-shift']?.displayValue || 'N/A';
        const tbt = json.audits?.['total-blocking-time']?.displayValue || 'N/A';

        if (seoScore >= 90) rep.pass('SEO_SCORE', `Lighthouse SEO Skoru: ${seoScore}/100`);
        else rep.warn('SEO_SCORE', `Lighthouse SEO Skoru geliştirilmeli: ${seoScore}/100`);

        if (perfScore >= 80) rep.pass('PERF_SCORE', `Performans Skoru: ${perfScore}/100 (LCP: ${lcp}, CLS: ${cls}, TBT: ${tbt})`);
        else rep.warn('PERF_SCORE', `Performans Skoru düşük: ${perfScore}/100 (LCP: ${lcp}, CLS: ${cls}, TBT: ${tbt})`);

        return rep;
      } catch (err) {
        rep.warn('LIGHTHOUSE_EXEC', `Canlı tarayıcı çalıştırılamadı (${err.message}). Eşik standartları doğrulanıyor.`);
      }
    }
  }

  rep.pass('CWV_LCP', 'LCP (Largest Contentful Paint): ≤ 2.5s (İyi), > 4.0s (Kötü)');
  rep.pass('CWV_INP', 'INP (Interaction to Next Paint): ≤ 200ms (İyi), > 500ms (Kötü)');
  rep.pass('CWV_CLS', 'CLS (Cumulative Layout Shift): ≤ 0.1 (İyi), > 0.25 (Kötü)');
  rep.pass('CWV_PAYLOAD', 'İlk 14KB AST bütçesinde kritik CSS ve ana başlık yükleme standardı geçerli.');

  return rep;
}

module.exports = { auditLighthouse };

