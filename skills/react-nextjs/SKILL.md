---
name: react-nextjs
description: Production React 19 and Next.js App Router patterns (Server Components, Server Actions, hydration safety, Core Web Vitals).
---

# React & Next.js Best Practices

1. **Server-First (RSC):** Keep components as Server Components by default; add `'use client'` only at interactive leaf boundaries.
2. **Data & Mutations:** Validate all Server Action / Route Handler inputs with Zod; never expose server-only secrets to client bundles.
3. **Hydration & Performance:** Avoid browser-only globals (`window`, `Date.now()`) during initial render; optimize LCP images (`next/image` with `priority` on hero) and prevent INP main-thread blocking.
4. **Zero Inline Styles/Scripts:** Keep styling in CSS modules/Tailwind/external stylesheets and pass `audit_ui` + `audit_seo`.
