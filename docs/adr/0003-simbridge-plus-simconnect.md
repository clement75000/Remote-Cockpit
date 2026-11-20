# ADR-0003: SimBridge + SimConnect composite simulator provider

- **Status:** Accepted
- **Date:** 2026-11-20
- **Deviation from brief:** The brief mandates "SimBridge as the primary integration layer". This ADR keeps SimBridge primary for the capabilities it provides and adds SimConnect for the rest.

## Context

FlyByWire SimBridge provides:

- the remote MCDU interface
- the SimBrief proxy
- terrain/ND rendering
- local file APIs

It does **not** provide a general API to read or write SimVars, LVARs or H-events. FCU, lighting, engines, doors, radios and live position, which make up most of the Flight Deck and Navigation workspaces, cannot be built on SimBridge alone.

## Decision

- `SimBridgeProvider` implements `ISimulatorProvider` as a **composite**:
  - **SimBridge client** for MCDU, OFP and terrain.
  - **SimConnect client** (`node-simconnect`, a pure-JS SimConnect protocol implementation) plus the **MobiFlight WASM module** for LVARs and H-events, for state and commands.
- Aircraft-specific mapping lives in versioned **aircraft profiles** inside `packages/simconnect`.
- The core and the UI never know which transport served a capability.

## Alternatives considered

- **SimBridge only:** most mandatory features would be impossible.
- **SimConnect only:** loses the MCDU and SimBrief integration; contradicts the SimBridge-first intent.
- **Custom WASM gauge:** maximum control, but a large build and distribution burden (MSFS SDK, packaging). Deferred.

## Consequences

- ✅ All workspaces are implementable; degraded mode when either transport is down.
- ⚠️ The MobiFlight WASM module becomes a user-installed prerequisite for LVAR/H-event features (risk R10).
- ⚠️ FBW variable churn must be tracked in profiles (risk R2).

## Addendum (Phase 1 implementation)

- The composite `SimBridgeProvider` lives in `packages/simbridge` and depends on the `StateTransport` interface exported by `packages/simconnect`. This is the one permitted adapter-to-adapter dependency, and the lint boundaries allow it explicitly.
- `SimBridgeProvider` checks SimBridge before starting SimConnect, so the first status the pilot sees is already correct. It then re-checks SimBridge every 5 s.
- Phase 1 reads SimVars only (position, title). The MobiFlight WASM module is not needed until commands (Phase 7).
- MSFS 2020 / 2024 is detected from SimConnect's `applicationName` (`KittyHawk` / `SunRise`). **This needs confirming against a live MSFS 2024 install.** Any other name reports `unknown`.

## Rationale

| Lens            | Rationale                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| Aviation        | Full cockpit coverage with confirmed read-back.                                                        |
| UX              | One app; transports are invisible except in a health detail view.                                      |
| Technical       | This is the only viable path to LVARs and H-events from an external process.                           |
| Maintainability | Volatility is isolated in profiles, with unit tests per profile.                                       |
| Scalability     | A new aircraft is a new profile; a future SimBridge variable API is a new transport behind the router. |
