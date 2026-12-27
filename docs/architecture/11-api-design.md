# 11 — API Design

> Deliverable covered: **(15) API Design**

**Principles:**

- **REST for queries and commands, WebSocket for events.** One WS connection per client.
- **Versioned:** `/api/v1`. Breaking changes require `/api/v2`, with both served during a transition.
- **Contracts are code:** every DTO is a zod schema in `packages/shared/src/contracts`. TypeScript types are inferred from the schemas, so client and server cannot drift apart.
- **Intent-based commands:** clients cannot write arbitrary simulator variables ([ADR-0007](../adr/0007-intent-commands-with-readback.md)).

## 15.1 REST endpoints

| Method | Path                                       | Purpose                                                     | Ph  |
| ------ | ------------------------------------------ | ----------------------------------------------------------- | --- |
| GET    | `/api/v1/health`                           | Process + provider health (`provider`, `status`, `version`) | 0   |
| POST   | `/api/v1/pairing`                          | Exchange a pairing code for a device token                  | 1   |
| GET    | `/api/v1/aircraft`                         | Identity + capabilities of the active aircraft              | 1   |
| GET    | `/api/v1/aircraft/state`                   | Latest `AircraftState` snapshot (bootstrap before WS)       | 1   |
| GET    | `/api/v1/aircraft/autoflight`              | FCU windows and annunciators read back (bootstrap)          | 7   |
| GET    | `/api/v1/aircraft/systems`                 | Lights, engines, APU, fire, radios, ground (bootstrap)      | 7   |
| POST   | `/api/v1/commands`                         | Submit an `AircraftCommand` → `202 {commandId, status}`     | 7   |
| GET    | `/api/v1/commands`                         | Recent commands (newest change first) + round-trip p50/p95  | 7   |
| GET    | `/api/v1/commands/:id`                     | Command status                                              | 7   |
| GET    | `/api/v1/map/sources`                      | Base-map tiles and terrain set on the server (ADR-0006)     | 2   |
| GET    | `/api/v1/airports/:icao`                   | Airport layout (runways, taxiways, stands, …)               | 3   |
| GET    | `/api/v1/airports/nearest?lat=&lon=`       | Nearest airport with an ICAO code (≤ 10 km), or `null`      | 3   |
| POST   | `/api/v1/airports/:icao/taxi-route`        | Resolve `{instruction}` → `TaxiRoute`                       | 4   |
| GET    | `/api/v1/flight-plan`                      | Active flight plan                                          | 5   |
| POST   | `/api/v1/flight-plan/simbrief`             | Load the pilot's latest SimBrief OFP (`username`/`userId`)  | 5   |
| POST   | `/api/v1/flight-plan/plan-file`            | Load an MSFS `.pln` file (`content`)                        | 5   |
| DELETE | `/api/v1/flight-plan`                      | Clear the active plan                                       | 5   |
| GET    | `/api/v1/flight-plan/vertical-profile`     | Computed vertical profile (advisory) + why none             | 6   |
| GET    | `/api/v1/checklists`                       | The aircraft's normal checklists (which items sense)        | 8   |
| GET    | `/api/v1/checklists/session`               | Checklist progress for the current flight, phase, due       | 8   |
| PUT    | `/api/v1/checklists/session/:id/items/:id` | Set an item `{status: pending \| checked \| skipped}`       | 8   |
| DELETE | `/api/v1/checklists/session/:checklistId`  | Reset one checklist                                         | 8   |
| DELETE | `/api/v1/checklists/session`               | New flight: every checklist pending                         | 8   |
| GET    | `/api/v1/network`                          | Network feed status (`idle`/`ok`/`stale`/`unavailable`/…)   | 9   |
| GET    | `/api/v1/network/controllers?near=lat,lon` | Online ATC by airport (nearest first) and en-route sectors  | 9   |
| GET    | `/api/v1/network/coverage`                 | Coverage: sector outlines, approach circles (`[lon, lat]`)  | 9   |
| GET    | `/api/v1/network/traffic?near=&radiusNm=`  | Network pilots around a position (≤ 300 NM)                 | 9   |
| GET    | `/api/v1/network/members/:cid`             | What the network shows of the pilot's CID                   | 9   |
| GET    | `/api/v1/weather/metar?ids=LFPG,EGLL`      | Live METARs, raw and decoded (1 to 12 stations)             | 9   |
| GET    | `/api/v1/aircraft/load`                    | What the aircraft carries: PAX, holds, fuel, weights, CG    | 10  |
| POST   | `/api/v1/weight-balance/compute`           | Loadsheet of the pilot's entries, with its violations       | 10  |
| POST   | `/api/v1/performance/takeoff`              | Takeoff: FLEX/TOGA, V1/VR/V2, TODR/ASDR, warnings           | 11  |
| POST   | `/api/v1/performance/landing`              | Landing: VLS/VAPP, distance per CONF × braking, warnings    | 11  |
| GET    | `/api/v1/weather/taf?ids=…`                | TAF, winds aloft                                            | 12  |
| GET    | `/api/v1/ofp`                              | SimBrief OFP                                                | 12  |

