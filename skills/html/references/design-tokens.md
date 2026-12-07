# Design Tokens — The Standardization Pattern

The single change that fixes most of what `ui.js` flags: define every color, spacing value, and font size ONCE as a CSS custom property, and reference it everywhere instead of repeating raw literals.

```css
:root {
  /* Color scale — name by role, not by appearance (avoid --blue when the brand changes) */
  --color-primary: #336699;
  --color-primary-dark: #244a70;
  --color-accent: #e8963a;
  --color-text: #1a1a1a;
  --color-text-muted: #5f5f5f;
  --color-bg: #ffffff;
  --color-bg-alt: #f5f5f5;
  --color-border: #dcdcdc;

  /* Type scale — a small fixed set of steps, not an arbitrary size per component */
  --font-family-heading: "Poppins", sans-serif;
  --font-family-body: "Inter", sans-serif;
  --font-size-xs: 0.75rem;
  --font-size-sm: 0.875rem;
  --font-size-base: 1rem;
  --font-size-lg: 1.25rem;
  --font-size-xl: 1.5rem;
  --font-size-2xl: 2rem;

  /* Spacing scale — reuse Bootstrap's own scale where possible instead of inventing a second one */
  --space-1: 0.25rem;
  --space-2: 0.5rem;
  --space-3: 1rem;
  --space-4: 1.5rem;
  --space-5: 2rem;
}

@media (prefers-color-scheme: dark) {
  :root {
    --color-text: #f0f0f0;
    --color-bg: #121212;
    --color-bg-alt: #1e1e1e;
    --color-border: #333333;
  }
}
```

Usage — reference the token, never repeat the literal:

```css
h1, h2, h3 { font-family: var(--font-family-heading); color: var(--color-text); }
p { font-family: var(--font-family-body); font-size: var(--font-size-base); }
.card { background: var(--color-bg-alt); border: 1px solid var(--color-border); padding: var(--space-3); }
```

`ui.js`'s `DESIGN-TOKENS` check computes the real ratio of `var(--...)` usage to raw color literals — the target is not 100% (a one-off literal is sometimes fine) but a codebase where most colors are still raw hex values after this pattern is introduced means the tokens were defined but not actually adopted.
