# Mobile UI profile

- Android/Compose interactive targets are at least 48x48 dp; iOS controls expose
  at least 44x44 pt hit regions. Keep visual icon size independent from hit area.
- Android uses content descriptions/Compose semantics; iOS uses accessibility
  labels, traits and hints. Do not announce decorative imagery as content.
- Support Dynamic Type / scaled text, safe areas, orientation, dark/high contrast,
  reduced motion and screen readers. Avoid fixed-height text containers.
- Give every async flow explicit loading, offline, empty, validation, success and
  retry states. A swipe or gesture cannot be the only way to reach a function.
- Verify on a real device or emulator at smallest supported screen and largest
  supported text size; static analysis alone cannot prove touch ergonomics.

Verification: `node tools/uiux.js <path>`, `node tools/audit.js <path> --only=mobile`,
`node tools/lint.js <path>` and the platform unit/UI tests.
