'use strict';

/**
 * Module "discover" — Google Discover & Google Haberler (Google News) teknik ve E-E-A-T denetimi.
 *
 * Google Discover/News kurallari:
 *  - max-image-preview:large (robots meta veya X-Robots-Tag) — Discover buyuk gorsel kartlari icin zorunlu
 *  - En az 1200 px genislikte yuksek cozunurluklu kapak gorseli (SVG/kucuk thumbnail olmamali)
 *  - <link rel="alternate" type="application/rss+xml"> (Discover Takip Et / Follow ve WebSub beslemesi)
 *  - Haber sayfalarinda NewsArticle / ReportageNewsArticle + Person author (url ile) + NewsMediaOrganization
 *    (publishingPrinciples, correctionsPolicy, masthead/sameAs)
 *  - Canli URL'lerde (haber/yayinci baglaminda) Googlebot-News erisimi, /news-sitemap.xml (48 saat kurali)
 *    ve RSS icinde WebSub hub bildirimi.
 */

const { trunc, list } = require('./html');
const net = require('./net');

const name = 'discover';
const scope = 'page';

const NEWS_TYPES = new Set(['NewsArticle', 'ReportageNewsArticle', 'OpinionNewsArticle', 'AnalysisNewsArticle', 'BackgroundNewsArticle', 'ReviewNewsArticle']);
const ARTICLE_TYPES = new Set([...NEWS_TYPES, 'Article', 'BlogPosting']);
const ORG_NEWS_TYPES = new Set(['NewsMediaOrganization']);

function hasNewsType(nodes) {
  for (const n of nodes) {
    const ts = [].concat(n['@type'] || []);
    if (ts.some((t) => NEWS_TYPES.has(t) || ORG_NEWS_TYPES.has(t))) return true;
    if (Array.isArray(n['@graph']) && hasNewsType(n['@graph'])) return true;
  }
  return false;
}

function collectNodes(root, out = []) {
  if (!root || typeof root !== 'object') return out;
  if (Array.isArray(root)) { for (const x of root) collectNodes(x, out); return out; }
  if (root['@type']) out.push(root);
  for (const k of Object.keys(root)) {
    if (k[0] !== '@' && root[k] && typeof root[k] === 'object') collectNodes(root[k], out);
    else if (k === '@graph') collectNodes(root[k], out);
  }
  return out;
}

function prop(doc, key) {
  const m = doc.metas.find((x) => (x.property === key || x.name === key) && x.content.trim());
  return m ? m.content.trim() : null;
}

function checkImagePreview(ctx, rep, strict) {
  const d = ctx.doc;
  const headerVal = String((ctx.headers && ctx.headers['x-robots-tag']) || '');
  const metaVals = d.metas
    .filter((m) => (m.name === 'robots' || m.name === 'googlebot' || m.name === 'googlebot-news') && !m.dynamic)
    .map((m) => m.content)
    .join(', ');
  const combined = `${metaVals}, ${headerVal}`.toLowerCase();
  const hasDynamicRobots = d.metas.some((m) => (m.name === 'robots' || m.name === 'googlebot') && m.dynamic);

  if (/max-image-preview\s*:\s*large/.test(combined)) {
    rep.pass('seo.discover.image-preview', 'max-image-preview:large aktif (Discover büyük kart uyumlu)');
  } else if (/max-image-preview\s*:\s*(none|standard)/.test(combined)) {
    rep.fail('seo.discover.image-preview', 'max-image-preview kısıtlı (none/standard) — Google Discover büyük görsel kartlarını engeller');
  } else if (hasDynamicRobots && !metaVals.trim()) {
    rep.info('seo.discover.image-preview', 'robots meta dinamik (şablon) — canlıda max-image-preview:large kontrol edin');
  } else {
    (strict ? rep.warn : rep.info)('seo.discover.image-preview', 'max-image-preview:large tanımlı değil — Google Discover büyük kart görünürlüğü için önerilir');
  }
}

