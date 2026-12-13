import { assertNever, err, ok, type Result } from '@remote-cockpit/shared';
import type {
  Cancel,
  Clock,
  ProviderError,
  ProviderEvent,
  Scheduler,
  Unsubscribe,
} from '@remote-cockpit/application';
import {
  CAMERA_TRAVEL_PLAN_BY_ID,
  cameraViewMode,
  createTravelRun,
  isSelectableCameraMode,
  isViewSequence,
  sameCameraView,
  travelViewAt,
  withHold,
  type CameraTravelPlan,
  type CameraView,
  type AircraftCommand,
  type CameraState,
  type CockpitState,
  type ConnectionStatus,
  type GeoPoint,
  type SimulatorVersion,
  type Timestamp,
} from '@remote-cockpit/domain';
import { translateCameraCommand, viewOfCameraWrite } from './profiles/camera';
import { resolveProfile } from './profiles/profiles';
import type { AircraftProfile, SimAction } from './profiles/aircraft-profile';
import { POSITION_SIMVARS, TITLE_SIMVAR, toPositionState } from './position-simvars';
import type {
  SimConnectConnector,
  SimConnectSession,
  SimVarDefinition,
  SimVarValue,
} from './session';
import { TRAFFIC_SIMVARS, trafficAround } from './traffic-simvars';
import { TRAVEL_POSE_SIMVARS, toTravelPose, travelEyepoint, travelSimTime } from './travel-simvars';

/**
 * A travel that has not shown the 6DOF camera within this time did not take (the simulator was in
 * a menu or refused the frames): it ends without touching the view.
 */
const TRAVEL_START_GRACE_MS = 1_500;
/** How often a view sequence asks again for a view the simulator has not shown yet. */
const VIEW_REASSERT_MS = 300;
/** How long a view written with a mode change is watched (see `Settle`). */
const SETTLE_MS = 1_500;
/**
 * How many times a watched view is written again when the new mode reads with another view: a
 * cap, so a view the simulator settles on (fixed 18 for a fixed 19 the aircraft lacks) is not
 * fought.
 */
const SETTLE_REWRITES = 3;

/**
 * A view written with a camera mode change, watched on the flight deck readings. Found live
 * (MSFS 2020, A32NX, with Shot Director's frame log): the simulator reads that view for a frame,
 * then falls back to the mode's default or last view (fixed camera 0 above the tail for passenger
 * window 13, seat 4 for seat 1), which showed until the 300 ms rewrite. So the view is written
 * again on the first reading of the new mode, to land with the fallback, then on any reading that
 * shows another view of that mode.
 */
interface Settle {
  readonly view: CameraView;
  readonly writes: readonly { readonly variable: SimVarDefinition; readonly value: number }[];
  readonly untilMs: number;
  rewrites: number;
  echoed: boolean;
}

interface RunningTravel {
  /** The view to give back: the pilot's, from before the first of chained travels. */
  readonly restore: CameraState | null;
  readonly unsubscribe: Unsubscribe;
  /**
   * STOP was pressed or a view was picked: the next frame ends the travel instead of placing the
   * camera, then writes the view. Found live: a view written between two frames often loses to
   * the 6DOF placement sent in the same frame, and the camera stays in the 6DOF state. Written
   * from a frame, after the last placement, the view holds.
   */
  ending: {
    /** Give back the view from before the travel (STOP). */
    readonly giveBack: boolean;
    /** The camera writes of the picked view. */
    readonly then: readonly SimAction[];
    /** Ends the travel anyway if no frame comes (the simulator stopped sending them). */
    readonly cancelFallback: Cancel;
  } | null;
}

/** After a camera mode change, the view is written again at these delays (see `perform`). */
const CAMERA_VIEW_REWRITE_MS = [300, 900] as const;
const CAMERA_STATE_SIMVAR = 'CAMERA STATE';

/** How long an ending travel waits for its next frame before writing the view anyway. */
const TRAVEL_END_FALLBACK_MS = 500;

