---
name: devops
description: Docker, Nginx/Apache, SSL/TLS, CI/CD, deployment and rollback standards.
command: "/devops, /architecture, /observability, /performance, /release"
agents:
  - "agents/devops/devops-engineer.md"
rules:
  - "rules/devops/devops.md"
schema: "schema/orchestration.json"
---

# 🚀 /devops — DevOps & Infrastructure Master Skill

> **Unified Domain:** Containerization, CI/CD, Web Server Hardening, Zero-Downtime Deployment  
> **Slash Command:** `/devops`  
> **Matching Agent:** `agents/devops/devops-engineer.md`  
> **Matching Schema:** `schema/domains/devops.json`  
> **Matching Rules:** `rules/devops/devops.md`  

---

## 📚 Specialized Modules
- [standards.md](standards.md) — Docker Compose patterns, Nginx/Apache reverse proxies, SSL/TLS, CI/CD quality gates.
- [docker-k8s/docker-k8s.md](docker-k8s/docker-k8s.md) — Docker & Kubernetes containerization and orchestration.
- [git-guardrails/git-guardrails.md](git-guardrails/git-guardrails.md) — Safe Git workflows and branch/history guardrails.
- [architecture/architecture.md](architecture/architecture.md) — System architecture review and trade-off gates.
- [observability/observability.md](observability/observability.md) — Logging, metrics, tracing, and SRE readiness.
- [performance/performance.md](performance/performance.md) — Performance budgets and profiling gates.
- [release/release.md](release/release.md) — Release checklists, versioning, and safe rollouts.

## Hızlı Kurallar (/devops)
- Dockerfile ve Docker Compose optimizasyonu (multi-stage build, non-root user).
- Nginx & Apache konfigürasyonları (HTTP/2, SSL sertifikaları, gzip, security headers).
- `.env` ve ortam değişkenleri güvenliği.
