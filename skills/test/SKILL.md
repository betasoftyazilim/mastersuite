---
name: test
description: "Dile göre test protokolü seç ve koştur (normal = değişiklik, tam = regresyon)."
disable-model-invocation: true
---

# /test

Dile ve değişiklik boyutuna göre `protocols/` altındaki test protokolünü seç, uygula ve çıktıyı aynen raporla.
Hızlı yol: `node ${CLAUDE_PLUGIN_ROOT}/tools/test.js <dil> <yol> --mode=normal|full` veya MCP `run_tests` (yığınlar: net, php, node/js, ts, python, go, rust, html; diğer protokoller `verify.js`/`audit.js`/`scan.js` kullanır).

---
> **Ayrıntılı kural seti:** `qa` hub'ı → ${CLAUDE_PLUGIN_ROOT}/skills/qa/SKILL.md
