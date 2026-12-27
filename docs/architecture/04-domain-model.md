# 04 — Domain Model

> Deliverable covered: **(6) Domain Model**

The domain is split into **bounded contexts**. Each one owns its language and invariants and is implemented as pure TypeScript: no I/O and no framework imports.

## 6.1 Context map

```mermaid
flowchart LR
  subgraph Kernel["Shared Kernel (packages/domain)"]
    U[Units & Geo]
    AS[Aircraft State]
    FP[Flight Plan]
    CAP[Aircraft Capabilities]
  end
  FD[Flight Deck Control<br/>commands & read-back] --> AS
  FD --> CAP
  NAV[Navigation<br/>map · VNAV] --> AS
  NAV --> FP
  GND[Airport & Taxi<br/>packages/maps/core] --> U
  GND --> AS
  CHK[Checklist<br/>packages/checklist] --> AS
  PERF[Performance & W&B<br/>packages/performance] --> U
  NET[Online Network<br/>packages/vatsim] --> U
  NET -.ACL.-> GND
```

- **Shared Kernel:** units, geo, aircraft state, flight plan and capabilities. Every context uses these and changes to them are deliberate.
- **Anti-Corruption Layers (ACL):** each adapter translates external models (SimConnect SimVars, VATSIM JSON, OSM tags) into domain types. External names never leak into the core.

## 6.2 Shared kernel: value objects

Units are **branded types**, so feet and metres cannot be mixed by accident:

```ts
type Brand<T, B extends string> = T & { readonly __brand: B };
type Feet = Brand<number, 'Feet'>;
type Knots = Brand<number, 'Knots'>;
type Kilograms = Brand<number, 'Kilograms'>;
type DegreesTrue = Brand<number, 'DegreesTrue'>;
type DegreesMagnetic = Brand<number, 'DegreesMagnetic'>;
type NauticalMiles = Brand<number, 'NauticalMiles'>;
type Hectopascals = Brand<number, 'Hectopascals'>;
type Celsius = Brand<number, 'Celsius'>;
type PercentMac = Brand<number, 'PercentMac'>;

interface GeoPoint {
  readonly lat: number;
  readonly lon: number;
} // WGS84, degrees
type Altitude =
  | { readonly kind: 'feet'; readonly value: Feet }
  | { readonly kind: 'flightLevel'; readonly value: number }; // FL350
```

## 6.3 Aircraft State (read model)

```mermaid
classDiagram
  class AircraftState {
    +AircraftIdentity identity
    +Timestamp sampledAt
    +PositionState position
    +AutoflightState autoflight
    +LightingState lighting
    +EngineState[] engines
    +ApuState apu
    +RadioState radios
    +DoorState[] doors
    +FlightPhase phase
  }
  class PositionState { GeoPoint position; Feet altitudeMsl; Feet altitudeAgl; DegreesTrue heading; DegreesTrue track; Knots groundSpeed; Knots ias; number mach; FeetPerMinute verticalSpeed; boolean onGround }
  class AutoflightState { FcuWindow speed; FcuWindow heading; FcuWindow altitude; FcuWindow verticalSpeed; boolean ap1; boolean ap2; boolean athr; boolean loc; boolean appr; boolean exped; LateralMode lateral; VerticalMode vertical }
  class FcuWindow { number|null value; 'managed'|'selected' mode; boolean dashed }
  AircraftState --> PositionState
  AircraftState --> AutoflightState
  AutoflightState --> FcuWindow
```

**Flight regime (Phase 1):** `FlightRegime` = `'parked' | 'taxi' | 'groundRoll' | 'climb' | 'level' | 'descent'`.

- `classifyFlightRegime` derives it from a single position sample, with no history.
- Thresholds: GS 1 kt and 40 kt on the ground; ±500 fpm in the air.
- It drives the status-strip regime label.

**Detected aircraft:** `DetectedAircraft` = identity + capabilities, published with `aircraft.detected`.

