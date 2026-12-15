import type { CAMERA_TRAVEL_PLANS } from '@remote-cockpit/shared';
import type { CameraState, CameraView } from './camera';

/**
 * Camera travelling plans (ADR-0024): cinematic moves around the aircraft the pilot plays from
 * CAM › VIEWS. Pure data and geometry: the SimConnect adapter evaluates `createTravelRun` on every
 * simulator frame and places the 6DOF camera where it says.
 *
 * Aircraft frame, metres: x right, y up, z forward, origin at the aircraft's reference point
 * (`PLANE LATITUDE/LONGITUDE`). Angles: heading in degrees right of the nose, -180…180; pitch in
 * degrees, positive looking up.
 *
 * A plan with `views` is a sequence of the simulator's own views instead (cockpit seats, the
 * aircraft's fixed cameras at the passenger windows…): no 6DOF camera, each view held in turn.
 */
export type CameraTravelPlanId = (typeof CAMERA_TRAVEL_PLANS)[number];
export { CAMERA_TRAVEL_PLANS } from '@remote-cockpit/shared';

export type Vec3 = readonly [x: number, y: number, z: number];
export type TravelEase = 'linear' | 'inOut';

interface SegmentBase {
  readonly durationSec: number;
  /** Where the camera looks, aircraft frame. Default: the reference point. */
  readonly target?: Vec3;
  /** Aims this many seconds ahead along the track (ground speed). */
  readonly leadSec?: number;
  /** Default `inOut`. */
  readonly ease?: TravelEase;
}

export type TravelSegment = SegmentBase &
  (
    | {
        /** A circle around the aircraft: 0° = ahead of the nose, 90° = right wing, 180° = behind. */
        readonly kind: 'orbit';
        readonly radius: number;
        readonly height: number;
        readonly fromDeg: number;
        readonly toDeg: number;
      }
    | {
        /** A smooth spline (Catmull-Rom) through points that move with the aircraft. */
        readonly kind: 'path';
        readonly keys: readonly Vec3[];
        /**
         * The heights of the keys and the target are taken from the ground under the aircraft, not
         * from its reference point: a person standing beside it (walk-around).
         */
        readonly fromGround?: boolean;
      }
    | {
        /**
         * A camera fixed in the world, laid out when the segment starts: `ahead` metres (or
         * `aheadSec` at the current ground speed, when the aircraft passes it), `side` (+ right),
         * `up` from the ground under the aircraft, or from the aircraft without `aboveGround`.
         * The aircraft flies past it.
         */
        readonly kind: 'fixed';
        readonly anchor: {
          readonly ahead?: number;
          readonly aheadSec?: number;
          readonly side: number;
          readonly up: number;
          readonly aboveGround: boolean;
        };
      }
  );

/** One view of a view sequence, held `durationSec`. */
export interface TravelViewShot {
  readonly view: CameraView;
  readonly durationSec: number;
}

export interface CameraTravelPlan {
  readonly id: CameraTravelPlanId;
  readonly label: string;
  /** One line for the pilot: what the move shows. */
  readonly description: string;
  readonly group: 'ground' | 'air' | 'interior';
  /** When the move makes sense (on the ground or in flight; any without `onGround`); knots. */
  readonly when: {
    readonly onGround?: boolean;
    readonly minGroundSpeed?: number;
    readonly maxGroundSpeed?: number;
  };
  /** The 6DOF camera's moves; empty for a view sequence. */
  readonly segments: readonly TravelSegment[];
  /** A sequence of the simulator's own views, instead of 6DOF moves. */
  readonly views?: readonly TravelViewShot[];
  /** Held shots: each segment or view lasts the pilot's hold time (`withHold`). */
  readonly holds?: boolean;
}

/** The pilot's hold time for plans of held shots, in seconds. */
export const TRAVEL_HOLD_MIN_SEC = 2;
export const TRAVEL_HOLD_MAX_SEC = 30;
export const TRAVEL_HOLD_DEFAULT_SEC = 6;

