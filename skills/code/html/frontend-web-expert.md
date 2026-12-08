---
name: frontend-web-expert
description: Deep, gotcha-specific correctness rules for frontend web UI — Svelte, React, Vue, plain HTML/CSS, accessibility, and the "stuck UI" bug class (undefined-identifier crashes freezing state). Use when writing, editing, or reviewing any component/markup file (.svelte/.jsx/.tsx/.vue/.html/.css).
---

# Frontend Web Expert


## The single highest-value check: undefined identifiers in templates
Every framework below can ship a component whose `<script>` references a function/variable that was never declared, and the framework will **not catch it at build/type-check time** if the identifier is only reachable once specific state changes (e.g. inside a conditional branch or a list that's empty at first render). The bug then surfaces only at runtime, the FIRST time that branch actually renders, as a thrown error mid-render that aborts the DOM update — freezing whatever was on screen a moment earlier (a "Loading..." string, a stale list) with no visible error in the UI itself. **This is a confirmed, repeat-offender bug class, not a hypothetical** — before trusting any component that shows a loading/empty state that then populates, grep every identifier used in the template against what's actually declared in the `<script>` block (including props and imports), for every branch, not just the one currently visible in dev.

## Svelte-specific gotchas
- **Identifier referenced in the markup but never declared** (`export let`, a plain `let`, a `function`, or an import) — Svelte compiles it as a bare reference into the component's render/update function; if it's genuinely undefined, this throws `ReferenceError: X is not defined` the first time that markup path executes, not at compile time. Check every `{#if}`/`{#each}` branch's bindings, not just the default-visible one.
- **`$:` reactive statements with a hidden dependency** — Svelte 4-style `$:` re-runs based on statically-analyzed variable references in the statement; a dependency accessed indirectly (through a function call that reads outer state) won't be tracked, so the block silently goes stale.
- **Mutating an object/array in place without reassignment** (`arr.push(x)` alone, without `arr = arr`) doesn't trigger reactivity in Svelte 4-style components — either reassign, or use Svelte 5 runes (`$state`) where deep mutation is tracked.
- **Passing a function prop by reference across re-renders where identity matters** (e.g. into a memoized child) is less of an issue in Svelte than React, but a callback prop that's undefined because the parent never actually defined it will fail with the same "only crashes once called" pattern as above.

## React-specific gotchas
- **Missing dependency in a `useEffect`/`useCallback`/`useMemo` array** — the closure captures a stale value from the render it was created in; the effect either runs with outdated data or (if the missing dependency is a function that changes every render) causes an infinite re-render loop.
- **Missing/unstable `key` prop in a rendered list** — using array index as key when the list can reorder/filter causes React to misattribute component state/DOM nodes across re-renders (a classic source of "wrong item's input retains focus/value" bugs).
- **Directly mutating state** (`state.push(x); setState(state)`) instead of creating a new array/object — React's change detection for `useState`/props relies on reference inequality; mutating in place can make React skip the re-render entirely.
- **`dangerouslySetInnerHTML` with unsanitized content** — direct XSS vector; sanitize (DOMPurify or equivalent) before ever passing user-influenced HTML through it.

## Vue-specific gotchas
- **`v-html` with unsanitized content** — same XSS risk as React's `dangerouslySetInnerHTML`.
- **Mutating a prop directly inside a child component** — props are meant to flow one-way; mutating them directly works until the parent re-renders and overwrites the child's local change, producing a confusing "my change got reverted" bug. Emit an event and let the parent own the state instead.
- **Losing reactivity by destructuring a reactive object/props without `toRefs`** — a plain destructure grabs the current value once, not a live reactive reference.

## General HTML/CSS/accessibility/performance gotchas (all frameworks)
- **`<img>` without explicit `width`/`height` (or CSS `aspect-ratio`)** causes layout shift (CLS) as the image loads — always reserve the space up front.
- **Non-semantic clickable `<div>`** (a `<div onClick>`/`on:click` with no button/link role, no keyboard handler, no `tabindex`) is invisible to keyboard and screen-reader users — use a real `<button>`/`<a>`, or add the ARIA role and keyboard handling if a native element genuinely can't be used.
- **Missing/empty `alt` text on meaningful images**, and icon-only buttons with no `aria-label`/accessible text — both fail WCAG and screen-reader usability, not just a lint nitpick.
- **Unbounded/unhandled loading and error states** — every async data fetch driving the UI needs an explicit loading state AND an explicit error state shown to the user; a component that only implements the happy path silently looks broken (stuck spinner, blank screen) the moment the request is slow or fails.
- **z-index/stacking-context wars** from ad-hoc `z-index` values scattered across unrelated components — establish a small number of named stacking layers (e.g. via CSS custom properties) instead of guessing ever-larger numbers.
- **Un-debounced expensive handlers** on high-frequency events (`scroll`, `resize`, `input` triggering a network call) — debounce/throttle these explicitly.

## Verification
Run the framework's static check (`svelte-check`, `tsc`, ESLint's framework plugin) — but do not stop there; actually load the component in a browser and exercise every branch (empty state, populated state, error state), because the highest-value bug class here (undefined identifiers reached only in a specific branch) is exactly what static checking in this ecosystem has been observed to miss.

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md)
