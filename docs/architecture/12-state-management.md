# 12 — State Management Strategy

> Deliverable covered: **(16) State Management Strategy**

## 16.1 Ownership matrix: one source of truth per datum

| Data                                                    | Owner (truth)                        | Client mechanism                                                        | Persistence  |
| ------------------------------------------------------- | ------------------------------------ | ----------------------------------------------------------------------- | ------------ |
| Aircraft state (position, FCU, systems)                 | Simulator, via backend               | React Query cache, **fed by WS**                                        | none (live)  |
| Aircraft capabilities                                   | Backend                              | React Query (`staleTime: Infinity`, invalidated on `aircraft.detected`) | none         |
| Command status                                          | Backend                              | React Query mutation + `commands` channel                               | audit log    |
| Airport layouts                                         | Backend (provider cache)             | React Query (`staleTime: 24 h`)                                         | SQLite cache |
| Flight plan / vertical profile                          | Backend                              | React Query                                                             | none         |
| VATSIM data                                             | Backend (feed every 15 s, on demand) | React Query (`refetchInterval` disabled; `network` event invalidates)   | VATSpy cache |
| VATSIM CID, extra METAR stations                        | Client                               | Zustand (preferences)                                                   | localStorage |
| ATC assistant clearance notes                           | Client                               | Zustand (draft)                                                         | localStorage |
| METARs                                                  | Backend (5 min cache per station)    | React Query (`refetchInterval` 5 min)                                   | none         |
| Weather / OFP                                           | Backend                              | React Query (`staleTime: 5 min`)                                        | cache        |
| Checklist progress                                      | **Backend** (per flight)             | React Query + optimistic mutations                                      | JSON file    |
| Theme, density, units, layout                           | Client                               | **Zustand** + `persist` (localStorage)                                  | localStorage |
| Last page per section, pinned secondary pane            | Client                               | Zustand                                                                 | localStorage |
| Taxi instruction draft, form drafts                     | Client                               | Zustand (session) or component state                                    | none         |
| Loadsheet draft (W&B entries, Phase 10)                 | Client                               | Zustand + `persist`                                                     | localStorage |
| Performance drafts (takeoff, landing entries, Phase 11) | Client                               | Zustand + `persist` (`rc-performance`)                                  | localStorage |
| Pairing token                                           | Client                               | Zustand `persist` (separate store)                                      | localStorage |

**Rules:**

1. **Server data never lives in Zustand.** If it came from the API or WS, it is in React Query.
2. **No derived state is stored.** Derived values (e.g. "distance to constraint") are computed in selectors and hooks with pure functions from domain packages.
3. **Component state** (`useState`) is for ephemeral UI only (open popover, hover).

## 16.2 WS → React Query bridge

```ts
// apps/web/src/shared/telemetry/bridge.ts (Phase 1)
ws.on('event', (msg) => {
  switch (msg.channel) {
    case 'aircraft.position':
      queryClient.setQueryData(queryKeys.aircraft.state(), (prev) =>
        mergePosition(prev, msg.payload),
      );
      break;
    case 'aircraft.detected':
      void queryClient.invalidateQueries({ queryKey: queryKeys.aircraft.capabilities() });
      break;
    // … exhaustive over Channel (compile-time `never` check)
  }
});
```

- Query keys come from **one factory** (`queryKeys`), so there are no string literals scattered through components.
- High-frequency channels use `structuralSharing`, and components select narrow slices (`select:`). A position update then does not re-render the FCU.
- **Sampled channels follow the screen** (`shared/telemetry/channel-demand.ts`): `aircraft.position`, `aircraft.autoflight`, `aircraft.systems`, `aircraft.load`, `traffic`, `flightPlan.progress` and `vnav.status` are subscribed only while a mounted component observes their query, and released 5 s after the last one unmounts (so moving between pages that both show them does not churn). The event-driven channels (`ALWAYS_ON_CHANNELS` in `bridge.ts`) stay subscribed. A channel subscribed again answers with a snapshot, so a page never shows an old value for longer than one round trip. Telemetry queries must be read through `useQuery` for this to see them.
- **Query helpers** (`shared/api/use-server-query.ts`): `useLiveQuery` is the paired-only, REST-bootstrapped query the WebSocket then keeps current (`staleTime: Infinity`, no retry). `usePushedQuery` is a query only the WebSocket fills. `useOptimisticMutation` shows a change at once, lets the server's answer replace it and rolls back on failure (checklists, card camera views).

## 16.3 Optimistic commands

1. `useAircraftCommand()` wraps `useMutation`.
2. `onMutate` writes a _pending overlay_, kept in a separate query key `commands.pending`, never in the aircraft state itself.
3. The `commands` channel confirms or fails the command, and the overlay is cleared.
4. The displayed value is always the sim's read-back. The overlay only drives the ⟳ indicator. This prevents "UI says ALT 350, aircraft says 330" divergence.

**Implementation (Phase 7):**

- `useFlightDeckCommands()` (`features/flight-deck/hooks`) wraps `useMutation`. The pending overlay is the set of commands whose POST is still in flight. The server publishes `pending` before it answers.
- The `commands` channel carries the recent log, newest change first. It gives each control its lifecycle, keyed by the command's target.
- Read-back values come from the `aircraft.autoflight` and `aircraft.systems` channels.
- A guarded command first opens a confirmation dialog (the domain `commandGuard` rule). A `GUARD_CONFIRMATION_REQUIRED` answer from the server opens it too.

## 16.4 Zustand stores (small, sliced)

```
usePreferencesStore   theme, density, units, mapOrientation, vnavView, vnavTerrain  (persisted)
useLayoutStore        lastPageBySection, lastPage, pinned         (persisted, v2)
useAlertStore         entries (global alert log), listOpen        (memory only)
useSessionStore       taxiDraft, dismissedSuggestions               (session)
usePairingStore       deviceToken                                   (persisted, separate key)
```

Each store is under 60 lines, exposes typed selectors, and holds no business logic. Validation lives in domain packages.

### Rationale

| Lens            | Rationale                                                                                                                   |
| --------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Displayed values are always the aircraft's, the same principle as PFD values coming from ADIRU, not from the pilot's input. |
| UX              | Optimistic pending indicators give immediate feedback without lying about state.                                            |
| Technical       | React Query handles caching, dedupe and invalidation; Zustand is minimal for client-only state.                             |
| Maintainability | The ownership matrix makes "where does this live?" a lookup, not a debate.                                                  |
| Scalability     | Narrow selectors and channel-based updates keep render cost flat as features grow.                                          |
