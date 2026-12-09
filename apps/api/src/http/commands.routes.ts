import type { FastifyPluginAsync } from 'fastify';
import type { CommandService } from '@remote-cockpit/application';
import type { RejectionCode } from '@remote-cockpit/domain';
import { submitCommandRequestSchema } from '@remote-cockpit/shared';
import { toAircraftCommand, toCommandExecutionDto, toCommandLogDto } from './command-dto';
import { parseOr400, sendProblem } from './problem';

export interface CommandRoutesOptions {
  /** `null` when no simulator provider is configured (`RC_SIM_PROVIDER=none`). */
  readonly commands: CommandService | null;
}

/** Refusals caused by the simulator's state rather than by the command itself. */
const CONFLICTS: ReadonlySet<string> = new Set<RejectionCode>([
  'NOT_CONNECTED',
  'NO_AIRCRAFT',
  'NO_AIRCRAFT_STATE',
]);

/**
 * Aircraft commands (ADR-0007, docs/architecture/11-api-design.md §15.1). A submitted command is
 * answered `202 pending`; its outcome follows on the `commands` WS channel and on
 * `GET /commands/:id`. A refused command is `422` (`409` when the simulator is not ready), with
 * the rule's code, e.g. `FCU_ALT_OUT_OF_RANGE` or `GUARD_CONFIRMATION_REQUIRED`.
 */
export const commandRoutes: FastifyPluginAsync<CommandRoutesOptions> = (server, options) => {
  const { commands } = options;

  server.post('/commands', (request, reply) => {
    const body = parseOr400(reply, submitCommandRequestSchema, request.body, {
      title: 'Invalid command',
      code: 'INVALID_COMMAND',
    });
    if (!body) return reply;
    if (!commands)
      return sendProblem(
        reply,
        503,
        'SIMULATOR_UNAVAILABLE',
        'No simulator',
        'No simulator provider is configured on the server.',
      );
    const execution = commands.submit(toAircraftCommand(body.command), {
      guardConfirmed: body.guardConfirmed ?? false,
    });
    if (execution.status === 'rejected') {
      const code = execution.outcome?.code ?? 'COMMAND_REJECTED';
      return sendProblem(
        reply,
        CONFLICTS.has(code) ? 409 : 422,
        code,
        'Command rejected',
        execution.outcome?.detail,
      );
    }
    return reply.code(202).send({ commandId: execution.id, status: 'pending' });
  });

  server.get('/commands', () => toCommandLogDto(commands));

  server.get<{ Params: { id: string } }>('/commands/:id', (request, reply) => {
    const execution = commands?.get(request.params.id) ?? null;
    return execution
      ? toCommandExecutionDto(execution)
      : sendProblem(reply, 404, 'COMMAND_NOT_FOUND', 'Command not found');
  });
  return Promise.resolve();
};
