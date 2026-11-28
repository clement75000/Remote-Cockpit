import {
  applySensing,
  dueChecklist,
  findChecklist,
  newChecklistSession,
  withChecklistReset,
  withItemStatus,
  type ChecklistId,
  type ChecklistSession,
  type ChecklistSet,
  type ItemId,
  type ManualItemStatus,
} from '@remote-cockpit/checklist';
import type { FlightPhase } from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { EventBus } from '../events/event-bus';
import type {
  ChecklistSessionRepository,
  Clock,
  IAircraftStateService,
  Unsubscribe,
} from '../ports';
import type { FlightPhaseService } from './flight-phase-service';

export interface ChecklistServiceOptions {
  readonly eventBus: EventBus;
  readonly repository: ChecklistSessionRepository;
  readonly clock: Clock;
  /** Id of a new flight's session. */
  readonly newId: () => string;
  /** The normal checklists of the aircraft (data, ADR-0015). */
  readonly checklists: ChecklistSet;
  readonly aircraftState: Pick<IAircraftStateService, 'cockpit' | 'current'>;
  readonly flightPhase: Pick<FlightPhaseService, 'current'>;
  readonly onPersistError?: (error: unknown) => void;
  /**
   * Aircraft samples arrive many times a second; sensing runs at most this often on them
   * (default 250 ms). Samples keep coming while connected, so a change is sensed at most this
   * long plus one sample later. Pilot actions and phase changes always sense at once.
   */
  readonly senseEveryMs?: number;
}

const SENSE_EVERY_MS = 250;

export type ChecklistUpdateError =
  | { readonly kind: 'unknownChecklist'; readonly checklistId: string }
  | { readonly kind: 'unknownItem'; readonly checklistId: string; readonly itemId: string };

/** The session with what makes it readable: the phase it is evaluated in and what is due. */
export interface ChecklistSnapshot {
  readonly session: ChecklistSession;
  readonly phase: FlightPhase | null;
  readonly due: ChecklistId | null;
}

/**
 * Normal checklists of the current flight (Phase 8, FR-OPS-07…09, ADR-0015). One session for the
 * whole installation, so every device shows the same progress; persisted on every change, so it
 * survives reloads and restarts. Items of the due checklist sense the aircraft state on the
 * samples (at most every `senseEveryMs`). A flight loaded in the simulator starts a new session. Publishes
 * `checklist.sessionChanged`.
 */
export class ChecklistService {
  private session: ChecklistSession;
  private readonly loaded: Promise<void>;
  private saving: Promise<void> = Promise.resolve();
  private readonly unsubscribes: readonly Unsubscribe[];

  constructor(private readonly options: ChecklistServiceOptions) {
    this.session = this.freshSession();
    this.loaded = options.repository.load().then(
      (stored) => {
        if (stored) this.session = stored;
        this.sense();
      },
      (error: unknown) => {
        options.onPersistError?.(error);
      },
    );
    const bus = options.eventBus;
    this.unsubscribes = [
      bus.subscribe('aircraft.cockpitSampled', () => {
        this.senseSample();
      }),
      bus.subscribe('aircraft.stateSampled', () => {
        this.senseSample();
      }),
      bus.subscribe('aircraft.phaseChanged', () => {
        this.announce(); // what is due depends on the phase
        this.sense();
      }),
      bus.subscribe('simulator.flightLoaded', () => {
        this.startNewFlight();
      }),
    ];
  }

  /** Resolves once the stored session (if any) has been read. */
  ready(): Promise<void> {
    return this.loaded;
  }

  /** Resolves once the writes started so far are done; for tests. */
  settled(): Promise<void> {
    return this.saving;
  }

  definitions(): ChecklistSet {
    return this.options.checklists;
  }

  snapshot(): ChecklistSnapshot {
    const phase = this.options.flightPhase.current();
    return {
      session: this.session,
      phase,
      due: dueChecklist(this.options.checklists, this.session, phase)?.id ?? null,
    };
  }

  /** The pilot checks, skips or unchecks an item. An unchecked item senses again. */
  setItem(
    checklistId: ChecklistId,
    itemId: ItemId,
    status: ManualItemStatus,
  ): Result<ChecklistSnapshot, ChecklistUpdateError> {
    const definition = findChecklist(this.options.checklists, checklistId);
    if (!definition) return err({ kind: 'unknownChecklist', checklistId });
    if (!definition.items.some((item) => item.id === itemId)) {
      return err({ kind: 'unknownItem', checklistId, itemId });
    }
    this.commit(withItemStatus(this.session, checklistId, itemId, status));
    this.sense();
    return ok(this.snapshot());
  }

  /** Every item of one checklist back to pending (UF-5 "reset", confirmed by the pilot). */
  resetChecklist(checklistId: ChecklistId): Result<ChecklistSnapshot, ChecklistUpdateError> {
    if (!findChecklist(this.options.checklists, checklistId)) {
      return err({ kind: 'unknownChecklist', checklistId });
    }
    this.commit(withChecklistReset(this.session, checklistId));
    this.sense();
    return ok(this.snapshot());
  }

  /** A new flight: every checklist pending again. */
  startNewFlight(): ChecklistSnapshot {
    this.commit(this.freshSession());
    this.sense();
    return this.snapshot();
  }

  dispose(): void {
    for (const unsubscribe of this.unsubscribes) unsubscribe();
  }

  private freshSession(): ChecklistSession {
    return newChecklistSession(this.options.newId(), this.options.clock.now());
  }

  private lastSampleSense: number | null = null;

  /** `sense` for an aircraft sample, at most every `senseEveryMs`. */
  private senseSample(): void {
    if (!this.options.aircraftState.cockpit()) return; // nothing to sense: keep the slot
    const now = this.options.clock.now();
    const every = this.options.senseEveryMs ?? SENSE_EVERY_MS;
    if (this.lastSampleSense !== null && now - this.lastSampleSense < every) return;
    this.lastSampleSense = now;
    this.sense();
  }

  private sense(): void {
    const cockpit = this.options.aircraftState.cockpit();
    if (!cockpit) return; // no read-back: the pilot checks every item by hand
    const position = this.options.aircraftState.current()?.position ?? null;
    const { session } = applySensing(
      this.options.checklists,
      this.session,
      this.options.flightPhase.current(),
      { cockpit, position },
    );
    this.commit(session);
  }

  private commit(next: ChecklistSession): void {
    if (next === this.session) return;
    this.session = next;
    const { repository, onPersistError } = this.options;
    this.saving = this.saving
      .then(() => repository.save(next))
      .catch((error: unknown) => {
        onPersistError?.(error);
      });
    this.announce();
  }

  private announce(): void {
    this.options.eventBus.publish({
      type: 'checklist.sessionChanged',
      flightId: this.session.flightId,
    });
  }
}
