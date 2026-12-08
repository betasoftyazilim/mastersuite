# PLAYWRIGHT RULES

## PLAYWRIGHT E2E & BROWSER AUTOMATION INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **User-Facing Locators:** Prefer `getByRole`, `getByLabel`, `getByPlaceholder`, `getByText`, and `getByTestId`; avoid XPath and fragile CSS class chains.
2. **Web-First Auto-Waiting Assertions:** Always use `await expect(locator).toBeVisible()` / `toHaveText()` / `toHaveURL()`; forbid `page.waitForTimeout()`.
3. **Browser Context Isolation:** Each test runs in a fresh `BrowserContext`; reuse authentication via `storageState` files rather than logging in via UI on every test.
4. **Network & Deterministic Data:** Mock flaky third-party APIs with `page.route()` and seed test fixtures cleanly before navigation.
5. **Diagnostics & Viewports:** Enable `trace: 'on-first-retry'`, `screenshot: 'only-on-failure'`, and verify both mobile (`375px`) and desktop (`1280px`) layouts plus zero console/page errors.
6. **Page Object Restraint:** Use lightweight Page Objects only when flows are reused across multiple specs; avoid over-abstraction.
7. **Verification:** Run targeted specs (`npx playwright test path/to/spec.ts`) and report exact pass/fail output.
