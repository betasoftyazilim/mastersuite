---
name: mobile
description: Native Android (Kotlin/Compose) and iOS (SwiftUI) plus mobile Core Web Vitals.
command: "/mobile"
agents:
  - "agents/code/mobile-engineer.md"
rules:
  - "rules/code/mobile.md"
schema: "schema/orchestration.json"
---

# 📱 /mobile, /apk, /android, /ios — Unified Mobile Engineering Master Skill

> **Unified Domain:** Native Android APK/AAB, Jetpack Compose, Kotlin, Native iOS, Mobile Performance  
> **Slash Commands:** `/mobile`, `/apk`, `/android`, `/ios`  
> **Matching Agent:** `agents/mobile/agent.md`  
> **Matching Schema:** `schema/domains/mobile.json`  
> **Matching Rules:** `rules/code/mobile.md`  

---

## 📚 Specialized Modules
- [android-apk.md](android-apk.md) — the mobile master module: architecture/lifecycle, Compose + Material 3, coroutines/Flow, Room/Retrofit, security, Gradle/R8, QA, cross-platform gotchas.
- [mobile-optimization-expert.md](mobile-optimization-expert.md) — Mobile Web Vitals (LCP, INP, CLS), touch target budgets (48x48px).
- `references/` — Official [android.md](references/android.md) and [ios.md](references/ios.md) reference architecture.

## Hızlı Kurallar (/mobile)
- LCP (Largest Contentful Paint) < 2.5s.
- INP (Interaction to Next Paint) < 200ms.
- CLS (Cumulative Layout Shift) < 0.1.
- Dokunma hedefleri minimum 48x48px.
- UI/UX gate: `node tools/uiux.js <yol>`; read `rules/design/ui-ux.md` and `skills/ui-ux/mobile.md` for accessible labels, Dynamic Type, safe areas and reduced motion.