/**
 * The live-state transport behind the composite provider (ADR-0003). `SimConnectTransport` is the
 * production implementation; the composite depends only on this interface.
 */
export interface StateTransport {
  start(signal?: AbortSignal): Promise<Result<void, ProviderError>>;
  stop(): Promise<void>;
  status(): ConnectionStatus;
  simulatorVersion(): SimulatorVersion | null;
  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe;
  /** Translates the command with the aircraft profile and sends it (ADR-0007). */
  execute(command: AircraftCommand): Promise<Result<void, ProviderError>>;
}

export interface SimConnectTransportOptions {
  readonly connector: SimConnectConnector;
  readonly clock: Clock;
  /** Name shown in the simulator's SimConnect inspector. */
  readonly appName?: string;
  /** Releases momentary pushbuttons (`pressLVar`); real timers without it. */
  readonly scheduler?: Scheduler;
  /**
   * A cockpit sample the profile could not read (unexpected value) is dropped, which freezes the
   * app on the last good state. This reports which variables changed since that state, once per
   * distinct set, so the culprit shows in the log.
   */
  readonly onRejectedSample?: (changed: readonly { name: string; value: SimVarValue }[]) => void;
  /** Sample every N simulation frames (default 4, ≈ 8-15 Hz). */
  readonly sampleEveryFrames?: number;
  /** Traffic (other aircraft) polling; off without it. */
  readonly traffic?: {
    readonly scheduler: Scheduler;
    /** Default 40 NM. */
    readonly radiusNm?: number;
    /** Default 2 s. */
    readonly intervalMs?: number;
  };
}

/** The flight deck block is checked every N frames (on change). */
const COCKPIT_EVERY_FRAMES = 2;

/** Re-publish an unchanged flight deck state this often, well inside `STALE_AFTER_MS` (2 s). */
const COCKPIT_REFRESH_MS = 500;

const lvar = (name: string): SimVarDefinition => ({
  name: `L:${name}`,
  unit: 'number',
  type: 'float64',
});

/** Real timers, for momentary pushbuttons when no scheduler is injected. */
const realTimers: Pick<Scheduler, 'setTimeout'> = {
  setTimeout: (callback, delayMs) => {
    const handle = setTimeout(callback, delayMs);
    return () => {
      clearTimeout(handle);
    };
  },
};

/** Maps SimConnect's `applicationName` to the simulator product. */
export function detectSimulatorVersion(applicationName: string): SimulatorVersion {
  if (/kittyhawk/i.test(applicationName)) return 'msfs2020';
  if (/sunrise/i.test(applicationName)) return 'msfs2024';
  return 'unknown';
}

/**
 * Reads the user aircraft from SimConnect: detects the aircraft from its title, resolves the
 * aircraft profile, and publishes position samples. A title change (aircraft swapped) re-detects.
 */
export class SimConnectTransport implements StateTransport {
  private session: SimConnectSession | null = null;
  private connection: ConnectionStatus = 'disconnected';
  private version: SimulatorVersion | null = null;
  private profile: AircraftProfile | null = null;
  private title = '';
  /** Bumped by each path request and `AircraftLoaded` event: older answers are dropped. */
  private pathAnswers = 0;
  private readonly cleanups: Unsubscribe[] = [];
  private readonly listeners = new Set<(event: ProviderEvent) => void>();
  private ownPosition: GeoPoint | null = null;
  private trafficTimer: Cancel | null = null;
  private cockpit: CockpitState | null = null;
  /** The sample `cockpit` was read from, for the profile's translation. */
  private cockpitRaw: readonly SimVarValue[] = [];
  /** Running `driveEvent`s, by key. */
  private readonly drives = new Map<string, Cancel>();
  private cockpitSubscription: Unsubscribe | null = null;
  private loadSubscription: Unsubscribe | null = null;
  private travel: RunningTravel | null = null;
  private settle: Settle | null = null;

  constructor(private readonly options: SimConnectTransportOptions) {}

  private after(delayMs: number, callback: () => void): Cancel {
    return (this.options.scheduler ?? realTimers).setTimeout(callback, delayMs);
  }

