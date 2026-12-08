---
name: python-expert
description: Deep, gotcha-specific correctness and safety rules for Python (3.12+ baseline, see rules/code/python.md) — mutable defaults, async/threading pitfalls, resource handling, typing, packaging. Use when writing, editing, or reviewing any .py file.
---

# Python Expert


Concrete, known failure modes — check these on every Python change, not generic style advice.

## Correctness gotchas
- **Mutable default arguments** (`def f(items=[])`) — the list/dict is created ONCE at function definition and shared across all calls. Default to `None` and initialize inside the function.
- **Late-binding closures in loops** — a lambda/function defined inside a `for` loop capturing the loop variable captures the *variable*, not its value at definition time; all closures see the final value. Bind it as a default argument (`lambda x=x: ...`) if you need the per-iteration value.
- **`is` vs `==`** — `is` checks identity, not equality. Never use `is` for value comparison of ints/strings/floats (small-int/string interning makes it "work" sometimes and fail unpredictably at scale, e.g. `is` fails for ints outside -5..256).
- **Floating-point equality** — never compare floats with `==`; use `math.isclose()` or an explicit epsilon.
- **Circular imports** — a module-level `import` that forms a cycle fails or silently gets a half-initialized module depending on import order. Move the import inside the function (local import) or restructure to break the cycle.
- **Integer division** — `/` always returns a float in Python 3; use `//` for floor division. Mixing them up silently produces wrong types downstream.
- **`except:` with no type** (bare except) catches `SystemExit`/`KeyboardInterrupt` too, masking real shutdown signals. Always catch a specific exception type, or `except Exception` at minimum.

## Resource & concurrency gotchas
- **Unmanaged file/socket/lock handles** — always use `with open(...) as f:` (or an equivalent context manager); a handle left open on an exception path leaks and can corrupt writes.
- **Blocking calls inside `async def`** — `time.sleep()`, a synchronous `requests.get()`, or any CPU-bound loop inside a coroutine blocks the entire event loop, not just that task. Use `asyncio.sleep()` and an async HTTP client (`httpx.AsyncClient`, `aiohttp`), or push CPU-bound work to `run_in_executor`/a process pool.
- **`multiprocessing` + unpicklable objects** — anything passed to a child process (arguments, closures, class instances with open file handles/locks/DB connections) must be picklable; a lambda or an open connection as an argument fails at spawn time, not at the call site that "looks right".
- **Shared mutable state across threads** without a lock — Python's GIL protects individual bytecode ops, not multi-step operations like `counter += 1`; this is still a data race under threading (not multiprocessing).

## Typing & data-model gotchas
- **`Optional[T]` / `T | None` left unchecked** — a static type hint doesn't enforce anything at runtime; guard with `if x is not None:` before use, don't just annotate and hope.
- **`dataclass` with a mutable default** (`field: list = []`) raises at class-definition time in `@dataclass` specifically — use `field(default_factory=list)`.
- **Dict/list access without a default** — `data['key']` on a possibly-missing key raises `KeyError`/`IndexError` at the worst time; use `.get('key', default)` or check membership first when the key is genuinely optional.

## Verification
Run before claiming a Python change is done: `python -m py_compile <file>` (syntax), the project's linter (`ruff`/`flake8`), and its test suite (`pytest`). For anything touching I/O or concurrency, actually exercise that code path once — a syntax-clean async function can still deadlock or block silently.
