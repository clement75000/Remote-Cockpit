# 09 — Design System

> Deliverable covered: **(12) Design System**

**Implementation:**

- `packages/ui` is built on **Fluent UI v9**, using the `createLightTheme` / `createDarkTheme` brand ramp and custom tokens.
- Aviation semantics sit on top as a small set of _semantic tokens_.
- Components consume semantic tokens only, never raw colours.

## 12.1 Colour semantics (Airbus ECAM/PFD convention)

| Semantic token | Meaning                           | Day       | Dark      | Night     |
| -------------- | --------------------------------- | --------- | --------- | --------- |
| `avWarning`    | Immediate action / failure        | `#D32F2F` | `#FF4D4D` | `#FF5A3C` |
| `avCaution`    | Awareness / abnormal / stale      | `#B26A00` | `#FFB020` | `#E08A1E` |
| `avNormal`     | Engaged / confirmed / OK          | `#1B7F3B` | `#3DDC84` | `#8FBF3F` |
| `avSelected`   | Pilot-selected target (SEL)       | `#0277BD` | `#4FC3F7` | `#6FA8C8` |
| `avManaged`    | FMS-managed target / active route | `#AD1457` | `#FF6EC7` | `#C25B9B` |
| `avAdvisory`   | Computed / advisory info          | `#5E35B1` | `#B39DDB` | `#9C8AC4` |
| `avNeutral`    | Labels, inactive                  | `#455A64` | `#B0BEC5` | `#8C7B70` |
| `avTaxiway`    | Taxiway centrelines and signs     | `#8A6A00` | `#FFD54F` | `#C9A227` |

**Night mode:**

- Background `#0A0605`, with an amber/red-shifted foreground.
- It preserves dark adaptation, as cockpit dimming does.
- It is designed for a tablet at minimum brightness on a dark flight deck.
- All semantic pairs keep ≥ 4.5:1 contrast against their theme background.

**Colour is never the only signal:**

- Every status pairs colour with a glyph or text: ✓ / ⟳ / ✕ / ⚠, `STALE`, `ADVISORY`.

## 12.1a Theme system (ADR-0009)

Themes are **generated and contrast-checked**, never hand-maintained token by token:

- **Inputs:** a light or dark base, one accent colour, the aviation palette for the base, and optional neutral overrides (`packages/ui/src/theme/definitions.ts`).
- **Ramp:** a 16-step OKLCH ramp from the accent feeds Fluent's theme generator.
- **Enforcement:** every pair in `CONTRAST_REQUIREMENTS` is brought to WCAG AA (4.5:1 for text, 3:1 for graphics) by moving lightness only.
- **Presets:** Day, Dark, Night, Glass cockpit and High contrast, plus a **Custom** theme (accent and base) under Settings › Appearance. That page shows the contrast result.
- **Rules for code:**
  - Colours live only in `packages/ui/src/theme`; the `theme/no-color-literals` lint rule fails CI otherwise.
  - Components use Fluent `tokens` and `aviationVars`.
  - Canvas and map code uses `useThemeColors()`.
  - A new token pairing gets a new entry in `CONTRAST_REQUIREMENTS`.

### Panel materials

A card that replicates a cockpit panel can take that panel's **material** (`packages/ui/src/theme/textures.ts`). Today there is one, `a320`. The OVHD, ACFT (F/CTL), FCU, EFIS and RADIO pages use it, because the A320's overhead, glareshield and pedestal panels share the same paint.

