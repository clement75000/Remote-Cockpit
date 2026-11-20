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

| Component           | Behaviour                                                                                                                                         |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AnnunciatorButton` | Square pushbutton with a light bar. States: `off`, `on` (green bar), `pending` (pulsing outline), `failed` (amber), `fault` (amber FAULT legend). |
| `GuardedAction`     | Two-step: tap lifts the guard (red cover), then confirm within 5 s. Used for ENG MASTER, APU, doors, "send loadsheet".                            |
| `ValueReadout`      | Label + tabular value + unit. Shows `---` amber when stale, and has a managed-dot slot.                                                           |
| `Selector`          | Discrete rotary-style selector (`OFF`/`AUTO`/`ON`, `OFF`/`TAXI`/`T.O.`) as a segmented control.                                                   |
| `Stepper`           | ± with acceleration on long press and selectable increment (ALT 100/1000).                                                                        |
| `StatusLight`       | Connection/health pill: colour + icon + text.                                                                                                     |
| `AlertBanner`       | Fixed-position warning/caution/advisory banner.                                                                                                   |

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
