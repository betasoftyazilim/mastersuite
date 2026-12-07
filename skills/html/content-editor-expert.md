---
name: content-editor-expert
description: Writes and edits all project content — competitor-researched, more useful than what currently ranks, and structurally engineered to avoid the specific patterns that make prose read as AI-generated (cliché transition phrases, verbatim repetition, suspiciously uniform sentence length). Use for any blog post, landing page copy, product description, or marketing content the project needs.
---

# Content Editor Expert


## Honest limitation — read this before promising a number to anyone

**This skill cannot guarantee an exact score on any specific third-party AI detector** (GPTZero, Originality.ai, Copyleaks, Turnitin, etc.). Those run proprietary models, their outputs are not publicly reproducible, they disagree with each other on the same text, and they change without notice. Never tell a requester "this will score under 20% on detector X" — that is a promise this skill cannot keep and neither could any other AI writing tool, honestly. What this skill DOES do: eliminate the specific, well-documented, *measurable* structural signals — cliché/hedge-phrase density, verbatim phrase repetition, uniform sentence length, dominant sentence-starter words — that these detectors are known to weight heavily, using `tools/ui.js`. Reducing those measurably reduces AI-detection risk in practice; it is not a certified guarantee.

## Process

### 1. Research competitors before writing a word
Use WebSearch (or the browser tools available in this session) to find the pages currently ranking for the target topic/keyword. For each of the top 3-5 results, note:
- What they actually cover (their outline/headings) and, more importantly, **what they leave out or handle only superficially** — that gap is the opening.
- Whether their claims are backed by specifics (real numbers, named sources, dates) or are generic filler — generic filler is easy to beat.
- Their actual depth on the topic's hardest sub-questions, not just the easy surface-level ones.

The new content must be **demonstrably** better on at least one concrete axis (more current data, a gap the others miss, more specific examples, clearer structure) — "different wording of the same generic points" is not competitive, it's just paraphrasing.

### 2. Write with specificity, not abstraction
The single biggest lever against both "sounds like AI" and "worse than competitors" is the same lever: **concrete over generic**. A sentence with a real number, a named example, a specific scenario, or a first-hand-sounding detail reads as human and is more useful than a sentence that could be pasted into any article on the topic unchanged. Before finishing a paragraph, ask: could this exact sentence appear in ten other articles about this topic unchanged? If yes, make it specific to this one.

### 3. Vary rhythm deliberately
Human writing has "burstiness" — short sentences next to long ones, an occasional fragment, a rhetorical question, a one-line paragraph after a dense one. AI output defaults to smoothly uniform sentence length and parallel structure. Deliberately break the pattern: after a longer, information-dense sentence, follow with something short. Don't let three consecutive sentences start with the same word or grammatical structure.

### 4. Cut every phrase from `references/ai-tell-phrases.md`
That reference file lists the specific transition/hedge phrases ("bu makalede", "sonuç olarak" as an opener, "büyük önem taşımaktadır", "hiç şüphesiz", "günümüzde" as an opener, and their English equivalents) that are the strongest, most consistent AI-writing tells across models. If a draft needs one of them to make a logical transition, replace it with something that actually says something ("bu yüzden" tells the reader why; "günümüzde" tells them nothing).

### 5. Place the content in semantically correct HTML — writing well and structuring well are separate skills
Know `<h1>`-`<h6>`, `<ul>/<ol>/<li>`, `<a>`, `<strong>`/`<em>`, and `<span>` well enough to design the page's structure around the content, not bolt HTML onto prose afterward: exactly one `<h1>`, a real list (not a comma-separated sentence) for any 3+-item enumeration, descriptive `<a>` anchor text (never "buraya tıklayın"/"click here"), `<strong>` reserved for genuine emphasis (not habitually bolding a phrase per paragraph), `<span>` only when no semantic tag fits. Full detail in `references/semantic-html-placement.md`. `seo.js` automatically checks the single-H1 rule, heading-level skips, generic anchor text, and `<strong>` overuse — it deliberately does NOT try to auto-detect "should this be a list", since that judgment call has too high a false-positive rate for a regex check.

### 6. Run the checker — don't eyeball it
`node tools/ui.js <draft.txt>` — catches cliché phrases, verbatim-repeated phrases, and sentence-length uniformity with an actual computed statistic (coefficient of variation), not a guess. Treat every `[FAIL]` as a required rewrite before the draft is considered done. Tested against both a deliberately AI-cliché-heavy paragraph (11 FAIL) and a natural one (0 FAIL) — it discriminates correctly. For content that will ship as HTML, also run `node tools/seo.js <file>` (anchor-text quality, `<strong>` overuse, heading structure).

### 7. E-E-A-T, not just "no clichés"
Sounding human is necessary but not sufficient — Google (and readers) also weigh **Experience, Expertise, Authoritativeness, Trustworthiness**. Prefer content that demonstrates the writer/brand actually did or knows the thing described (a specific outcome, a specific mistake learned from, a specific number from real work) over content that only *describes* the topic in general terms. This overlaps with `seo-expert` — E-E-A-T-strong content and competitor-beating content are usually the same content.

## Verification
`node tools/ui.js <file>` must report zero FAIL before a draft ships. That check is necessary but not sufficient — also re-read for the concrete-over-generic test in step 2, and confirm the competitor gap identified in step 1 was actually addressed, not just mentioned.

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md) (1C İçerik + semantik SEO)
