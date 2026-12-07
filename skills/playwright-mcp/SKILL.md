---
name: playwright-mcp
description: Multi-tab, accessibility-snapshot browser automation and E2E verification via Microsoft @playwright/mcp.
---

# Playwright MCP (`@playwright/mcp`)

`master-suite` ile birlikte kurulan Microsoft Playwright MCP sunucusu, erişilebilirlik ağacı üzerinden kararlı çoklu sekme, dosya yükleme, ağ/konsol ve responsive tarayıcı testleri sağlar.

## Kullanım Notları
- Hızlı tek tık smoke testi (`375px`/`1280px` taşma + kırık görsel) için `agent_browser_smoke` kullanın.
- Karmaşık çok adımlı form/dialog/dosya yükleme veya paralel tarayıcı akışlarında `playwright` MCP araçlarını (`browser_navigate`, `browser_snapshot`, `browser_click`, `browser_resize`) kullanın.
