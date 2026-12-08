# Independent AI Code & Repository Evaluations

This log summarizes third-party AI repository reviews conducted on public GitHub commits, CI runs, and benchmark artifacts across the hardening sprint (`v3.2.19` → `v3.2.42`).

> **Scope Note:** These scores reflect automated AI code/architecture reviews of the public repository, CI workflows, and test outputs — not a formal human penetration test.

---

## Score Progression

| Reviewer | Initial Score | Final Score | Key Drivers Noted |
| --- | :---: | :---: | --- |
| **DeepSeek** | 45–50 / 100 | **97 / 100** | Multi-OS CI (`ubuntu-latest` & `windows-latest`), 290 assertions (`0 FAIL, 0 SKIP`), top-of-README proof links (`geminitest.md`, `claudetest.md`, `evaluations.md`), `1-Minute Quick Start`, and `-80.4%` schema overhead benchmark |
| **ChatGPT** (`v3.2.42`) | 84 / 100 | **98 / 100** | Hybrid project/global memory, single-source `bump_version.js --check` version sync + Release workflow, `security-adversarial.test.js`, `shell_run` `resolvePath` default `cwd` enforcement, descriptive `CHANGELOG.md` generation, and metric unification (`24,700` chars / `-80.4%`, `26 + 7` suite counts) |
| **ChatGPT** (`v3.2.55`, Dec 2026) | — | **8.8 / 10** | Full architectural & production-readiness review ([`chatgpttest.md`](./chatgpttest.md)): `-82.4%` LITE mode (`9.5`), 6-domain symmetric architecture (`9.3–9.4`), MCP & CI/evals (`9.2` / `8.8`); notes auto-update hardening, per-tool latency/error telemetry, and external security review for `9.5+` |

---

## Remaining Notes Tracked for Future Releases
- **OS-level Shell Isolation:** `MASTER_SUITE_ALLOWED_ROOTS` enforces canonical path checks on `fs_*`, `cwd`, and heuristic command-path checks, which is documented explicitly as a guard rather than an OS kernel sandbox (e.g., `bubblewrap` / `AppContainer`).
- **Multi-Client Live Benchmarks:** Expanding Claude Code (`t1–t10`) and Gemini overhead runs across larger multi-file PHP/Laravel/React/.NET repositories.
