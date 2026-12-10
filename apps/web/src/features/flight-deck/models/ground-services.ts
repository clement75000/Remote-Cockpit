import type { GroundServiceId } from '@remote-cockpit/domain';

/** The command target of a service, as the server names it. */
export const groundServiceTarget = (service: GroundServiceId): string => `groundService.${service}`;