  /** Repeats an event until the aircraft shows the target (or the drive times out). */
  private drive(action: Extract<SimAction, { kind: 'driveEvent' }>): void {
    this.drives.get(action.key)?.();
    let remaining = Math.ceil(action.timeoutMs / action.everyMs);
    const step = () => {
      const { session, cockpit } = this;
      if (!session || !cockpit || action.done(cockpit) || remaining <= 0) {
        this.drives.delete(action.key);
        return;
      }
      remaining -= 1;
      session.transmitEvent(action.name, action.value);
      this.drives.set(action.key, this.after(action.everyMs, step));
    };
    step();
  }

  /**
   * Plays a camera travelling plan (ADR-0024): on every simulator frame, the pose of the aircraft
   * goes through the domain plan and the 6DOF camera is placed where it says. At the end the
   * pilot's view comes back. If the pilot picks a view meanwhile (the camera stops showing the
   * 6DOF state), the travel just ends: the pilot chose that view.
   */
  private startTravel(action: Extract<SimAction, { kind: 'cameraTravel' }>): void {
    const session = this.session;
    if (!session) return;
    // A travel chained on a running one gives back the view from before the first.
    const restore = this.travel ? this.travel.restore : action.restore;
    this.endTravel(false);
    const plan = withHold(CAMERA_TRAVEL_PLAN_BY_ID[action.plan], action.holdSec);
    if (isViewSequence(plan)) {
      this.startViewSequence(session, plan, restore);
      return;
    }
    const run = createTravelRun(plan);
    const startedAt = this.options.clock.now();
    // Plans are timed by the simulator's clock of each frame. Timed by when the data arrives
    // (in bursts), the camera stepped unevenly and the aircraft seemed to shake (found live).
    let simStart: number | null = null;
    let shown = false;
    const unsubscribe = session.subscribe(
      TRAVEL_POSE_SIMVARS,
      { kind: 'frames', every: 1 },
      (values) => {
        if (this.travel?.ending) {
          this.finishTravel();
          return;
        }
        const elapsedMs = this.options.clock.now() - startedAt;
        if (this.cockpit?.camera?.mode === 'other') shown = true;
        else if (shown || elapsedMs > TRAVEL_START_GRACE_MS) {
          this.endTravel(false);
          return;
        }
        const pose = toTravelPose(values);
        if (!pose) return;
        const simTime = travelSimTime(values);
        if (simTime !== null) simStart ??= simTime;
        const elapsedSec =
          simTime !== null && simStart !== null ? simTime - simStart : elapsedMs / 1000;
        const camera = run.frame(elapsedSec, pose);
        if (!camera) {
          this.endTravel(true);
          return;
        }
        const [x, y, z] = camera.position;
        // Relative to the simulator's eyepoint for this aircraft; the profile's only as a fallback.
        const [ex, ey, ez] = travelEyepoint(values) ?? action.eyepoint;
        session.setCamera6dof(x - ex, y - ey, z - ez, camera.pitch, 0, camera.heading);
      },
    );
    this.travel = { restore, unsubscribe, ending: null };
  }

