'use strict';

/**
 * Module "schema" — JSON-LD / Schema.org structured data.
 * Merges seo_schema_check.js (Google Rich Results rules), schema_validator.js (@graph/@id integrity, policy risks)
 * and the JSON-LD parsing parts of audit_engine_v3.js / dom_utf8_full_test.js.
 *
 * Severity: invalid JSON, missing @context/@type, properties Google lists as REQUIRED for a rich result, fake/impossible
 * ratings and invalid offers are FAIL ("Rich Result verilmez"). Recommended properties and policy smells are WARN.
 * Project-mandated extras that Google does not require (Organization name/url, Article headline/datePublished ...) are
 * a separate WARN row tagged "proje kuralı". FAQPage / HowTo / Question / Answer no longer produce a Google rich result
 * (FAQ: removed May 2026; HowTo: not in the gallery), so their field checks are INFO (semantic / AEO value only).
 * Real-review verification can only be done by a human: MANUAL. Nested nodes (inline Offer, AggregateRating,
 * Question ...) are checked too, not only top-level @graph nodes. A block that contains template syntax (<?= ?>,
 * {{ }}) cannot be parsed before rendering and is reported as INFO.
 */

const { trunc, list } = require('./html');

const name = 'schema';
const scope = 'page';

const LOCAL_BUSINESS = new Set(['LocalBusiness', 'Restaurant', 'Store', 'Hotel', 'FoodEstablishment', 'MedicalBusiness', 'ProfessionalService', 'HealthAndBeautyBusiness', 'AutomotiveBusiness', 'Dentist', 'LegalService', 'RealEstateAgent', 'TravelAgency', 'HomeAndConstructionBusiness', 'FinancialService', 'LodgingBusiness', 'EntertainmentBusiness', 'SportsActivityLocation', 'Physician', 'Hospital', 'Pharmacy', 'Bakery', 'CafeOrCoffeeShop', 'BarOrPub']);
const ORG_ALIASES = new Set(['Corporation', 'NGO', 'OnlineStore', 'EducationalOrganization', 'GovernmentOrganization', 'SportsOrganization', 'NewsMediaOrganization']);
const ARTICLE_ALIASES = new Set(['TechArticle', 'Report', 'ScholarlyArticle', 'ReportageNewsArticle', 'OpinionNewsArticle', 'AnalysisNewsArticle', 'BackgroundNewsArticle', 'ReviewNewsArticle']);
const SOFTWARE_ALIASES = new Set(['MobileApplication', 'WebApplication']);
const ENTITY_TYPES = new Set(['Organization', 'Person', 'WebSite', 'LocalBusiness', 'Corporation', 'NewsMediaOrganization']);

