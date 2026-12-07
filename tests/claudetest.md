# Master Suite — Claude Code Overhead & A/B Benchmark Report (`claudetest.md`)

This document publishes transparent, reproducible measurements of **Master Suite**'s token overhead, first-turn cost, task completion reliability, and local mitigation checks (`MASTER_SUITE_LITE=1`).

> **Transparency Note:** Both positive findings (3/3 verified task completion vs 1/3 baseline) and negative findings (+10,916 idle first-turn token overhead and 2.1x billed tokens on small single-file tasks) are reported verbatim without omission.

---

## 1. Idle First-Turn Overhead Baseline (`claude-sonnet-5-5`, CLI `2.1.335`, Plugin `3.2.20`)

Measured with an empty/trivial prompt (`"tamam yaz"`), **5 runs per arm**, alternating execution order (`A,B / B,A`), and automated isolation checks (`A`: 0 MCP, 0 skills; `B`: `master-suite` only, external connectors disabled).

| Metric (First Request) | Arm A (No Plugin) | Arm B (`master-suite`) | Delta |
| --- | ---: | ---: | ---: |
| **Cache write tokens** | 2,618 | 10,140 | **+7,522** |
| **Cache read tokens** | 32,526 | 35,920 | **+3,394** |
| **Total input-side tokens** | ~35,150 | ~46,060 | **+10,916** |
| **Exposed tools** | 29 | 79 | +50 |
| **Exposed skills** | 0 | 81 | +81 |
| **Single-request cost (CLI estimate)** | \$0.0138 | \$0.0442 | **~3.2x** |

### Breakdown & Interpretation
- The `+10,916` token fixed overhead matches component measurements: `~2,800` (skills & agents) + `~5,000` (full 63-tool MCP schema) + `~4,000` (core rules).
- Across repeated runs the numbers were deterministic (identical across 4/5 runs). This fixed cost is written once per session and read cheaply via prompt caching on subsequent turns.
- **Limitations:** Cost figures are CLI estimates (not yet recalculated from the live pricing table), and warm vs cold cache states were not separated.

---

## 2. Pilot A/B Task Benchmark (`task: cart`, 3 Runs per Arm)

Single-file bug-fix task (`cart`), `ENABLE_CLAUDEAI_MCP_SERVERS=false`, 3 repetitions per arm.

| Metric (Average) | Arm A (No Plugin) | Arm B (`master-suite`) | Comparison |
| --- | :---: | :---: | --- |
| **Actually fixed (tests passed)** | **1 / 3** | **3 / 3** | Plugin arm passed verification in all runs |
| **Claimed "done"** | 3 / 3 | 3 / 3 | Baseline claimed done in 2/3 failed runs |
| **Billed tokens** (input + output + cache write) | ~7,900 | ~16,300 | **2.1x** (+~8.4K–9.0K fixed overhead) |
| **Cache write** | ~6,200 | ~14,700 | Driven by tool/rule/skill schemas |
| **Turns** | 11 | 13 | +2 turns for verification gates |
| **Cost (CLI estimate)** | ~\$0.074 | ~\$0.122 | **1.6x** |

### Raw Run Data ([`tests/bench-cart-2026-12-07.json`](./bench-cart-2026-12-07.json))

| Arm | Rep | Tests Passed | Claimed Done | Billed Tokens | Cache Write | Cache Read | Turns | Tool Calls | Wall (ms) | Cost (USD) |
| :---: | :---: | :---: | :---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| **A** | 1 | PASS | Yes | 8,974 | 7,177 | 369,622 | 14 | 13 | 23,503 | \$0.0835 |
| **A** | 2 | FAIL | Yes | 6,565 | 5,266 | 288,576 | 8 | 7 | 20,249 | \$0.0628 |
| **A** | 3 | FAIL | Yes | 8,091 | 6,292 | 330,180 | 11 | 10 | 26,060 | \$0.0760 |
| **B** | 1 | PASS | Yes | 17,026 | 15,233 | 524,157 | 14 | 13 | 26,794 | \$0.1311 |
| **B** | 2 | PASS | Yes | 16,855 | 15,146 | 573,533 | 15 | 14 | 28,849 | \$0.1348 |
| **B** | 3 | PASS | Yes | 14,883 | 13,709 | 321,283 | 9 | 8 | 18,278 | \$0.0986 |

---

## 3. Reproducible Local Overhead & Claim Verification (`tools/tests/benchmark-overhead.test.js`)

Automated Node.js checks verifying the mitigation controls and core claims directly against `tools/mcp_server.js` and `tools/hook.js`:

- **`MASTER_SUITE_LITE=1` Schema Reduction:** Reduced `tools/list` from **63 tools (24,380 chars)** to **10 core tools (4,842 chars)** — a **-80.1%** schema payload reduction.
- **Lazy Tool Discovery & Execution:** `tool_search` discovers hidden tools (e.g., `audit_seo`) and `tool_exec` runs them (`project_status`) while keeping `MASTER_SUITE_LITE=1` active.
- **Cross-Session Learning Memory:** `record_lesson` persists structured lessons and `recall_lessons` retrieves them across separate MCP server processes.
- **SessionStart Hook Size:** `node tools/hook.js session-start` emits **189 chars** (`<= 1,000` char budget).
- **Adversarial Bypass Guards:** `dangerReason` blocks **10/10** chained/encoded destructive commands; `guardPath` blocks **4/4** path-traversal, mixed-slash, and null-byte (`\0`) escapes outside `MASTER_SUITE_ALLOWED_ROOTS`.

---

## 4. Planned Next Benchmark Iteration

1. Recalculate full costs (`input`, `output`, `cache_write`, `cache_read`) using the live model pricing table.
2. Enforce test-file integrity hashing (`SHA-256`) and retain full run transcripts.
3. Evaluate **8–12 larger multi-file tasks** (security fixes, HTML/SEO audits, multi-file bugs, non-coding Q&A) with **10 repetitions** each, comparing **cost per successful task** before and after overhead reductions.
