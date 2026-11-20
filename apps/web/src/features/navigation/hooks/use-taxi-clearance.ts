import { useMutation } from '@tanstack/react-query';
import type { GeoPoint } from '@remote-cockpit/domain';
import { taxiRouteResponseSchema, type TaxiRouteRequest } from '@remote-cockpit/shared';
import { postJson } from '../../../shared/api/http-client';
import { useTaxiRouteStore } from '../state/taxi-route-store';

interface ClearanceInput {
  readonly icao: string;
  readonly clearance: string;
  readonly from: GeoPoint;
}

/** Sends a typed ATC taxi clearance to the server and makes the resolved route active. */
export function useTaxiClearance() {
  const setRoute = useTaxiRouteStore((s) => s.setRoute);
  return useMutation({
    mutationFn: async ({ icao, clearance, from }: ClearanceInput) => {
      const body: TaxiRouteRequest = { instruction: clearance, from };
      const response = await postJson(
        `/api/v1/airports/${encodeURIComponent(icao)}/taxi-route`,
        body,
        taxiRouteResponseSchema,
      );
      return { icao, clearance, route: response.route };
    },
    onSuccess: (active) => {
      setRoute(active);
    },
  });
}
