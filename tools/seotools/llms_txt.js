'use strict';

/**
 * llms_txt.js — LLMO / AI Engine Optimization `llms.txt` & `llms-full.txt` Generator and Validator
 */

const fs = require('fs');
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

function generateLlmsTxt(siteTitle, summary, links = []) {
  const L = [
    `# ${siteTitle}`,
    '',
    `> ${summary}`,
    '',
    '## Ana Sayfalar & Belgeler',
    ''
  ];

  for (const l of links) {
    L.push(`- [${l.title}](${l.url}): ${l.desc || ''}`);
  }

  L.push('');
  L.push('## İletişim & API');
  L.push('- [Hakkımızda](/hakkimizda): Kurumsal profil ve misyon.');
  L.push('- [İletişim](/iletisim): İletişim ve destek kanalları.');
  return L.join('\n');
}

async function auditOrGenerateLlmsTxt(targetPath, siteTitle = 'Web Projesi', summary = 'Kurumsal Web Sitesi') {
  const rep = createReport('llms-txt:ai-search-grounding', targetPath);

  if (fs.existsSync(targetPath)) {
    const content = fs.readFileSync(targetPath, 'utf8');
    rep.pass('LLMS_EXISTS', `llms.txt dosyası bulundu (${content.length} bayt).`);

    if (content.startsWith('# ')) {
      rep.pass('LLMS_H1_OK', 'H1 başlık standardı mevcut.');
    } else {
      rep.warn('LLMS_H1_MISSING', 'llms.txt bir H1 başlık (# Başlık) ile başlamalıdır.');
    }

    if (content.includes('> ')) {
      rep.pass('LLMS_BLOCKQUOTE_OK', 'Proje özet alıntısı (> Özet) mevcut.');
    } else {
      rep.warn('LLMS_BLOCKQUOTE_MISSING', 'llms.txt projenin 2-3 cümlelik özetini (> Açıklama) içermelidir.');
    }
  } else {
    rep.info('LLMS_NOT_FOUND', 'Mevcut llms.txt bulunamadı, şablon oluşturuluyor.');
    const sample = generateLlmsTxt(siteTitle, summary);
    rep.pass('LLMS_TEMPLATE_READY', 'AI arama motorları için optimize edilmiş standart llms.txt şablonu üretildi.');
  }

  return rep;
}

module.exports = { auditOrGenerateLlmsTxt, generateLlmsTxt };

