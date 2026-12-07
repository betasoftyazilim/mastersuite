#!/usr/bin/env node
'use strict';

/**
 * ui.js — ONE UI audit (merges ui_audit.js + ui_bootstrap_lint.js + ui_color_typography_audit.js +
 * content_humanness_check.js; everything runs in-process, no child processes).
 *
 *   node tools/ui.js <file-or-dir> [--only bootstrap,color,content] [--stdin] [--json] [--verbose]
 *
 *   bootstrap  Bootstrap 5 structure: jQuery, Bootstrap-4 data-* attributes, CDN assets, .row needs a .container
 *              ancestor and direct .col children, .col needs a .row parent (html/htm/php/phtml/twig; PHP blocks blanked).
 *   color      WCAG contrast for every rule/inline style that sets BOTH color and background (var(--x) resolved),
 *              plus palette size, design-token ratio, font-family / font-size counts (html/php/css).
 *   content    AI-cliche phrases, repeated phrases, sentence-length uniformity, repeated sentence openers
 *              (txt/md/html visible text). `--stdin` (or file `-`) reads the text from stdin - the MCP server pipes into it.
 *
 * Default checks: bootstrap+color for markup/CSS (directories too), content for .txt/.md files and stdin.
 * Exit: 0 = no FAIL, 1 = at least one FAIL, 2 = usage error.
 * HONEST LIMITS: the CSS cascade is not evaluated (contrast is checked per rule / inline style where both colours
 * are set together); the content check is a structural heuristic, not an AI-detector score.
 */

const fs = require('fs');
const path = require('path');
const { parseArgs, walk, isBinary, emit } = require('./lib/common');
const { makeReport } = require('./lib/report');
const { argvWithValues, relForFilter } = require('./scan');
const F = require('./lib/filters');
const H = require('./lib/html_walker');
const CC = require('./lib/color_contrast');
const CP = require('./lib/content_patterns');

const CHECKS = ['bootstrap', 'color', 'content'];
const HTML_EXT = ['.html', '.htm', '.php', '.phtml', '.twig', '.eta', '.ejs', '.njk', '.hbs'];
const EXTS = { bootstrap: HTML_EXT, color: [...HTML_EXT, '.css'], content: ['.txt', '.md', '.html', '.htm'] };
const MAX_ROWS = 10;
const USAGE = 'Usage: node tools/ui.js <file-or-dir> [--only bootstrap,color,content] [--stdin] [--include-generated] [--json] [--verbose]   (text: --stdin or "-")';

const blankKeepLines = (m) => m.replace(/[^\n]/g, ' ');
const lineStartsOf = (s) => { const a = [0]; for (let i = 0; i < s.length; i++) if (s.charCodeAt(i) === 10) a.push(i + 1); return a; };
function lineIn(starts, idx) {
  let lo = 0, hi = starts.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= idx) lo = mid; else hi = mid - 1; }
  return lo + 1;
}

/** Row emitter with a per-rule/per-file cap so one broken template cannot flood the report. */
function makeEmitter(rep) {
  const counts = new Map(), hidden = new Map();
  const add = (level, id, file, msg) => {
    const k = id + '\u0000' + file;
    const n = (counts.get(k) || 0) + 1;
    counts.set(k, n);
    if (n <= MAX_ROWS) rep[level](id, msg); else hidden.set(k, (hidden.get(k) || 0) + 1);
  };
  const flush = () => { for (const [k, n] of hidden) { const [id, file] = k.split('\u0000'); rep.warn(id, `${file}: +${n} daha (${id})`); } };
  return { add, flush };
}

