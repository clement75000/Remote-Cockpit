import { meters, toRadians, type GeoPoint, type Meters } from '@remote-cockpit/domain';
import { GROUND_TOLERANCE, lowestVisible, type GroundHeight } from './ground';
import { toMercator, type MercatorPoint } from './mercator';
import { placeLabels, type Box, type LabelRequest } from './label-layout';
import type { ScreenPoint } from './ownship-overlay';
import type { Path3d, PathGate, PathMarker } from './path-3d';
import {
  cameraPoint,
  pixelAt,
  projectPoint,
  projectSegment,
  type SceneFrame,
  type ScenePoint,
} from './scene-projection';

/**
 * What stands on and around the 3D path, in screen pixels (pure): the poles of T/C, T/D and BOD,
 * the constraint gates, the aircraft with its deviation from the path, and the labels.
 */

/** Meaning, not colour: the canvas picks the theme colour (ADR-0009). */
export type PictureTone = 'advisory' | 'caution' | 'managed' | 'neutral' | 'aircraft';

export interface PictureLine {
  readonly from: ScreenPoint;
  readonly to: ScreenPoint;
  readonly tone: PictureTone;
  readonly width: number;
  readonly dashed: boolean;
}
export interface PictureShape {
  readonly points: readonly ScreenPoint[];
  readonly tone: PictureTone;
}
export interface PictureLabel {
  readonly text: string;
  readonly tone: PictureTone;
  readonly box: Box;
}
export interface Path3dPicture {
  readonly lines: readonly PictureLine[];
  /** Round marks of T/C, T/D and BOD. */
  readonly dots: readonly ScreenPoint[];
  readonly shapes: readonly PictureShape[];
  readonly labels: readonly PictureLabel[];
}
export const EMPTY_PICTURE: Path3dPicture = { lines: [], dots: [], shapes: [], labels: [] };

/** Where VNAV sees the aircraft; `null` in `PictureInput` without a live status for this plan. */
export interface VnavMark {
  readonly pathAltitude: Meters;
  readonly distanceNm: number;
  /** Deviation as read out, e.g. `+350 ft HIGH`. */
  readonly label: string;
  readonly caution: boolean;
}

export interface PictureInput {
  readonly path: Path3d | null;
  readonly aircraft: {
    readonly position: GeoPoint;
    readonly heading: number;
    readonly altitude: Meters;
  } | null;
  readonly vnav: VnavMark | null;
  /** The terrain marks stand on and hide behind; `null` = flat ground at sea level. */
  readonly ground: GroundHeight | null;
  /** Width of a label's text, in CSS pixels. */
  readonly measure: (text: string) => number;
  /** Parts of the map under its controls: no labels there. */
  readonly covered: readonly Box[];
}

/** Below either size only the points the pilot flies to next are named. */
const COMPACT_WIDTH_PX = 480;
const COMPACT_HEIGHT_PX = 300;

const LABEL_HEIGHT_PX = 18;
const LABEL_PADDING_PX = 4;
const GATE_PX = { halfWidth: 7, height: 11 } as const;
const DEVIATION_CAP_PX = 7;
const AIRCRAFT_CLEAR_PX = 24;
const SEA_LEVEL = meters(0);

/** Airliner seen from above, nose up, in half wingspans; the fin stands on its tail. */
const PLANFORM: readonly (readonly [number, number])[] = [
  [0, -1.05],
  [0.15, -0.7],
  [0.15, -0.25],
  [1, 0.25],
  [1, 0.45],
  [0.15, 0.15],
  [0.15, 0.7],
  [0.4, 0.9],
  [0.4, 1.05],
  [0, 0.95],
];
const OUTLINE = [
  ...PLANFORM,
  ...PLANFORM.slice(1, -1)
    .reverse()
    .map(([x, y]) => [-x, y] as const),
];
/** `[distance behind the centre, height]`. */
const FIN: readonly (readonly [number, number])[] = [
  [0.55, 0],
  [0.95, 0.42],
  [1.1, 0.42],
  [0.95, 0],
];
const AIRCRAFT_HALF_SPAN_PX = 18;

const isPoint = <T>(value: T | null): value is T => value !== null;
const raised = (p: { readonly x: number; readonly y: number }, altitude: Meters): ScenePoint => ({
  x: p.x,
  y: p.y,
  altitude,
});

