'use strict';

/**
 * Known, measurable AI-writing tells for Turkish (and a smaller English set) prose, plus analyzeText(), the
 * deterministic analysis used by tools/ui.js (content check). These are the overused transition/hedge phrases
 * and structural patterns that recur across ChatGPT/Gemini/Claude-generated Turkish content and that
 * correlate with the low-perplexity, high-uniformity signal commercial AI detectors key on.
 *
 * HONEST LIMITATION: a structural heuristic, not a certified AI detector. It cannot reproduce the percentage
 * GPTZero / Originality.ai / Copyleaks would report. Fixing everything it flags measurably reduces AI-tell
 * density; it is not a guarantee of any external score.
 */

const CLICHE_PHRASES_TR = [
  'bu makalede', 'bu yazıda ele alacağız', 'bu yazıda inceleyeceğiz',
  'sonuç olarak', 'özetle', 'görüldüğü üzere', 'görüleceği üzere',
  'önemle belirtmek gerekir ki', 'belirtmek gerekir ki', 'belirtmekte fayda var',
  'bununla birlikte', 'bunun yanı sıra', 'bunun yanında', 'ayrıca da',
  'büyük önem taşımaktadır', 'büyük bir öneme sahiptir', 'kritik önem taşımaktadır',
  'hiç şüphesiz', 'şüphesiz ki', 'kuşkusuz',
  'kapsamlı bir şekilde', 'detaylı bir şekilde ele alacağız',
  'günümüzde', 'modern dünyada', 'dijitalleşen dünyada', 'teknolojinin gelişmesiyle birlikte',
  'her geçen gün artan', 'her geçen gün artmaktadır',
  'göz ardı edilmemelidir', 'göz önünde bulundurulmalıdır', 'unutulmamalıdır ki',
  'dikkat edilmesi gereken bir diğer husus', 'üzerinde durulması gereken',
  'bu bağlamda', 'bu noktada', 'netice itibarıyla', 'nihayetinde',
  'genel olarak söylemek gerekirse', 'temel olarak', 'esasen',
  'bir diğer önemli nokta', 'son olarak belirtmek gerekirse'
];

const CLICHE_PHRASES_EN = [
  'in today\'s fast-paced world', 'in conclusion', 'it is important to note',
  'in this article, we will', 'let\'s dive in', 'without further ado',
  'at the end of the day', 'when it comes to', 'in the realm of',
  'plays a crucial role', 'plays a vital role', 'it is worth noting that',
  'needless to say', 'in a nutshell', 'delve into', 'navigate the landscape'
];

const HEDGE_WORDS_TR = ['ayrıca', 'bununla birlikte', 'bunun yanı sıra', 'öte yandan', 'diğer yandan'];

const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Unicode-aware boundaries: JS \b is ASCII-only and silently never matches phrases that start/end in ç ğ ı ö ş ü.
const phraseRe = (p) => new RegExp('(?<![\\p{L}\\p{N}])' + escapeRe(p) + '(?![\\p{L}\\p{N}])', 'gu');

function countPhraseHits(lowered, phrases) {
  const hits = [];
  for (const phrase of phrases) {
    const matches = lowered.match(phraseRe(phrase));
    if (matches) hits.push({ phrase, count: matches.length });
  }
  return hits;
}

function mean(arr) { return arr.reduce((a, b) => a + b, 0) / arr.length; }
function stdev(arr) { const m = mean(arr); return Math.sqrt(mean(arr.map((x) => (x - m) ** 2))); }
const wordsOf = (s) => s.match(/\p{L}+/gu) || [];

/**
 * Splits into sentences. blocks=true (HTML-derived text): every newline is a block boundary (heading, list item).
 * blocks=false (plain text): single newlines are soft wraps, blank lines are paragraph boundaries.
 */
function splitSentences(text, blocks) {
  const guarded = text.replace(/\b(Dr|Prof|vb|vs|Sn|Av|Alm|Bkz|No|Sk|Mah|Cad)\./g, '$1§');
  const chunks = blocks ? guarded.split(/\n+/) : guarded.split(/\n\s*\n/).map((c) => c.replace(/\n/g, ' '));
  const out = [];
  for (const chunk of chunks) {
    for (const s of chunk.split(/(?<=[.!?…])\s+(?=[A-ZÇĞİÖŞÜ0-9"'(])/)) {
      const t = s.replace(/§/g, '.').trim();
      if (t) out.push(t);
    }
  }
  return out;
}

function findRepeatedNgrams(text, n, minOccurrences) {
  const words = text.toLocaleLowerCase('tr-TR').replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter(Boolean);
  const counts = new Map();
  for (let i = 0; i <= words.length - n; i++) {
    const gram = words.slice(i, i + n).join(' ');
    counts.set(gram, (counts.get(gram) || 0) + 1);
  }
  const repeated = [];
  for (const [gram, count] of counts) {
    // need at least two "content" words (>= 4 letters) so function-word runs ("ve bu da bir") do not count
    if (count >= minOccurrences && gram.length > 8 && gram.split(' ').filter((w) => w.length >= 4).length >= 2) repeated.push({ gram, count });
  }
  return repeated.sort((a, b) => b.count - a.count);
}

/**
 * Deterministic text metrics. Returns:
 *   { words, clicheHits:[{phrase,count}], clicheTotal, per1000, repeated:[{gram,count}]|null,
 *     sentences:{count,avg,sd,cv}|null, starter:{word,count,share}|null }
 * repeated is null below 30 words; sentences/starter are null below 5 sentences (too little data to judge).
 */
function analyzeText(text, opts = {}) {
  const norm = text.replace(/[’‘]/g, "'");
  const words = wordsOf(norm).length;
  const lowerTr = norm.toLocaleLowerCase('tr-TR');
  const lowerEn = norm.toLowerCase();
  const clicheHits = [...countPhraseHits(lowerTr, CLICHE_PHRASES_TR), ...countPhraseHits(lowerEn, CLICHE_PHRASES_EN)]
    .sort((a, b) => b.count - a.count);
  const clicheTotal = clicheHits.reduce((s, h) => s + h.count, 0);

  const sents = splitSentences(norm, Boolean(opts.blocks));
  let sentences = null, starter = null;
  if (sents.length >= 5) {
    const lengths = sents.map((s) => wordsOf(s).length).filter((n) => n > 0);
    if (lengths.length >= 5) {
      const avg = mean(lengths), sd = stdev(lengths);
      sentences = { count: sents.length, avg, sd, cv: avg > 0 ? sd / avg : 0 };
    }
    const starters = sents.map((s) => { const m = s.match(/\p{L}+/u); return m ? m[0].toLocaleLowerCase('tr-TR') : null; }).filter(Boolean);
    const counts = new Map();
    for (const w of starters) counts.set(w, (counts.get(w) || 0) + 1);
    const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
    if (top) starter = { word: top[0], count: top[1], share: top[1] / starters.length };
  }
  return {
    words, clicheHits, clicheTotal, per1000: words ? (clicheTotal / words) * 1000 : 0,
    repeated: words >= 30 ? findRepeatedNgrams(norm, 4, 2) : null, sentences, starter
  };
}

module.exports = { CLICHE_PHRASES_TR, CLICHE_PHRASES_EN, HEDGE_WORDS_TR, analyzeText, splitSentences };
