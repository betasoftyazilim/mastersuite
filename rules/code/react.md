# REACT RULES

## REACT ARCHITECTURAL & PERFORMANCE INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Functional Components & Hooks:** Use functional components with explicit TypeScript prop interfaces; never mutate state directly.
2. **State Minimalism:** Derive computed values during render instead of duplicating state in `useEffect`. Keep state colocated near its consumers.
3. **Effect Discipline:** Reserve `useEffect` strictly for external synchronization (subscriptions, DOM APIs, timers) and always return a cleanup function.
4. **Render Performance:** Avoid inline object/function creation on hot memoized children; use stable `key` props (never array index for reorderable lists) and lazy-load heavy routes/components (`React.lazy` + `Suspense`).
5. **Error & Loading Boundaries:** Wrap async trees in Error Boundaries and handle loading, empty, and error states explicitly.
6. **Security & Accessibility:** Never use `dangerouslySetInnerHTML` with unsanitized input; enforce semantic HTML, keyboard navigation, and proper `aria-*` attributes.
7. **Verification:** Run type-check (`tsc --noEmit`), linter, and component tests on touched modules before completion.
