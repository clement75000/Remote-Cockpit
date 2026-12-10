import { aircraftLoadDtoSchema } from '@remote-cockpit/shared';
import { queryKeys } from '../../../shared/api/query-keys';
import { useLiveQuery } from '../../../shared/api/use-server-query';

/** What the aircraft carries: bootstrapped over REST, then pushed on `aircraft.load` (1 Hz). */
export const useAircraftLoad = () =>
  useLiveQuery(queryKeys.aircraftLoad(), '/api/v1/aircraft/load', aircraftLoadDtoSchema);