**Error model** (RFC 9457 Problem Details):

```json
{
  "type": "https://remote-cockpit.dev/problems/command-rejected",
  "title": "Command rejected",
  "status": 422,
  "detail": "FCU altitude must be between 100 and 49000 ft",
  "code": "FCU_ALT_OUT_OF_RANGE"
}
```

Airport endpoints answer `400 INVALID_ICAO` / `INVALID_POSITION`, `404 AIRPORT_NOT_FOUND`,
`503 AIRPORT_DATA_UNAVAILABLE` (provider down and nothing cached) and `502 AIRPORT_DATA_INVALID`.
A layout served from an expired cache while the provider is down carries `stale: true`.

`POST /api/v1/airports/:icao/taxi-route` takes `{ instruction, from: { lat, lon } }` and returns `{ route }`, with the read-back, path, legs, limit and runway crossings. It answers `422 TAXI_INSTRUCTION_INVALID` (clearance not understood) or `422 TAXI_ROUTE_NOT_FOUND` (unknown taxiway, aircraft off the network, limit not found, no route in that order). The `detail` field is a sentence for the pilot. See [ADR-0010](../adr/0010-taxi-assistant.md).

Flight plan imports answer `404 SIMBRIEF_PILOT_NOT_FOUND`, `503 FLIGHT_PLAN_SOURCE_UNAVAILABLE`, `502 FLIGHT_PLAN_SOURCE_INVALID` or `422 PLAN_FILE_INVALID`. The plan and its sequencing are pushed on the WS channels `flightPlan` and `flightPlan.progress` (1 Hz). See [ADR-0011](../adr/0011-flight-plan-sources-and-sequencing.md).

`GET /api/v1/flight-plan/vertical-profile` returns `{ profile, unavailable }`: the computed profile of the active plan, or `null` with `noPlan`, `noRoute` or `noCruiseAltitude`. The profile is pushed on the WS channel `vnav` when the plan changes; the deviation and descent advice on `vnav.status` (1 Hz). See [ADR-0013](../adr/0013-vnav-computed-advisory-profile.md).

**Online network and weather (Phase 9, [ADR-0016](../adr/0016-vatsim-public-data-and-cid-tracking.md)).** Network routes answer `400 INVALID_POSITION` / `INVALID_CID`, `503 NETWORK_UNAVAILABLE` (no picture yet; `detail` says why) or `503 NETWORK_DISABLED` (`RC_NETWORK=none`). The METAR route answers `400 INVALID_STATION`, `503 WEATHER_UNAVAILABLE` or `503 WEATHER_DISABLED`. Member names and other members' CIDs are never sent.

**Weight & balance (Phase 10, [ADR-0017](../adr/0017-weight-and-balance-loadsheet.md)).** `POST /api/v1/weight-balance/compute` takes `{ aircraftType?, passengers, passengerMass, baggageMass, freight: { forward, aft }, blockFuel, taxiFuel, tripFuel }` (kg) and returns the loadsheet: the plan per station, ZFW/ramp/TOW/LW with CGs, fuel figures, underload and `violations: { kind, message }[]`. It answers `400 INVALID_REQUEST`, `409 NO_AIRCRAFT` (no type given and none detected) or `404 NO_WEIGHT_BALANCE_DATA`. The web client computes the same loadsheet locally. The loadsheet targets are part of `aircraft.systems` (`loading`); the push is the command `loading.loadsheet` (guarded, `NOT_STOPPED_ON_GROUND`, `LOAD_OUT_OF_RANGE`). The flight plan carries `plannedLoad` (kg) from the SimBrief OFP.

