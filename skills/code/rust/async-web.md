---
name: rust-async-web
description: Async Rust with tokio and network servers/proxies — cancellation, shutdown, backpressure, locks across await, HTTP/1.1+HTTP/2 parity, TLS/ACME, static files, reverse proxy, logging and tests. Use for tokio/hyper/axum/rustls/tower work and web-server code.
---

# Rust async & web servers

> Rules: `rules/code/rust.md` §1.5–1.7. A server is a set of **bounded, cancellable, observable** tasks.

## Async mechanics that bite
- A future does nothing until polled; dropping it cancels it at the **next `.await`** — everything between awaits must be cancellation-safe (no half-written state). `select!` branches drop the losers: do not put non-cancel-safe futures (`read_exact`, `lock().await` side effects) in it; keep them in a persistent pinned future or use `tokio_util::sync::CancellationToken`.
- **Never hold `std::sync::Mutex`/`RwLock`/`RefCell` guard across `.await`** (also makes the future `!Send`). Pattern: `let v = { let g = m.lock().unwrap(); g.clone_what_you_need() }; do_io(v).await;`. Use `tokio::sync::Mutex` only when the critical section must contain an await; prefer an actor task + `mpsc`/`oneshot`.
- CPU or blocking work: `tokio::task::spawn_blocking` (file hashing, compression, DNS via `std`, sync DB), rayon for parallel CPU. Check with `tokio-console` / `RUSTFLAGS="--cfg tokio_unstable"`.
- `async fn` in traits is fine since 1.75 for static dispatch; use `async-trait` only for `dyn`.
- Timeouts everywhere an external party can stall: `tokio::time::timeout(dur, fut)` on connect, TLS handshake, request header read, body read, upstream response, DB call, graceful-shutdown drain. Distinguish `Elapsed` from the inner error.
- Bounded everything: `mpsc::channel(n)`, `Semaphore` for concurrent connections/requests, max header/body size, max decompressed size, max concurrent streams (HTTP/2), rate limits per IP.
- Tasks: own them in a `JoinSet`/`TaskTracker`; propagate panics (`join_next` → log + metrics); every long loop selects on the shutdown token.
- Graceful shutdown: stop accepting → signal token → drain in-flight with a deadline → flush logs/metrics → exit. SIGHUP/API reload swaps config atomically (`ArcSwap<Config>`), never mutates in place under a request.
- Tests: `#[tokio::test(start_paused = true)]` + `tokio::time::advance` instead of `sleep`; wait on conditions (`Notify`, channels) with a timeout, never fixed sleeps; run flaky candidates `cargo test -- --test-threads=1` and 20× in a loop under load before declaring stable.

## HTTP server correctness (HTTP/1.1 and HTTP/2 must behave the same)
1. **One security/policy pipeline** (ban list → ACL → WAF → auth → hotlink → redirects/force_https → rewrite → handler) called by *both* protocol paths; adding a check to only one path is the classic bug. Test every policy through HTTP/1.1 *and* a real `h2` client.
2. Parse defensively: request line/header size limits, duplicate `Content-Length`/`Transfer-Encoding` (request smuggling) rejected, header injection (CR/LF) rejected, `Host` validated, path normalized once (decode → resolve `.`/`..` → no NUL) and checked against the docroot after `canonicalize` (symlink escape), `Range` parsing bounds-checked.
3. Static files: conditional requests (`ETag`, `Last-Modified`, `304`), `Range`/`206`/`416`, `HEAD`, correct `Content-Length` (also in logs), precompressed variants (`.br`/`.gz`) with `Vary: Accept-Encoding`, `Content-Type` + `X-Content-Type-Options: nosniff`, directory index rules, dotfile policy, hidden internal dirs (`.well-known/acme-challenge` allowed, `.git` denied).
4. FastCGI/PHP: pool connections (`FCGI_KEEP_CONN`), strip hop-by-hop and `Proxy` header (HTTPoxy), set `SCRIPT_FILENAME`/`PATH_INFO` safely (within docroot), timeouts, stderr to error log, stream large bodies.
5. Reverse proxy: add `X-Forwarded-For/Proto/Host` (append, don't trust inbound unless from trusted hop), strip hop-by-hop headers, stream bodies without buffering whole responses, WebSocket upgrade passthrough, upstream pool with health/timeouts, retry only idempotent requests, never follow redirects blindly.
6. Logging: access log in NCSA/combined format with the **real bytes sent** (not 0/`-` for 200 bodies), request id, per-vhost files, async writer with bounded queue and rotation; error log separate; no secrets/query tokens in logs.
7. TLS: `rustls` with a `ResolvesServerCert` (SNI map, atomically swappable), TLS ≥1.2, ALPN `h2` + `http/1.1`; reload certs without dropping connections; ACME HTTP-01 needs the challenge path served over plain HTTP *before* any force-https redirect, from vhost or shared root; renewals must show up without restart (assert new serial after reload).
8. Privileges: bind privileged ports first, then drop (see `unsafe-ffi.md`); run workers as an unprivileged user; per-vhost user switching only with a design for fd passing.
9. Observability: `tracing` spans per request, counters/histograms (requests, status, latency, bytes, active conns, WAF blocks), health endpoint, structured errors; metrics cardinality bounded (no raw paths/IPs as labels).

## Performance notes for servers
Avoid per-request heap churn (`BytesMut` pool, `write_vectored`, reuse header maps), `TCP_NODELAY` and `SO_REUSEPORT` accept sharding, `SO_KEEPALIVE`, large `listen` backlog, `epoll` via tokio, `sendfile` for plain TCP static files, cache hot file metadata with TTL, compress only compressible types above a size threshold, cap compression CPU. Benchmark with `wrk`/`oha`/`h2load`, compare against the incumbent (nginx/OpenLiteSpeed) on the same host before claiming parity; measure p99, not only RPS.

## Review hooks
"Wired" means reachable from the real accept loop/handler. Prove with an end-to-end test through the same entry the server uses (TCP socket + real client), not a unit test of the helper. Searching the crate for the helper's call sites is mandatory before accepting a "bağlandı/integrated" claim.
