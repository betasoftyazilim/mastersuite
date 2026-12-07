# Semantic HTML Placement for Written Content

Writing good prose and placing it correctly are two different skills — this content editor must do both. `seo-expert`'s `tools/seo.js` checks the structural rules below automatically (single H1, no heading-level skips, anchor text quality, `<strong>` overuse); this file is the *placement* guidance for while you're writing, before that check ever runs.

## Heading hierarchy (h1-h6)

- **Exactly one `<h1>`** per page, and it should read as the actual title of the page's primary topic — not a generic label like "Blog" or "Hoş Geldiniz".
- **`<h2>`** for each major section. If you can draw a table of contents for the piece, each entry is an H2.
- **`<h3>`-`<h6>`** only as genuine sub-subsections of the heading above them — never skip a level (an H2 followed directly by an H4 is a structural error, not a style choice), and never use a lower heading level just to make text visually smaller (that's what CSS is for).
- A heading's text should make sense read alone, out of context, in a table of contents — "Nasıl Çalışır?" is weaker than "IndexNow API Nasıl Çalışır?".

## Lists (`<ul>`/`<ol>`/`<li>`)

- **Any time content enumerates 3 or more items, steps, or options, that's a list, not a comma-separated sentence.** "Ürünümüz hızlı, güvenli ve ucuzdur" reads fine as prose for two or three adjectives, but "Adım 1: hesap açın, Adım 2: bilgilerinizi girin, Adım 3: ödeme yapın, Adım 4: onay bekleyin" should be an `<ol>` — both for the reader (scannable) and for search engines (list-type rich results).
- Use `<ol>` when order matters (steps, rankings) and `<ul>` when it doesn't (features, options).
- Each `<li>` should be a complete, scannable thought on its own — not a fragment that only makes sense read as part of one run-on sentence.

## Links (`<a>`)

- **Anchor text must describe the destination.** "Buraya tıklayın", "tıklayın", "daha fazla bilgi", "bu bağlantı" tell the reader (and a screen reader user, and Google) nothing about where the link goes. "Fiyatlandırma sayfamızı inceleyin" or "İndexNow API dokümantasyonu" does.
- Never use a raw URL as visible anchor text unless the URL itself is the point being made.
- A link's surrounding sentence should make sense if the anchor text were read aloud on its own (screen-reader users often navigate by jumping link-to-link).

## Emphasis (`<strong>`, `<em>`) vs. styling (`<span>`)

- **`<strong>` means genuine importance**, not "this looks nice bolded." Overusing it (bolding half the sentences on a page) dilutes it to meaninglessness — and is itself a common tell in AI-assisted content, where every paragraph gets a bolded "key phrase" out of habit rather than actual emphasis. Reserve it for the one or two things per section that genuinely matter more than their neighbors.
- `<em>` for genuine stress/emphasis in the sentence's meaning (changes how you'd read it aloud), not for foreign words or titles (use appropriate tags/classes for those).
- **`<span>` carries no semantic meaning on its own** — use it only as a hook for a CSS/JS behavior (a color highlight, an icon inline with text) that no existing semantic tag already provides. If you're using `<span>` where `<strong>`, `<em>`, `<mark>`, or a real heading would be more accurate, use the accurate tag instead.

## What `tools/seo.js` actually checks automatically vs. what needs a human read

**Automated (reliable, low false-positive):** single-H1 rule, heading-level skips, generic/non-descriptive anchor text (a known list of filler phrases), `<strong>` text-ratio overuse.

**NOT automated — deliberately, because a reliable regex-only check would have too many false positives:** whether a given piece of prose *should* have been a list instead of comma-separated sentences. That judgment call stays with whoever is writing/reviewing the content — use the guidance above, not a script, for that one.

Zorunlu kapı: [design/slop-gates.md](../design/slop-gates.md) (1C İçerik + semantik SEO)
