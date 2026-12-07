---
name: suite
description: /suite command engine - plan, status, start/stop, quality gates, fix, add language, update.
---

# /suite — command engine (`tools/suite.js`)

Run from the plugin root or with the absolute path `C:\Users\webtasarimofisim\.gemini\config\plugins\master-suite\tools\suite.js`. Output is compact; results are literal.

| Command | Does | Tool behind it |
|---|---|---|
| `suite.js design <command> <args>` | unified design brief/search/audit/sources (local, read-only) | `design.js` |
| `suite.js help` | lists commands | - |
| `suite.js project "<goal>" [--project=dir]` | matches a plan template, writes `docs/plan.md` + devir row | `lib/project.js` (same as MCP `plan_task`) |
| `suite.js status [dir]` | plan progress, last devir rows, directives, stack profile | `project.js status` |
| `suite.js start [dir]` | creates the docs triad, scans the stack (`docs/proje_profili.json`), logs the session start | `project.js init/profile/log` |
| `suite.js stop [dir] ["note"]` | logs the session end and prints the status | `project.js log/status` |
| `suite.js test <target>` | 4 quality gates: syntax (`verify.js`), bom (`bom.js`), security (`scan.js`), proof (literal output) | exit 0/1 |
| `suite.js skills validate <skill>` | Agent Skills reference validation | `agent-skills.js` |
| `suite.js skills read-properties <skill>` | Metadata JSON | `agent-skills.js` |
| `suite.js skills to-prompt <skill...>` | Discovery XML | `agent-skills.js` |
| `suite.js fix <target>` | strips UTF-8 BOMs | `bom.js --fix` |
| `suite.js add lang <name>` | scaffolds `rules/<name>.md`, `skills/code/<name>/<name>-expert.md` and a hidden alias; then register the domain in `schema/orchestration.json` and run `validate.js orchestration` | - |
| `suite.js sync [--apply\|--ack [--skip=a,b]]` | dry run lists files only in the Gemini copy (NEW) and files that differ (CHANGED); `--apply` copies NEW files without overwriting; `--ack` marks CHANGED as reviewed | `sync-gemini.js` |
| `suite.js update "<note>" [--minor\|--major]` | bumps plugin version, CHANGELOG, regenerates the skills manifest, validates orchestration | `validate.js` |

Related shortcuts: `/pm` and `/project-manager` -> the project-manager agent flow (`plan_task`); `/auto` and `/safe` -> `permissions.md`; `/seo <URL>` -> `html` hub (`seo.js`); `/test`, `/verify`, `/hunt` -> `qa` hub.