/** The plan with each shot held `holdSec`, when it is a plan of held shots; as it is otherwise. */
export function withHold(p: CameraTravelPlan, holdSec: number | undefined): CameraTravelPlan {
  if (!p.holds || holdSec === undefined) return p;
  return {
    ...p,
    segments: p.segments.map((s) => ({ ...s, durationSec: holdSec })),
    ...(p.views ? { views: p.views.map((v) => ({ ...v, durationSec: holdSec })) } : {}),
  };
}

const plan = (p: CameraTravelPlan): CameraTravelPlan => p;

/** A person's eye above the ground, for the walk-around. */
const EYE_M = 1.7;

/**
 * One leg of the walk-around: walks through `points` (x, z on the ground, each leg starting where
 * the last ended) at eye height, looking at `look` (x, height above the ground, z).
 */
const walk = (
  durationSec: number,
  points: readonly (readonly [x: number, z: number])[],
  look: Vec3,
): TravelSegment => ({
  kind: 'path',
  durationSec,
  fromGround: true,
  keys: points.map(([x, z]) => [x, EYE_M, z]),
  target: look,
});

/** The catalogue, in the order the pilot sees it. */
export const CAMERA_TRAVEL_PLAN_LIST: readonly CameraTravelPlan[] = [
  // Not measured live yet: A320 drawings, nose tip about 17.5 m ahead of the reference point, tail
  // cone 20 m behind, engine intakes 5.7 m out and 3 m ahead, main gear 3.8 m out, wing tips 18 m.
  plan({
    id: 'walkAround',
    label: 'Walk-around',
    description:
      'The pre-flight check on foot: nose, left engine, wing and gear, tail, then the right side back to the nose.',
    group: 'ground',
    when: { onGround: true, maxGroundSpeed: 2 },
    segments: [
      walk(
        6,
        [
          [-4, 27],
          [-2.5, 21],
        ],
        [0, 2.8, 17],
      ), // the nose and radome
      walk(
        6,
        [
          [-2.5, 21],
          [-3, 14],
        ],
        [0, 0.8, 11],
      ), // the nose gear
      walk(
        7,
        [
          [-3, 14],
          [-6, 9],
        ],
        [-5.7, 1.6, 3],
      ), // the left engine intake
      walk(
        8,
        [
          [-6, 9],
          [-12, 5],
          [-19, 0],
        ],
        [-17, 4, -6],
      ), // the leading edge to the wing tip
      walk(
        8,
        [
          [-19, 0],
          [-20, -9],
          [-10, -8],
        ],
        [-6, 3.5, -5],
      ), // round the tip, the trailing edge
      walk(
        5,
        [
          [-10, -8],
          [-6, -3],
        ],
        [-3.8, 1, -1.5],
      ), // the left main gear
      walk(
        8,
        [
          [-6, -3],
          [-6, -14],
          [-3, -24],
        ],
        [0, 5, -19],
      ), // the aft fuselage to the tail
      walk(
        6,
        [
          [-3, -24],
          [0, -26],
          [3, -24],
        ],
        [0, 3, -20],
      ), // the tail cone and APU
      walk(
        8,
        [
          [3, -24],
          [6, -14],
          [6, -3],
        ],
        [3.8, 1, -1.5],
      ), // the right side to its main gear
      walk(
        8,
        [
          [6, -3],
          [10, -8],
          [20, -9],
          [19, 0],
        ],
        [17, 4, -6],
      ), // the trailing edge to the tip
      walk(
        8,
        [
          [19, 0],
          [12, 5],
          [6, 9],
        ],
        [5.7, 1.6, 3],
      ), // the leading edge to the right engine
      walk(
        7,
        [
          [6, 9],
          [3, 14],
          [3, 24],
        ],
        [0, 2.8, 17],
      ), // the forward fuselage, back to the nose
    ],
  }),
  plan({
    id: 'gateOrbit',
    label: 'Gate orbit',
    description: 'A slow full turn around the parked aircraft, 38 m out, 5 m up.',
    group: 'ground',
    when: { onGround: true, maxGroundSpeed: 2 },
    segments: [
      {
        kind: 'orbit',
        durationSec: 24,
        radius: 38,
        height: 5,
        fromDeg: 150,
        toDeg: 510,
        target: [0, 1, 0],
      },
    ],
  }),
  plan({
    id: 'craneReveal',
    label: 'Crane reveal',
    description: 'Rises from behind the tail to high above the nose, revealing the apron.',
    group: 'ground',
    when: { onGround: true, maxGroundSpeed: 2 },
    segments: [
      {
        kind: 'path',
        durationSec: 16,
        keys: [
          [6, 3, -45],
          [10, 20, -25],
          [6, 48, 10],
        ],
        target: [0, 0, 2],
      },
    ],
  }),
  plan({
    id: 'taxiRoadside',
    label: 'Taxiway roadside',
    description: 'A low camera beside the taxiway: the aircraft rolls past it, 20 m away.',
    group: 'ground',
    when: { onGround: true, minGroundSpeed: 6, maxGroundSpeed: 30 },
    segments: [
      {
        kind: 'fixed',
        durationSec: 14,
        anchor: { ahead: 40, side: 20, up: 1.6, aboveGround: true },
        target: [0, 2, 0],
      },
    ],
  }),
  plan({
    id: 'taxiFollow',
    label: 'Taxi follow',
    description: 'Follows low behind the left wing, sliding round to the tail.',
    group: 'ground',
    when: { onGround: true, minGroundSpeed: 4 },
    segments: [
      {
        kind: 'path',
        durationSec: 14,
        keys: [
          [-24, 3, -6],
          [-18, 4, -32],
          [0, 5, -48],
        ],
        target: [0, 1, 6],
      },
    ],
  }),
  // Not measured live yet, unlike the plans above: the aircraft's nose gear about 11 m ahead of
  // the reference point, the left engine's intake about 5.7 m left and 3 m ahead (A320 drawings).
  plan({
    id: 'noseGear',
    label: 'Nose gear',
    description: 'Low beside the nose wheel, sliding from ahead of the nose back along it.',
    group: 'ground',
    when: { onGround: true, maxGroundSpeed: 30 },
    segments: [
      {
        kind: 'path',
        durationSec: 12,
        keys: [
          [-7, -1, 20],
          [-6, -1.5, 15],
          [-7, -1, 9],
        ],
        target: [0, -2, 11],
      },
    ],
  }),
  plan({
    id: 'engineCloseUp',
    label: 'Engine',
    description: 'In front of the left engine, slowly drawing back to show it with the wing.',
    group: 'ground',
    when: { onGround: true, maxGroundSpeed: 2 },
    segments: [
      {
        kind: 'path',
        durationSec: 12,
        keys: [
          [-4, -0.5, 13],
          [-7, 0, 14],
          [-11, 1, 12],
        ],
        target: [-5.7, -1.2, 3],
      },
    ],
  }),
  plan({
    id: 'apronHighArc',
    label: 'High arc',
    description: 'High over the apron, 38 m out and 30 m up, arcing round the nose.',
    group: 'ground',
    when: { onGround: true, maxGroundSpeed: 2 },
    segments: [
      {
        kind: 'orbit',
        durationSec: 18,
        radius: 38,
        height: 30,
        fromDeg: -70,
        toDeg: 70,
        target: [0, 0, 0],
      },
    ],
  }),
  plan({
    id: 'takeoffChase',
    label: 'Take-off',
    description: 'Low behind the left wing on the take-off roll, closing in to the engine.',
    group: 'ground',
    when: { onGround: true, minGroundSpeed: 30 },
    segments: [
      {
        kind: 'path',
        durationSec: 14,
        keys: [
          [-26, 1, -30],
          [-20, 1, -18],
          [-16, 1.5, -6],
        ],
        target: [0, 1, 10],
        ease: 'linear',
      },
    ],
  }),
  plan({
    id: 'highOrbit',
    label: 'High orbit',
    description: 'A slow 150° arc from behind the right wing round the nose, 50 m out.',
    group: 'air',
    when: { onGround: false },
    segments: [
      { kind: 'orbit', durationSec: 20, radius: 50, height: 10, fromDeg: 140, toDeg: -10 },
    ],
  }),
  plan({
    id: 'wingView',
    label: 'Wing view',
    description: 'A window-seat look at the left wing and engine, slowly drifting aft.',
    group: 'air',
    when: { onGround: false },
    segments: [
      {
        kind: 'path',
        durationSec: 14,
        keys: [
          // Measured live on the A32NX: below 3 m the camera grazes the wing's upper surface.
          [-3, 3.4, 2],
          [-3, 3.6, -1],
          [-3, 3.8, -4],
        ],
        target: [-17, 0, -6],
        ease: 'linear',
      },
    ],
  }),
  plan({
    id: 'headOnPass',
    label: 'Head-on pass',
    description: 'Starts ahead and below the nose: the aircraft overtakes the camera.',
    group: 'air',
    when: { onGround: false },
    segments: [
      {
        kind: 'path',
        durationSec: 14,
        keys: [
          [-20, -6, 48],
          [-24, -3, 5],
          [-20, 2, -48],
        ],
        ease: 'linear',
      },
    ],
  }),
  plan({
    id: 'airFlyby',
    label: 'Air flyby',
    description: 'A camera ahead and to the left, drifting back: the aircraft overtakes it.',
    group: 'air',
    when: { onGround: false },
    segments: [
      {
        kind: 'path',
        durationSec: 12,
        keys: [
          [-35, 8, 40],
          [-30, 6, 0],
          [-35, 4, -40],
        ],
        ease: 'linear',
      },
    ],
  }),
  plan({
    id: 'tailChase',
    label: 'Tail chase',
    description: 'Behind and above the tail, easing closer.',
    group: 'air',
    when: { onGround: false },
    segments: [
      {
        kind: 'path',
        durationSec: 14,
        keys: [
          [6, 12, -52],
          [4, 8, -38],
          [3, 5, -26],
        ],
        target: [0, 0, 8],
      },
    ],
  }),
  plan({
    id: 'approachArc',
    label: 'Side arc',
    description: 'A wide arc from abeam the left wing round towards the nose.',
    group: 'air',
    when: { onGround: false },
    segments: [
      {
        kind: 'orbit',
        durationSec: 14,
        radius: 50,
        height: -4,
        fromDeg: -100,
        toDeg: -35,
        target: [0, -1, 2],
      },
    ],
  }),
  plan({
    id: 'gearBelly',
    label: 'Gear and belly',
    description: 'Below the main gear, sliding back under the belly to the tail.',
    group: 'air',
    when: { onGround: false },
    segments: [
      {
        kind: 'path',
        durationSec: 12,
        keys: [
          [-9, -19, 24],
          [-7, -17, 0],
          [-5, -13, -32],
        ],
        target: [0, -2, -2],
      },
    ],
  }),
  plan({
    id: 'approachHang',
    label: 'Low hang',
    description: 'A camera below the flight path ahead and to the right: the aircraft passes over.',
    group: 'air',
    when: { onGround: false },
    segments: [
      {
        kind: 'path',
        durationSec: 12,
        keys: [
          [30, -25, 35],
          [25, -22, 0],
          [30, -20, -35],
        ],
        ease: 'linear',
      },
    ],
  }),
  plan({
    id: 'fixedCuts',
    label: 'Fixed cuts',
    description: 'Seven still cameras around the aircraft, cutting from one to the next.',
    holds: true,
    group: 'air',
    when: { onGround: false },
    segments: [
      // Low front quarter
      {
        kind: 'path',
        durationSec: 6,
        keys: [
          [-14, -3, 32],
          [-14, -3, 32],
        ],
        target: [0, 0, 2],
      },
      // Over the wing, towards the tail
      {
        kind: 'path',
        durationSec: 6,
        keys: [
          [-9, 6, 6],
          [-9, 6, 6],
        ],
        target: [0, 3, -16],
      },
      // High rear quarter
      {
        kind: 'path',
        durationSec: 6,
        keys: [
          [16, 14, -40],
          [16, 14, -40],
        ],
        target: [0, 0, 0],
      },
      // Under the tail, looking forward along the belly
      {
        kind: 'path',
        durationSec: 6,
        keys: [
          [0, -9, -22],
          [0, -9, -22],
        ],
        target: [0, -2, 6],
      },
      // Side profile
      {
        kind: 'path',
        durationSec: 6,
        keys: [
          [45, 0, 0],
          [45, 0, 0],
        ],
        target: [0, 0, 0],
      },
      // Straight down from above
      {
        kind: 'path',
        durationSec: 6,
        keys: [
          [0, 40, -4],
          [0, 40, -4],
        ],
        target: [0, 0, -2],
      },
      // Head-on, just below the nose
      {
        kind: 'path',
        durationSec: 6,
        keys: [
          [0, -2, 34],
          [0, -2, 34],
        ],
        target: [0, 0, 0],
      },
    ],
  }),
  plan({
    id: 'interiorCuts',
    label: 'Seats & windows',
    description:
      'The cockpit seats, then the passenger windows over the engine, the wing and aft, and over the other engine.',
    holds: true,
    group: 'interior',
    when: {},
    segments: [],
    // A32NX, found live: pilot seats 1 (captain) and 4 (copilot). Fixed cameras 0 to 12 are outside
    // the aircraft (0 above the tail); 13 to 18 are passenger windows, one side then the other:
    // 13/14 over the engine, 15/16 over the wing, 17/18 aft.
    views: [
      { view: { type: 'pilot', index: 1 }, durationSec: 6 },
      { view: { type: 'pilot', index: 4 }, durationSec: 6 },
      { view: { type: 'fixed', index: 13 }, durationSec: 6 },
      { view: { type: 'fixed', index: 15 }, durationSec: 6 },
      { view: { type: 'fixed', index: 17 }, durationSec: 6 },
      { view: { type: 'fixed', index: 14 }, durationSec: 6 },
      { view: { type: 'pilot', index: 1 }, durationSec: 6 },
    ],
  }),
  plan({
    id: 'exteriorCuts',
    label: 'Exterior cams',
    description: "The aircraft's own cameras around it, CAM 1 to 13, cutting from one to the next.",
    holds: true,
    // ANY TIME, with Seats & windows: the group is named for that plan, not for the views.
    group: 'interior',
    when: {},
    segments: [],
    // A32NX, found live: fixed cameras 0 to 12 (CAM 1 to 13 in AIRCRAFT CAMS) are outside the
    // aircraft, 13 to 18 are the passenger windows (Seats & windows).
    views: Array.from({ length: 13 }, (_, index) => ({
      view: { type: 'fixed', index },
      durationSec: 6,
    })),
  }),
];

