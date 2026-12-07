---
name: typescript-javascript-expert
description: Deep, gotcha-specific correctness and safety rules for TypeScript/JavaScript and Node.js — async/promise pitfalls, type-safety holes, event-loop blocking, injection risks. Use when writing, editing, or reviewing any .ts/.tsx/.js/.jsx/.mjs/.cjs file or Node backend code.
---

# TypeScript / JavaScript / Node Expert

> Governed by `rules/core.md` and `rules/core.md` on top of everything below — read both once per task alongside this skill.

## Type-safety gotchas
- **`any` used to silence a type error** defeats the entire point of TypeScript at that call site and everywhere the value flows afterward. Use `unknown` and narrow it, or fix the actual type.
- **`==` instead of `===`** — loose equality coerces types in surprising ways (`0 == '' `, `null == undefined`, `[] == false`). Always use `===`/`!==` unless you have a specific, commented reason not to.
- **Non-null assertion (`!`) or `as` casts used to silence a real null-check** — this doesn't make the value non-null, it just deletes the compiler's warning; the runtime crash still happens, just later and less traceable.

## Async / event-loop gotchas
- **Floating (unawaited) promises** — a call to an `async` function without `await` or `.catch()` runs detached; its rejection becomes an unhandled rejection (crashes the Node process by default in modern Node) and its side effects race with the rest of the function. Await it, or explicitly `void promise.catch(handler)` if fire-and-forget is intentional.
- **`this` binding in callbacks** — a regular `function` passed as a callback (event handler, `setTimeout`, array method) loses its intended `this`; use an arrow function or `.bind()` when the callback needs the enclosing object's `this`.
- **Closures over `var` in a loop** — `var i` is function-scoped, so every closure created in the loop shares the same final `i`. Use `let`/`const`, which are block-scoped per iteration.
- **Synchronous, CPU-heavy, or blocking-I/O calls on Node's main thread** (`fs.readFileSync` in a hot request path, a tight synchronous loop, synchronous `child_process.exec`) block the entire event loop for every other in-flight request. Use the async variant or move heavy CPU work to a worker thread.
- **Unhandled promise rejection in Express/Fastify async route handlers** — an `async` route handler that throws doesn't automatically reach Express's error middleware in older Express versions; wrap it or use a framework that awaits handlers natively, and always have a catch-all error handler.

## Injection & security gotchas
- **String-concatenated SQL/NoSQL queries** with request data — always use parameterized queries / an ORM's parameter binding, never template literals with user input directly in a query string.
- **`eval()` / `new Function()` on any string derived from user input** — remote code execution risk; there is essentially never a legitimate reason to do this on untrusted input.
- **`dangerouslySetInnerHTML` (React) / `v-html` (Vue) / `{@html}` (Svelte) with unsanitized content** — direct XSS vector; sanitize (e.g. DOMPurify) before ever passing user-influenced HTML through these.
- **Prototype pollution** via unguarded merge/assign of untrusted JSON into an object (e.g. a naive deep-merge that lets a `__proto__` key through) — validate/allow-list keys or use a merge utility that blocks `__proto__`/`constructor`/`prototype`.

## Module & runtime gotchas
- **CommonJS/ESM interop** — mixing `require()` and `import` inconsistently in the same package, or setting `"type": "module"` without updating every relative import to include its extension, breaks at runtime, not at type-check time.
- **`JSON.parse` on external input without try/catch** — malformed input throws synchronously; an uncaught throw here in a request handler crashes the request (or the process, if unguarded at a higher level).
- **Number precision** — all numbers are IEEE-754 doubles; large integers (IDs, timestamps in milliseconds beyond ~2^53) silently lose precision. Use `BigInt` or a string ID for anything that must round-trip exactly.

## Electron desktop-shell gotchas
- **`nodeIntegration: true` + `contextIsolation: false`** gives every script the renderer loads (including any remote/untrusted content, or a supply-chain-compromised dependency) full Node.js access (filesystem, child processes) — the actively recommended, secure default is `contextIsolation: true` with a `preload` script exposing only a narrow, explicit API via `contextBridge.exposeInMainWorld`. Only drop this for a fully trusted, fully local renderer, and know that's the tradeoff being made.
- **`ipcMain.handle(channel, ...)` missing for a channel the renderer calls with `ipcRenderer.invoke(channel, ...)`** — Electron rejects the promise in this case ("No handler registered"), but only if the channel string matches *exactly*; a typo'd channel name is easy to miss during review since both sides "look" wired up. Grep for every `ipcRenderer.invoke('x')` / `.send('x')` call and confirm a matching `ipcMain.handle('x')` / `.on('x')` exists — an app that ships with most channels unimplemented (e.g. only a `windowAction` handler wired while `readFile`/`readDir`/`openFolder` etc. are declared on the renderer side but never registered in the main process) will silently reject or hang on every other feature.
- **Main-process code that never sends a reply on some code path** (an early `return` before the handler's normal response, an uncaught synchronous throw inside `ipcMain.handle` before Electron's own promise machinery catches it) — verify every `ipcMain.handle` callback has no path that exits without returning a value or throwing (Electron will forward a thrown error as a rejection, so throwing is safe; a silent early `return undefined` on an unexpected input is often the real bug, not a crash).
- **Loading remote/unpinned content in a `BrowserWindow`** without `webSecurity`/CSP considered — treat any web content the shell navigates to as browser-security rules apply in full (XSS, CSP, mixed content), on top of the additional Node/IPC attack surface Electron adds.

## Verification
Run before claiming a change is done: `tsc --noEmit` (or the project's `npm run check`), the linter (`eslint`), and the test suite. For a UI change, actually load it in a browser and exercise the interaction — a type-clean component can still throw a runtime `ReferenceError` for an identifier that's referenced in a template/JSX but never declared, which only surfaces once that code path actually renders. For Electron, exercise every IPC-backed feature manually at least once — a missing handler produces no compile-time signal at all.
