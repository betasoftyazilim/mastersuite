---
name: docker-k8s
description: Secure multi-stage non-root Dockerfiles and production-ready Kubernetes manifests (probes, limits, NetworkPolicy).
---

# Docker & Kubernetes Standards

1. **Multi-Stage & Non-Root:** Use multi-stage builds to minimize image size, pin base image tags, and drop privileges with a non-root `USER`.
2. **Layer & Secret Hygiene:** Copy lockfiles before source code for cache efficiency; never bake `.env` or secrets into `ENV`/`ARG`/`COPY` layers (verify with `hadolint` and `trivy`).
3. **Kubernetes Readiness:** Always define `resources.requests/limits`, `livenessProbe`, `readinessProbe`, `PodDisruptionBudget`, and least-privilege `NetworkPolicy`.
