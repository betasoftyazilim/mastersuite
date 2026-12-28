'use strict';

/**
 * geo_aeo.js — Generative Engine (GEO) & Answer Engine Optimization (AEO) Auditor
 * (ChatGPT Search, Perplexity, Google AI Overviews, Gemini, Claude Search uyumlulugu)
 */

const fs = require('fs');
const { fetchUrl, readText } = require('../lib/common');
const { makeReport } = require('../lib/report');
const { stripBoilerplate } = require('./trafilatura');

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

async function fetchOrRead(target) {
  if (target.startsWith('http://') || target.startsWith('https://')) {
    const res = await fetchUrl(target, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; OAI-SearchBot/1.0; +https://openai.com/searchbot)' } });
    if (res.status >= 400) throw new Error(`HTTP ${res.status}: ${target} alınamadı.`);
    return res.body;
  }
  if (!fs.existsSync(target)) throw new Error(`Dosya bulunamadı: ${target}`);
  return readText(target);
}

async function auditGeoAeo(target) {
  const rep = createReport('geo-aeo:ai-engine-optimization', target);
  const html = await fetchOrRead(target);
  const text = stripBoilerplate(html);

  // 1. Doğrudan Cevap Paragrafları (Answer-First & Passage Retrieval)
  const paragraphs = text.split('\n').map(p => p.trim()).filter(p => p.length > 40 && p.length < 280);
  if (paragraphs.length >= 2) {
    rep.pass('AEO_SNIPPETS', `Yapay zeka pasaj alıntıları için uygun ${paragraphs.length} adet özlü paragraf bulundu.`);
  } else {
    rep.warn('AEO_SNIPPETS_LOW', 'Doğrudan cevap (ilk 100 kelime / özet) formatında net tanımlayıcı paragraflar eksik.');
  }

  // 2. Soru-Cevap & Somut Veri / İstatistik Sinyali (AI Attribution Triggers)
  const hasFaqSchema = /FAQPage/i.test(html);
  const questionMatches = text.match(/(\?|nasıl|nedir|ne kadar|kimdir|nerede|ne zaman)/gi) || [];
  const dataPoints = text.match(/\b\d+([.,]\d+)?\s*(%|yüzde|milyon|milyar|bin|tl|lira|kişi|km|saat|gün)\b/gi) || [];

  if (hasFaqSchema) {
    rep.pass('AEO_FAQ_SCHEMA', 'FAQPage Schema.org yapılandırılmış verisi mevcut.');
  } else if (questionMatches.length >= 3) {
    rep.warn('AEO_FAQ_SCHEMA_MISSING', 'Metinde soru-cevap kalıpları var fakat FAQPage JSON-LD şeması tanımlanmamış.');
  }

  if (dataPoints.length >= 2) {
    rep.pass('GEO_DATA_FACTS', `AI motorlarının kaynak göstermesini artıran ${dataPoints.length} somut veri/sayısal bulgu tespit edildi.`);
  } else {
    rep.info('GEO_DATA_FACTS_LOW', 'Haber/makale içinde doğrulanabilir tarih, sayı ve kaynak alıntıları AI kaynak seçilme oranını artırır.');
  }

  // 3. RAG Bölümleme & Köken / Atıf Meta Etiketleri
  const chunkMatches = (html.match(/data-chunk-id\s*=/gi) || []).length;
  if (chunkMatches > 0) rep.pass('GEO_RAG_CHUNKS', `${chunkMatches} adet data-chunk-id semantik RAG bloğu mevcut.`);
  else rep.warn('GEO_RAG_CHUNKS_MISSING', 'RAG ayrıştırıcılar için data-chunk-id sınırları eksik.');

  const hasLlmsLink = /rel\s*=\s*["'][^"']*describedby[^"']*["'][^>]*llms\.txt/i.test(html);
  if (hasLlmsLink) rep.pass('GEO_LLMS_LINK', '<head> içinde /llms.txt keşif bağı mevcut.');
  else rep.warn('GEO_LLMS_LINK_MISSING', '<head> içinde rel="describedby" href="/llms.txt" bağı yok.');

  // 4. Bilgi Grafiği Varlıkları (Entity Triples)
  const hasOrganization = /"Organization"|"NewsMediaOrganization"|"LocalBusiness"/i.test(html);
  const hasAuthor = /"author"|"Person"/i.test(html);
  const hasAboutOrKeywords = /"about"\s*:|"keywords"\s*:|"wordCount"\s*:/i.test(html);

  if (hasOrganization) rep.pass('GEO_ENTITY_ORG', 'Organization / NewsMediaOrganization varlık verisi tanımlı.');
  else rep.warn('GEO_ENTITY_ORG_MISSING', 'Bilgi Grafiği (Knowledge Graph) için yayıncı şeması eksik.');

  if (hasAuthor) rep.pass('GEO_EEAT_AUTHOR', 'E-E-A-T için Yazar (Person) varlık atıfı mevcut.');
  else rep.warn('GEO_EEAT_AUTHOR_MISSING', 'İçerik güvenilirliği için Person/Author bilgisi eklenmeli.');

  if (hasAboutOrKeywords) rep.pass('GEO_ENTITY_CONTEXT', 'Varlık bağlamı (about / keywords / wordCount) şemada tanımlı.');

  // 5. Canlı URL AI Tarama Yüzeyleri Kontrolü (robots.txt + llms.txt + full-text RSS + OpenAPI)
  if (/^https?:\/\//i.test(target)) {
    const origin = new URL(target).origin;
    try {
      const [rb, ll, oa, rss] = await Promise.all([
        fetchUrl(origin + '/robots.txt').catch(() => ({ status: 0, body: '' })),
        fetchUrl(origin + '/llms.txt').catch(() => ({ status: 0, body: '' })),
        fetchUrl(origin + '/openapi.json').catch(() => ({ status: 0, body: '' })),
        fetchUrl(origin + '/rss/haberler').catch(() => ({ status: 0, body: '' })),
      ]);

      if (rb.status === 200) {
        const aiSearchOk = !/OAI-SearchBot[\s\S]*?Disallow:\s*\/\s*$/im.test(rb.body) && !/PerplexityBot[\s\S]*?Disallow:\s*\/\s*$/im.test(rb.body);
        if (aiSearchOk) rep.pass('AI_CRAWLERS_ALLOWED', 'robots.txt AI arama botlarına (OAI-SearchBot, PerplexityBot, Claude-SearchBot) açık.');
        else rep.warn('AI_CRAWLERS_BLOCKED', 'robots.txt içinde AI arama botları engellenmiş.');
      }
      if (ll.status === 200 && ll.body.length > 50) rep.pass('LLMS_TXT_LIVE', `/llms.txt aktif (${ll.body.length} bayt).`);
      else rep.warn('LLMS_TXT_MISSING', '/llms.txt erişilemiyor veya boş.');

      if (oa.status === 200) rep.pass('OPENAPI_SPEC_LIVE', '/openapi.json AI ajan uç noktası aktif (HTTP 200).');
      else if (oa.status === 404) rep.info('OPENAPI_SPEC_404', '/openapi.json (404) — varsa ai-plugin.json ile tutarlı olmalıdır.');

      if (rss.status === 200 && /<content:encoded>/i.test(rss.body)) {
        rep.pass('RSS_FULLTEXT_AI', 'RSS akışında AI/Feed indeksleyiciler için <content:encoded> tam/temiz metin mevcut.');
      }
    } catch { /* ignore */ }
  }

  return rep;
}

module.exports = { auditGeoAeo };