  /**
   * Plays a sequence of the simulator's own views (ADR-0024): each is written when its turn
   * comes, timed by the simulator's clock like a move. If the camera stops showing the view
   * written (the pilot picked another), the sequence just ends: the pilot chose that view.
   */
  private startViewSequence(
    session: SimConnectSession,
    plan: CameraTravelPlan,
    restore: CameraState | null,
  ): void {
    const startedAt = this.options.clock.now();
    let simStart: number | null = null;
    let shown = -1;
    let writtenAt = 0;
    let assertedAt = 0;
    // The view the simulator settled on after the last write: it may differ from the one asked
    // (found live: the A32NX has no seat 5 and shows seat 4).
    let settled: CameraView | null = null;
    const unsubscribe = session.subscribe(
      TRAVEL_POSE_SIMVARS,
      { kind: 'frames', every: 1 },
      (values) => {
        if (this.travel?.ending) {
          this.finishTravel();
          return;
        }
        const now = this.options.clock.now();
        const simTime = travelSimTime(values);
        if (simTime !== null) simStart ??= simTime;
        const elapsedSec =
          simTime !== null && simStart !== null ? simTime - simStart : (now - startedAt) / 1000;
        const at = travelViewAt(plan, elapsedSec);
        if (!at) {
          this.endTravel(true);
          return;
        }
        const camera = this.cockpit?.camera ?? null;
        const target = plan.views?.[shown]?.view;
        if (
          target &&
          at.index === shown &&
          now - writtenAt <= TRAVEL_START_GRACE_MS &&
          now - assertedAt >= VIEW_REASSERT_MS &&
          camera?.mode === cameraViewMode(target.type) &&
          !sameCameraView(camera.view, target)
        ) {
          // Entering a new mode (seat → passenger window), the simulator finishes the switch after
          // taking the view and falls back to its own camera of that mode (fixed camera 0, above
          // the aircraft): the shot was cut at once (found live). `perform` writes it again on the
          // next readings (see `Settle`); here, every `VIEW_REASSERT_MS` until it shows, within
          // the grace.
          assertedAt = now;
          this.perform(
            session,
            translateCameraCommand(
              { type: 'camera.selectView', view: target.type, index: target.index },
              camera,
            ),
          );
        }
        if (shown >= 0 && now - writtenAt > TRAVEL_START_GRACE_MS) {
          const view = camera?.view ?? null;
          settled ??= view;
          if (!sameCameraView(view, settled)) {
            this.endTravel(false);
            return;
          }
        }
        if (at.index === shown) return;
        shown = at.index;
        settled = null;
        writtenAt = now;
        assertedAt = now;
        this.perform(
          session,
          translateCameraCommand(
            { type: 'camera.selectView', view: at.view.type, index: at.view.index },
            camera,
          ),
        );
      },
    );
    this.travel = { restore, unsubscribe, ending: null };
  }

  /** Ends the running travel on its next frame, then writes `then` (see `RunningTravel.ending`). */
  private endTravelOnNextFrame(giveBack: boolean, then: readonly SimAction[]): void {
    const travel = this.travel;
    if (!travel) return;
    travel.ending?.cancelFallback();
    travel.ending = {
      giveBack,
      then,
      cancelFallback: this.after(TRAVEL_END_FALLBACK_MS, () => {
        if (this.travel === travel) this.finishTravel();
      }),
    };
  }

  private finishTravel(): void {
    const ending = this.travel?.ending;
    if (!ending) return;
    this.endTravel(ending.giveBack);
    if (this.session) this.perform(this.session, ending.then);
  }

  /** Ends the running travel; with `giveBack`, the view from before it comes back. */
  private endTravel(giveBack: boolean): void {
    const travel = this.travel;
    if (!travel) return;
    this.travel = null;
    travel.ending?.cancelFallback();
    travel.unsubscribe();
    const { session } = this;
    const view = travel.restore;
    if (!giveBack || !session || !view) return;
    const current = this.cockpit?.camera ?? null;
    const back =
      view.view !== null
        ? translateCameraCommand(
            { type: 'camera.selectView', view: view.view.type, index: view.view.index },
            current,
          )
        : translateCameraCommand(
            {
              type: 'camera.setMode',
              mode: isSelectableCameraMode(view.mode) ? view.mode : 'cockpit',
            },
            current,
          );
    this.perform(session, back);
  }