/** Whether a plan is a sequence of the simulator's views (not 6DOF moves). */
export const isViewSequence = (p: CameraTravelPlan): boolean => (p.views?.length ?? 0) > 0;

/** The view a sequence shows `elapsedSec` in (and its place), or `null` once it is over. */
export function travelViewAt(
  p: CameraTravelPlan,
  elapsedSec: number,
): { readonly index: number; readonly view: CameraView } | null {
  if (elapsedSec < 0) return null;
  let startSec = 0;
  for (const [index, shot] of (p.views ?? []).entries()) {
    if (elapsedSec < startSec + shot.durationSec) return { index, view: shot.view };
    startSec += shot.durationSec;
  }
  return null;
}

/** Why a view sequence cannot play on this aircraft's cameras, or `null` when it can. */
export function travelViewsMissing(p: CameraTravelPlan, camera: CameraState): string | null {
  const missing = (p.views ?? []).some(({ view }) =>
    // Seats count like the simulator's MAX (highest index); the others from 0.
    view.type === 'pilot'
      ? view.index > camera.viewCounts.pilot
      : view.index >= camera.viewCounts[view.type],
  );
  return missing ? 'This aircraft does not have these views.' : null;
}

/** Whether a view belongs to one of the catalogue's view sequences (one may be playing). */
export const isSequenceView = (view: CameraView | null): boolean =>
  view !== null &&
  CAMERA_TRAVEL_PLAN_LIST.some((p) =>
    (p.views ?? []).some((shot) => shot.view.type === view.type && shot.view.index === view.index),
  );