interface Sight {
  readonly ground: Meters;
  /** Marks are seen from this altitude up. */
  readonly from: Meters;
  readonly shows: (altitude: Meters) => boolean;
}

class Drawing {
  readonly lines: PictureLine[] = [];
  readonly dots: ScreenPoint[] = [];
  readonly shapes: PictureShape[] = [];
  private readonly camera: ScenePoint;
  constructor(
    readonly frame: SceneFrame,
    private readonly height: GroundHeight | null,
  ) {
    this.camera = cameraPoint(frame);
  }

  /** What shows of the air above a place: from the ground, or from the ridge in front of it. */
  sight(at: MercatorPoint): Sight {
    if (!this.height) return { ground: SEA_LEVEL, from: SEA_LEVEL, shows: () => true };
    const ground = this.height(at);
    const from = lowestVisible(this.camera, at, this.height);
    return { ground, from, shows: (altitude) => altitude + GROUND_TOLERANCE >= from };
  }

  /** What shows of a pole between the ground and `top`. */
  pole(p: MercatorPoint, { from }: Sight, top: Meters, tone: PictureTone, width?: number): void {
    if (top > from) this.line(raised(p, from), raised(p, top), tone, width ? { width } : {});
  }

  line(
    a: ScenePoint,
    b: ScenePoint,
    tone: PictureTone,
    { width = 1.5, dashed = false }: { width?: number; dashed?: boolean } = {},
  ): void {
    const ends = projectSegment(this.frame, a, b);
    if (ends) this.lines.push({ from: ends[0], to: ends[1], tone, width, dashed });
  }

  shape(points: readonly (ScreenPoint | null)[], tone: PictureTone): void {
    if (points.every(isPoint)) this.shapes.push({ points, tone });
  }
}

/**
 * ▽ under a ceiling, △ over a floor, their tips on the altitude, as on the side view chart. Like
 * the path itself, what a mountain hides is not drawn: the constraint table lists every point.
 */
function gate(drawing: Drawing, g: PathGate): ScreenPoint | null {
  const tone = g.met ? 'neutral' : 'caution';
  const top = meters(Math.max(g.ceiling ?? 0, g.floor ?? 0, g.predicted));
  const sight = drawing.sight(g);
  drawing.pole(g, sight, top, tone);
  const tip = (limit: Meters | null, direction: 1 | -1) => {
    const at =
      limit === null || !sight.shows(limit) ? null : projectPoint(drawing.frame, raised(g, limit));
    if (!at) return;
    const y = at.y + direction * GATE_PX.height;
    const base = [
      { x: at.x - GATE_PX.halfWidth, y },
      { x: at.x + GATE_PX.halfWidth, y },
    ];
    drawing.shape([at, ...base], tone);
  };
  tip(g.ceiling, -1);
  tip(g.floor, 1);
  return sight.shows(top) ? projectPoint(drawing.frame, raised(g, top)) : null;
}

function marker(drawing: Drawing, m: PathMarker): ScreenPoint | null {
  const sight = drawing.sight(m);
  if (!sight.shows(m.altitude)) return null;
  drawing.pole(m, sight, m.altitude, 'advisory', 2);
  const at = projectPoint(drawing.frame, raised(m, m.altitude));
  if (at) drawing.dots.push(at);
  return at;
}

/**
 * The aircraft in perspective, a line to the path that shows the deviation, and one down to the
 * ground. The aircraft and its deviation show even behind a mountain: they are what the view is for.
 */
function aircraft(
  drawing: Drawing,
  { position, heading, altitude }: NonNullable<PictureInput['aircraft']>,
  vnav: VnavMark | null,
): ScreenPoint | null {
  const { frame } = drawing;
  const ground = toMercator(position);
  const at = raised(ground, altitude);
  const lowest = vnav ? meters(Math.min(altitude, vnav.pathAltitude)) : altitude;
  const { from } = drawing.sight(ground);
  if (lowest > from)
    drawing.line(raised(ground, lowest), raised(ground, from), 'aircraft', { dashed: true });
  if (vnav) {
    const tone = vnav.caution ? 'caution' : 'aircraft';
    const onPath = raised(ground, vnav.pathAltitude);
    drawing.line(at, onPath, tone, { width: 3 });
    const cap = projectPoint(frame, onPath);
    if (cap)
      drawing.lines.push({
        from: { x: cap.x - DEVIATION_CAP_PX, y: cap.y },
        to: { x: cap.x + DEVIATION_CAP_PX, y: cap.y },
        tone,
        width: 3,
        dashed: false,
      });
  }
  const unit = AIRCRAFT_HALF_SPAN_PX * pixelAt(frame, at);
  const turn = toRadians(heading);
  const [sin, cos] = [Math.sin(turn), Math.cos(turn)];
  const body = (x: number, y: number, up = 0): ScreenPoint | null =>
    projectPoint(frame, {
      x: ground.x + unit * (x * cos - y * sin),
      y: ground.y + unit * (x * sin + y * cos),
      altitude: meters(altitude + (up * unit) / frame.zPerMeter),
    });
  drawing.shape(
    OUTLINE.map(([x, y]) => body(x, y)),
    'aircraft',
  );
  drawing.shape(
    FIN.map(([y, up]) => body(0, y, up)),
    'aircraft',
  );
  return projectPoint(frame, at);
}

