# DJANGO RULES

## DJANGO ORM, VIEWS & SECURITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Explicit Settings & Secrets:** Never commit `SECRET_KEY`, `DEBUG = True`, or `ALLOWED_HOSTS = ['*']` for production; load secrets from environment variables.
2. **ORM Performance:** Eliminate N+1 queries with `select_related()` and `prefetch_related()`; use `only()`/`defer()`, database indexes, and `bulk_create`/`bulk_update` for batches.
3. **Atomic Writes & Migrations:** Wrap multi-model mutations in `transaction.atomic()`; keep migrations small, explicit, and backward-compatible.
4. **Service & Validation Layer:** Validate inputs through Django Forms or DRF Serializers (never trust raw `request.POST`/`request.data`); keep views thin and business logic in services/managers.
5. **Security & Auth:** Enforce permission/login checks on every non-public view, keep CSRF middleware active, and forbid `mark_safe()` or `.raw()`/`.extra()` with unparameterized user input.
6. **Type Hints & Clean Apps:** Keep apps cohesive, use type annotations on services/serializers, and avoid circular imports.
7. **Verification:** Run `python manage.py check` and targeted `pytest` / `manage.py test` before completion.