  async start(signal?: AbortSignal): Promise<Result<void, ProviderError>> {
    if (signal?.aborted) return err({ kind: 'aborted' });
    if (this.session) return ok(undefined);
    this.setConnection('connecting');
    let session: SimConnectSession;
    try {
      session = await this.options.connector.open(this.options.appName ?? 'Remote Cockpit');
    } catch (error) {
      this.setConnection('disconnected');
      return err({ kind: 'unreachable', transport: 'simconnect', detail: describe(error) });
    }
    if (signal?.aborted) {
      session.close();
      this.setConnection('disconnected');
      return err({ kind: 'aborted' });
    }
    this.session = session;
    this.version = detectSimulatorVersion(session.applicationName);
    this.cleanups.push(
      session.onClose(() => {
        this.teardown();
      }),
      session.onFlightLoaded((flight) => {
        this.emit({ type: 'simulator.flightLoaded', flight: flight.trim() === '' ? null : flight });
      }),
      session.onAircraftLoaded((path) => {
        this.onAircraftLoaded(path);
      }),
      session.subscribe(TITLE_SIMVAR, { kind: 'secondOnChange' }, ([title]) => {
        if (typeof title === 'string') this.onTitle(title);
      }),
      session.subscribe(
        POSITION_SIMVARS,
        { kind: 'frames', every: this.options.sampleEveryFrames ?? 4 },
        (values) => {
          this.onPosition(values);
        },
      ),
    );
    this.setConnection('connected');
    this.scheduleTraffic(0);
    return ok(undefined);
  }

  /** Polls the aircraft around the user and publishes the picture (`traffic.updated`). */
  private scheduleTraffic(delayMs: number): void {
    const traffic = this.options.traffic;
    if (!traffic || !this.session) return;
    const interval = traffic.intervalMs ?? 2_000;
    this.trafficTimer = traffic.scheduler.setTimeout(() => {
      this.trafficTimer = null;
      const session = this.session;
      if (!session) return;
      const radiusMeters = (traffic.radiusNm ?? 40) * 1852;
      void session.requestNearbyAircraft(TRAFFIC_SIMVARS, radiusMeters).then(
        (objects) => {
          if (this.session !== session) return;
          this.emit({ type: 'traffic.updated', targets: trafficAround(objects, this.ownPosition) });
          this.scheduleTraffic(interval);
        },
        () => {
          if (this.session === session) this.scheduleTraffic(interval);
        },
      );
    }, delayMs);
  }

  stop(): Promise<void> {
    const session = this.session;
    this.teardown();
    session?.close();
    return Promise.resolve();
  }

  status(): ConnectionStatus {
    return this.connection;
  }

  simulatorVersion(): SimulatorVersion | null {
    return this.version;
  }

