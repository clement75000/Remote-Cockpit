# ADR-0015: Normal checklists: data-driven sensing of the due checklist, one server-owned session

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Phase 8 delivers the 15 A320 normal checklists (FR-OPS-07), auto-sensed items (FR-OPS-08) and progress that persists across reloads and devices for the current flight (FR-OPS-09). Four decisions shape every checklist and aircraft added after it, and are hard to reverse:

1. how a sensed item describes the aircraft state it waits for;
2. **which** checklists sense at any moment;
3. who owns the progress, and where it is stored;
4. how the flight phase, which selects the checklist due, is derived.

## Decision

### Checklists are data; sensors are declarative predicates

- `packages/checklist` (pure) holds `ChecklistDefinition { id, title, phase, items }` and items `{ id, challenge, response, sensor? }`. The A320 set is a plain data module (`a320-normal-checklists.ts`); a new aircraft adds a set, with no change in the core (NFR-13).
- A sensor is a serialisable `StatePredicate`, never code: `equals`, `oneOf`, `between` on a dotted path into `{ cockpit: CockpitState, position }`, combined with `all` / `any`. Example: `{ kind: 'equals', path: 'cockpit.lighting.beacon', value: 'on' }`.
- Paths follow own properties only (no prototype access). A path the state does not provide evaluates to "unknown", and the item is then simply checked by hand. A unit test walks every sensor of every checklist against the state model, so a typo or a renamed field fails CI instead of silently never ticking.
- Items without a readable state (briefings, clearances, cabin) have no sensor. 70 of the 102 A320 items (about two thirds) sense; the landing gear lines sense since the gear read-back was added.

### Only the **due** checklist senses

- The due checklist is the first, in reading order, that is not complete and belongs to the current flight phase or a later one.
- Only that checklist senses, live (on the aircraft samples, at most every 250 ms; pilot actions and phase changes sense at once): a pending item whose predicate holds becomes `sensedComplete`, and a sensed item whose predicate stops holding returns to `pending`. Once the checklist is complete it **freezes**, and the next one due senses at once.
- Sensing every checklist of the current phase was rejected. In cold & dark, "APU BLEED … OFF" and "ENG MODE SEL … NORM" of AFTER START already hold, and would tick before the engines are even started. SECURING items would hold at the start of every flight.
- Items the pilot checked or skipped are never touched by sensing. A tap on an AUTO item confirms it (`checked`); unchecking an item hands it back to sensing.

### One session, owned by the server, stored as JSON

- `ChecklistService` (application) holds one `ChecklistSession { flightId, startedAt, progress }` for the installation. Every device shows the same progress, like the flight plan (ADR-0011). Only items that are not pending are stored.
- It is written atomically to `RC_DATA_DIR/checklist-session.json` on every change, and restored at start-up. The state-management doc planned SQLite; one small JSON file matches the other repositories and needs no native dependency. A later move to SQLite only replaces the repository behind the `ChecklistSessionRepository` port.
- A new session starts when the simulator loads a flight (`simulator.flightLoaded`, the same signal that resets the flight plan), or when the pilot asks for a new flight. Reconnecting the simulator or restarting the API keeps the session.
- REST: `GET /checklists`, `GET /checklists/session`, `PUT /checklists/session/:checklistId/items/:itemId`, `DELETE /checklists/session/:checklistId` (reset), `DELETE /checklists/session` (new flight). Every answer is the whole session, and so is every push on the `checklist` channel (latest-value delivery never loses an update). Clients cannot set `sensedComplete`.
- The web client updates optimistically and rolls back on failure (§16.3).

### The flight phase is a pure domain tracker

- `advanceFlightPhase(tracker, sample)` (domain) derives `preflight → taxiOut → takeoff → climb → cruise → descent → approach → landing → taxiIn → parked` from the position samples, with flaps and parking brake from the cockpit read-back when available. It keeps the history the regime lacks: the departure field elevation (take-off height), how long a level-off, descent or climb has lasted, how long the aircraft has been stopped.
- The only backward steps are a rejected take-off (taxi-out again), a go-around (climb again) and a new departure after parking.
- `FlightPhaseService` (application) publishes `aircraft.phaseChanged`. The phase is not persisted: after a restart it is inferred from the next sample.

## Consequences

- ✅ A pilot flying the normal flows sees most lines tick themselves, in order, and never sees a line tick before its time.
- ✅ Checklist data is checked against the state model at test time; adding a checklist or an aircraft needs no code in the core.
- ✅ Progress survives reloads, API restarts and simulator reconnects, and is shared by every device.
- ⚠️ The phase is inferred, not read. Thresholds (cruise after 60 s level, approach below 10 000 ft or with flaps, parked after 30 s stopped with the parking brake set) can misjudge unusual profiles. The pilot can open any checklist at any time, and manual checks always work.
- ⚠️ After an API restart, a phase that needs history is inferred again from one sample. An aircraft stopped after landing reads as `preflight`, so PARKING becomes due only after the next phase change.
- ⚠️ The checklist wording is written for simulator use from the usual A320 flows. It is not an airline or manufacturer document.

## Rationale

| Lens            | Rationale                                                                                                           |
| --------------- | ------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Checklists are read in sequence, one at a time; sensing only the due one mirrors that and never pre-empts the flow. |
| UX              | One big CHECK key always names the line it acts on; AUTO lines are labelled, so colour is never the only signal.    |
| Technical       | Predicates are data, so they serialise, test and validate; the phase tracker and the session model are pure.        |
| Maintainability | Aircraft knowledge stays in one data module per type; the sensing rules are written once.                           |
| Scalability     | New aircraft add a checklist set; SQLite or per-user sessions replace the repository behind the same port.          |
