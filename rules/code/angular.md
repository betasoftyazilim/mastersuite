# ANGULAR RULES

## ANGULAR STANDALONE & SIGNALS INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Standalone & Strict Mode:** Use standalone components, strict TypeScript (`strict: true`, `strictTemplates: true`), and lazy-loaded feature routes (`loadComponent` / `loadChildren`).
2. **Signals & OnPush:** Default to `ChangeDetectionStrategy.OnPush`; prefer Signals (`signal`, `computed`, `input`, `output`) for local/synchronous state and RxJS for async streams.
3. **Subscription Safety:** Never leak subscriptions; use `async` pipe, `toSignal()`, or `takeUntilDestroyed()`.
4. **Control Flow & DI:** Use modern control flow (`@if`, `@for` with `track`, `@switch`) and `inject()` for dependency injection.
5. **Security:** Rely on Angular's built-in sanitization; never call `bypassSecurityTrust*` on untrusted user input.
6. **Separation of Concerns:** Keep templates declarative and move business/HTTP logic into injectable services with typed DTOs.
7. **Verification:** Run `ng build` / `tsc --noEmit` and targeted specs before completion.
