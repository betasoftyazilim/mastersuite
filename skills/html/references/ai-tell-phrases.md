# AI-Tell Phrases and Human-Voice Techniques

## Turkish phrases to cut on sight

These recur across ChatGPT/Gemini/Claude-generated Turkish content specifically. `tools/ui.js` flags all of them automatically — this list is here so you can avoid writing them in the first place, not just catch them after the fact.

**Openers/transitions that say nothing:**
- "Bu makalede ele alacağız / inceleyeceğiz" — the reader knows they're reading the article; say what the article actually claims instead.
- "Günümüzde", "modern dünyada", "dijitalleşen dünyada", "teknolojinin gelişmesiyle birlikte" — as a paragraph opener, this is pure filler. Open with the actual claim.
- "Sonuç olarak", "netice itibarıyla", "nihayetinde" — as a closing-paragraph opener, this announces a conclusion instead of just stating it.
- "Bununla birlikte", "bunun yanı sıra", "bunun yanında", "ayrıca da" — overused connective tissue; often the two sentences didn't need connecting at all, or a real causal word ("bu yüzden", "çünkü", "ama") says more.
- "Bu bağlamda", "bu noktada" — vague pivot with no real information.

**Hedge/importance phrases with no content:**
- "büyük önem taşımaktadır", "büyük bir öneme sahiptir", "kritik önem taşımaktadır" — says something is important without saying why or how much. Replace with the actual consequence ("X olmazsa Y kaybedersiniz", not "X önemlidir").
- "hiç şüphesiz", "şüphesiz ki", "kuşkusuz" — asserts certainty instead of demonstrating it with evidence.
- "göz ardı edilmemelidir", "göz önünde bulundurulmalıdır", "unutulmamalıdır ki" — instructs the reader to remember something without giving them a concrete reason to.
- "dikkat edilmesi gereken bir diğer husus" — a throat-clear before the actual point; delete it and start with the point.

**Summary phrases:**
- "özetle", "genel olarak söylemek gerekirse", "kapsamlı bir şekilde" — these describe the act of summarizing instead of summarizing.

## English equivalents (for bilingual/international content)

"in today's fast-paced world", "in conclusion", "it is important to note", "in this article, we will", "let's dive in", "without further ado", "at the end of the day", "when it comes to", "in the realm of", "plays a crucial/vital role", "it is worth noting that", "needless to say", "in a nutshell", "delve into", "navigate the landscape".

## Techniques that actually produce human-sounding prose

1. **Lead with the specific, not the general.** "Geçen ay bir müşterinin reklam bütçesini yarıya indirdik, satışlar arttı" beats "Bütçe optimizasyonu satışları artırabilir" every time — same claim, one is a fact you can picture, the other could be pasted into any article.
2. **Vary sentence length on purpose.** After a longer sentence carrying real information, write a short one. A single-word or few-word sentence occasionally ("Neden mi?" "Sonuç? Beklenenin tam tersi.") reads as a human thinking out loud, not a template being filled in.
3. **Let one sentence contradict the smooth flow.** Real writers hedge, correct themselves mid-thought, or admit uncertainty ("İlk hafta ekip biraz tedirgindi, itiraf edeyim"). Perfectly confident, perfectly smooth prose from start to finish is itself a tell.
4. **Use numbers and named things, not categories.** "Dönüşüm oranı %3'ten %7'ye çıktı" beats "dönüşüm oranında önemli bir artış görüldü".
5. **Don't make every paragraph the same shape.** If every paragraph is topic sentence + three supporting sentences + mini-conclusion, that rigid parallelism is itself a structural AI-tell independent of word choice — break the pattern deliberately across a longer piece.
6. **Ask a genuine question and let it sit unanswered for a sentence** rather than immediately resolving every tension raised — real writing sometimes lets curiosity build before the payoff.
