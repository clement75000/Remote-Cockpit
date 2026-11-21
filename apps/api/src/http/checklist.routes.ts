import type { FastifyPluginAsync, FastifyReply } from 'fastify';
import type {
  ChecklistService,
  ChecklistSnapshot,
  ChecklistUpdateError,
  PairingService,
} from '@remote-cockpit/application';
import type { ChecklistSet } from '@remote-cockpit/checklist';
import {
  setChecklistItemRequestSchema,
  type ChecklistSessionDto,
  type ChecklistSetDto,
} from '@remote-cockpit/shared';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface ChecklistRoutesOptions {
  readonly checklists: ChecklistService;
  readonly pairing: PairingService;
}

/** Definitions on the wire: sensors stay on the server, the client only learns which items sense. */
export const toChecklistSetDto = (set: ChecklistSet): ChecklistSetDto => ({
  id: set.id,
  title: set.title,
  checklists: set.checklists.map((definition) => ({
    id: definition.id,
    title: definition.title,
    phase: definition.phase,
    items: definition.items.map((item) => ({
      id: item.id,
      challenge: item.challenge,
      response: item.response,
      sensed: item.sensor !== undefined,
    })),
  })),
});

export const toChecklistSessionDto = ({
  session,
  phase,
  due,
}: ChecklistSnapshot): ChecklistSessionDto => ({
  flightId: session.flightId,
  startedAt: session.startedAt,
  progress: session.progress,
  phase,
  due,
});

function sendUpdateError(reply: FastifyReply, error: ChecklistUpdateError): FastifyReply {
  switch (error.kind) {
    case 'unknownChecklist':
      return sendProblem(
        reply,
        404,
        'CHECKLIST_NOT_FOUND',
        'Checklist not found',
        `No checklist "${error.checklistId}" for this aircraft.`,
      );
    case 'unknownItem':
      return sendProblem(
        reply,
        404,
        'CHECKLIST_ITEM_NOT_FOUND',
        'Checklist item not found',
        `Checklist "${error.checklistId}" has no item "${error.itemId}".`,
      );
  }
}

interface ChecklistParams {
  readonly checklistId: string;
}
interface ItemParams extends ChecklistParams {
  readonly itemId: string;
}

/**
 * Normal checklists (Phase 8, ADR-0015, docs/architecture/11-api-design.md). The session is the
 * server's: every device sees the same progress, and every answer is the whole session (also
 * pushed on the `checklist` channel). Requires pairing.
 */
export const checklistRoutes: FastifyPluginAsync<ChecklistRoutesOptions> = async (
  server,
  { checklists, pairing },
) => {
  server.addHook('onRequest', requireDevice(pairing));
  await checklists.ready();

  server.get('/checklists', () => toChecklistSetDto(checklists.definitions()));

  server.get('/checklists/session', () => toChecklistSessionDto(checklists.snapshot()));

  server.put<{ Params: ItemParams }>(
    '/checklists/session/:checklistId/items/:itemId',
    (request, reply) => {
      const body = setChecklistItemRequestSchema.safeParse(request.body);
      if (!body.success) {
        return sendProblem(
          reply,
          400,
          'INVALID_REQUEST',
          'Invalid checklist item update',
          'Give a status: pending, checked or skipped.',
        );
      }
      const { checklistId, itemId } = request.params;
      const result = checklists.setItem(checklistId, itemId, body.data.status);
      return result.ok ? toChecklistSessionDto(result.value) : sendUpdateError(reply, result.error);
    },
  );

  server.delete<{ Params: ChecklistParams }>(
    '/checklists/session/:checklistId',
    (request, reply) => {
      const result = checklists.resetChecklist(request.params.checklistId);
      return result.ok ? toChecklistSessionDto(result.value) : sendUpdateError(reply, result.error);
    },
  );

  // A new flight: every checklist pending again.
  server.delete('/checklists/session', () => toChecklistSessionDto(checklists.startNewFlight()));
};