**Flight phase (Phase 8, ADR-0015):** `FlightPhase` is the procedural phase. It needs history (e.g. taxi-out versus taxi-in), so it is derived by a pure tracker, `advanceFlightPhase(tracker, sample)`, from the position samples plus flaps and parking brake when the cockpit is read. It is never read raw from the aircraft:
`'preflight' | 'taxiOut' | 'takeoff' | 'climb' | 'cruise' | 'descent' | 'approach' | 'landing' | 'taxiIn' | 'parked'`.

## 6.4 Aircraft Capabilities (extensibility seam)

```ts
type Capability =
  | 'fcu'
  | 'autopilot'
  | 'lighting'
  | 'engines'
  | 'apu'
  | 'radios'
  | 'doors'
  | 'pushback'
  | 'groundServices'
  | 'elecSystem'
  | 'fuelSystem'
  | 'hydSystem'
  | 'bleedSystem'
  | 'pressSystem'
  | 'mcdu'
  | 'boarding'
  | 'flightPlanSync'
  | 'vnavProfile';

interface AircraftCapabilities {
  readonly aircraftType: AircraftTypeId; // 'FBW_A32NX' | 'FBW_A380X' | ...
  readonly capabilities: ReadonlySet<Capability>;
  readonly limits: AircraftLimits; // MTOW, MLW, MZFW, VMO, MMO, ALT range
}
```

## 6.5 Flight Deck Control: commands

Commands are **intents**, a discriminated union validated by the domain before they reach any adapter. Each one states the desired state, never a toggle (`packages/domain/src/cockpit/commands.ts`). The read model is `CockpitState` (FCU windows and annunciators, lights, engines, APU, fire, radios, ground); the read-back of a command is the domain predicate `expectedReadback(command, baseline)` over it, the same for every aircraft ([ADR-0014](../adr/0014-flight-deck-commands.md)). Phase 7 union:

```ts
type AircraftCommand =
  | { type: 'fcu.setSpeed'; speed: Knots }
  | { type: 'fcu.setMach'; mach: Mach }
  | { type: 'fcu.setSpeedUnit'; unit: 'kt' | 'mach' }
  | { type: 'fcu.setHeading'; heading: DegreesMagnetic }
  | { type: 'fcu.setAltitude'; altitude: Feet }
  | { type: 'fcu.setVerticalSpeed'; verticalSpeed: FeetPerMinute }
  | { type: 'fcu.setFlightPathAngle'; flightPathAngle: FlightPathAngle } // TRK-FPA mode
  | { type: 'fcu.push'; knob: FcuKnob } // managed (V/S: level off)
  | { type: 'fcu.pull'; knob: FcuKnob } // selected
  | {
      type: 'autoflight.set';
      button: 'ap1' | 'ap2' | 'athr' | 'loc' | 'appr' | 'exped' | 'fd';
      on: boolean;
    }
  | { type: 'lighting.set'; light: LightId; position: LightPosition }
  | { type: 'engine.master'; engine: 1 | 2; on: boolean } // guarded
  | { type: 'engine.mode'; mode: 'crank' | 'norm' | 'ignStart' }
  | { type: 'apu.master'; on: boolean }
  | { type: 'apu.start' }
  | { type: 'apu.bleed'; on: boolean }
  | { type: 'fire.pushButton'; zone: 'eng1' | 'eng2' | 'apu'; released: boolean } // guarded
  | { type: 'radio.setStandby'; radio: RadioId; frequency: Kilohertz }
  | { type: 'radio.swap'; radio: RadioId }
  | { type: 'transponder.setCode'; code: string }
  | { type: 'ground.parkingBrake'; on: boolean }
  | { type: 'door.set'; door: 'main' | 'catering' | 'cargo'; open: boolean }
  // Calls the vehicle or sends it away (flyPad SERVICES); confirmed once the simulator takes it.
  | { type: 'groundService.toggle'; service: 'jetway' | 'gpu' | 'baggage' | 'catering' }
  // Pushback tug (Airport › SERVICES › PUSHBACK). Calling needs the aircraft stopped on the
  // ground; speed and steering need the tug attached. Factors are -1 … 1, as the flyPad sliders:
  // speed negative = push back, 0 = stop; steering negative = left.
  | { type: 'pushback.tug'; attached: boolean } // read-back: PUSHBACK STATE
  | { type: 'pushback.speed'; factor: number } // read-back: within 0.005
  | { type: 'pushback.steer'; factor: number };
```

