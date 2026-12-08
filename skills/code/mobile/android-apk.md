---
name: mobile-expert
description: Unified mobile module - Android (Kotlin, Compose, Material 3, Coroutines/Flow, Room, Retrofit, Gradle/R8), iOS pointers and cross-platform gotchas. Use for .kt .swift .gradle AndroidManifest Info.plist work.
---

# Mobile master module

Rules: `rules/code/mobile.md` + `rules/core.md`. Deep audit without a toolchain: `node tools/audit.js <path> --only=mobile` (manifest flags, Gradle versions, Compose, plist, Swift, Flutter). Platform gotchas: `references/android.md` or `references/ios.md` (only the one you touch).

# Unified Mobile App Master Expert (`ag-mobileapp-expert`)

> **Governed by the Zero-Error Doctrine & Karpathy Surgical Discipline:**
> 1. Think deeply before writing or changing mobile code.
> 2. Keep diffs surgical and focused strictly on the targeted platform.
> 3. Zero main-thread blocking, zero unhandled lifecycle crashes, zero memory leaks.
> 4. Verification before completion: 0 Lint/Compilation errors, tests passing, UI rendering verified.

---

## 1. Core Architecture & Lifecycle Governance
- **Unidirectional Data Flow (UDF) & MVI/MVVM:**
  - State flows down via immutable `StateFlow<UiState>`. Events flow up via user intents (`sealed interface UiEvent`).
  - Model UI state as a single immutable data structure or distinct `Loading`, `Success(data)`, `Error(message)` sealed states. Never maintain multiple disjoint boolean flags (`isLoading`, `hasError`).
- **ViewModel & State Retention:**
  - Business and UI logic strictly reside in `ViewModel` or UseCase interactors. Never pass `Context`, `Activity`, or Composable parameters into ViewModels.
  - Preserve state across process death using `SavedStateHandle`.
- **Lifecycle Safety:**
  - UI collectors must use `lifecycleOwner.repeatOnLifecycle(Lifecycle.State.STARTED)` or `flowWithLifecycle` in Compose to prevent background resource leaks.
  - Never retain Activity/Fragment references in singletons, background callbacks, or static variables (prevents memory leaks).

---

## 2. Modern UI Engineering: Jetpack Compose & Material 3
- **Compose Stability & Recomposition Optimization:**
  - Mark immutable domain models with `@Immutable` or `@Stable` to allow smart recomposition skipping.
  - Use `remember` with explicit keys. Use `derivedStateOf` when state recalculation depends on high-frequency changes (e.g. scroll offset).
  - Defer state reads using lambda modifiers (`Modifier.offset { IntOffset(x, y) }`) to skip recomposition and directly run layout/draw phases.
  - Modifier chain ordering: `Modifier.padding(...).clickable(...).padding(...)` behaves differently based on order. Size constraints must precede padding.
- **Material 3 (Material You) Design System:**
  - Utilize dynamic color (`dynamicLightColorScheme`, `dynamicDarkColorScheme`) with consistent fallback color tokens.
  - Adhere to the M3 Typography Scale (`displayLarge` down to `labelSmall`). Never hardcode raw SP/DP text sizes in composables.
  - Minimum touch targets must be at least `48.dp x 48.dp` (`Modifier.minimumInteractiveComponentSize()`).
- **Image Loading & Media (Coil Compose):**
  - Use `AsyncImage` with explicit `contentDescription`, crossfade transitions, and fallback/error placeholders.
  - Avoid subcomposition overhead; prefer `AsyncImage` over `SubcomposeAsyncImage` unless complex slot loading states are strictly required.
- **Type-Safe Navigation:**
  - Employ Jetpack Navigation Compose with Kotlin Serializable route classes (`@Serializable data class Route(...)`).
  - Isolate deep links and back stack navigation; use `BackHandler` for customized back press handling.
- **XML to Compose Interoperability:**
  - Migrate legacy XML layouts incrementally via `ComposeView` in existing fragments. Wrap complex legacy views in `AndroidView` when migrating to Compose.

---

## 3. Reactive Concurrency & Asynchronous Streams
- **Kotlin Coroutines Standards:**
  - Never use `GlobalScope`. Use structured concurrency via `viewModelScope`, `lifecycleScope`, or explicitly injected `CoroutineScope`.
  - Dispatcher separation:
    - `Dispatchers.Main`: UI mutations and lightweight events.
    - `Dispatchers.IO`: Database operations (Room), file I/O, network requests (Retrofit).
    - `Dispatchers.Default`: Heavy calculations, JSON deserialization, list filtering/sorting.
  - Never block the UI thread with `runBlocking`, `.get()`, or thread sleeps.
- **Channels & State Streams:**
  - Use `StateFlow` for state that requires replay and persistence.
  - Use `Channel(Channel.BUFFERED)` or `SharedFlow` with `replay = 0` for one-shot UI events (navigation, snackbars).
  - Use `Mutex` or `AtomicReference` for thread-safe concurrent state mutation; avoid raw Java `synchronized`.
- **RxJava to Coroutines Migration:**
  - Convert `Observable`/`Flowable` to `Flow`, `Single`/`Completable` to `suspend` functions. Replace `CompositeDisposable` with structured `Job` cancellation.

---

