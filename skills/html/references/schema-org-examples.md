# Schema.org / JSON-LD — Google Rich Results Compliant Examples

Every example here passes `tools/seo.js` and matches what Google's own [Rich Results Test](https://search.google.com/test/rich-results) and [structured data guidelines](https://developers.google.com/search/docs/appearance/structured-data) require. Use `@graph` to combine multiple types in one script block on a page rather than emitting several separate `<script>` tags.

## Organization + WebSite (site-wide, usually on every page or just the homepage)

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      "@id": "https://example.com/#organization",
      "name": "Brand Name",
      "url": "https://example.com",
      "logo": "https://example.com/assets/logo.png",
      "sameAs": ["https://twitter.com/brand", "https://www.linkedin.com/company/brand"]
    },
    {
      "@type": "WebSite",
      "@id": "https://example.com/#website",
      "url": "https://example.com",
      "name": "Site Name",
      "publisher": { "@id": "https://example.com/#organization" },
      "potentialAction": {
        "@type": "SearchAction",
        "target": "https://example.com/search?q={search_term_string}",
        "query-input": "required name=search_term_string"
      }
    }
  ]
}
</script>
```

`potentialAction` (SearchAction) is what unlocks the sitelinks searchbox — without it, `WebSite` still validates but Google won't show that specific enhancement.

## BreadcrumbList

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  "itemListElement": [
    { "@type": "ListItem", "position": 1, "name": "Home", "item": "https://example.com/" },
    { "@type": "ListItem", "position": 2, "name": "Category", "item": "https://example.com/category/" },
    { "@type": "ListItem", "position": 3, "name": "Current Page" }
  ]
}
</script>
```

The last item may omit `item` (it's the current page). `position` must be sequential ascending integers starting at 1 — `seo.js` checks this ordering.

## Product (e-commerce)

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Product",
  "name": "Product Name",
  "image": ["https://example.com/product.jpg"],
  "description": "Product description.",
  "sku": "SKU-123",
  "brand": { "@type": "Brand", "name": "Brand Name" },
  "offers": {
    "@type": "Offer",
    "url": "https://example.com/product",
    "priceCurrency": "USD",
    "price": "29.99",
    "availability": "https://schema.org/InStock"
  }
}
</script>
```

**Never add `aggregateRating` or `review` without real, verifiable review data behind it** — Google treats fabricated review markup as a policy violation subject to manual/algorithmic action, not just a missed enhancement.

## FAQPage

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "FAQPage",
  "mainEntity": [
    {
      "@type": "Question",
      "name": "Question text?",
      "acceptedAnswer": { "@type": "Answer", "text": "Answer text." }
    }
  ]
}
</script>
```

Every `Question` needs both `name` and a complete `acceptedAnswer.text` — a question with no answer (a common copy-paste bug when content is added later) fails validation, which `seo.js` flags per-question, not just "FAQPage is broken" without saying which one.

## Article / BlogPosting

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "Article",
  "headline": "Article Headline",
  "image": ["https://example.com/article.jpg"],
  "datePublished": "2026-09-18T08:00:00+03:00",
  "dateModified": "2026-09-18T08:00:00+03:00",
  "author": { "@type": "Person", "name": "Author Name" }
}
</script>
```

`headline` and `datePublished` are required for the Rich Result; `dateModified`, `image`, and `author` are recommended (missing them degrades the enhancement, doesn't remove it).

## LocalBusiness

```html
<script type="application/ld+json">
{
  "@context": "https://schema.org",
  "@type": "LocalBusiness",
  "name": "Business Name",
  "address": {
    "@type": "PostalAddress",
    "streetAddress": "123 Main St",
    "addressLocality": "Istanbul",
    "addressCountry": "TR"
  },
  "telephone": "+90-212-000-0000",
  "openingHoursSpecification": [
    { "@type": "OpeningHoursSpecification", "dayOfWeek": ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], "opens": "09:00", "closes": "18:00" }
  ]
}
</script>
```
