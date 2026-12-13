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

Every provider implements `execute` since Phase 7. The contract suite checks three things:

- it is refused while disconnected;
- it is accepted once an aircraft is known;
- for the Mock, the command is read back in a later `aircraft.cockpitSampled` event within 1 s.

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
  readonly cockpit: CockpitMapping | null; // null = position only (generic profile)
  readonly load: LoadMapping | null; // what the aircraft carries, 1 Hz on change (Phase 10)
}
interface CockpitMapping {
  readonly variables: readonly SimVarDefinition[]; // checked every 2nd frame, on change (per-variable epsilon)
  readonly toCockpitState: (
    values: readonly SimVarValue[],
    sampledAt: Timestamp,
  ) => CockpitState | null; // ACL
  readonly translate: (cmd: AircraftCommand, current: CockpitState) => readonly SimAction[];
}
type SimAction =
  | { kind: 'sendEvent'; name: string; value: number } // K-event or A32NX custom event (A32NX.FCU_*)
  | { kind: 'setSimVar'; name: string; unit: string; value: number } // settable SimVar (CAMERA STATE)
  | { kind: 'setLVar'; name: string; value: number } // SimConnect data definition on L:name
  | { kind: 'cameraTravel'; plan; eyepoint; restore; holdSec? } // camera travelling plan, flown per frame
  | { kind: 'cameraTravelStop' };
```

Simulator cameras are the same in every aircraft: `withCamera(mapping)` (`profiles/camera.ts`) appends the camera SimVars to a profile's cockpit variables and translates `camera.*` commands into `setSimVar` writes ([ADR-0021](../adr/0021-simulator-cameras.md)).

Camera travelling plans ([ADR-0024](../adr/0024-camera-travelling-plans.md)) are flown by the transport itself. On a `cameraTravel` action it subscribes to the aircraft pose on every simulator frame (`travel-simvars.ts`), runs the domain plan (`createTravelRun`) and places the camera with the session's `setCamera6dof` (`SimConnect_CameraSetRelative6DOF`, relative to the pilot's eyepoint, heading clamped to -180…180). The eyepoint is `EYEPOINT POSITION`, read with the pose (a new `xyz` SimVar type); the profile's is only a fallback. Plans are timed by `SIMULATION TIME`, read with the pose. A view sequence (Seats & windows, Exterior cams) writes the simulator's own views in turn instead. `holdSec` sets the length of each shot in plans of held shots (`withHold`). When the plan is over, or on `cameraTravelStop`, it gives back the view the pilot had. When the pilot picks another view, it just stops. The subscription exists only while a plan plays. After any camera mode change, the transport writes the view again 300 and 900 ms later, because the simulator completes the mode change after the view and then shows the mode's last view.

`LoadMapping { variables, toAircraftLoad }` is read once per second, on change, apart from the per-frame cockpit read-back, because fuel and weights change every frame in flight. The A32NX profile v5 adds the boarding and refuelling targets to the cockpit variables and translates `loading.loadsheet` into the flyPad's own writes (`a32nx-loading.ts`, [ADR-0017](../adr/0017-weight-and-balance-loadsheet.md)).

The expected read-back is not part of the profile. It is the domain predicate `expectedReadback(command, baseline)` over `CockpitState` ([ADR-0014](../adr/0014-flight-deck-commands.md)). The ECAM control panel keys (CLR, RCL, EMER CANC, ALL, T.O CONFIG) are read by FBW only as H-events (`A32NX_ECP_<key>_PRESSED` / `_RELEASED`), which SimConnect cannot send. The `pressHEvent` action runs them as calculator code (`(>H:…)`) through the MobiFlight WASM module's `MobiFlight.Command` channel, so those keys need the module installed. Everything else still uses native SimConnect.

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

### Simulator CPU budget

The API usually runs on the simulator PC, so everything it asks of MSFS is paid in frame time:

- **Cockpit block** (≈ 280 variables): checked every 2nd frame (`framesOnChange`, every 2) and sent only on change. Values that drift on their own carry a SimConnect change threshold (`SimVarDefinition.epsilon`): N1 0.2 %, fuel tank weights 10 lb, fuel line pressures 0.5 psi, battery volts 0.05 V. Without it, the block was re-sent every frame as soon as the engines ran. Pilot-moved controls (trims, levers, knobs) keep 0, since their read-back tolerances are tighter. A quiet cockpit is still re-published every 500 ms from the position sample.
- **Position:** every 4th frame. **Traffic:** every 2 s within 40 NM. **Load:** once a second, on change.
- **FMS link:** a small change probe every 2 s; the full plan is serialised only when the probe changes (ADR-0012).
- **Process priority:** the API lowers itself to below normal at startup (`RC_PROCESS_PRIORITY`), so the OS always runs MSFS first.

## 17.5 Read-back (command confirmation)

1. `CommandService` (application) checks the command: invariants, aircraft, capability, operational rules and guard. It sends the command, then registers `expectedReadback(cmd, baseline)` with a 1 s timeout.
2. Each `aircraft.cockpitSampled` event is evaluated against the pending predicates. A match emits `command.statusChanged: confirmed` with the measured round trip.
3. A timeout emits `failed` with reason `NO_READBACK`. The UI shows amber NOT CONFIRMED and keeps the real value. A provider error, a disconnect, or a newer command on the same control (`SUPERSEDED`) also fails the command.

## 17.6 Mock & Test providers

| Provider                | Use                    | Behaviour                                                                                                    |
| ----------------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| `MockSimulatorProvider` | dev, demo, e2e         | Simulated A32NX: scripted taxi/flight scenario, commands applied after 30–100 ms latency, deterministic seed |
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
