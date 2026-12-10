/**
 * Performance & Weight-and-Balance bounded context (pure). Phase 10: loadsheet, CG envelopes and
 * limits (ADR-0017); Phase 11: takeoff and landing performance (ADR-0018). Model:
 * docs/architecture/04-domain-model.md §6.9.
 * Licensing note: never copy GPL-licensed calculators (risk R4); aircraft data are facts.
 */
export * from './weight-balance/definition';
export * from './weight-balance/envelope';
export * from './weight-balance/loadsheet';
export * from './weight-balance/a320neo';
export * from './weight-balance/registry';
export * from './takeoff-landing/definition';
export {
  conditionsOf,
  declaredDistances,
  describeWarning,
  MAX_CLEARWAY_RATIO,
  type Conditions,
  type DeclaredDistances,
  type PerformanceWarning,
  type RunwayEntry,
  type SurfaceWeather,
} from './takeoff-landing/conditions';
export * from './takeoff-landing/takeoff';
export * from './takeoff-landing/landing';
export * from './takeoff-landing/takeoff-trim';
export * from './takeoff-landing/a320neo';
export * from './takeoff-landing/registry';
export * from './takeoff-landing/dto';
