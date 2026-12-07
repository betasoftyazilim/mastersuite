# MOBILE (ANDROID / iOS) RULES

## ANDROID APK & MOBILE ARCHITECTURE STANDARDS
### 1. Lifecycle & Concurrency Invariants
- **Coroutine Scopes:** Never launch coroutines in GlobalScope. Always bind to `viewModelScope` or `lifecycleScope`.
- **Memory Leaks:** Never pass Activity context to singletons or static view references. Use Application context.
- **State Preservation:** Use `rememberSaveable` in Compose for state surviving configuration changes.

### 2. Security & Release Invariants
- **Network Security:** Enforce HTTPS (`cleartextTrafficPermitted="false"` in network security config).
- **Exported Components:** Explicitly declare `android:exported="false"` for Activities/Receivers/Services unless intent-filters require external calls.
- **Touch Target Budget:** Interactive elements must meet minimum 48x48dp dimensions.
