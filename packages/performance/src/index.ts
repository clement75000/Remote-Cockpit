/**
 * Performance & Weight-and-Balance bounded context (pure). Phase 10: loadsheet, CG envelopes and
 * limits; Phase 11: takeoff and landing performance. Model: docs/architecture/04-domain-model.md
 * §6.9, decisions: ADR-0017.
 * Licensing note: never copy GPL-licensed calculators (risk R4); aircraft data are facts.
 */
export * from './weight-balance/definition';
export * from './weight-balance/envelope';
export * from './weight-balance/loadsheet';
export * from './weight-balance/a320neo';
export * from './weight-balance/registry';
