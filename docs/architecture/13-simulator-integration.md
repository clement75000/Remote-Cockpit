# 13 — Simulator Integration Design (SimBridge + SimConnect)

> Deliverable covered: **(17) SimBridge Integration Design**. Decision record: [ADR-0003](../adr/0003-simbridge-plus-simconnect.md).

## 17.1 What each transport can do

| Need                                          | SimBridge                   | SimConnect (+ MobiFlight WASM) |
| --------------------------------------------- | --------------------------- | ------------------------------ |
| Remote MCDU (display + key presses)           | ✅ WS `/interfaces/v1/mcdu` | ❌                             |
| SimBrief OFP proxy                            | ✅                          | ❌                             |
| Terrain / ND terrain map                      | ✅                          | ❌                             |
| Local file / document API                     | ✅                          | ❌                             |
| SimVars (position, IAS, GS, radios…)          | ❌                          | ✅ native                      |
| A32NX LVARs (`L:A32NX_…` FCU, lights, doors…) | ❌                          | ✅ via WASM module             |
| H-events / K-events (FCU knobs, pushbuttons)  | ❌                          | ✅ (K native; H via WASM)      |
| Aircraft title / detection                    | ❌                          | ✅ `TITLE`, `ATC MODEL`        |
| MSFS version detection                        | ❌                          | ✅ `SimConnect_Open` app info  |

**Conclusion:**

- A _SimBridge-first_ platform is still SimBridge-first: SimBridge is used wherever it offers the capability.
- Live state and cockpit commands **must** go through SimConnect.
- Both are combined behind one port.

## 17.2 Port

```ts
// packages/application/src/ports/simulator-provider.ts
export interface ISimulatorProvider {
  readonly id: ProviderId; // 'simbridge' | 'mock' | 'test'
  connect(signal?: AbortSignal): Promise<Result<void, ProviderError>>;
  disconnect(): Promise<void>;
  status(): ProviderStatus; // per-transport health
  onEvent(listener: (e: ProviderEvent) => void): Unsubscribe; // stateSampled, connectionChanged, aircraftDetected
  execute(command: AircraftCommand): Promise<Result<void, ProviderError>>; // fire; read-back via events
}
```

The higher-level services (`IAircraftStateService`, `IFlightPlanService`, …) are application ports implemented **in the application layer** on top of `ISimulatorProvider` and other ports. Providers stay thin; business rules stay in the core.

## 17.3 Composite provider

```mermaid
flowchart LR
  subgraph simbridge-provider["SimBridgeProvider (composite)"]
    direction TB
    router[Capability router]
    sbc[SimBridgeClient<br/>packages/simbridge]
    scc[SimConnectClient<br/>packages/simconnect]
    reg[AircraftProfileRegistry]
    prof[A32NX profile v1<br/>LVAR/event map · state ACL]
  end
  router -->|mcdu, ofp, terrain| sbc
  router -->|state, commands| scc
  scc --> reg --> prof
```

**Aircraft profile contract:**

```ts
interface AircraftProfile {
  readonly typeId: AircraftTypeId; // 'FBW_A32NX'
  readonly matches: (title: string, atcModel: string) => boolean;
  readonly capabilities: AircraftCapabilities;
  readonly subscriptions: readonly VariableSubscription[]; // what to read & how often
  readonly toState: (raw: RawVariableSnapshot) => AircraftState; // ACL
  readonly translate: (cmd: AircraftCommand) => Result<readonly SimAction[], UnsupportedCommand>;
  readonly expectedReadback: (cmd: AircraftCommand) => StatePredicate;
}
type SimAction =
  | { kind: 'setLVar'; name: string; value: number }
  | { kind: 'sendKEvent'; name: string; value?: number }
  | { kind: 'sendHEvent'; name: string }
  | { kind: 'execCalculatorCode'; code: string }; // WASM; whitelisted strings defined only in profiles
```

**Properties:**

- Profiles are **pure data + pure functions**, unit-tested without a simulator.
- Each profile is versioned (`a32nx/v1`) and records the FBW release range it was verified against.

## 17.4 Lifecycle & resilience

```mermaid
stateDiagram-v2
  [*] --> Disconnected
  Disconnected --> Connecting: start / retry timer
  Connecting --> Connected: both transports up
  Connecting --> Degraded: SimConnect up, SimBridge down (or vice-versa)
  Degraded --> Connected: missing transport recovers
  Connected --> Degraded: one transport lost
  Connected --> Disconnected: SimConnect lost
  Degraded --> Disconnected: SimConnect lost
```

- Exponential backoff (1 s → 30 s) per transport, independently.
- **Degraded mode:** if SimBridge is down, MCDU and OFP features are hidden and everything else works. If SimConnect is down, the sim is "Disconnected" (stale-marked UI).
- The aircraft is re-detected on `SimStart`, aircraft change, or flight load.
- **MSFS 2020/2024:** the version is read from SimConnect app info and exposed in `status()`. Version differences stay inside `packages/simconnect` (e.g. differing default event names).

## 17.5 Read-back (command confirmation)

1. The use case sends the command, then registers `expectedReadback(cmd)` with a 1 s timeout.
2. Each `stateSampled` event is evaluated against the predicate. A match emits `command.statusChanged: confirmed`.
3. A timeout emits `failed` with reason `NO_READBACK`. The UI shows amber ✕ and keeps the real value.

## 17.6 Mock & Test providers

| Provider                | Use                    | Behaviour                                                                                                    |
| ----------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `MockSimulatorProvider` | dev, demo, e2e         | Simulated A32NX: scripted taxi/flight scenario, commands applied after 50–150 ms latency, deterministic seed |
| `TestSimulatorProvider` | unit/integration tests | Fully manual: tests push states and assert executed commands; no timers                                      |

Every provider must pass `describeSimulatorProviderContract()` from `packages/application/src/testing`. That is the guarantee that the Mock behaves like the real provider.

## 17.7 Integration testing without a simulator

- **SimBridge:** recorded HTTP/WS fixtures (MCDU frames, OFP) replayed against a local fake server.
- **SimConnect:** the `SimConnectClient` is an interface around `node-simconnect`. Integration tests use a fake that replays recorded variable snapshots.
- **Manual smoke checklist** against a live sim, before each release that touches profiles.

### Rationale

| Lens            | Rationale                                                                                                                 |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Read-back gives a closed loop, as in crew communication: an instruction counts only once the aircraft confirms it.        |
| UX              | Degraded mode keeps the tool useful when SimBridge isn't running, which is common.                                        |
| Technical       | It is the only way to reach LVARs and H-events. SimBridge stays primary for what it owns.                                 |
| Maintainability | FBW LVAR churn is isolated in one versioned profile with unit tests.                                                      |
| Scalability     | Fenix, PMDG and WT CJ4 are new profiles. A future SimBridge variable API slots in as another transport behind the router. |