function checkHeroImage(ctx, rep, strict) {
  const d = ctx.doc;
  const ogImg = prop(d, 'og:image');
  const ogDyn = d.metas.some((m) => (m.property === 'og:image' || m.name === 'og:image') && m.dynamic);
  if (ogImg && !ogDyn) {
    if (/\.svg(\?|$)/i.test(ogImg)) {
      rep.warn('seo.discover.hero-svg', 'og:image SVG formatında — Google Discover raster (WebP/JPEG ≥1200px) görsel gerektirir');
    } else {
      const w = parseInt(prop(d, 'og:image:width') || '0', 10);
      const h = parseInt(prop(d, 'og:image:height') || '0', 10);
      if (w > 0 && w < 1200) {
        (strict ? rep.warn : rep.info)('seo.discover.hero-width', `og:image genişliği ${w}×${h || '?'}px (<1200px) — Discover büyük kart eşiği en az 1200px genişliktir`);
      } else if (w >= 1200) {
        rep.pass('seo.discover.hero-width', `og:image yüksek çözünürlük (${w}×${h || '?'}px)`);
      }
    }
  }

  const contentImgs = d.images.filter((i) => !i.ariaHidden && !/logo|icon|favicon/i.test(i.src || ''));
  const eagerHigh = contentImgs.some((i) => i.fetchpriority === 'high' && i.loading !== 'lazy');
  if (contentImgs.length) {
    if (eagerHigh) rep.pass('seo.discover.lcp-img', 'Ana görselde fetchpriority="high" ve eager yükleme mevcut');
    else if (strict) rep.info('seo.discover.lcp-img', 'Ana haber görselinde LCP için fetchpriority="high" ve loading="eager" önerilir');
  }
}

function checkRssDiscovery(ctx, rep, strict) {
  const d = ctx.doc;
  const feeds = d.links.filter((l) => l.rels.has('alternate') && (l.type === 'application/rss+xml' || l.type === 'application/atom+xml') && l.href);
  if (feeds.length) {
    rep.pass('seo.discover.rss-link', `RSS/Atom keşif bağı mevcut (${trunc(feeds[0].href, 60)})`);
    return feeds[0].href;
  }
  (strict ? rep.warn : rep.info)('seo.discover.rss-link', '<head> içinde RSS/Atom alternate bağı yok (Google Discover Takip Et / WebSub keşfi için önerilir)');
  return null;
}

function checkNewsSchema(ctx, rep, strict) {
  if (!ctx.jsonld.length) return;
  const nodes = [];
  for (const b of ctx.jsonld) if (b.ok) collectNodes(b.data, nodes);

  const articles = nodes.filter((n) => [].concat(n['@type'] || []).some((t) => ARTICLE_TYPES.has(t)));
  const orgs = nodes.filter((n) => [].concat(n['@type'] || []).some((t) => t === 'Organization' || t === 'NewsMediaOrganization'));

  for (const art of articles) {
    const authors = [].concat(art.author || []).filter(Boolean);
    const hasPersonWithUrl = authors.some((a) => a && typeof a === 'object' && [].concat(a['@type'] || []).includes('Person') && a.url);
    const hasPerson = authors.some((a) => a && typeof a === 'object' && [].concat(a['@type'] || []).includes('Person'));
    if (hasPersonWithUrl) {
      rep.pass('seo.news.author-eeat', 'Haber yazar şeması Person + profil URL ile tanımlı (E-E-A-T)');
    } else if (hasPerson) {
      rep.warn('seo.news.author-eeat', 'NewsArticle author Person ancak profil "url" alanı eksik — yazar biyografi sayfasına bağlayın');
    } else if (authors.length) {
      rep.warn('seo.news.author-eeat', 'NewsArticle author yalnız Organization/metin — E-E-A-T için editör/muhabir Person + url önerilir');
    }

    const dp = String(art.datePublished || '');
    const dm = String(art.dateModified || '');
    const hasTz = /(Z|[+-]\d{2}:?\d{2})$/.test(dp);
    if (dp && hasTz && dm) rep.pass('seo.news.timestamps', 'datePublished (saat dilimli ISO-8601) ve dateModified tanımlı');
    else if (dp) rep.warn('seo.news.timestamps', 'datePublished/dateModified ISO-8601 saat dilimi (+03:00/Z) tam olmalı');

    const imgs = [].concat(art.image || []);
    if (imgs.some((x) => typeof x === 'string' && /[?&]ratio=(1x1|4x3|16x9)\b/i.test(x))) {
      rep.warn('seo.news.fake-ratio', 'Schema image dizisinde sahte ?ratio= parametreleri var — gerçek kırpılmamış URL kullanın');
    }
  }

  if (orgs.length && (strict || articles.length > 0 || orgs.some((o) => [].concat(o['@type'] || []).includes('NewsMediaOrganization')))) {
    const isMediaOrg = orgs.some((o) => [].concat(o['@type'] || []).includes('NewsMediaOrganization'));
    if (isMediaOrg) rep.pass('seo.news.publisher-type', 'NewsMediaOrganization şeması tanımlı');
    else rep.info('seo.news.publisher-type', 'Yayıncı şemasında Organization yerine NewsMediaOrganization önerilir');

    const hasPrinciples = orgs.some((o) => o.publishingPrinciples || o.correctionsPolicy || o.masthead);
    if (hasPrinciples) rep.pass('seo.news.transparency', 'Yayıncı şeffaflık bağları (publishingPrinciples / correctionsPolicy / masthead) mevcut');
    else rep.info('seo.news.transparency', 'NewsMediaOrganization içine publishingPrinciples (/yayin-ilkeleri) ve correctionsPolicy (/duzeltme-politikasi) ekleyin');
  }
}

