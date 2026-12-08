---
name: ui-ux
description: Design-system and accessibility review for Web, .NET XAML/WPF, Android/Compose and iOS/SwiftUI interfaces.
command: "/ui-ux"
agents:
  - "agents/design/ui-ux-reviewer.md"
rules:
  - "rules/design/ui-ux.md"
schema: "schema/orchestration.json"
---

# UI/UX Engineering Skill

Use this skill for explicit design-system and accessibility reviews, and native
WPF/XAML, Compose or SwiftUI interface work. For web page/component creation or
redesign, start with `../html/SKILL.md`; load this skill only when a separate
UI/accessibility review is needed. The goal is a consistent visual language with platform-correct behavior,
not a generic style rewrite.

## Routing

Read only the platform module needed by the task:

- [../html/design/review.md](../html/design/review.md) for web design review; [web.md](web.md) remains the platform-specific checklist.
- [net-xaml.md](net-xaml.md) for .NET, WPF, XAML and desktop UI Automation.
- [mobile.md](mobile.md) for Android, Compose, iOS and SwiftUI.
- [design-system.md](design-system.md) when tokens, components or visual language
  are being created or unified.

Always load `rules/design/ui-ux.md` for UI work. Keep the existing project stack and
design lock unless the user explicitly requests a redesign.

## Operating contract

1. State the user task, platform, existing tokens and unknowns before changing UI.
2. Prefer semantic/native controls and existing components over custom interaction
   primitives.
3. Design the full state matrix: default, focus, pressed, disabled, loading,
   empty, error and success.
4. Run `node tools/uiux.js <path>` and the matching platform checks. Treat FAIL as
   blocking; report WARN, SKIPPED and MANUAL evidence literally.
5. Do not claim visual or assistive-technology success without a real render,
   keyboard/screen-reader or device check. A static pass is not proof of polish.
