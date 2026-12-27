# 06 — Information Architecture & Sitemap

> Deliverables covered: **(8) Information Architecture**, **(9) Application Sitemap**
>
> Since the pilot-first redesign ([17](17-pilot-ux-redesign.md), [ADR-0019](../adr/0019-pilot-first-navigation-and-home.md)), the app is organised in **six sections** with Home as the landing page. The four workspaces of earlier phases (Flight Deck, Navigation, Operations, Online Flying) are gone; their URLs redirect.

## 8. Information Architecture

Each section answers one pilot question:

| Section      | Key  | Pilot question                                | Primary phases               |
| ------------ | ---- | --------------------------------------------- | ---------------------------- |
| **Home**     | HOME | _"What is happening, and what do I do next?"_ | All                          |
| **Flight**   | FLT  | _"What is the aircraft doing, and where?"_    | Takeoff → Landing            |
| **Aircraft** | ACFT | _"What do I need to switch?"_                 | Cold & dark, turnaround, all |
| **Airport**  | APT  | _"How do I get to the runway or the gate?"_   | Pushback, taxi, parking      |
| **Ops**      | OPS  | _"Am I prepared and legal?"_                  | Turnaround, cruise, all      |
| **Online**   | NET  | _"Who am I talking to?"_                      | All (on VATSIM)              |

### Principles

1. **Two levels maximum:** section → page. A section holds **at most six pages**, so its page keys fit one row at 360 px. This is tested on the section table.
2. **Home is the landing page.** Each section key reopens the page last used in it, and Home's RESUME key reopens the last page anywhere.
3. **Persistent status strip:** it shows the link, the aircraft, the **operational phase**, active alerts, COM 1, the checklist due, UTC, NIGHT and Settings. Each element opens its page.
4. **Phase-aware, never phase-driven:** the phase changes Home's suggestions and shortcuts. It never moves a control and never navigates on its own.
5. **Capability gating:** a page the aircraft cannot use is hidden, never disabled-but-visible.
6. **Secondary pane (≥ 1920 px):** a page pinned beside the primary one, e.g. the checklist beside the map.

### Global elements

| Element      | Content                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------ |
| Status strip | `● Sim connected` · `A32NX` · `CLIMB` · `⚠ 2` · `COM1 121.800` · `📋 AFTER T/O` · `14:32Z` · ☾ · ⛶ · ⚙ |
| Section bar  | Left rail; a bottom row in phone portrait                                                              |
| Page keys    | One row, MCDU-style, under the strip                                                                   |
| Alert stack  | Global overlay: link lost, stale data, commands not confirmed, taxi alerts, checklist due              |
| Keyboard     | Alt+0…7 sections, Alt+←/→ pages, Alt+F full screen, Alt+C checks the next checklist line               |

## 9. Application Sitemap

```
/                                   Home: dashboard (always the landing page)
/flight
  /fcu                              Autopilot / FCU (default)
  /efis                             Baro, LS, ND mode, brightness
  /radio                            COM · NAV · XPDR
  /plan                             Flight plan (F-PLN)
  /vnav                             Vertical profile (side view or 3D) & descent advisor
  /map                              Moving map
/aircraft
  /overhead                         ADIRS · ELEC · FUEL · AIR · ANTI-ICE (default)
  /engines                          ENG MODE · ENG MASTER · APU · FIRE
  /controls                         Thrust levers, speed brake, flaps, trims
  /brakes                           Parking brake, autobrake, anti-skid
  /lighting                         Exterior lights
  /cabin                            Signs, calls, crew oxygen
/airport
  /taxi                             Airport map + taxi clearance (default)
  /info                             Airport selection, runways, facts
  /services                         Doors (ground services)
/ops
  /checklists/:checklistId?         Normal checklists (default)
  /performance/takeoff|landing      Takeoff and landing performance
  /weight-balance                   Loadsheet & CG envelope
  /weather                          Live METARs of the flight
/online
  /pilot                            Your VATSIM connection by CID (default)
  /controllers                      Online ATC by facility & frequency
  /atis                             ATIS for relevant airports
  /traffic                          Nearby network traffic
  /atc-assistant                    Clearance awareness
/settings
  /preferences                      Appearance, display & accessibility, secondary pane
  /connections                      Simulator link, this device's pairing
  /diagnostics                      Aircraft status, command round trip
```

Old URLs redirect, for example `/flight-deck/fcu` → `/flight/fcu`, `/navigation/taxi` → `/airport/taxi` and `/operations/*` → `/ops/*` (`app/navigation/legacy-redirects.ts`).

The section table `app/navigation/sections.tsx` composes the pages that features export. The features stay in `features/*` (see [10-folder-structure](10-folder-structure.md)).

### Rationale

| Lens            | Rationale                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Aviation        | Sections follow the crew's task flow (fly, switch, taxi, prepare, talk), not ATA chapters.           |
| UX              | Home gives the situation in two seconds; every page is ≤ 2 touches away and the frequent ones are 1. |
| Technical       | The routes are data (one table, one layout), tested for the ≤ 6 rule and for every legacy URL.       |
| Maintainability | A new page is one row in the table, and its feature still owns it.                                   |
| Scalability     | Capabilities hide pages per aircraft; a section that outgrows six pages is split deliberately.       |