export const CAMERA_TRAVEL_PLAN_BY_ID: Readonly<Record<CameraTravelPlanId, CameraTravelPlan>> =
  Object.fromEntries(CAMERA_TRAVEL_PLAN_LIST.map((p) => [p.id, p])) as Record<
    CameraTravelPlanId,
    CameraTravelPlan
  >;

export const travelPlanDurationSec = (p: CameraTravelPlan): number =>
  [...p.segments, ...(p.views ?? [])].reduce((total, s) => total + s.durationSec, 0);

/** Why a plan does not fit what the aircraft is doing, or `null` when it does. */
export function travelPlanMismatch(
  p: CameraTravelPlan,
  aircraft: { readonly onGround: boolean; readonly groundSpeed: number },
): string | null {
  const { onGround, minGroundSpeed, maxGroundSpeed } = p.when;
  if (onGround === true && !aircraft.onGround) return 'Only on the ground.';
  if (onGround === false && aircraft.onGround) return 'Only in flight.';
  if (minGroundSpeed !== undefined && aircraft.groundSpeed < minGroundSpeed)
    return `Above ${String(minGroundSpeed)} kt only.`;
  if (maxGroundSpeed !== undefined && aircraft.groundSpeed > maxGroundSpeed)
    return onGround && maxGroundSpeed <= 2 ? 'Stopped only.' : 'Taxi speed only.';
  return null;
}

