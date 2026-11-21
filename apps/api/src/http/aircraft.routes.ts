import type { FastifyPluginAsync } from 'fastify';
import type { IAircraftStateService, PairingService } from '@remote-cockpit/application';
import type {
  AircraftIdentityDto,
  AircraftStateDto,
  AutoflightDto,
  SystemsDto,
} from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { toAircraftIdentityDto, toAircraftStateDto } from './dto';
import { toAutoflightDto, toSystemsDto } from './command-dto';

export interface AircraftRoutesOptions {
  readonly aircraftState: IAircraftStateService;
  readonly pairing: PairingService;
}

/** Bootstrap snapshots for clients; live updates then arrive over `/ws`. Requires pairing. */
export const aircraftRoutes: FastifyPluginAsync<AircraftRoutesOptions> = (server, options) => {
  server.addHook('onRequest', requireDevice(options.pairing));
  server.get('/aircraft', (): AircraftIdentityDto =>
    toAircraftIdentityDto(options.aircraftState.detectedAircraft()),
  );
  server.get('/aircraft/state', (): AircraftStateDto =>
    toAircraftStateDto(options.aircraftState.current()),
  );
  // Flight deck read-back (Phase 7): FCU, and lights/engines/APU/radios/ground.
  server.get('/aircraft/autoflight', (): AutoflightDto =>
    toAutoflightDto(options.aircraftState.cockpit()),
  );
  server.get('/aircraft/systems', (): SystemsDto => toSystemsDto(options.aircraftState.cockpit()));
  return Promise.resolve();
};
