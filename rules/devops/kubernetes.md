# KUBERNETES RULES

## KUBERNETES MANIFEST, SECURITY & RELIABILITY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Resource Requests & Limits:** Every container must declare explicit CPU and memory `requests` and `limits` to prevent noisy-neighbor eviction.
2. **Probes & Graceful Shutdown:** Configure `readinessProbe`, `livenessProbe`, and `startupProbe` (for slow starters), plus `terminationGracePeriodSeconds` and `preStop` hooks where needed.
3. **Pod Security Standards:** Enforce `runAsNonRoot: true`, `allowPrivilegeEscalation: false`, `readOnlyRootFilesystem: true`, and `capabilities: { drop: ["ALL"] }`.
4. **Pinned Images & Secrets:** Pin container images by immutable tag/digest (`imagePullPolicy: IfNotPresent`); never hardcode secrets in plain manifests—use External Secrets / Sealed Secrets / CSI drivers.
5. **High Availability & Isolation:** Set `PodDisruptionBudget`, anti-affinity across zones for critical workloads, least-privilege RBAC, and explicit `NetworkPolicy` ingress/egress rules.
6. **Declarative & Namespaced:** Keep manifests declarative, labeled consistently (`app.kubernetes.io/*`), and isolated per namespace/environment.
7. **Verification:** Validate manifests with `kubectl apply --dry-run=client` / `kubeconform` and scan with `trivy config` before rollout.
