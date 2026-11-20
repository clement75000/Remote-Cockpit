# ADR-0007: Intent-based aircraft commands with read-back confirmation

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

Clients control the aircraft. Raw variable writes from the browser would be unsafe, would couple the UI to one aircraft, and would give no confirmation.

## Decision

- Clients send a closed `AircraftCommand` union, e.g. `fcu.setAltitude`.
- The domain validates invariants.
- The active aircraft profile translates the command into `SimAction`s.
- The application confirms it by **read-back**: an expected-state predicate that must be met within 1 s.
- The lifecycle `pending → confirmed | failed | rejected` is published on the `commands` channel.

## Consequences

- ✅ Aircraft-agnostic UI, safe command surface, honest feedback.
- ⚠️ Each new command needs a domain type, a validation rule, and a translation plus read-back per profile. This is deliberate friction.

## Rationale

| Lens            | Rationale                                                                                        |
| --------------- | ------------------------------------------------------------------------------------------------ |
| Aviation        | It follows the "instruction → read-back → confirmation" discipline of crew coordination and ATC. |
| UX              | Pending, confirmed and failed states make the feedback immediate and truthful.                   |
| Technical       | A closed union gives exhaustive handling and blocks injection.                                   |
| Maintainability | Commands are documented by their types.                                                          |
| Scalability     | New aircraft implement the same commands in their profile.                                       |
