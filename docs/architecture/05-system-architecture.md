# 05 — System Architecture

> Deliverable covered: **(7) System Architecture**

## 7.1 C4 Level 1: System context

```mermaid
flowchart TB
  pilot([Pilot<br/>tablet · desktop · 2nd monitor · touchscreen])
  rc[Remote-Cockpit Platform]
  msfs[(MSFS 2020 / 2024<br/>+ FBW A32NX)]
  sb[FBW SimBridge<br/>:8380]
  vatsim[VATSIM<br/>data feed · Connect OAuth]
  wx[Weather<br/>aviationweather.gov]
  simbrief[SimBrief]
  osm[OpenStreetMap / OpenAIP]
  dem[Terrain Tiles<br/>Amazon S3]
  pilot -- HTTPS / WebSocket --> rc
  rc -- REST/WS --> sb
  rc -- SimConnect + WASM --> msfs
  sb --- msfs
  rc --> vatsim
  rc --> wx
  rc --> simbrief
  rc --> osm
  rc --> dem
```

## 7.2 C4 Level 2: Containers

```mermaid
flowchart LR
  subgraph Clients
    web[apps/web<br/>React SPA · Vite]
  end
  subgraph SimPC["Simulator PC"]
    api[apps/api<br/>Fastify · composition root]
    db[(SQLite<br/>node:sqlite)]
    sbx[SimBridge]
    sc[SimConnect<br/>+ MobiFlight WASM]
  end
  web -- "REST /api/v1 (queries, commands)" --> api
  web <-- "WS /ws (events, telemetry)" --> api
  api --> db
  api --> sbx
  api --> sc
  api --> ext[(Internet APIs)]
```

**Why the backend runs on the simulator PC.**

- SimConnect is a local named-pipe/TCP API, and SimBridge listens on localhost.
- The browser can't speak SimConnect at all.
- A local backend keeps every simulator integration in **one process**, which satisfies "all simulator communications must be centralized".

## 7.3 Layering (Clean Architecture)

```mermaid
flowchart TB
  subgraph Core["Core (pure, simulator-independent)"]
    domain[packages/domain]
    checklist[packages/checklist]
    performance[packages/performance]
    mapscore[packages/maps · core]
    app[packages/application<br/>use cases · ports · event bus]
  end
  subgraph Adapters["Adapters (infrastructure)"]
    simbridge[packages/simbridge]
    simconnect[packages/simconnect<br/>+ aircraft profiles]
    vatsim[packages/vatsim]
    mapsprov[packages/maps · providers]
    infra[packages/infrastructure<br/>weather · simbrief · persistence · logging]
  end
  subgraph Delivery
    api[apps/api]
    web[apps/web]
    ui[packages/ui]
    shared[packages/shared<br/>contracts]
  end
  app --> domain
  checklist --> domain
  performance --> domain
  mapscore --> domain
  app --> checklist
  app --> performance
  app --> mapscore
  simbridge --> app
  simconnect --> app
  vatsim --> app
  mapsprov --> mapscore
  infra --> app
  api --> simbridge & simconnect & vatsim & mapsprov & infra & shared
  web --> ui & shared & domain & checklist & performance & mapscore
```

**Dependency rules** (enforced by ESLint `no-restricted-imports` per package, _and_ by pnpm strict dependency resolution):

| Layer                                   | May import                         | Must never import                    |
| --------------------------------------- | ---------------------------------- | ------------------------------------ |
| `domain`                                | nothing (plus `shared` primitives) | any other package, Node APIs, React  |
| `checklist`, `performance`, `maps/core` | `domain`, `shared`                 | adapters, React, Node I/O            |
| `application`                           | core packages, `shared`            | adapters, Fastify, React             |
| adapters                                | `application`, core, `shared`      | other adapters, `apps/*`             |
| `apps/api`                              | everything except `web`/`ui`       | —                                    |
| `apps/web`                              | `ui`, `shared`, pure core packages | `application`, adapters, `simbridge` |

React components therefore _cannot_ reach SimBridge: the package isn't even a dependency of `apps/web`.

## 7.4 C4 Level 3: inside `apps/api`

```mermaid
flowchart LR
  http[HTTP routes<br/>/api/v1/*] --> uc[Use cases]
  ws[WS gateway<br/>/ws] --> uc
  uc --> ports{{Ports<br/>ISimulatorProvider · IAircraftStateService · …}}
  bus[(EventBus)] --> ws
  uc --> bus
  ports -. implemented by .-> prov[SimBridgeProvider<br/>composite]
  ports -. implemented by .-> mock[MockSimulatorProvider]
  prov --> sbc[SimBridge client]
  prov --> scc[SimConnect adapter + A32NX profile]
  root[composition-root.ts] -->|constructs & injects| uc & prov & mock & bus & http & ws
```

## 7.5 Dependency injection

- **Manual constructor injection**, wired in a single `composition-root.ts` ([ADR-0004](../adr/0004-manual-di-composition-root.md)).
- No reflection or decorator container: the dependency graph is plain, type-checked code you can read top to bottom.
- Provider selection is configuration-driven (`RC_SIM_PROVIDER=simbridge|mock`). Tests construct their own roots with `TestSimulatorProvider`.

## 7.6 Event-driven flow

1. The provider samples SimConnect (sim frame / 10 Hz), maps the result through the aircraft profile's ACL into an `AircraftState`, and publishes `aircraft.stateSampled` on the `EventBus`.
2. Domain services that subscribe to the bus derive further events (`aircraft.phaseChanged`, `taxi.deviationDetected`).
3. The WS gateway forwards events to subscribed clients, throttled per channel ([ADR-0005](../adr/0005-websocket-event-telemetry.md)).
4. The web app writes the events into the React Query cache, which is the single source of truth on the client.

## 7.7 Command flow

```mermaid
sequenceDiagram
  participant UI as Web (FCU panel)
  participant API as apps/api
  participant UC as ExecuteCommand use case
  participant P as SimBridgeProvider
  participant SIM as A32NX
  UI->>API: POST /api/v1/commands {type: fcu.setAltitude, value: 35000}
  API->>UC: execute(cmd)
  UC->>UC: validate invariants (domain)
  UC-->>API: 202 {commandId, status: pending}
  UC->>P: send(cmd)
  P->>SIM: profile.translate(cmd) → LVAR/H-event
  SIM-->>P: state sample (FCU ALT = 35000)
  P-->>UC: read-back matches
  UC->>API: EventBus command.statusChanged(confirmed)
  API-->>UI: WS event → optimistic state settled
```

### Rationale

| Lens            | Rationale                                                                                            |
| --------------- | ---------------------------------------------------------------------------------------------------- |
| Aviation        | One authoritative backend mirrors a single aircraft data bus: every display shows the same values.   |
| UX              | Push telemetry over WS keeps every device in sync instantly (tablet + 2nd monitor).                  |
| Technical       | The browser cannot speak SimConnect; a local backend is required and doubles as a security boundary. |
| Maintainability | Layer rules are mechanically enforced, so architecture erosion fails CI.                             |
| Scalability     | New providers or networks are new adapters plus one line in the composition root.                    |
