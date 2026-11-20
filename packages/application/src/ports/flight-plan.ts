import type { FlightPlan, FlightPlanInput } from '@remote-cockpit/domain';
import type { Result } from '@remote-cockpit/shared';

/** Why a flight plan could not be imported. */
export type FlightPlanImportError =
  | { readonly kind: 'unknownPilot' }
  | { readonly kind: 'unavailable'; readonly reason: string }
  | { readonly kind: 'invalidData'; readonly reason: string }
  | { readonly kind: 'invalidPlanFile'; readonly reason: string };

/** The pilot's SimBrief account: username, or the numeric pilot ID. */
export type SimBriefPilot = { readonly username: string } | { readonly userId: string };

/** Port: the latest OFP generated on SimBrief for a pilot. */
export interface SimBriefSource {
  fetchLatest(pilot: SimBriefPilot): Promise<Result<FlightPlanInput, FlightPlanImportError>>;
}

/** Port: parses a flight plan file (MSFS `.pln`). `now` stamps the import. */
export type PlanFileParser = (
  content: string,
  now: number,
) => Result<FlightPlanInput, FlightPlanImportError>;

/** Port: the active plan survives restarts. */
export interface FlightPlanRepository {
  load(): Promise<FlightPlan | null>;
  save(plan: FlightPlan | null): Promise<void>;
}
