---
name: skill-creator
description: Create, merge, or improve skills and validate Agent Skills metadata. Use when creating or updating skills or integrating an external skill into Master Suite.
---

# Skill Creator — Agent Skills

Before creating a skill, inspect existing names, descriptions and relevant modules. Merge overlapping guidance into the existing skill; create a separate skill only for a distinct capability. Preserve user instructions, existing resources and client settings. In Master Suite, update the relevant hub/module and its callers rather than creating duplicates in user skill directories.

## Format and progressive loading

Follow the [Agent Skills specification](https://agentskills.io/specification), maintained in [agentskills/agentskills](https://github.com/agentskills/agentskills).

- A standalone skill folder contains `SKILL.md` with YAML frontmatter and Markdown instructions.
- `name`: 1–64 lowercase letters/digits/hyphens; no leading, trailing or consecutive hyphens; match the folder name.
- `description`: 1–1024 characters describing capability and activation conditions.
- Optional standard fields: `license`, `compatibility` (1–500 characters), string-to-string `metadata`, experimental `allowed-tools`.
- Preserve client extensions (`command`, `agents`, `rules`, `schema`, `disable-model-invocation`, Codex `agents/openai.yaml`). Reference validation can reject these; report portability differences rather than removing client settings.
- Hub modules are not standalone skills: do not rename internal modules solely to satisfy folder-name checks.
- Discover through metadata, read the matched SKILL.md, then only needed resources. Keep entrypoints focused (under 500 lines recommended). Link substantial detail through relative `references/` paths; add scripts/assets only for concrete reuse.
- Inspect external scripts and licenses before importing. Format validation does not execute scripts or establish trust. Tool declarations do not grant permissions.

## Reference validation

From the plugin root:

```powershell
node tools/suite.js skills validate <skill-directory>
node tools/suite.js skills read-properties <skill-directory>
node tools/suite.js skills to-prompt <skill-a> <skill-b>
```

The adapter delegates to upstream skills-ref without introducing another YAML parser. `to-prompt` emits discovery XML only; inspect it before sharing because it contains local paths and descriptions. Nothing is automatically injected into the client. MCP exposes `validate_agent_skill` for one skill.

Missing dependencies are failures, never successful validation. Upstream labels skills-ref a demonstration library, not a production guarantee. Combine format checks with relevant behavior checks; run orchestration validation when changing routing.

Install/recreate the isolated dependency explicitly (Python >=3.11, uv and network required):

```powershell
uv venv .agentskills-venv
uv pip install --python .agentskills-venv/Scripts/python.exe "skills-ref @ git+https://github.com/agentskills/agentskills.git@69ef37e9424c0a7ea9dd2293b559e43ec8176379#subdirectory=skills-ref"
```

On Unix use `.agentskills-venv/bin/python`. Validation never downloads dependencies. Source pinned on 2026-10-22; review upstream changes before updating the pin. Upstream code is Apache-2.0 and documentation CC-BY-4.0; retain licenses with any copied material. This guide summarizes the standard and links to sources.

## Routing regression check

Before adding a skill, compare existing names, descriptions and canonical workflows. Extend the existing module for the same capability. Preserve short commands as thin aliases using `metadata.canonical_skill`; do not copy rules. Put shared reporting requirements in `rules/core.md`, with domain instructions only in their owning module. After changes run `node tools/skill-quality.js` and `node tools/validate.js orchestration`. These checks validate routing/metadata, not product quality.

For behavioral or routing changes, follow [skill-evaluation.md](skill-evaluation.md). Keep structural/routing results separate from model output quality evidence.
