---
name: obscura
description: Lightweight Rust + V8 headless browser engine (h4ckf0r0day/obscura v0.2.9, standard render build without stealth) for fast DOM/JS rendering, screenshots, UI smoke checks, and local CDP serving.
---

# Obscura (h4ckf0r0day/obscura v0.2.9)

The `master-suite` MCP server exposes `obscura_*` tools backed by the bundled standard render binary (`companents/obscura/obscura.exe`, no stealth mode). Override the binary path with `MASTER_SUITE_OBSCURA_BIN`.

## Tools

| Tool | Description |
|---|---|
| `obscura_status` | Show resolved binary path, version, and local CDP server status. |
| `obscura_fetch` | Render a URL in headless V8 to dump `text`/`html`/`links`/`assets`/`markdown`/`original`, run `--eval`, or capture a PNG screenshot. |
| `obscura_smoke` | One-shot UI smoke check returning `title`, `<main>`, `<h1>` count, broken `<img>` list, and horizontal overflow (optional PNG). |
| `obscura_cdp_start` | Start `obscura serve` strictly on `127.0.0.1` and return `http://127.0.0.1:<port>` and `ws://127.0.0.1:<port>/devtools/browser`. |
| `obscura_cdp_stop` | Stop the managed local Obscura CDP server. |

## Notes

- **CDP Protocol:** Connect Playwright, Puppeteer, or raw CDP clients to `ws://127.0.0.1:<port>/devtools/browser` and use `Target.createTarget` + `Target.attachToTarget({ targetId, flatten: true })` (`sessionId`-scoped commands).
- **Combined Flags:** Obscura 0.2.9 suppresses `--dump text` stdout when `-s`/`--screenshot` is also supplied; combine `-e` with `-s` or call text dump and screenshot separately.
- **Security:** Only the standard non-stealth build is installed. CDP binds strictly to `127.0.0.1`, and `MASTER_SUITE_ALLOWED_ROOTS` restricts non-`http(s)` URLs and external screenshot output paths.
