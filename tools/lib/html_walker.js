'use strict';

/**
 * Lightweight HTML-to-tree parser — NOT a spec-compliant HTML5 parser. It is good enough for well-formed markup
 * (the kind a template/component actually renders) to answer structural questions like "is this .row's direct
 * child a .col?" or "does this .row have a .container ancestor?" which a flat regex cannot answer because it
 * has no concept of nesting depth or parent/child relationships.
 *
 * Handles: quoted attribute values containing ">", comments, <script>/<style> (removed as opaque text),
 * void elements, self-closing syntax, and source line numbers (node.line, 1-based).
 * Known limitations (documented, not hidden): no HTML5 implied end tags (<li>, <p> left open are not closed
 * for you), unclosed tags are tolerated rather than error-corrected like a browser would.
 *
 * Also exports blankPhp() (so PHP templates can be parsed as markup) and htmlToText() (visible text only).
 */

const VOID_TAGS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

function parseAttributes(attrString) {
  const attrs = {};
  const re = /([a-zA-Z_:@][-a-zA-Z0-9_:.@]*)\s*(?:=\s*("([^"]*)"|'([^']*)'|[^\s"'=<>`]+))?/g;
  let m;
  while ((m = re.exec(attrString))) {
    const name = m[1].toLowerCase();
    const value = m[3] !== undefined ? m[3] : m[4] !== undefined ? m[4] : (m[2] || '');
    attrs[name] = value;
  }
  return attrs;
}

function classList(node) {
  return (node.attrs.class || '').split(/\s+/).filter(Boolean);
}

function hasClass(node, predicate) {
  return classList(node).some(predicate);
}

const blankKeepLines = (m) => m.replace(/[^\n]/g, ' ');

/** Replaces <?php ... ?> / <?= ... ?> blocks with spaces (same length and line count). */
function blankPhp(html) {
  return html.replace(/<\?(?:php\b|=)?[\s\S]*?(?:\?>|$)/g, blankKeepLines);
}

/** Parses html into a tree of {tag, attrs, children, parent, line}. Returns the root's children array. */
function parse(html) {
  const clean = html
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, blankKeepLines)
    .replace(/<!--[\s\S]*?-->/g, blankKeepLines);

  const root = { tag: '#root', attrs: {}, children: [], parent: null, line: 1 };
  let current = root;
  const tagRe = /<\/?([a-zA-Z][a-zA-Z0-9:-]*)((?:"[^"]*"|'[^']*'|[^'">])*)>/g;
  let m, lastIdx = 0, line = 1;
  while ((m = tagRe.exec(clean))) {
    for (let i = lastIdx; i < m.index; i++) if (clean.charCodeAt(i) === 10) line++;
    lastIdx = m.index;
    const isClosing = m[0][1] === '/';
    const tagName = m[1].toLowerCase();
    const rawAttrs = m[2] || '';
    const selfClosing = /\/\s*$/.test(rawAttrs) || VOID_TAGS.has(tagName);

    if (isClosing) {
      // Walk up to the matching open tag; tolerate mismatched/unclosed tags by ignoring a closer with no opener.
      let node = current;
      while (node && node.tag !== tagName) node = node.parent;
      if (node) current = node.parent || root;
      continue;
    }

    const node = { tag: tagName, attrs: parseAttributes(rawAttrs), children: [], parent: current, line };
    current.children.push(node);
    if (!selfClosing) current = node;
  }

  return root.children;
}

/** Depth-first walk over every node (not just top-level). Calls visit(node) for each. */
function walk(nodes, visit) {
  for (const node of nodes) {
    visit(node);
    walk(node.children, visit);
  }
}

function ancestors(node) {
  const list = [];
  let p = node.parent;
  while (p && p.tag !== '#root') { list.push(p); p = p.parent; }
  return list;
}

const ENTITIES = { '&nbsp;': ' ', '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&rsquo;': "'", '&ndash;': '-', '&mdash;': '-' };

/** Visible text of an HTML/PHP template: scripts, styles, comments, PHP and tags removed; block ends become newlines. */
function htmlToText(html) {
  return blankPhp(html)
    .replace(/<(script|style|noscript|svg)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<\/(?:p|li|h[1-6]|blockquote|td|th|dt|dd|figcaption|div|section|article|header|footer|tr)>|<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&(?:nbsp|amp|lt|gt|quot|apos|rsquo|ndash|mdash|#39);/g, (e) => ENTITIES[e] || ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{2,}/g, '\n')
    .trim();
}

module.exports = { parse, walk, ancestors, classList, hasClass, parseAttributes, blankPhp, htmlToText };
