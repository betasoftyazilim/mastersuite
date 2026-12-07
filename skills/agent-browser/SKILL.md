---
name: agent-browser
description: Token-efficient browser automation using vercel-labs/agent-browser (@e1/@e2 accessibility snapshots) integrated into master-suite MCP tools.
---

# Agent Browser (vercel-labs/agent-browser)

`master-suite` MCP sunucusu artık `agent_browser_*` araçlarını sağlar.

## Temel İş Akışı

1. `agent_browser_open` ile hedef URL'yi açın (`url`, isteğe bağlı `session`).
2. `agent_browser_snapshot` (`interactive: true`) ile sayfadaki etkileşimli öğeleri `@e1`, `@e2` referanslarıyla okuyun.
3. `agent_browser_click`, `agent_browser_fill`, `agent_browser_press` ile `@e1` referansları üzerinden işlem yapın.
4. `agent_browser_get`, `agent_browser_eval` veya `agent_browser_screenshot` ile sonucu doğrulayın.
5. `agent_browser_run` ile `cookies`, `storage`, `network`, `tab`, `scroll`, `select` gibi tüm alt komutları çalıştırabilirsiniz.
6. İş bitince `agent_browser_close` ile oturumu kapatın.
