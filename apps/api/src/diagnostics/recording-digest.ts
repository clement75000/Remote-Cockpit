import { z } from 'zod';
import type { ReportDigestDto } from '@remote-cockpit/shared';

/**
 * The digest of a recording: the few figures that go in the GitHub issue so the problem is
 * visible before the zip is opened. The full analysis stays in
 * `scripts/flight-recorder/analyze.mjs`; this is the cheap part of it, read from the same files.
 */
export interface RecordingContents {
  readonly startedAt: number;
  readonly endedAt: number;
  /** `ws.jsonl` lines. */
  readonly telemetry: readonly unknown[];
  /** `commands.jsonl` lines. */
  readonly commands: readonly unknown[];
  /** `api.log` pino objects (the time prefix removed). */
  readonly serverLog: readonly unknown[];
  /** `ui.jsonl` lines. */
  readonly clientEvents: readonly unknown[];
  readonly notes: number;
}

const MAX_LISTED = 5;
const GAP_MS = 5_000;

const telemetryLine = z.object({
  t: z.string(),
  channel: z.string(),
  payload: z.unknown(),
});
const identity = z.object({ title: z.string() });
const connection = z.object({
  provider: z.string(),
  connection: z.string(),
  simulatorVersion: z.string().nullable(),
});
const commandLine = z.object({
  id: z.string(),
  status: z.string(),
  command: z.record(z.string(), z.unknown()),
  outcome: z.object({ code: z.string(), detail: z.string() }).nullable().optional(),
});
const logLine = z.object({
  level: z.number(),
  msg: z.string().optional(),
  err: z.object({ message: z.string() }).optional(),
  res: z.object({ statusCode: z.number() }).optional(),
});
const clientLine = z.object({
  type: z.string(),
  message: z.string().optional(),
  status: z.number().nullable().optional(),
});

function parseAll<T>(schema: z.ZodType<T>, lines: readonly unknown[]): T[] {
  return lines.flatMap((line) => {
    const parsed = schema.safeParse(line);
    return parsed.success ? [parsed.data] : [];
  });
}

/** `fcu.toggle (button=AP1)`, as `analyze.mjs` writes it. */
export function describeCommand(command: Readonly<Record<string, unknown>>): string {
  const { type, ...args } = command;
  const values = Object.entries(args).map(([key, value]) => `${key}=${JSON.stringify(value)}`);
  return `${String(type)}${values.length > 0 ? ` (${values.join(', ')})` : ''}`;
}

function distinct(values: readonly string[]): string[] {
  return [...new Set(values)].slice(0, MAX_LISTED);
}

function telemetryFacts(contents: RecordingContents): {
  aircraft: string | null;
  simulator: string;
  gaps: number;
} {
  const lines = parseAll(telemetryLine, contents.telemetry);
  let aircraft: string | null = null;
  let simulator = 'unknown';
  let gaps = 0;
  let lastPosition: number | null = null;
  for (const line of lines) {
    const at = Date.parse(line.t);
    if (line.channel === 'aircraft.identity') {
      const parsed = identity.safeParse(line.payload);
      if (parsed.success) aircraft = parsed.data.title;
    } else if (line.channel === 'simulator.connection') {
      const parsed = connection.safeParse(line.payload);
      if (parsed.success) {
        const { provider, simulatorVersion } = parsed.data;
        simulator = `${provider} ${parsed.data.connection}${simulatorVersion ? ` (${simulatorVersion})` : ''}`;
        if (parsed.data.connection !== 'connected') lastPosition = null;
      }
    } else if (line.channel === 'aircraft.position') {
      if (line.payload === null) {
        lastPosition = null;
        continue;
      }
      if (lastPosition !== null && at - lastPosition >= GAP_MS) gaps += 1;
      lastPosition = at;
    }
  }
  return { aircraft, simulator, gaps };
}

export function digestRecording(contents: RecordingContents): ReportDigestDto {
  // The last status of each command: `commands.jsonl` has one line per transition.
  const finalStatus = new Map<string, z.infer<typeof commandLine>>();
  for (const line of parseAll(commandLine, contents.commands)) finalStatus.set(line.id, line);
  const commands = [...finalStatus.values()];
  const unconfirmed = commands.filter((c) => c.status === 'failed' || c.status === 'rejected');

  const logs = parseAll(logLine, contents.serverLog);
  const responses = logs.flatMap((l) => (l.res ? [l.res.statusCode] : []));
  const problems = logs.filter((l) => l.level >= 40);

  const client = parseAll(clientLine, contents.clientEvents);
  const clientErrors = client.filter((e) => e.type === 'error');
  const facts = telemetryFacts(contents);

  return {
    durationSeconds: Math.max(0, Math.round((contents.endedAt - contents.startedAt) / 1000)),
    aircraft: facts.aircraft,
    simulator: facts.simulator,
    commands: {
      total: commands.length,
      failed: commands.filter((c) => c.status === 'failed').length,
      rejected: commands.filter((c) => c.status === 'rejected').length,
    },
    failedCommands: unconfirmed
      .slice(-MAX_LISTED)
      .map(
        (c) => `${describeCommand(c.command)} ${c.status}${c.outcome ? ` ${c.outcome.code}` : ''}`,
      ),
    http: {
      errors: responses.filter((status) => status >= 400).length,
      serverErrors: responses.filter((status) => status >= 500).length,
    },
    serverLog: {
      warnings: problems.filter((l) => l.level === 40).length,
      errors: problems.filter((l) => l.level >= 50).length,
    },
    serverMessages: distinct(
      problems.map((l) => `${l.msg ?? '(no message)'}${l.err ? ` — ${l.err.message}` : ''}`),
    ),
    client: {
      taps: client.filter((e) => e.type === 'click').length,
      errors: clientErrors.length,
      failedRequests: client.filter(
        (e) => e.type === 'http' && (e.status === null || (e.status ?? 0) >= 400),
      ).length,
    },
    clientErrors: distinct(clientErrors.map((e) => e.message ?? '(no message)')),
    notes: contents.notes,
    telemetryGaps: facts.gaps,
  };
}