interface LabelItem {
  readonly text: string;
  readonly tone: PictureTone;
}

const around = (at: ScreenPoint, half: number): Box => ({
  x: at.x - half,
  y: at.y - half,
  width: 2 * half,
  height: 2 * half,
});

/** The picture for `input` under the camera of `frame`. */
export function path3dPicture(frame: SceneFrame, input: PictureInput): Path3dPicture {
  const drawing = new Drawing(frame, input.ground);
  const compact = frame.width < COMPACT_WIDTH_PX || frame.height < COMPACT_HEIGHT_PX;
  const flownNm = input.vnav?.distanceNm ?? 0;
  const gates = (input.path?.gates ?? []).map((g) => ({ g, at: gate(drawing, g) }));
  const markers = (input.path?.markers ?? []).map((m) => ({ m, at: marker(drawing, m) }));
  const plane = input.aircraft ? aircraft(drawing, input.aircraft, input.vnav) : null;

  const onPath =
    input.aircraft && input.vnav
      ? projectPoint(frame, raised(toMercator(input.aircraft.position), input.vnav.pathAltitude))
      : null;

  const wanted: LabelRequest<LabelItem>[] = [];
  const label = (
    at: ScreenPoint | null,
    text: string,
    tone: PictureTone,
    clear: number,
    below = false,
  ) => {
    if (!at) return;
    const width = input.measure(text) + 2 * LABEL_PADDING_PX;
    wanted.push({ item: { text, tone }, at, width, height: LABEL_HEIGHT_PX, clear, below });
  };
  const ahead = gates.filter(({ g }) => g.distanceNm >= flownNm);
  const gateLabel = ({ g, at }: (typeof gates)[number]) => {
    label(at, g.label, g.met ? 'neutral' : 'caution', 15);
  };
  for (const { m, at } of markers) label(at, m.label, 'advisory', 10);
  ahead.slice(0, 1).forEach(gateLabel);
  if (!compact) {
    if (input.vnav)
      label(
        plane,
        input.vnav.label,
        input.vnav.caution ? 'caution' : 'aircraft',
        AIRCRAFT_CLEAR_PX,
        // Clear of the line up to a path well above the aircraft.
        plane !== null && onPath !== null && onPath.y < plane.y - AIRCRAFT_CLEAR_PX,
      );
    ahead.slice(1).forEach(gateLabel);
    // A gate already carries the name of its waypoint.
    for (const fix of input.path?.fixes ?? [])
      if (fix.distanceNm >= flownNm) {
        const { ground, shows } = drawing.sight(fix);
        if (shows(ground))
          label(projectPoint(frame, raised(fix, ground)), fix.ident, 'managed', 7, true);
      }
  }
  const symbols = [
    ...(plane ? [around(plane, AIRCRAFT_CLEAR_PX - 2)] : []),
    ...markers.flatMap(({ at }) => (at ? [around(at, 7)] : [])),
    ...gates.flatMap(({ at }) => (at ? [around(at, 9)] : [])),
  ];
  const labels = placeLabels(wanted, [...input.covered, ...symbols], frame).map(
    ({ item, box }) => ({ ...item, box }),
  );
  return { lines: drawing.lines, dots: drawing.dots, shapes: drawing.shapes, labels };
}

/** What the aircraft's height changes on screen, in pixels per metre, for a map seen at `pitch`. */
export const pixelsPerMeterUp = (
  view: { readonly zPerMeter: number; readonly pixel: number },
  pitchDeg: number,
): number => (view.zPerMeter / view.pixel) * Math.sin(toRadians(pitchDeg));
