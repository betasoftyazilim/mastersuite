# .NET XAML / WPF UI profile

- Preserve MVVM boundaries; view models expose state and commands, views own
  visual composition, and UI work stays on the UI thread.
- Set logical tab order and keyboard access. Every meaningful control must have
  a visible focus state and an AutomationProperties name/help relationship.
- Keep color, typography, spacing, corner radius and elevation in merged resource
  dictionaries. Test light, dark, High Contrast and increased text scaling.
- Use `Content`, `AutomationProperties.Name`, `LabeledBy` and `HelpText` so a
  screen reader can understand controls without seeing the screen.
- Do not put a virtualized DataGrid/ListView in an unconstrained StackPanel. Keep
  error, validation, empty and busy states visible and actionable.
- Prefer at least 44x44 DIP for interactive targets unless the platform component
  has a documented native exception; never let text silently clip.

Verification: `node tools/uiux.js <path>`, `node tools/audit.js <path> --only=csharp,xaml`,
`dotnet build`, `dotnet test` and the repository's UI Automation checks when present.
