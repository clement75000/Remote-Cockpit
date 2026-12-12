import { assertNever } from '@remote-cockpit/shared';
import type { CockpitState, PositionState } from '@remote-cockpit/domain';

/**
 * What a sensor can look at: the flight deck read-back and the aircraft position. Paths start
 * with the group, e.g. `cockpit.lighting.beacon` or `position.onGround`.
 */
export interface SensingState {
  readonly cockpit: CockpitState;
  readonly position: PositionState | null;
}

export type SensedValue = string | number | boolean | null;

/**
 * Declarative, serialisable predicate over `SensingState` (docs §6.8). Never code: checklists are
 * data, so a new aircraft gets its checklists without a change in the core.
 */
export type StatePredicate =
  | { readonly kind: 'equals'; readonly path: string; readonly value: SensedValue }
  | { readonly kind: 'oneOf'; readonly path: string; readonly values: readonly SensedValue[] }
  /** Inclusive numeric range; either bound may be left out. */
  | {
      readonly kind: 'between';
      readonly path: string;
      readonly min?: number;
      readonly max?: number;
    }
  | { readonly kind: 'all'; readonly of: readonly StatePredicate[] }
  | { readonly kind: 'any'; readonly of: readonly StatePredicate[] }
  /** Holds when the inner predicate does not; unknown stays unknown. */
  | { readonly kind: 'not'; readonly of: StatePredicate };

const isSensedValue = (value: unknown): value is SensedValue =>
  value === null || ['string', 'number', 'boolean'].includes(typeof value);

/**
 * The value at a dotted path, or `undefined` when the path does not lead to a plain value. Only
 * own properties are followed, so a path can never reach the prototype chain.
 */
export function readPath(root: unknown, path: string): SensedValue | undefined {
  let current: unknown = root;
  for (const segment of path.split('.')) {
    if (typeof current !== 'object' || current === null || !Object.hasOwn(current, segment)) {
      return undefined;
    }
    const next: unknown = Reflect.get(current, segment);
    current = next;
  }
  return isSensedValue(current) ? current : undefined;
}

/**
 * Evaluates a predicate. `null` means it cannot be told (a path the aircraft does not provide):
 * the item is then not sensed, and the pilot checks it by hand.
 */
export function evaluatePredicate(predicate: StatePredicate, state: SensingState): boolean | null {
  switch (predicate.kind) {
    case 'equals': {
      const value = readPath(state, predicate.path);
      return value === undefined ? null : value === predicate.value;
    }
    case 'oneOf': {
      const value = readPath(state, predicate.path);
      return value === undefined ? null : predicate.values.includes(value);
    }
    case 'between': {
      const value = readPath(state, predicate.path);
      if (typeof value !== 'number') return null;
      return (
        (predicate.min === undefined || value >= predicate.min) &&
        (predicate.max === undefined || value <= predicate.max)
      );
    }
    case 'all': {
      let result: boolean | null = true;
      for (const part of predicate.of) {
        const value = evaluatePredicate(part, state);
        if (value === false) return false;
        if (value === null) result = null;
      }
      return result;
    }
    case 'any': {
      let result: boolean | null = false;
      for (const part of predicate.of) {
        const value = evaluatePredicate(part, state);
        if (value === true) return true;
        if (value === null) result = null;
      }
      return result;
    }
    case 'not': {
      const value = evaluatePredicate(predicate.of, state);
      return value === null ? null : !value;
    }
    default:
      return assertNever(predicate);
  }
}

/** Every path a predicate reads; used to check checklist data against the state model. */
export function predicatePaths(predicate: StatePredicate): readonly string[] {
  switch (predicate.kind) {
    case 'equals':
    case 'oneOf':
    case 'between':
      return [predicate.path];
    case 'all':
    case 'any':
      return predicate.of.flatMap(predicatePaths);
    case 'not':
      return predicatePaths(predicate.of);
    default:
      return assertNever(predicate);
  }
}

// ── Builders, so checklist data reads like the panel ─────────────────────────

export const equals = (path: string, value: SensedValue): StatePredicate => ({
  kind: 'equals',
  path,
  value,
});
export const oneOf = (path: string, values: readonly SensedValue[]): StatePredicate => ({
  kind: 'oneOf',
  path,
  values,
});
export const between = (path: string, min: number, max: number): StatePredicate => ({
  kind: 'between',
  path,
  min,
  max,
});
/** At or above `min` (inclusive), with no upper bound. */
export const atLeast = (path: string, min: number): StatePredicate => ({
  kind: 'between',
  path,
  min,
});
export const all = (...of: readonly StatePredicate[]): StatePredicate => ({ kind: 'all', of });
export const any = (...of: readonly StatePredicate[]): StatePredicate => ({ kind: 'any', of });
export const not = (of: StatePredicate): StatePredicate => ({ kind: 'not', of });
