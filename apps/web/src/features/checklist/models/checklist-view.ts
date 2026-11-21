import type {
  ChecklistDefinitionDto,
  ChecklistSessionDto,
  ChecklistSetDto,
  FlightPhaseDto,
  ItemStatusDto,
} from '@remote-cockpit/shared';

/** Flight phases as the pilot reads them. */
export const PHASE_LABELS: Readonly<Record<FlightPhaseDto, string>> = {
  preflight: 'Preflight',
  taxiOut: 'Taxi out',
  takeoff: 'Takeoff',
  climb: 'Climb',
  cruise: 'Cruise',
  descent: 'Descent',
  approach: 'Approach',
  landing: 'Landing',
  taxiIn: 'Taxi in',
  parked: 'Parked',
};

const PHASE_ORDER: readonly FlightPhaseDto[] = [
  'preflight',
  'taxiOut',
  'takeoff',
  'climb',
  'cruise',
  'descent',
  'approach',
  'landing',
  'taxiIn',
  'parked',
];

/** Short status word next to each item: colour is never the only signal. */
export const STATUS_LABELS: Readonly<Record<ItemStatusDto, string>> = {
  pending: 'Pending',
  checked: 'Checked',
  sensedComplete: 'Auto',
  skipped: 'Skipped',
};

/** The record without `key`. */
const omit = <V>(record: Readonly<Record<string, V>>, key: string): Record<string, V> =>
  Object.fromEntries(Object.entries(record).filter(([k]) => k !== key));

export const statusOf = (
  session: ChecklistSessionDto | null,
  checklistId: string,
  itemId: string,
): ItemStatusDto => session?.progress[checklistId]?.[itemId] ?? 'pending';

export const isDone = (status: ItemStatusDto): boolean => status !== 'pending';

/**
 * What a tap on an item does. A pending item is checked; a done item is unchecked; an item the
 * aircraft ticked (AUTO) is confirmed by the pilot, so it stays done whatever the sensor says.
 */
export function tapStatus(status: ItemStatusDto): 'pending' | 'checked' {
  switch (status) {
    case 'pending':
    case 'sensedComplete':
      return 'checked';
    case 'checked':
    case 'skipped':
      return 'pending';
  }
}

/** One row of the checklist index. */
export interface ChecklistEntry {
  readonly id: string;
  readonly title: string;
  readonly phase: FlightPhaseDto;
  readonly done: number;
  readonly total: number;
  readonly state: 'complete' | 'due' | 'missed' | 'open';
}

/** A checklist of a phase already left, not completed: the pilot must see it was missed. */
const isMissed = (definition: ChecklistDefinitionDto, phase: FlightPhaseDto | null): boolean =>
  phase !== null && PHASE_ORDER.indexOf(definition.phase) < PHASE_ORDER.indexOf(phase);

export function checklistEntries(
  set: ChecklistSetDto,
  session: ChecklistSessionDto | null,
): readonly ChecklistEntry[] {
  return set.checklists.map((definition) => {
    const done = definition.items.filter((item) =>
      isDone(statusOf(session, definition.id, item.id)),
    ).length;
    const total = definition.items.length;
    const state: ChecklistEntry['state'] =
      done === total
        ? 'complete'
        : session?.due === definition.id
          ? 'due'
          : isMissed(definition, session?.phase ?? null)
            ? 'missed'
            : 'open';
    return {
      id: definition.id,
      title: definition.title,
      phase: definition.phase,
      done,
      total,
      state,
    };
  });
}

/** The first item still to do, for the big CHECK key. */
export function nextPendingItem(
  definition: ChecklistDefinitionDto,
  session: ChecklistSessionDto | null,
): ChecklistDefinitionDto['items'][number] | null {
  return (
    definition.items.find((item) => !isDone(statusOf(session, definition.id, item.id))) ?? null
  );
}

/** The checklist after this one in reading order, or `null` after the last. */
export function nextChecklist(
  set: ChecklistSetDto,
  checklistId: string,
): ChecklistDefinitionDto | null {
  const index = set.checklists.findIndex((definition) => definition.id === checklistId);
  return index < 0 ? null : (set.checklists[index + 1] ?? null);
}

/** The session with one item changed: the optimistic value while the server confirms. */
export function withItemStatus(
  session: ChecklistSessionDto,
  checklistId: string,
  itemId: string,
  status: ItemStatusDto,
): ChecklistSessionDto {
  const others = omit(session.progress[checklistId] ?? {}, itemId);
  const items = status === 'pending' ? others : { ...others, [itemId]: status };
  return { ...session, progress: { ...session.progress, [checklistId]: items } };
}

export function withChecklistReset(
  session: ChecklistSessionDto,
  checklistId: string,
): ChecklistSessionDto {
  return { ...session, progress: omit(session.progress, checklistId) };
}

export const checklistUrl = (checklistId: string): string =>
  `/operations/checklists/${encodeURIComponent(checklistId)}`;
