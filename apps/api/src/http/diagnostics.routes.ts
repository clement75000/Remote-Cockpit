import type { FastifyPluginAsync, FastifyRequest } from 'fastify';
import type { PairingService } from '@remote-cockpit/application';
import {
  clientEventsRequestSchema,
  createReportRequestSchema,
  recordingNoteRequestSchema,
  type RecordingStatusDto,
  type ReportDto,
  type ReportListDto,
} from '@remote-cockpit/shared';
import {
  RecordingNotActiveError,
  ReportNotFoundError,
  type DiagnosticsRecorder,
} from '../diagnostics/diagnostics-recorder';
import { requireDevice } from './auth';
import { sendProblem } from './problem';

export interface DiagnosticsRoutesOptions {
  readonly recorder: DiagnosticsRecorder;
  readonly pairing: PairingService;
}

function deviceName(request: FastifyRequest): string {
  return request.device?.name ?? 'unknown device';
}

/**
 * Problem recording and reports (ADR-0023, docs/architecture/11-api-design.md). Any paired device
 * starts the one recording; every device then sends what it sees; a report closes it into a zip.
 */
export const diagnosticsRoutes: FastifyPluginAsync<DiagnosticsRoutesOptions> = (
  server,
  options,
) => {
  server.addHook('onRequest', requireDevice(options.pairing));
  const { recorder } = options;

  server.get('/diagnostics/recording', (): RecordingStatusDto => recorder.status());

  server.post('/diagnostics/recording', (request): Promise<RecordingStatusDto> =>
    recorder.start(deviceName(request)),
  );

  server.delete('/diagnostics/recording', async (_request, reply) => {
    await recorder.discard();
    return reply.code(204).send();
  });

  server.post('/diagnostics/recording/events', (request, reply) => {
    const body = clientEventsRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid events',
        body.error.issues[0]?.message,
      );
    try {
      recorder.appendClientEvents(deviceName(request), body.data.sentAt, body.data.events);
    } catch (error) {
      if (error instanceof RecordingNotActiveError)
        return sendProblem(reply, 409, 'RECORDING_NOT_ACTIVE', 'No recording is running');
      throw error;
    }
    return reply.code(204).send();
  });

  server.post('/diagnostics/recording/notes', (request, reply) => {
    const body = recordingNoteRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid note',
        body.error.issues[0]?.message,
      );
    try {
      recorder.addNote(deviceName(request), body.data.text);
    } catch (error) {
      if (error instanceof RecordingNotActiveError)
        return sendProblem(reply, 409, 'RECORDING_NOT_ACTIVE', 'No recording is running');
      throw error;
    }
    return reply.code(204).send();
  });

  server.get('/diagnostics/reports', async (): Promise<ReportListDto> => ({
    reports: await recorder.reports(),
  }));

  server.post('/diagnostics/reports', async (request, reply) => {
    const body = createReportRequestSchema.safeParse(request.body);
    if (!body.success)
      return sendProblem(
        reply,
        400,
        'INVALID_REQUEST',
        'Invalid report',
        body.error.issues[0]?.message,
      );
    const report: ReportDto = await recorder.createReport(deviceName(request), body.data);
    return reply.code(201).send(report);
  });

  server.get<{ Params: { id: string } }>(
    '/diagnostics/reports/:id/archive',
    async (request, reply) => {
      try {
        const zip = await recorder.reportArchive(request.params.id);
        return await reply
          .type('application/zip')
          .header(
            'content-disposition',
            `attachment; filename="remote-cockpit-report-${request.params.id}.zip"`,
          )
          .send(zip);
      } catch (error) {
        if (error instanceof ReportNotFoundError)
          return sendProblem(reply, 404, 'REPORT_NOT_FOUND', 'Report not found');
        throw error;
      }
    },
  );
  return Promise.resolve();
};
