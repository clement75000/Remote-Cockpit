import type {
  AircraftTypeId,
  Feet,
  Kilograms,
  Knots,
  PercentMac,
  TrimAngle,
} from '@remote-cockpit/domain';

/** Takeoff flap configurations of the A320 family (flap lever 1, 2, 3). */
export type TakeoffConf = '1+F' | '2' | '3';
/** Landing flap configurations. */
export type LandingConf = '3' | 'FULL';
export type FlapConf = TakeoffConf | LandingConf;

export const LANDING_CONFS: readonly LandingConf[] = ['3', 'FULL'];

/**
 * Runway condition code of the ICAO Global Reporting Format (RWYCC): 6 dry; 5 good (wet, frost,
 * up to 3 mm of water); 4 good to medium (compacted snow at or below −15 °C); 3 medium (wet
 * slippery, dry or wet snow); 2 medium to poor (more than 3 mm of water or slush); 1 poor (ice).
 */
export type RunwayConditionCode = 6 | 5 | 4 | 3 | 2 | 1;
export const RUNWAY_CONDITION_CODES: readonly RunwayConditionCode[] = [6, 5, 4, 3, 2, 1];

/** Landing braking: autobrake LO or MED, or maximum manual braking. */
export type LandingBraking = 'LO' | 'MED' | 'MAX';
export const LANDING_BRAKINGS: readonly LandingBraking[] = ['LO', 'MED', 'MAX'];

export type AntiIce = 'off' | 'engine' | 'engineAndWing';

/** A point of the takeoff trim chart: the THS setting (positive nose up) at a CG. */
export interface TrimPoint {
  readonly cg: PercentMac;
  readonly trim: TrimAngle;
}

/** Aerodynamic data of one flap configuration. */
export interface ConfAerodynamics {
  /** Maximum lift coefficient at 1 g: sets VS1g, so V2, VR and VLS. */
  readonly clMax: number;
  /** Drag coefficient added by the slats and flaps. */
  readonly flapDrag: number;
  /** Lift coefficient during the ground roll, at the ground attitude. */
  readonly groundLift: number;
}

/** Braking and runway-contaminant data of one runway condition. */
export interface RunwayConditionData {
  /** Wheel braking friction coefficient with maximum (anti-skid) braking. */
  readonly brakingFriction: number;
  /** Rolling resistance during the takeoff run, including contaminant drag. */
  readonly rollingFriction: number;
  /** Maximum crosswind (kt), gusts included. */
  readonly maxCrosswind: Knots;
  /** FLEX (reduced thrust) is allowed on this runway. */
  readonly flexAllowed: boolean;
}

/**
 * Everything the takeoff and landing model needs to know about one aircraft type: plain data,
 * one module per type (ADR-0018). The physics is the model's; these numbers are the aircraft's.
 */
export interface PerformanceDefinition {
  readonly aircraftType: AircraftTypeId;
  /** e.g. "A320-251N (LEAP-1A26)". */
  readonly model: string;
  readonly engines: number;
  /** Reference wing area, m². */
  readonly wingArea: number;
  readonly aspectRatio: number;
  readonly oswaldEfficiency: number;
  /** Clean zero-lift drag coefficient. */
  readonly zeroLiftDrag: number;
  /** Drag coefficient of the extended landing gear. */
  readonly gearDrag: number;
  /** Drag coefficient of a failed engine (windmilling) and the rudder holding it, one engine out. */
  readonly engineOutDrag: number;
  /** Drag coefficient of the extended ground spoilers. */
  readonly spoilerDrag: number;
  readonly confs: Readonly<Record<FlapConf, ConfAerodynamics>>;
  readonly thrust: {
    /** Maximum takeoff (TOGA) static thrust per engine at sea level, newtons. */
    readonly staticPerEngine: number;
    /** Thrust is flat-rated up to ISA + this many °C, then falls. */
    readonly flatRatedIsaDeviation: number;
    /** Fraction of thrust lost per °C above the flat-rated temperature. */
    readonly lapsePerDegree: number;
    /** Thrust ratio = 1 + mach1·M + mach2·M² (ram drag and fan lapse at takeoff speeds). */
    readonly mach1: number;
    readonly mach2: number;
    /** Takeoff thrust falls with altitude as δ^altitudeExponent (δ: pressure ratio). */
    readonly altitudeExponent: number;
    /** Highest FLEX temperature, as ISA + this many °C. */
    readonly maxFlexIsaDeviation: number;
    /** Thrust lost with engine anti-ice, and with engine and wing anti-ice (fractions). */
    readonly antiIceLoss: Readonly<Record<AntiIce, number>>;
    /** Thrust lost with the packs on (fraction). */
    readonly packsLoss: number;
    /** Reverse thrust at maximum reverse, as a fraction of static thrust, per engine. */
    readonly reverseFraction: number;
  };
  readonly speeds: {
    /** Minimum control speed on the ground (CAS) at sea level, TOGA thrust. */
    readonly vmcg: Knots;
    /** Minimum control speed in the air (CAS) at sea level, TOGA thrust. */
    readonly vmca: Knots;
    /** VMCG and VMCA decrease with altitude as the thrust does: kt per 1,000 ft. */
    readonly vmcPerThousandFeet: number;
    /** V2 − VR in kt: the speed gained between rotation and 35 ft. */
    readonly rotationIncrement: Knots;
  };
  readonly takeoff: {
    /** Seconds from VR to lift-off. */
    readonly rotationTime: number;
    /** Seconds from lift-off to 35 ft, all engines and one engine out. */
    readonly airborneTimeAllEngines: number;
    readonly airborneTimeOneEngineOut: number;
    /** Lift-off speed above VR, kt. */
    readonly liftOffIncrement: Knots;
  };
  readonly landing: {
    /** Seconds from 50 ft over the threshold to touchdown. */
    readonly airborneTime: number;
    /** Touchdown speed below VAPP, kt. */
    readonly touchdownDecrement: Knots;
    /** Seconds from touchdown to full braking (spoilers, brakes). */
    readonly brakingDelay: number;
    /** Autobrake deceleration targets, m/s². */
    readonly autobrake: Readonly<Record<Exclude<LandingBraking, 'MAX'>, number>>;
  };
  readonly runwayConditions: Readonly<Record<RunwayConditionCode, RunwayConditionData>>;
  readonly limits: {
    readonly maxTakeoffWeight: Kilograms;
    readonly maxLandingWeight: Kilograms;
    readonly maxTakeoffTailwind: Knots;
    readonly maxLandingTailwind: Knots;
    /** Highest pressure altitude of the takeoff and landing envelope. */
    readonly maxPressureAltitude: Feet;
    /** Highest outside air temperature for takeoff and landing, °C. */
    readonly maxTemperature: number;
    /** Minimum second-segment climb gradient, one engine out (CS-25.121: 2.4 % for twins). */
    readonly minSecondSegmentGradient: number;
    /** Largest thrust reduction allowed with FLEX (AMC 25-13: 25 %). */
    readonly maxFlexReduction: number;
  };
  /**
   * Takeoff THS against CG: a straight line from the forward to the aft point, held at their
   * values beyond them.
   */
  readonly takeoffTrim: {
    readonly forward: TrimPoint;
    readonly aft: TrimPoint;
  };
}
