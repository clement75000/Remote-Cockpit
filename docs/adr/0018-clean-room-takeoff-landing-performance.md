# ADR-0018: Takeoff and landing performance: a clean-room point-mass model, aircraft facts as data, flyPad outputs as references

- **Status:** Accepted, amended 2026-12-10 (declared distances, see Amendment 1)
- **Date:** 2026-11-22

## Context

Phase 11 delivers takeoff performance (FR-OPS-04: FLEX, V1, VR, V2, TODR), landing performance (FR-OPS-05: the landing distance per flap and braking setting, with warnings) and the "simulation use only" label with the inputs listed (FR-OPS-06). The exit criterion is to be "within published tolerance on reference cases". Risk R4 requires a licensing decision before any code: Airbus does not publish the A320 performance data (the FCOM and the PEP tool are proprietary), and the FlyByWire A32NX flyPad calculator is GPL-3.0. Four decisions are hard to reverse:

1. what may be used, given the licensing rule;
2. what kind of model computes the numbers;
3. what the "reference cases" are, given that no public reference covers the simulated aircraft;
4. where the computation runs.

## Decision

### Licensing: our model, the aircraft's facts, public rules, nobody's code or tables

- **Never used:** the flyPad calculator's code, its lookup tables or its coefficients (GPL-3.0), and FCOM/QRH tables (proprietary). No file is copied or translated from either.
- **Used as facts:** numbers that describe the installed aircraft, as ADR-0017 did for W&B. These are the wing area and span, Oswald factor and zero-lift drag from `flight_model.cfg`, the static thrust from `engines.cfg` (27,120 lbf per LEAP-1A26), and the structural weights from the W&B definition. Facts are not code, and using them makes the model fly the aircraft being simulated.
- **Used as public rules:** the CS-25 definitions. These are V2 ≥ 1.13 VS1g and ≥ 1.10 VMCA, VR ≥ 1.05 VMCA, V1 between VMCG and VR, and TODR = max(one engine out to 35 ft, 1.15 × all engines). They also include the accelerate-stop distance with a 2 s allowance, the 15 ft screen height on a wet runway, 50 % of the headwind and 150 % of the tailwind, the 2.4 % second-segment gradient for twins, and the 25 % maximum FLEX reduction (AMC 25-13). Landing uses VLS = 1.23 VS1g, VAPP = VLS + max(5 kt, ⅓ headwind) capped at +15 kt, and the in-flight factor of 1.15 on the actual landing distance. Runway conditions use the ICAO Global Reporting Format runway condition codes (RWYCC 6–1).
- **Output only:** the flyPad is used as a black box: its displayed results for given inputs are the test references (below). This is a comparison, not a derivation.
- Every result carries `SIMULATION USE ONLY - NOT FOR REAL-WORLD OPERATIONS` in the API and "SIMULATION USE ONLY · ADVISORY" on the page, and lists the inputs it was computed from.

### A point-mass model, integrated in time

- `packages/performance/src/takeoff-landing` is pure, beside W&B. The ISA atmosphere gives pressure altitude (elevation + 27 ft/hPa from QNH), density and TAS.
- Takeoff: the ground run is integrated (100 ms midpoint steps) from thrust − drag − rolling friction − slope. Thrust is static × δ^0.6 × flat-rating lapse above ISA + 15 × a Mach lapse × bleeds (packs, anti-ice). The airborne segments use fixed times at the mean ground speed. V1 is the balanced V1 (continued = stopped), bounded by VMCG and VR. FLEX is the highest whole °C that still meets TODA, ASDA, the second segment and the 25 % limit. It is found by bisection, between the flat-rated temperature (or the OAT) and ISA + 55. FLEX is refused on contaminated runways (RWYCC ≤ 4). When TOGA does not fit, the result also gives the heaviest weight that would.
- Landing: the air distance from 50 ft, a braking delay, then a roll at the autobrake deceleration (LO 1.7, MED 3.0 m/s²). The deceleration is capped by what friction, drag, the reversers (above 70 kt) and the slope can give; MAX is that limit. All six CONF × braking combinations are computed. The warnings propose the smallest change that fits.
- `PerformanceDefinition` is plain data, one module per type (`a320neo.ts`). It holds the facts, plus calibration constants for what the facts do not give: CLmax per configuration, thrust lapses, VMCG/VMCA, segment times, friction per RWYCC, crosswind limits per RWYCC. Each is commented with its origin.
- Inputs and outputs are branded units (`Kilograms`, `Meters`, `Knots`, `Celsius`, `Feet`, `Hectopascals`, `DegreesTrue`).

### References: the simulated aircraft's own flyPad, recorded by hand

- The public alternative, the Airbus "Aircraft Characteristics – Airport and Maintenance Planning" field-length charts, was not retrievable (404) and gives only field lengths, not V-speeds or FLEX. The flyPad is what an A32NX pilot compares against.
- `reference-cases.ts` holds the inputs of 6 takeoff and 4 landing cases. Each case's `expected` stays `null`, and shows as a `todo` test, until its flyPad output is recorded with its source and date. The tolerances are V-speeds ±3 kt, FLEX ±3 °C (TOGA must match), and landing distances ±7 %.
- The calibration constants are tuned to the recorded cases, never the physics. The behaviour tests (monotonic in weight, length, altitude, wind, condition; the regulatory minimums) keep the model physical while it is tuned.