## 4. Robust Offline-First Data Layer & Networking
- **Repository Pattern & Single Source of Truth (SSOT):**
  - The UI layer talks exclusively to repositories. The local database (Room) acts as the single source of truth.
  - Implement network-bound resource flows: emit cached DB data immediately, fetch fresh network data in the background, update DB, and let DB observers re-emit updates.
- **Room Database Architecture:**
  - Ensure all database queries return `Flow<List<T>>` or are `suspend` functions.
  - Use idempotent migrations (`Migration(start, end)`) or auto-migrations with explicit schema exports.
- **Networking with Retrofit & OkHttp:**
  - Configure robust timeouts (`connectTimeout`, `readTimeout`).
  - Implement token refresh workflows via OkHttp `Authenticator` with exponential backoff and refresh mutex locks.
  - Use modern serialization (`kotlinx.serialization` or `Moshi`) over reflection-heavy legacy parsers.

---

## 5. Security & Permission Hardening
- **Granular Runtime Permissions:**
  - Check permission state via `ContextCompat.checkSelfPermission` before invoking protected APIs.
  - Handle denials gracefully: provide clear in-app rationale dialogs before showing system prompt; direct to app settings if "Don't ask again" is triggered.
  - Respect Android 13/14+ granular media permissions (`READ_MEDIA_IMAGES`, `READ_MEDIA_AUDIO`) instead of legacy broad storage permissions.
- **Intent Security:**
  - Explicit intents for internal app components. Set `android:exported="false"` in `AndroidManifest.xml` on non-public activities, services, and receivers.
  - All `PendingIntent` declarations must explicitly define either `FLAG_IMMUTABLE` (default) or `FLAG_MUTABLE`.
  - Sanitize and validate intent extras against Intent Redirection and injection vulnerabilities.

---

## 6. Build Systems & Gradle Optimization
- **Modern Gradle Architecture:**
  - Centralize dependencies in Version Catalogs (`gradle/libs.versions.toml`).
  - Maintain Gradle convention plugins for shared build logic instead of duplicating `build.gradle.kts` files.
- **Build Performance & Caching:**
  - Enable Gradle Build Cache (`org.gradle.caching=true`) and Configuration Cache (`org.gradle.configuration-cache=true`).
  - Keep modules decoupled to maximize parallel compilation.
- **Release Optimization (R8 & ProGuard):**
  - Enable code shrinking (`isMinifyEnabled = true`) and resource shrinking (`isShrinkResources = true`) on release variants.
  - Maintain surgical ProGuard keep rules for serializable data models and reflection targets.

---

## 7. Mobile QA, Testing & Diagnostics
- **Test Pyramid:**
  - **Unit Tests:** Test ViewModels, UseCases, and Repositories with JUnit 5, MockK, and Turbine (for Flow validation).
  - **Compose UI Tests:** Test Composable semantics and user interactions with `createComposeRule()` / `createAndroidComposeRule()`.
  - **Integration & Room Tests:** In-memory Room SQLite testing (`Room.inMemoryDatabaseBuilder`).
- **Emulator & Device Automation:**
  - Execute headless emulator runs in CI using Android SDK CLI (`emulator -no-window -no-audio`).
- **Memory & Leak Detection:**
  - Integrate LeakCanary on debug variants to intercept retained Activity/Fragment references immediately.

---

## 8. Cross-Platform & Native iOS Synergy
- Refer to `references/ios.md` for native iOS (Swift, SwiftUI, UIKit, Combine, Swift Concurrency, `Info.plist` privacy declarations).
- Adhere to Apple App Store and Google Play Store certification requirements: zero hidden permissions, mandatory privacy manifests, no background audio/location battery drains, and localized string resources.

## 9. Cross-platform gotchas
# Mobile App Expert



- **Main-thread I/O or long computation** — any blocking call (network, disk, heavy parsing) on the UI/main thread causes visible jank at best (dropped frames) and an OS-level "app not responding" kill at worst (Android ANR, iOS watchdog termination). Push it to a background thread/coroutine/queue and marshal only the final UI update back to the main thread.
- **Not handling app lifecycle transitions** (background/foreground, process death and restore, configuration changes like rotation) — code that assumes it runs start-to-finish without interruption loses in-progress state or crashes when the OS reclaims memory from a backgrounded app and later recreates it.
- **Retain/reference cycles between long-lived objects and UI components** — a listener, callback, or closure that captures a strong reference to an Activity/ViewController/View it doesn't need to outlive leaks that entire UI subtree after the screen is dismissed, which compounds over a session (memory grows every screen visit).
- **Requesting a runtime permission without checking/handling denial** — both platforms require checking the actual granted state, not just requesting once; a denied permission must have a real fallback path, not a silent crash the next time that feature is used.
- **Hardcoded, non-localizable strings** in UI code instead of the platform's string-resource mechanism block later localization and are flagged in some store review guidelines.
- **Missing required usage-description strings/permission declarations** (Android manifest permissions, iOS `Info.plist` `NS*UsageDescription` keys) for any API that touches camera, location, contacts, microphone, etc. — missing these causes either an immediate crash on first use (iOS) or App Store/Play Store rejection during review.

## Verification
Test on a low-end device or equivalent emulator profile; background and restore the app, rotate/resize the window, deny each permission once. StrictMode on debug builds; LeakCanary on debug variants.
