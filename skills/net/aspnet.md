---
name: aspnet
description: ASP.NET Core API and service boundaries, hosting, middleware, resilience and observability.
---

# ASP.NET Core module

- Keep endpoint contracts explicit and validate input at the boundary.
- Keep middleware ordering deliberate: exception handling, correlation, authentication, authorization and endpoints must be verified in context.
- Use cancellation tokens for request-bound I/O and bounded timeouts for outbound calls.
- Avoid blocking the request thread with `.Result` or `.Wait()`.
- Use problem-details responses without leaking stack traces, connection strings or secret values.
- Verify the service with `dotnet build`, `dotnet test`, `dotnet format --verify-no-changes` and the project's API contract check.
