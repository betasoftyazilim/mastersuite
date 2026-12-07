# iOS / Swift Specifics

- **Retain cycles from `self` captured strongly in a closure** (a completion handler, a `Timer`, a notification observer, a Combine sink) stored as a property on the object it captures — use `[weak self]`/`[unowned self]` and unwrap `self` at the top of the closure body.
- **Force-unwrapping optionals (`!`)** on a value that isn't actually guaranteed non-nil crashes the app immediately with a hard-to-diagnose "unexpectedly found nil" trap — use `if let`/`guard let`, or `??` with a sensible default, everywhere the value can genuinely be nil at runtime (which is more places than it first appears — network responses, user input, optional storyboard outlets).
- **`try!` on a call that can realistically throw** crashes the same way `!` does for optionals — reserve it for cases that are truly programmer-guaranteed to succeed.
- **UI updates dispatched from a background thread/queue** — UIKit/SwiftUI state must only be mutated on the main thread/actor; updating from a background queue produces undefined visual glitches or crashes, often intermittently, which makes it easy to miss in casual testing. Wrap the update in `DispatchQueue.main.async` / mark the relevant type/method `@MainActor`.
- **Core Data managed objects/contexts used across threads** — a managed object is confined to the queue of the context that created it; accessing it from another thread's context is undefined behavior. Use `perform`/`performAndWait` on the correct context, or pass `NSManagedObjectID` across threads and re-fetch.
- **Ambiguous/conflicting Auto Layout constraints** produce runtime warnings (and visually wrong layouts) that easily get scrolled past in the console — treat any Auto Layout ambiguity/conflict warning as a real bug, not noise.
- **Missing `Info.plist` usage-description keys** (`NSCameraUsageDescription`, `NSLocationWhenInUseUsageDescription`, etc.) for any permission-gated API — the app crashes immediately the first time that API is touched, and App Store review rejects submissions missing the required string for a capability the binary actually uses.

## Verification
Run with the Thread Sanitizer and the Main Thread Checker enabled during development — both surface exactly the class of bugs above (races, wrong-thread UI mutation) that a normal manual run on a fast simulator can miss entirely.
