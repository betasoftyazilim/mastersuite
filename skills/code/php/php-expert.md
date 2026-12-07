---
name: php-expert
description: Deep, gotcha-specific correctness and security rules for modern PHP (8.x) — strict typing, injection prevention, encoding, dangerous built-ins. Use when writing, editing, or reviewing any .php file.
---

# PHP Expert


## Type-safety & correctness gotchas
- **No `declare(strict_types=1);` at the top of the file** — without it, PHP coerces scalar arguments in weak mode (numeric strings such as `"5"` become `5`, `1.9` becomes `1` with a deprecation), so a type mistake becomes a silent wrong value instead of a `TypeError`. Non-numeric strings (`"abc"` for an `int` parameter) already throw `TypeError` in PHP 8.
- **Loose comparison (`==`, `!=`)** — in PHP 8 `0 == "abc"` and `0 == ""` are false (both were true in PHP 7), but `null == false`, `"0" == false`, `[] == false` and numeric strings (`"10" == "1e1"`) still compare loosely true; always use `===`/`!==` unless the coercion is genuinely intended and commented.
- **Implicit nullable parameters** (`function f(string $x = null)`) is deprecated — declare `?string $x = null` explicitly.
- **Direct array-key access without a fallback** (`$data['key']`) throws a warning/notice (and returns null) on a missing key rather than failing loudly or falling back cleanly — use `$data['key'] ?? $default`.

## Security gotchas (OWASP-relevant)
- **String-concatenated SQL** — building a query with `.` /interpolation from request data is SQL injection; always use PDO prepared statements with bound parameters.
- **Unescaped output into HTML** (`echo $userInput;`) is XSS — always pass through `htmlspecialchars($value, ENT_QUOTES, 'UTF-8')` (or the templating engine's auto-escaping) before rendering into HTML.
- **Mass assignment** — passing a raw request array (`$request->all()`) directly into a model's create/update without a validated/allow-listed field set lets an attacker set fields they shouldn't (e.g. `is_admin`).
- **Dangerous built-ins**: `eval()` and `create_function()` (arbitrary code execution), `extract()` and variable variables (`$$var`, namespace injection from array keys), `unserialize()` on untrusted input (object injection) — use `json_decode`/`json_encode` for untrusted structured data instead of PHP's native serialization.
- **The `@` error-suppression operator** hides the actual failure instead of handling it — use `try`/`catch` or an explicit check.

## Turkish-locale & encoding gotchas (relevant to any Turkish-language product)
- **`strtoupper()`/`strtolower()` on Turkish text** use ASCII case rules and corrupt `İ`/`ı`/`i`/`I` — use `mb_convert_case($text, MB_CASE_UPPER, "UTF-8")` or explicit Turkish case mapping.
- **BOM bytes (`\xEF\xBB\xBF`) at the start of a PHP file** cause "headers already sent" and broken JSON output — save PHP files as UTF-8 without BOM (avoid tools/editors that inject one by default).
- **`json_encode()` without `JSON_UNESCAPED_UNICODE`** turns non-ASCII characters (Turkish letters, etc.) into `\uXXXX` escapes unnecessarily — pass `JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR`.

## Verification
Run `php -l <file>` (syntax check) after every edit, plus the project's static analyzer (PHPStan/Psalm if configured) and test suite (PHPUnit/Pest). A file that passes `php -l` can still be a live SQL-injection or type-juggling bug — syntax validity is necessary, not sufficient.
