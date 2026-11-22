import type { FastifyPluginAsync } from 'fastify';
import type {
  CameraShortcutsService,
  CameraShortcutsSnapshot,
  PairingService,
} from '@remote-cockpit/application';
import {
  cameraCardIdSchema,
  setCameraShortcutsRequestSchema,
  type CameraShortcutsDto,
} from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface CameraRoutesOptions {
  readonly cameraShortcuts: CameraShortcutsService;
  readonly pairing: PairingService;
}

export const toCameraShortcutsDto = ({
  aircraft,
  byCard,
}: CameraShortcutsSnapshot): CameraShortcutsDto => ({
  aircraft,
  byCard: Object.fromEntries(Object.entries(byCard).map(([card, views]) => [card, [...views]])),
});

/**
 * Camera views saved on flight deck cards, one set per aircraft and simulator (ADR-0021). Every
 * answer is the active aircraft's whole set, also pushed on the `cameraShortcuts` channel.
 * Requires pairing.
 */
export const cameraRoutes: FastifyPluginAsync<CameraRoutesOptions> = async (
  server,
  { cameraShortcuts, pairing },
) => {
  server.addHook('onRequest', requireDevice(pairing));
  await cameraShortcuts.ready();

  server.get('/camera/shortcuts', () => toCameraShortcutsDto(cameraShortcuts.snapshot()));

  server.put<{ Params: { readonly card: string } }>('/camera/shortcuts/:card', (request, reply) => {
    const card = cameraCardIdSchema.safeParse(request.params.card);
    const body = setCameraShortcutsRequestSchema.safeParse(request.body);
    if (!card.success || !body.success) {
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid camera views',
        'Give a card id and up to six camera views such as "instrument:3" or "mode:drone".',
      );
    }
    const result = cameraShortcuts.setCard(card.data, body.data.views);
    if (result.ok) return toCameraShortcutsDto(result.value);
    return sendProblem(
      reply,
      409,
      'NO_AIRCRAFT',
      'No aircraft',
      'Camera views are saved per aircraft: load an aircraft in the simulator first.',
    );
  });
};
