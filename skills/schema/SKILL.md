---
name: schema
description: "Schema.org & JSON-LD Structured Data Expert. Google Rich Results compliant Product, Article, BreadcrumbList, LocalBusiness, Organization, and Event schemas."
disable-model-invocation: true
---

# /schema — Structured Data Expert

Produce 100% Google Rich Results compliant JSON-LD markup.

## Standards & Rules (2026 Current)
- Use actively supported types (`Product`, `Article`, `NewsArticle`, `BreadcrumbList`, `LocalBusiness`, `Organization`, `Event`).
- Avoid deprecated rich-result types (`FAQPage`, `HowTo`, `BookActions`, `CourseInfo`, `ClaimReview`, `EstimatedSalary`, `LearningVideo`, `SpecialAnnouncement`, `VehicleListing`, `PracticeProblem`).
- Consolidate JSON-LD blocks into a single `@graph` array inside `<footer>` and validate via `audit_seo(target, only="schema")`.
