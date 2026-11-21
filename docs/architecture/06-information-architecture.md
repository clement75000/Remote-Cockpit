# 06 — Information Architecture & Sitemap

> Deliverables covered: **(8) Information Architecture**, **(9) Application Sitemap**

## 8. Information Architecture

The product is organised around **four operational workspaces**. Each answers one pilot question:

| Workspace            | Pilot question                                           | Primary phases                       |
| -------------------- | -------------------------------------------------------- | ------------------------------------ |
| **Flight Deck**      | _"What do I need to set?"_                               | All                                  |
| **Navigation**       | _"Where am I, and where am I going?"_                    | Taxi, Departure, Cruise, Arrival     |
| **Operations (EFB)** | _"Am I prepared and legal for this flight?"_             | Preflight, Descent prep, Post-flight |
| **Online Flying**    | _"Who am I talking to, and what did they clear me for?"_ | All (on VATSIM)                      |

### Principles

1. **Two-level navigation maximum:** Workspace → Module. Anything deeper is a panel within a module, never a third navigation level.
2. **Persistent status strip:** the top bar always shows sim connection, aircraft, flight phase, UTC, the active COM frequency, and the next checklist due.
3. **Phase-aware suggestions:** when `aircraft.phaseChanged` fires, the shell _suggests_ the relevant module (for example, the Taxi Assistant on taxi-out). It never navigates on its own. The pilot stays in control.
4. **Capability gating:** a module the active aircraft does not support is hidden, never disabled-but-visible.
5. **Persistent split view (tablet landscape and up):** a primary module plus an optional secondary pane, e.g. Airport Map + Taxi Checklist.

### Global elements

| Element          | Content                                                                             |
| ---------------- | ----------------------------------------------------------------------------------- |
| Status strip     | `SIM ●` · `A32NX` · `TAXI OUT` · `14:32Z` · `COM1 121.900` · `Next: BEFORE TAKEOFF` |
| Workspace bar    | 4 tabs. Bottom on tablet portrait, left rail on landscape/desktop                   |
| Quick-action FAB | ECAM quick actions, reachable from every workspace                                  |
| Theme toggle     | Day / Dark / Night in the status strip (≤ 2 taps)                                   |
| Alert banner     | Taxi deviation, hold-short approaching, stale data                                  |

## 9. Application Sitemap

```
/                                   → redirect to last workspace (default /flight-deck)
/flight-deck
  /fcu                              Autopilot / FCU (default)
  /systems                          ELEC · FUEL · HYD · BLEED · PRESS (7+)
  /engines                          ENG MODE · ENG MASTER · APU · FIRE
  /lighting                         Exterior lights · signs
  /radios                           COM · NAV · XPDR
  /ground                           Parking brake · Doors (pushback, services: 7+)
  /status                           Flight data · command round trip
/navigation
  /map                              Moving map
  /airport/:icao                    Airport map (+ taxi assistant panel)
  /flight-plan                      Legs, procedures, constraints
  /vnav                             Vertical profile & descent advisor
/operations
  /briefing                         OFP · Departure · Arrival briefing
  /weather                          Live METARs (9) · TAF · Winds (12)
  /weight-balance                   Loadsheet & CG envelope
  /performance                      Takeoff · Landing
  /checklists/:checklistId?         Normal checklists
/online
  /pilot                            Your VATSIM connection by CID (default)
  /controllers                      Online ATC by facility & frequency
  /atis                             ATIS for relevant airports
  /traffic                          Nearby network traffic
  /atc-assistant                    Clearance awareness (taxi, runway, SID/STAR)
/settings                           Pairing, theme, units, providers, layout
```

Every route maps 1:1 to a `features/*` folder in `apps/web` (see [10-folder-structure](10-folder-structure.md)).

### Rationale

| Lens            | Rationale                                                                                    |
| --------------- | -------------------------------------------------------------------------------------------- |
| Aviation        | Workspaces follow crew task flow (prepare → fly → navigate → communicate), not ATA chapters. |
| UX              | Two levels and a persistent status strip mean minimal clicks and constant awareness.         |
| Technical       | A route-per-feature mapping allows lazy-loading per module for a fast initial load.          |
| Maintainability | The IA mirrors the folder structure, so a new team member finds the code from the screen.    |
| Scalability     | New modules slot into an existing workspace without restructuring the navigation.            |
