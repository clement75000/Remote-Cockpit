/**
 * Operational flight plan figures (SimBrief OFP, Phase 12): what the OFP viewer shows and the
 * briefings read beside the route. Masses in kg, every value `null` when the OFP omits it.
 */
export interface OfpFuel {
  readonly blockKg: number | null;
  readonly taxiKg: number | null;
  readonly tripKg: number | null;
  readonly contingencyKg: number | null;
  readonly alternateKg: number | null;
  readonly finalReserveKg: number | null;
  readonly extraKg: number | null;
  readonly minTakeoffKg: number | null;
  readonly takeoffKg: number | null;
  readonly landingKg: number | null;
}

export interface OfpWeights {
  readonly zeroFuelKg: number | null;
  readonly maxZeroFuelKg: number | null;
  readonly takeoffKg: number | null;
  readonly maxTakeoffKg: number | null;
  readonly landingKg: number | null;
  readonly maxLandingKg: number | null;
}

/** Transition altitude and level of an airport, ft. */
export interface OfpTransition {
  readonly altitudeFt: number | null;
  readonly levelFt: number | null;
}

/** Raw METAR and TAF texts the OFP was planned with. */
export interface OfpWeatherText {
  readonly metar: string | null;
  readonly taf: string | null;
}

export interface Ofp {
  readonly aircraftIcao: string | null;
  readonly registration: string | null;
  readonly costIndex: number | null;
  /** Average wind component, kt; positive = tailwind. */
  readonly avgWindComponentKt: number | null;
  readonly airDistanceNm: number | null;
  readonly enrouteTimeMin: number | null;
  /** Scheduled off-block and on-block times (ms since epoch). */
  readonly scheduledOut: number | null;
  readonly scheduledIn: number | null;
  readonly fuel: OfpFuel;
  readonly weights: OfpWeights;
  readonly originTransition: OfpTransition;
  readonly destinationTransition: OfpTransition;
  readonly originWeather: OfpWeatherText;
  readonly destinationWeather: OfpWeatherText;
  readonly alternateWeather: OfpWeatherText;
}
