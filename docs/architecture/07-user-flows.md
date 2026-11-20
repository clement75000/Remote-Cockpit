# 07 — User Flows

> Deliverable covered: **(10) User Flows**

These are the five critical workflows. Each is also an end-to-end test scenario (Playwright, against `MockSimulatorProvider`).

## UF-1 Startup (cold & dark → engines running)

```mermaid
flowchart TD
  A[Open app on tablet] --> B{Device paired?}
  B -- no --> C[Enter pairing code shown on sim PC] --> D
  B -- yes --> D[Status strip: SIM connected · A32NX detected]
  D --> E[Operations › Checklists › COLD & DARK]
  E --> F[Flight Deck › Engines: BAT ON, EXT PWR / APU MASTER → APU START]
  F --> G[Checklist items auto-sense ✓ as state changes]
  G --> H[COCKPIT PREP → BEFORE START checklists]
  H --> I[Flight Deck › Lighting: BEACON ON]
  I --> J[Ground › Pushback]
  J --> K[Engines: ENG MASTER 2 → guarded confirm → ENG MASTER 1]
  K --> L[AFTER START checklist complete → shell suggests Taxi Assistant]
```

## UF-2 Taxi (ATC clearance → hold short)

```mermaid
flowchart TD
  A[ATC: 'Taxi via A, A3, B, hold short 26L'] --> B[Navigation › Airport map or ATC Assistant]
  B --> C[Pilot types/taps 'A A3 B HS 26L']
  C --> D{Parser OK?}
  D -- no --> E[Inline error: 'A3 not found — did you mean A4?']
  E --> C
  D -- yes --> F{Route resolvable?}
  F -- no --> G[Show partial route + break point in red]
  F -- yes --> H[Route highlighted magenta · hold-short bar red · remaining 1.8 km]
  H --> I[Aircraft auto-centred; progress updates 5 Hz]
  I --> J{Deviation?}
  J -- yes --> K[Amber banner 'OFF ROUTE — expected B, on C'] --> I
  J -- no --> L{≤ 100 m to hold short?}
  L -- yes --> M[Red banner 'HOLD SHORT 26L — 80 m']
  L -- no --> I
```

## UF-3 Departure

1. Operations › Performance: inputs prefilled from the OFP, W&B and METAR → FLEX/V-speeds → pilot enters them into the MCDU (the app never writes the speeds to the FMS without an explicit action).
2. BEFORE TAKEOFF checklist → Lighting (STROBE ON, LANDING ON) via the quick action "Lineup".
3. After takeoff: Navigation › VNAV shows climb profile, TOC and next constraint (e.g. `ROXOG ≤ FL070`).
4. AFTER TAKEOFF / CLIMB checklists are suggested at the phase transitions.

## UF-4 Arrival

1. Operations › Weather: destination ATIS/METAR → Online › ATIS (if on VATSIM).
2. Operations › Briefing › Arrival: STAR, approach, landing performance (LDR CONF FULL / AUTOBRAKE LO).
3. Navigation › VNAV: TOD marker, "DES in 12 NM"; the descent advisor shows the required V/S for the next constraint.
4. DESCENT / APPROACH / LANDING checklists.
5. After landing: the taxi-in flow (UF-2) to the assigned stand.

## UF-5 Checklist completion

```mermaid
stateDiagram-v2
  [*] --> Suggested: phase change
  Suggested --> Open: pilot taps
  Open --> InProgress: first item checked
  InProgress --> InProgress: check / sensed / skip item
  InProgress --> Complete: all items checked/sensed/skipped
  Complete --> [*]: status strip shows next checklist
  InProgress --> Open: reset (confirm)
```

**Rules:**

- A sensed item shows a green ✓ with a "sensor" glyph. The pilot can still override it.
- A skipped item stays amber in the summary, so the pilot is aware of it.
- Progress persists server-side per flight (FR-OPS-09).

### Rationale

| Lens            | Rationale                                                                         |
| --------------- | --------------------------------------------------------------------------------- |
| Aviation        | The flows follow FCOM normal procedures and real clearance phraseology.           |
| UX              | Each flow has at most one input step per task, and errors are recoverable inline. |
| Technical       | Flows double as e2e scenarios, so documentation and tests cannot drift apart.     |
| Maintainability | Changing a flow changes a test, which gives visible review signal.                |
| Scalability     | Per-aircraft flows reuse the same structure with different checklist data.        |