async function checkLiveNewsSurfaces(ctx, rep, feedHref) {
  const origin = ctx.origin;
  try {
    const rb = await net.get(origin + '/robots.txt', { timeout: 8000, maxBytes: 256 * 1024 });
    if (rb.status === 200) {
      const body = rb.body || '';
      const newsExplicitBlock = /user-agent\s*:\s*googlebot-news[\s\S]*?(?=user-agent\s*:|$)/i.exec(body);
      if (newsExplicitBlock && /^\s*disallow\s*:\s*\/\s*$/im.test(newsExplicitBlock[0])) {
        rep.fail('seo.news.robots', 'robots.txt içinde Googlebot-News tamamen engelli (Disallow: /)');
      } else {
        rep.pass('seo.news.robots', 'Googlebot-News erişimine açık');
      }
      if (/news-sitemap\.xml/i.test(body)) rep.pass('seo.news.robots-sitemap', 'robots.txt doğrudan news-sitemap.xml bildiriyor');
      else rep.info('seo.news.robots-sitemap', 'robots.txt içine doğrudan "Sitemap: .../news-sitemap.xml" satırı eklenmesi önerilir');
    }
  } catch { /* ignore */ }

  try {
    const ns = await net.get(origin + '/news-sitemap.xml', { timeout: 10000, maxBytes: 2 * 1024 * 1024 });
    if (ns.status === 200 && /<news:news\b/i.test(ns.body || '')) {
      const urls = (ns.body.match(/<url>/gi) || []).length;
      const imgs = (ns.body.match(/<image:loc>/gi) || []).length;
      const pubDates = [...ns.body.matchAll(/<news:publication_date>([^<]+)<\/news:publication_date>/gi)].map((m) => Date.parse(m[1])).filter((t) => !Number.isNaN(t));
      const olderThan48h = pubDates.filter((t) => Date.now() - t > 49 * 3600 * 1000).length;
      if (olderThan48h > 0) rep.warn('seo.news.sitemap-48h', `/news-sitemap.xml içinde 48 saatten eski ${olderThan48h} kayıt var (Google News yalnız son 48 saati ister)`);
      else rep.pass('seo.news.sitemap', `/news-sitemap.xml geçerli (${urls} haber, ${imgs} görsel, son 48 saat uyumlu)`);
    } else if (ns.status === 404) {
      rep.info('seo.news.sitemap', '/news-sitemap.xml bulunamadı (haber yayıncıları için önerilir)');
    }
  } catch { /* ignore */ }

  if (feedHref) {
    try {
      const absFeed = new URL(feedHref, origin).toString();
      const rf = await net.get(absFeed, { timeout: 8000, maxBytes: 1024 * 1024 });
      if (rf.status === 200 && /<rss|<feed/i.test(rf.body || '')) {
        if (/rel=["']hub["']/i.test(rf.body)) rep.pass('seo.discover.websub', 'RSS içinde WebSub (PubSubHubbub) hub bildirimi mevcut');
        else rep.info('seo.discover.websub', 'RSS <channel> içine <atom:link rel="hub" href="https://pubsubhubbub.appspot.com/" /> eklenmesi anlık Discover/News taramasını hızlandırır');
      }
    } catch { /* ignore */ }
  }
}

async function run(ctx, rep) {
  if (ctx.isFragment) return;
  const isNewsSite = hasNewsType(ctx.nodes || []) || Boolean(ctx.args.discover) || (ctx.args.only && String(ctx.args.only).includes('discover'));
  checkImagePreview(ctx, rep, isNewsSite);
  checkHeroImage(ctx, rep, isNewsSite);
  const feedHref = checkRssDiscovery(ctx, rep, isNewsSite);
  checkNewsSchema(ctx, rep, isNewsSite);
  if (ctx.isUrl && isNewsSite) {
    await checkLiveNewsSurfaces(ctx, rep, feedHref);
  }
}

module.exports = { name, scope, run };
