---
name: rust-unsafe-ffi
description: Writing and reviewing unsafe Rust, raw pointers, FFI (C ABI), libc/syscalls, privilege dropping and Miri/sanitizer verification. Use for any `unsafe`, `extern "C"`, `libc::`, `#[repr(C)]`, pyo3/napi/cxx work.
---

# Rust unsafe & FFI

> Rules: `rules/code/rust.md` §1.2, §1.10. `unsafe` does not turn off checks; it moves the proof obligation to you. Default answer: find a safe API first.

## Before writing `unsafe`
1. Is there a safe std/crate API (`bytemuck`, `zerocopy`, `nix`/`rustix`, `socket2`, `memmap2`, `crossbeam`, `parking_lot`, `once_cell`)? Use it.
2. Can a safe type encode the invariant (newtype with a checked constructor)? Do that, keep the `unsafe` inside that one module.
3. If `unsafe` stays: smallest block, one operation, `// SAFETY:` comment stating *which* invariant and *why it holds here* (not "this is safe"). Public `unsafe fn` → `# Safety` doc listing caller obligations. Add `#![deny(unsafe_op_in_unsafe_fn)]`, `clippy::undocumented_unsafe_blocks`, `clippy::multiple_unsafe_ops_per_block`.

## The invariants to prove (checklist)
Pointer non-null, aligned, valid for the access size and lifetime · no aliasing of `&mut` · no data race · initialized memory only (`MaybeUninit`, never `mem::zeroed` for types with niches/references) · lifetimes not extended past the owner · `Drop` not double-run (`ManuallyDrop`), no leak-on-panic hazard · integer → pointer casts only with provenance (`ptr::with_exposed_provenance`) · `#[repr(C)]`/`#[repr(transparent)]` on FFI types · enum discriminants from C validated (never transmute an untrusted int into an enum) · UTF-8/NUL validity of strings.

## FFI rules
- Declare with `extern "C"`; types `#[repr(C)]`; use `std::ffi::{c_int, c_char, CStr, CString}`, `std::os::raw`. Generate bindings with `bindgen`/`cbindgen`, do not hand-copy structs.
- **Never let a panic unwind across `extern "C"`** — wrap callbacks in `std::panic::catch_unwind` and return an error code (or use `extern "C-unwind"` deliberately).
- Ownership across the boundary is explicit: who allocates, who frees, with which allocator. Pair every `into_raw` with `from_raw`. Provide `*_free` functions; never `free()` a Rust allocation.
- Check every return code/`errno` (`std::io::Error::last_os_error()` right after the call, before anything else can overwrite errno). Retry `EINTR`. Wrap fds in `OwnedFd`/`BorrowedFd` (I/O safety), never raw ints.
- Strings: `CString::new` can fail on interior NUL; `CStr::from_ptr` needs a valid NUL-terminated pointer — validate length or use `strnlen`-style APIs.
- Thread safety: document whether a handle is `Send`/`Sync`; implement them manually only with a proof.

## Process-level `libc` patterns (servers)
- **Dropping privileges** (root → service user), exact order: resolve uid/gid → `chown` files you still need → `setgroups(&[])` or `initgroups` → `setgid` → `setuid` → **verify** `setuid(0)` now fails → continue. Failure while root = **abort startup** (fail-closed), never "log and continue as root". Use `setresuid/setresgid` where available; do it after binding privileged ports and reading root-only keys; plan how reload re-reads root-only files afterwards (keep fd, or privileged helper).
- `fork`/`daemon`: never after threads/tokio runtime start. `set_var`: not after threads exist (`unsafe` in edition 2024).
- Signals: `signal-hook`/`tokio::signal`, never non-async-signal-safe work in handlers.
- Zero-copy file → socket: `sendfile(2)` only on plain TCP (not through rustls); loop on partial writes; handle `EAGAIN` with the reactor; fall back to buffered copy elsewhere. A function that exists but is not on the request path is *not wired* — prove it with a test that goes through the handler.

## Verification (unsafe code is not done without these)
1. `cargo miri test` (nightly; needs `rustup +nightly component add miri`) for pure-Rust unsafe. Miri cannot run most FFI/syscalls: isolate the unsafe logic into testable pure functions.
2. Sanitizers (nightly): `RUSTFLAGS=-Zsanitizer=address cargo +nightly test -Zbuild-std --target x86_64-unknown-linux-gnu` (also `thread`, `memory`, `leak`).
3. `cargo geiger` to count unsafe in your crate and deps; `cargo careful`; fuzz parsers with `cargo fuzz`/`libfuzzer`; `loom` for lock-free/atomics logic.
4. Tests for the *unsafe contract*: boundary lengths (0, 1, max), null/dangling inputs rejected by the safe wrapper, double-free impossible, error paths free resources.
5. Report which of these actually ran; Miri/sanitizer unavailable = `SKIPPED`, not pass.
