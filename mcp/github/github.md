---
name: github
description: Read-only GitHub repository, issue, PR, workflow, release, and code search via github_ops in master-suite.
---

# GitHub MCP (`github_ops`)

Inspect repositories, issues, pull requests, Actions workflows, releases, and code via `github_ops` (GitHub REST API v3).

## Usage
- Repo overview: `github_ops(action="repo", repo="owner/name")`
- Open issues / PRs: `github_ops(action="issues", repo="owner/name", query="open")` / `action="pulls"`
- CI workflow runs: `github_ops(action="workflows", repo="owner/name")`
- Auth: works keyless on public repos; set `GITHUB_TOKEN` (or `GH_TOKEN`) for private repos and higher rate limits.
- Optional official vendor MCP server: `github/github-mcp-server`