`GroundState.tug` holds the tug's read-back: `status` (`none` → `inTransit` → `attached`, the
flyPad's rule: `PUSHBACK ATTACHED` against the NW STRG DISC memo), whether the aircraft's
pushback system is enabled, and both commanded factors. The A32NX profile drives the FBW
pushback system (`A32NX_PUSHBACK_SPD_FACTOR` / `_HDG_FACTOR`), which replaces the simulator's
own tug movement; calling and releasing use the simulator's `TOGGLE_PUSHBACK` and `PUSHBACK WAIT`.

**Lifecycle (aggregate `CommandExecution`):**

```mermaid
stateDiagram-v2
  [*] --> Validated: domain validation OK
  [*] --> Rejected: invariant violated (e.g. ALT > 49000)
  Validated --> Pending: sent to provider
  Pending --> Confirmed: read-back matches expected
  Pending --> Failed: timeout (1 s) / provider error
  Confirmed --> [*]
  Failed --> [*]
  Rejected --> [*]
```

**Invariants (examples):**

- FCU ALT is in 100 ft steps, between 100 and 49,000 ft.
- FCU SPD is 100–399 kt, or Mach 0.10–0.99.
- Guarded commands require `guardConfirmed: true` (`commandGuard`): ENG MASTER, fire pushbuttons, APU MASTER OFF, RAM AIR (both ways, under its guard on the panel; the web lifts that guard with a first press before any press is sent), doors, parking brake above 5 kt, emergency squawks. ENG MASTER OFF in flight is a warning.
- A door command is rejected unless stopped on the ground (GS < 1 kt), and while the door moves.
- APU START is rejected with the APU MASTER off. A knots speed is rejected while the window shows Mach, and the reverse.
- COM frequencies are 8.33 kHz channel names from 118.000 to 136.990 MHz. NAV frequencies are 108.00 to 117.95 MHz in 50 kHz steps. Squawks are four octal digits.
- A pending command fails (`SUPERSEDED`) when a newer command acts on the same control.

## 6.6 Flight Plan & VNAV

```mermaid
classDiagram
  class FlightPlan { FlightPlanId id; Airport origin; Airport destination; Leg[] legs; int activeLegIndex; ProcedureRef sid; ProcedureRef star; ProcedureRef approach }
  class Leg { Waypoint to; LegType type; Constraint[] constraints; NauticalMiles distance; DegreesTrue course }
  class Constraint
  class VerticalProfile { ProfilePoint[] points; ProfileMarker toc; ProfileMarker tod; ProfileMarker bod; source: 'aircraft'|'computed' }
  FlightPlan --> Leg
  Leg --> Constraint
  VerticalProfile ..> FlightPlan : derived from
```

```ts
type Constraint =
  | { kind: 'altAt'; altitude: Altitude }
  | { kind: 'altAtOrAbove'; altitude: Altitude }
  | { kind: 'altAtOrBelow'; altitude: Altitude }
  | { kind: 'altWindow'; lower: Altitude; upper: Altitude }
  | { kind: 'speedAtOrBelow'; speed: Knots };
```

**Implementation (Phase 5, [ADR-0011](../adr/0011-flight-plan-sources-and-sequencing.md)):**

- `buildFlightPlan` (in `packages/domain/src/flight-plan`) computes leg courses and distances and names the SID/STAR from source waypoints.
- `sequenceFlightPlan` gives the active leg, with fly-by turn anticipation and forward resynchronisation, plus the distance and time to the next waypoint, cross-track and the distance to go.
- Quantities are unit-suffixed plain numbers (`distanceNm`, `altitudeFt`), because the plan crosses the wire unchanged.

