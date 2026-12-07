# Web UI profile

Review sequence and evidence ownership: [unified review](../html/design/review.md). This module supplies web-specific details only; do not activate a second design workflow.

- Start with semantic HTML, native buttons/links and a clear heading/landmark
  hierarchy. Use ARIA only to express semantics that native HTML cannot express.
- Every input has a visible label or an explicit accessible name. Icon-only
  controls have a localized `aria-label`; placeholder text is supplementary.
- Every image has the correct alternative text and reserved layout space.
- Use mobile-first responsive constraints, a 4px/8px-compatible token scale, and
  `:focus-visible`. Never remove focus outlines without an equally visible
  replacement.
- Add reduced-motion handling for transitions and animations. Confirm contrast
  with a contrast tool; the static checker cannot infer composited colors.
- Check keyboard traversal, zoom/reflow, touch spacing and loading/error/empty
  states in a real browser before sign-off.

Verification: `node tools/uiux.js <path>`, `node tools/ui.js <path>`, and when
applicable `node tools/seo.js <file> --only=headings,dom,schema`.
