# ADR-0005: WebSocket event channel for telemetry

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

Aircraft state changes at simulator frame rate. Several clients (tablet, second monitor) need consistent, low-latency views.

## Decision

- One WebSocket per client at `/ws` with a versioned envelope, channel subscriptions, snapshot-on-subscribe, per-channel throttling and sequence numbers ([11-api-design](../architecture/11-api-design.md)).
- REST remains for queries, commands and bootstrap.
- We rejected SSE (no client→server subscription messages) and polling (latency and load).

## Consequences

- ✅ Every device sees the same state within one telemetry tick.
- ⚠️ Reconnect and gap handling must be implemented carefully, using `seq` and REST refetch.

## Rationale

| Lens            | Rationale                                                                |
| --------------- | ------------------------------------------------------------------------ |
| Aviation        | Like a data bus, one source broadcast to all displays.                   |
| UX              | Immediate feedback (< 150 ms) for controls.                              |
| Technical       | Bidirectional, low overhead, natively supported by Fastify and browsers. |
| Maintainability | Typed channel catalogue with zod payloads.                               |
| Scalability     | Clients pay only for the channels they subscribe to.                     |
