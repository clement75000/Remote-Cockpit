# ADR-0009: Generated, contrast-enforced theme system

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

Pilots fly in very different light: daylight rooms, dim rooms, dark home cockpits at night. They also want to personalise the look. Three themes written by hand do not scale:

- every new component is a chance to hard-code a colour that ignores the theme;
- every new theme must be checked for contrast by hand;
- user-chosen colours can easily make text unreadable or make caution indistinguishable from normal.

## Decision

1. **Themes are generated from a few inputs** (`ThemeDefinition`): a light or dark base, one accent colour, the aviation palette for that base, and optional neutral-surface overrides (e.g. Night's red-shifted greys).
   - `buildTheme` turns the accent into a 16-step ramp with evenly spaced **OKLCH** lightness. Because every step has the same lightness whatever the hue, any accent produces harmonised shades with predictable contrast.
   - Fluent v9's `createLightTheme` / `createDarkTheme` then derive the full token set from the ramp.
2. **Contrast is enforced, not hoped for.**
   - `CONTRAST_REQUIREMENTS` lists every token pair the UI relies on: text on every surface, text on brand buttons, aviation status colours on every surface, and control borders.
   - The builder moves the lightness of the failing side, keeping its hue, until the pair meets WCAG 2.2 AA: 4.5:1 for text, 3:1 for UI graphics.
   - Every adjustment is reported, and the Appearance page shows the result in plain language.
3. **Aviation colours keep their meaning.** Users choose the accent and the base, never the warning, caution, normal, selected, managed or advisory hues; those only get lightness corrections. Amber always means caution.
4. **One source of colour.**
   - Colour values exist only in `packages/ui/src/theme`.
   - Components use Fluent `tokens` and `aviationVars`, which are CSS variables, so a theme change needs no re-render.
   - Canvas and map code, which cannot read CSS variables, use `useThemeColors()`.
   - The local ESLint rule `theme/no-color-literals` rejects hex colours, CSS colour functions and colour keywords anywhere else.
5. **Selection model.** `ThemeSelection` is either `{ kind: 'preset', id }` or `{ kind: 'custom', accent, mode }`. It is persisted in the preferences store (v2, with migration from v1's bare id), and `resolveTheme` caches the built theme per selection.

**Presets:**

| Preset        | Base  | Accent           | Notes                    |
| ------------- | ----- | ---------------- | ------------------------ |
| Day           | light | flight-deck blue |                          |
| Dark          | dark  | flight-deck blue | default                  |
| Night         | dark  | amber            | red-shifted neutrals     |
| Glass cockpit | dark  | cyan             | deep blue-black surfaces |
| High contrast | dark  | light blue       | black/white surfaces     |

## Consequences

- ✅ A custom accent cannot make the UI unreadable. The test suite proves this for every preset and for 16 deliberately hostile accents (neon, pastel, near-white, near-black, grey) on both bases.
- ✅ A new component automatically follows every theme, and a new theme automatically covers every component.
- ✅ Phase 2's map style reads its colours from the same theme.
- ⚠️ When a component starts pairing two tokens in a new way, add the pair to `CONTRAST_REQUIREMENTS`, so the guarantee covers it.
- ⚠️ Adjusted colours can differ slightly from the accent the user picked, by design. The UI says so.

## Rationale

| Lens            | Rationale                                                                                                                                                |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Fixed semantic hues preserve ECAM colour discipline. Night and High contrast presets fit real cockpit lighting conditions.                               |
| UX              | Personalisation without the risk of breaking readability, with live preview and a plain-language contrast result.                                        |
| Technical       | OKLCH gives perceptually even ramps from any seed, and WCAG maths is cheap enough to run on every theme change.                                          |
| Maintainability | One definition format, one builder, one lint rule. Colour mistakes fail CI instead of reaching pilots.                                                   |
| Scalability     | New presets are about ten lines of data. Aircraft-specific skins, e.g. Boeing conventions, can reuse the same builder with a different aviation palette. |
