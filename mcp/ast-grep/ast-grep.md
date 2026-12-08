---
name: ast-grep
description: AST-based structural code search and safe syntax-aware refactoring via ast_grep_search in master-suite.
---

# ast-grep — Structural Code Search & Refactoring

Search and refactor code by AST syntax instead of brittle regex (`ast_grep_search`).

## Usage
- Search: `ast_grep_search(pattern="console.log($$$ARGS)", path="src", lang="js")`
- Dry-run rewrite (`apply: false`): `ast_grep_search(pattern="var $A = $B", rewrite="const $A = $B", lang="js")`
- Apply in-place: Run `apply: true` only after verifying the dry-run preview.
