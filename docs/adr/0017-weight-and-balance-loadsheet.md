# ADR-0017: Weight & balance: the simulated aircraft's data, a pure loadsheet shared by client and server, loading by read-back

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Phase 10 delivers the loadsheet (FR-OPS-01), its validation against the structural limits and the CG envelope (FR-OPS-02), and the optional push of the loadsheet to the aircraft (FR-OPS-03). The exit criterion is to match reference loadsheets within 0.1 % MAC. Four decisions are hard to reverse:

1. where the aircraft's W&B data comes from, given the licensing rule (risk R4: never copy GPL calculators);
2. where the loadsheet is computed;
3. how a loadsheet reaches the aircraft, and how the app knows it arrived;
4. how what the aircraft actually carries is read, when fuel changes every frame in flight.

## Decision

### The data is the simulated aircraft's, the calculator is ours

- `packages/performance` holds `WeightBalanceDefinition` as plain data, one module per type and weight variant (`a320neo.ts`, A320-251N WV055). It has the DOW and its arm, the MAC, the structural limits (MZFW, MTOW, MLW, MRW), the cabin zones, holds and tanks with their arms and capacities, and the ZFW, takeoff and landing CG envelopes.
- The numbers are the FlyByWire A32NX's, as installed: the station and tank positions and the empty-weight CG of its `flight_model.cfg`, the MAC of its own CG computation (LEMAC −5.383 ft, 13.464 ft), and the limits and envelopes of its `airframe.json5`. These are facts about the aircraft being flown, so the loadsheet agrees with what the aircraft computes. No code is copied: the computation (moments, fuel distribution, point-in-polygon) is written here.
- Arms are metres aft of the datum, CGs are the domain unit `PercentMac`. A test reproduces the aircraft's own formula in its own units (feet, kg) on five reference loads, and the core must match within 0.1 % MAC for ZFW and TOW. It matches to rounding.
- Fuel fills by rank (outer cells, inner cells, centre, as the flyPad refuels) and is assumed to burn in reverse order. The landing CG uses the same distribution for the landing fuel.

### One pure loadsheet, computed on the client and on the server

- `computeLoadsheet(definition, plan)` is pure: ZFW, ramp, TOW and LW with their CGs, takeoff and landing fuel, the underload and its limiting weight, and every violation (overweight, CG outside an envelope, seats, hold or tank capacity exceeded, block fuel below taxi plus trip). `buildLoadPlan` turns the pilot's entries (passengers, passenger and baggage masses, forward and aft freight, fuel) into station loads. Passengers are seated in proportion to the zones' seats. Baggage is spread over every hold by capacity, as the aircraft's boarding does, and freight is spread over its own compartment.
- The web app is allowed the pure packages, so it computes the loadsheet locally on every keystroke, with no round trip. `POST /api/v1/weight-balance/compute` runs the same code for other clients. The draft is client state (Zustand, persisted), like other drafts (§16.4). It can be prefilled from the SimBrief OFP: the plan now carries `plannedLoad`, in kg, with the baggage split off SimBrief's passenger weight.

### Loading is a command with read-back

- `loading.loadsheet` is one more `AircraftCommand` (ADR-0007), needing the `boarding` capability. It is refused unless the aircraft is stopped on the ground, and it is always guarded: it replaces what the aircraft was loading. The web app sends only a loadsheet that breaks no limit.
- The A32NX profile (v5) writes what the flyPad writes: the per-passenger and per-bag masses, a seat bit field per cabin zone (passengers already seated keep their seats), the hold targets in kg, the per-tank fuel targets in US gallons at the aircraft's fuel density (outer, inner, centre), then `A32NX_BOARDING_STARTED_BY_USR` and `A32NX_REFUEL_STARTED_BY_USR`. The aircraft then boards and refuels at the rate set on its flyPad.
- The targets are part of `CockpitState` (`loading`): they change only when written, so the read-back is the targets the aircraft now holds, within 1 kg per hold and 15 kg of fuel. Confirmed therefore means "the aircraft took the loadsheet", not "boarding is complete". `boardingActive` and `refuelActive` show the progress.

### What is on board is a separate 1 Hz sample

- `AircraftLoad` (domain) has the passengers per zone, the hold loads, the fuel, the gross weight and the aircraft's own ZFW and GW CGs. Profiles declare a `LoadMapping` beside the cockpit mapping. The SimConnect transport reads it once per second, on change, and publishes `aircraft.loadSampled`. It goes on the WS channel `aircraft.load` and `GET /api/v1/aircraft/load`.
- Fuel quantity and gross weight were kept out of the per-frame cockpit read-back on purpose: in flight they change every frame and would turn every frame into a cockpit sample.
- The page shows the aircraft's CG beside the app's computation of the same load. That makes the 0.1 % MAC criterion checkable live.

## Consequences

- ✅ The loadsheet agrees with the simulated aircraft, and a test proves it on reference loads.
- ✅ Adding an aircraft is a data module, plus a loading mapping in its profile if it can board.
- ✅ The push uses the command pipeline as is: rules, guard, lifecycle, `commands` channel.
- ⚠️ The data is the simulator's, not an airline's: there is no DOI or index, and no trim sheet. The page says nothing more than the aircraft does.
- ⚠️ The landing CG assumes a reverse-fill burn. The real A320 transfers the outer cells late, so at low fuel the landing CG is approximate (well inside the envelope in practice).
- ⚠️ The FlyByWire variable names can change (risk R2). They are verified against the installed package and isolated in `a32nx-loading.ts`.
- ⚠️ The Mock boards and refuels at fixed rates and does not burn fuel.

## Rationale

| Lens            | Rationale                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Aviation        | ZFW, TOW and LW against MZFW, MTOW, MLW and the envelopes, with the underload: the checks a real loadsheet makes. |
| UX              | Instant feedback as figures are typed; one guarded SEND; the aircraft's own CG beside the plan.                   |
| Technical       | One pure function serves the client, the server and the tests; loading reuses the read-back pipeline.             |
| Maintainability | Aircraft facts live in one data module per type; the FBW variables live in one profile file.                      |
| Scalability     | New types add a definition; a DOI/index or trim sheet can be derived from the same moments later.                 |