### Computed on the client and on the server

- The web client computes on every change with the pure package, as W&B does (ADR-0017). It renders through `useDeferredValue`, because one takeoff takes about 30 ms on a desktop (the FLEX bisection), more on a tablet. `POST /api/v1/performance/takeoff` and `POST /api/v1/performance/landing` run the same code through the same contract adapters (`computeTakeoffDto`, `computeLandingDto`) for other clients.
- The entries are client drafts (Zustand, persisted, `rc-performance`). FROM FLIGHT fills them from the plan's runway, the airport layout (length and true heading of that runway end), the METAR (steady wind; a variable wind is taken as a tailwind; rain → RWYCC 5, snow → RWYCC 3), and the weight (the W&B loadsheet's TOW/LW, or the aircraft's gross weight). It lists what came from where.
- Nothing is written to the FMS: the pilot types the speeds into the MCDU (07-user-flows).

## Consequences

- ✅ No GPL or proprietary material in the codebase; the model is ours and explained.
- ✅ A new aircraft is a data module; the physics is shared.
- ✅ The exit criterion becomes checkable against what the simmer actually compares with.
- ⚠️ **Phase 11 is not closed until the flyPad references are recorded** and the model is tuned within tolerance. Until then the A32NX constants are physically plausible, not validated.
- ⚠️ OSM runway lengths are the whole runway, not the declared TORA/LDA. The page asks the pilot to check the chart. Clearway, stopway and displaced threshold are pilot entries (Amendment 1); the airport data does not carry them yet.
- ⚠️ Simplifications: no V2/VS optimisation (Airbus raises V2 when climb-limited), no obstacle, tyre-speed or brake-energy limits, no improved climb, no contaminant drag beyond rolling friction, no CG effect.
- ⚠️ The FlyByWire flyPad can change between releases; each reference records the A32NX version it was read on.

## Amendment 1 (2026-12-10): declared distances and the runway margin diagram

Issue #115 asked for a runway view of the margins. Drawing it honestly needs the declared distances, which the first version did not have: it took TORA as TODA and ASDA, and the entered length as the LDA.

### Decision

- The runway entry gains three optional lengths, each 0 when absent, so existing requests and stored drafts keep their results:
  - **clearway** (takeoff): TODA = TORA + clearway. The clearway credited is capped at half the TORA, the usual operating rule for clearway credit.
  - **stopway** (takeoff): ASDA = TORA + stopway.
  - **displaced threshold** (landing): the entered length is the runway from its start, and LDA = length − displaced threshold.
    The pilot enters the lengths of the clearway and stopway, as charts print them, rather than TODA and ASDA, so a declared distance can never be shorter than the TORA.
- Takeoff is possible when TODR ≤ TODA, ASDR ≤ ASDA and the **takeoff run required** TORR ≤ TORA (CS-25.113(c)), besides the second segment. TORR is the larger of: one engine out, to the midpoint between liftoff and 35 ft (dry) or to 15 ft (wet); and 115 % of the all-engines distance to the midpoint between liftoff and 35 ft. Without a clearway, TORR ≤ TODR, so the results are unchanged.
- The margin is the smallest of TODA − TODR, ASDA − ASDR and TORA − TORR (takeoff), and LDA − LDR (landing). FLEX and the limit weight use the same test.
- V1 stays balanced. With a stopway or a clearway the real optimum is an unbalanced V1, which this model does not search for. It is conservative.
- The results also give what the diagram draws: TODA, ASDA, TORR and the all-engines liftoff distance (takeoff), and the LDA and the air distance from 50 ft to touchdown (landing). Contract fields are added, none removed.
- The web page draws these on a runway diagram beside the result (a third column when the page is wide enough), with a text summary for screen readers. Aviation status colours mean only within (green) or exceeded (red), and every bar is also written out.

### Consequences

- ✅ Runways with a stopway, a clearway or a displaced threshold get their real limits.
- ⚠️ The values are typed from the chart: the OSM airport data does not carry declared distances, and FROM FLIGHT sets them to 0 when it fills another runway.
- ⚠️ The reference cases have no clearway, stopway or displaced threshold. Behaviour tests cover the new limits until flyPad references with them are recorded.

## Rationale

| Lens            | Rationale                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| Aviation        | The CS-25 structure (balanced V1, factored distances, second segment, FLEX limits) is what real numbers obey. |
| UX              | Prefilled from the flight, recomputed as typed, the MCDU numbers large; every result labelled.                |
| Technical       | One pure model for client, server and tests; time integration handles wind, slope and thrust lapse together.  |
| Maintainability | Facts and calibration in one data module per type, each value with its origin; physics in small functions.    |
| Licensing       | Black-box comparison only; R4 is handled without any third-party code or tables.                              |
