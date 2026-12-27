# ADR-0013: VNAV — computed advisory vertical profile, on the server

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Phase 6 adds VNAV (FR-NAV-10..12): the vertical profile with TOC, TOD and BOD, the constraints, the aircraft's vertical deviation, and a descent advisor that gives the V/S needed for the next constraint. The exit criterion is a computed TOD within ±2 NM of the FMS TOD on test routes, shown with an advisory label.

- **The FMS profile is only partly readable.** The live FMS link (ADR-0012) reads FBW's T/C and T/D pseudo-waypoints, but only once performance data is complete. It does not expose the path between them, the deviation, or the predicted altitude at each constraint. Imported plans (SimBrief, `.pln`) have at best SimBrief's TOC/TOD and nothing for `.pln` files.
- **A real performance model is out of scope.** The aircraft weight, the forecast winds and the cost index are not available, and FBW's predictions depend on them. Any app-side profile is an approximation, so the principle "advisory, not authoritative" (01-executive-summary §4) applies.

## Decision

- **The app computes its own profile, always labelled ADVISORY**, from the flight plan only. Where the plan source gives a T/D (FMS link or SimBrief), it is shown beside the computed one with the difference, and never replaced. The profile carries `source: 'computed'`.
- **A pure domain module, `packages/domain/src/vnav`**, next to the flight plan it is derived from (04-domain-model §6.6 names `VerticalProfileCalculator` and `DescentAdvisor` as domain services). No new package and no new layering rule.
  - `computeVerticalProfile(plan, performance)`: altitude as a function of the distance flown from the origin along the legs (the same distance the sequencer reports), sampled on a 0.1 NM grid.
    - **Climb**, forward from the runway: distance per 1,000 ft per altitude band, a level acceleration at FL100, levelling off below "at or below" SID constraints until the fix is passed.
    - **Descent**, backward from the threshold (+50 ft): 3° final approach up to the final approach fix altitude (BOD), a level intermediate approach, then the idle descent per band with a deceleration at FL100. "At or below" constraints clamp the path (earlier descent, then level until the idle path is met). "At or above" constraints raise it, with a geometric descent after the fix.
    - The flown profile is the lower of the two, capped at the cruise altitude. TOC and TOD are where it reaches and leaves cruise; on a short route they bound the highest level.
    - Each altitude constraint gets a predicted altitude and a `met` flag (100 ft tolerance).
  - `vnavStatus(profile, sample)`: phase, deviation (aircraft minus profile, positive high), distances to TOC/TOD/BOD, path V/S at the current ground speed, the next descent constraint with the required V/S and flight path angle, and the advice: `climb`, `cruise`, `descendNow`, `onPath` (±300 ft), `high`, `expedite` (> 1,000 ft high, or a required V/S steeper than −3,500 fpm), `low` (> 500 ft low), `none` on the ground and on the final approach.
  - Aircraft parameters are a `VnavPerformance` value; `A320_VNAV_PERFORMANCE` is the A32NX's (descent 2.8 / 3.0 / 3.1 NM per 1,000 ft below FL100 / to FL250 / above, 6 NM deceleration at FL100, 4 NM level before the final approach).
- **Computed on the server** by `VnavService`, like sequencing (ADR-0011), so every device shows the same profile and advice. The profile is computed once per plan. The status follows each `flightPlan.progressed` event.
- **Transport** (ADR-0005): `GET /api/v1/flight-plan/vertical-profile` returns `{ profile, unavailable }` (`noPlan`, `noRoute`, `noCruiseAltitude`). WS channel `vnav` carries the profile when it changes; `vnav.status` carries the status at 1 Hz. Contracts in `packages/shared/src/contracts/vnav.ts`.
- **Display:** Navigation › VNAV is its own page (W-4): advice banner, readouts, side view of the profile with the aircraft, the FMS T/D for comparison, and the constraints with the predicted altitudes. The computed path and markers use the **advisory** colour, never the managed magenta that belongs to the FMS. The moving map draws the computed `T/C ADV`, `T/D ADV` and `BOD ADV` beside the FMS T/C and T/D. The path can also be shown over the map in 3D ([ADR-0025](0025-vnav-path-in-3d.md)).

## Consequences

- ✅ VNAV works with every plan source, with or without the FMS link, and is testable without a simulator.
- ✅ Where the FMS gives its T/D, the pilot sees both, and the difference is computed (`reference.todDeltaNm`, tolerance ±2 NM), so the model can be checked in flight.
- ⚠️ **Still air, standard speeds, typical weight.** A strong tail wind moves the real TOD earlier by several NM. Winds can be added later as a `VnavPerformance` input.
- ⚠️ **The test references are not recorded FMS values yet.** The recorded A32NX snapshot (ADR-0012) has no T/D (performance data was not entered). The test routes use the A320 crews' descent planning cross-check (3 NM per 1,000 ft plus 10 NM to slow down) as the reference. The computed TOD is within 1.3 NM of it on all five routes, including the recorded EDDM–LFPG route. T/D values recorded from the MCDU should be added as fixtures.
- ⚠️ Selected and managed FCU altitudes (FR-NAV-11) are not shown yet: they need the autoflight state from Phase 7.

## Rationale

| Lens            | Rationale                                                                                                        |
| --------------- | ---------------------------------------------------------------------------------------------------------------- |
| Aviation        | The pilot's own cross-check (distance per 1,000 ft, deceleration) made visible, always next to the FMS T/D.      |
| UX              | One page to watch before and during the descent; clear advice in pilot words; advisory colour and label.         |
| Technical       | Pure, deterministic functions of plan + sample; a 0.1 NM grid keeps constraint handling simple and exact enough. |
| Maintainability | Aircraft parameters in one value; other aircraft add a `VnavPerformance`, not code.                              |
| Scalability     | Computed once per plan and once per sample on the server, whatever the number of devices.                        |
