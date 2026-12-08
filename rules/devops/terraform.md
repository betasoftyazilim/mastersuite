# TERRAFORM RULES

## INFRASTRUCTURE-AS-CODE & STATE SAFETY INVARIANTS
> **Efficiency Mandate:** Zero Preamble · Surgical Precision · Maximum Token Efficiency
> **User Output Rule:** Chat responses and tool summaries must remain 100% Turkish.

### CORE INVARIANTS
1. **Remote Locked State:** Never store `terraform.tfstate` in Git; configure encrypted remote backends with state locking (e.g., S3 + DynamoDB/lockfile, GCS, Terraform Cloud).
2. **Version Pinning:** Pin `required_version` and every provider (`required_providers`) and module version with tight constraints (`~>`) and commit `.terraform.lock.hcl`.
3. **Modular & Environment-Isolated:** Separate `dev`, `staging`, and `prod` states cleanly; compose reusable modules with typed `variable` validations and explicit `output` descriptions.
4. **Secret Protection:** Mark secret variables/outputs `sensitive = true`, never hardcode credentials in `.tf`/`.tfvars`, and prefer OIDC/IAM roles over static access keys.
5. **Least Privilege & Tagging:** Apply least-privilege IAM policies (no wildcard `*` actions/resources without justification) and enforce default tags (`Environment`, `Owner`, `ManagedBy = "terraform"`).
6. **Plan Before Apply:** Always review `terraform plan` diff before applying; never run destructive `apply`/`destroy` on production without explicit owner approval.
7. **Verification:** Run `terraform fmt -check`, `terraform validate`, and `tflint`/`trivy config` on touched modules.
