---
name: cpp-expert
description: Deep, gotcha-specific correctness and memory-safety rules for C++ (17/20/23) — ownership, undefined behavior, exception safety, concurrency. Use when writing, editing, or reviewing any .cpp/.h/.hpp file.
---

# C++ Expert


## Memory & ownership gotchas
- **Raw `new`/`delete` for ownership** — prefer `std::unique_ptr`/`std::shared_ptr` and RAII; a raw owning pointer means every exit path (including exceptions) must remember to `delete`, and one missed path leaks or double-frees.
- **Dangling references/pointers** — returning a reference/pointer to a local variable, or holding a reference into a `std::vector` that later reallocates (push_back invalidates prior iterators/references/pointers), produces use-after-free that often "works" in testing and fails in production.
- **Missing virtual destructor in a base class** with virtual functions — deleting through a base pointer then only runs the base destructor, leaking/skipping the derived class's cleanup.
- **Object slicing** — passing/returning a derived object by value through a base-typed parameter/return strips the derived part silently; pass by reference or pointer for polymorphic types.
- **Uninitialized variables** — a local of built-in type (`int x;`) has indeterminate value; reading it before assignment is undefined behavior, not just "garbage but harmless".

## Undefined behavior gotchas
- **Signed integer overflow** is undefined behavior (not wraparound) — a loop bound or arithmetic that can overflow a signed type can be miscompiled in ways that don't match naive reasoning about two's complement.
- **Out-of-bounds access** (`vector[i]` past size, raw array overrun) is UB, not a guaranteed crash — it can silently corrupt adjacent memory instead of failing loudly. Use `.at()` when bounds-checking matters more than raw speed.
- **Iterator invalidation** — mutating a container (insert/erase/resize) invalidates iterators/references into it per-container-specific rules; using an invalidated iterator afterward is UB.
- **ODR (One Definition Rule) violations** — defining the same inline function/template differently across translation units (e.g. via inconsistent macros/headers) is UB and can silently pick either definition.

## Exception & resource-safety gotchas
- **Exception thrown between a resource's acquisition and its cleanup**, with cleanup written as an explicit statement rather than via RAII, leaks — RAII (destructors run during stack unwinding) is the actual exception-safety mechanism, not `try`/`catch`/manual-free blocks.
- **Throwing from a destructor** during stack unwinding from another exception calls `std::terminate` — destructors should not throw.
- **Missing `noexcept` on move constructors/assignment** when it's actually safe to add it can silently disable move optimizations in standard containers (they fall back to copy to preserve the strong exception guarantee).

## Concurrency gotchas
- **Data races on shared mutable state without synchronization** (`std::mutex`, atomics) are UB under the C++ memory model, not just "probably fine" — distinct non-bit-field members are separate memory locations, so two threads writing different adjacent members is not a data race (only adjacent bit-fields share one location). Sharing a cache line is a performance problem (false sharing), not UB.
- **Rule of Five violated** — a class managing a raw resource that defines a custom destructor but not copy/move constructor+assignment gets compiler-generated copy semantics that double-manage the same resource.

## Verification
Build with warnings elevated (`-Wall -Wextra -Wpedantic`, MSVC `/W4`) and treat new warnings on touched code as bugs. Run with sanitizers when available (`-fsanitize=address,undefined`) before trusting a change that touches pointers, buffers, or lifetime — many of the bugs above pass a normal debug build silently and only surface under ASan/UBSan or in release-mode optimization.
