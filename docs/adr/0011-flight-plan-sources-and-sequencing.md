# ADR-0011: Flight plan — SimBrief and MSFS plan files, server-side sequencing

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

Phase 5 shows the flight plan (FR-NAV-09): legs, the active leg, SID, STAR, approach and constraints. Its source is a design decision:

- **The aircraft's FMS is the truth, but it is not readable.** The A32NX does not expose its flight plan through a stable interface (risk R3), and the default MSFS GPS plan is not what the FBW FMS flies.
- **Pilots plan elsewhere.** Online pilots build the plan on SimBrief, and the same route then goes into the MCDU. Offline pilots use the MSFS World Map or Little Navmap, which write `.pln` files.

The tablet and the desktop must also agree on which leg is active.

## Decision

- **Two sources, behind ports (`SimBriefSource`, `PlanFileParser`), each with an anti-corruption layer in `infrastructure`:**
  - **SimBrief OFP:** the latest plan of a pilot (username or numeric pilot ID), from the public fetcher (`json=v2`). Values arrive as strings and single-element lists as objects, so both are accepted. TOC/TOD pseudo-waypoints become profile markers (for VNAV in Phase 6). SID/STAR legs come from the `is_sid_star` flag and their position in the route.
  - **MSFS `.pln`:** read with targeted patterns (the format is small and flat). It covers SID/STAR/approach from `DepartureFP` / `ArrivalFP` / `ApproachTypeFP`, airways and runways. Malformed files are rejected with a reason.
- **One active plan for the installation**, owned by `FlightPlanService`. It is persisted in `RC_DATA_DIR/flight-plan.json` and survives restarts.
- **Sequencing runs on the server**, on every aircraft sample, and is pushed on the `flightPlan.progress` channel at 1 Hz. The plan itself is pushed on `flightPlan` when it changes. Every device therefore shows the same active leg, and a reload keeps it. The sequencer is a pure domain function:
  - a waypoint is sequenced when passed abeam, or earlier by the fly-by **turn anticipation**: radius = V² / (g · tan 25°), anticipation = R · tan(Δ/2), capped at 5 NM, none above 135° (flown over);
  - it never steps back;
  - it **resynchronises forward** when the aircraft is more than 10 NM off the active leg but within 3 NM of a later one (direct-to);
  - a plan loaded in flight starts on the leg the aircraft is on, or flies to the nearest waypoint.
- **The route starts at the departure runway threshold** when it is known, not at the airport reference point, so the first leg and every distance match what the aircraft flies. The live FMS plan provides the threshold. SimBrief and `.pln` files only name the runway, so `FlightPlanService` looks the threshold up in the airport data (`AirportMapService.runwayThreshold`) in the background. When it is found, the plan is rebuilt and pushed again. An import never waits for the airport data. If the runway can't be found, the route starts at the airport.
- **Display:** the route is drawn in the active-route colour (managed magenta): flown legs dimmed, active leg emphasised, waypoint idents labelled. The table follows the MCDU F-PLN page (FL above 10,000 ft, `+`/`-` constraints), with WPT/DIST readouts on the map.
- **Honest limits:**
  - Neither SimBrief OFPs nor `.pln` files carry procedure altitude/speed constraints. The model supports constraints and shows them when a source provides them; otherwise the table shows planned altitudes and says so.
  - The panel states that the plan is not synchronised with the aircraft FMS.

## Consequences

- ✅ Works today with the tools pilots already use, for any aircraft, with or without network.
- ✅ Sequencing is identical on all devices and testable without a simulator.
- ⚠️ If the pilot changes the route in the MCDU, the app does not know. Live FMS sync stays a capability (`flightPlanSync`) for profiles that can provide it.
- ⚠️ Procedure constraints need a navigation database (Navigraph, R11) or the FMS.

## Rationale

| Lens            | Rationale                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| Aviation        | Turn anticipation sequences legs where an FMS does, at the start of the turn, not after overflying.        |
| UX              | One click from SimBrief, or open the plan file already made; same active leg on tablet and desktop.        |
| Technical       | Pure sequencer and builders; adapters validate external formats; the server is the single source of truth. |
| Maintainability | New sources (Navigraph, FMS sync) are adapters producing the same `FlightPlanInput`.                       |
| Scalability     | Pushed at 1 Hz on one channel, whatever the number of devices.                                             |