**Enhanced EFB (Phase 12, [ADR-0020](../adr/0020-briefings-from-ofp-and-weather.md)).** SimBrief plans also carry `ofp`: fuel and weights (kg), cost index, times (ms), average wind component, transition altitude and level per airport, and the METAR/TAF texts of the OFP (`null` for other sources and for older saved plans). There is no briefing endpoint: the web client builds the briefings from the plan and `GET /api/v1/weather/metar`.

**Performance (Phase 11, [ADR-0018](../adr/0018-clean-room-takeoff-landing-performance.md)).** `POST /api/v1/performance/takeoff` takes `{ aircraftType?, weightKg, conf: '1+F'|'2'|'3', runway: { lengthM, clearwayM?, stopwayM?, displacedThresholdM?, headingTrue, elevationFt, slopePercent, condition: 6…1 }, weather: { windDirectionTrue, windSpeedKt, oatC, qnhHpa }, antiIce?, packs? }`. It returns `{ label, inputs, thrust, flexC, v1Kt, vrKt, v2Kt, todrM, asdrM, torrM, liftoffM, todaM, asdaM, marginM, thrustReduction, secondSegmentGradient, limitWeightKg, possible, pressureAltitudeFt, isaDeviationC, headwindKt, crosswindKt, warnings: { kind, message }[] }`. `POST /api/v1/performance/landing` takes the same runway and weather with `{ weightKg, conf: '3'|'FULL', braking: 'LO'|'MED'|'MAX', reversers? }` and returns `selected` and `table` (every CONF × braking: `vlsKt`, `vappKt`, `distanceM`, `airDistanceM`, `requiredM`, `fits`, `brakingLimited`) and `ldaM`, with the same conditions and warnings. The declared distances default to 0: TODA = TORA + clearway (up to half the TORA), ASDA = TORA + stopway, LDA = `lengthM` − displaced threshold, and the margin is the tightest of TODA − TODR, ASDA − ASDR and TORA − TORR (ADR-0018 amendment 1). Every result carries `label: "SIMULATION USE ONLY - NOT FOR REAL-WORLD OPERATIONS"` and echoes its inputs. Errors: `400 INVALID_REQUEST`, `409 NO_AIRCRAFT`, `404 NO_PERFORMANCE_DATA`. The web client computes the same results locally.

**Commands (Phase 7, [ADR-0007](../adr/0007-intent-commands-with-readback.md), [ADR-0014](../adr/0014-flight-deck-commands.md)).**

- `POST /api/v1/commands` takes `{ command, guardConfirmed? }`, where `command` is the closed `AircraftCommand` union (`packages/shared/src/contracts/commands.ts`).
- Answers:
  - `202 { commandId, status: 'pending' }` once the command is sent. The outcome follows on the `commands` channel and on `GET /commands/:id`.
  - `400 INVALID_COMMAND` when the body does not parse (unknown type, extra writes, NaN).
  - `422` with the rule's code when the domain refuses the command: `FCU_ALT_OUT_OF_RANGE`, `INVALID_FREQUENCY`, `NOT_STOPPED_ON_GROUND`, `DOOR_MOVING`, `APU_MASTER_OFF`, `SPEED_MODE_MISMATCH`, `VERTICAL_MODE_MISMATCH`, `UNSUPPORTED_BY_AIRCRAFT` or `GUARD_CONFIRMATION_REQUIRED`. The `detail` field is a sentence for the pilot.
  - `409` with `NOT_CONNECTED`, `NO_AIRCRAFT` or `NO_AIRCRAFT_STATE` while the simulator is not ready.
  - `503 SIMULATOR_UNAVAILABLE` without a provider.
