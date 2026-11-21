import { flightPhaseOrder, type FlightPhase, type Timestamp } from '@remote-cockpit/domain';
import type { ChecklistDefinition, ChecklistId, ChecklistSet, ItemId } from './definition';
import { evaluatePredicate, type SensingState } from './predicate';

/**
 * `sensedComplete`: ticked by the aircraft state, not by the pilot. `skipped`: deliberately not
 * done (e.g. an item that does not apply today). Both count as done for completion.
 */
export const ITEM_STATUSES = ['pending', 'checked', 'sensedComplete', 'skipped'] as const;
export type ItemStatus = (typeof ITEM_STATUSES)[number];

/** What the pilot can set by hand; `sensedComplete` only ever comes from the aircraft. */
export type ManualItemStatus = Exclude<ItemStatus, 'sensedComplete'>;

/**
 * Checklist progress of one flight (docs §6.8). Only items that are not `pending` are stored, so
 * a session serialises small and a new checklist version keeps old progress readable.
 */
export interface ChecklistSession {
  readonly flightId: string;
  readonly startedAt: Timestamp;
  readonly progress: Readonly<Record<ChecklistId, Readonly<Record<ItemId, ItemStatus>>>>;
}

export interface ItemChange {
  readonly checklistId: ChecklistId;
  readonly itemId: ItemId;
  readonly status: ItemStatus;
}

/** The record without `key`. */
const omit = <V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export const newChecklistSession = (flightId: string, startedAt: Timestamp): ChecklistSession => ({
  flightId,
  startedAt,
  progress: {},
});

export function itemStatus(
  session: ChecklistSession,
  checklistId: ChecklistId,
  itemId: ItemId,
): ItemStatus {
  return session.progress[checklistId]?.[itemId] ?? 'pending';
}

/** Sets one item; returns the same session when nothing changes. */
export function withItemStatus(
  session: ChecklistSession,
  checklistId: ChecklistId,
  itemId: ItemId,
  status: ItemStatus,
): ChecklistSession {
  if (itemStatus(session, checklistId, itemId) === status) return session;
  const others = omit(session.progress[checklistId] ?? {}, itemId);
  const items = status === 'pending' ? others : { ...others, [itemId]: status };
  const lists = omit(session.progress, checklistId);
  return {
    ...session,
    progress: Object.keys(items).length === 0 ? lists : { ...lists, [checklistId]: items },
  };
}

/** Every item of the checklist back to pending. */
export function withChecklistReset(
  session: ChecklistSession,
  checklistId: ChecklistId,
): ChecklistSession {
  if (!(checklistId in session.progress)) return session;
  return { ...session, progress: omit(session.progress, checklistId) };
}

export interface ChecklistProgress {
  /** Items not pending. */
  readonly done: number;
  readonly total: number;
  readonly complete: boolean;
}

export function checklistProgress(
  definition: ChecklistDefinition,
  session: ChecklistSession,
): ChecklistProgress {
  const done = definition.items.filter(
    (item) => itemStatus(session, definition.id, item.id) !== 'pending',
  ).length;
  return { done, total: definition.items.length, complete: done === definition.items.length };
}

/**
 * The checklist due now: the first one, in reading order, that is not complete and belongs to
 * the current phase or a later one. A checklist of a phase already left is not due any more
 * (the pilot sees it as not completed). Without a phase, the first incomplete checklist.
 */
export function dueChecklist(
  set: ChecklistSet,
  session: ChecklistSession,
  phase: FlightPhase | null,
): ChecklistDefinition | null {
  const from = phase === null ? 0 : flightPhaseOrder(phase);
  return (
    set.checklists.find(
      (definition) =>
        flightPhaseOrder(definition.phase) >= from &&
        !checklistProgress(definition, session).complete,
    ) ?? null
  );
}

/** Sensing of one checklist: pending items that hold tick, sensed items that stop holding untick. */
function senseChecklist(
  definition: ChecklistDefinition,
  session: ChecklistSession,
  state: SensingState,
): { readonly session: ChecklistSession; readonly changes: readonly ItemChange[] } {
  let next = session;
  const changes: ItemChange[] = [];
  for (const item of definition.items) {
    if (!item.sensor) continue;
    const current = itemStatus(next, definition.id, item.id);
    if (current !== 'pending' && current !== 'sensedComplete') continue; // the pilot decided
    const holds = evaluatePredicate(item.sensor, state) === true;
    const status: ItemStatus = holds ? 'sensedComplete' : 'pending';
    if (status === current) continue;
    next = withItemStatus(next, definition.id, item.id, status);
    changes.push({ checklistId: definition.id, itemId: item.id, status });
  }
  return { session: next, changes };
}

/**
 * Auto-sensing (FR-OPS-08). Only the **due** checklist senses, and only until it is complete,
 * which then freezes it: in cold & dark, "APU BLEED … OFF" of the AFTER START checklist already
 * holds, and must not tick before the engines are even started. When sensing completes the due
 * checklist, the next one due senses straight away.
 */
export function applySensing(
  set: ChecklistSet,
  session: ChecklistSession,
  phase: FlightPhase | null,
  state: SensingState,
): { readonly session: ChecklistSession; readonly changes: readonly ItemChange[] } {
  let next = session;
  const changes: ItemChange[] = [];
  const sensed = new Set<ChecklistId>();
  for (;;) {
    const due = dueChecklist(set, next, phase);
    if (!due || sensed.has(due.id)) break;
    sensed.add(due.id);
    const result = senseChecklist(due, next, state);
    next = result.session;
    changes.push(...result.changes);
    if (!checklistProgress(due, next).complete) break;
  }
  return { session: next, changes };
}

export const findChecklist = (
  set: ChecklistSet,
  checklistId: ChecklistId,
): ChecklistDefinition | null =>
  set.checklists.find((definition) => definition.id === checklistId) ?? null;
