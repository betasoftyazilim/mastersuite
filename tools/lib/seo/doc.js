'use strict';

/**
 * Single-pass, linear-time HTML tokenizer + document model for the SEO checks.
 *
 * Not a spec-complete HTML5 parser — it is exactly as forgiving as the checks need:
 *  - attribute order/quoting never matters (the old regexes silently missed <meta content=.. name=..>)
 *  - <script>/<style>/<title>/<textarea>/<noscript> bodies are skipped as opaque text
 *  - comments, CDATA, <?php ... ?> and <!DOCTYPE> are recognised
 *  - every offset is a UTF-16 index into the original string (byteAt() converts to UTF-8 bytes)
 *  - nesting errors (unclosed / stray closing tags) are tracked with a stack that knows void
 *    elements, optional end tags (p, li, td ...) and SVG/MathML content
 * No regex in here can backtrack catastrophically: all scanning is indexOf / charCodeAt based.
 */

const { decodeEntities, collapse } = require('./html');

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr', 'command', 'keygen', 'basefont', 'frame']);
const OPTIONAL_END = new Set(['html', 'head', 'body', 'p', 'li', 'dt', 'dd', 'tr', 'td', 'th', 'thead', 'tbody', 'tfoot', 'colgroup', 'caption', 'option', 'optgroup', 'rt', 'rp', 'rb', 'rtc']);
const HEAD_TAGS = new Set(['html', 'head', 'title', 'meta', 'link', 'base', 'script', 'style', 'noscript', 'template']);
const RAW = new Set(['script', 'style', 'textarea', 'title', 'noscript', 'xmp']);
const LANDMARK_TAGS = ['main', 'header', 'nav', 'footer', 'article', 'section', 'aside'];
const MAX_LIST = 300; // cap for error lists / long arrays
// Server-side template syntax (PHP echo, Twig/Blade/Jinja/Handlebars, ASP/EJS): the value is only known at render time.
const DYN = /<\?|\{\{|\{%|<%/;
const isDyn = (v) => typeof v === 'string' && v.length > 1 && DYN.test(v);

const rawCloseCache = {};
function rawClose(name) {
  return rawCloseCache[name] || (rawCloseCache[name] = new RegExp('</' + name + '(?=[\\s/>])', 'gi'));
}

function isAlpha(c) { return (c >= 65 && c <= 90) || (c >= 97 && c <= 122); }
function isHeading(name) { return name.length === 2 && name.charCodeAt(0) === 104 && name.charCodeAt(1) >= 49 && name.charCodeAt(1) <= 54; }

/** Parses a start tag whose name begins at `p`. Returns { name, attrs, end, selfClose }. */
function parseTag(html, p, n) {
  let s = p;
  while (p < n) { const c = html.charCodeAt(p); if (c <= 32 || c === 47 || c === 62) break; p++; }
  const name = html.slice(s, p).toLowerCase();
  const attrs = Object.create(null);
  let selfClose = false;
  while (p < n) {
    let c = html.charCodeAt(p);
    if (c === 62) return { name, attrs, end: p + 1, selfClose };
    if (c <= 32) { p++; continue; }
    if (c === 47) { if (html.charCodeAt(p + 1) === 62) selfClose = true; p++; continue; }
    s = p;
    while (p < n) {
      c = html.charCodeAt(p);
      if (c <= 32 || c === 61 || c === 62 || (c === 47 && html.charCodeAt(p + 1) === 62)) break;
      p++;
    }
    if (p === s) { p++; continue; }
    const an = html.slice(s, p).toLowerCase();
    while (p < n && html.charCodeAt(p) <= 32) p++;
    let val = '';
    if (html.charCodeAt(p) === 61) {
      p++;
      while (p < n && html.charCodeAt(p) <= 32) p++;
      c = html.charCodeAt(p);
      if (c === 34 || c === 39) {
        const e = html.indexOf(c === 34 ? '"' : "'", p + 1);
        if (e === -1 || e - p > 4000000) {
          const gt = html.indexOf('>', p);
          val = html.slice(p + 1, gt === -1 ? n : gt);
          p = gt === -1 ? n : gt;
        } else { val = html.slice(p + 1, e); p = e + 1; }
      } else {
        s = p;
        while (p < n) { c = html.charCodeAt(p); if (c <= 32 || c === 62) break; p++; }
        val = html.slice(s, p);
      }
    }
    if (!(an in attrs)) attrs[an] = val;
  }
  return { name, attrs, end: n, selfClose };
}

function relSet(v) { return new Set(String(v || '').toLowerCase().split(/\s+/).filter(Boolean)); }
function wordCount(s) { const m = s.match(/\S+/g); return m ? m.length : 0; }

function parseDoc(html) {
  const n = html.length;
  const doc = {
    length: n,
    doctype: false, doctypeAt: -1,
    htmlAttrs: null, htmlAt: -1, headAt: -1, headEndAt: -1, bodyAt: -1,
    baseHref: null,
    titles: [], metas: [], links: [], scripts: [], styles: [], images: [], anchors: [], headings: [], iframes: [],
    resources: [], ldBlocks: [], ids: [],
    landmarks: { main: [], header: 0, nav: 0, footer: 0, article: 0, section: 0, aside: 0 },
    unclosed: [], stray: [],
    bodyText: '', words: 0, strongWords: 0,
    heroAnswer: null, chunkIds: 0, phpBlocks: 0, h1At: -1, hasFontFace: false, hasFontDisplay: false, scriptCount: 0
  };

  let bodyStarted = false;
  let foreign = 0; // >0 while inside <svg>/<math>
  const stack = [];
  const textChunks = [];
  let wordsSoFar = 0;
  let capHeading = null; let capAnchor = null; let capHero = null; let strongDepth = 0;

  const finalizeHeading = () => {
    if (!capHeading) return;
    if (doc.headings.length < MAX_LIST * 10) {
      doc.headings.push({ level: capHeading.level, text: collapse(decodeEntities(capHeading.text.join(' '))).slice(0, 300), start: capHeading.start, dynamic: Boolean(capHeading.dynamic) });
    }
    capHeading = null;
  };
  const finalizeAnchor = () => {
    if (!capAnchor) return;
    if (doc.anchors.length < MAX_LIST * 100) {
      doc.anchors.push({
        href: capAnchor.href,
        text: collapse(decodeEntities(capAnchor.text.join(' '))).slice(0, 200),
        imgAlt: collapse(capAnchor.imgAlt.join(' ')),
        hasImg: capAnchor.hasImg,
        ariaLabel: capAnchor.ariaLabel,
        title: capAnchor.title,
        rel: capAnchor.rel,
        role: capAnchor.role,
        start: capAnchor.start,
        dynamic: Boolean(capAnchor.dynamic) || isDyn(capAnchor.href)
      });
    }
    capAnchor = null;
  };
  const finalizeHero = () => {
    if (!capHero) return;
    const text = collapse(decodeEntities(capHero.text.join(' '))).slice(0, 2000);
    if (!doc.heroAnswer) doc.heroAnswer = { text, words: wordCount(text), start: capHero.start };
    capHero = null;
  };

  const addText = (a, b) => {
    if (b <= a) return;
    const s = html.slice(a, b);
    if ((capHeading || capAnchor) && (s.indexOf('{{') !== -1 || s.indexOf('{%') !== -1)) { if (capHeading) capHeading.dynamic = true; if (capAnchor) capAnchor.dynamic = true; }
    if (capHeading) capHeading.text.push(s);
    if (capAnchor) capAnchor.text.push(s);
    if (capHero) capHero.text.push(s);
    if (!bodyStarted || foreign > 0) return;
    if (!/\S/.test(s)) return;
    textChunks.push(s);
    const wc = wordCount(s);
    wordsSoFar += wc;
    if (strongDepth > 0) doc.strongWords += wc;
  };

  const onOpen = (name, start, selfClose) => {
    if (foreign > 0) { if ((name === 'svg' || name === 'math') && !selfClose) foreign++; return; }
    if (VOID.has(name) || OPTIONAL_END.has(name) || RAW.has(name)) return;
    if (selfClose && (name.indexOf('-') !== -1 || name === 'svg' || name === 'math')) return;
    stack.push({ name, start });
    if (name === 'svg' || name === 'math') foreign = 1;
  };
  const onClose = (name, start) => {
    if (foreign > 0) {
      if (name === 'svg' || name === 'math') { foreign--; if (foreign > 0) return; } else return;
    }
    if (VOID.has(name) || OPTIONAL_END.has(name) || RAW.has(name)) return;
    let idx = -1;
    for (let k = stack.length - 1; k >= 0; k--) if (stack[k].name === name) { idx = k; break; }
    if (idx === -1) { if (doc.stray.length < MAX_LIST) doc.stray.push({ name, start }); return; }
    for (let k = stack.length - 1; k > idx; k--) if (doc.unclosed.length < MAX_LIST) doc.unclosed.push({ name: stack[k].name, start: stack[k].start, closedBy: name });
    stack.length = idx;
  };

  const pushResource = (tag, url, active, start) => {
    if (url && doc.resources.length < 5000) doc.resources.push({ tag, url: decodeEntities(url).trim(), active, start });
  };

  let i = 0;
  while (i < n) {
    const lt = html.indexOf('<', i);
    if (lt === -1) { addText(i, n); break; }
    if (lt > i) addText(i, lt);
    const c1 = html.charCodeAt(lt + 1);

    if (c1 === 33) { // <! ...
      if (html.startsWith('<!--', lt)) { const e = html.indexOf('-->', lt + 4); i = e === -1 ? n : e + 3; continue; }
      if (html.startsWith('<![CDATA[', lt)) { const e = html.indexOf(']]>', lt); i = e === -1 ? n : e + 3; continue; }
      if (/^<!doctype/i.test(html.slice(lt, lt + 9))) { doc.doctype = true; doc.doctypeAt = lt; }
      const e = html.indexOf('>', lt);
      i = e === -1 ? n : e + 1; continue;
    }
    if (c1 === 63) { // <? php / xml prolog
      const e = html.indexOf('?>', lt + 2);
      doc.phpBlocks++;
      if (capHeading) capHeading.dynamic = true;
      if (capAnchor) capAnchor.dynamic = true;
      i = e === -1 ? n : e + 2; continue;
    }
    if (c1 === 37) { // <% ... %> (ASP / EJS / ERB)
      const e = html.indexOf('%>', lt + 2);
      doc.phpBlocks++;
      if (capHeading) capHeading.dynamic = true;
      if (capAnchor) capAnchor.dynamic = true;
      i = e === -1 ? n : e + 2; continue;
    }
    if (c1 === 47) { // </
      if (isAlpha(html.charCodeAt(lt + 2))) {
        let p = lt + 2;
        while (p < n) { const c = html.charCodeAt(p); if (c <= 32 || c === 47 || c === 62) break; p++; }
        const name = html.slice(lt + 2, p).toLowerCase();
        const gt = html.indexOf('>', p);
        i = gt === -1 ? n : gt + 1;
        if (isHeading(name)) finalizeHeading();
        else if (name === 'a') finalizeAnchor();
        else if (name === 'strong' || name === 'b') strongDepth = Math.max(0, strongDepth - 1);
        if (capHero && name === capHero.name && --capHero.depth <= 0) finalizeHero();
        if (name === 'head') doc.headEndAt = lt;
        onClose(name, lt);
        continue;
      }
      addText(lt, lt + 2); i = lt + 2; continue;
    }
    if (!isAlpha(c1)) { addText(lt, lt + 1); i = lt + 1; continue; }

    // ---- start tag ----
    const t = parseTag(html, lt + 1, n);
    const { name, attrs, selfClose } = t;
    let next = t.end;
    onOpen(name, lt, selfClose);

    if (foreign > 0 && name !== 'svg' && name !== 'math') {
      // inside SVG/MathML: only skip raw-text bodies, record nothing
      if ((name === 'script' || name === 'style') && !selfClose) {
        const rc = rawClose(name); rc.lastIndex = next; const m = rc.exec(html);
        if (m) { const gt = html.indexOf('>', m.index); next = gt === -1 ? n : gt + 1; } else next = n;
      }
      i = next; continue;
    }

    if (name === 'html') { doc.htmlAttrs = attrs; doc.htmlAt = lt; }
    else if (name === 'head') { doc.headAt = lt; }
    else if (name === 'body') { bodyStarted = true; doc.bodyAt = lt; }
    else if (!bodyStarted && !HEAD_TAGS.has(name)) { bodyStarted = true; }
    const inHead = !bodyStarted;

    if ('id' in attrs && attrs.id && doc.ids.length < 20000) doc.ids.push({ id: attrs.id, start: lt });
    if ('data-chunk-id' in attrs) doc.chunkIds++;
    if (!capHero && attrs.class && attrs.class.indexOf('hero-answer') !== -1 && !VOID.has(name)) capHero = { name, depth: 1, text: [], start: lt };
    else if (capHero && name === capHero.name && !VOID.has(name)) capHero.depth++;
    if (LANDMARK_TAGS.indexOf(name) !== -1) {
      if (name === 'main') doc.landmarks.main.push(lt); else doc.landmarks[name]++;
    }

    if (RAW.has(name) && !selfClose) {
      const rc = rawClose(name); rc.lastIndex = next;
      const m = rc.exec(html);
      const contentEnd = m ? m.index : n;
      let after = n;
      if (m) { const gt = html.indexOf('>', m.index); after = gt === -1 ? n : gt + 1; }
      const content = html.slice(next, contentEnd);
      if (name === 'title') {
        doc.titles.push({ text: decodeEntities(content), start: lt, inHead, dynamic: isDyn(content) });
      } else if (name === 'script') {
        doc.scriptCount++;
        const type = (attrs.type || '').trim().toLowerCase();
        if (/^application\/ld\+json\b/.test(type)) {
          if (doc.ldBlocks.length < 200) doc.ldBlocks.push({ raw: content, start: lt, end: after, dynamic: isDyn(content) });
        }
        if (doc.scripts.length < 2000) {
          doc.scripts.push({ src: attrs.src ? decodeEntities(attrs.src).trim() : '', type, async: 'async' in attrs, defer: 'defer' in attrs, inHead, start: lt, end: after, bytes: contentEnd - next });
        }
        if (attrs.src) pushResource('script', attrs.src, true, lt);
      } else if (name === 'style') {
        doc.styles.push({ start: lt, end: after, inHead, bytes: contentEnd - next });
        if (content.indexOf('@font-face') !== -1) { doc.hasFontFace = true; if (/font-display\s*:/i.test(content)) doc.hasFontDisplay = true; }
      }
      i = after; continue;
    }

    // ---- element recording ----
    if (name === 'meta') {
      if (doc.metas.length < 2000) {
        doc.metas.push({
          name: (attrs.name || '').toLowerCase().trim(),
          property: (attrs.property || '').toLowerCase().trim(),
          httpEquiv: (attrs['http-equiv'] || '').toLowerCase().trim(),
          charset: attrs.charset !== undefined ? attrs.charset.trim() : null,
          content: decodeEntities(attrs.content || ''),
          start: lt, inHead,
          dynamic: isDyn(attrs.content) || isDyn(attrs.name) || isDyn(attrs.property)
        });
      }
    } else if (name === 'link') {
      if (doc.links.length < 2000) {
        const rels = relSet(attrs.rel);
        doc.links.push({
          rels, href: decodeEntities(attrs.href || '').trim(), hreflang: (attrs.hreflang || '').trim(), type: (attrs.type || '').toLowerCase(),
          media: (attrs.media || '').toLowerCase(), as: (attrs.as || '').toLowerCase(), onload: 'onload' in attrs, start: lt, inHead,
          dynamic: isDyn(attrs.href) || isDyn(attrs.rel) || isDyn(attrs.hreflang)
        });
        if (attrs.href && (rels.has('stylesheet'))) pushResource('stylesheet', attrs.href, true, lt);
      }
    } else if (name === 'base') {
      if (attrs.href && doc.baseHref === null) doc.baseHref = decodeEntities(attrs.href).trim();
    } else if (name === 'img') {
      const alt = attrs.alt !== undefined ? decodeEntities(attrs.alt) : null;
      if (doc.images.length < 5000) doc.images.push({ src: decodeEntities(attrs.src || attrs['data-src'] || '').trim(), alt, width: attrs.width, height: attrs.height, loading: (attrs.loading || '').toLowerCase(), fetchpriority: (attrs.fetchpriority || '').toLowerCase(), wordsBefore: wordsSoFar, style: attrs.style || '', role: (attrs.role || '').toLowerCase(), ariaHidden: attrs['aria-hidden'] === 'true', start: lt, hasSrcset: 'srcset' in attrs, dynamic: isDyn(attrs.src) || isDyn(attrs.alt) });
      if (attrs.src) pushResource('img', attrs.src, false, lt);
      if (capHeading && alt) capHeading.text.push(alt);
      if (capAnchor) { capAnchor.hasImg = true; if (alt) capAnchor.imgAlt.push(alt); }
    } else if (isHeading(name)) {
      finalizeHeading();
      capHeading = { level: name.charCodeAt(1) - 48, text: [], start: lt };
      if (capHeading.level === 1 && doc.h1At === -1) doc.h1At = lt;
    } else if (name === 'a') {
      finalizeAnchor();
      if ('href' in attrs) {
        capAnchor = { href: decodeEntities(attrs.href).trim(), text: [], imgAlt: [], hasImg: false, ariaLabel: collapse(attrs['aria-label'] || ''), title: collapse(attrs.title || ''), rel: (attrs.rel || '').toLowerCase(), role: (attrs.role || '').toLowerCase(), start: lt };
      }
    } else if (name === 'strong' || name === 'b') {
      strongDepth++;
    } else if (name === 'iframe') {
      if (doc.iframes.length < 200) doc.iframes.push({ src: attrs.src || '', start: lt });
      if (attrs.src) pushResource('iframe', attrs.src, true, lt);
    } else if (name === 'source' || name === 'video' || name === 'audio' || name === 'embed') {
      if (attrs.src) pushResource(name, attrs.src, false, lt);
      if (name === 'video' && attrs.poster) pushResource('img', attrs.poster, false, lt);
    } else if (name === 'form') {
      if (attrs.action) pushResource('form', attrs.action, false, lt);
    }

    i = next;
  }

  finalizeHeading(); finalizeAnchor(); finalizeHero();
  for (const s of stack) if (doc.unclosed.length < MAX_LIST) doc.unclosed.push({ name: s.name, start: s.start, closedBy: null });

  let text = textChunks.join(' ');
  text = collapse(decodeEntities(text));
  doc.bodyText = text;
  let w = text ? 1 : 0;
  for (let k = 0; k < text.length; k++) if (text.charCodeAt(k) === 32) w++;
  doc.words = w;

  // ---- helpers bound to this document ----
  let nl = null;
  doc.lineOf = (offset) => {
    if (!nl) { nl = []; let p = -1; while ((p = html.indexOf('\n', p + 1)) !== -1) nl.push(p); }
    let lo = 0; let hi = nl.length;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (nl[mid] < offset) lo = mid + 1; else hi = mid; }
    return lo + 1;
  };
  let ascii = null;
  doc.byteAt = (idx) => {
    if (ascii === null) ascii = !/[^\x00-\x7f]/.test(html);
    return ascii ? idx : Buffer.byteLength(html.slice(0, idx), 'utf8');
  };
  return doc;
}

module.exports = { parseDoc, VOID, OPTIONAL_END };