The domain services `VerticalProfileCalculator` and `DescentAdvisor` are pure functions of (plan, state, aircraft parameters). Results are tagged `source: 'computed'` and shown as **advisory**.

**Implementation (Phase 6, [ADR-0013](../adr/0013-vnav-computed-advisory-profile.md)), `packages/domain/src/vnav`:**

- `computeVerticalProfile(plan, performance)` returns a `VerticalProfile`: break points of altitude against the distance from the origin, TOC, TOD and BOD markers (distance, altitude, position), a predicted altitude and `met` flag per altitude constraint, and a `reference` comparing the TOD with the plan source's T/D (FMS link or SimBrief) within `TOD_TOLERANCE_NM` (2 NM).
- `vnavStatus(profile, sample)` returns a `VnavStatus`: phase, vertical deviation, distances to TOC/TOD/BOD, path V/S, the next descent constraint with the required V/S and FPA, and the `DescentAdvice`.
- `VnavPerformance` holds the aircraft parameters (`A320_VNAV_PERFORMANCE` for the A32NX). Quantities are branded units (`Feet`, `NauticalMiles`, `FeetPerMinute`).

## 6.7 Airport & Taxi (`packages/maps/core`)

```mermaid
classDiagram
  class Airport { Icao icao; GeoPoint reference; Runway[] runways; Taxiway[] taxiways; Stand[] stands; HoldingPoint[] holdingPoints; Hotspot[] hotspots }
  class TaxiGraph { Node[] nodes; Edge[] edges }
  class Edge { NodeId from; NodeId to; TaxiwayName name; Meters length; LineString geometry }
  class TaxiInstruction { TaxiwayName[] via; RunwayDesignator? holdShort; RunwayDesignator? crossRunways }
  class TaxiRoute { Edge[] edges; HoldingPoint? holdShortPoint; Meters totalLength }
  class TaxiProgress { Meters remaining; Meters crossTrackError; boolean onRoute; TaxiwayName? currentTaxiway; Deviation? deviation }
  Airport --> TaxiGraph : builds
  TaxiInstruction --> TaxiRoute : resolved against TaxiGraph
  TaxiRoute --> TaxiProgress : tracked with PositionState
```

**Implementation notes (Phase 3):**

- `buildAirport(source)` turns provider data into the `Airport`. It names runway ends by matching the magnetic designators to the true centreline direction, links each holding point to the runway it protects (≤ 200 m), applies ICAO default widths, and reports data quality (taxi-graph components, unnamed taxiways) instead of hiding it.
- `buildTaxiGraph` derives topology from shared vertices (coordinates matched to 1e-7°), which is how OSM and AMDB model intersections. It is therefore provider-independent.
- `locateOnAirport(airport, position, heading)` answers runway / stand / taxiway / apron, with the centreline offset. Local geometry uses a gnomonic projection centred on the aircraft, so great-circle centrelines are straight and the computation adds no measurable error.
- The `Airport` crosses the wire unchanged, so lengths are unit-suffixed plain numbers (`widthM`, `elevationFt`). A contract test keeps it in sync with `airportDtoSchema`.

**Taxi assistant (Phase 4, [ADR-0010](../adr/0010-taxi-assistant.md)):** `parseTaxiInstruction` → `resolveTaxiRoute` (Dijkstra over node × position in the VIA list) → `trackTaxiProgress` (alerts). All three are pure; the tablet runs the tracker on every position sample.

**Domain services:**

- `TaxiInstructionParser`: phraseology → `TaxiInstruction` | `ParseError`.
- `TaxiRouteResolver`: shortest path that follows the named taxiways in order.
- `TaxiProgressTracker`: map-matching, cross-track error and deviation detection.

## 6.8 Checklist (`packages/checklist`)

