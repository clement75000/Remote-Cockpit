# ADR-0008: React Query for server state, Zustand for client state

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

The brief requires single sources of truth and forbids duplicated state.

## Decision

- **TanStack Query** owns everything that originates on the server, including WS-pushed telemetry, which is written into the cache with `setQueryData`.
- **Zustand** owns client-only state: preferences, layout, drafts and the pairing token.
- One `queryKeys` factory.
- The ownership matrix lives in [12-state-management](../architecture/12-state-management.md).

## Consequences

- ✅ No sync code between stores; cache invalidation in one place.
- ⚠️ Developers must check the ownership matrix before adding state. This is part of the review checklist.

## Rationale

| Lens            | Rationale                                                                             |
| --------------- | ------------------------------------------------------------------------------------- |
| Aviation        | Displayed values always come from the aircraft (the source), never from a local copy. |
| UX              | Caching and instant re-renders across workspaces.                                     |
| Technical       | Each library is used for what it is best at.                                          |
| Maintainability | A small, predictable state surface.                                                   |
| Scalability     | Adding features adds query keys, not new state machinery.                             |
