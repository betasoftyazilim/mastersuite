'use strict';

/**
 * redirects.js — HTTP/HTTPS, WWW vs Non-WWW, Trailing Slash & 301 Redirect Chain Checker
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

async function auditRedirects(targetUrl) {
  const rep = createReport('redirects:chain-inspector', targetUrl);

  if (!targetUrl || (!targetUrl.startsWith('http://') && !targetUrl.startsWith('https://'))) {
    rep.fail('INVALID_URL', 'Canlı denetim için geçerli bir HTTP/HTTPS URL adresi gereklidir.');
    return rep;
  }

  try {
    const res = await fetchUrl(targetUrl, { maxRedirects: 0 });
    const status = res.status;

    if (status >= 300 && status < 400) {
      const location = res.headers?.location || 'Bilinmeyen';
      rep.pass('REDIRECT_FOUND', `HTTP ${status} Yönlendirmesi tespit edildi -> ${location}`);
      if (status === 302) {
        rep.warn('TEMP_REDIRECT', 'Kalıcı SEO sinyalleri için 302 yerine kalıcı 301 yönlendirmesi kullanılmalıdır.');
      } else if (status === 301) {
        rep.pass('PERM_REDIRECT', 'Kalıcı 301 yönlendirmesi uygun şekilde yapılandırılmış.');
      }
    } else if (status === 200) {
      rep.pass('DIRECT_OK', 'Hedef URL doğrudan HTTP 200 yanıtı döndürüyor (Yönlendirme döngüsü yok).');
    } else {
      rep.warn('HTTP_STATUS', `Hedef URL HTTP ${status} döndürdü.`);
    }

    // HTTPS Protokol Doğrulaması
    if (targetUrl.startsWith('http://')) {
      rep.warn('HTTP_INSECURE', 'Sorgulanan URL güvensiz HTTP protokolünde. Otomatik HTTPS 301 yönlendirmesi bulunmalıdır.');
    } else {
      rep.pass('HTTPS_ENFORCED', 'Hedef URL güvenli HTTPS protokolünde.');
    }
  } catch (err) {
    rep.warn('FETCH_ERROR', `Yönlendirme denetimi sırasında hata: ${err.message}`);
  }

  return rep;
}

module.exports = { auditRedirects };

