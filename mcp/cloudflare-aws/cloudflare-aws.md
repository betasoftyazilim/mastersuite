---
name: cloudflare-aws
description: Read-only Cloudflare API v4 and AWS CLI infrastructure inspection via cloud_ops in master-suite.
---

# Cloudflare & AWS Cloud MCP (`cloud_ops`)

Inspect edge zones, DNS, Workers, Pages, and AWS resources read-only via `cloud_ops`.

## Usage
- Cloudflare (`CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`): `cloud_ops(provider="cloudflare", action="zones"|"dns"|"workers"|"pages")`
- AWS (local `aws` CLI): `cloud_ops(provider="aws", action="identity"|"s3_ls"|"ec2_list"|"lambda_list"|"ecs_list")`
- Optional official vendor MCP server: `cloudflare/mcp-server-cloudflare`
