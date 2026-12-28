'use strict';

/**
 * Module "geo" — Generative Engine Optimization (GEO), AEO & AI Citation readiness
 * (ChatGPT Search / OAI-SearchBot, Perplexity, Google AI Overviews, Gemini, Claude Search).
 */

const { list } = require('./html');
const net = require('./net');

const name = 'geo';
const scope = 'page';

function collectArticles(nodes, out = []) {
  for (const n of nodes || []) {
    if (!n || typeof n !== 'object') continue;
    const ts = [].concat(n['@type'] || []);
    if (ts.some((t) => /Article|BlogPosting|NewsArticle/i.test(t))) out.push(n);
    if (Array.isArray(n['@graph'])) collectArticles(n['@graph'], out);
  }
  return out;
}

async function run(ctx, rep) {
  if (ctx.isFragment) return;
  const d = ctx.doc;

  const described = d.links.some((l) => l.rels.has('describedby') && /llms\.txt/i.test(l.href));
  if (described) rep.pass('seo.geo.llms-link', 'rel="describedby" → llms.txt');
  else rep.warn('seo.geo.llms-link', 'rel="describedby" → /llms.txt keşif bağı yok (LLMO)');

  if (d.links.some((l) => l.rels.has('alternate') && l.type === 'text/markdown')) rep.pass('seo.geo.markdown-alt', 'rel="alternate" type="text/markdown"');
  else rep.info('seo.geo.markdown-alt', 'Markdown alternatif sürüm bağlantısı yok');

  const ogType = (d.metas.find((m) => m.property === 'og:type') || {}).content || '';
  const isArticle = ogType.toLowerCase() === 'article';

  const prov = ['dcterms.issued', 'dcterms.modified'].filter((n) => d.metas.some((m) => m.name === n && m.content.trim()));
  const citationTags = ['citation_title', 'citation_author', 'citation_publication_date'].filter((n) => d.metas.some((m) => m.name === n && m.content.trim()));
  if (prov.length >= 1) rep.pass('seo.geo.provenance', `Köken zaman etiketleri (${prov.join(', ')})`);
  else rep.info('seo.geo.provenance', 'Dublin Core köken etiketleri (dcterms.issued / dcterms.modified) eklenmesi AI atıflarını güçlendirir');

  if (isArticle) {
    if (citationTags.length >= 2) rep.pass('seo.geo.citation-meta', `Akademik/AI alıntı etiketleri mevcut (${citationTags.length}/3)`);
    else rep.info('seo.geo.citation-meta', 'Makale/haberlerde citation_title, citation_author ve citation_publication_date AI kaynak göstermesini netleştirir');
  }

  if (d.chunkIds > 0) rep.pass('seo.geo.chunks', `${d.chunkIds} data-chunk-id bölümü`);
  else rep.warn('seo.geo.chunks', 'data-chunk-id yok — RAG bölümleme sınırları belirsiz');

  if (d.heroAnswer) {
    const w = d.heroAnswer.words;
    if (w < 29 || w > 80) rep.warn('seo.geo.hero-answer', `Hero answer ${w} kelime (29–80 olmalı)`);
    else rep.pass('seo.geo.hero-answer', `Hero answer ${w} kelime`);
  } else rep.info('seo.geo.hero-answer', 'hero-answer bloğu yok (AEO)');

  if (ctx.jsonld.length) {
    const blob = ctx.jsonld.map((b) => b.raw).join('\n') + '\n' + d.anchors.map((a) => a.href).join('\n');
    if (/wikidata\.org\/(wiki|entity)\/Q\d+/i.test(blob)) rep.pass('seo.geo.wikidata', 'Wikidata QID bağlı');
    else rep.warn('seo.geo.wikidata', 'Wikidata QID bağlantısı yok (sameAs) — varlık konsensüsü eksik');
    if (!/kgmid=|google\.com\/kg\/|["']\/[mg]\/[0-9a-z_]{2,}["']|kg:\/[mg]\//i.test(blob)) rep.info('seo.geo.kg-mid', 'Google Knowledge Graph MID bağı yok');

    if (isArticle) {
      const arts = collectArticles(ctx.nodes);
      const richArt = arts.some((a) => a.about || a.keywords || a.wordCount);
      if (richArt) rep.pass('seo.geo.entity-context', 'Article/NewsArticle varlık bağlamı (about/keywords/wordCount) tanımlı');
      else rep.info('seo.geo.entity-context', 'NewsArticle şemasına about (konum/kategori), keywords ve wordCount eklenmesi AI alıntı doğruluğunu artırır');
    }
  }

  if (ctx.isUrl && (ctx.args.only && String(ctx.args.only).includes('geo'))) {
    try {
      const plug = await net.get(ctx.origin + '/.well-known/ai-plugin.json', { timeout: 6000, maxBytes: 128 * 1024 });
      if (plug.status === 200) {
        const j = JSON.parse(plug.body);
        const apiUrl = j && j.api && j.api.url;
        if (apiUrl && /^https?:\/\//i.test(apiUrl)) {
          const oa = await net.get(apiUrl, { timeout: 6000, maxBytes: 256 * 1024 });
          if (oa.status === 200) rep.pass('seo.geo.openapi', `AI eklenti OpenAPI tanımı erişilebilir (${oa.status})`);
          else rep.warn('seo.geo.openapi', `ai-plugin.json → ${apiUrl} HTTP ${oa.status} döndü`);
        }
      }
    } catch { /* ignore */ }
  }
}

module.exports = { name, scope, run };
