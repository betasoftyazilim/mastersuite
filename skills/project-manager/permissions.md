# Permission modes (/auto, /safe)

Claude Code owns permissions. This plugin has no permission hook and no `config.json` switch: never write permission keys, allow-lists or "zero-permission" flags into `hooks/hooks.json`, `config.json` or any plugin file, and never claim a mode switch that did not happen. The model cannot change its own mode; it tells the user the real options (reply in Turkish) and stops. Edit a settings file only when the user explicitly asks for that edit.

Official reference: https://code.claude.com/docs/en/permission-modes

Modes (config value): `default` (alias `manual`, asks for most actions), `acceptEdits`, `plan`, `auto` (a classifier reviews actions instead of the user), `bypassPermissions` (no checks, isolated containers/VMs only). Deny rules still block in every mode; allow rules have no effect in `bypassPermissions`.

## /auto - fewer prompts
Offer, cheapest first:
1. Running session: `Shift+Tab` cycles the modes (status bar shows the active one); `auto` and `bypassPermissions` appear in the cycle only when enabled.
2. Next session: `claude --permission-mode auto` (or `acceptEdits`).
3. Default for every session of this user: `permissions.defaultMode` in `~/.claude/settings.json` (user scope). `auto` and `bypassPermissions` are ignored in `.claude/settings.json` and `.claude/settings.local.json`.
4. Specific commands only: `permissions.allow` rules (for example `Bash(node tools/*)`).
5. Fully unattended, container or VM only: `claude --permission-mode bypassPermissions` or `--dangerously-skip-permissions`. Warn that nothing is checked in this mode.

## /safe - back to manual approval
1. Running session: `Shift+Tab` until the status bar shows manual mode.
2. Next session: `claude --permission-mode default`; to make it permanent set `"permissions": { "defaultMode": "default" }` in `~/.claude/settings.json`.
3. Organization-wide lock: `permissions.disableBypassPermissionsMode: "disable"` in managed settings.

Report in one Turkish line which option was given. Do not report "mod değişti" unless the user confirms the status bar changed.
