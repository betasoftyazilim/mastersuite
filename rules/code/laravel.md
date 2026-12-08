# LARAVEL RULES

## LARAVEL ARCHITECTURAL, ELOQUENT & SECURITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Thin Controllers:** Keep HTTP controllers minimal; extract validation into `FormRequest`, business logic into Services/Actions, and authorization into Policies/Gates.
2. **Eloquent & N+1 Prevention:** Always eager-load relationships (`with()`), select only needed columns, paginate lists, and enable `Model::preventLazyLoading()` in non-production.
3. **Mass Assignment & SQL Safety:** Define explicit `$fillable` (never `$guarded = []` blindly); use Eloquent/Query Builder parameter bindings and never interpolate user input into `DB::raw()`.
4. **Migrations & Schema:** Make migrations reversible (`up`/`down`), index foreign keys and hot query columns, and use `utf8mb4_turkish_ci` / `utf8mb4` for Turkish data integrity.
5. **Config, Queues & Transactions:** Read env vars exclusively via `config()` (never `env()` outside `config/`), wrap multi-table writes in `DB::transaction()`, and offload slow I/O to queued Jobs.
6. **Blade & Security:** Escape output with `{{ }}` (forbid `{!! !!}` on untrusted HTML), enforce CSRF on state-changing routes, and rate-limit auth/API endpoints.
7. **Verification:** Run `php -l` on touched files and targeted `php artisan test` suites before completion.
