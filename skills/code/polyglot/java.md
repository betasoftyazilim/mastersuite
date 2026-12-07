---
name: java-expert
description: Deep, gotcha-specific correctness and safety rules for Java — equality, resource handling, concurrency, generics. Use when writing, editing, or reviewing any .java file.
---

# Java Expert

> Governed by `rules/core.md` and `rules/core.md` on top of everything below — read both once per task alongside this skill.

## Correctness gotchas
- **`==` on boxed types / `String`** compares reference identity, not value, for anything beyond small cached Integers (-128..127) and interned string literals. Always use `.equals()` (or `Objects.equals()` to be null-safe) for value comparison.
- **Autoboxing NPE** — unboxing a `null` `Integer`/`Long`/etc. (e.g. in a ternary that mixes a primitive and a boxed null, or a Map.get() result used directly in arithmetic) throws `NullPointerException` at the unboxing point, not where the null originated.
- **`Optional.get()` without `isPresent()`/`isEmpty()` check** (or without using `orElse`/`orElseThrow` with a meaningful exception) throws `NoSuchElementException` — defeats the purpose of using `Optional` in the first place.
- **Mutable `java.util.Date`/`Calendar`** — these are mutable and not thread-safe; a shared `Date` instance handed to multiple callers can be silently mutated by one and observed by another. Use `java.time` (`Instant`, `LocalDateTime`, `ZonedDateTime`) which is immutable.
- **String concatenation in a loop with `+`** compiles to repeated `StringBuilder` allocation per iteration in naive cases — use an explicit `StringBuilder` for loops beyond a handful of iterations.

## Resource & concurrency gotchas
- **Not using try-with-resources** for anything implementing `AutoCloseable` (streams, connections, file handles) — a resource left open on an exception path leaks; try-with-resources guarantees `close()` runs.
- **Non-thread-safe collections shared across threads** (`ArrayList`, `HashMap`) without external synchronization, or without switching to the concurrent variants (`CopyOnWriteArrayList`, `ConcurrentHashMap`) — produces `ConcurrentModificationException` at best, silent corruption at worst.
- **Checked exceptions swallowed with an empty or log-only `catch` block** to make code compile — turns a real failure into a silent one; either handle it meaningfully or let it propagate as a wrapped runtime exception.
- **`volatile` misunderstood as a substitute for locking** — `volatile` guarantees visibility, not atomicity; `counter++` on a `volatile int` from multiple threads is still a race. Use `AtomicInteger`/`AtomicLong` or proper synchronization for compound operations.

## Generics & API-design gotchas
- **Type erasure surprises** — generic type parameters don't exist at runtime; you cannot `new T()`, cannot check `instanceof List<String>` (only `instanceof List`), and an unchecked cast warning usually means a real, deferred `ClassCastException` risk.
- **Overriding `equals()` without `hashCode()`** (or vice versa) breaks the contract that equal objects must have equal hash codes — silently corrupts behavior in any `HashMap`/`HashSet` usage.

## Verification
Compile with warnings enabled and treat unchecked/deprecation warnings on touched code as real signals. Run the project's test suite (JUnit/TestNG). For anything concurrent, run with a stress test or `-Xcomp`/multiple iterations rather than a single manual call — races rarely show up on the first run.
