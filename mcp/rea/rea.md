---
name: rea
description: Reverse engineer native binaries, JavaScript/Electron apps, .NET assemblies, APKs, firmware, archives, and websites with evidence-backed analysis via rea_run (morluto/rea).
---

# REA — Reverse Engineer Anything (`morluto/rea`)

Inspect shipped binaries, packages, Electron/JS apps, .NET assemblies, APKs, and web bundles without source code using `rea_run` in `master-suite` (powered by `rea-agents`).

## When to Use
- Use REA when a claim depends on a compiled binary, packaged app (`.asar`, `.apk`, `.ipa`, `.zip`, `.msix`, `.exe`, `.dll`), decompilation, or runtime/web capture evidence.
- Skip REA for ordinary analysis of a complete local source repository.

## Usage (`rea_run`)
- Overview / auto-detect: `rea_run(command="analyze", target="/path/to/app", args=["--json"])`
- JS / Electron app or ASAR: `rea_run(command="analyze-javascript-application", target="/path/to/app.asar", args=["--json"])`
- Archive / package inventory: `rea_run(command="inspect-artifact", target="/path/to/pkg.zip", args=["--json"])`
- .NET assembly: `rea_run(command="inspect-managed-artifact", target="/path/to/app.dll", args=["--json"])`
- Android APK: `rea_run(command="inspect-android-package", target="/path/to/app.apk", args=["--json"])`
- Readiness check: `rea_run(command="doctor")`
- List commands / help: `rea_run(command="--help")`
