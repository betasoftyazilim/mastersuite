'use strict';

/**
 * security_headers.js — HTTP Security Headers & SEO Trust Signals Auditor
 */

const { fetchUrl } = require('../lib/common');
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

async function auditSecurityHeaders(targetUrl) {
  const rep = createReport('security-headers:trust-signals', targetUrl);

  if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) {
    rep.fail('INVALID_URL', 'Geçerli bir canlı HTTP/HTTPS URL adresi belirtilmelidir.');
    return rep;
  }

  try {
    const res = await fetchUrl(targetUrl);
    const headers = res.headers || {};

    // 1. Strict-Transport-Security (HSTS)
    if (headers['strict-transport-security']) {
      rep.pass('HEADER_HSTS', `HSTS Başlığı Mevcut: ${headers['strict-transport-security']}`);
    } else {
      rep.warn('HEADER_HSTS_MISSING', 'Strict-Transport-Security (HSTS) başlığı eksik. Güvenli HTTPS sürekliliği için önerilir.');
    }

    // 2. X-Content-Type-Options
    if (headers['x-content-type-options'] === 'nosniff') {
      rep.pass('HEADER_NOSNIFF', 'X-Content-Type-Options: nosniff doğru şekilde yapılandırılmış.');
    } else {
      rep.warn('HEADER_NOSNIFF_MISSING', 'X-Content-Type-Options: nosniff başlığı eksik (MIME-type sniffing riski).');
    }

    // 3. X-Frame-Options
    if (headers['x-frame-options']) {
      rep.pass('HEADER_FRAME_OPTIONS', `X-Frame-Options: ${headers['x-frame-options']}`);
    } else {
      rep.warn('HEADER_FRAME_MISSING', 'X-Frame-Options başlığı eksik (Clickjacking koruması).');
    }

    // 4. Referrer-Policy
    if (headers['referrer-policy']) {
      rep.pass('HEADER_REFERRER', `Referrer-Policy: ${headers['referrer-policy']}`);
    } else {
      rep.warn('HEADER_REFERRER_MISSING', 'Referrer-Policy tanımlanmamış (strict-origin-when-cross-origin önerilir).');
    }

    // 5. Content-Security-Policy (CSP)
    if (headers['content-security-policy']) {
      rep.pass('HEADER_CSP', 'Content-Security-Policy başlığı aktif.');
    } else {
      rep.info('HEADER_CSP_INFO', 'Content-Security-Policy başlığı isteğe bağlı güvenlik katmanı olarak eklenebilir.');
    }
  } catch (err) {
    rep.warn('FETCH_ERROR', `Başlıklar alınamadı: ${err.message}`);
  }

  return rep;
}

module.exports = { auditSecurityHeaders };

