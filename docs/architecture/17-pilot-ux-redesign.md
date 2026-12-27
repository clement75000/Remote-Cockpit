# 17 — Pilot-First UX Redesign

> Status: **Accepted, implemented** (2026-11-22, UX-0 to UX-9). It supersedes parts of [06](06-information-architecture.md), [08](08-wireframes.md) and [09](09-design-system.md). The navigation decision is [ADR-0019](../adr/0019-pilot-first-navigation-and-home.md). The differences between this design and what was built are in §13.

The goal is an interface that costs the pilot the fewest seconds and the least thought. Looks come after that. In every trade-off below, the option that lowers workload wins.

Contents:

1. [UX audit of the current UI](#1-ux-audit-of-the-current-ui)
2. [Human-factors rules for this product](#2-human-factors-rules)
3. [Information architecture](#3-information-architecture)
4. [Navigation architecture](#4-navigation-architecture)
5. [Phase-of-flight model](#5-phase-of-flight-model)
6. [Design system specification](#6-design-system-specification)
7. [Responsive layout strategy](#7-responsive-layout-strategy)
8. [Wireframes and mockup descriptions](#8-wireframes-and-mockup-descriptions): Dashboard, FCU, Checklist, Airport map
9. [Component library](#9-component-library)
10. [React implementation recommendations](#10-react-implementation-recommendations)
11. [Priority-ranked improvements](#11-priority-ranked-improvements)
12. [Migration roadmap](#12-migration-roadmap)

---

## 1. UX audit of the current UI

The audit is based on the code at `4f2d2e5` (Phase 11). The groundwork is strong:

- read-back confirmed commands (ADR-0007);
- contrast-enforced themes, including Night and High contrast (ADR-0009);
- one task per page;
- a big CHECK key on checklists;
- worded taxi alerts with live regions.

The problems are in **structure and hierarchy**, not in the components.

### 1.1 Findings

Severity: **S1** costs time or risks a wrong action in flight. **S2** is friction. **S3** is polish.

| #   | Finding                                                                                                                                                                                                                                                                                                           | Where                                                                                                                                                                  | Sev |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| A1  | **No home screen.** `/` redirects to the last workspace. Nothing shows the situation in 2 s: phase, AP state, checklist due, alerts and connection are spread over the strip and four workspaces.                                                                                                                 | [routes.tsx](../../apps/web/src/app/routes.tsx)                                                                                                                        | S1  |
| A2  | **A/THR armed and A/THR active look the same.** `buttonLit` returns `autothrust !== 'off'`. This is the classic A320 trap: armed (no speed control) mistaken for active.                                                                                                                                          | [fcu.ts](../../apps/web/src/features/flight-deck/models/fcu.ts) `buttonLit`                                                                                            | S1  |
| A3  | **The FCU scrolls on phones and tablet portrait.** The windows are `auto-fit, minmax(330px)` cards: one column below about 700 px, and a 2×2 grid at 1024 px. On a phone, ALT, V/S and the AP buttons are below the fold. On a tablet the layout loses the glareshield's left-to-right order (SPD HDG / ALT V/S). | [FcuPage.tsx](../../apps/web/src/features/flight-deck/components/FcuPage.tsx)                                                                                          | S1  |
| A4  | **The strip shows _regime_, not _phase_.** `AircraftIndicator` derives `classifyFlightRegime` (ground, taxi, climb …) from a single sample. The checklist page shows the procedural `FlightPhase` from the session. Two "phases" are on screen and they can disagree. The promised `COM1` readout is missing.     | [AircraftIndicator.tsx](../../apps/web/src/app/shell/AircraftIndicator.tsx), [ChecklistsPage.tsx](../../apps/web/src/features/checklist/components/ChecklistsPage.tsx) | S1  |
| A5  | **Flight Deck has 10 page keys.** At 360 px that is three rows of 48 px keys (about 170 px of chrome) before any control. STATUS is a diagnostics page that sits among the flight controls.                                                                                                                       | [pages.ts](../../apps/web/src/features/flight-deck/models/pages.ts)                                                                                                    | S1  |
| A6  | **No global alert channel.** Taxi alerts exist only on the map pages. A failed command is shown only next to its control. Stale data and a lost link show only as the strip pill. Nothing gives "recent alerts".                                                                                                  | shell, `CommandStatus`, `TaxiAlerts`                                                                                                                                   | S1  |
| A7  | **Selected and managed values are told apart only by the dot.** Selected digits use the neutral foreground, not cyan, and the managed state adds a magenta dot plus a small "MANAGED" caption. The aircraft's actual value (`IAS 251`) is a small caption, easily confused with the target.                       | [FcuWindow.tsx](../../apps/web/src/features/flight-deck/components/FcuWindow.tsx)                                                                                      | S2  |
| A8  | **Naming collision: "FD".** The Flight Deck workspace is labelled `FD`, which is also the Flight Director pushbutton on the FCU page. "ONL" is not an aviation term.                                                                                                                                              | [workspaces.ts](../../apps/web/src/shared/workspaces.ts)                                                                                                               | S2  |
| A9  | **Two tab implementations.** Navigation has its own tab row and a visible `h1`. The other workspaces use `PageTabs` and a screen-reader-only `h1`. Placement, size and behaviour differ.                                                                                                                          | [NavigationWorkspace.tsx](../../apps/web/src/features/navigation/components/NavigationWorkspace.tsx), `PageTabs`                                                       | S2  |
| A10 | **Developer content in the pilot UI.** Operations › MORE lists "modules to come, Phase 12". Pilots should never see roadmap cards.                                                                                                                                                                                | [OperationsWorkspace.tsx](../../apps/web/src/features/efb/components/OperationsWorkspace.tsx)                                                                          | S2  |
| A11 | **Taxi clearance needs the virtual keyboard.** On a tablet, the keyboard covers most of the map just when the pilot is reading the clearance back.                                                                                                                                                                | [TaxiPanel.tsx](../../apps/web/src/features/navigation/components/TaxiPanel.tsx)                                                                                       | S2  |
| A12 | **Map controls are small and in the top-right.** They are 48 px, and the top-right is the hardest corner to reach with a thumb on a held tablet. There are no one-tap zoom presets (gate, taxi, runway).                                                                                                          | [MapControls.tsx](../../apps/web/src/features/navigation/components/MapControls.tsx)                                                                                   | S2  |
| A13 | **The whole page scrolls.** `main` is `overflow: auto` with padding. Pages that don't size themselves to the viewport scroll as a whole, so headers and keys scroll away.                                                                                                                                         | [AppShell.tsx](../../apps/web/src/app/shell/AppShell.tsx)                                                                                                              | S2  |
| A14 | **Touch targets meet 44 px but miss the preferred 56 px.** `touchTarget.standard` is 48 px (page keys, map buttons, menu rows). Flight controls are 64 px, which is good, but AP1/A/THR have the same weight as EXPED.                                                                                            | [sizing.ts](../../packages/ui/src/theme/sizing.ts)                                                                                                                     | S2  |
| A15 | **B612 is specified but not loaded.** Readouts fall back to Fluent's monospace font (Consolas/Courier). The doc says `B612 Mono`.                                                                                                                                                                                 | [09-design-system](09-design-system.md) §12.2 vs `packages/ui`                                                                                                         | S3  |
| A16 | **Density, cockpit (+25 %) and large-text modes are documented but not built.**                                                                                                                                                                                                                                   | [09-design-system](09-design-system.md) §12.3                                                                                                                          | S3  |
| A17 | **The theme switcher takes strip space for a rare action.** Only DAY/NIGHT changes in flight. Presets belong in Settings.                                                                                                                                                                                         | [StatusStrip.tsx](../../apps/web/src/app/shell/StatusStrip.tsx)                                                                                                        | S3  |

### 1.2 What to keep

- **Read-back lifecycle** (`pending → confirmed | failed`) and the rule that a pending command never hides the real state (`AnnunciatorButton.lit`).
- **One task per page**, and **pages render and never redirect** (the lesson in `FlightDeckWorkspace`).
- **Generated, contrast-checked themes.** The aviation token meanings are fixed.
- **The checklist's big CHECK key**, the next-item highlight and the "Sensed" tag.
- **Taxi alerts:** worded, assertive for warnings and polite for cautions, with distances kept outside the live region.
- **Guarded actions** for irreversible commands.

---

## 2. Human-factors rules

These rules decide every layout argument that follows.

1. **Spatial stability beats adaptivity.** A control never moves because the phase changed. The phase changes _suggestions_, which live in a fixed "NEXT" zone, and the dashboard's widget _content_. Control pages keep their layout. Muscle memory is the cheapest workload reduction there is.
2. **Suggest, never navigate.** This is already principle 3 in [06](06-information-architecture.md). A page change the pilot didn't ask for is an automation surprise.
3. **Airbus colour habits win over generic semantics.** The brief says "blue = managed/armed". On the A320, **magenta = managed target**, **cyan = selected target and armed mode**, and **green = active/engaged**. A320 pilots read those colours automatically, and a different mapping causes negative transfer. We keep the Airbus convention (§6.1).
4. **One glance, one meaning.** Each screen has one dominant element (the FCU windows, the checklist line, the map). Everything else is visually quieter.
5. **Thumb zones.** On a hand-held tablet, primary actions sit in the bottom third and at the edges. On a mounted touchscreen or desktop they can sit anywhere, but stay big.
6. **Never only colour.** Every state pairs colour with a glyph, a word or a shape (✓ ⟳ ✕ ⚠, `ARMED`, `STALE`).
7. **No scrolling for flight controls.** FCU, radios and AP pushbuttons fit the viewport at every size class (§7). Long content (F-PLN, METARs, checklist lists) scrolls inside its own region.
8. **Destructive or irreversible actions are guarded.** Every other action is one touch.

---

## 3. Information architecture

### 3.1 Sections

The four workspaces become **six sections**. Each answers one pilot question, and each has **at most 6 pages**, so its page keys fit on one row at 360 px.

| Section      | Key  | Pilot question                                | Pages (key labels)                          |
| ------------ | ---- | --------------------------------------------- | ------------------------------------------- |
| **Home**     | HOME | _"What is happening, and what do I do next?"_ | Dashboard (single page)                     |
| **Flight**   | FLT  | _"What is the aircraft doing, and where?"_    | FCU · EFIS · RADIO · F-PLN · VNAV · MAP     |
| **Aircraft** | ACFT | _"What do I need to switch?"_                 | OVHD · ENG · F/CTL · LIGHTS · CABIN · FUEL¹ |
| **Airport**  | APT  | _"How do I get to the runway or gate?"_       | TAXI · INFO · CHARTS² · SERVICES            |
| **Ops**      | OPS  | _"Am I prepared and legal?"_                  | CHECKLIST · PERF · W&B · WX · BRIEF²        |
| **Online**   | NET  | _"Who am I talking to?"_                      | PILOT · ATC · ATIS · TRAFFIC · ASSIST       |
| Settings     | ⚙    | (rare: in the strip, not in the bar)          | Preferences · Connections · Diagnostics     |

¹ FUEL splits out of OVHD once the overhead page passes about 6 panels. Until then, OVHD keeps it.
² CHARTS and BRIEF appear only when their phase is delivered. **No placeholder pages** (fixes A10).

### 3.2 Moves from today's structure

| Today                                         | New home                                                 | Why                                                                            |
| --------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------ |
| Flight Deck › FCU, EFIS, RADIO                | Flight › FCU, EFIS, RADIO                                | Things the pilot sets _while flying_ sit with the navigation that drives them  |
| Navigation › MAP, F-PLN, VNAV                 | Flight › MAP, F-PLN, VNAV                                | Same reason: FCU ↔ F-PLN ↔ VNAV is the in-flight loop, one key apart           |
| Navigation › TAXI                             | Airport › TAXI                                           | Ground ops get their own section                                               |
| (airport panel inside TAXI)                   | Airport › INFO                                           | Runways, frequencies, ATIS and METAR of the selected airport, without the map  |
| Flight Deck › GROUND (brakes, doors)          | Parking brake → ACFT › F/CTL; doors → Airport › SERVICES | The parking brake is on the pedestal; doors and the jetway are ground services |
| Flight Deck › OVHD, ENG, F/CTL, LIGHTS, CABIN | Aircraft › same                                          | The "switch" section                                                           |
| Flight Deck › STATUS                          | Settings › Diagnostics                                   | It is link diagnostics, not a flight control (A5)                              |
| Operations › MORE                             | removed                                                  | A10                                                                            |
| Theme presets (strip)                         | Settings › Preferences; strip keeps DAY/NIGHT            | A17                                                                            |

### 3.3 Sitemap

```
/                         Home (dashboard). Always the landing page: no "last workspace" redirect
/flight/fcu | efis | radio | plan | vnav | map
/aircraft/overhead | engines | controls | lighting | cabin | fuel
/airport/taxi | info/:icao? | charts | services
/ops/checklists/:id? | performance/takeoff|landing | weight-balance | weather | briefing
/online/pilot | controllers | atis | traffic | atc-assistant
/settings/preferences | connections | diagnostics
```

Old URLs (`/flight-deck/*`, `/navigation/*`, `/operations/*`) get a permanent rendered redirect table (§10.6), so bookmarks and the e2e suite keep working during migration.

Why Home becomes the landing page instead of the last workspace: after a reload in flight, the pilot needs the situation first. The dashboard has one-touch shortcuts to the page they were on (the "RESUME" key, §8.1), so restoring the last page still costs only one touch.

---

## 4. Navigation architecture

### 4.1 Three fixed regions

```
┌──────────────────────────────────────────────────────────────────────────┐
│ STATUS STRIP  (always visible, 56 px)                                     │
├──────┬───────────────────────────────────────────────────────────────────┤
│      │ PAGE KEYS (one row, 56 px)                                         │
│ SEC- ├───────────────────────────────────────────────────────────────────┤
│ TION │                                                                    │
│ RAIL │ PAGE CONTENT (fills the viewport; only inner regions scroll)       │
│ 80px │                                                                    │
│      │                                          ┌──────────────────────┐ │
│      │                                          │ ALERT STACK (overlay)│ │
└──────┴──────────────────────────────────────────┴──────────────────────┴─┘
```

- **Section rail (tablet landscape and up) / section bar (phones and portrait).** Six keys. Icon plus a short label, 80 × 72 px on the rail. On the bar, each key is (viewport ÷ 6) wide and 64 px high, which is 60 px per key at 360 px, above the 56 px preferred size. The active section has a cyan edge bar plus a filled background (two cues). A badge dot appears on a section when it holds something due (for example OPS when a checklist is due), drawn as a shape, not only a colour.
- **Page keys.** One row, MCDU-style, 56 px high, monospace labels. The active key has a cyan underline plus a raised fill. There is never a second row: the six-page limit guarantees it. At ≤ 360 px, keys shrink to their label width with a 12 px minimum gap. If a future section exceeds six pages, it must be split; we do not wrap.
- **Status strip.** See §8.1.1. Tapping a strip element goes to its page (connection → Diagnostics, phase → Home, checklist due → that checklist, COM1 → RADIO).

### 4.2 Navigation rules

- **Every page in the app is ≤ 2 touches from anywhere:** section, then page. The **frequent set is 1 touch**: FCU, CHECKLIST, MAP/TAXI and RADIO are on the dashboard shortcut keys and on the strip.
- **Each section remembers its last page.** Tapping FLT returns to the page you left, for example VNAV. Tapping the active section key again goes to the section's default page. This is the "home key" convention pilots know from the MCDU.
- **Keyboard:** `Alt+1…6` for the sections, `Alt+←/→` for pages within a section, `Alt+0` for Home, and `Alt+C` to check the next checklist line. Shortcuts are ignored while focus is in a text field.
- **Back button:** the browser history works normally. We never `replace` a pilot-initiated navigation.

### 4.3 Second screens and ultrawide

At ≥ 1920 px (and at ≥ 1440 px landscape on request), the content area can hold a **secondary pane** (`Split`, §7). The pilot pins a page there (for example CHECKLIST beside MAP, or FCU beside F-PLN), and the pin is stored in Zustand `layout-store`. The primary pane keeps all the navigation behaviour above.

---

## 5. Phase-of-flight model

### 5.1 Operational phases

The server-tracked `FlightPhase` (10 values, [flight-phase.ts](../../packages/domain/src/aircraft/flight-phase.ts)) stays the single source of truth. The UI derives an **operational phase** from it plus cockpit read-back. This is a pure function, so it is unit-testable.

| Operational phase | From `FlightPhase`  | Extra signal (cockpit read-back)                                                        |
| ----------------- | ------------------- | --------------------------------------------------------------------------------------- |
| COLD & DARK       | `preflight`         | batteries off, no external power, APU off                                               |
| TURNAROUND        | `preflight`         | electrical power on (BAT, EXT PWR or APU), engines off                                  |
| PUSHBACK          | `taxiOut`           | pushback state active³, or ground speed > 0 with parking brake off and engines starting |
| TAXI              | `taxiOut`, `taxiIn` | (label: TAXI OUT / TAXI IN)                                                             |
| TAKEOFF           | `takeoff`           |                                                                                         |
| CLIMB             | `climb`             |                                                                                         |
| CRUISE            | `cruise`            |                                                                                         |
| DESCENT           | `descent`           |                                                                                         |
| APPROACH          | `approach`          |                                                                                         |
| LANDING           | `landing`           |                                                                                         |
| PARKING           | `parked`            | becomes TURNAROUND when a new flight starts                                             |

³ A data gap: the pushback state is not in the DTOs today. Add it to the A32NX profile (SimConnect `PUSHBACK STATE`). Until then, PUSHBACK is inferred from "engines starting while the aircraft moves with the parking brake off".

If the signal is missing (no cockpit capability, or a generic aircraft), the UI shows the plain `FlightPhase` label. It never guesses.

### 5.2 What each phase drives

This is one data table in code (`phase-profile.ts`, §10.3), not logic scattered around the components.

| Phase       | Dashboard hero widget         | NEXT actions (examples)                           | 4 shortcut keys                   | Checklist highlighted      |
| ----------- | ----------------------------- | ------------------------------------------------- | --------------------------------- | -------------------------- |
| COLD & DARK | Power state (BAT/EXT/APU)     | Batteries ON · EXT PWR · Load SimBrief OFP        | OVHD · BRIEF · W&B · SERVICES     | COCKPIT PREP               |
| TURNAROUND  | Loadsheet + fuel summary      | Send loadsheet · Compute T/O PERF · Doors         | W&B · PERF · SERVICES · CHECKLIST | BEFORE START               |
| PUSHBACK    | Engine start state            | ENG MODE IGN/START · ENG 1/2 MASTER · Beacon      | SERVICES · ENG · OVHD · CHECKLIST | BEFORE START → AFTER START |
| TAXI        | Taxi route + next hold short  | Enter clearance · Flaps T/O · Brake check         | TAXI · LIGHTS · F/CTL · CHECKLIST | AFTER START / TAXI         |
| TAKEOFF     | V-speeds + FLEX (from PERF)   | — (no suggestions: sterile phase)                 | F/CTL · FCU · LIGHTS · CHECKLIST  | BEFORE TAKEOFF             |
| CLIMB       | Autoflight state + next ALT   | Set ALT · Lights at FL100                         | FCU · MAP · F-PLN · RADIO         | AFTER TAKEOFF / CLIMB      |
| CRUISE      | Progress: ETA, distance, fuel | Prepare arrival · Landing PERF · Destination ATIS | FCU · F-PLN · WX · ATIS           | (none due)                 |
| DESCENT     | VNAV: TOD and deviation       | Descend · Brief approach                          | FCU · VNAV · F-PLN · RADIO        | APPROACH                   |
| APPROACH    | Autoflight + LOC/APPR state   | APPR · Landing gear · Flaps                       | FCU · F/CTL · LIGHTS · CHECKLIST  | LANDING                    |
| LANDING     | Autobrake + landing distance  | — (sterile phase)                                 | F/CTL · FCU · TAXI · CHECKLIST    | LANDING                    |
| PARKING     | Block time and fuel used      | Doors · Engines off · New flight                  | SERVICES · CHECKLIST · OVHD · W&B | PARKING / SECURING         |

**Status strip quick keys.** The strip's four quick keys follow the phase too (`quickKeys` in `phase-profile.ts`): the pages the phase's flows work on, one tap from any page, for example F/CTL · FCU · LIGHTS · EFIS at takeoff. They never repeat the checklist and COM1 keys, which the strip already has. Before the phase is known they are FCU · MAP · EFIS · TAXI. TAXI is a key from PUSHBACK on, not only from TAXI OUT: ATC often gives the taxi clearance during the push, before the phase changes. A click count of a full flight found that most page changes went to a page that was neither a quick key nor a shortcut of its phase, F/CTL above all.

**Sterile phases (TAKEOFF, LANDING):** the dashboard drops its NEXT list and its secondary widgets. It keeps only the state, the checklist line and the alerts. Fewer things on screen during the highest-workload seconds.

Suggestions are **checked against state**. A NEXT action whose state is already reached (for example the beacon is on) disappears. This uses the same read-back data as the checklist sensing (ADR-0015).

---

## 6. Design system specification

This extends [09-design-system](09-design-system.md). All values go through `packages/ui/src/theme` (ADR-0009). The hex values below are **inputs to the theme builder**, which still enforces contrast.

### 6.1 Colour semantics (unchanged meanings, clarified usage)

| Token        | Meaning (Airbus convention)                | Used for                                                                       | Never for                       |
| ------------ | ------------------------------------------ | ------------------------------------------------------------------------------ | ------------------------------- |
| `avNormal`   | Green: **active / engaged / confirmed**    | AP1 lit bar, A/THR _active_, checklist done, link OK                           | Decoration, brand               |
| `avSelected` | Cyan: **selected target / armed mode**     | Selected FCU digits, A/THR _armed_, LOC/APPR armed, focus ring, active nav key | "Managed"                       |
| `avManaged`  | Magenta: **managed target / active route** | Managed dot, F-PLN active leg, taxi route                                      | Selection, focus                |
| `avCaution`  | Amber: **caution / stale / not confirmed** | Failed read-back, STALE, off-route taxi, limits exceeded                       | Highlights, "new"               |
| `avWarning`  | Red: **failure / immediate action**        | Link lost, hold-short crossing, fire, runway incursion                         | Delete buttons, errors in forms |
| `avNeutral`  | Grey: **inactive / label**                 | Unlit, off, unavailable                                                        |                                 |
| `avAdvisory` | Violet: **computed / advisory**            | VNAV profile, performance results ("sim only")                                 | Real aircraft state             |
| `avTaxiway`  | Yellow: **taxiway signs and centrelines**  | Map only (ICAO Annex 14)                                                       | Cautions (use amber)            |

The brief asked for "blue = managed/armed". We split it: cyan = armed and selected, magenta = managed. This matches the A32NX PFD/FMA the pilot is reading at the same time. See §2 rule 3.

**Colour-blind support:**

- Red/green states always differ in shape too: ✓ vs ✕, a filled bar vs an outline, `ON` vs `FAULT`.
- Cyan vs magenta always differ in shape too: digits vs dashes plus a dot.
- A **"CVD-safe" preset** (High contrast already exists) shifts `avNormal` toward teal and `avWarning` toward vermilion. Its distinctness is tested with a deuteranopia simulation in `theme.test.ts`.

### 6.2 Surfaces (dark is primary)

Dark is the default theme. **No pure black and no pure white:**

| Role                | Dark (default) | Night (red-shifted) | Notes                                        |
| ------------------- | -------------- | ------------------- | -------------------------------------------- |
| `surface-0` app bg  | `#12161A`      | `#0C0807`           | Never `#000`: avoids OLED smear and halation |
| `surface-1` panel   | `#191E23`      | `#130E0C`           |                                              |
| `surface-2` control | `#222930`      | `#1C1512`           | Buttons and key caps                         |
| `surface-3` raised  | `#2C343C`      | `#261C18`           | Active key, pressed                          |
| `fg-primary`        | `#E2E7EB`      | `#D9B8A6`           | Capped below white to cut glare              |
| `fg-secondary`      | `#A9B3BC`      | `#A88C7D`           | Labels                                       |
| `stroke`            | `#36404A`      | `#3A2B24`           |                                              |

Fluent's neutral overrides in `definitions.ts` already support this. It is a preset change, not new machinery.

**Night:** a strip toggle (DAY ⇄ NIGHT, one touch) sets the theme and, with `Screen Wake Lock` on, recommends the lowest device brightness. Night also turns map tiles to the dark style and dims raster imagery by 40 %.

### 6.3 Typography

Self-host **B612** and **B612 Mono** (OFL, Airbus-commissioned, designed for cockpit legibility) with `@fontsource/b612` and `@fontsource/b612-mono`. Fixes A15. Use `font-display: swap`, so there is no network font request in the cockpit.

| Token           | Size / line           | Weight | Font                       | Use                                             |
| --------------- | --------------------- | ------ | -------------------------- | ----------------------------------------------- |
| `readout-hero`  | 56 / 60               | 700    | B612 Mono                  | FCU windows (tablet+), dashboard primary values |
| `readout-xl`    | 40 / 44               | 700    | B612 Mono                  | FCU on phones, checklist focus line             |
| `readout-l`     | 28 / 32               | 700    | B612 Mono                  | Secondary readouts (GS, IAS, ETA)               |
| `label-key`     | 16 / 20 caps, +0.06em | 700    | B612                       | Pushbutton legends (AP1, LOC), page keys        |
| `label-caption` | 13 / 16 caps, +0.06em | 700    | B612                       | Field labels above values (SPD, HDG)            |
| `body`          | 16 / 24               | 400    | Segoe UI Variable / system | Briefings, METAR decode, sentences              |

- All numbers are tabular (`font-variant-numeric: tabular-nums`).
- **Minimum 13 px anywhere.** Anything a pilot reads in flight is ≥ 16 px.
- **Large text mode** (Settings › Preferences): it scales the root type ramp by 1.25, and also sets the `cockpit` density (below), so the targets grow with the text and layouts don't overflow.

### 6.4 Spacing and touch

- 4 px grid. The tokens are `s1 = 4`, `s2 = 8`, `s3 = 12`, `s4 = 16`, `s5 = 24`, `s6 = 32`, `s7 = 48`.
- **Gutter:** 16 px on phones, 24 px on tablets, 32 px on desktop.

New `touchTarget` values (replace [sizing.ts](../../packages/ui/src/theme/sizing.ts)):

| Token      | Today | New                                       | Applies to                                                         |
| ---------- | ----- | ----------------------------------------- | ------------------------------------------------------------------ |
| `minimum`  | —     | **44 px**                                 | Absolute floor: menu rows, inline links in text only               |
| `standard` | 48 px | **56 px**                                 | Page keys, map buttons, form fields, list rows                     |
| `control`  | 64 px | **64 px**                                 | Every flight-deck control (steppers, switches, radio keys)         |
| `critical` | —     | **72 px**                                 | AP1, AP2, A/THR, APPR, LOC, the checklist CHECK key, guard confirm |
| `gap`      | 8 px  | **8 px** (12 px between critical targets) | Space between adjacent targets                                     |

**Density modes:** `comfortable` (the default) uses the values above. `compact` (desktop, mouse) uses standard 48 and control 56; critical stays at 64 minimum. `cockpit` (mounted touchscreens) is ×1.25. The mode is a `data-density` attribute on the root, read by CSS variables, so components need no props.

### 6.5 Shape, elevation and motion

- **Radii:** 6 px for keys and buttons, 10 px for panels, and none for map overlays at the screen edges.
- **Elevation is by surface step, not shadow** (shadows disappear on dark themes). Only overlays (alert stack, sheets, dialogs) get a shadow and a 1 px stroke.
- **Pressed state:** an instant `surface-3` fill plus a 2 px inset. There are no ripples. **Haptics:** `navigator.vibrate(10)` on a confirmed press where it is supported. Off by default; a preference.
- **Motion:** 120 ms maximum, nothing on values, and the `pending` pulse is the only looping animation. `prefers-reduced-motion` is respected.

### 6.6 State vocabulary for every control

| State       | Visual                                                                            | Text / ARIA                                         |
| ----------- | --------------------------------------------------------------------------------- | --------------------------------------------------- |
| Off         | `surface-2`, neutral legend, no bar                                               | `aria-pressed=false`                                |
| Armed       | Cyan bar outline + `ARMED` micro-legend                                           | "armed"                                             |
| On / active | Green filled bar                                                                  | `aria-pressed=true`, "engaged"                      |
| Pending     | Cyan outline pulse + ⟳                                                            | `aria-busy=true`                                    |
| Failed      | Amber border + ✕ + "NOT CONFIRMED" for 5 s, then the strip's alert stack keeps it | "command not confirmed"                             |
| Fault       | Amber `FAULT` legend                                                              | "fault"                                             |
| Unavailable | Hidden (capability gating) or `—` with a reason on Diagnostics                    | never "disabled but visible" for missing capability |
| Stale data  | Value replaced by amber `---` + `STALE` caption                                   | "stale"                                             |

---

## 7. Responsive layout strategy

Mobile first. **Container queries** handle components (an FCU window adapts to its column, not to the viewport). **Media queries** handle only the shell.

| Class | Width     | Shell                                      | Content grid                           | Notes                                                 |
| ----- | --------- | ------------------------------------------ | -------------------------------------- | ----------------------------------------------------- |
| `xs`  | 360–599   | Strip (1 row) · page keys · **bottom row** | 1 column                               | Portrait: section keys at the bottom; landscape: rail |
| `sm`  | 600–767   | Same                                       | 1–2 columns                            | Large phones landscape, small tablets                 |
| `md`  | 768–1023  | Strip · **left rail** · page keys          | 2 columns (8-col grid)                 | iPad portrait                                         |
| `lg`  | 1024–1279 | Strip · **left rail** · page keys          | 12-col grid                            | iPad landscape, Surface                               |
| `xl`  | 1280–1919 | Same                                       | 12-col; Home gets 3 columns            | Desktop, laptop                                       |
| `xxl` | ≥ 1920    | Same + optional **secondary pane** (Split) | Primary 8 col + pane 4 col, or 3 panes | Ultrawide, second monitor                             |

**Rules:**

- **The shell is a fixed-height grid** (`100dvh`). `main` never scrolls; each page declares its scroll regions (fixes A13). The `dvh` unit avoids the iOS address-bar jump.
- **No horizontal scroll at any width.** Every grid uses `minmax(0, 1fr)`, and `e2e/mobile-layout.spec.ts` checks every route at 360 × 740 and 800 × 375: nothing crosses `main`'s edge outside a deliberate sideways scroller.
- **Section rail, bottom row in phone portrait:** the section keys are a left rail (56 px wide on screens under 768 px wide or 500 px tall, 80 px above), except in phone portrait (under 600 px wide and at least 500 px tall), where they are a bottom row of equal 48 px keys above the instrument bar, in the thumb's reach, and the page gets the full width. A landscape phone keeps the rail: a bottom row took its height. The strip's menu key hides the rail or the row; the choice persists (`navHidden`).
- **Strip:** the link, phase, alerts, Night, full screen and Settings never leave the screen; the middle group (quick keys, COM, VATSIM, checklist, clock) scrolls sideways. Below 600 px the strip is one row: the middle group and the full-screen key are hidden (a second row cost a tenth of a phone's height), their pages a key away in the bottom row.
- **Short screens (< 500 px tall):** page-key icons, map keys and readouts shrink; the taxi page puts its panel beside the map.
- **Safe areas:** `env(safe-area-inset-*)` padding on the bar and the strip for iPads and notched phones.
- **Wake lock:** the Screen Wake Lock API, on while the link is up. This is a preference, on by default. A tablet that sleeps during approach is a real workload problem.

---

## 8. Wireframes and mockup descriptions

The wireframes are ASCII, like [08](08-wireframes.md). `[KEY]` is a touch key. Sizes are CSS px at `comfortable` density.

### 8.1 Dashboard (Home)

#### 8.1.1 Status strip (every screen)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ ● LINK  │ A32NX │ ▌CLIMB▐ │ ⚠ 2 │ COM1 121.800 │ ☑ AFTER T/O 3/6 │ 14:32Z │ ☾ │ ⚙ │
└──────────────────────────────────────────────────────────────────────────────────────┘
```

- **Height** is 56 px. The background is `surface-1` with a bottom stroke.
- **LINK pill:**
  - green ● LINK when everything is fresh;
  - amber ◐ DEGRADED when SimBridge or SimConnect is partial, or the data is stale for more than 2 s;
  - red ✕ NO SIM.
  - Tapping it opens Settings › Diagnostics.
- **Phase chip:** the operational phase (§5) in `label-key`, on a cyan-outlined chip. It is the only phase on screen (fixes A4). Tapping it opens Home.
- **Alert counter:** ⚠ n, amber if any caution, red if any warning, hidden at 0. Tapping it opens the alert stack.
- **COM1 active:** tapping it opens Flight › RADIO.
- **Checklist chip:** the due checklist with its progress. Tapping it opens that checklist. It pulses once (not looping) when a new checklist becomes due.
- At `xs`, the strip keeps LINK, phase, alerts and the checklist chip. COM1 and UTC move to the dashboard.

#### 8.1.2 Tablet landscape (1024–1279)

```
┌───────────────────────────────────────────────────────────────────────────────────┐
│ STATUS STRIP                                                                      │
├──────┬────────────────────────────────────────────────────────────────────────────┤
│ HOME │ ┌─ AIRCRAFT STATE ──────────────────────────────┐ ┌─ CHECKLIST ───────────┐ │
│▐████▌│ │  IAS      ALT          V/S       HDG    GS    │ │ AFTER TAKEOFF   3 / 6 │ │
│ FLT  │ │  251    12 400 ▲      +1800     274    318    │ │ ▓▓▓▓▓▓▓▓░░░░░░  50 %  │ │
│      │ │  ─────────────────────────────────────────────│ │ ▶ BARO REF ..... SET  │ │
│ ACFT │ │  AP1 ▬   A/THR ▬ ACTIVE   FD ▬   LOC –  APPR – │ │ ┌───────────────────┐ │ │
│      │ │  SPD ● managed   HDG 274   ALT 12 400 → FL230 │ │ │  CHECK  BARO REF  │ │ │ 72px
│ APT  │ └───────────────────────────────────────────────┘ │ └───────────────────┘ │ │
│      │ ┌─ FLIGHT PROGRESS ─────────────────────────────┐ │ prev: BEFORE T/O ✓    │ │
│ OPS  │ │ LFPG ━━━━━━━●──────────────────────── EGLL    │ │ next: APPROACH        │ │
│      │ │ T/O 14:08Z  │ 186 NM to go │ ETA 15:02Z │ FOB 7.9 t ◀ PLAN 7.6 t       │ │
│ NET  │ │ COLD·TURN·PUSH·TAXI·T/O·[CLIMB]·CRZ·DES·APP·LDG·PARK                   │ │
│      │ └───────────────────────────────────────────────┘ └───────────────────────┘ │
│      │ ┌─ NEXT ────────────────────────┐ ┌─ ALERTS ─────────────────────────────┐ │
│      │ │ ▸ Set ALT FL230 when cleared  │ │ ⚠ 14:21Z  A/THR command not confirmed │ │
│      │ │ ▸ Lights off at FL100         │ │ ⓘ 14:09Z  Taxi route complete         │ │
│      │ └───────────────────────────────┘ └──────────────────────────────────────┘ │
│      │ [  FCU  ]  [  MAP  ]  [ F-PLN ]  [ RADIO ]   ← phase shortcuts, 72px high  │
└──────┴────────────────────────────────────────────────────────────────────────────┘
```

**Mockup description (implementation detail):**

- **Grid:** 12 columns, 24 px gutter.
  - Aircraft state spans 8 columns; the checklist card spans 4 columns and two rows.
  - Flight progress spans 8 columns.
  - NEXT spans 4 columns and ALERTS spans 4; with the checklist card's column, that row is 4 / 4 / 4.
  - The shortcut row spans all 12 columns and sits at the bottom of the viewport (thumb zone).
- **Aircraft state card** (`surface-1`, 10 px radius, 16 px padding):
  - Five readouts in `readout-l` (28 px), each with a `label-caption` above.
  - The ALT trend arrow ▲/▼ appears when |V/S| > 300 fpm.
  - Below a divider is the **autoflight summary row**: AP1, AP2, A/THR and FD as mini annunciators (24 px bar plus legend) with their state word. `A/THR ACTIVE` is green and `A/THR ARMED` is cyan (fixes A2). Then the SPD/HDG/ALT targets: cyan digits for selected, a magenta ● and "managed" for managed.
  - Stale data (no sample for more than 2 s): every value goes to amber `---` and the card header shows `STALE`.
  - The whole card is a link to Flight › FCU.
- **Checklist card:**
  - The title and the `n / m` count, plus a segmented progress bar with one segment per item: green done, grey pending, hatched skipped.
  - Then the next pending line, followed by the **CHECK key** (72 px, full card width, primary fill). It checks the next line without leaving the dashboard, so it is the 1-touch checklist.
  - Below are the previous checklist (with ✓ if complete) and the next one.
  - The title links to the full checklist.
- **Flight progress:**
  - A route bar from origin to destination with an ownship marker at the distance flown. The data comes from the flight plan; without a plan, the bar is replaced by "No flight plan · [LOAD SIMBRIEF]".
  - Below it: the takeoff time, the distance to go, the ETA, and FOB vs planned (amber if FOB is below planned at that point by more than 5 %).
  - The **phase timeline** shows all 11 phases as small caps, with the current one boxed, so it is visible at a glance where the flight stands.
- **NEXT:** up to 3 actions from `phase-profile` (§5.2), hidden in sterile phases. Each row is a 56 px link to the page that does it, never the action itself. A dashboard tap must not change the aircraft, except for CHECK, which only changes the checklist.
- **ALERTS:** the 3 most recent entries from the global alert store (§10.4), newest first, each with a UTC time, a severity glyph and text. Tapping one opens its source. "All alerts" is in the alert stack.
- **Shortcut row:** 4 keys from the phase profile, plus a fifth key **RESUME ‹page›** (the last non-Home page) when it differs from the four. The keys don't reorder when the phase changes within the same flight half: they _swap content_ with a 120 ms crossfade, not position. The key positions are fixed.

#### 8.1.3 Phone (360 × 740, portrait)

```
┌──────────────────────────────────┐
│ ● ▌CLIMB▐  ⚠2      ☑ AFTER T/O  │ strip 56
├──────────────────────────────────┤
│ IAS 251   ALT 12 400▲  V/S +1800 │ readout-l
│ AP1▬  A/THR▬ACTIVE  FD▬          │
│ SPD ●   HDG 274   ALT → FL230    │
├──────────────────────────────────┤
│ AFTER TAKEOFF  3/6  ▓▓▓▓▓░░░░░   │
│ ▶ BARO REF ............ SET      │
│ ┌──────────────────────────────┐ │
│ │       CHECK  BARO REF        │ │ 72
│ └──────────────────────────────┘ │
├──────────────────────────────────┤
│ LFPG ━━━━●───────── EGLL  186 NM │
│ ⚠ A/THR command not confirmed   │
├──────────────────────────────────┤
│ [ FCU ][ MAP ][F-PLN][RADIO]     │ 64
├──────────────────────────────────┤
│ HOME  FLT  ACFT  APT  OPS  NET   │ bar 64
└──────────────────────────────────┘
```

This is one column with no scroll at 740 px. At smaller heights, only the progress and alert blocks scroll, inside their region. NEXT is dropped at `xs`; the shortcut keys cover it.

#### 8.1.4 Ultrawide (≥ 1920)

```
┌──────┬──────────────────────────────┬───────────────────────────────┬─────────────────────┐
│ rail │ AIRCRAFT STATE + AUTOFLIGHT  │  MAP (live mini moving map /  │ CHECKLIST (full     │
│      │ FLIGHT PROGRESS + TIMELINE   │  taxi map on ground)          │ list, CHECK key)    │
│      │ NEXT        │ ALERTS         │                               │ RADIOS (COM1/COM2)  │
│      │ [FCU][F-PLN][VNAV][RADIO]    │                               │                     │
└──────┴──────────────────────────────┴───────────────────────────────┴─────────────────────┘
```

The middle map is the same `MapView` as Flight › MAP, non-interactive except recenter. A tap opens the full page.

---

### 8.2 FCU (Flight › FCU)

Design goal: the pilot understands SPD, HDG/TRK, ALT, V/S-FPA, FD, A/THR, AP1/2, LOC and APPR **without reading anything**, because the layout is the A320 glareshield.

#### 8.2.1 Tablet landscape / desktop: the full glareshield

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ FLT:  [FCU] EFIS  RADIO  F-PLN  VNAV  MAP                                               │
├──────────────────────────────────────────────────────────────────────────────────────────┤
│ [ FD ▬ ]  [ LS   ]                                              ← EFIS-side, 64px      │
│ ┌─ SPD ──────────┐ ┌─ HDG ──────────┐ ┌─ ALT ──────────────┐ ┌─ V/S ──────────┐         │
│ │ SPD   MACH     │ │ HDG    TRK¹    │ │                     │ │ V/S    FPA¹    │         │
│ │   ---    ●     │ │   274          │ │    23 000      ●    │ │   +1800        │         │ readout-hero 56px
│ │  IAS 251       │ │  HDG 271       │ │  ALT 12 400 ▲       │ │  V/S +1750     │         │ actual, fg-secondary
│ ├────────────────┤ ├────────────────┤ ├─────────────────────┤ ├────────────────┤         │
│ │ [ −10 ][ +10 ] │ │ [ −10 ][ +10 ] │ │ [−1000][+1000]      │ │ [−500][ +500 ] │ 64px    │
│ │ [ −1  ][ +1  ] │ │ [ −1  ][ +1  ] │ │ [ −100][ +100]      │ │ [−100][ +100 ] │ 64px    │
│ │ [PUSH ][PULL ] │ │ [PUSH ][PULL ] │ │ [PUSH ][PULL ]      │ │ [PUSH][PULL ]  │ 64px    │
│ │ MNGD     SEL   │ │ MNGD     SEL   │ │ MNGD     OP         │ │ LVL OFF  SEL   │ hints   │
│ └────────────────┘ └────────────────┘ └─────────────────────┘ └────────────────┘         │
│   [SPD/MACH]           [HDG-V/S ⇄ TRK-FPA]¹                                   [ EXPED ]   │
│ ┌────────┐ ┌────────┐ ┌────────┐          ┌─────────┐ ┌──────────────┐ ┌────────┐         │
│ │  LOC   │ │  AP1 ▬ │ │  AP2   │          │  A/THR ▬│ │              │ │  APPR  │ 72px    │
│ │        │ │        │ │        │          │  ACTIVE │ │              │ │        │         │
│ └────────┘ └────────┘ └────────┘          └─────────┘ └──────────────┘ └────────┘         │
│  ⟳ ALT 23 000 sent…                         ← one command status line, fixed position  │
└──────────────────────────────────────────────────────────────────────────────────────────┘
 ¹ shown only when the profile exposes HDG/TRK and FPA (data gap today, see 8.2.4)
```

**Mockup description:**

- **Four columns,** left to right as on the glareshield: SPD, HDG, ALT, V/S. They form a single row from `lg` up (fixes A3). SPD, HDG and V/S are equal; ALT is 1.2× wider because it holds the longest number.
- **Window:**
  - A `surface-0` well, inset 1 px, 96 px high.
  - The value is in `readout-hero` (56 px):
    - **cyan digits for a selected target**;
    - **dashes `---` plus a 16 px magenta dot for a managed target**.
  - The mode legends above the value (SPD/MACH, HDG/TRK, V/S/FPA) light the active one in `fg-primary` and dim the other, as on the real LCD.
  - Below the value, in `readout-l` `fg-secondary`, is the **aircraft's actual value** ("IAS 251"), labelled, so it is never mistaken for the target (fixes A7).
- **Step keys:** coarse keys on the top row (±10, ±1000, ±500) and fine keys below, 64 px, monospace. **Long press auto-repeats** with acceleration: 400 ms delay, then a step every 120 ms, and coarse steps after 2 s. A quick series of taps accumulates on the pending target (the current `pendingTarget` logic).
- **Rotary gesture (`models/knob-turn.ts`, `hooks/use-knob-turn.ts`):**
  - A vertical drag on the window turns the knob, up clockwise, one detent per 12 px, with a haptic tick. One detent is the window's coarse step (±10 kt, ±0.05 M, ±10°, ±1000 ft, ±500 ft/min, ±0.5° FPA).
  - A fast drag (0.6 px/ms or more) counts four times its travel, like the knob's own acceleration: 5000 ft to FL350 is one flick instead of 30 taps.
  - The window shows **TURN +12000** while the finger moves, and **one command** goes when it lifts, so a long turn never floods the aircraft. A cancelled gesture sends nothing.
  - It is an _addition_; the keys remain for accessibility and precision.
  - Horizontal drags are ignored (`touch-action: pan-x`), so swipes don't turn knobs by accident.
- **PUSH / PULL** carry their **effect hint** under them (`MNGD` / `SEL`, and for ALT `MNGD` / `OP`), in `label-caption`. This answers "what does pull do here" without documentation.
- **Autoflight row:**
  - 72 px critical targets in glareshield order: LOC, AP1, AP2, A/THR, EXPED, APPR. The spacing between AP2 and A/THR reproduces the real gap, so position memory works.
  - The green bar means engaged.
  - **A/THR shows a second legend line:** `ACTIVE` with a green bar, or `ARMED` with a cyan outline bar (fixes A2).
  - EXPED is 64 px and visually lighter (secondary).
  - FD and LS sit at the top left, as on the EFIS side of the glareshield.
- **Attention getters:** MASTER WARN and MASTER CAUT sit under the FD · LS row, 64 px lighted pushbuttons whose lens reads MASTER over WARN (red) or CAUT (amber), lit as the FWS lights them and on ANN LT TEST (`masterLights` in the systems DTO, `A32NX_MASTER_WARNING` / `A32NX_MASTER_CAUTION`). A press sends `master.press`, which the A32NX profile holds as `PUSH_AUTOPILOT_MASTERAWARN_L` / `PUSH_AUTOPILOT_MASTERCAUT_L` for 500 ms: the light goes out and the warning is silenced. It is momentary, so the read-back only waits for the simulator to take it (a warning the FWS keeps can leave the light on). One pair is shown: the captain's and the first officer's are lit together.
- **Command status:** one fixed line at the bottom. It shows the last command's lifecycle (`⟳ ALT 23 000 sent…`, `✓ confirmed`, `✕ not confirmed: ALT still 22 000`). Per-window status is reduced to the window's border: pending is a cyan pulse, failed is amber. Nothing reflows.
- **Keyboard:**
  - Tab moves through the windows.
  - On a focused window, ↑/↓ is ±fine, PgUp/PgDn is ±coarse, Enter is PUSH and Shift+Enter is PULL.
  - `A` toggles AP1 only with a modifier (`Alt+A`), so a stray key never disconnects the autopilot.

#### 8.2.2 Phone / portrait: the selected-knob pattern

Four full columns don't fit in 360 px without scrolling. Instead of a scroll, the phone shows **all four windows as a compact strip** and **one large knob panel** for the window the pilot taps:

```
┌──────────────────────────────────┐
│ FLT: [FCU] EFIS RADIO F-PLN …    │
├──────────────────────────────────┤
│┌──────┐┌──────┐┌────────┐┌──────┐│
││SPD   ││HDG   ││ALT     ││V/S   ││ 72px compact windows,
││ --- ●││ 274  ││23000 ● ││+1800 ││ readout-l 28px
│└──────┘└▔▔▔▔▔▔┘└────────┘└──────┘│ selected = cyan top edge + raised
├──────────────────────────────────┤
│  HDG  274          actual 271    │ readout-xl 40px
│ [ −10 ] [ −1 ] [ +1 ] [ +10 ]    │ 64px
│ [   PUSH  MNGD  ] [ PULL  SEL  ] │ 64px
├──────────────────────────────────┤
│ [ FD▬ ][ LOC ][ AP1▬ ][ AP2 ]    │ 72px
│ [A/THR▬ ACTIVE][EXPED][ APPR ]   │ 72px
│ ⟳ HDG 274 sent…                  │
├──────────────────────────────────┤
│ HOME  FLT  ACFT  APT  OPS  NET   │
└──────────────────────────────────┘
```

- **The compact windows stay live.** All four values are always visible, and the knob panel is one tap away. The last knob used is remembered.
- At 360 px the content needs about 600 px including the bars, so it fits a 740 px phone with no scroll.

#### 8.2.3 Error prevention on the FCU

- **AP disconnect** stays one touch, as on the aircraft, which favours fast disconnection. **AP engage below 100 ft AGL on the ground** is rejected by the profile, with the reason shown.
- **The ALT window rejects values above 49 000** (already clamped). Hitting the clamp shows an amber "LIMIT" flash for 1 s, so the pilot knows the tap did nothing.
- **Pending and confirmed values are never merged.** While pending, the window shows the target with the pulse. On a failure it **reverts to the read-back** and shows amber, so the window always ends up showing the aircraft's truth.

#### 8.2.4 Data gaps to close (A32NX profile and DTO)

`AutoflightDto` lacks:

- the HDG/TRK and V/S/FPA mode (`fcu.trkFpa`);
- the ALT increment (100/1000);
- the FMA active and armed modes (lateral, vertical, A/THR mode).

The first two are needed for this design. FMA modes are a strong later win: a mini-FMA row on the dashboard is the best 2-second answer to "what is the aircraft doing". Each addition is a contract-suite change (ADR-0003).

---

### 8.3 Checklist (Ops › CHECKLIST)

#### 8.3.1 Standard view (tablet landscape)

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ OPS: [CHECKLIST] PERF  W&B  WX  BRIEF                                                │
├──────────────────────┬───────────────────────────────────────────────────────────────┤
│ FLIGHT  6 / 15 lists │  ‹ BEFORE TAKEOFF ✓      AFTER TAKEOFF / CLIMB       APPROACH ›│ 56
│ ▓▓▓▓▓▓░░░░░░░░  40%  │  CLIMB · due · 3 / 6        ▓▓▓▓▓▓▓▓▓░░░░░░░░░░  50 %       │
│──────────────────────│───────────────────────────────────────────────────────────────│
│ ✓ COCKPIT PREP       │  ✓ LDG GEAR ..................................... UP          │ 56 each
│ ✓ BEFORE START       │  ✓ FLAPS ....................................... RETRACTED   │
│ ✓ AFTER START        │  ✓ PACKS ....................................... ON          │
│ ✓ TAXI               │ ┃▶ BARO REF .................................... SET   SENSED│ next: cyan
│ ✓ BEFORE TAKEOFF     │    ANTI ICE ...................................  AS RQRD      │  bar + bold
│ ● AFTER T/O / CLIMB  │    LIGHTS ....................................... AS RQRD     │
│ ○ APPROACH           │                                                               │
│ ○ LANDING            │───────────────────────────────────────────────────────────────│
│ ○ AFTER LANDING      │ ┌──────────────────────────────────────────┐ ┌──────┐ ┌─────┐ │
│ ○ PARKING            │ │        CHECK   BARO REF … SET            │ │ SKIP │ │ ⛶   │ │ 72
│ ○ SECURING           │ └──────────────────────────────────────────┘ └──────┘ └─────┘ │
│ [ NEW FLIGHT… ]      │                                              RESET in ⋯ menu  │
└──────────────────────┴───────────────────────────────────────────────────────────────┘
```

- **Flight progress** is at the top of the index: lists done out of total, plus a bar. Each index row is 56 px, with ✓ done (green), ● due (cyan), ○ pending (grey) and ◐ partial. Shapes differ, not only colour.
- **Section header** is a 56 px row: **previous** (‹ with its completion mark), **current** (title, phase, `due`, n / m, a segmented bar and a percentage), and **next** (›). Previous and next are links, one touch each.
- **Items** keep the current row design: the whole row is the target, ≥ 56 px, challenge…response with dot leaders, done in green, skipped struck through and dimmed, and the `SENSED` tag on lines the aircraft will tick by itself. The **next line** gets a 4 px cyan left bar plus bold text, so the cue is shape plus weight plus colour. The list auto-scrolls the next line into the middle third (smooth only without reduced motion).
- **Footer (thumb zone):**
  - **CHECK** (72 px, flex 1, primary), **SKIP** (64 px) and **FOCUS ⛶** (64 px).
  - **RESET moves into a ⋯ menu** with a confirmation, so a destructive action is never adjacent to the primary key.
  - "New flight…" stays at the index bottom with its confirmation.
- When a checklist completes, the CHECK key becomes **`NEXT: APPROACH ›`** (same size and position). The pilot's thumb never needs to move.

#### 8.3.2 Focus mode (any size; the default on phones)

```
┌──────────────────────────────────┐
│ AFTER TAKEOFF / CLIMB    3/6  ✕  │ 56   ✕ = exit focus
│ ▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░░░         │ segmented, 1 per item
│                                  │
│  ✓ PACKS ........... ON          │ previous line, dim, 20px
│                                  │
│  BARO REF                        │ readout-xl 40px, fg-primary
│            SET                   │ readout-xl 40px, cyan
│  ⓘ sensed: the aircraft will    │
│    tick this when STD is set     │
│                                  │
│  next: ANTI ICE .... AS RQRD     │ dim, 20px
│                                  │
│ ┌──────────────────────────────┐ │
│ │            CHECK             │ │ 96px: the largest target in the app
│ └──────────────────────────────┘ │
│ [   SKIP   ]      [  ◀ BACK   ]  │ 64px; BACK un-checks the previous line
└──────────────────────────────────┘
```

- Focus mode **hides the section bar and the page keys.** The strip stays, so alerts are never hidden. Exit with ✕ or Esc.
- **Tap only; there are no swipe gestures** for check or uncheck. Swipes misfire on bumpy hands and while scrolling.
- **Keyboard:** Space or Enter checks, `S` skips, Backspace goes back. `Alt+C` checks from anywhere in the app.
- **Night:** the challenge is `fg-primary` and the response is cyan. No white surfaces. The CHECK key in night is `surface-3` with a cyan border, not a bright fill.
- On completion the screen shows **"AFTER TAKEOFF / CLIMB — COMPLETE ✓"** for 1.5 s, then the next checklist's title with `[START APPROACH]`. It does not start the next checklist on its own.

---

### 8.4 Airport map (Airport › TAXI)

#### 8.4.1 Tablet landscape

```
┌──────────────────────────────────────────────────────────────────────────────────────┐
│ APT: [TAXI] INFO  CHARTS  SERVICES                                     LFPG ▾        │
├────────────────────────────┬─────────────────────────────────────────────────────────┤
│ CLEARANCE                  │                                          ┌──────────┐   │
│ ┌────────────────────────┐ │  ⚠ HOLD SHORT 26R   180 m               │ GS  14 kt│   │ readout-l
│ │ A ▸ A3 ▸ B ▸ HS 26R    │ │  ─────────────────────────────────────  │ HDG 087  │   │
│ └────────────────────────┘ │      ═══════ 26R ═══════ (white, red    └──────────┘   │
│ [EDIT] [CLEAR]             │         ▌▌ stop bar)                                    │
│                            │         ║B                                              │
│ ROUTE                      │   ──────╫─────── A ━━━━━━━━━━━┓          (magenta)      │
│ ● A        done            │         ║                     ┃A3                       │
│ ▶ A3       now · 240 m     │         ║                 ✈ ━━┛                         │
│ ○ B        next            │                                                         │
│ ■ HS 26R   1.1 km          │                                          [GATE]         │ zoom presets
│                            │                                          [TAXI]  ●      │ 56px, right
│ REMAINING  1.1 km  ~4 min  │                                          [ RWY ]        │ edge, lower
│                            │                                          [ + ]          │ half (thumb)
│ ┌────────────────────────┐ │  ⊙ RECENTER                              [ − ]          │
│ │ ✓ ON ROUTE             │ │                                          [N/TRK]        │
│ └────────────────────────┘ │                                          [LAYERS]       │
└────────────────────────────┴─────────────────────────────────────────────────────────┘
```

**Mockup description:**

- **The map is the dominant element.** It takes 70 % of the width from `lg` up. The side panel is 360 px and on the left (the current layout).
- **Ownship:**
  - A 40 px aircraft symbol, `fg-primary`, with a 2 px dark halo, so it is visible on any surface.
  - A **10 s track vector**, and on the ground a **turn-prediction arc** based on heading rate.
  - The symbol never hides behind labels (top layer).
- **Runways:**
  - Dark grey surfaces with white edge lines and designators in **ICAO mandatory-sign style** (white text on red, `label-key` 16 px).
  - **Runway highlighting:**
    - the runway in the clearance gets a cyan outline ("assigned");
    - any runway the cleared route crosses gets red **stop bars** at its holding points;
    - a runway the aircraft is on or entering without clearance shows a **flashing red outline plus a ⚠ RUNWAY warning** at the top of the map (assertive live region).
- **Taxiways:**
  - Centrelines in `avTaxiway` yellow.
  - Labels in **ICAO location-sign style** (yellow text on black), at least 14 px, collision-managed by MapLibre.
  - Labels on the cleared route are 18 px and always shown.
- **Cleared route:** magenta (managed = active route, as F-PLN), 6 px wide. Legs done turn grey, the current leg is solid, and the next leg is dashed.
- **Alerts stack at the top-centre of the map,** at most 3, with the existing `TaxiAlerts` semantics.
- **GS / HDG box** at the top right of the map: the ground speed in `readout-l`, which turns amber above 30 kt (advisory).
- **Map controls** sit at the **lower right edge** (thumb zone, fixes A12), 56 px:
  - **zoom presets GATE (≈ 1:2 000), TAXI (follows GS: zooms out as speed rises) and RWY (fits the departure runway)**, one touch each;
  - +/−;
  - N-up ⇄ TRK-up;
  - LAYERS (a popover with 56 px rows).
  - RECENTER appears at the lower left only after a pan-break, as a large pill.
- **Auto-follow** stays on until the pilot pans. A pan disables follow, and RECENTER restores it.

#### 8.4.2 Clearance entry without the keyboard (fixes A11)

```
┌─ EDIT CLEARANCE ─────────────────────────────────────────┐
│  A ▸ A3 ▸ _                                         [⌫]  │
│  Taxiways near the route end:                            │
│  [ B ] [ B1 ] [ B2 ] [ C ] [ K ] [ N ]   ← from TaxiGraph │ 56px chips
│  [ HOLD SHORT ▾ 26R ] [ VIA ] [ CROSS ▾ ]                 │
│  [ ⌨ type instead ]                  [ CANCEL ] [ SET ]  │
└──────────────────────────────────────────────────────────┘
```

- The sheet slides up over the **bottom third only**, so the map stays visible. The chips are the taxiways **connected to the last entered element** in the airport graph, so the pilot reads the ATC clearance and taps along.
- Typing stays available through `⌨`. The parser (ADR-0010) handles both inputs through the same text.
- **Online:** when the ATC assistant has a parsed taxi instruction (Phase 9), a `USE ATC CLEARANCE` chip pre-fills the route.

#### 8.4.3 Phone portrait

The map fills the screen. The clearance and route panel becomes a **bottom sheet with three detents**:

- peek: 96 px, showing the next leg, the distance and the status;
- half;
- full.

Map controls sit on the right edge above the sheet. Alerts stay at the top.

**Night:** the dark map style, labels dimmed to 80 %, runway red kept at full strength (it is a warning), and no white fills anywhere.

---

## 9. Component library

Fluent UI v9 stays (ADR-0009; accessible primitives, theming). Aviation components live in `packages/ui` and are pure presentational, driven by props.

| Component             | Status                                  | Spec                                                                                                                                                |
| --------------------- | --------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AppFrame`            | new                                     | The shell grid (strip / rail-or-bar / keys / content / secondary pane). Owns `100dvh`, safe areas and `data-density`.                               |
| `SectionNav`          | new                                     | Rail or bar from the same data. Badge dot, cyan edge bar, 80×72 / (vw÷6)×64.                                                                        |
| `PageKeys`            | replaces `PageTabs` and Navigation tabs | One row, 56 px, never wraps, `aria-current="page"`. Fixes A9.                                                                                       |
| `StatusStrip` parts   | revise                                  | `LinkPill`, `PhaseChip`, `AlertCounter`, `ComReadout`, `ChecklistChip`, `UtcClock`, `NightToggle`.                                                  |
| `AnnunciatorButton`   | extend                                  | Add the `armed` state (cyan outline bar plus an `ARMED` micro-legend), a `size: 'control' \| 'critical'` prop, and an optional second legend line.  |
| `FcuWindow`           | redesign                                | `variant: 'full' \| 'compact'`, mode legends, cyan selected digits, managed dashes plus dot, an actual-value line, border state for pending/failed. |
| `Stepper` / `StepKey` | new                                     | Long-press repeat with acceleration, accessible label "increase heading by 10". Pointer-capture safe (no double fire on touch plus click).          |
| `RotaryArea`          | new                                     | Vertical-drag-to-turn wrapper with detents and haptics; it has no role of its own and the keys stay the accessible path.                            |
| `CommandStatusLine`   | new                                     | One fixed-position lifecycle line per page (replaces per-control status text).                                                                      |
| `ValueReadout`        | extend                                  | Size tokens (`hero`, `xl`, `l`), stale handling, trend arrow, managed-dot slot.                                                                     |
| `PhaseTimeline`       | new                                     | 11 phases, current boxed, done dimmed, as an `<ol>` with `aria-current="step"`.                                                                     |
| `ProgressSegments`    | new                                     | One segment per item (done / pending / skipped). Used by checklists and route legs.                                                                 |
| `ChecklistLine`       | keep (move to `ui`)                     | Today's `ChecklistItemRow`, plus the next-line bar.                                                                                                 |
| `FocusChecklist`      | new                                     | §8.3.2.                                                                                                                                             |
| `AlertStack`          | new                                     | Global overlay: newest first, warning (assertive) vs caution/advisory (polite), auto-dismiss for advisories only, a history view.                   |
| `ShortcutKey`         | new                                     | 72 px dashboard key: icon, label and an optional badge.                                                                                             |
| `BottomSheet`         | new                                     | Three detents, focus trap only at full, Esc closes, `inert` background only when modal.                                                             |
| `ChipPad`             | new                                     | 56 px choice chips for clearance and frequency entry (also reusable for MCDU-like entry).                                                           |
| `GuardedAction`       | keep                                    | Already used through `GuardDialog`.                                                                                                                 |
| `MapToolbar`          | revise                                  | Bottom-right, 56 px, zoom presets.                                                                                                                  |

Each component gets Vitest + Testing Library tests in `packages/ui` (state → ARIA, sizes from tokens) and a contrast entry when it adds a token pairing.

---

## 10. React implementation recommendations

### 10.1 One navigation model, data not JSX

Today each workspace hand-rolls its tabs and routes (four copies). Replace them with one typed table in `apps/web/src/shared/navigation/sections.ts`:

```ts
export interface PageDef {
  readonly path: string; // 'fcu'
  readonly key: string; // 'FCU'  (page key label)
  readonly title: string; // 'Autopilot / FCU'
  readonly needs: readonly Capability[]; // capability gating (empty = always)
  readonly element: LazyExoticComponent<ComponentType>;
}
export interface SectionDef {
  readonly id: 'home' | 'flight' | 'aircraft' | 'airport' | 'ops' | 'online';
  readonly key: string; // 'FLT'
  readonly label: string; // 'Flight'
  readonly icon: ReactElement;
  readonly pages: readonly PageDef[]; // ≤ 6 — enforced by a unit test
}
```

- A single generic `SectionLayout` renders `PageKeys`, plus `<Routes>` from `pages`, plus a rendered (not redirected) index page. The "render, never redirect after paint" lesson becomes structural instead of per-workspace.
- **Unit tests on the table:** at most 6 pages per section, unique paths, every legacy URL in the redirect table resolves.
- Features still own their pages. The table imports them through each feature's `index.ts` (the existing rule).
- `React.lazy` per page, with the FCU, Home and CHECKLIST pages prefetched after first paint (they are needed first in flight).

### 10.2 New feature folders

```
apps/web/src/features/
  dashboard/            Home: components/, hooks/use-dashboard.ts, models/dashboard-view.ts
  phase/                models/operational-phase.ts, models/phase-profile.ts, hooks/use-phase-context.ts
  alerts/               state/alert-store.ts, hooks/use-alert-sources.ts, components/AlertStack.tsx
```

The `flight-deck` feature is split by the new sections (`fcu`, `efis`, `radios` → Flight; overhead and the rest → Aircraft). That is a move of files, not a rewrite. The `navigation` feature keeps the map and the F-PLN, and taxi becomes `airport` (the empty `airport-map/` and `taxi-assistant/` folders exist for this).

### 10.3 Phase context (pure and testable)

- `operational-phase.ts`: `(phase: FlightPhaseDto | null, cockpit: CockpitDto | null) => OperationalPhase | null`, implementing the §5.1 table, with an exhaustive `switch` and `assertNever`.
- `phase-profile.ts`: a `Record<OperationalPhase, PhaseProfile>` holding the hero widget id, the shortcut page ids, the NEXT action ids with their "already done" predicates, the checklist ids and `sterile: boolean`. Use `satisfies` so a missing phase is a type error.
- `usePhaseContext()` reads the checklist session (the phase already lives there) and the cockpit query. **No new server state** is needed for v1.
- Coverage: these models are pure, so hold them to the ≥ 90 % bar of the taxi core.

### 10.4 Global alerts

- An `alert-store` (Zustand: client-side aggregation of server-originated events, so the _sources_ stay in TanStack Query, ADR-0008).
- `useAlertSources()` subscribes to:
  - the command lifecycle (`failed`, `rejected`);
  - the connection (`degraded`, `lost`, `recovered`);
  - telemetry staleness;
  - taxi alerts;
  - the checklist due change.
- Each alert has `{ id, severity, source, text, at, route }`. The store keeps a de-duplicated ring buffer of 50.
- The strip counter and the Home card read the store. `AlertStack` renders it with the right live-region politeness.

### 10.5 Layout primitives

- **CSS grid templates per size class** in `AppFrame`, with `container-type: inline-size` on page regions, so components respond to their own width (`@container (min-width: 900px)`). Griffel supports `@container` in `makeStyles`.
- A **`useSizeClass()`** hook (a `matchMedia` subscription) only for _behaviour_ differences (the selected-knob FCU, focus-mode default, bottom sheet vs side panel). Never use JS for pure styling.
- **Density** is set by `data-density` on `<html>` from the preferences store. `packages/ui/src/theme/sizing.ts` exports CSS-variable references (`var(--rc-target-standard)`), like `aviationVars`.

### 10.6 Routing migration

- New route table under `/` with `Home` as the index. **No "last workspace" redirect.**
- `legacy-redirects.ts` maps the old paths to the new ones (`/flight-deck/fcu` → `/flight/fcu`, `/navigation/taxi` → `/airport/taxi`, `/operations/checklists/:id` → `/ops/checklists/:id` …), rendered with `<Navigate replace>`. Unit-test it.
- Zustand `layout-store`: `lastWorkspace` is replaced by `lastPageBySection: Record<SectionId, string>` with a persisted-state `version` and a `migrate` step.

### 10.7 Interaction details that prevent bugs

- **Use Pointer Events for StepKey long-press** (`pointerdown` / `pointerup` / `pointercancel` with `setPointerCapture`). Swallow the synthetic `click` after a long press. Without this, the step fires twice on touch.
- `touch-action: manipulation` on all keys (no double-tap zoom delay) and `touch-action: none` only on `RotaryArea` and the map.
- **Keep the existing `pendingTarget` accumulation.** Debounce nothing: each tap is a command, and read-back confirms it (ADR-0007).
- Use `inert` on background content when a modal sheet or dialog is open. Return focus to the invoking key on close.

### 10.8 Tests

- **Playwright:**
  - a viewport matrix (360×740, 768×1024, 1024×768, 1280×800, 1920×1080) over every route, asserting no horizontal scroll and, for FCU/RADIO, no vertical scroll of the page;
  - axe checks per route;
  - the FCU A/THR armed vs active rendering against the mock provider.
- **Visual check** of DAY / DARK / NIGHT / HIGH-CONTRAST screenshots for Home, FCU, CHECKLIST and TAXI in CI artifacts. Not pixel-diff gating at first.
- **A unit test of the sections table and the phase profile** (the exhaustiveness and ≤ 6 rules).

---

## 11. Priority-ranked improvements

Impact is on pilot workload and safety. Effort: S ≤ 1 day, M ≤ 1 week, L > 1 week.

| Rank | Improvement                                                                                | Fixes           | Impact                    | Effort                       |
| ---- | ------------------------------------------------------------------------------------------ | --------------- | ------------------------- | ---------------------------- |
| 1    | A/THR **armed vs active** distinction (annunciator `armed` state)                          | A2              | High (safety)             | S                            |
| 2    | FCU fits without scroll: glareshield row on `lg+`, selected-knob pattern on phones         | A3, A7          | High                      | M                            |
| 3    | Single phase source in the strip (operational phase chip) + COM1 readout                   | A4              | High                      | S                            |
| 4    | Home dashboard (state, autoflight summary, checklist with inline CHECK, alerts, shortcuts) | A1              | High                      | M                            |
| 5    | Global alert store, strip counter and alert stack                                          | A6              | High                      | M                            |
| 6    | Six sections, ≤ 6 page keys, one `PageKeys`, STATUS → Diagnostics, remove MORE             | A5, A8, A9, A10 | High                      | M                            |
| 7    | Fixed-height shell, page-owned scroll regions                                              | A13             | Medium                    | S                            |
| 8    | Touch tokens 56 / 64 / 72 and density modes                                                | A14, A16        | Medium                    | S                            |
| 9    | Checklist header with prev/current/next, flight progress, RESET in a menu, focus mode      | —               | Medium                    | M                            |
| 10   | Taxi map: thumb-zone controls, zoom presets, runway highlighting, ICAO-style labels        | A12             | Medium (safety on ground) | M                            |
| 11   | Clearance chip entry from the taxi graph                                                   | A11             | Medium                    | M                            |
| 12   | B612 / B612 Mono self-hosted, type ramp                                                    | A15             | Medium                    | S                            |
| 13   | Phase profile: NEXT actions and phase shortcuts                                            | —               | Medium                    | M                            |
| 14   | Large text mode, CVD-safe preset, night brightness guidance, wake lock                     | A16             | Medium                    | S                            |
| 15   | Ultrawide secondary pane (pinned page)                                                     | —               | Low–Med                   | M                            |
| 16   | DTO additions: TRK/FPA, ALT increment, pushback state, FMA modes                           | 8.2.4           | Medium                    | M (backend + contract suite) |
| 17   | Rotary drag gesture and haptics on FCU windows                                             | —               | Low                       | S                            |

---

## 12. Migration roadmap

Each step ships a working increment and closes with a docs update (the project's phase cadence). The steps are ordered so that safety fixes land first, and every step is independently releasable behind no flags.

| Step | Name                          | Contents                                                                                                                                                                                                                                                         | Exit criteria                                                                                      |
| ---- | ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| UX-0 | Quick safety wins             | Rank 1 (A/THR armed), rank 3 (phase chip, COM1), cyan selected FCU digits and a labelled actual value (A7)                                                                                                                                                       | Mock provider shows ARMED vs ACTIVE; one phase on screen; unit tests for the new annunciator state |
| UX-1 | Foundations                   | Touch tokens and density variables, B612 fonts, surface/foreground presets (§6.2), `PageKeys` replacing both tab implementations, fixed-height `AppFrame`                                                                                                        | Lint and contrast tests green; Playwright no-horizontal-scroll matrix green on the current routes  |
| UX-2 | Navigation restructure        | **ADR-0019** (six sections, Home landing, ≤ 6 pages), `sections.ts` table and `SectionLayout`, new routes plus legacy redirects, STATUS → Diagnostics, MORE removed, theme presets → Settings, update [06](06-information-architecture.md) and `CONTRIBUTING.md` | All existing e2e specs pass through the redirects, then are moved to the new URLs; ≤ 6 rule tested |
| UX-3 | Alerts and phase context      | `alerts/` store and stack, strip counter, `phase/` models with full tests                                                                                                                                                                                        | Failed command, link loss and taxi alerts reach the stack; operational phase table covered ≥ 90 %  |
| UX-4 | Home dashboard                | §8.1 at all sizes, inline CHECK, phase shortcuts and NEXT, sterile phases                                                                                                                                                                                        | E2E: from Home, check a checklist line and open FCU in one touch each; no page scroll at 360×740   |
| UX-5 | FCU v2                        | §8.2: glareshield row, selected-knob phone layout, StepKey long-press, command status line, keyboard model                                                                                                                                                       | No page scroll at any matrix viewport; p95 tap-to-pending < 50 ms; axe clean                       |
| UX-6 | Checklist v2                  | §8.3: header, flight progress, RESET menu, focus mode, `Alt+C`                                                                                                                                                                                                   | E2E completes a checklist in focus mode by keyboard and by touch                                   |
| UX-7 | Airport v2                    | §8.4: Airport section, controls in the thumb zone, zoom presets, runway highlighting and stop bars, ICAO label styles, chip clearance entry, phone bottom sheet                                                                                                  | E2E taxi flow (ground scenario) completed without the keyboard                                     |
| UX-8 | Accessibility and big screens | Large text mode, CVD-safe preset, wake lock, ultrawide secondary pane                                                                                                                                                                                            | Large text: no overflow on the viewport matrix; pinned pane persists across reload                 |
| UX-9 | Data gaps                     | TRK/FPA, ALT increment, pushback state and FMA modes in the A32NX profile and DTOs, then the FCU legends and the dashboard mini-FMA                                                                                                                              | Contract suite green for Mock, Test and SimBridge providers                                        |

**Dependencies:** UX-0 has none and can ship this week. UX-1 comes before everything else. UX-2 comes before UX-4 and UX-7. UX-3 comes before UX-4. UX-5, UX-6 and UX-7 are independent once UX-2 lands.

### Rationale

| Lens            | Rationale                                                                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Airbus colour and glareshield order, A/THR armed vs active, sterile phases, ICAO sign styles: the pilot's existing habits do the reading. |
| UX              | A 2-second home screen, 1-touch frequent tasks, no scroll for flight controls, thumb-zone primary actions.                                |
| Technical       | One navigation table and one layout instead of four copies; pure phase and alert models; container queries for components.                |
| Maintainability | Rules (≤ 6 pages, no horizontal scroll, exhaustive phase profile) are enforced by tests, not by review.                                   |
| Scalability     | New aircraft add profile data and capabilities; new pages slot into a section or force a deliberate split, never a wrapping key row.      |

---

## 13. Implementation notes

All steps UX-0 to UX-9 are delivered. Where the build differs from the design above:

| Topic                      | Built                                                                                                                                                                                                                                                                                                                                                                                                       |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aircraft pages             | OVHD · ENG · F/CTL · **BRAKES** · LIGHTS · CABIN. The parking brake, autobrake and anti-skid have their own page instead of joining F/CTL, which the thrust quadrant already fills. FUEL stays in OVHD.                                                                                                                                                                                                     |
| Airport pages              | TAXI · INFO · SERVICES (doors). CHARTS is not shown until its phase is delivered: no placeholder pages.                                                                                                                                                                                                                                                                                                     |
| Ops pages                  | CHECKLIST · PERF · W&B · WX. BRIEF waits for Phase 12.                                                                                                                                                                                                                                                                                                                                                      |
| Section bar                | Six keys everywhere, phones included (60 px each at 360 px). There is no MORE menu.                                                                                                                                                                                                                                                                                                                         |
| FCU mode keys              | FD and LS sit top left, then SPD/MACH, HDG-V/S ⇄ TRK-FPA and ALT 100/1000, all on one mode row. The autoflight row is LOC · AP1 · AP2 · A/THR · EXPED · APPR.                                                                                                                                                                                                                                               |
| FCU keyboard               | The window's readout is an ARIA `spinbutton` and receives the keys: ↑/↓ fine, PgUp/PgDn coarse, Enter push, Shift+Enter pull.                                                                                                                                                                                                                                                                               |
| Rotary drag gesture        | Not built. The step keys auto-repeat (400 ms, then 120 ms; coarse after 2 s) and cover the same need without a hidden gesture.                                                                                                                                                                                                                                                                              |
| Data gaps (§8.2.4)         | `trkFpa`, `altitudeIncrement` (autoflight) and `pushback` (ground) are read from the A32NX (`A32NX_TRK_FPA_MODE_ACTIVE`, `A32NX_FCU_ALT_INCREMENT_1000`, `PUSHBACK STATE`). There are two new commands, `fcu.setTrkFpa` and `fcu.setAltitudeIncrement`, with read-back. **FMA modes are not built**: the A32NX FMA mode enumerations need verifying against a live aircraft before they are shown as truth. |
| Map labels                 | The ICAO-style sign labels already existed. What is new: the cyan assigned-runway line (HOLD SHORT runway), the zoom presets, the keys in the thumb zone, the GS caution above 30 kt on the ground, and the phone bottom sheet.                                                                                                                                                                             |
| Haptics                    | A preference (off by default): a 10 ms vibration on step keys, where the browser supports it.                                                                                                                                                                                                                                                                                                               |
| Large text                 | The whole type ramp ×1.25 (`scaleTypography`), plus cockpit-size targets.                                                                                                                                                                                                                                                                                                                                   |
| Colour-blind preset        | `cvd`: an Okabe-Ito based aviation palette, with a deuteranopia/protanopia distance test in `theme.test.ts`.                                                                                                                                                                                                                                                                                                |
| Icons (added after review) | One icon per subject (`apps/web/src/shared/icons.tsx`), shown on its page key, its card or panel heading (`IconHeading`: a recessed tile with the icon in the brand colour, so it is never mistaken for an aviation status colour), its Home shortcut and its NEXT suggestion. Page icons are distinct within a section (tested). Icons are decorative (`aria-hidden`): the text still names everything.    |
| Alert stack position       | Top right, below the page-key row (top 136 px), so an alert never covers navigation or a page's bottom keys (CHECK, Home shortcuts, map keys). Cautions and advisories wait in the strip counter on Home (its ALERTS card lists them) and on the page they open (a checklist due on the checklist pages); warnings always show. Events fade after 8 s.                                                      |
| Visual checks in CI        | Not added: the Playwright specs moved to the new URLs, but no screenshot or viewport-matrix job was added.                                                                                                                                                                                                                                                                                                  |
| Phase key                  | The phase chip is a key: a touch opens the phase timeline and the phase's NEXT suggestions in a popover, each a link, plus Home. The phase comes from the aircraft, so nothing is set there.                                                                                                                                                                                                                |
| Home state card by phase   | Six readouts chosen by the phase (`stateReadouts`): IAS, ALT, V/S, HDG, GS and GEAR in the air; GS, HDG, PARK BRK, A/BRK, FLAPS and ENG on the ground, where the bottom bar already repeats the flight numbers. A parking brake set while rolling is amber. Two columns on phones.                                                                                                                          |
| Strip labels               | The next-checklist key shows a clipboard icon (its cyan title alone read as a second phase), the alert key a bell when nothing is active (⚠ only for a caution), and the quick keys a small label under their icon at every size but short screens.                                                                                                                                                         |
| Full screen                | A full-screen key in the strip (and `Alt+F`) where the browser supports it; hidden on phone portrait for room.                                                                                                                                                                                                                                                                                              |
