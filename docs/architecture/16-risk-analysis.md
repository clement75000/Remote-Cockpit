# 16 — Risk Analysis

> Deliverable covered: **(20) Risk Analysis**

Likelihood (L) and Impact (I) are rated 1–5. Score = L × I.

| ID  | Risk                                                                                                 | L   | I   | Score | Mitigation                                                                                                                                                                                        | Owner phase |
| --- | ---------------------------------------------------------------------------------------------------- | --- | --- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| R1  | **SimBridge has no general variable API**; the brief assumed SimBridge could drive the cockpit       | 5   | 5   | 25    | Composite provider: SimBridge + SimConnect/WASM ([ADR-0003](../adr/0003-simbridge-plus-simconnect.md)). Core stays transport-agnostic.                                                            | 1           |
| R2  | **FBW LVAR/event names change** between releases                                                     | 4   | 4   | 16    | Versioned A32NX profile, profile unit tests, verified-version metadata, a startup warning on unknown FBW version                                                                                  | 1, 7        |
| R3  | **FMS flight plan / VNAV not exposed reliably** to external tools                                    | 4   | 4   | 16    | SimBrief OFP + sim plan as sources; app-computed profile labelled ADVISORY; aircraft-sourced data used when a profile advertises `flightPlanSync`/`vnavProfile`                                   | 5, 6        |
| R4  | **Performance data licensing**: no public Airbus data; FBW EFB calculator is GPL-3.0                 | 3   | 5   | 15    | Clean-room model from public sources; licensing ADR before Phase 11; never copy GPL code; "simulation use only"                                                                                   | 11          |
| R5  | **LAN exposure of sim control**                                                                      | 3   | 4   | 12    | Localhost default, pairing tokens, scopes, rate limits, audit ([14-security](14-security.md))                                                                                                     | 1           |
| R6  | **OSM airport data quality** varies (missing taxiway refs, disconnected graphs)                      | 4   | 3   | 12    | Data-quality report shown in the airport panel (Phase 3); snapping tolerance and partial-route display (Phase 4); provider abstraction to add Navigraph later                                     | 3, 4        |
| R7  | **MSFS 2020 vs 2024 differences** (events, WASM behaviour)                                           | 3   | 3   | 9     | Version detection; differences confined to `packages/simconnect`; test matrix                                                                                                                     | 1           |
| R8  | **Telemetry performance** on low-end tablets                                                         | 3   | 3   | 9     | Channel throttling, narrow selectors, MapLibre (GPU) rendering, perf budget in CI (Lighthouse)                                                                                                    | 2           |
| R9  | **Scope creep** across 13 phases                                                                     | 4   | 3   | 12    | Strict exit criteria, DoD, phase reviews; "fewer, better features"                                                                                                                                | all         |
| R10 | **Third-party dependency on the MobiFlight WASM module** (install burden, compatibility)             | 3   | 3   | 9     | Detect presence and degrade gracefully (read-only SimVars); document install; evaluate FBW-native alternatives as they appear                                                                     | 1           |
| R11 | **Navigraph licensing** (subscription, partner agreement)                                            | 2   | 3   | 6     | Optional provider; OSM/OpenAIP default; no Navigraph data cached beyond terms                                                                                                                     | 3+          |
| R12 | **VATSIM policy compliance** (no automation of comms; data-feed rate limits)                         | 2   | 4   | 8     | ATC assistant is visual only (FR-NET-07); feed polled ≤ every 15 s server-side and shared by all clients                                                                                          | 9           |
| R14 | **OpenStreetMap tile usage policy**: heavy or automated use of tile.openstreetmap.org is not allowed | 3   | 3   | 9     | Attribution always shown; e2e uses `RC_MAP_TILES=none`; `custom` tile server for heavy or offline use                                                                                             | 2           |
| R15 | **Overpass API fair use**: the public instance throttles heavy clients (HTTP 429/504)                | 3   | 2   | 6     | Two queries per airport; exponential-backoff retries as the server requests; disk cache for 28 days; coalesced requests; stale cache served on outage; `RC_OVERPASS_URL` list (self-hosted first) | 3           |
| R16 | **Over-reliance on the taxi assistant** (wrong data or parse taken as truth)                         | 2   | 5   | 10    | Read-back of the parsed clearance; "advisory only" on every screen; estimated limits and uncleared crossings flagged; unknown words rejected, never guessed                                       | 4           |
| R13 | **Toolchain churn**: TypeScript 7 (native) not yet supported by typescript-eslint                    | 3   | 2   | 6     | Pin TS 6.0.x, pin all versions, upgrade deliberately via ADR                                                                                                                                      | 0           |

## Architectural risks specifically

| Risk                               | Signal                                              | Guardrail                                                    |
| ---------------------------------- | --------------------------------------------------- | ------------------------------------------------------------ |
| God services in `application`      | A use case > 200 lines, or a port with > 10 methods | Review checklist; split per bounded context                  |
| `shared` becoming a dumping ground | Business logic appearing in `shared`                | Rule: `shared` contains contracts and generic utilities only |
| UI reaching infrastructure         | Import of `@remote-cockpit/simbridge` in web        | Not a dependency of web; lint rule                           |
| Mock diverging from real provider  | e2e green but live broken                           | Shared provider contract suite                               |

### Rationale

| Lens            | Rationale                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------- |
| Aviation        | R3/R4 handled with advisory labelling reflects the "pilot remains the authority" principle. |
| UX              | Degradation strategies (R1, R6, R10) keep the app useful instead of failing hard.           |
| Technical       | The highest-scoring risks are scheduled into the earliest phases.                           |
| Maintainability | Each architectural risk has a mechanical guardrail, not just a guideline.                   |
| Scalability     | Provider abstractions (maps, network, sim) turn several risks into replaceable adapters.    |