- **Camera travelling plans** ([ADR-0024](../adr/0024-camera-travelling-plans.md)): `camera.travel { plan, holdSec? }` starts a cinematic camera move from a fixed catalogue, and `camera.stopTravel` ends it and gives the pilot's view back. `holdSec` (2 to 30) sets how long each shot is held in plans of held shots (Fixed cuts, Seats & windows, Exterior cams); other plans ignore it. Their rule codes are `UNKNOWN_TRAVEL_PLAN`, `TRAVEL_HOLD_OUT_OF_RANGE`, `TRAVEL_PLAN_NOT_NOW` (the plan does not fit what the aircraft is doing, or the aircraft lacks the views it needs) and `NO_TRAVEL_RUNNING`.
- **Guarded commands** (ENG MASTER, fire pushbuttons, APU MASTER OFF, doors, parking brake above 5 kt, emergency squawks) are refused with `GUARD_CONFIRMATION_REQUIRED` until the client resends them with `guardConfirmed: true`, after the pilot's confirmation.
- A failed command carries `NO_READBACK` (not read back within 1 s), `PROVIDER_ERROR`, `DISCONNECTED` or `SUPERSEDED` (a newer command on the same control).
- The `commands` channel and `GET /commands` carry `{ recent, latency }`: the last 20 executions, newest change first, with the round trip (submit → read-back) of each confirmed one, and `latency` = `{ samples, p50Ms, p95Ms, maxMs }`. The whole log is sent on every change, so a throttled or missed event never loses a lifecycle step.

**Problem reports ([ADR-0023](../adr/0023-in-app-problem-recording-and-github-reports.md)).** Paired devices only. The contracts are in `packages/shared/src/contracts/diagnostics.ts`.

- `GET /api/v1/diagnostics/recording` → `{ state: 'idle'|'recording'|'stopped', id, startedAt, elapsedSeconds, sizeBytes, startedBy, stoppedReason: 'duration'|'size'|null, maxSeconds }`. There is one recording for every device. `stopped` means it reached its limit (2 h, 50 MB) and waits for a report.
- `POST /api/v1/diagnostics/recording` starts the recording, or keeps the one already running. `DELETE` stops it and deletes it (`204`).
- `POST /api/v1/diagnostics/recording/events` takes `{ sentAt, events }`: up to 200 `click | route | http | error | ws | context` events from the client, on its own clock. The server moves them onto its clock. `POST …/recording/notes` takes `{ text }`. Both answer `204`, or `409 RECORDING_NOT_ACTIVE` when nothing is recording.
- `POST /api/v1/diagnostics/reports` takes `{ description, expected?, context?, recentErrors? }`. It closes the recording, or takes a snapshot without one, and answers `201` with the report: `id`, `kind`, the user's words, `apiVersion`, `apiCommit`, `sizeBytes`, and the `digest`.
- `GET /api/v1/diagnostics/reports` lists the kept reports, newest first. `GET …/reports/:id/archive` is the zip (`application/zip`), or `404 REPORT_NOT_FOUND`.
- Files go in `RC_DATA_DIR/recordings/<id>/` (the `pnpm record` format plus `ui.jsonl` and `report.json`), and the zip in `<id>.zip` beside the folder.

`GET /api/v1/health` also returns `commit`: the API's build commit, or `dev` when it runs from source.

## 15.2 WebSocket protocol (`/ws`)

Every message is an **envelope**:

```ts
type ClientMessage =
  | { v: 1; kind: 'auth'; token: string } // must be the first message
  | { v: 1; kind: 'subscribe'; channels: Channel[] }
  | { v: 1; kind: 'unsubscribe'; channels: Channel[] }
  | { v: 1; kind: 'ping'; id: string };

type ServerMessage =
  | { v: 1; kind: 'ready'; deviceId: string } // auth accepted
  | {
      v: 1;
      kind: 'event';
      channel: Channel;
      seq: number;
      at: string;
      payload: unknown; /* zod-validated per channel */
    }
  | { v: 1; kind: 'snapshot'; channel: Channel; payload: unknown }
  | { v: 1; kind: 'pong'; id: string }
  | { v: 1; kind: 'error'; code: string; message: string };

type Channel =
  | 'simulator.connection'
  | 'aircraft.identity'
  | 'aircraft.position'
  | 'aircraft.systems'
  | 'aircraft.autoflight'
  | 'aircraft.load'
  | 'commands'
  | 'taxi.progress'
  | 'flightPlan'
  | 'flightPlan.progress'
  | 'vnav'
  | 'vnav.status'
  | 'traffic'
  | 'checklist'
  | 'cameraShortcuts'
  | 'network';
```

