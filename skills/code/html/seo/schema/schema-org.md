# Schema.org & JSON-LD Structured Data (2026)

Produce 100% Google Rich Results compliant JSON-LD markup (`audit_seo(target, only="schema")`).

## Active Standards (2026)
- Use actively supported types: `Product`, `Article`, `NewsArticle`, `BreadcrumbList`, `LocalBusiness`, `Organization`, `Event`, `Person`, `WebSite`.
- Avoid deprecated rich-result types: `FAQPage`, `HowTo`, `BookActions`, `CourseInfo`, `ClaimReview`, `EstimatedSalary`, `LearningVideo`, `SpecialAnnouncement`, `VehicleListing`, `PracticeProblem`.
- Consolidate JSON-LD blocks into a single `@graph` array and validate with `node tools/seo.js <target> --only schema` or `node tools/seotools.js extruct <target>`.
- Related reference: [schema-rich-results.md](schema-rich-results.md) and `skills/html/seo-schema.md`.
