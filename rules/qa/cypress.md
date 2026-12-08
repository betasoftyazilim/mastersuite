# CYPRESS RULES

## CYPRESS E2E & COMPONENT TESTING INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Resilient Selectors:** Target elements via `data-cy` / `data-testid` or accessible roles/labels; avoid brittle CSS layout chains or nth-child selectors.
2. **Zero Arbitrary Waits:** Forbid `cy.wait(3000)`; intercept network calls with `cy.intercept(...).as('alias')` and wait on `@alias` or assert DOM state directly (relying on Cypress retry-ability).
3. **Test Independence:** Every `it()` block must be independently runnable; seed state programmatically via `cy.request()` / `cy.task()` and cache auth with `cy.session()`.
4. **Clean Command Chains:** Never assign return values of Cypress commands to synchronous variables; chain with `.then()` and keep custom commands small and typed.
5. **Viewport & Console Hygiene:** Verify critical flows at both desktop and mobile viewports and fail on unexpected uncaught page errors.
6. **No External Flakiness:** Stub third-party analytics/payment APIs in E2E runs; never hit live production services.
7. **Verification:** Run targeted specs (`npx cypress run --spec ...`) and report exact spec pass/fail results.
