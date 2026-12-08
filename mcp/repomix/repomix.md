---
name: repomix
description: Pack local codebases or remote GitHub repos into token-optimized Markdown/XML snapshots via repomix_pack.
---

# Repomix — Repository Packing & Architecture Summary

Pack large projects or remote GitHub repositories into a single AI-friendly snapshot (`repomix_pack`).

## Usage
- Use `compress: true` to extract structural signatures only and save tokens.
- Target specific paths with `include: "app/**/*.php"`.
- Read sections of the output file incrementally via `fs_read`.
