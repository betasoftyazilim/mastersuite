---
name: wpf
description: WPF MVVM, XAML accessibility, dispatcher safety and virtualization.
---

# WPF module

- Views remain declarative; state and business rules belong in ViewModels/services.
- UI elements are touched only on the Dispatcher thread.
- Keep virtualization enabled for large lists and avoid unconstrained panels around DataGrid.
- Preserve keyboard focus, visible focus indicators, automation names and contrast.
- Run `node tools/audit.js <path> --only=xaml,csharp` and the project's build/test gate.
