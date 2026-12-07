---
name: go-expert
description: Deep, gotcha-specific correctness and safety rules for Go — error handling, goroutine leaks, slice/map aliasing, channels. Use when writing, editing, or reviewing any .go file.
---

# Go Expert

> Governed by `rules/core.md` and `rules/core.md` on top of everything below — read both once per task alongside this skill.

## Error-handling gotchas
- **Ignoring a returned `error`** (`_ = doThing()` or just not checking it) is the single most common Go bug class — every returned error must be checked or explicitly, visibly discarded with a comment explaining why it's safe to ignore.
- **Typed nil in an interface** — a nil pointer of a concrete type assigned to an interface variable makes `err != nil` true even though the underlying pointer is nil; this bites when a function returns a concrete `*MyError` typed as the `error` interface. Return a literal `nil`, not a nil-valued typed variable, when there's no error.
- **`panic`/`recover` used for normal control flow** — reserve `panic` for truly unrecoverable programmer errors; ordinary failures should be returned as `error` values so callers can handle them without needing `recover`.

## Concurrency gotchas
- **Goroutine leaks** — a goroutine blocked forever on a channel send/receive that nothing will ever unblock (because the receiver exited, or a `context` was never wired through) never gets garbage collected; always pass a `context.Context` through long-running goroutines and select on `ctx.Done()`.
- **Data races on shared maps/slices** without a `sync.Mutex`/`sync.RWMutex` or a channel-based handoff — run `go test -race` (or `go run -race`) on any code with concurrent access; a race that "works" in testing can corrupt data or crash under real load.
- **Sending on a closed channel panics; closing a channel twice panics** — only the sender should close a channel, and only once; document channel ownership clearly (which goroutine closes it) to avoid this.
- **Unbuffered channel deadlock** — a send on an unbuffered channel blocks until a receiver is ready; if the only receiver is on the same goroutine as the send (or already exited), the program deadlocks with no error message beyond a runtime "all goroutines are asleep" panic.
- **Loop-variable capture in goroutines** (pre-Go 1.22) — a goroutine launched inside a `for` loop that references the loop variable directly captures the shared variable, not a per-iteration copy, so all goroutines can see the final value; pass it as a parameter (`go func(v int) {...}(v)`) on Go versions/toolchains where this hasn't been fixed, and verify which behavior your actual Go version has before relying on either.

## Slice & map gotchas
- **`append` aliasing** — appending to a slice that still has spare capacity mutates the underlying array in place, which can silently corrupt another slice that shares that same backing array; when in doubt, or when handing a slice to another owner, copy it explicitly.
- **Nil map write panics** — reading from a nil map returns the zero value safely, but writing to a nil map panics; always initialize with `make(map[K]V)` before writing, don't assume a zero-value map is ready to use like a zero-value slice is.
- **`defer` inside a loop** accumulates all deferred calls until the enclosing function returns, not the loop iteration — this can exhaust resources (e.g. deferring `Close()` on thousands of files opened in a loop) long before the function actually returns. Wrap the loop body in its own function, or manage cleanup explicitly per iteration.

## Verification
Run `go vet` and `go test -race ./...` before claiming a change involving concurrency, slices, or maps is done — many of the bugs above produce no compiler error and pass a non-race, single-run test.
