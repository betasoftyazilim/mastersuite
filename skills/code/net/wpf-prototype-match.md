---
name: wpf-prototype-match
description: Match a WPF/XAML screen pixel-for-pixel to an HTML/CSS prototype. Design first (static XAML), bindings second, one build last.
metadata:
  type: skill
  hub: code
  lang: net
---

# WPF screen = HTML prototype (design-first)

## When
A WPF screen must visually match a `.html` prototype (e.g. `tasarım\html\*.html`, `tasarım\tasa\*.html`). Load only this file, after `rules/code/net.md`.

## Order (never reorder)
1. **Design:** build the static XAML layout from the prototype CSS. Static text, no bindings, no commands. Check the layout on screen.
2. **Bindings:** add ViewModel bindings and commands only after the layout matches. Never bind a property that does not exist.
3. **Build once:** one build after design + bindings are done. Do not rebuild per tweak.

## Map CSS to XAML
- Colors, fonts, sizes: use the existing theme keys (`BrandPrimaryBrush`, `TextSecondaryBrush`, `SurfaceAltBrush`, `BorderBrush`, `FontSizeSmall`, `FontSizeLabel`, `FormMetrics.Height`). Never hardcode hex unless the theme has no key.
- `padding: 20px 24px` → `Padding="24,20"`. `gap` → `Margin` on children (WPF has no gap).
- `border-radius: 8px` → `CornerRadius="8"`. `border-bottom` only → `BorderThickness="0,0,0,1"`.
- `display:flex; justify-content:space-between` → `DockPanel` / `Grid` with star columns.
- `width:340px` → `Width="340"`; `flex:1` → `Width="*"`.
- Table: `Grid` with column widths; header row = separate `Border` with the surface brush.
- Icons: `Viewbox` + `Path` with `Data` from the icon catalog (`IkonDonusturucu`). No emoji, no inline SVG text.
- Hover/active states: `Style.Triggers` on `IsMouseOver` / `IsPressed`, not code-behind.

## Traps (each one has shipped)
- `TextBlock` has no `BorderBrush`/`BorderThickness`; wrap it in a `Border`.
- `DataGrid` rows are opaque by default; override the row background to see the surface behind.
- `Button` with `Content` text and an icon at once: use `Button.Content` with a `StackPanel`.
- A `ComboBox` without `ItemsSource` in design stage is fine; never bind it to a missing property.
- Do not add modal scrims or `DropShadowEffect` backdrops (see `rules/code/net.md` #10).
- Do not add buttons that have no command or handler. A dead button is a bug.

## Verify
- Compare the running window with the prototype at the same size: spacing, colors, text size, icon size.
- Record the result per screen with a screenshot path; state `MANUAL` if no screenshot was taken.
- Build proof: `dotnet build` 0 errors / 0 warnings (`rules/code/net.md` #9).

## Sources (research, 2026-12-22)
- Microsoft: control templates and styling — https://learn.microsoft.com/en-us/dotnet/desktop/wpf/controls/control-styles-and-templates
- Microsoft: DataGrid styles and templates — https://learn.microsoft.com/en-au/dotnet/desktop/wpf/controls/datagrid-styles-and-templates
- Community: DataGrid row background opacity note — https://learn.microsoft.com/en-us/archive/blogs/jaimer/styling-microsofts-wpf-datagrid
