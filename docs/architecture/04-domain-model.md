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

**Flight phase (Phase 8):** `FlightPhase` is the procedural phase. It needs history (e.g. taxi-out versus taxi-in) and arrives with checklists. It is a discriminated union derived in the domain from state, never read raw from the aircraft:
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

Commands are **intents**, a discriminated union validated by the domain before they reach any adapter:

```ts
type AircraftCommand =
  | { type: 'fcu.setSpeed'; value: Knots | Mach }
  | { type: 'fcu.setHeading'; value: DegreesMagnetic }
  | { type: 'fcu.setAltitude'; value: Feet; increment: 100 | 1000 }
  | { type: 'fcu.setVerticalSpeed'; value: FeetPerMinute }
  | { type: 'fcu.push'; knob: FcuKnob }   // managed
  | { type: 'fcu.pull'; knob: FcuKnob }   // selected
  | { type: 'autoflight.toggle'; button: 'AP1' | 'AP2' | 'ATHR' | 'LOC' | 'APPR' | 'EXPED' }
  | { type: 'lighting.set'; light: ExteriorLight; position: LightSwitchPosition }
  | { type: 'engine.master'; engine: 1 | 2; on: boolean } // guarded
  | { type: 'apu.master'; on: boolean } | { type: 'apu.start' }
  | { type: 'radio.setStandby'; radio: RadioId; frequency: Frequency }
  | { type: 'radio.swap'; radio: RadioId }
  | { type: 'door.toggle'; door: DoorId } | ...;
```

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
- An ENG MASTER OFF command in flight requires `guardConfirmed: true`.
- A door command is rejected when not on the ground with GS < 1 kt.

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
  flightId: FlightId;
  progress: ReadonlyMap<ChecklistId, ReadonlyMap<ItemId, ItemStatus>>;
}
```

`StatePredicate` is a declarative, serialisable predicate over `AircraftState` (e.g. `{ path: 'lighting.beacon', equals: 'on' }`). It is never arbitrary code, so checklists can be data-driven per aircraft.

## 6.9 Performance & W&B (`packages/performance`)

- `LoadPlan` → `WeightAndBalance { zfw, zfwCg, tow, towCg, lw, lwCg, violations: LimitViolation[] }`
- `CgEnvelope` is a polygon in (weight, %MAC) space; `isWithinEnvelope` is a pure point-in-polygon test.
- `TakeoffInputs` → `TakeoffResult { flex: Celsius | 'TOGA', v1, vr, v2, todr, warnings }`
- `LandingInputs` → `LandingResult { ldr per config, warnings }`

## 6.10 Online Network (`packages/vatsim`)

`Controller { callsign, facility: 'DEL'|'GND'|'TWR'|'APP'|'DEP'|'CTR'|'FSS', frequency, atis?, coverage? }`, `NetworkPilot { callsign, position, altitude, groundSpeed }`. These are normalised from the VATSIM v3 feed by the ACL.

## 6.11 Domain events

```ts
type DomainEvent =
  | { type: 'simulator.connectionChanged'; status: ConnectionStatus; source: ProviderSource }
  | { type: 'aircraft.detected'; capabilities: AircraftCapabilities }
  | { type: 'aircraft.stateSampled'; state: AircraftState }
  | { type: 'aircraft.phaseChanged'; from: FlightPhase; to: FlightPhase }
  | { type: 'command.statusChanged'; commandId: CommandId; status: CommandStatus }
  | { type: 'taxi.deviationDetected'; deviation: Deviation }
  | { type: 'taxi.holdShortApproaching'; distance: Meters }
  | { type: 'checklist.itemChanged'; checklistId: ChecklistId; itemId: ItemId; status: ItemStatus }
  | { type: 'network.snapshotUpdated'; updatedAt: Timestamp };
```

### Rationale

| Lens            | Rationale                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------- |
| Aviation        | The domain language matches the FCOM and the phraseology (FCU windows, managed/selected, HOLD SHORT, %MAC).       |
| UX              | A derived `FlightPhase` lets the UI surface the right checklist and workspace automatically.                      |
| Technical       | Branded units and discriminated unions catch errors at compile time, and exhaustive switches cover every command. |
| Maintainability | Pure contexts can be tested in isolation, and ACLs keep external churn (FBW LVAR renames) at the edge.            |
| Scalability     | Capabilities and data-driven checklists let new aircraft be added without code changes in the core.               |
