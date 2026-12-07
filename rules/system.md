# SYSTEM RULES (paths, plans, isolation, directive logging)

## Binaries
Resolve `php`, `python`, `node`, `composer`, `git` and database clients from `PATH`. Machine-specific install paths (portable stacks, per-user installs) belong in the owner's own global instructions or `~/.master-suite/`, never in this repository.
- BOM tool: `node tools/bom.js --fix <file>` (plugin root, see tools/README.md)

## Plans and output
Keep only finished milestones and the next atomic step in context; no preambles; emit only the tokens the instruction needs. Plan/devir files only when the card says `Plan: PM` (core.md §2, §8).

## Runtime isolation
Plugin state stays inside the plugin and project state stays inside the selected project; no provider-specific tool tree is loaded.

## Live directive logging
Live chat commands follow the owner's CLAUDE.md §8 (takes precedence); `docs/kullanici_talimatlari.md` (core.md §8) is the project-local copy of the same directives.
