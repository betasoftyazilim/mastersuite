'use strict';

/**
 * Module "social" — Open Graph + Twitter Card. Missing social tags never block indexing, so they are WARN at most.
 * (Merges the OG/Twitter halves of opengraph_check.js and seo_html_audit.js.)
 * Twitter falls back to og:* for title/description/image, so those only warn when BOTH are missing.
 */

const { trunc, list, sameUrl } = require('./html');

const name = 'social';
const scope = 'page';

// ogp.me: "The four required properties" are og:title, og:type, og:image, og:url; og:description is optional metadata.
const OG_REQUIRED = ['og:title', 'og:type', 'og:url', 'og:image'];
const TWITTER_CARDS = new Set(['summary', 'summary_large_image', 'app', 'player']);

function run(ctx, rep) {
  if (ctx.isFragment) return;
  const d = ctx.doc;
  const prop = (key) => {
    const m = d.metas.find((x) => (x.property === key || x.name === key) && x.content.trim());
    return m ? m.content.trim() : null;
  };

  // Values that a template echoes (<?= $x ?>, {{ x }}) are only known at render time: present, but never judged by shape.
  const dyn = (key) => d.metas.some((x) => (x.property === key || x.name === key) && x.dynamic);
  const missing = OG_REQUIRED.filter((k) => !prop(k));
  if (missing.length) rep.warn('seo.og.required', `Eksik Open Graph: ${missing.join(', ')}`);
  else rep.pass('seo.og.required', 'og:title/type/url/image tamam');
  if (!prop('og:description')) rep.info('seo.og.description', "og:description yok (önerilir; ogp.me'de zorunlu 4 özellikten biri değil)");

  const img = prop('og:image');
  if (img && dyn('og:image')) rep.info('seo.og.image', 'og:image dinamik (şablon)');
  else if (img) {
    const w = parseInt(prop('og:image:width'), 10);
    const h = parseInt(prop('og:image:height'), 10);
    if (!/^https?:\/\//i.test(img)) rep.warn('seo.og.image', `og:image mutlak URL değil: ${trunc(img, 60)}`);
    else if (/^http:\/\//i.test(img)) rep.warn('seo.og.image', 'og:image http:// — https olmalı');
    else if (w > 0 && h > 0 && (w < 1200 || h < 630)) rep.warn('seo.og.image', `og:image ${w}×${h} (önerilen ≥1200×630)`);
    else rep.pass('seo.og.image', w > 0 && h > 0 ? `${w}×${h}` : 'mutlak https URL');
  }

  const ogUrl = prop('og:url');
  const canon = d.links.find((l) => l.rels.has('canonical') && l.href);
  if (ogUrl && canon && !dyn('og:url') && !canon.dynamic && /^https?:\/\//i.test(ogUrl) && /^https?:\/\//i.test(canon.href)) {
    if (sameUrl(ogUrl, canon.href)) rep.pass('seo.og.url', 'og:url canonical ile aynı');
    else rep.warn('seo.og.url', `og:url canonical'dan farklı: ${trunc(ogUrl, 60)}`);
  }

  if (!prop('og:locale')) {
    const l = (ctx.lang || '').toLowerCase();
    if (l && !l.startsWith('en')) rep.warn('seo.og.locale', `og:locale yok (lang="${ctx.lang}" için ör. tr_TR)`);
    else rep.info('seo.og.locale', 'og:locale yok');
  }
  if (!prop('og:site_name')) rep.info('seo.og.site-name', 'og:site_name yok');

  if (prop('og:type') === 'article') {
    const noTime = ['article:published_time', 'article:modified_time'].filter((k) => !prop(k));
    if (noTime.length) rep.warn('seo.og.article', `og:type=article için eksik: ${noTime.join(', ')}`);
    else rep.pass('seo.og.article', 'article zaman damgaları var');
  }

  const card = prop('twitter:card');
  if (!card) rep.warn('seo.twitter.card', 'twitter:card yok');
  else if (dyn('twitter:card')) rep.info('seo.twitter.card', 'twitter:card dinamik (şablon)');
  else if (!TWITTER_CARDS.has(card)) rep.warn('seo.twitter.card', `Geçersiz twitter:card değeri: ${trunc(card, 30)}`);
  else rep.pass('seo.twitter.card', card);

  const noFallback = ['title', 'description', 'image'].filter((k) => !prop('twitter:' + k) && !prop('og:' + k));
  if (noFallback.length) rep.warn('seo.twitter.fallback', `twitter:/og: karşılığı olmayan: ${list(noFallback, 3)}`);
}

module.exports = { name, scope, run };
