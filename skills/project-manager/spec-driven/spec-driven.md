# Spec-Driven Development (`skills/project-manager/spec-driven/`)

Load `rules/project-manager/sdd.md` for new features or multi-file architecture work.

## Workflow
1. **Specify (`specs/active/<feature>.md`):** Goal, observable user/API behaviors, edge/error cases, explicit non-goals, and acceptance commands.
2. **Record Decisions (`docs/adr/`):** Add a short ADR when choosing a new schema, auth mechanism, external dependency, or architectural boundary.
3. **Test-First Execution:** Hand each atomic slice to the 4-stage pipeline (`PM -> Coder -> Tester -> Security Expert`) so red tests turn green against the spec.
4. **Archive:** Once all acceptance checks pass and `duzeltme.md` is empty, move the spec to `specs/archived/` and log via `log_devir`.