// must    = property Google lists as required for the rich result  -> FAIL when missing
// project = project-mandated, not required by Google                -> WARN "(proje kuralı)"
// should  = recommended property                                    -> WARN when missing
// legacy  = type without a Google rich result today                 -> INFO only
const RULES = {
  Organization: { must: [], project: ['name', 'url'], should: ['logo', 'sameAs'] },
  WebSite: { must: ['name', 'url'], should: ['potentialAction'] },
  WebPage: { must: [], project: ['name'], should: ['url', 'isPartOf'] },
  BreadcrumbList: { must: ['itemListElement'], should: [] }, // position / name / item are checked structurally (WARN)
  Product: { must: ['name'], should: ['image', 'description', 'offers', 'brand'] }, // + one of offers|review|aggregateRating
  Offer: { must: ['price'], project: ['priceCurrency'], should: ['availability', 'url', 'priceValidUntil'] },
  AggregateOffer: { must: ['lowPrice', 'priceCurrency'], should: ['highPrice', 'offerCount'] },
  SoftwareApplication: { must: ['name'], project: ['applicationCategory'], should: ['operatingSystem'] }, // + offers.price and aggregateRating|review
  Service: { must: ['name'], should: ['provider', 'areaServed', 'serviceType'] },
  Article: { must: [], project: ['headline', 'datePublished'], should: ['image', 'author', 'publisher', 'dateModified'] },
  LocalBusiness: { must: ['name', 'address'], should: ['telephone', 'openingHoursSpecification', 'geo'] },
  ImageObject: { must: ['url'], should: ['width', 'height'] },
  AggregateRating: { must: ['ratingValue', 'ratingCount'], should: [] }, // bestRating defaults to 5; out-of-range values are caught by the rating policy check
  Review: { must: ['reviewRating', 'author'], should: [] },
  Event: { must: ['name', 'startDate', 'location'], should: ['endDate', 'image', 'offers'] }, // location must carry an address (checked below)
  Recipe: { must: ['name', 'image'], project: ['recipeIngredient', 'recipeInstructions'], should: ['totalTime', 'recipeYield'] },
  VideoObject: { must: ['name', 'thumbnailUrl', 'uploadDate'], should: ['contentUrl', 'description', 'duration'] },
  FAQPage: { legacy: true, must: ['mainEntity'] },
  Question: { legacy: true, must: ['name', 'acceptedAnswer'] },
  Answer: { legacy: true, must: ['text'] },
  HowTo: { legacy: true, must: ['name', 'step'] }
};
// A required property may be satisfied by an equivalent one.
const ALT = {
  'Offer.price': ['price', 'priceSpecification'],
  'ImageObject.url': ['url', 'contentUrl'],
  'AggregateRating.ratingCount': ['ratingCount', 'reviewCount'],
  'VideoObject.contentUrl': ['contentUrl', 'embedUrl']
};
const DATE_KEYS = ['datePublished', 'dateModified', 'startDate', 'endDate', 'uploadDate'];
const ISO_DATE = /^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;
const PLACEHOLDER = /(example\.(com|org)|yourdomain|placeholder|lorem|\{\{|xxx+)/i;
const MAX_NODES = 3000;
const LEGACY_NOTE = 'Google artık FAQ/HowTo zengin sonucu göstermiyor; işaretleme yalnız anlamsal/AEO değeri taşır';

function typeList(node) {
  const t = node && node['@type'];
  return (Array.isArray(t) ? t : [t]).filter((x) => typeof x === 'string' && x);
}
function ruleKey(t) {
  if (LOCAL_BUSINESS.has(t)) return 'LocalBusiness';
  if (ORG_ALIASES.has(t)) return 'Organization';
  if (ARTICLE_ALIASES.has(t) || t === 'BlogPosting' || t === 'NewsArticle') return 'Article';
  if (SOFTWARE_ALIASES.has(t)) return 'SoftwareApplication';
  return t;
}
function has(node, key) {
  const v = node[key];
  if (v === undefined || v === null || v === '') return false;
  if (Array.isArray(v)) return v.length > 0 && v.some((x) => x !== '' && x != null);
  if (typeof v === 'object') return Object.keys(v).length > 0;
  return true;
}
function hasField(node, type, field) {
  const alts = ALT[type + '.' + field];
  return (alts || [field]).some((f) => has(node, f));
}
function num(v) {
  if (typeof v === 'number') return v;
  if (typeof v === 'string' && /^-?\d+([.,]\d+)?$/.test(v.trim())) return Number(v.trim().replace(',', '.'));
  return NaN;
}
function isRef(o) { const k = Object.keys(o); return k.length > 0 && k.every((x) => x === '@id'); }
const objects = (v) => [].concat(v === undefined || v === null ? [] : v).filter((x) => x && typeof x === 'object');

/** Depth-first walk over every JSON object reachable from `root`; visit(obj, {types, parentTypes, parentNode, key}). */
function walk(root, visit, state) {
  const go = (value, parentTypes, parentNode, key, depth) => {
    if (state.count > MAX_NODES || depth > 12) return;
    if (Array.isArray(value)) { for (const v of value) go(v, parentTypes, parentNode, key, depth + 1); return; }
    if (!value || typeof value !== 'object') return;
    state.count++;
    const types = typeList(value);
    visit(value, { types, parentTypes, parentNode, key });
    const nextTypes = types.length ? types : parentTypes;
    const nextNode = types.length ? value : parentNode;
    for (const k of Object.keys(value)) if (k[0] !== '@') go(value[k], nextTypes, nextNode, k, depth + 1);
  };
  go(root, [], null, '', 0);
}

/** One-line description of a JSON-LD syntax error, with a hint when the block looks cut off (unescaped </script>). */
function syntaxHint(b, ctx) {
  const open = (b.raw.match(/\{/g) || []).length;
  const close = (b.raw.match(/\}/g) || []).length;
  const pos = /position (\d+)/.exec(b.error || '');
  const atEnd = pos && Number(pos[1]) >= b.raw.length - 2;
  const cutOff = open > close || atEnd || /end of (JSON|data)|Unterminated|Unexpected end/i.test(b.error || '');
  return `satır ${ctx.doc.lineOf(b.start)}: ${trunc(b.error, 80)}${cutOff ? ' [blok kesik: kaçışsız </script> olabilir → "<\\/script>"]' : ''}`;
}

/** Event.location must be a Place with an address (string or PostalAddress) or a VirtualLocation with a url. */
function eventLocationOk(node) {
  return objects(node.location).some((l) => {
    if (typeList(l).includes('VirtualLocation')) return has(l, 'url');
    return has(l, 'address');
  });
}

/** SoftwareApplication rich result: offers.price plus aggregateRating or review (besides the name). */
function softwareMissing(node) {
  const out = [];
  if (!objects(node.offers).some((o) => has(o, 'price') || has(o, 'priceSpecification'))) out.push('offers.price');
  if (!has(node, 'aggregateRating') && !has(node, 'review')) out.push('aggregateRating|review');
  return out;
}

function run(ctx, rep) {
  const blocks = ctx.jsonld;
  if (!blocks.length) {
    if (!ctx.isFragment) rep.warn('seo.schema.present', 'JSON-LD bloğu yok (<script type="application/ld+json">)');
    return;
  }
  rep.pass('seo.schema.present', `${blocks.length} JSON-LD bloğu`);

  // ---- syntax ----
  const bad = blocks.filter((b) => !b.ok);
  const badStatic = bad.filter((b) => !b.dynamic);
  const badDynamic = bad.filter((b) => b.dynamic);
  if (badStatic.length) rep.fail('seo.schema.syntax', `${badStatic.length}/${blocks.length} blok geçersiz JSON — ${list(badStatic, 2, (b) => syntaxHint(b, ctx))}`);
  else if (badDynamic.length) rep.info('seo.schema.syntax', `${badDynamic.length}/${blocks.length} blok şablon değeri içeriyor (<?= ... ?> / {{ ... }}) — render edilmeden JSON olarak ayrıştırılamaz; yayındaki sayfada denetleyin`);
  else rep.pass('seo.schema.syntax', `${blocks.length} blok geçerli JSON`);
  const unescaped = blocks.filter((b) => b.ok && /<!--|<script/i.test(b.raw));
  if (unescaped.length) rep.warn('seo.schema.escape', `${unescaped.length} blokta ham "<!--" / "<script" var — "<\\/" ve "<\\!--" ile kaçırın`);

  // ---- @context ----
  const ctxProblems = [];
  for (const b of blocks) {
    if (!b.ok) continue;
    for (const top of Array.isArray(b.data) ? b.data : [b.data]) {
      if (!top || typeof top !== 'object') continue;
      if (top['@context'] === undefined) ctxProblems.push({ fail: true, msg: `blok #${b.index + 1}: @context yok` });
      else if (!/schema\.org/i.test(JSON.stringify(top['@context']))) ctxProblems.push({ fail: false, msg: `blok #${b.index + 1}: @context schema.org değil (${trunc(JSON.stringify(top['@context']), 40)})` });
    }
  }
  if (ctxProblems.some((p) => p.fail)) rep.fail('seo.schema.context', list(ctxProblems.map((p) => p.msg), 3));
  else if (ctxProblems.length) rep.warn('seo.schema.context', list(ctxProblems.map((p) => p.msg), 3));
  else rep.pass('seo.schema.context', 'schema.org @context');

  const nodes = ctx.nodes;
  if (!nodes.length) {
    if (!(badDynamic.length && !badStatic.length)) rep.warn('seo.schema.type', 'JSON-LD ayrıştı ama kullanılabilir @type düğümü yok');
    return;
  }

  // ---- walk everything ----
  // A node DEFINES an @id when it has an @type; a node with an @id and no @type (even with extra keys such as
  // author: {"name": ..., "@id": ...}) is a reference to that definition.
  const state = { count: 0 };
  const typed = []; const definedIds = new Map(); const refIds = [];
  for (const top of nodes) {
    walk(top, (obj, info) => {
      if (obj['@id'] !== undefined) {
        const id = String(obj['@id']);
        if (info.types.length) definedIds.set(id, (definedIds.get(id) || 0) + 1);
        else refIds.push(id);
      }
      if (info.types.length) typed.push({ node: obj, types: info.types, parentTypes: info.parentTypes, parentNode: info.parentNode, key: info.key });
    }, state);
  }
  const noType = nodes.filter((n) => n && typeof n === 'object' && !Array.isArray(n) && !typeList(n).length && !isRef(n));
  if (noType.length) rep.fail('seo.schema.type', `${noType.length} düğümde @type yok`);

  // ---- required / project / recommended properties ----
  const reqMissing = new Map(); const projMissing = new Map(); const shouldMissing = new Map(); const legacyMissing = new Map(); const checked = new Set();
  const note = (map, t, field) => { if (!map.has(t)) map.set(t, new Set()); map.get(t).add(field); };
  for (const { node, types, parentTypes, parentNode } of typed) {
    for (const t of types) {
      const key = ruleKey(t);
      const rule = RULES[key];
      if (rule) {
        if (rule.legacy) {
          for (const f of rule.must) if (!hasField(node, key, f)) note(legacyMissing, t, f);
        } else {
          checked.add(t);
          // Offer.priceCurrency is only REQUIRED for merchant listings (shipping / return policy on the parent Product).
          const merchant = key === 'Offer' && parentNode && (has(parentNode, 'shippingDetails') || has(parentNode, 'hasMerchantReturnPolicy'));
          for (const f of rule.must) if (!hasField(node, key, f)) note(reqMissing, t, f);
          for (const f of rule.project || []) if (!hasField(node, key, f)) note(merchant && f === 'priceCurrency' ? reqMissing : projMissing, t, f);
          for (const f of rule.should) if (!hasField(node, key, f)) note(shouldMissing, t, f);
        }
      }
      if (key === 'Product' && !has(node, 'offers') && !has(node, 'review') && !has(node, 'aggregateRating')) note(reqMissing, t, 'offers|review|aggregateRating');
      if (key === 'SoftwareApplication') for (const f of softwareMissing(node)) note(reqMissing, t, f);
      if (key === 'Event' && has(node, 'location') && !eventLocationOk(node)) note(reqMissing, t, 'location.address');
      if ((key === 'Review' || key === 'AggregateRating') && !parentTypes.length && !has(node, 'itemReviewed')) note(reqMissing, t, 'itemReviewed');
    }
  }
  const fmt = (map) => [...map].map(([t, fs]) => `${t}: ${[...fs].join(', ')}`);
  if (reqMissing.size) rep.fail('seo.schema.required', `Zorunlu alan eksik — Rich Result verilmez → ${list(fmt(reqMissing), 4)}`);
  else if (checked.size) rep.pass('seo.schema.required', `Zorunlu alanlar tamam (${list([...checked], 5)})`);
  if (projMissing.size) rep.warn('seo.schema.project', `Proje kuralı (Google zorunlu tutmuyor) eksik → ${list(fmt(projMissing), 4)}`);
  if (shouldMissing.size) rep.warn('seo.schema.recommended', `Önerilen alan eksik → ${list(fmt(shouldMissing), 4)}`);
  if (legacyMissing.size) rep.info('seo.schema.legacy', `${list(fmt(legacyMissing), 4)} — ${LEGACY_NOTE}`);

  // ---- @id integrity ----
  const dupIds = [...definedIds].filter(([, c]) => c > 1).map(([id]) => id);
  if (dupIds.length) rep.warn('seo.schema.id-unique', `Tekrar eden @id: ${list(dupIds, 3, (x) => trunc(x, 50))}`);
  const unresolved = [...new Set(refIds)].filter((ref) => {
    if (definedIds.has(ref)) return false;
    if (ref.indexOf('#') === -1) return false; // external entity reference — cannot be verified offline
    if (ref[0] === '#') return ![...definedIds.keys()].some((k) => k.endsWith(ref));
    return true;
  });
  if (unresolved.length) rep.warn('seo.schema.id-ref', `Çözülemeyen @id referansı: ${list(unresolved, 3, (x) => trunc(x, 50))}`);

  // ---- structural: FAQ (legacy, INFO) + breadcrumb (WARN) ----
  const faqProblems = []; const bcProblems = [];
  for (const { node, types } of typed) {
    if (types.includes('FAQPage')) {
      const ents = [].concat(node.mainEntity || []);
      ents.forEach((q, i) => {
        if (!q || !typeList(q).includes('Question')) faqProblems.push(`mainEntity[${i}] Question değil`);
        else {
          if (!has(q, 'name')) faqProblems.push(`soru #${i + 1} "name" yok`);
          const ans = [].concat(q.acceptedAnswer || [])[0];
          if (!ans || !has(ans, 'text')) faqProblems.push(`soru #${i + 1} acceptedAnswer.text yok`);
        }
      });
    }
    if (types.includes('BreadcrumbList')) {
      const items = [].concat(node.itemListElement || []);
      if (items.length === 1) bcProblems.push('tek öğeli iz (en az 2 öğe gerekir)');
      const pos = [];
      items.forEach((it, i) => {
        const last = i === items.length - 1;
        if (!it || typeof it !== 'object') { bcProblems.push(`öğe #${i + 1} geçersiz`); return; }
        const p = num(it.position);
        if (!Number.isInteger(p)) bcProblems.push(`öğe #${i + 1} sayısal "position" yok`); else pos.push(p);
        if (!has(it, 'name') && !(it.item && typeof it.item === 'object' && has(it.item, 'name'))) bcProblems.push(`öğe #${i + 1} "name" yok`);
        if (!has(it, 'item') && !last) bcProblems.push(`öğe #${i + 1} "item" (URL) yok`);
      });
      if (pos.some((p, i) => i > 0 && p <= pos[i - 1])) bcProblems.push('position sırası artan değil');
    }
  }
  if (faqProblems.length) rep.info('seo.schema.faq', `${list(faqProblems, 3)} — ${LEGACY_NOTE}`);
  if (bcProblems.length) rep.warn('seo.schema.breadcrumb', list(bcProblems, 3));

  // ---- policy: offers ----
  const offerFail = []; const offerWarn = [];
  const now = Date.now();
  for (const { node, types } of typed) {
    if (!types.includes('Offer')) continue;
    const price = node.price !== undefined ? node.price : (node.priceSpecification && node.priceSpecification.price);
    if (price !== undefined) {
      const p = num(price);
      if (Number.isNaN(p)) offerFail.push(`price sayısal değil (${trunc(String(price), 15)})`);
      else if (p < 0) offerFail.push(`price negatif (${p})`);
      else if (p === 0) offerWarn.push('price 0 — ücretsiz ürün değilse hatalı');
    }
    if (node.priceCurrency !== undefined && !/^[A-Z]{3}$/.test(String(node.priceCurrency))) offerFail.push(`priceCurrency ISO 4217 değil (${trunc(String(node.priceCurrency), 10)})`);
    if (node.priceValidUntil && Date.parse(node.priceValidUntil) < now) offerWarn.push(`priceValidUntil geçmişte (${trunc(String(node.priceValidUntil), 12)})`);
  }
  if (offerFail.length) rep.fail('seo.schema.offer', list([...new Set(offerFail)], 3));
  else if (offerWarn.length) rep.warn('seo.schema.offer', list([...new Set(offerWarn)], 3));

  // ---- policy: ratings / reviews ----
  const ratings = typed.filter((t) => t.types.includes('AggregateRating'));
  const reviews = typed.filter((t) => t.types.includes('Review'));
  const ratingFail = []; const selfServing = []; const invisible = [];
  for (const { node, parentTypes } of ratings) {
    const value = num(node.ratingValue);
    const count = num(node.ratingCount !== undefined ? node.ratingCount : node.reviewCount);
    const best = Number.isNaN(num(node.bestRating)) ? 5 : num(node.bestRating);
    const worst = Number.isNaN(num(node.worstRating)) ? 1 : num(node.worstRating);
    if (!(count > 0)) ratingFail.push('ratingCount/reviewCount yok veya 0 — uydurma puan riski');
    if (Number.isNaN(value) || value < worst || value > best) ratingFail.push(`ratingValue ${trunc(String(node.ratingValue), 8)} [${worst}–${best}] aralığında değil`);
    if (parentTypes.some((p) => ruleKey(p) === 'LocalBusiness' || ruleKey(p) === 'Organization')) selfServing.push(parentTypes[0]);
    if (!Number.isNaN(value)) {
      const text = ctx.doc.bodyText;
      const v = String(node.ratingValue);
      if (text && !text.includes(v) && !text.includes(v.replace('.', ','))) invisible.push(v);
    }
  }
  if (ratingFail.length) rep.fail('seo.schema.rating', list([...new Set(ratingFail)], 3));
  if (selfServing.length) rep.warn('seo.schema.rating-self', `aggregateRating ${list([...new Set(selfServing)], 2)} üzerinde — Google kendi kendine verilmiş yorumları yok sayar`);
  if (invisible.length) rep.warn('seo.schema.rating-visible', `ratingValue (${list([...new Set(invisible)], 2)}) sayfada görünür metinde yok — işaretleme görünür içerikle eşleşmeli`);
  if (ratings.length || reviews.length) rep.manual('seo.schema.rating-verify', 'aggregateRating/review var — gerçek ve görünür müşteri yorumlarıyla desteklendiğini elle doğrulayın');

  // ---- policy: sameAs ----
  const badSame = [];
  for (const { node } of typed) {
    if (!has(node, 'sameAs')) continue;
    for (const s of [].concat(node.sameAs)) {
      if (typeof s !== 'string' || !/^https?:\/\/[^/\s]+\.[^/\s]+/.test(s) || PLACEHOLDER.test(s)) badSame.push(trunc(JSON.stringify(s), 40));
    }
  }
  if (badSame.length) rep.warn('seo.schema.sameas', `Geçersiz/placeholder sameAs: ${list(badSame, 3)}`);

  // ---- dates ----
  const dateProblems = [];
  for (const { node } of typed) {
    for (const k of DATE_KEYS) {
      if (node[k] === undefined) continue;
      const v = String(node[k]);
      if (!ISO_DATE.test(v) || Number.isNaN(Date.parse(v))) dateProblems.push(`${k} ISO-8601 değil (${trunc(v, 20)})`);
      else if (Date.parse(v) > now + 86400000 && (k === 'datePublished' || k === 'dateModified')) dateProblems.push(`${k} gelecekte (${trunc(v, 20)})`);
    }
    if (node.datePublished && node.dateModified && Date.parse(node.dateModified) < Date.parse(node.datePublished)) dateProblems.push('dateModified < datePublished');
  }
  if (dateProblems.length) rep.warn('seo.schema.dates', list([...new Set(dateProblems)], 3));

  // ---- entity + summary ----
  const allTypes = [...new Set(typed.flatMap((t) => t.types))];
  if (!allTypes.some((t) => ENTITY_TYPES.has(ruleKey(t)) || ENTITY_TYPES.has(t))) rep.warn('seo.schema.entity', 'Organization/Person/WebSite/LocalBusiness varlığı yok (taban blok beklenir)');
  rep.info('seo.schema.types', `Tipler: ${list(allTypes.sort(), 20)}`);
}

module.exports = { name, scope, run, RULES };