- **Paint:** the material remaps Fluent's neutral and brand tokens inside the card: blue-grey panel, near-black button faces, white lettering. The panel is the same colour in every theme, as in the aircraft. Night dims it instead of repainting it.
- **Status colours:** aviation colours come from the active theme, so CVD and Night tuning stay, and they are made readable on the faces (4.5:1) and the paint (3:1). Light themes use the dark-surface palette on the panel. `textures.test.ts` checks every preset.
- **Texture:** grain, a soft light from above, four fasteners (the same 5 px from both edges in every corner), and engraved lettering. All of it is decoration only, and is turned off under forced colours.
- **Relief:** knob domes and knurling, key domes, and the glass on unlit lenses show only where the material sets `--rc-relief`. Shared components stay flat elsewhere.
- **Night lighting:** in Night, the panel lettering follows the integral lighting knob that lights those panels in the aircraft: OVHD INTEG LT on OVHD pages, and the main panel and pedestal knob on ACFT, FCU, EFIS and RADIO. It goes from dim floodlit grey to a warm glow and never drops below 4.5:1.
- **Printed schematics:** the FUEL, HYD, ELEC and AIR COND networks are drawn with `PanelSchematic`. It provides boxed names, lines, arrows, crossings, valves and brackets on a grid whose columns abut, so lines run unbroken. The lines use the material's printed-line colour (`--rc-panel-line`, green on the A320), which is separate from the status green and checked at 3:1 on the paint. They name systems and never report a status. The drawing is hidden from screen readers, and it is left out when the card is too narrow (under 30rem, or 46rem for ELEC and AIR COND), where the controls wrap as before. Panel dividers (FIRE) use the lettering colour.
- **Usage:** a page wraps its cards in `<PanelMaterial texture integral>`. A key laid over a card (OVHD's camera keys) uses `<InPanelMaterial>`. A panel with no card header (the FCU's glareshield, one surface for the whole page) uses `<PanelSurface>`. Anything on the page background keeps the page's colours. A drawing that must take the card's full height (the thrust quadrant) sets `fill` on its `ControlPanel`, because panel bodies are otherwise centred.
- **Alerts:** on these panel pages only warnings pop up as toasts. Cautions and advisories wait in the strip counter, so a toast never covers a control.

## 12.2 Typography

| Token                           | Use                           | Font                                                                        |
| ------------------------------- | ----------------------------- | --------------------------------------------------------------------------- |
| `typeReadoutXL` 40/44 tabular   | FCU windows, primary readouts | `"B612 Mono"` (Airbus-commissioned, OFL licensed) → fallback `ui-monospace` |
| `typeReadoutL` 28/32 tabular    | Secondary readouts            | B612 Mono                                                                   |
| `typeLabel` 14/16 caps, +0.04em | Control labels (`AP1`, `LOC`) | `"B612"` → Fluent `Segoe UI Variable`                                       |
| `typeBody` 16/24                | Text, briefings               | Segoe UI Variable                                                           |

All numbers use tabular figures, so digits don't jitter when values change.

## 12.3 Spacing, sizing, touch

- 4 px base grid. Spacing tokens are `s1`=4 … `s8`=32.
- Touch targets:
  - standard ≥ 48 px
  - **flight controls ≥ 64 px**
  - ≥ 8 px gap between adjacent targets
- Density modes: `comfortable` (tablet, the default), `compact` (desktop/second monitor), `cockpit` (+25%, for P3 home-cockpit touchscreens).

## 12.4 Core aviation components (`packages/ui`)

| Component           | Behaviour                                                                                                                                                 |
| ------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AnnunciatorButton` | Square pushbutton with a light bar. States: `off`, `on` (green bar), `pending` (pulsing outline), `failed` (amber), `fault` (amber FAULT legend).         |
| `GuardedAction`     | Two-step: tap lifts the guard (red or black cover, as on the panel), then confirm within 5 s. Used for ENG MASTER, APU, RAM AIR, doors, "send loadsheet". |
| `ValueReadout`      | Label + tabular value + unit. Shows `---` amber when stale, and has a managed-dot slot.                                                                   |
| `Selector`          | Discrete rotary-style selector (`OFF`/`AUTO`/`ON`, `OFF`/`TAXI`/`T.O.`) as a segmented control.                                                           |
| `Stepper`           | ± with acceleration on long press and selectable increment (ALT 100/1000).                                                                                |
| `StatusLight`       | Connection/health pill: colour + icon + text.                                                                                                             |
| `AlertBanner`       | Fixed-position warning/caution/advisory banner.                                                                                                           |

## 12.5 Motion

- Max 150 ms transitions.
- No motion on safety-relevant values: they change instantly.
- `prefers-reduced-motion` is respected.
- The "pending" pulse is the only looping animation.

## 12.6 Accessibility

- Every control has an accessible name in aviation terms (e.g. "Autopilot 1, engaged").
- Focus rings are visible in all three themes.
- Annunciator state is exposed through `aria-pressed`, and pending state through `aria-busy`.

### Rationale

| Lens            | Rationale                                                                                                                        |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | The Airbus colour philosophy (cyan = selected, magenta = managed, amber = caution) lets pilots read the UI with existing habits. |
| UX              | Large tabular readouts and guarded actions reduce misreads and inadvertent inputs.                                               |
| Technical       | Fluent v9 tokens give themeing, a11y primitives and RTL for free. Semantic tokens isolate the aviation layer.                    |
| Maintainability | One token source drives three themes, with no per-component colour logic.                                                        |
| Scalability     | Aircraft-specific skins (e.g. Boeing white/magenta conventions) can be added as alternate token maps.                            |
