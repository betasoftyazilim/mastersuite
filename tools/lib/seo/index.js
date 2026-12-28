'use strict';

/**
 * Registry of SEO check modules. Every module exports { name, scope, run(ctx, report) }:
 *   scope 'page'   — runs on one HTML document (URL or file); also used per file by the directory scan
 *   scope 'origin' — robots.txt / sitemap / llms.txt, needs an http(s) URL
 *   scope 'live'   — real PageSpeed Insights (--live)
 */

const MODULES = {
  html: require('./head'),
  social: require('./social'),
  headings: require('./headings'),
  schema: require('./schema'),
  links: require('./links'),
  vitals: require('./vitals'),
  dom: require('./dom'),
  geo: require('./geo'),
  discover: require('./discover'),
  robots: require('./robots'),
  psi: require('./psi')
};

const PAGE = ['html', 'social', 'headings', 'schema', 'links', 'vitals', 'dom', 'geo', 'discover'];
const ALL = Object.keys(MODULES);

/** Runs the named modules against ctx; a crashing module becomes a SKIPPED row, never a crash. */
async function runModules(ctx, rep, names) {
  if (ctx.isFragment) rep.info('seo.html.fragment', 'Belge parçası (html/head yok) — sayfa düzeyi kontroller atlandı');
  for (const n of names) {
    const mod = MODULES[n];
    if (!mod) continue;
    try { await mod.run(ctx, rep); }
    catch (e) { rep.skipped(`seo.${n}.error`, `Modül hatası: ${String(e && e.message).slice(0, 120)}`); }
  }
}

module.exports = { MODULES, PAGE, ALL, runModules };
