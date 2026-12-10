import type { FastifyPluginAsync, FastifyReply, FastifyRequest } from 'fastify';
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
import { parseOr400, sendProblem } from './problem';

export interface DiagnosticsRoutesOptions {
  readonly recorder: DiagnosticsRecorder;
}

function deviceName(request: FastifyRequest): string {
  return request.device?.name ?? 'unknown device';
}

/** Runs what needs the recording: `204`, or `409` when none is running. */
function whileRecording(reply: FastifyReply, action: () => void): FastifyReply {
  try {
    action();
  } catch (error) {
    if (error instanceof RecordingNotActiveError)
      return sendProblem(reply, 409, 'RECORDING_NOT_ACTIVE', 'No recording is running');
    throw error;
  }
  return reply.code(204).send();
}

/**
 * Problem recording and reports (ADR-0023, docs/architecture/11-api-design.md). Any paired device
 * starts the one recording; every device then sends what it sees; a report closes it into a zip.
 */
export const diagnosticsRoutes: FastifyPluginAsync<DiagnosticsRoutesOptions> = (
  server,
  options,
) => {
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
    const body = parseOr400(reply, clientEventsRequestSchema, request.body, {
      title: 'Invalid events',
    });
    if (!body) return reply;
    return whileRecording(reply, () => {
      recorder.appendClientEvents(deviceName(request), body.sentAt, body.events);
    });
  });

  server.post('/diagnostics/recording/notes', (request, reply) => {
    const body = parseOr400(reply, recordingNoteRequestSchema, request.body, {
      title: 'Invalid note',
    });
    if (!body) return reply;
    return whileRecording(reply, () => {
      recorder.addNote(deviceName(request), body.text);
    });
  });

  server.get('/diagnostics/reports', async (): Promise<ReportListDto> => ({
    reports: await recorder.reports(),
  }));

  server.post('/diagnostics/reports', async (request, reply) => {
    const body = parseOr400(reply, createReportRequestSchema, request.body, {
      title: 'Invalid report',
    });
    if (!body) return reply;
    const report: ReportDto = await recorder.createReport(deviceName(request), body);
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