```ts
interface ChecklistDefinition {
  id: ChecklistId;
  title: string;
  phase: FlightPhase;
  items: ChecklistItemDefinition[];
}
interface ChecklistItemDefinition {
  id: ItemId;
  challenge: string;
  response: string;
  sensor?: StatePredicate;
}
type ItemStatus = 'pending' | 'checked' | 'sensedComplete' | 'skipped';
interface ChecklistSession {
  flightId: string;
  startedAt: Timestamp;
  /** Only items that are not pending; serialisable as is. */
  progress: Readonly<Record<ChecklistId, Readonly<Record<ItemId, ItemStatus>>>>;
}
```

`StatePredicate` is a declarative, serialisable predicate over `{ cockpit: CockpitState, position }`: `equals`, `oneOf` or `between` on a dotted path, combined with `all` / `any` (e.g. `{ kind: 'equals', path: 'cockpit.lighting.beacon', value: 'on' }`). It is never arbitrary code, so checklists are data per aircraft. A path the state does not provide is "unknown": the item is checked by hand.

Only the **due** checklist senses: the first incomplete one, in reading order, of the current phase or a later one. It senses live until complete, then freezes (ADR-0015).

## 6.9 Performance & W&B (`packages/performance`)

Weight & balance is delivered in Phase 10 ([ADR-0017](../adr/0017-weight-and-balance-loadsheet.md)):

- `WeightBalanceDefinition` is data per aircraft type and weight variant: DOW and its arm, MAC, structural limits (MZFW, MTOW, MLW, MRW), cabin zones (seats), holds (compartment, max load), tanks (capacity, fill rank) with their balance arms (metres aft of the datum), the `zeroFuel`, `takeoff` and `landing` CG envelopes, and standard masses. The A320-251N WV055 (`a320neo.ts`) uses the simulated A32NX's own figures.
- `LoadPlan { passengers per zone, passengerMass, cargo per hold (baggage included), blockFuel, taxiFuel, tripFuel }` → `computeLoadsheet` → `Loadsheet { zeroFuel, ramp, takeoff, landing: { weight, cg: PercentMac }, takeoffFuel, landingFuel, payload, underload, limitedBy, violations }`. Violations: `overweight`, `cgOutOfLimits`, `seatsExceeded`, `holdOverloaded`, `fuelOverCapacity`, `fuelBelowRequired`; `describeViolation` gives the sentence for the pilot.
- `buildLoadPlan(definition, LoadEntries)` seats passengers in proportion to the zones, spreads baggage over every hold by capacity and freight over its compartment. `distributeFuel` fills tanks by rank.
- `CgEnvelope` is a polygon in (weight, %MAC) space; `isWithinEnvelope` is a pure point-in-polygon test (on the edge is within), `cgLimitsAt` gives the forward and aft limits at a weight.
- Domain: `AircraftLoad { passengers, passengerMass, cargo, fuel, grossWeight, zeroFuelCg, grossWeightCg }` is what the aircraft carries (`aircraft.loadSampled`, 1 Hz); `CockpitState.loading` holds the loadsheet targets and whether boarding and refuelling run; the command `loading.loadsheet` loads a plan (capability `boarding`, stopped on the ground, guarded).
  Takeoff and landing performance is delivered in Phase 11 ([ADR-0018](../adr/0018-clean-room-takeoff-landing-performance.md)), a clean-room point-mass model:

- `PerformanceDefinition` is data per aircraft type: wing geometry and drag, `confs` (CLmax, flap drag, ground lift per CONF 1+F/2/3/FULL), thrust (static per engine, flat rating, lapses, bleeds, reverse), VMCG/VMCA, segment times, autobrake decelerations, `runwayConditions` per RWYCC 6–1 (braking and rolling friction, crosswind limit, FLEX allowed) and limits. `A320NEO_PERFORMANCE` uses the A32NX's own facts plus calibration constants.
- `RunwayEntry { length, headingTrue, elevation, slopePercent, condition: RunwayConditionCode }`, `SurfaceWeather { windDirectionTrue, windSpeed, oat, qnh }`; `conditionsOf` gives `{ pressureAltitude, isaDeviation, headwind, crosswind }`.
- `TakeoffInputs { weight, conf, runway, weather, antiIce, packs }` → `computeTakeoff` → `TakeoffResult { thrust: 'FLEX'|'TOGA', flex: Celsius | 'TOGA', v1, vr, v2, todr, asdr, margin, thrustReduction, secondSegmentGradient, limitWeight, possible, warnings }`.
- `LandingInputs { weight, conf: '3'|'FULL', braking: 'LO'|'MED'|'MAX', reversers, runway, weather }` → `computeLanding` → `LandingResult { selected, table (every CONF × braking: vls, vapp, distance, required = 1.15 × distance, fits, brakingLimited), margin, possible, warnings }`.
- `PerformanceWarning`: `overweight`, `runwayTooShort` (with the TOGA limit weight), `climbLimited`, `tailwind`, `crosswind`, `flexNotAllowed`, `outsideEnvelope`, `landingDistance` (with the smallest change that fits), `autobrakeLimited`; `describeWarning` gives the sentence. `computeTakeoffDto` / `computeLandingDto` adapt the shared contracts for the API and the web client.

## 6.10 Online Network (`packages/vatsim`)

Network types live in `packages/domain/src/network` (pure); the VATSIM ACLs are in `packages/vatsim` (ADR-0016).

- `NetworkSnapshot { updatedAt, pilots, controllers, atis, prefiles }`, normalised from the VATSIM v3 feed by the ACL.
- `NetworkController { callsign, facility: 'DEL'|'GND'|'TWR'|'APP'|'DEP'|'CTR'|'FSS', frequency, rating, info }`, `NetworkAtis { callsign, frequency, code, lines }`, `NetworkPilot { cid, callsign, position, altitudeFt, groundSpeedKt, transponder, flightPlan }`, `NetworkFlightPlan { departure, arrival, alternate, cruiseAltitude, route, assignedSquawk, … }`.
- `AirspaceReference { airports, sectors, uirs, boundaries }` (VATSpy) → `AirspaceIndex`; `groupStations()` → `StationPicture { airports: AirportStations[], enroute: EnrouteStation[] }`.
- `pilotSession(snapshot, cid)` → `PilotSession { status: 'flying'|'controlling'|'prefiled'|'offline', … }`.

## 6.10b Weather (`packages/domain/src/weather`)

`parseMetar(raw, now)` → `Metar { station, observedAt, wind, visibility, cavok, weather, clouds, temperatureC, dewpointC, qnhHpa, altimeterInHg, ceilingFt, flightCategory, trend }`. Unknown groups are skipped; the raw report is kept.

## 6.11 Domain events

```ts
type DomainEvent =
  | { type: 'simulator.connectionChanged'; status: ConnectionStatus; source: ProviderSource }
  | { type: 'aircraft.detected'; capabilities: AircraftCapabilities }
  | { type: 'aircraft.stateSampled'; state: AircraftState }
  | { type: 'aircraft.phaseChanged'; phase: FlightPhase | null }
  | { type: 'command.statusChanged'; commandId: CommandId; status: CommandStatus }
  | { type: 'taxi.deviationDetected'; deviation: Deviation }
  | { type: 'taxi.holdShortApproaching'; distance: Meters }
  | { type: 'checklist.sessionChanged'; flightId: string } // session read from the service
  | { type: 'network.snapshotUpdated'; updatedAt: Timestamp | null }; // data read from the network service
```

### Rationale

| Lens            | Rationale                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Aviation        | The domain language matches the FCOM and the phraseology (FCU windows, managed/selected, HOLD SHORT, %MAC).       |
| UX              | A derived `FlightPhase` lets the UI surface the right checklist and workspace automatically.                      |
| Technical       | Branded units and discriminated unions catch errors at compile time, and exhaustive switches cover every command. |
| Maintainability | Pure contexts can be tested in isolation, and ACLs keep external churn (FBW LVAR renames) at the edge.            |
| Scalability     | Capabilities and data-driven checklists let new aircraft be added without code changes in the core.               |
