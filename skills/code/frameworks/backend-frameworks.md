# Backend Frameworks Module (Laravel, Django, Rails)

Load the matching rulebook via `get_domain_guidance`: `laravel`, `django`, or `rails`.

## Key Workflow
- **Laravel:** `FormRequest` validation, Services/Actions, Policies, Eloquent `with()` eager loading, `config()` (never raw `env()`), reversible migrations.
- **Django:** Forms/DRF Serializers, `select_related`/`prefetch_related`, `transaction.atomic()`, strict `ALLOWED_HOSTS`/CSRF/permissions.
- **Rails:** Strong params, Pundit/CanCanCan authorization, `includes`/`preload`, parameterized ActiveRecord queries, idempotent ActiveJobs.