  onEvent(listener: (event: ProviderEvent) => void): Unsubscribe {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  execute(command: AircraftCommand): Promise<Result<void, ProviderError>> {
    const { session, profile, cockpit } = this;
    if (!session)
      return Promise.resolve(
        err({ kind: 'unreachable', transport: 'simconnect', detail: 'SimConnect not connected' }),
      );
    if (!profile?.cockpit)
      return Promise.resolve(
        err({ kind: 'unsupported', detail: 'This aircraft has no Flight Deck controls mapping.' }),
      );
    if (!cockpit)
      return Promise.resolve(
        err({
          kind: 'protocol',
          detail: 'No flight deck state has been read from the aircraft yet.',
        }),
      );
    const actions = profile.cockpit.translate(command, cockpit, this.cockpitRaw);
    // Picking a view, a mode or a reset takes the camera back from a running travel, on its next
    // frame (see `RunningTravel.ending`).
    if (
      this.travel &&
      (command.type === 'camera.setMode' ||
        command.type === 'camera.selectView' ||
        command.type === 'camera.reset')
    )
      this.endTravelOnNextFrame(false, actions);
    else this.perform(session, actions);
    return Promise.resolve(ok(undefined));
  }

  private perform(session: SimConnectSession, actions: readonly SimAction[]): void {
    let cameraModeChanged = false;
    for (const action of actions) {
      switch (action.kind) {
        case 'sendEvent':
          session.transmitEvent(action.name, action.value);
          break;
        case 'sendEventEx':
          session.transmitEventEx(action.name, action.values);
          break;
        case 'setSimVar':
          session.setVariable(
            { name: action.name, unit: action.unit, type: 'float64' },
            action.value,
          );
          if (action.name === CAMERA_STATE_SIMVAR) cameraModeChanged = true;
          break;
        case 'setSimVars': {
          const writes = action.variables.map(({ name, unit, value }) => ({
            variable: { name, unit, type: 'float64' as const },
            value,
          }));
          session.setVariables(writes);
          // Found live: a camera mode change completes a moment after the view written with it,
          // and then shows the mode's last (or default) view instead. The view goes again: on
          // the next readings (see `Settle`), and 300 ms and 900 ms later.
          const view = viewOfCameraWrite(action.variables);
          if (cameraModeChanged && view) {
            this.settle = {
              view,
              writes,
              untilMs: this.options.clock.now() + SETTLE_MS,
              rewrites: SETTLE_REWRITES,
              echoed: false,
            };
            for (const delayMs of CAMERA_VIEW_REWRITE_MS)
              this.after(delayMs, () => {
                if (this.session === session) session.setVariables(writes);
              });
          }
          break;
        }
        case 'setLVar':
          session.setVariable(lvar(action.name), action.value);
          break;
        case 'pressLVar':
          session.setVariable(lvar(action.name), action.pressed ?? 1);
          this.after(action.holdMs, () => {
            this.session?.setVariable(lvar(action.name), action.released ?? 0);
          });
          break;
        case 'pressHEvent':
          session.executeCalculatorCode(`(>H:${action.pressed})`);
          this.after(action.holdMs, () => {
            this.session?.executeCalculatorCode(`(>H:${action.released})`);
          });
          break;
        case 'driveEvent':
          this.drive(action);
          break;
        case 'cameraTravel':
          this.startTravel(action);
          break;
        case 'cameraTravelStop':
          this.endTravelOnNextFrame(true, []);
          break;
        default:
          assertNever(action);
      }
    }
  }

  /**
   * Reads the profile's flight deck variables on change, checked every other frame: fast enough
   * for read-back (≤ 1 frame later than every frame) at half the simulator's reading work.
   */
  private subscribeCockpit(profile: AircraftProfile): void {
    this.endTravel(false);
    this.cockpitSubscription?.();
    this.cockpitSubscription = null;
    this.cockpit = null;
    const mapping = profile.cockpit;
    if (!mapping || !this.session) return;
    this.cockpitSubscription = this.session.subscribe(
      mapping.variables,
      { kind: 'framesOnChange', every: COCKPIT_EVERY_FRAMES },
      (values) => {
        const state = mapping.toCockpitState(values, this.options.clock.now());
        if (!state) {
          this.reportRejected(mapping.variables, values);
          return;
        }
        this.lastRejected = '';
        this.cockpit = state;
        this.cockpitRaw = values;
        this.settleCamera(state.camera);
        this.emit({ type: 'aircraft.cockpitSampled', state });
      },
    );
  }

  /** Writes a view again that a camera mode change dropped (see `Settle`). */
  private settleCamera(camera: CameraState | null): void {
    const settle = this.settle;
    const session = this.session;
    if (!settle || !session) return;
    if (this.options.clock.now() > settle.untilMs || settle.rewrites <= 0) {
      this.settle = null;
      return;
    }
    if (camera?.mode !== cameraViewMode(settle.view.type)) return;
    if (!settle.echoed) settle.echoed = true;
    else if (sameCameraView(camera.view, settle.view)) return;
    else settle.rewrites -= 1;
    session.setVariables(settle.writes);
  }

  private lastRejected = '';

  private reportRejected(
    variables: readonly { readonly name: string }[],
    values: readonly SimVarValue[],
  ): void {
    const changed = variables.flatMap((variable, index) => {
      const value = values[index];
      if (value === undefined) return [];
      const previous = this.cockpitRaw[index];
      const suspicious = typeof value === 'number' && !Number.isFinite(value);
      return suspicious || previous !== value ? [{ name: variable.name, value }] : [];
    });
    const key = changed.map(({ name }) => name).join('|');
    if (key === this.lastRejected) return;
    this.lastRejected = key;
    this.options.onRejectedSample?.(changed);
  }

  /** Reads what the aircraft carries once per second, on change (Phase 10). */
  private subscribeLoad(profile: AircraftProfile): void {
    this.loadSubscription?.();
    this.loadSubscription = null;
    const mapping = profile.load;
    if (!mapping || !this.session) return;
    this.loadSubscription = this.session.subscribe(
      mapping.variables,
      { kind: 'secondOnChange' },
      (values) => {
        const load = mapping.toAircraftLoad(values, this.options.clock.now());
        if (load) this.emit({ type: 'aircraft.loadSampled', load });
      },
    );
  }

  /**
   * A new title (aircraft or livery loaded): detects from the title at once, then from the
   * `aircraft.cfg` path, since a livery may use any title ("Airbus A320 Neo Air France"). The path
   * is asked for once here, and the simulator's `AircraftLoaded` event updates it whenever an
   * aircraft finishes loading, so an answer given mid-load (old or no path) is corrected.
   */
  private onTitle(title: string): void {
    if (title === this.title && this.profile) return;
    this.title = title;
    this.detect(resolveProfile(title));
    const session = this.session;
    const answer = ++this.pathAnswers;
    void session?.aircraftPath().then((path) => {
      // A newer title or `AircraftLoaded` event knows better than this answer.
      if (this.session === session && this.pathAnswers === answer) this.onPath(path);
    });
  }

  /** The simulator loaded an aircraft: its path is the latest word, pending answers are stale. */
  private onAircraftLoaded(path: string): void {
    this.pathAnswers += 1;
    this.onPath(path);
  }

  private onPath(path: string): void {
    if (!this.profile) return; // detected when the title arrives
    const profile = resolveProfile(this.title, path);
    if (profile !== this.profile) this.detect(profile);
  }

  private detect(profile: AircraftProfile): void {
    const { title } = this;
    this.profile = profile;
    this.emit({
      type: 'aircraft.detected',
      aircraft: {
        identity: { typeId: this.profile.typeId, title },
        capabilities: this.profile.capabilities,
      },
    });
    this.subscribeCockpit(this.profile);
    this.subscribeLoad(this.profile);
  }

  private onPosition(values: Parameters<typeof toPositionState>[0]): void {
    if (!this.profile) return; // wait for detection so samples always carry an identity
    const position = toPositionState(values);
    if (!position) return;
    this.ownPosition = position.position;
    const now = this.options.clock.now();
    this.emit({
      type: 'aircraft.stateSampled',
      state: {
        identity: { typeId: this.profile.typeId, title: this.title },
        sampledAt: now,
        position,
      },
    });
    this.refreshCockpit(now);
  }

  /**
   * The flight deck is read on change only, so a quiet cockpit sends nothing and would look stale.
   * A position sample proves the link is alive: re-publish the unchanged state with a fresh time.
   */
  private refreshCockpit(now: Timestamp): void {
    const cockpit = this.cockpit;
    if (!cockpit || now - cockpit.sampledAt < COCKPIT_REFRESH_MS) return;
    const state = { ...cockpit, sampledAt: now };
    this.cockpit = state;
    this.emit({ type: 'aircraft.cockpitSampled', state });
  }

  private teardown(): void {
    if (!this.session) return;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.cockpitSubscription?.();
    this.cockpitSubscription = null;
    this.loadSubscription?.();
    this.loadSubscription = null;
    this.cockpit = null;
    this.cockpitRaw = [];
    for (const cancel of this.drives.values()) cancel();
    this.drives.clear();
    this.endTravel(false);
    this.trafficTimer?.();
    this.trafficTimer = null;
    this.ownPosition = null;
    this.session = null;
    this.profile = null;
    this.title = '';
    this.pathAnswers += 1;
    this.version = null;
    this.setConnection('disconnected');
  }

  private setConnection(status: ConnectionStatus): void {
    if (status === this.connection) return;
    this.connection = status;
    this.emit({ type: 'simulator.connectionChanged', status });
  }

  private emit(event: ProviderEvent): void {
    for (const listener of [...this.listeners]) listener(event);
  }
}

const describe = (error: unknown): string => {
  const message = error instanceof Error ? error.message : String(error);
  return message.trim() === '' ? 'Simulator not reachable (is MSFS running?)' : message;
};
