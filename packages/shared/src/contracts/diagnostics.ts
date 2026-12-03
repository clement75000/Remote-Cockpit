/**
 * Problem recording and reports (`/api/v1/diagnostics`, ADR-0023). A paired device starts a
 * recording, the server records its own logs, telemetry and commands while every client sends
 * what it sees (taps, page changes, HTTP calls, errors), and a report closes it into a zip that
 * the pilot attaches to a GitHub issue. The folder format is the one `pnpm record` writes, so
 * `scripts/flight-recorder/analyze.mjs` and the flight-debug skill read both.
 */
import { z } from 'zod';

const isoTime = z.string().max(40);
const text = (max: number) => z.string().max(max);

/** One thing a client saw while a recording runs. `t` is the client's ISO time. */
export const clientEventSchema = z.discriminatedUnion('type', [
  /** A tap on a button, switch, tab, menu item or link: its accessible name. */
  z.object({
    t: isoTime,
    type: z.literal('click'),
    label: text(120),
    role: text(30),
    route: text(200),
  }),
  z.object({ t: isoTime, type: z.literal('route'), route: text(200) }),
  /** One call to the API, as the client saw it. `status` is `null` when it never answered. */
  z.object({
    t: isoTime,
    type: z.literal('http'),
    method: text(10),
    path: text(300),
    status: z.number().int().nullable(),
    ms: z.number().nonnegative(),
    code: text(80).optional(),
  }),
  z.object({
    t: isoTime,
    type: z.literal('error'),
    source: z.enum(['window', 'promise', 'react']),
    message: text(1_000),
    stack: text(4_000).optional(),
    componentStack: text(4_000).optional(),
    route: text(200),
  }),
  /** The telemetry WebSocket's state on this client. */
  z.object({ t: isoTime, type: z.literal('ws'), state: text(30) }),
  /** Sent once per client when a recording starts: what the device and the web app are. */
  z.object({
    t: isoTime,
    type: z.literal('context'),
    userAgent: text(400),
    viewport: text(40),
    webCommit: text(80),
    settings: z.record(z.string().max(60), z.union([z.string().max(80), z.number(), z.boolean()])),
  }),
]);
export type ClientEvent = z.infer<typeof clientEventSchema>;

/**
 * `POST /api/v1/diagnostics/recording/events`. `sentAt` is the client's clock when it sent the
 * batch: the server shifts the events' times by its own clock's difference, so taps line up with
 * the server's commands and logs even when the tablet's clock is off.
 */
export const clientEventsRequestSchema = z.object({
  sentAt: isoTime,
  events: z.array(clientEventSchema).min(1).max(200),
});
export type ClientEventsRequest = z.infer<typeof clientEventsRequestSchema>;

/** `POST /api/v1/diagnostics/recording/notes`: the pilot marks a moment. */
export const recordingNoteRequestSchema = z.object({ text: z.string().trim().min(1).max(500) });
export type RecordingNoteRequest = z.infer<typeof recordingNoteRequestSchema>;

/**
 * `GET /api/v1/diagnostics/recording`. `stopped` = it stopped on its own (time or size limit)
 * and waits for a report or to be discarded.
 */
export const recordingStatusSchema = z.object({
  state: z.enum(['idle', 'recording', 'stopped']),
  id: z.string().nullable(),
  startedAt: z.string().nullable(),
  elapsedSeconds: z.number().nonnegative(),
  sizeBytes: z.number().nonnegative(),
  startedBy: z.string().nullable(),
  stoppedReason: z.enum(['duration', 'size']).nullable(),
  maxSeconds: z.number().positive(),
});
export type RecordingStatusDto = z.infer<typeof recordingStatusSchema>;

/** `POST /api/v1/diagnostics/reports`. */
export const createReportRequestSchema = z.object({
  description: z.string().trim().min(1).max(4_000),
  expected: z.string().trim().max(2_000).optional(),
  /** The reporting device, for a report made without a recording. */
  context: clientEventSchema.optional(),
  /** The reporting device's recent errors, kept even when nothing was recording. */
  recentErrors: z.array(clientEventSchema).max(50).optional(),
});
export type CreateReportRequest = z.infer<typeof createReportRequestSchema>;

/** The few figures that go in the issue: what failed, at a glance. */
export const reportDigestSchema = z.object({
  durationSeconds: z.number().nonnegative(),
  aircraft: z.string().nullable(),
  simulator: z.string(),
  commands: z.object({
    total: z.number().int(),
    failed: z.number().int(),
    rejected: z.number().int(),
  }),
  /** Up to five commands that did not confirm, e.g. `fcu.toggle (button=AP1) failed NO_READBACK`. */
  failedCommands: z.array(z.string()),
  http: z.object({ errors: z.number().int(), serverErrors: z.number().int() }),
  serverLog: z.object({ warnings: z.number().int(), errors: z.number().int() }),
  /** Up to five distinct server warnings or errors. */
  serverMessages: z.array(z.string()),
  client: z.object({
    taps: z.number().int(),
    errors: z.number().int(),
    failedRequests: z.number().int(),
  }),
  /** Up to five distinct client errors. */
  clientErrors: z.array(z.string()),
  notes: z.number().int(),
  /** Gaps of 5 s or more in the aircraft position while the simulator was connected. */
  telemetryGaps: z.number().int(),
});
export type ReportDigestDto = z.infer<typeof reportDigestSchema>;

export const reportSchema = z.object({
  id: z.string(),
  kind: z.enum(['recording', 'snapshot']),
  createdAt: z.string(),
  description: z.string(),
  expected: z.string().nullable(),
  reportedBy: z.string().nullable(),
  apiVersion: z.string(),
  apiCommit: z.string(),
  sizeBytes: z.number().nonnegative(),
  digest: reportDigestSchema,
});
export type ReportDto = z.infer<typeof reportSchema>;

/** `GET /api/v1/diagnostics/reports`: newest first. */
export const reportListSchema = z.object({ reports: z.array(reportSchema) });
export type ReportListDto = z.infer<typeof reportListSchema>;
