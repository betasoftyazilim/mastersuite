'use strict';

/**
 * Module "geo" — generative / answer-engine signals of the project's Engine V3 mandate (LLMO, AEO, RAG, provenance,
 * entity consensus). Merges the page-level parts of audit_engine_v3.js, dom_utf8_full_test.js and
 * seo-folder-scanner.js. These are project conventions, not indexing requirements: WARN at most, and the
 * more speculative ones (markdown alternate, C2PA, hero answer, Google MID) are INFO only.
 * The hard-coded Betasoft Wikidata QID of the old dom test was dropped; any wikidata.org/wiki/Q… link counts.
 */

const { list } = require('./html');

const name = 'geo';
const scope = 'page';

function run(ctx, rep) {
  if (ctx.isFragment) return;
  const d = ctx.doc;

  const described = d.links.some((l) => l.rels.has('describedby') && /llms\.txt/i.test(l.href));
  if (described) rep.pass('seo.geo.llms-link', 'rel="describedby" → llms.txt');
  else rep.warn('seo.geo.llms-link', 'rel="describedby" → /llms.txt keşif bağı yok (LLMO)');

  if (d.links.some((l) => l.rels.has('alternate') && l.type === 'text/markdown')) rep.pass('seo.geo.markdown-alt', 'rel="alternate" type="text/markdown"');
  else rep.info('seo.geo.markdown-alt', 'Markdown alternatif sürüm bağlantısı yok');

  const prov = ['c2pa-manifest', 'dcterms.issued'].filter((n) => d.metas.some((m) => m.name === n));
  if (prov.length === 2) rep.pass('seo.geo.provenance', 'c2pa-manifest + dcterms.issued');
  else rep.info('seo.geo.provenance', `Köken işaretleri eksik: ${list(['c2pa-manifest', 'dcterms.issued'].filter((n) => !prov.includes(n)), 2)}`);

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
  }
}

module.exports = { name, scope, run };
