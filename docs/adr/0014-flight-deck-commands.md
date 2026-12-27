# ADR-0014: Flight Deck commands: domain read-back, server-side guards, native SimConnect writes

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Phase 7 implements [ADR-0007](0007-intent-commands-with-readback.md) for the FlyByWire A32NX: FCU, autoflight pushbuttons, lighting, engines and APU, fire pushbuttons, radios and ground controls, with a p95 round trip under 150 ms and guarded actions. Four decisions shape every command added after it and are hard to reverse:

1. where a command's expected read-back is defined;
2. what state the read-back is checked against;
3. where guarded actions are enforced;
4. how commands reach the aircraft. ADR-0003 named the MobiFlight WASM module for L-vars and H-events.

## Decision

### Read-back is a domain predicate over a domain `CockpitState`

- The domain (`packages/domain/src/cockpit`) defines `CockpitState`, the read model of the flight deck controls: FCU windows and annunciators, lights, engines, APU, fire pushbuttons, radios and the transponder, parking brake and doors.
- `expectedReadback(command, baseline)` is a **pure, aircraft-agnostic** predicate on that state: `fcu.setAltitude 35000` is confirmed when `autoflight.selectedAltitude === 35000`. `baseline` is the state at submit time, for relative effects such as a COM swap or a door that starts moving.
- Aircraft profiles do two things only. They map their variables into `CockpitState` (the ACL), and they translate commands into `SimAction`s. A new aircraft therefore gets read-back for free once its ACL is right. The profile's translation receives the current state, so controls that only toggle (A32NX pushbuttons, seat belts, runway turn-off lights, doors) stay idempotent intents.
- Commands state the **desired** state (`autoflight.set {button, on}`), never a toggle. Sending one twice is harmless, and its read-back is unambiguous.
- The cockpit state is published as its own event, `aircraft.cockpitSampled`, read **on change every frame** (since 2026-11: checked every 2nd frame, with a change threshold on the analog values that drift on their own, see [13-simulator-integration.md](../architecture/13-simulator-integration.md#simulator-cpu-budget)). It is separate from the 10 Hz position sample, and it is sent to clients on the existing `aircraft.autoflight` (≤ 10 Hz) and `aircraft.systems` (≤ 4 Hz) channels.

### `CommandService` in the application layer owns the lifecycle

`pending → confirmed | failed | rejected`, published as `command.statusChanged` and on the `commands` channel as the recent log (latest-value delivery never loses an update).

- **Rejected** (never sent, `422`, or `409` when the simulator is not ready):
  - value invariants (`FCU_ALT_OUT_OF_RANGE`, `INVALID_FREQUENCY` …);
  - no simulator, no aircraft, or a missing capability;
  - operational rules (`NOT_STOPPED_ON_GROUND`, `DOOR_MOVING`, `APU_MASTER_OFF`, `SPEED_MODE_MISMATCH`, `VERTICAL_MODE_MISMATCH`);
  - an unconfirmed guard (`GUARD_CONFIRMATION_REQUIRED`).
- **Failed:**
  - `NO_READBACK` after 1 s;
  - `PROVIDER_ERROR`;
  - `DISCONNECTED`;
  - `SUPERSEDED`: a newer command on the same control replaced it.
- **Round trip** (submit → read-back) is measured per command. Its p50, p95 and max are exposed on `GET /api/v1/commands` and on the Flight Deck STATUS page.

### Guarded actions are enforced by the server, mirrored by the UI

`commandGuard(command, context)` is a domain rule. The server refuses a guarded command unless the request carries `guardConfirmed: true`. The web app runs the same function first and shows a confirmation dialog. If the server asks for a confirmation the client did not expect (the context changed), the dialog opens from the `GUARD_CONFIRMATION_REQUIRED` answer.

| Command                          | Guarded when                   | Severity                   |
| -------------------------------- | ------------------------------ | -------------------------- |
| `engine.master` (ENG 1/2 MASTER) | always (FR-FD-05)              | warning when OFF in flight |
| `fire.pushButton` (ENG 1/2, APU) | releasing the pushbutton       | warning                    |
| `apu.master`                     | switching OFF                  | caution                    |
| `door.set`                       | always (and refused if moving) | caution                    |
| `overhead.pushbutton` (RAM AIR)  | always (under its black guard) | caution                    |
| `ground.parkingBrake`            | setting ON above 5 kt GS       | warning                    |
| `transponder.setCode`            | 7500, 7600 or 7700             | warning                    |

The confirmation dialog can be turned off in Settings (`confirmDestructive`, off by default). RAM AIR also has its own app-side guard: the first press lifts the guard and sends nothing, and the guard stays up until it is closed with its ×. So RAM AIR can never be pressed by mistake, even with the dialog off. The A32NX does not report the position of this guard, so the app's guard does not follow the aircraft.

The design system mentions a 5 s confirmation window for `GuardedAction`. The guard is instead a modal dialog with an explicit Confirm. It is not timed, but it cannot be confirmed by accident, because Cancel takes the initial focus.

### Commands reach the A32NX through native SimConnect

- **K-events and A32NX custom events.** `A32NX.FCU_ALT_SET`, `A32NX.FCU_AP_1_PUSH` and the other `A32NX.*` events are mapped with `SimConnect_MapClientEventToSimEvent` and transmitted. Negative values go as their 32-bit pattern.
- **L-vars** (`L:A32NX_PARK_BRAKE_LEVER_POS`, `L:LIGHTING_STROBE_0` …) are read and written through SimConnect data definitions, which current MSFS 2020 and MSFS 2024 builds accept for `L:` names.
- `SimAction` therefore has two kinds, `sendEvent` and `setLVar`. **The MobiFlight WASM module is not required** for the A32NX mapping. H-events and calculator code stay out of the union until a profile needs them. When one does, the MobiFlight client becomes another executor behind the same `SimAction`s, with no domain, application or UI change.
- The A32NX profile is now **version 2**. All variable and event names live in `packages/simconnect/src/profiles/a32nx`, with unit tests for every mapping (risk R2).

## Consequences

- ✅ One read-back definition per command for every aircraft; profiles carry only names and encodings.
- ✅ A guard can never be skipped by a client: the server is authoritative, and the UI asks first so the pilot rarely sees a refusal.
- ✅ No third-party WASM prerequisite for the Flight Deck (risk R10 shrinks).
- ✅ Measured against the Mock (real timers, 30 commands, simulated SimConnect latency 30–100 ms): p95 99–113 ms over three runs (p50 64 ms). The test asserts p95 < 150 ms.
- ⚠️ The A32NX names come from FlyByWire's documentation and source, not from a live session in this phase. They must pass the manual smoke checklist against a live aircraft before a release (docs §17.7). A wrong name shows up honestly as `NO_READBACK`, never as a false confirmation.
- ⚠️ Native SimConnect `L:` access depends on the simulator build. If a build refuses it, the MobiFlight executor must be added (see above).
- ⚠️ `CockpitState` is a shared-kernel type. Adding a control means touching the domain state, the DTO and every profile's ACL. This is deliberate, as in ADR-0007.

## Rationale

| Lens            | Rationale                                                                                                                         |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Confirmation is what the aircraft shows, as in a read-back; guards mirror the physical guards on ENG MASTER and fire pushbuttons. |
| UX              | Every control says SENDING, CONFIRMED, NOT CONFIRMED or REFUSED in words, and always displays the aircraft's value.               |
| Technical       | Pure predicates and rules are unit-tested without a simulator; the same guard runs in the browser and on the server.              |
| Maintainability | Aircraft knowledge stays in one versioned profile; the read-back logic is written once in the domain.                             |
| Scalability     | Fenix, PMDG and others add an ACL and a translation; MobiFlight or another transport slots in behind `SimAction`.                 |
