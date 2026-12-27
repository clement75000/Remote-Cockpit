# 03 — Functional & Non-Functional Requirements

> Deliverables covered: **(4) Functional Requirements**, **(5) Non-Functional Requirements**

**Conventions:**

- **SHALL** = mandatory for the phase that delivers the requirement; **SHOULD** = target; **MAY** = optional.
- `Ph` = the delivery phase (see [15-mvp-and-roadmap](15-mvp-and-roadmap.md)).
- Personas: P1 Line Pilot, P2 Online Regular, P3 Home Cockpit, P4 Casual.

---

## 4. Functional Requirements

### 4.0 Platform (FR-PLT)

| ID        | Requirement                                                                                                                                          | Ph  |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-PLT-01 | The system SHALL show simulator connection state: Disconnected / Connecting / Connected / Degraded, with the source of each (SimBridge, SimConnect). | 1   |
| FR-PLT-02 | The system SHALL detect the active aircraft and expose its `AircraftCapabilities`.                                                                   | 1   |
| FR-PLT-03 | The UI SHALL show only the modules whose capability the active aircraft supports.                                                                    | 1   |
| FR-PLT-04 | The system SHALL run against a Mock provider without a simulator (demo, development, e2e).                                                           | 1   |
| FR-PLT-05 | The system SHALL support Day, Dark and Night themes, switchable in at most 2 taps.                                                                   | 0   |
| FR-PLT-06 | A new client device SHALL be paired to the backend (pairing code / QR) before it may send commands.                                                  | 1   |

### 4.1 Workspace 1: Flight Deck (FR-FD)

| ID       | Requirement                                                                                                                  | Ph  |
| -------- | ---------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-FD-01 | FCU: SPD/MACH, HDG/TRK, ALT and V/S-FPA SHALL be adjustable, with push (managed) and pull (selected) semantics.              | 7   |
| FR-FD-02 | FCU: LOC, APPR, AP1, AP2, A/THR and EXPED SHALL be toggleable, with annunciator state read back.                             | 7   |
| FR-FD-03 | Every command SHALL show Pending → Confirmed / Failed within 1 s.                                                            | 7   |
| FR-FD-04 | Lighting: Beacon, Strobe, Landing, Taxi/T.O., Runway Turnoff and Logo.                                                       | 7   |
| FR-FD-05 | Engines: ENG MASTER 1/2, ignition (ENG MODE), APU MASTER and APU START. Engine masters SHALL require a guarded confirmation. | 7   |
| FR-FD-06 | Systems: ELEC, FUEL, HYD, BLEED and PRESS synoptic summaries with the main pushbuttons.                                      | 7+  |
| FR-FD-07 | Radio: COM1/2 active/standby with swap, NAV radios, and audio-panel receive selection.                                       | 7   |
| FR-FD-08 | Ground: doors, pushback (direction/speed), ground services (GPU, fuel truck, catering) where the aircraft supports them.     | 7   |
| FR-FD-09 | ECAM quick actions: user-configurable shortcut panel (e.g. "Seat belts ON + Landing lights ON").                             | 7+  |

### 4.2 Workspace 2: Navigation (FR-NAV)

| ID        | Requirement                                                                                                         | Ph  |
| --------- | ------------------------------------------------------------------------------------------------------------------- | --- |
| FR-NAV-01 | Moving map SHALL show aircraft position, heading, track vector, GS, route, airports and waypoints.                  | 2   |
| FR-NAV-02 | The map SHALL support north-up / track-up and auto-centering, which turns off when the user pans.                   | 2   |
| FR-NAV-03 | Airport map SHALL render runways, taxiways (with names), aprons, gates/stands, holding points and hotspots.         | 3   |
| FR-NAV-04 | Airport map aircraft symbol SHALL be geo-referenced (WGS84), with error < 5 m relative to the source data.          | 3   |
| FR-NAV-05 | Taxi assistant SHALL parse instructions such as `TAXI VIA A A3 B HOLD SHORT 26L`.                                   | 4   |
| FR-NAV-06 | Taxi assistant SHALL highlight the route and the hold-short point, and show remaining distance.                     | 4   |
| FR-NAV-07 | Taxi assistant SHALL detect route deviations (wrong taxiway or cross-track error > threshold) and alert visually.   | 4   |
| FR-NAV-08 | Taxi assistant SHALL warn when approaching a hold-short point (≤ 100 m) and a runway (runway-incursion awareness).  | 4   |
| FR-NAV-09 | Flight plan SHALL show legs, active leg, SID, STAR, approach and altitude/speed constraints.                        | 5   |
| FR-NAV-10 | VNAV SHALL show the vertical profile with TOC, TOD, BOD and constraints.                                            | 6   |
| FR-NAV-11 | VNAV SHALL show current, selected and managed altitude, next constraint and distance to it, and vertical deviation. | 6   |
| FR-NAV-12 | VNAV descent advisor SHALL show the required V/S or FPA to meet the next constraint.                                | 6   |
| FR-NAV-13 | VNAV SHALL show the computed path over the map in 3D: altitudes, constraints, and the aircraft's deviation from it. | 6   |
| FR-NAV-14 | The 3D path view SHALL show the terrain, labelled as not for clearance, and SHALL let the pilot switch it off.      | 6   |

### 4.3 Workspace 3: Operations / EFB (FR-OPS)

