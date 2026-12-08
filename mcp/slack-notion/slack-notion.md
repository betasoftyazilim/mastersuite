---
name: slack-notion
description: Read-only Slack channel/history and Notion search/page inspection via workspace_ops in master-suite.
---

# Slack & Notion MCP (`workspace_ops`)

Connect team communication and documentation into agent workflows safely (read-only).

## Usage
- Slack channels: `workspace_ops(service="slack", action="channels")` (requires `SLACK_BOT_TOKEN`)
- Slack history: `workspace_ops(service="slack", action="history", target="C01234567")`
- Notion search: `workspace_ops(service="notion", action="search", target="roadmap")` (requires `NOTION_API_KEY`)
- Notion page blocks: `workspace_ops(service="notion", action="page", target="<page-id>")`
