# Bootstrap 5 Component Standard

The exact rules `ui.js` checks, with correct/incorrect examples.

## Grid: container -> row -> col, no exceptions

**Wrong** — a wrapper div between `.row` and `.col`, and no `.container` ancestor at all:
```html
<div class="row">
  <div class="wrapper">
    <div class="col-md-6">A</div>
  </div>
</div>
```

**Correct:**
```html
<div class="container">
  <div class="row g-3">
    <div class="col-12 col-md-6">A</div>
    <div class="col-12 col-md-6">B</div>
  </div>
</div>
```

Nested grids are legal — a `.row` inside a `.col` inside an outer `.row`/`.container` is fine, because the linter checks for a `.container`/`.container-fluid` ancestor *anywhere* up the tree, not just the immediate parent.

## Vanilla JS only — no jQuery

Bootstrap 5 dropped its jQuery dependency entirely. Including `jquery.js`/`jquery.min.js` (or any `code.jquery.com` reference) alongside Bootstrap 5 is a regression to the Bootstrap 4 mental model and adds dead weight — every Bootstrap 5 component API (`bootstrap.Modal`, `bootstrap.Dropdown`, etc.) is plain JS.

## `data-bs-*`, not `data-*`

Bootstrap 4 used bare `data-toggle`, `data-target`, `data-dismiss`, `data-ride`. Bootstrap 5 namespaced all of them under `data-bs-`:

| Bootstrap 4 (wrong in a v5 project) | Bootstrap 5 (correct) |
|---|---|
| `data-toggle="modal"` | `data-bs-toggle="modal"` |
| `data-target="#id"` | `data-bs-target="#id"` |
| `data-dismiss="alert"` | `data-bs-dismiss="alert"` |
| `data-ride="carousel"` | `data-bs-ride="carousel"` |

## Local assets, not a CDN

```html
<!-- Wrong for this project's standard: -->
<link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.0/dist/css/bootstrap.min.css" rel="stylesheet">

<!-- Correct: -->
<link href="/assets/css/bootstrap.min.css" rel="stylesheet">
<script src="/assets/js/bootstrap.bundle.min.js"></script>
```

## Icon-only buttons need an accessible name

Not currently automated by the linter (no reliable way to distinguish a decorative icon from the only content of a button via regex alone) — but part of the same standard: an icon-only button needs `aria-label` or a visually-hidden text node, e.g.:

```html
<button type="button" class="btn btn-outline-danger btn-sm" aria-label="Delete Record">
  <i class="bi bi-trash" aria-hidden="true"></i>
</button>
```