| ID        | Requirement                                                                                                                   | Ph  |
| --------- | ----------------------------------------------------------------------------------------------------------------------------- | --- |
| FR-OPS-01 | W&B: passengers, cargo per hold, block fuel → ZFW, ZFWCG, TOW, TOCG and predicted LW.                                         | 10  |
| FR-OPS-02 | W&B SHALL validate against MZFW, MTOW, MLW and the CG envelope, and SHALL visualise CG on the envelope chart.                 | 10  |
| FR-OPS-03 | W&B MAY push the loadsheet to the aircraft (boarding) where the profile supports it.                                          | 10  |
| FR-OPS-04 | Takeoff performance: inputs airport, runway, wind, OAT, QNH, TOW, anti-ice, runway condition; outputs FLEX, V1, VR, V2, TODR. | 11  |
| FR-OPS-05 | Landing performance: LDR per flap and autobrake setting, with operational warnings.                                           | 11  |
| FR-OPS-06 | Performance outputs SHALL carry a "simulation use only" label and list the inputs used.                                       | 11  |
| FR-OPS-07 | Checklists SHALL provide all 15 required normal checklists (Cold & Dark → Securing Aircraft).                                 | 8   |
| FR-OPS-08 | Checklist items MAY be auto-sensed from aircraft state (e.g. "BEACON … ON" ticks itself).                                     | 8   |
| FR-OPS-09 | Checklist progress SHALL persist across reloads and devices for the current flight.                                           | 8   |
| FR-OPS-10 | Weather: METAR, TAF and winds aloft for origin, destination and alternates (live METARs since Phase 9).                       | 12  |
| FR-OPS-11 | Briefings: OFP view (SimBrief), departure briefing, arrival briefing.                                                         | 12  |

### 4.4 Workspace 4: Online Flying (FR-NET)

| ID        | Requirement                                                                                             | Ph  |
| --------- | ------------------------------------------------------------------------------------------------------- | --- |
| FR-NET-01 | VATSIM authentication via VATSIM Connect (OAuth2). Deferred: the pilot is followed by CID (ADR-0016).   | —   |
| FR-NET-02 | Online controllers grouped by facility: DEL, GND, TWR, APP/DEP, CTR, FSS.                               | 9   |
| FR-NET-03 | Frequencies, ATIS text and ATIS code for relevant airports.                                             | 9   |
| FR-NET-04 | Controller coverage areas on the moving map.                                                            | 9   |
| FR-NET-05 | Nearby VATSIM traffic on the moving map.                                                                | 9   |
| FR-NET-06 | ATC assistant: visual awareness of assigned runway, SID/STAR and taxi clearance (entered by the pilot). | 9   |
| FR-NET-07 | The system SHALL NOT transmit, generate or automate any ATC communication.                              | all |

---

## 5. Non-Functional Requirements

| ID     | Category        | Requirement                                                                                                             |
| ------ | --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| NFR-01 | Latency         | Command round-trip (tap → sim → read-back on screen) p95 < 150 ms on LAN.                                               |
| NFR-02 | Latency         | Position telemetry 5 Hz; systems state pushed on change, ≤ 250 ms.                                                      |
| NFR-03 | Availability    | The app SHALL keep working (stale-marked) when the sim disconnects, and reconnect automatically with backoff.           |
| NFR-04 | Staleness       | Any value older than 2 s SHALL be visually marked stale (amber dashes, Airbus convention).                              |
| NFR-05 | Touch           | Minimum touch target 48×48 px; flight-control targets 64×64 px; ≥ 8 px spacing.                                         |
| NFR-06 | Responsiveness  | Layouts for tablet portrait (≥ 768 px), tablet landscape (≥ 1024 px), desktop (≥ 1440 px) and ultrawide second monitor. |
| NFR-07 | Accessibility   | WCAG 2.2 AA in Day/Dark; Night mode keeps ≥ 4.5:1 contrast within its red-shifted palette; full keyboard operability.   |
| NFR-08 | Performance     | Web initial load < 2 s on LAN; interactions at 60 fps; map ≥ 30 fps on a mid-range tablet.                              |
| NFR-09 | Security        | LAN-only by default; paired devices only for commands; no secrets in the web bundle. See [14-security](14-security.md). |
| NFR-10 | Type safety     | `strict` TypeScript; no `any`, no `@ts-ignore`; validated (zod) at every process boundary.                              |
| NFR-11 | Testability     | ≥ 80% line/branch coverage in `domain`, `application`, `checklist`, `performance`, `maps/core`.                         |
| NFR-12 | Maintainability | Components < 200 lines (target < 100); layering enforced by lint.                                                       |
| NFR-13 | Extensibility   | Adding an aircraft = adding a profile; no changes to `domain`/`application`/`web` features.                             |
| NFR-14 | Portability     | Backend runs on Windows (sim PC); clients run in any evergreen browser.                                                 |
| NFR-15 | Offline         | Airport data and the app shell are cacheable; core EFB calculations work without internet.                              |
| NFR-16 | Observability   | Structured logs (pino), per-provider health, command audit log.                                                         |
| NFR-17 | Licensing       | No GPL code copied into the codebase (see risk R4); data-source attribution displayed.                                  |

### Rationale

| Lens            | Rationale                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Staleness marking and read-back follow flight-deck conventions: invalid data shows as dashes, and commands are confirmed. |
| UX              | Touch-target and latency budgets come from P3 (home cockpit), the most demanding persona.                                 |
| Technical       | Validation at boundaries, together with strict typing, removes a whole class of integration bugs.                         |
| Maintainability | Measurable NFRs (coverage, component size) can be enforced in CI.                                                         |
| Scalability     | Per-channel telemetry rates let more clients connect without saturating the sim link.                                     |