/** The aircraft as the travel reads it, every simulator frame. */
export interface TravelPose {
  /** Degrees. */
  readonly latitude: number;
  readonly longitude: number;
  /** Metres above mean sea level. */
  readonly altitude: number;
  /** Metres from the reference point down to the ground. */
  readonly altitudeAboveGround: number;
  /** Degrees true. */
  readonly heading: number;
  /** Knots. */
  readonly groundSpeed: number;
}

/** Where the camera is and where it looks, for one frame (aircraft frame). */
export interface TravelCamera {
  readonly position: Vec3;
  readonly pitch: number;
  readonly heading: number;
}

const EARTH_RADIUS_M = 6_371_000;
const RAD = Math.PI / 180;
const KT = 0.514444;
/** The camera never goes lower than this above the ground under the aircraft (6DOF has no collision). */
export const TRAVEL_MIN_ABOVE_GROUND_M = 1.5;
/**
 * The camera stays this close to the aircraft. Found live on the A32NX in MSFS 2020 (objects LOD
 * 100): between 60 and 90 m the simulator draws the coarser model, with the gear doors open and
 * blurred liveries. A fixed camera ends its plan once the aircraft has gone further.
 */
export const TRAVEL_MAX_DISTANCE_M = 55;

export const wrap180 = (deg: number): number => ((((deg + 180) % 360) + 360) % 360) - 180;

