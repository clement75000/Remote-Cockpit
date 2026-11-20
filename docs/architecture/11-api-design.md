# 11 — API Design

> Deliverable covered: **(15) API Design**

**Principles:**

- **REST for queries and commands, WebSocket for events.** One WS connection per client.
- **Versioned:** `/api/v1`. Breaking changes require `/api/v2`, with both served during a transition.
- **Contracts are code:** every DTO is a zod schema in `packages/shared/src/contracts`. TypeScript types are inferred from the schemas, so client and server cannot drift apart.
- **Intent-based commands:** clients cannot write arbitrary simulator variables ([ADR-0007](../adr/0007-intent-commands-with-readback.md)).

## 15.1 REST endpoints

| Method  | Path                                       | Purpose                                                     | Ph  |
| ------- | ------------------------------------------ | ----------------------------------------------------------- | --- |
| GET     | `/api/v1/health`                           | Process + provider health (`provider`, `status`, `version`) | 0   |
| POST    | `/api/v1/pairing`                          | Exchange a pairing code for a device token                  | 1   |
| GET     | `/api/v1/aircraft`                         | Identity + capabilities of the active aircraft              | 1   |
| GET     | `/api/v1/aircraft/state`                   | Latest `AircraftState` snapshot (bootstrap before WS)       | 1   |
| POST    | `/api/v1/commands`                         | Submit an `AircraftCommand` → `202 {commandId, status}`     | 7   |
| GET     | `/api/v1/commands/:id`                     | Command status                                              | 7   |
| GET     | `/api/v1/airports/:icao`                   | Airport layout (runways, taxiways, stands, …)               | 3   |
| POST    | `/api/v1/airports/:icao/taxi-route`        | Resolve `{instruction}` → `TaxiRoute`                       | 4   |
| GET     | `/api/v1/flight-plan`                      | Active flight plan                                          | 5   |
| GET     | `/api/v1/flight-plan/vertical-profile`     | Computed/aircraft vertical profile                          | 6   |
| GET/PUT | `/api/v1/checklists/session`               | Checklist progress for the current flight                   | 8   |
| GET     | `/api/v1/network/controllers?near=lat,lon` | Online ATC                                                  | 9   |
| GET     | `/api/v1/network/traffic?bbox=…`           | Nearby network pilots                                       | 9   |
| POST    | `/api/v1/weight-balance/compute`           | Loadsheet computation                                       | 10  |
| POST    | `/api/v1/performance/takeoff`              | Takeoff performance                                         | 11  |
| GET     | `/api/v1/weather/:icao`                    | METAR/TAF                                                   | 12  |
| GET     | `/api/v1/ofp`                              | SimBrief OFP                                                | 12  |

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

## 15.2 WebSocket protocol (`/ws`)

Every message is an **envelope**:

```ts
type ClientMessage =
  | { v: 1; kind: 'subscribe'; channels: Channel[] }
  | { v: 1; kind: 'unsubscribe'; channels: Channel[] }
  | { v: 1; kind: 'ping'; id: string };

type ServerMessage =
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
  | 'aircraft.position'
  | 'aircraft.systems'
  | 'aircraft.autoflight'
  | 'commands'
  | 'taxi.progress'
  | 'checklist'
  | 'network';
```

| Channel               | Rate               | Notes                                     |
| --------------------- | ------------------ | ----------------------------------------- |
| `aircraft.position`   | 5 Hz               | lat, lon, alt, hdg, trk, GS, VS, onGround |
| `aircraft.autoflight` | on change, ≤ 10 Hz | FCU windows + annunciators                |
| `aircraft.systems`    | on change, ≤ 4 Hz  | lights, engines, APU, doors, radios       |
| `commands`            | on change          | command lifecycle                         |
| `taxi.progress`       | 2 Hz while active  | remaining, XTE, deviation                 |
| `network`             | ~15 s              | VATSIM snapshot timestamp (data via REST) |

**Mechanics:**

- **Snapshot on subscribe:** a newly subscribed client immediately receives the current value.
- **`seq`:** each channel has a monotonic sequence number, so clients can detect gaps and refetch over REST.
- **Heartbeat:** a ping every 10 s; the client reconnects with exponential backoff (0.5 s → 8 s).

## 15.3 Authentication on the API

- Phase 0: open (localhost only).
- Phase 1+:
  - `Authorization: Bearer <deviceToken>` on all `/api/v1` routes except `/health` and `/pairing`.
  - The WS sends its token in the first message, or as the `Sec-WebSocket-Protocol` value.
  - Details in [14-security](14-security.md).

### Rationale

| Lens            | Rationale                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------- |
| Aviation        | Intent commands mirror crew actions ("set ALT 350"), not engineering writes.                    |
| UX              | A snapshot on subscribe gives every new device a full picture instantly, with no blank screens. |
| Technical       | Shared zod contracts give runtime validation and static types from one definition.              |
| Maintainability | A versioned envelope (`v`) and Problem Details keep errors uniform and evolvable.               |
| Scalability     | Per-channel subscriptions and rates keep bandwidth proportional to what each screen shows.      |
