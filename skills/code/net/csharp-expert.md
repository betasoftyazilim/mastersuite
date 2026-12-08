---
name: dotnet-expert
description: Unified .NET 9/10 / C# 12-14 / WPF-XAML / CommunityToolkit.Mvvm / EF Core (SQLite + SQL Server) / concurrency / MSBuild rules plus the XAML luxury design system. Use for any .cs, .xaml, .csproj file.
---

# .NET / C# / WPF master module

Rules: `rules/code/net.md` (always) + `rules/core.md`. Deep audit without a compiler: `node tools/audit.js <path>` (async/UI blocking, XAML virtualization, DataGrid rules, disposables). Build gate: `dotnet build` = 0 errors, 0 warnings.

## 1. C# gotchas
### Async gotchas
- **`async void`** swallows exceptions thrown inside it — nothing awaits it, so nothing can observe or propagate the failure (except crashing the process via `AppDomain.UnhandledException` if it's truly unobserved). Use `async Task` everywhere except top-level event handlers that the framework requires to be `void`.
- **`.Result` / `.Wait()` on a Task from synchronous code** can deadlock when a `SynchronizationContext` is present (classic ASP.NET, WPF/WinForms UI thread) — the continuation wants to resume on the captured context, which is blocked waiting on `.Result`. Use `await` all the way up, or `ConfigureAwait(false)` in library code that doesn't need the context.
- **Forgetting to `await` a Task** — the call fires but the method returns before it completes; exceptions from it become unobserved (and in some runtimes, terminate the process on GC of the faulted task).

### Resource & correctness gotchas
- **Not disposing `IDisposable`** (file streams, DB connections, HTTP clients used incorrectly, WebView2/UI resources) — always `using`/`using var`, or dispose explicitly in a `finally`. A missing `Dispose()` on something backed by an OS handle leaks that handle, not just managed memory.
- **Mutable structs** — a struct is a value type; mutating a copy (e.g. a struct returned from a property, or an element read out of a `List<T>` by value) doesn't mutate the original, which is a common silent-no-op bug. Prefer immutable structs or use classes when shared mutable identity is actually needed.
- **LINQ deferred execution enumerated multiple times** — a `Where`/`Select` chain re-runs its source on every enumeration; if the source has side effects, or is expensive, enumerating the same `IEnumerable<T>` twice (e.g. once for a `Count()` check and again in a `foreach`) does the work twice and can see different results if the source mutates between calls. Materialize with `.ToList()`/`.ToArray()` when you need a stable, single-pass snapshot.
- **String concatenation in a loop** (`s += x`) allocates a new string every iteration — use `StringBuilder` for anything beyond a handful of iterations.
- **Nullable reference type warnings suppressed with `!`** instead of fixed — the `!` operator only silences the compiler; the `NullReferenceException` still happens at runtime if the value actually is null.

### EF Core / data-access gotchas
- **N+1 queries from lazy-loaded navigation properties accessed in a loop** — each iteration triggers a separate round-trip. Use `.Include()`/`.ThenInclude()` (eager loading) or projection to fetch what's needed in one query.
- **Tracking vs. no-tracking queries** — read-only query paths should use `.AsNoTracking()`; leaving change tracking on for large read-only result sets wastes memory and CPU for no benefit.

### Verification
Build with warnings treated seriously (nullable reference type warnings especially — don't blanket-suppress them), and run the project's test suite. For anything async, actually exercise the call path under load or concurrency once, not just a single happy-path call — deadlocks and races here are notoriously invisible in a single-threaded manual test.
- **Value types:** prefer `readonly record struct` / `readonly struct`; a custom numeric struct (e.g. `Money`) implements `+ - unary-`, `IComparable<T>` and formatting.

## 2. Concurrency & Asynchronous Patterns
- **Abstraction Hierarchy:**
  - **Level 1 (I/O & DB):** Standard `async/await` with `CancellationToken ct = default`.
  - **Level 2 (CPU-bound):** `Parallel.ForEachAsync` with controlled `MaxDegreeOfParallelism`.
  - **Level 3 (Pipelines/Queues):** `System.Threading.Channels` (`Channel.CreateBounded<T>`) for producer/consumer work queues.
  - **Level 4 (In-Memory State):** `ConcurrentDictionary<TKey, TValue>` and `Interlocked`. Avoid raw `lock` across async boundaries.
- **Deadlock & Exception Prevention:**
  - **Never use `async void`** except for top-level framework event handlers. All async logic must return `Task` or `ValueTask`.
  - **Never block with `.Result` or `.Wait()` on UI threads** — this causes guaranteed deadlocks with WPF's `SynchronizationContext`. Always await asynchronously inside an `IAsyncRelayCommand`.
  - Coordinate concurrent tasks using `Task.WhenAll` or `Task.WhenAny`.

## 3. WPF, XAML & MVVM Toolkit Architecture
- **Separation of Concerns:**
  - Views are strictly declarative (XAML). All business rules and state belong in ViewModels and Services.
- **CommunityToolkit.Mvvm:**
  - Use `[ObservableProperty]` and `[RelayCommand]` / `AsyncRelayCommand`.
  - Use `NotifyCanExecuteChanged()` or `[NotifyCanExecuteChangedFor]` when command preconditions change.
- **UI Threading & Dispatcher:**
  - UI elements must only be manipulated on the UI thread. For background updates, use `Application.Current.Dispatcher.InvokeAsync(...)`.
- **DataGrid Mastery & Dynamic Column Ordering:**
  - Always enable `CanUserReorderColumns="True"` for user-driven reordering.
  - When reordering columns programmatically or restoring from persistence, assign unique sequential `DisplayIndex` (0 to N-1) to avoid WPF collision shifts.
  - Exclude selection CheckBox headers from visible column customize menus.
  - Preserve UI virtualization: Avoid wrapping DataGrids in unconstrained `StackPanel` controls without fixed dimensions; place them in `Grid` rows with `*` sizing.
- **Styles & Resources:**
  - Centralize theme dictionaries (`Palette.xaml`, `Controls.xaml`). Use `StaticResource` for static design tokens and `DynamicResource` only when live theme switching is required.

## 4. Entity Framework Core (EF Core 9/10) & Dual-Provider Storage
- **Dual-Engine Architecture (SQLite & SQL Server):**
  - All migrations and DDL must execute idempotently:
    - **SQLite:** `CREATE TABLE IF NOT EXISTS`, `PRAGMA table_info`, `COLLATE TURKISH_CI`.
    - **SQL Server:** `IF OBJECT_ID(...) IS NULL`, `sys.columns`, `sys.indexes`, `NVARCHAR(MAX)`.
  - Drop dependent `DEFAULT` or `FOREIGN KEY` constraints before altering columns in SQL Server, then re-add constraints.
  - Join existing database transactions: `command.Transaction = context.Database.CurrentTransaction?.GetDbTransaction()`.
- **Query Optimization:**
  - Always apply `.AsNoTracking()` on read-only queries to bypass change tracker memory overhead.
  - Prevent N+1 queries using eager loading (`.Include()` / `.ThenInclude()`) or direct DTO projections (`.Select(...)`).
  - Use `EF.CompileAsyncQuery` for hot-path lookups.
  - Parameterize all raw SQL queries (`FromSqlRaw`, `SqlQueryRaw`) against injection.
- **Lifetime:** `DbContext` is short-lived (unit of work), never shared across threads. Keep transactions short and lock order identical everywhere (SQL 1205); upsert idempotently instead of swallowing duplicate-key errors (2627/2601). Production schema changes only through reviewed idempotent scripts.

## 5. MSBuild Diagnostics & Zero-Error Build Protocol
- **Pre-flight Check:** Verify method signatures, operators, and namespace imports before running compilers.
- **Compilation Gate:** Run `dotnet build` targeting 0 Errors and 0 Warnings.
- **Automated Tests:** Execute `dotnet test` to confirm regressions, database operations, and calculations pass cleanly.
- **Surgical Diff Principle:** Keep code edits concise and strictly targeted to the user request.

## 6. XAML design system
- **Curated Luxury Color Palette (Zero-Slop Rule):**
  - **Forbidden:** Never use default harsh colors (`#ff0000`, `#0000ff`, flat generic gray `#808080`).
  - **Canvas & Surface:** Light canvas `#f8fafc` / `#f1f5f9`, elevated card `#ffffff`, dark canvas `#0f172a`.
  - **Borders & Dividers:** 1px subtle boundary `#e2e8f0`, active/input boundary `#cbd5e1`.
  - **Brand Primary Accent:** Deep luxury indigo `#2563eb` / `#1d4ed8`, hover `#1e40af`, focus ring `#93c5fd`.
  - **Text Hierarchy:** Primary `#0f172a` (high contrast), secondary `#475569` (muted slate), caption `#94a3b8`.
  - **Semantic Badges:** Success (`#ecfdf5` / `#059669`), Warning (`#fffbeb` / `#d97706`), Danger (`#fef2f2` / `#dc2626`).
  - **Contrast Discipline:** Strict WCAG 2.2 AA compliant contrast ratio (minimum 4.5:1 for body text).
- **Typography & Scale:**
  - Modern font stack: `FontFamily="Segoe UI Variable, Segoe UI, -apple-system, sans-serif"`.
  - Scale:
    - Display / Section Title: 14-16pt SemiBold (`#0f172a`)
    - Body Text: 12-13pt Regular / Medium (`#1e293b`)
    - Metadata / Caption: 10-11pt Medium (`#64748b`)
    - Badges / Monospace: 9.5-10pt SemiBold Consolas / Segoe UI
- **Containers, Cards & Visual Hierarchy:**
  - Standard Corner Radius: `CornerRadius="6"` or `"8"` on cards/dialogs; `"4"` on buttons/inputs.
  - Subtle Elevation: Low-opacity diffuse shadows (`BlurRadius="12-16"`, `Opacity="0.08-0.12"`, `ShadowDepth="2-3"`, `Direction="270"`).
  - Clean 1px border cards (`Background="#ffffff" BorderBrush="#e2e8f0" BorderThickness="1"`).
- **DataGrid & Table Excellence:**
  - Clean borderless rows with subtle horizontal dividers (`GridLinesVisibility="Horizontal"` with `#f1f5f9`).
  - Generous padding: cell `Padding="10,7"` to prevent cramped data layouts.
  - Header styling: `FontWeight="SemiBold"`, `#475569`, background `#f8fafc`, 1px bottom border `#e2e8f0`.
  - Hover highlights: Row hover trigger with subtle background transition (`#f8fafc` or `#f1f5f9`).
  - Virtualization safety: Always use `VirtualizingStackPanel.IsVirtualizing="True"` and `ScrollUnit="Pixel"`.
- **Micro-Animations & Smooth Transitions:**
  - EventTrigger & Storyboards for state changes (`ColorAnimation`, `DoubleAnimation` with 120-180ms ease).
  - Explicit focus indicators for keyboard navigation (`FocusVisualStyle` or 2px outline on `:focus-visible`).
- **Tabs, Dialogs & Navigation:**
  - Active Tab: Top accent line (2.5px `#2563eb`), white surface connected seamlessly to content panel.
  - Modal Backdrop: 30-40% dark slate scrim with centered floating modal dialog.
  - Zero-Modal Philosophy: Favor clean inline drawer/card tables over disruptive popup modals where possible.
