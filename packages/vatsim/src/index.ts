/**
 * VATSIM adapters (Phase 9, ADR-0016): data feed v3, VATSpy airports and sectors, the METAR
 * service and the public member API. Read-only: never automates ATC communication (FR-NET-07).
 * VATSIM Connect OAuth is not used; the pilot enters their CID (public data only).
 */
export * from './http';
export * from './feed-client';
export * from './vatspy';
export * from './metar-client';
export * from './member-client';
