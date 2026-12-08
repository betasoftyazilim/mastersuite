# AWS RULES

## AWS ARCHITECTURE, IAM & COST-CONTROL INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Least-Privilege IAM & Zero Static Keys:** Use IAM Roles, Instance Profiles, IRSA, or GitHub OIDC instead of long-lived `AWS_ACCESS_KEY_ID`/`AWS_SECRET_ACCESS_KEY`; never grant `Action: "*"` on `Resource: "*"`.
2. **Encryption Everywhere:** Enable encryption at rest (KMS/SSE-S3) on S3, RDS, EBS, DynamoDB, and SQS/SNS, and enforce TLS 1.2+ in transit.
3. **Network & Storage Isolation:** Block public S3 access by default (`BlockPublicAcls`, `BlockPublicPolicy`), keep databases/internal services in private subnets, and scope Security Groups tightly (no `0.0.0.0/0` on SSH/DB ports).
4. **Secrets & Config:** Store credentials in AWS Secrets Manager or SSM Parameter Store (SecureString)—never in Lambda env plaintext, EC2 user-data, or source code.
5. **Observability & Alarms:** Enable CloudTrail, structured CloudWatch Logs with finite retention (e.g., 14–90 days), and billing/error-rate alarms.
6. **Resilience & Cost Hygiene:** Set timeouts/retries with exponential backoff on SDK calls, use S3 lifecycle policies, and tag every resource (`Project`, `Env`, `Owner`).
7. **Verification:** Verify IAM policies and IaC plans dry-run; never run mutating `aws` CLI commands against production without explicit owner approval.
