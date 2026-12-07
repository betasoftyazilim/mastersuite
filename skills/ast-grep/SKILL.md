---
name: ast-grep
description: AST-based structural code search and safe syntax-aware refactoring via ast_grep_search in master-suite.
---

# ast-grep — Yapısal Kod Arama ve Dönüştürme

Regex yerine dilin AST sözdizimini anlayarak arama ve güvenli refactoring yapar (`ast_grep_search`).

## Kullanım
- Arama: `ast_grep_search(pattern="console.log($$$ARGS)", path="src", lang="js")`
- Önizlemeli Değiştirme (`apply: false`): `ast_grep_search(pattern="var $A = $B", rewrite="const $A = $B", lang="js")`
- Toplu Uygulama: Yalnızca önizleme doğrulandıktan sonra `apply: true` ile çalıştırın.