const EASE: Readonly<Record<TravelEase, (t: number) => number>> = {
  linear: (t) => t,
  inOut: (t) => 0.5 - 0.5 * Math.cos(Math.PI * t),
};

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

interface WorldPoint {
  readonly latitude: number;
  readonly longitude: number;
  readonly altitude: number;
}

/** A point given in the aircraft frame (heading only, level) → a fixed world point. */
function toWorld(pose: TravelPose, [x, y, z]: Vec3): WorldPoint {
  const h = pose.heading * RAD;
  const north = z * Math.cos(h) - x * Math.sin(h);
  const east = z * Math.sin(h) + x * Math.cos(h);
  return {
    latitude: pose.latitude + north / EARTH_RADIUS_M / RAD,
    longitude: pose.longitude + east / (EARTH_RADIUS_M * Math.cos(pose.latitude * RAD)) / RAD,
    altitude: pose.altitude + y,
  };
}

/** A fixed world point → the aircraft frame (heading only: the camera stays level). */
function toAircraft(pose: TravelPose, p: WorldPoint): Vec3 {
  const north = (p.latitude - pose.latitude) * RAD * EARTH_RADIUS_M;
  const east =
    (p.longitude - pose.longitude) * RAD * EARTH_RADIUS_M * Math.cos(pose.latitude * RAD);
  const h = pose.heading * RAD;
  return [
    east * Math.cos(h) - north * Math.sin(h),
    p.altitude - pose.altitude,
    east * Math.sin(h) + north * Math.cos(h),
  ];
}

/** Look angles from `from` towards `to`. */
export function lookAt(from: Vec3, to: Vec3): { readonly pitch: number; readonly heading: number } {
  const dx = to[0] - from[0];
  const dy = to[1] - from[1];
  const dz = to[2] - from[2];
  return {
    pitch: Math.atan2(dy, Math.hypot(dx, dz)) / RAD,
    heading: wrap180(Math.atan2(dx, dz) / RAD),
  };
}