| Channel                | Rate               | Notes                                                            |
| ---------------------- | ------------------ | ---------------------------------------------------------------- |
| `simulator.connection` | on change          | provider, aggregate + per-transport status, MSFS version         |
| `aircraft.identity`    | on change          | type, title, capabilities; `null` when none                      |
| `aircraft.position`    | 5 Hz (trailing)    | lat, lon, alt, hdg, trk, GS, IAS, VS, onGround; `null` when none |
| `aircraft.autoflight`  | on change, ≤ 10 Hz | FCU windows + annunciators; `null` when none                     |
| `aircraft.systems`     | on change, ≤ 4 Hz  | lights, engines, APU, fire, radios, parking brake, doors; `null` |
| `aircraft.load`        | 1 Hz, on change    | passengers, holds, fuel, ZFW/GW and the aircraft's CG; `null`    |
| `commands`             | on change          | command lifecycle: recent log + round-trip latency               |
| `taxi.progress`        | 2 Hz while active  | remaining, XTE, deviation                                        |
| `flightPlan`           | on change          | active plan; `null` when none                                    |
| `flightPlan.progress`  | 1 Hz               | active leg, distances, cross-track                               |
| `vnav`                 | on change          | computed vertical profile (advisory); `null` when none           |
| `vnav.status`          | 1 Hz               | deviation, distances to TOC/TOD/BOD, required V/S, advice        |
| `traffic`              | 1 Hz               | aircraft around the user                                         |
| `checklist`            | on change          | whole checklist session: progress, flight phase, due checklist   |
| `cameraShortcuts`      | on change          | card camera views of the aircraft flown now (ADR-0021)           |
| `network`              | on change (≤ 15 s) | feed status + picture time; clients refetch network data (REST)  |

**Mechanics:**

- **Authentication first:** the first message must be `auth` with a paired device token. A wrong token, a different first message, or no `auth` within 5 s closes the socket with code **4401**. Browsers cannot set headers on WebSocket requests, and a token in the URL would end up in logs, hence the message.
- **Snapshot on subscribe:** a newly subscribed client immediately receives the current value.
- **Subscriptions change at any time:** the web client subscribes the sampled channels only while a page shows them (docs/architecture/12-state-management.md), so the server builds and sends nothing nobody sees.
- **Throttling keeps the latest value:** a throttled channel sends the newest sample on the trailing edge, so clients always converge on the current state.
- **Payloads are built lazily:** sampled channels (`aircraft.position`, `aircraft.autoflight`, `aircraft.systems`, `aircraft.load`, `flightPlan.progress`) build their DTO only when a client is due to receive it, once per event for all clients, and not at all without clients.
- **Disconnect clears:** when the simulator disconnects, `aircraft.identity`, `aircraft.position`, `aircraft.autoflight`, `aircraft.systems` and `aircraft.load` receive `null`, so no client keeps showing old data as live. Pending commands fail with `DISCONNECTED`.
- **`seq`:** each channel has a monotonic sequence number, so clients can detect gaps and refetch over REST.
- **Heartbeat:** a ping every 10 s; the client reconnects with exponential backoff (0.5 s → 8 s).

## 15.3 Authentication on the API

- `GET /api/v1/health` and `POST /api/v1/pairing` are public.
- Every other `/api/v1` route requires `Authorization: Bearer <deviceToken>`. Without it the API answers `401` with Problem code `UNPAIRED_DEVICE`, and the web app returns to the pairing screen. The composition root registers these route plugins in one Fastify scope that carries the `requireDevice` hook, so a new paired route needs no hook of its own.
- The WS authenticates with its first message (see §15.2).
- Details in [14-security](14-security.md).

**Phase 1 pairing errors:** `400 INVALID_REQUEST`, `401 INVALID_PAIRING_CODE`, `401 EXPIRED_PAIRING_CODE`.

### Rationale

| Lens            | Rationale                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Aviation        | Intent commands mirror crew actions ("set ALT 350"), not engineering writes.                    |
| UX              | A snapshot on subscribe gives every new device a full picture instantly, with no blank screens. |
| Technical       | Shared zod contracts give runtime validation and static types from one definition.              |
| Maintainability | A versioned envelope (`v`) and Problem Details keep errors uniform and evolvable.               |
| Scalability     | Per-channel subscriptions and rates keep bandwidth proportional to what each screen shows.      |
