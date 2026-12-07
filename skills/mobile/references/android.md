# Android / Kotlin / Jetpack Compose Gotchas & Guidelines

## 1. Concurrency, Memory & Lifecycle
- **Context Leaks:** Never hold an `Activity`, `Fragment`, `Context`, or `View` reference in a Singleton, Companion object, static field, or un-scoped callback. Use `ApplicationContext` only where an application-level context is strictly needed.
- **Unscoped Coroutines:** Never launch coroutines on `GlobalScope`. Always bind jobs to `viewModelScope` or `lifecycleScope`.
- **Flow Collection Leak in Background:** Deprecated `launchWhenStarted` / `launchWhenResumed` suspends the coroutine while keeping upstream Flow producers active in the background. Always use `repeatOnLifecycle(Lifecycle.State.STARTED)` or `flowWithLifecycle` in Compose.
- **Process Death & Recreation:** Do not rely solely on in-memory variables. Persist ephemeral UI state via `SavedStateHandle` and critical business data in Room/DataStore.

## 2. Jetpack Compose & Performance
- **Recomposition Traps (Unstable Classes):** Standard `List<T>`, `Set<T>`, and classes from non-compose modules are considered unstable by the Compose compiler by default. Wrap them in `@Immutable` or `@Stable` wrappers or use `kotlinx.collections.immutable` to enable smart recomposition skipping.
- **High-Frequency State Reads:** Reading animation or scroll offsets directly in composition causes recomposition on every frame (60/120fps). Always defer state reads to the layout/draw phase via lambda modifiers (e.g. `Modifier.offset { ... }`).
- **Missing `derivedStateOf`:** When deriving UI state from another state that changes more frequently than the output (e.g., `showScrollToTopButton = scrollState.firstVisibleItemIndex > 0`), wrap the calculation in `derivedStateOf` to prevent unnecessary recompositions.
- **Modifier Ordering:** Modifier sequence matters: `Modifier.size(100.dp).padding(16.dp)` creates a 100dp element with internal padding. `Modifier.padding(16.dp).size(100.dp)` creates a 132dp total footprint.

## 3. Data Layer & Networking
- **Network on Main Thread:** Network calls on the UI thread trigger immediate `NetworkOnMainThreadException`. Ensure Retrofit interface methods are declared with `suspend` and dispatchers default to `Dispatchers.IO`.
- **Token Refresh Race Conditions:** Handle OAuth/JWT token expirations in an OkHttp `Authenticator` with synchronization / mutex locks to avoid multiple concurrent refresh calls triggering logout loops.
- **Room Multi-Table Queries:** For complex relational data, avoid multiple independent queries in ViewModels. Use Room `@Transaction` with `@Relation` or embedded DTO projections.

## 4. Security & Permissions
- **PendingIntent Missing Flags:** In Android 12+ (API 31+), all `PendingIntent` instances MUST declare either `FLAG_IMMUTABLE` or `FLAG_MUTABLE`. Omitting this causes an instant `IllegalArgumentException`.
- **Exported Components:** Any `<activity>`, `<service>`, or `<receiver>` with an `<intent-filter>` must explicitly declare `android:exported="true"` or `"false"`. Leaving it implicit on API 31+ causes installation failure.
- **Implicit Intent Redirection:** Validating untrusted Intents: Never pass an Intent received from an external caller directly to `startActivity()` without sanitizing component targets.

## 5. Build & Verification
- **StrictMode Activation:** Enable `StrictMode.setThreadPolicy` and `StrictMode.setVmPolicy` in `Application.onCreate()` on debug builds to instantly detect main-thread disk/network I/O and leaked cursors/sockets.
- **LeakCanary:** Keep LeakCanary active on debug variants to trap Activity/Fragment leaks before reaching QA.

## 6. Lifecycle and list handling (additional)
- **Configuration changes:** rotation recreates the Activity; keep state in `ViewModel`/`SavedStateHandle` instead of opting out of recreation in the manifest.
- **RecyclerView:** use `ListAdapter`/`DiffUtil`; `notifyDataSetChanged()` for small changes loses scroll position and animations.
- **Intent flags / back stack:** wrong launch mode or missing flags create duplicate Activities and broken back navigation.