/** Catmull-Rom through `keys` (at least two), `u` in 0…1, keys evenly spaced in time. */
function spline(keys: readonly Vec3[], u: number): Vec3 {
  const n = keys.length - 1;
  const f = Math.min(Math.max(u, 0) * n, n - 1e-9);
  const i = Math.floor(f);
  const t = f - i;
  const at = (k: number): Vec3 => keys[Math.min(n, Math.max(0, k))] ?? [0, 0, 0];
  const [p0, p1, p2, p3] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
  const axis = (k: 0 | 1 | 2): number =>
    0.5 *
    (2 * p1[k] +
      (-p0[k] + p2[k]) * t +
      (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]) * t * t +
      (-p0[k] + 3 * p1[k] - 3 * p2[k] + p3[k]) * t * t * t);
  return [axis(0), axis(1), axis(2)];
}

/** Camera position (aircraft frame) of one segment at `u` (eased progress 0…1). */
function segmentPosition(
  segment: TravelSegment,
  u: number,
  pose: TravelPose,
  anchor: WorldPoint | null,
): Vec3 {
  switch (segment.kind) {
    case 'orbit': {
      const a = lerp(segment.fromDeg, segment.toDeg, u) * RAD;
      return [segment.radius * Math.sin(a), segment.height, segment.radius * Math.cos(a)];
    }
    case 'path':
      return spline(segment.keys, u);
    case 'fixed':
      return anchor ? toAircraft(pose, anchor) : [0, 0, 0];
  }
}

/** Lays out a fixed segment's world point from the aircraft as it is when the segment starts. */
function fixedAnchor(segment: TravelSegment, pose: TravelPose): WorldPoint | null {
  if (segment.kind !== 'fixed') return null;
  const { ahead, aheadSec, side, up, aboveGround } = segment.anchor;
  const distance = ahead ?? pose.groundSpeed * KT * (aheadSec ?? 0);
  return toWorld(pose, [side, aboveGround ? up - pose.altitudeAboveGround : up, distance]);
}

export interface TravelRun {
  readonly plan: CameraTravelPlan;
  readonly durationSec: number;
  /** The camera `elapsedSec` into the plan, or `null` once the plan is over. */
  frame(elapsedSec: number, pose: TravelPose): TravelCamera | null;
}

/**
 * Plays a plan: call `frame` on every simulator frame with the time since the start. Each
 * segment's world anchor is laid out from the pose of the first frame that segment sees.
 */
export function createTravelRun(p: CameraTravelPlan): TravelRun {
  const durationSec = travelPlanDurationSec(p);
  const anchors = new Map<number, WorldPoint | null>();
  return {
    plan: p,
    durationSec,
    frame(elapsedSec, pose) {
      if (elapsedSec >= durationSec || elapsedSec < 0) return null;
      let startSec = 0;
      let index = 0;
      for (; index < p.segments.length - 1; index++) {
        const length = p.segments[index]?.durationSec ?? 0;
        if (elapsedSec < startSec + length) break;
        startSec += length;
      }
      const segment = p.segments[index];
      if (!segment) return null;
      if (!anchors.has(index)) anchors.set(index, fixedAnchor(segment, pose));
      const u = EASE[segment.ease ?? 'inOut'](
        Math.min(1, (elapsedSec - startSec) / segment.durationSec),
      );
      const raw = segmentPosition(segment, u, pose, anchors.get(index) ?? null);
      if (segment.kind === 'fixed' && Math.hypot(...raw) > TRAVEL_MAX_DISTANCE_M) return null;
      const ground = segment.kind === 'path' && segment.fromGround ? -pose.altitudeAboveGround : 0;
      const floor = -pose.altitudeAboveGround + TRAVEL_MIN_ABOVE_GROUND_M;
      const position: Vec3 = [raw[0], Math.max(raw[1] + ground, floor), raw[2]];
      const t = segment.target ?? [0, 0, 0];
      const lead = (segment.leadSec ?? 0) * pose.groundSpeed * KT;
      return { position, ...lookAt(position, [t[0], t[1] + ground, t[2] + lead]) };
    },
  };
}
