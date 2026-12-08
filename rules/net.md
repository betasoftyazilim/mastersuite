# .NET / C# / WPF RULES (always loaded for .cs .xaml .csproj)

1. **No UI freezes or deadlocks:** never `.Result` / `.Wait()` / `GetAwaiter().GetResult()`; `await` (IAsyncRelayCommand in MVVM). No `async void` except framework event handlers. UI elements only on the UI thread (`Dispatcher.InvokeAsync`).
2. **EF Core:** short-lived `DbContext`; `.AsNoTracking()` on read-only queries; no N+1 (`.Include` or `.Select` projection); parameterize raw SQL; SQLite and SQL Server migrations separate, both idempotent (`IF NOT EXISTS`, `sys.columns` checks); consistent table lock order; drop dependent DEFAULT/FK constraints before altering a SQL Server column.
3. **DataGrid:** `CanUserReorderColumns="True"`; unique sequential `DisplayIndex` 0..N-1 when restoring order; selection checkbox column excluded from the customize menu; never in an unconstrained `StackPanel` (loses virtualization) — host it in a `Grid` row with `*`.
4. **Design:** curated slate/indigo palette, no harsh `#ff0000`/`#0000ff`, WCAG 2.2 AA contrast, theme tokens in resource dictionaries (see skills/code/net/csharp-expert.md §6).
5. **Resources:** `using var` on every `IDisposable`/`IAsyncDisposable`; no `!` to silence nullable warnings; no string `+=` in loops.
6. **Analyzer proof:** Enable the SDK analyzers and code style in the project when the repository policy requires it (`EnableNETAnalyzers`, `AnalysisMode`/`AnalysisLevel`, `EnforceCodeStyleInBuild`, `TreatWarningsAsErrors`); do not hide CA/IDE warnings globally.
7. **Dependency proof:** Run `node tools/lint.js <path> --only=dotnet-package-audit` for direct and transitive NuGet vulnerabilities. `SKIPPED` must state the SDK/cache limitation.
8. **Formatting proof:** Run `node tools/lint.js <path> --only=dotnet-format`; this verifies whitespace, style and analyzer formatting with `--verify-no-changes`.
9. **Build proof:** `dotnet build` 0 errors / 0 warnings, `dotnet test` for migrations and domain logic, `node tools/audit.js <path>`, `node tools/verify.js <path>`.
10. **Modal/overlay backdrop:** NEVER put a dimmed or shadowed backdrop behind modal dialogs, lock panels or overlays (no semi-transparent `#80xxxxxx` scrim, no `BlurEffect`, no `DropShadowEffect` backdrop). Use a flat opaque surface or the app's own native modal look. Owner rule 2026-10-22, all .NET/WPF projects.
