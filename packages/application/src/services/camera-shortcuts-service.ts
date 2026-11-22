import type { DetectedAircraft, SimulatorVersion } from '@remote-cockpit/domain';
import { err, ok, type Result } from '@remote-cockpit/shared';
import type { EventBus } from '../events/event-bus';
import type { CameraShortcutSets, CameraShortcutsRepository, CardCameraViews } from '../ports';

export interface CameraShortcutsServiceOptions {
  readonly eventBus: EventBus;
  readonly repository: CameraShortcutsRepository;
  /** The aircraft flown now, or `null`. */
  readonly aircraft: () => DetectedAircraft | null;
  /** The simulator product, or `null` when not connected. */
  readonly simulatorVersion: () => SimulatorVersion | null;
  readonly onPersistError?: (error: unknown) => void;
}

/** The views saved on each card for the aircraft flown now. */
export interface CameraShortcutsSnapshot {
  /** The set in use (`FBW_A32NX@msfs2024`); `null` when no aircraft is detected. */
  readonly aircraft: string | null;
  readonly byCard: CardCameraViews;
}

export interface CameraShortcutsError {
  readonly kind: 'noAircraft';
}

const NO_VIEWS: CardCameraViews = {};

/** The set of an aircraft: its type and the simulator, whose view numbering may differ. */
export const cameraSetKey = (
  aircraft: DetectedAircraft,
  version: SimulatorVersion | null,
): string => `${aircraft.identity.typeId}@${version ?? 'unknown'}`;

/**
 * Camera views saved on flight deck cards (ADR-0021): one set per aircraft type and simulator,
 * because each aircraft numbers its views its own way. Kept on the server so every device shows
 * the same; persisted on every change. Publishes `camera.shortcutsChanged`.
 */
export class CameraShortcutsService {
  private sets: CameraShortcutSets = {};
  private readonly loaded: Promise<void>;
  private saving: Promise<void> = Promise.resolve();

  constructor(private readonly options: CameraShortcutsServiceOptions) {
    this.loaded = options.repository.load().then(
      (stored) => {
        this.sets = stored;
      },
      (error: unknown) => {
        options.onPersistError?.(error);
      },
    );
  }

  /** Resolves once the stored views are loaded. */
  ready(): Promise<void> {
    return this.loaded;
  }

  /** Resolves once every change so far is written. */
  flushed(): Promise<void> {
    return this.saving;
  }

  private activeSet(): string | null {
    const aircraft = this.options.aircraft();
    return aircraft ? cameraSetKey(aircraft, this.options.simulatorVersion()) : null;
  }

  snapshot(): CameraShortcutsSnapshot {
    const aircraft = this.activeSet();
    return { aircraft, byCard: aircraft === null ? NO_VIEWS : (this.sets[aircraft] ?? NO_VIEWS) };
  }

  /** Replaces a card's views (distinct, in order) for the aircraft flown now; empty clears it. */
  setCard(
    card: string,
    views: readonly string[],
  ): Result<CameraShortcutsSnapshot, CameraShortcutsError> {
    const aircraft = this.activeSet();
    if (aircraft === null) return err({ kind: 'noAircraft' });
    const others = Object.fromEntries(
      Object.entries(this.sets[aircraft] ?? NO_VIEWS).filter(([key]) => key !== card),
    );
    const distinct = [...new Set(views)];
    const byCard: CardCameraViews = distinct.length > 0 ? { ...others, [card]: distinct } : others;
    this.sets = { ...this.sets, [aircraft]: byCard };
    this.persist();
    this.options.eventBus.publish({ type: 'camera.shortcutsChanged', aircraft });
    return ok({ aircraft, byCard });
  }

  private persist(): void {
    const sets = this.sets;
    this.saving = this.saving
      .then(() => this.options.repository.save(sets))
      .catch((error: unknown) => {
        this.options.onPersistError?.(error);
      });
  }
}
