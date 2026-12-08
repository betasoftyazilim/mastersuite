# SEO test protocol: live-site audit, root-cause repair, drop-in update package

Engine V3.0 working loop for any SEO analysis. Output files are BOM-free UTF-8. Reference spec: `seo-engine-v3-index.md` (engines, thresholds, section map).

## 6-step loop
1. **Resolve paths and the target.** Resolve `[SEOTEST]` (work folder), `[PROJE_KÖKÜ]`, `[GUNCELLEME]`, `[RAPOR]`; ask the user for the live `[HEDEF_URL]` if unknown. Write into a fresh `[GUNCELLEME]/<date>` folder. Never delete existing `docs/` (plan.md, devir.md), earlier reports or earlier update packages.
2. **Scan with the one tool.** `node tools/seo.js <url>` runs every module; narrow with `--only=headings|schema|social|links|robots|vitals|dom|geo` (headings = H1-H6 + landmarks, schema = JSON-LD `@graph`, social = OG/Twitter, robots = robots.txt/sitemap/llms.txt, links = internal links and 404s, vitals = 14 KB house budget + CWV hints). Add `--live` for PageSpeed.
3. **Report deterministically.** `[SEOTEST]/rapor/test-sonucu.md` (the tool's FAIL/WARN rows, literal) and `[SEOTEST]/rapor/RAPOR.md` (P0-P3 prescriptions per finding).
4. **Repair at the root.** Dispatch the `developer` agent (hub `master-suite:code`, rules/code/php.md for PHP sites) on the local source. BOM rule: `0xEF 0xBB 0xBF` forbidden, pure UTF-8. DOM rule: one H1 per page, H1 -> H2 -> H3 order, `@graph` JSON-LD, answer-first block near the top. Static `robots.txt`/`llms.txt` come from `node tools/seo.js gen llms <folder|url> --write`.
5. **Package the update.** Put repaired files under `[GUNCELLEME]/<date>/` with their original relative paths; zip it as `[SEOTEST]/guncelleme.zip` for one-click upload (upload itself only with the owner's approval).
6. **Re-verify.** `node tools/bom.js --fix [GUNCELLEME]`, `node tools/seo.js <target>`, `php -l <file>` for every changed PHP file.

```text
[SEOTEST]/guncelleme/<date>/   (and guncelleme.zip)
├── app/{Controllers,Routes,Views}/
└── public/{.well-known/,llms.txt,robots.txt}
```

## Quality gate
Done only when `seo.js` prints `SONUÇ: ... FAIL=0` (WARN rows listed and judged), the BOM scan is clean and every PHP file reports `No syntax errors detected`. Quote the literal summary lines.

Zorunlu kapı: [design/slop-gates.md](design/slop-gates.md)
