'use strict';

/**
 * tools/seotools/index.js — Unified Google SEO & Advanced SEOTools Suite (28 Modüler Araç)
 */

const advertools = require('./advertools');
const lighthouse = require('./lighthouse');
const goaccess = require('./goaccess');
const extruct = require('./extruct');
const gsc = require('./gsc');
const serp = require('./serp');
const trafilatura = require('./trafilatura');
const broken_links = require('./broken_links');
const redirects = require('./redirects');
const indexnow = require('./indexnow');
const hreflang = require('./hreflang');
const canonical = require('./canonical');
const headings = require('./headings');
const images = require('./images');
const security_headers = require('./security_headers');
const sitemap_generator = require('./sitemap_generator');
const llms_txt = require('./llms_txt');
const readability = require('./readability');
const keywords = require('./keywords');
const geo_aeo = require('./geo_aeo');
const ping = require('./ping');
const snippet_optimizer = require('./snippet_optimizer');
const low_hanging_fruits = require('./low_hanging_fruits');
const information_gain = require('./information_gain');
const topic_cluster = require('./topic_cluster');
const serp_score_booster = require('./serp_score_booster');
const dwell_time_optimizer = require('./dwell_time_optimizer');
const entity_graph = require('./entity_graph');
const discover_news = require('./discover_news');

module.exports = {
  advertools,
  lighthouse,
  goaccess,
  extruct,
  gsc,
  serp,
  trafilatura,
  broken_links,
  redirects,
  indexnow,
  hreflang,
  canonical,
  headings,
  images,
  security_headers,
  sitemap_generator,
  llms_txt,
  readability,
  keywords,
  geo_aeo,
  ping,
  snippet_optimizer,
  low_hanging_fruits,
  information_gain,
  topic_cluster,
  serp_score_booster,
  dwell_time_optimizer,
  entity_graph,
  discover_news
};
