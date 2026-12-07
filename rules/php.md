# PHP RULES (8.3/8.4)

## MODERN PHP 8.3/8.4 STANDARDS & DEFENSIVE GUARDRAILS
### 1. STRICT TYPING & DECLARATION
1. **Line 1 Declaration:** Every PHP file MUST begin with `<?php` on line 1, immediately followed by `declare(strict_types=1);`. No whitespace, HTML, or comment may precede or separate these statements.
2. **Explicit Type Signatures:** All function arguments, class properties, and method return values MUST be explicitly typed.
3. **Implicit Nullable Ban (PHP 8.4 Invariant):** Parameter signatures such as `function test(string $x = null)` are DEPRECATED in PHP 8.4 and STRICTLY FORBIDDEN. Use explicit nullable types: `function test(?string $x = null): void`.
4. **Strict Equality:** Loose comparisons (`==`, `!=`) are FORBIDDEN. Always utilize strict equality operators (`===`, `!==`).
5. **Terminal Return Types:** Methods returning nothing must be typed `: void`. Methods terminating execution or throwing exceptions must be typed `: never`.

### 2. DEFENSIVE NULL SAFETY & ARRAY ACCESS
1. **Array Coalescing Mandatory:** Direct unchecked array access (`$data['key']`) is FORBIDDEN due to `Undefined array key` fatal warnings. Always provide fallbacks via null coalescing: `$data['key'] ?? $default`.
2. **Nullsafe Object Chaining:** Never chain methods on nullable instances directly (`$order->getShipping()->getCountry()`). Enforce the nullsafe operator: `$order?->getShipping()?->getCountry() ?? 'TR'`.

### 3. FORMATTING & ANTI-MINIFY DISCIPLINE
1. **Anti-Minification:** Never compress, minify, or collapse PHP files into single lines.
2. **PSR-12 Standard:** Maintain strict 4-space indentation, clear control structure spacing, and multi-line readable signatures.

### 4. READ-BEFORE-WRITE PROTOCOL
- Before editing or authoring any PHP class, the agent MUST inspect the existing Model, Interface, Migration, and Service contracts. Never hallucinate nonexistent database columns, method names, or class namespaces.

## PHP OWASP SECURITY INVARIANTS & HARDENING RULES
### 1. SQL INJECTION ELIMINATION (100% PREPARED STATEMENTS)
1. **String Concatenation Ban:** Constructing SQL queries via string concatenation, variable interpolation (`"WHERE id = " . $id`), or raw format strings is STRICTLY FORBIDDEN.
2. **PDO Prepared Statements:** All database queries MUST use parameterized PDO prepared statements:
   ```php
   // CORRECT:
   $stmt = $pdo->prepare("SELECT id, name, email FROM users WHERE email = :email AND status = :status");
   $stmt->execute([':email' => $email, ':status' => 'active']);
   ```

### 2. XSS (CROSS-SITE SCRIPTING) PREVENTION
1. **Unescaped Echo Ban:** Directly outputting unescaped variables into HTML context (`echo $input;`) is FORBIDDEN.
2. **Mandatory Escaping:** All dynamic strings rendered in HTML must pass through `htmlspecialchars()` with explicit parameters:
   ```php
   echo htmlspecialchars($content ?? '', ENT_QUOTES, 'UTF-8');
   ```

### 3. MASS ASSIGNMENT PROTECTION
- When using ORMs (e.g., Eloquent), passing raw request arrays (`$request->all()`) directly into `Model::create()` or `update()` is FORBIDDEN.
- Always use validated datasets (`$request->validated()`) or explicit attribute whitelists (`$request->only([...])`).

### 4. FORBIDDEN DANGEROUS FUNCTIONS & PATTERNS
- **Error Suppression Operator (`@`):** BANNED. Never suppress errors with `@`. Handle errors defensively or via structured `try/catch`.
- **Arbitrary Code Execution:** `eval()`, `create_function()` are STRICTLY FORBIDDEN.
- **Variable Injection:** `extract()` and variable variables (`$$var`) are BANNED.
- **Insecure Deserialization:** `unserialize()` on untrusted inputs is FORBIDDEN; use `json_decode()` / `json_encode()`.

## PHP VERIFICATION HOOKS & DETERMINISTIC RESOLUTION PLAYBOOKS
### 1. TWO-STAGE VERIFICATION HOOK
1. **Stage 1 (Automated BOM Sanitization):** After modifying or writing any PHP file, execute the BOM audit tool:
   `node tools/bom.js --fix <filePath>`
2. **Stage 2 (CLI Syntax Check):** Verify AST validity with `php -l <filePath>` (PHP 8.3 is on PATH; if not, call the canonical binary `C:/Prolocal/bin/php/php-8.3.18-nts-Win32-vs16-x64/php.exe -l <filePath>` — the `& '...'` call operator is PowerShell-only and fails in Bash):
   Verification fails if the output does not contain `No syntax errors detected`.

### 2. PERFORMANCE INVARIANT: ZERO N+1 QUERIES
1. **Loop Query Ban:** Executing database queries or lazy-loading ORM relations inside `foreach`, `for`, or `while` loops is STRICTLY FORBIDDEN.
2. **Eager Loading:** Always batch fetch or eager load related entities prior to iteration:
   ```php
   // CORRECT:
   $posts = Post::with(['author', 'comments.user'])->get();
   ```
3. **Database Transactions:** Multi-table writes (orders, balances, stock updates) MUST be wrapped in ACID transactions with full rollback handling:
   ```php
   $pdo->beginTransaction();
   try {
       // execute operations
       $pdo->commit();
   } catch (\Throwable $e) {
       $pdo->rollBack();
       throw $e;
   }
   ```

### 3. ERROR RESOLUTION PLAYBOOKS
- **"Undefined array key":** Replace direct access with null coalescing: `$val = $data['key'] ?? null;`.
- **"Attempt to read property on null":** Chain the nullsafe operator: `$val = $obj?->nested?->target;`.
- **"Cannot modify header information - headers already sent":**
  1. Remove BOM bytes using `bom.js --fix`.
  2. Ensure zero leading whitespace before the opening `<?php` tag.
  3. Remove the trailing `?>` close tag to prevent accidental newline leaks.
