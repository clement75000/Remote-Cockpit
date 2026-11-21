import type { FlightPhase } from '@remote-cockpit/domain';
import type { StatePredicate } from './predicate';

export type ChecklistId = string;
export type ItemId = string;

/** One challenge/response line, e.g. `BEACON … ON`. */
export interface ChecklistItemDefinition {
  readonly id: ItemId;
  readonly challenge: string;
  readonly response: string;
  /** When present, the item ticks itself while the aircraft state satisfies it (FR-OPS-08). */
  readonly sensor?: StatePredicate;
}

export interface ChecklistDefinition {
  readonly id: ChecklistId;
  readonly title: string;
  /** The flight phase in which this checklist is read. */
  readonly phase: FlightPhase;
  readonly items: readonly ChecklistItemDefinition[];
}

/** The normal checklists of one aircraft type, in the order they are read. */
export interface ChecklistSet {
  readonly id: string;
  readonly title: string;
  readonly checklists: readonly ChecklistDefinition[];
}
