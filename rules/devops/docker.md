# DOCKER RULES

## CONTAINERIZATION & IMAGE SECURITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Multi-Stage & Minimal Base Images:** Use multi-stage builds and slim/distroless/alpine base images pinned to explicit versions or SHA256 digests (forbid `:latest` in production).
2. **Non-Root Runtime:** Always create and switch to a non-root `USER` before `CMD`/`ENTRYPOINT`; keep root filesystem read-only where possible.
3. **Layer Caching & `.dockerignore`:** Copy lockfiles/manifests and install dependencies before copying source code; maintain a strict `.dockerignore` excluding `.git`, `.env`, `node_modules`, and secrets.
4. **Zero Secrets in Layers:** Never bake API keys, tokens, or `.env` files into images or `ARG`/`ENV`; pass runtime secrets via orchestrator secret mounts.
5. **Healthchecks & Signal Handling:** Use exec-form `ENTRYPOINT`/`CMD` (`["node", "server.js"]`) so PID 1 handles `SIGTERM`, and define a lightweight `HEALTHCHECK`.
6. **Compose Hygiene:** Pin image tags, define explicit networks, restart policies, and resource limits (`mem_limit`, `cpus`).
7. **Verification:** Lint with `hadolint`, scan images with `trivy`, and test container startup locally before completion.