// ------------------------------------------------------------------------------------------------ bootstrap
const isColClass = (c) => /^col(?:-(?:sm|md|lg|xl|xxl))?(?:-(?:\d{1,2}|auto))?$/.test(c);
const isContainer = (c) => /^container(?:-(?:fluid|sm|md|lg|xl|xxl))?$/.test(c);
const CDN_RE = /<(?:link|script)\b[^>]+(?:href|src)\s*=\s*["']([^"']*(?:cdn\.jsdelivr\.net|stackpath\.bootstrapcdn\.com|maxcdn\.bootstrapcdn\.com|cdnjs\.cloudflare\.com|unpkg\.com)[^"']*bootstrap[^"']*)["']/gi;

function lintBootstrap(rel, raw, E, agg) {
  const html = H.blankPhp(raw).replace(/<!--[\s\S]*?-->/g, blankKeepLines);
  const starts = lineStartsOf(html);
  const isDoc = /<html[\s>]|<body[\s>]|<!doctype/i.test(html);

  const jq = /<script\b[^>]*\bsrc\s*=\s*["']([^"']*jquery[^"']*)["']/i.exec(html);
  if (jq) E.add('fail', 'JQUERY', rel, `${rel}:${lineIn(starts, jq.index)} — jQuery loaded (${jq[1]}) - Bootstrap 5 is vanilla JS, drop jQuery`);
  else {
    const inline = [...html.matchAll(/<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi)].map((m) => m[1]).join('\n');
    if (/(?<![\w$.])(?:jQuery\s*\(|\$\s*\(\s*(?:document|window|function|["'`#.]))/.test(inline)) E.add('warn', 'JQUERY-USAGE', rel, `${rel} — inline script uses jQuery ($(...) / jQuery(...)); jQuery is banned with Bootstrap 5`);
  }

  const legacy = [...html.matchAll(/\sdata-(toggle|target|dismiss|ride|slide|spy|parent)\s*=/gi)];
  if (legacy.length) {
    const names = [...new Set(legacy.map((m) => 'data-' + m[1].toLowerCase()))].join(', ');
    E.add('fail', 'LEGACY-DATA-ATTR', rel, `${rel}:${lineIn(starts, legacy[0].index)} — ${legacy.length} Bootstrap 4 attribute(s) (${names}) - Bootstrap 5 needs data-bs-*`);
  }

  CDN_RE.lastIndex = 0;
  const cdn = CDN_RE.exec(html);
  if (cdn) E.add('warn', 'CDN-ASSET', rel, `${rel}:${lineIn(starts, cdn.index)} — Bootstrap loaded from a CDN (${cdn[1]}) - project standard is local assets only`);

  H.walk(H.parse(html), (node) => {
    const cls = H.classList(node);
    if (cls.includes('row')) {
      agg.rows++;
      if (!H.ancestors(node).some((a) => H.classList(a).some(isContainer))) {
        agg.violations++;
        E.add(isDoc ? 'fail' : 'warn', 'ROW-NO-CONTAINER', rel, `${rel}:${node.line} — .row has no .container/.container-fluid ancestor${isDoc ? '' : ' (fragment: the including layout may provide it)'}`);
      }
      for (const child of node.children) {
        const cc = H.classList(child);
        // Sablon ifadesi (<%= %>, <?= ?>, {{ }}, {% %}) iceren class degeri calisma aninda belirlenir: statik denetim yapilamaz.
        const dynamic = cc.some((c) => /<[%?]|[%?]>|\{\{|\}\}|\{%|%\}/.test(c));
        if (!dynamic && !cc.some(isColClass) && !cc.includes('w-100')) {
          agg.violations++;
          E.add('fail', 'ROW-WRAPPER', rel, `${rel}:${child.line} — .row has a direct child that is not a .col-* (<${child.tag} class="${cc.join(' ')}">) - no wrapper between .row and its columns`);
        }
      }
    } else if (cls.some(isColClass) && node.parent && node.parent.tag !== '#root' && !H.classList(node.parent).includes('row')) {
      agg.violations++;
      E.add('warn', 'COL-NO-ROW', rel, `${rel}:${node.line} — .${cls.find(isColClass)} is not a direct child of a .row (parent <${node.parent.tag} class="${H.classList(node.parent).join(' ')}">)`);
    }
  });
}

// ------------------------------------------------------------------------------------------------ color / typography
const COLOR_LITERAL = /#[0-9a-fA-F]{3,8}\b|\brgba?\([^)]*\)|\bhsla?\([^)]*\)/g;
const EXEMPT_SELECTOR = /:disabled|\[disabled\]|\.disabled|placeholder|visually-hidden|sr-only/i;

function stripComments(css) { return css.replace(/\/\*[\s\S]*?\*\//g, blankKeepLines); }

function splitDecls(body) {
  const out = []; let depth = 0, quote = '', cur = '';
  for (const ch of body) {
    if (quote) { cur += ch; if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") { quote = ch; cur += ch; continue; }
    if (ch === '(') depth++; else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ';' && depth === 0) { out.push(cur); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((d) => { const i = d.indexOf(':'); return i < 0 ? null : [d.slice(0, i).trim().toLowerCase(), d.slice(i + 1).trim()]; }).filter(Boolean);
}

function parseBlocks(css) {
  const text = stripComments(css);
  const starts = lineStartsOf(text);
  const out = []; const re = /([^{}]+)\{([^{}]*)\}/g; let m;
  while ((m = re.exec(text))) {
    const selector = m[1].split(';').pop().trim().replace(/\s+/g, ' ');
    if (!selector || /^(?:\d+%|from|to)(?:\s*,\s*(?:\d+%|from|to))*$/i.test(selector) || selector.startsWith('@font-face') || selector.startsWith('@page')) continue;
    out.push({ selector, decls: splitDecls(m[2]), line: lineIn(starts, m.index + Math.max(0, m[1].search(/\S/))) });
  }
  return out;
}

/** html with everything outside <style> blanked (positions and lines preserved). */
function styleView(html) {
  const arr = html.split('').map((c) => (c === '\n' ? '\n' : ' '));
  const re = /<style\b[^>]*>([\s\S]*?)<\/style>/gi; let m;
  while ((m = re.exec(html))) {
    const start = m.index + m[0].indexOf('>') + 1;
    for (let i = 0; i < m[1].length; i++) arr[start + i] = html[start + i];
  }
  return arr.join('');
}

function resolveVars(value, vars) {
  let v = value;
  for (let i = 0; i < 4 && /var\(/.test(v); i++) {
    v = v.replace(/var\(\s*(--[\w-]+)\s*(?:,\s*([^)]*))?\)/g, (all, name, fb) => (vars.has(name) ? vars.get(name) : (fb || '')));
  }
  return v;
}

function firstColor(value) {
  if (!value || /gradient\(|image-set\(/i.test(value)) return null;
  for (const t of value.match(/\b(?:rgba?|hsla?)\([^)]*\)|#[0-9a-fA-F]+|[a-zA-Z]+/g) || []) {
    const c = CC.parseColor(t);
    if (c) return { raw: t.toLowerCase(), c };
  }
  return null;
}

function fontPx(value) {
  const m = /^([\d.]+)(px|rem|em|pt)\b/i.exec(value || '');
  if (!m) return null;
  const n = parseFloat(m[1]);
  return { px: m[2].toLowerCase() === 'px' ? n : m[2].toLowerCase() === 'pt' ? n * 1.333 : n * 16, label: (m[1] + m[2]).toLowerCase() };
}

const normColor = (c) => (/^#[0-9a-f]{3}$/i.test(c) ? '#' + c.slice(1).split('').map((x) => x + x).join('') : c).toLowerCase().replace(/\s+/g, '');

function collectRules(file, raw) {
  if (/\.css$/i.test(file)) return { blocks: parseBlocks(raw), inline: [] };
  const html = H.blankPhp(raw);
  const blocks = parseBlocks(styleView(html));
  const starts = lineStartsOf(html);
  const inline = [];
  const re = /\bstyle\s*=\s*(?:"([^"]*)"|'([^']*)')/gi; let m;
  while ((m = re.exec(html))) inline.push({ selector: 'style=""', decls: splitDecls(m[1] !== undefined ? m[1] : m[2]), line: lineIn(starts, m.index) });
  return { blocks, inline };
}

function auditColor(files, E, rep) {
  const parsed = files.map((f) => ({ f, ...collectRules(f.rel, f.raw) }));
  const vars = new Map();
  for (const p of parsed) {
    for (const b of p.blocks) {
      if (!/^(?::root|html|body)\b/.test(b.selector)) continue;
      for (const [prop, val] of b.decls) if (prop.startsWith('--') && !vars.has(prop)) vars.set(prop, val);
    }
  }
  const st = { colors: new Set(), raw: 0, varUse: 0, defs: 0, families: new Set(), sizes: new Set(), pairs: 0, failed: 0 };

  for (const p of parsed) {
    for (const b of [...p.blocks, ...p.inline]) {
      const last = (...props) => { for (let i = b.decls.length - 1; i >= 0; i--) if (props.includes(b.decls[i][0])) return b.decls[i]; return null; };
      for (const [prop, val] of b.decls) {
        if (prop.startsWith('--')) { if ((val.match(COLOR_LITERAL) || []).length) st.defs++; continue; }
        const lits = val.match(COLOR_LITERAL) || [];
        lits.forEach((c) => st.colors.add(normColor(c)));
        st.raw += lits.length;
        st.varUse += (val.match(/var\(--/g) || []).length;
        if (prop === 'font-family') {
          const fam = val.split(',')[0].replace(/["']/g, '').trim().toLowerCase();
          if (fam && !/^(?:inherit|initial|unset|var\(.*)$/.test(fam)) st.families.add(fam);
        }
        if (prop === 'font-size') { const fs2 = fontPx(val); if (fs2) st.sizes.add(fs2.label); }
      }
      if (EXEMPT_SELECTOR.test(b.selector)) continue;
      const fgD = last('color'), bgD = last('background-color', 'background');
      if (!fgD || !bgD) continue;
      const fg = firstColor(resolveVars(fgD[1], vars)), bg = firstColor(resolveVars(bgD[1], vars));
      if (!fg || !bg) continue;
      const ratio = CC.contrastRatio(fg.c, bg.c);
      if (ratio == null) continue;
      st.pairs++;
      const size = fontPx((last('font-size') || [])[1]);
      const weight = (last('font-weight') || [])[1] || '';
      const large = Boolean(size && (size.px >= 24 || (size.px >= 18.66 && /^(?:bold|bolder|[7-9]00)$/i.test(weight))));
      if (!CC.meetsAA(ratio, large)) {
        st.failed++;
        E.add('fail', 'CONTRAST', p.f.rel, `${p.f.rel}:${b.line} — ${b.selector.slice(0, 40)}: ${fgD[1]} on ${bgD[1].slice(0, 30)} = ${ratio.toFixed(2)}:1 (WCAG AA needs >= ${large ? 3 : 4.5}:1)`);
      }
    }
  }

  if (st.pairs > 0 && st.failed === 0) rep.pass('CONTRAST', `${st.pairs} rule/inline pair(s) with color+background checked, all meet WCAG AA`);
  else if (st.pairs === 0) rep.info('CONTRAST', 'No rule or inline style sets color and background together - nothing to evaluate (cascade is not resolved)');

  rep.info('COLOR-COUNT', `${st.colors.size} distinct raw color literal(s) across ${files.length} file(s)`);
  if (st.colors.size > 15) rep.warn('COLOR-COUNT', `${st.colors.size} distinct raw colors - consolidate into CSS custom properties (design tokens)`);
  else if (st.colors.size > 0) rep.pass('COLOR-COUNT', 'Palette size looks reasonable');

  if (st.varUse + st.raw > 0) {
    const ratio = st.varUse / (st.varUse + st.raw);
    rep.info('DESIGN-TOKENS', `${st.varUse} var(--...) use(s) vs ${st.raw} raw color literal(s) in declarations (${Math.round(ratio * 100)}% token-based), ${st.defs} token definition(s)`);
    if (ratio < 0.3 && st.varUse + st.raw > 5) rep.warn('DESIGN-TOKENS', 'Most colors are raw literals, not custom properties - a theme change would touch every occurrence instead of one :root definition');
  }
  rep.info('FONT-FAMILIES', `${st.families.size} distinct font-family: ${[...st.families].join(', ') || '(none declared)'}`);
  if (st.families.size > 3) rep.warn('FONT-FAMILIES', `${st.families.size} font families is unusual for one brand (typically 1-2)`);
  rep.info('FONT-SIZES', `${st.sizes.size} distinct font-size: ${[...st.sizes].sort().join(', ') || '(none declared)'}`);
  if (st.sizes.size > 10) rep.warn('FONT-SIZES', `${st.sizes.size} distinct font sizes - no consistent type scale (typical: 6-8 steps)`);
}

// ------------------------------------------------------------------------------------------------ content
function mdToText(s) {
  return s.replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^#{1,6}\s*/gm, '').replace(/^\s*[-*+>]\s+/gm, '');
}

function auditContent(label, text, blocks, rep) {
  const a = CP.analyzeText(text, { blocks });
  const p = label === '(stdin)' ? '' : label + ': ';
  rep.info('LENGTH', `${p}${a.words} words`);

  if (!a.clicheHits.length) rep.pass('CLICHE', p + 'No known AI-tell phrases found');
  else {
    for (const h of a.clicheHits.slice(0, MAX_ROWS)) rep.fail('CLICHE', `${p}"${h.phrase}" used ${h.count}x - known AI-tell phrase, replace with a concrete sentence`);
    if (a.clicheHits.length > MAX_ROWS) rep.fail('CLICHE', `${p}+${a.clicheHits.length - MAX_ROWS} daha (CLICHE)`);
    rep.info('CLICHE-DENSITY', `${p}${a.clicheTotal} hit(s) / ${a.words} words = ${a.per1000.toFixed(1)} per 1000 words`);
  }

  if (a.repeated === null) rep.info('REPETITION', p + 'Too short (< 30 words) for repetition analysis');
  else if (!a.repeated.length) rep.pass('REPETITION', p + 'No 4+-word phrase repeated verbatim');
  else {
    for (const r of a.repeated.slice(0, MAX_ROWS)) rep.fail('REPETITION', `${p}phrase repeated ${r.count}x verbatim: "${r.gram}"`);
    if (a.repeated.length > MAX_ROWS) rep.fail('REPETITION', `${p}+${a.repeated.length - MAX_ROWS} daha (REPETITION)`);
  }

  if (!a.sentences) rep.info('SENTENCE-STATS', p + 'Fewer than 5 sentences - variance not computed');
  else {
    const s = a.sentences;
    rep.info('SENTENCE-STATS', `${p}${s.count} sentences, avg ${s.avg.toFixed(1)} words, stdev ${s.sd.toFixed(1)}, CV ${s.cv.toFixed(2)}`);
    if (s.cv < 0.35) rep.fail('SENTENCE-UNIFORMITY', `${p}Sentence lengths are suspiciously uniform (CV=${s.cv.toFixed(2)}, human writing is usually > 0.4) - mix short and long sentences`);
    else rep.pass('SENTENCE-UNIFORMITY', `${p}Sentence length variance looks human-like (CV=${s.cv.toFixed(2)})`);
  }
  if (a.starter) {
    if (a.starter.share > 0.3 && a.starter.count >= 3) rep.warn('SENTENCE-STARTER', `${p}${Math.round(a.starter.share * 100)}% of sentences start with "${a.starter.word}" - vary the openers`);
    else rep.pass('SENTENCE-STARTER', p + 'No single sentence-starter word dominates');
  }
}

// ------------------------------------------------------------------------------------------------ driver
function applicable(check, file) {
  const ext = path.extname(file).toLowerCase();
  return EXTS[check].includes(ext);
}
function defaultChecksFor(file) {
  const ext = path.extname(file).toLowerCase();
  if (HTML_EXT.includes(ext)) return ['bootstrap', 'color'];
  if (ext === '.css') return ['color'];
  return ['content'];
}

/** Entries: file -> { checks, rel }. Generated/vendored/minified/binary files are dropped by lib/filters.js. */
function collectEntries(targets, only, fopts = {}) {
  const entries = new Map(), missing = [], skipped = {};
  const add = (file, root, checks) => {
    if (!checks.length) return;
    const rel = relForFilter(file, root);
    const why = F.skipReason(rel, undefined, fopts);
    if (why) { skipped[why] = (skipped[why] || 0) + 1; return; }
    entries.set(file, { checks, rel });
  };
  for (const t of targets) {
    const abs = path.resolve(t);
    let st;
    try { st = fs.statSync(abs); } catch { missing.push(t); continue; }
    if (st.isFile()) { add(abs, path.dirname(abs), only ? only.filter((c) => c === 'content' || applicable(c, t)) : defaultChecksFor(t)); continue; }
    const sel = only || ['bootstrap', 'color'];
    const exts = [...new Set(sel.flatMap((c) => EXTS[c]))];
    const ignore = fopts.includeGenerated ? new Set(['.git', '.svn', '.hg']) : F.GENERATED_DIRS;
    for (const f of walk(abs, { exts, ignore })) add(f, abs, sel.filter((c) => applicable(c, f)));
  }
  return { entries, missing, skipped };
}

function readTextFile(file) {
  const buf = fs.readFileSync(file);
  return isBinary(buf) ? null : buf.toString('utf8').replace(/^\uFEFF/, '');
}

function relPath(f) {
  const r = path.relative(process.cwd(), f);
  return r && !r.startsWith('..') && !path.isAbsolute(r) ? r : f;
}

/**
 * Runs the audit over files/dirs (each file is read once). Returns the report.
 * fopts: { includeGenerated } - generated/vendor/minified/binary files never produce findings otherwise.
 */
function auditPaths(targets, only, fopts = {}) {
  const { entries, missing, skipped } = collectEntries(targets, only, fopts);
  const checksUsed = only || [...new Set([...entries.values()].flatMap((e) => e.checks))];
  const rep = makeReport(`UI AUDIT [${checksUsed.join(',') || 'none'}] — ${targets.join(', ')} (${entries.size} file(s))`);
  const E = makeEmitter(rep);
  for (const m of missing) rep.fail('SCAN-PATH', 'Path not found: ' + m);
  if (!entries.size && !missing.length) rep.warn('SCAN', 'No applicable files found under: ' + targets.join(', '));

  const agg = { rows: 0, violations: 0, bsFiles: 0 };
  const colorFiles = [];
  for (const [file, entry] of entries) {
    let raw;
    try { raw = readTextFile(file); } catch { rep.warn('READ', 'Cannot read ' + relPath(file)); skipped.unreadable = (skipped.unreadable || 0) + 1; continue; }
    if (raw === null) { skipped.binary = (skipped.binary || 0) + 1; continue; }
    const rel = relPath(file);
    let checks = entry.checks;
    // minified / >1 MB markup is generated: no structure or colour findings (prose files are judged by path only)
    const why = F.skipReason(entry.rel, raw, fopts);
    if (why) { skipped[why] = (skipped[why] || 0) + 1; checks = checks.filter((c) => c === 'content' && !HTML_EXT.includes(path.extname(file).toLowerCase())); }
    if (checks.includes('bootstrap')) { agg.bsFiles++; lintBootstrap(rel, raw, E, agg); }
    if (checks.includes('color')) colorFiles.push({ rel, raw });
    if (checks.includes('content')) {
      const ext = path.extname(file).toLowerCase();
      const isHtml = ['.html', '.htm'].includes(ext);
      auditContent(rel, isHtml ? H.htmlToText(raw) : ext === '.md' ? mdToText(raw) : raw, isHtml, rep);
    }
  }
  if (agg.bsFiles) {
    if (agg.rows > 0 && agg.violations === 0) rep.pass('GRID', `${agg.rows} .row(s) in ${agg.bsFiles} file(s): container ancestry and direct .col children OK`);
    else if (agg.rows === 0) rep.info('GRID', `no .row found in ${agg.bsFiles} file(s)`);
  }
  if (colorFiles.length) auditColor(colorFiles, E, rep);
  E.flush();
  rep.info('FILES', `${entries.size} file(s); skipped ${skipped.generated || 0} generated/vendor, ${skipped.minified || 0} minified, ${skipped.binary || 0} binary, ${skipped.unreadable || 0} unreadable`);
  return rep;
}

/** Library entry point: ui(paths, { only:['bootstrap','color','content'], includeGenerated }) -> report. */
function ui(targets, opts = {}) {
  return auditPaths(Array.isArray(targets) ? targets : [targets], opts.only && opts.only.length ? opts.only : null, { includeGenerated: Boolean(opts.includeGenerated) });
}

/** Library entry point for prose: uiText(text, { blocks }) -> report (content check only; same as --stdin). */
function uiText(text, opts = {}) {
  const rep = makeReport(opts.title || 'UI AUDIT [content] — (stdin)');
  auditContent(opts.label || '(stdin)', text, Boolean(opts.blocks), rep);
  return rep;
}

function run(argv = process.argv.slice(2)) {
  const args = parseArgs(argvWithValues(argv, ['only']));
  if (args.help || args.h) { console.log(USAGE); return 0; }
  let only = null;
  if (args.only !== undefined) {
    only = args.only === true ? [] : String(args.only).split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    const bad = only.filter((c) => !CHECKS.includes(c));
    if (!only.length || bad.length) { console.error(`ERROR: --only needs: ${CHECKS.join(',')}${bad.length ? ' (unknown: ' + bad.join(', ') + ')' : ''}\n${USAGE}`); return 2; }
  }
  const wantStdin = Boolean(args.stdin) || args._.includes('-');
  const targets = args._.filter((a) => a !== '-');

  if (wantStdin) {
    if (only && only.some((c) => c !== 'content')) { console.error('ERROR: --stdin supports only the content check\n' + USAGE); return 2; }
    if (process.stdin.isTTY) { console.error('ERROR: --stdin expects text piped on stdin\n' + USAGE); return 2; }
    const text = fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, '');
    if (!text.trim()) { console.error('ERROR: empty stdin\n' + USAGE); return 2; }
    return emit(uiText(text), args);
  }

  if (!targets.length) { console.error(USAGE); return 2; }
  const missing = targets.filter((t) => !fs.existsSync(t));
  if (missing.length === targets.length) { console.error('ERROR: path not found: ' + missing.join(', ')); return 2; }
  return emit(ui(targets, { only, includeGenerated: Boolean(args['include-generated']) }), args);
}

module.exports = { ui, uiText, lintBootstrap, auditColor, auditContent, auditPaths, parseBlocks, resolveVars, run, CHECKS };

if (require.main === module) process.exitCode = run();
