import { readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { Cancel, Clock, Scheduler } from '@remote-cockpit/application';
import {
  reportSchema,
  type Channel,
  type ClientEvent,
  type CreateReportRequest,
  type RecordingStatusDto,
  type ReportDto,
  type ServerMessage,
} from '@remote-cockpit/shared';
import { describeCommand, digestRecording } from './recording-digest';
import { RECORDING_FILES, RecordingFiles, readJsonl, readServerLog } from './recording-files';
import { redactLogLine, redactValue } from './redact';
import { createZip } from './zip';

/** How often each channel is recorded at most; as `record.mjs` samples them. */
export const RECORDING_INTERVAL_MS: Readonly<Partial<Record<Channel, number>>> = {
  'aircraft.position': 1_000,
  traffic: 10_000,
  'flightPlan.progress': 5_000,
  'vnav.status': 1_000,
  'aircraft.autoflight': 250,
  'aircraft.systems': 500,
  'aircraft.load': 5_000,
};
/** Recorded at each delivery; the other channels only when their payload changes. */
const SAMPLED: ReadonlySet<Channel> = new Set([
  'aircraft.position',
  'traffic',
  'flightPlan.progress',
]);

export interface RecorderLimits {
  /** A recording stops on its own after this long, then waits for a report. */
  readonly maxDurationMs: number;
  /** …or once its files reach this size. */
  readonly maxBytes: number;
  /** Reports kept on disk; older ones are deleted. */
  readonly keepReports: number;
}

export const DEFAULT_RECORDER_LIMITS: RecorderLimits = {
  maxDurationMs: 2 * 60 * 60_000,
  maxBytes: 50 * 1024 * 1024,
  keepReports: 10,
};

export interface DiagnosticsRecorderDeps {
  /** `RC_DATA_DIR/recordings`, shared with `pnpm record`. */
  readonly recordingsDir: string;
  readonly clock: Clock;
  readonly scheduler: Scheduler;
  /** Listens to every telemetry channel (`TelemetryHub.observe`); returns how to stop. */
  readonly observe: (
    send: (message: ServerMessage) => void,
    minIntervalMs: Readonly<Partial<Record<Channel, number>>>,
  ) => () => void;
  /** Copies every server log line to `sink` until the returned function is called. */
  readonly tapServerLog: (sink: (line: string) => void) => () => void;
  /** Sets the server's log level; returns the previous one. */
  readonly setLogLevel: (level: string) => string;
  readonly health: () => unknown;
  readonly build: { readonly version: string; readonly commit: string };
  readonly os: string;
  readonly onError: (error: unknown, what: string) => void;
  readonly limits?: RecorderLimits;
}

interface Recording {
  readonly id: string;
  readonly kind: 'recording' | 'snapshot';
  readonly startedAt: number;
  readonly startedBy: string;
  readonly files: RecordingFiles;
  readonly healthAtStart: unknown;
  readonly devices: Set<string>;
  /** Latest payload per channel, for the context of a note. */
  readonly latest: Map<Channel, unknown>;
  /** Latest recorded payload per channel, without `sampledAt`: unchanged ones are skipped. */
  readonly recordedKey: Map<Channel, string>;
  /** Command id → last status written to `commands.jsonl`. */
  readonly commandStatus: Map<string, string>;
  state: 'recording' | 'stopped';
  stoppedReason: 'duration' | 'size' | null;
  endedAt: number | null;
  readonly stops: (() => void)[];
}

export class RecordingNotActiveError extends Error {
  constructor() {
    super('No recording is running');
    this.name = 'RecordingNotActiveError';
  }
}

export class ReportNotFoundError extends Error {
  constructor() {
    super('No such report');
    this.name = 'ReportNotFoundError';
  }
}

const REPORT_ID = /^\d{4}-\d{2}-\d{2}T\d{2}-\d{2}-\d{2}(?:-\d+)?$/;

function stripSampledAt(payload: unknown): unknown {
  if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return payload;
  return Object.fromEntries(Object.entries(payload).filter(([key]) => key !== 'sampledAt'));
}

function commandsOf(payload: unknown): Record<string, unknown>[] {
  if (payload === null || typeof payload !== 'object' || !('recent' in payload)) return [];
  const { recent } = payload;
  return Array.isArray(recent)
    ? recent.filter(
        (item): item is Record<string, unknown> => item !== null && typeof item === 'object',
      )
    : [];
}

/**
 * The in-app problem recorder (ADR-0023). One recording at a time, for every device: the server's
 * log, every telemetry channel and each command's lifecycle, plus what each client reports it saw
 * (taps, page changes, HTTP calls, errors) and the pilot's notes. A report closes it, writes the
 * digest and zips the folder for a GitHub issue. Without a recording, a report is a snapshot: the
 * current state of every channel and the reporting device's recent errors.
 */
export class DiagnosticsRecorder {
  private current: Recording | null = null;
  private cancelLimit: Cancel | null = null;
  private restoreLogLevel: string | null = null;
  /** Start, stop and report run one at a time. */
  private queue: Promise<unknown> = Promise.resolve();
  private readonly limits: RecorderLimits;

  constructor(private readonly deps: DiagnosticsRecorderDeps) {
    this.limits = deps.limits ?? DEFAULT_RECORDER_LIMITS;
  }

  status(): RecordingStatusDto {
    const rec = this.current;
    const now = this.deps.clock.now();
    return {
      state: rec ? rec.state : 'idle',
      id: rec?.id ?? null,
      startedAt: rec ? new Date(rec.startedAt).toISOString() : null,
      elapsedSeconds: rec ? Math.round(((rec.endedAt ?? now) - rec.startedAt) / 1000) : 0,
      sizeBytes: rec?.files.sizeBytes ?? 0,
      startedBy: rec?.startedBy ?? null,
      stoppedReason: rec?.stoppedReason ?? null,
      maxSeconds: Math.round(this.limits.maxDurationMs / 1000),
    };
  }

  /** Starts recording; if one is already running (or waiting for its report), keeps it. */
  start(deviceName: string): Promise<RecordingStatusDto> {
    return this.serial(async () => {
      if (!this.current) {
        this.current = await this.open(deviceName, 'recording');
        this.cancelLimit = this.deps.scheduler.setTimeout(() => {
          this.halt('duration');
        }, this.limits.maxDurationMs);
      }
      return this.status();
    });
  }

  /** Stops the current recording and deletes it. */
  discard(): Promise<void> {
    return this.serial(async () => {
      const rec = this.current;
      if (!rec) return;
      this.halt(null);
      this.current = null;
      await rec.files.close();
      await rm(rec.files.dir, { recursive: true, force: true });
    });
  }

  /** Adds what a client saw. `sentAt` is the client's clock when it sent them. */
  appendClientEvents(deviceName: string, sentAt: string, events: readonly ClientEvent[]): void {
    const rec = this.current;
    if (rec?.state !== 'recording') throw new RecordingNotActiveError();
    this.writeClientEvents(rec, deviceName, sentAt, events);
  }

  addNote(deviceName: string, text: string): void {
    const rec = this.current;
    if (rec?.state !== 'recording') throw new RecordingNotActiveError();
    const autoflight = rec.latest.get('aircraft.autoflight') ?? null;
    const position = rec.latest.get('aircraft.position') ?? null;
    const recentCommands = commandsOf(rec.latest.get('commands'))
      .slice(-3)
      .map((c) => ({
        command:
          c.command !== null && typeof c.command === 'object'
            ? describeCommand(Object.fromEntries(Object.entries(c.command)))
            : String(c.command),
        status: c.status,
        outcome: c.outcome ?? null,
      }));
    rec.files.appendJson('notes', {
      t: this.iso(),
      text,
      device: deviceName,
      context: { position, autoflight, recentCommands },
    });
  }

  /**
   * Closes the current recording (or takes a snapshot when there is none) into a report: the
   * pilot's words, `session.json`, the digest, and a zip next to the folder.
   */
  createReport(deviceName: string, request: CreateReportRequest): Promise<ReportDto> {
    return this.serial(async () => {
      const rec = this.current ?? (await this.open(deviceName, 'snapshot'));
      this.current = rec;
      const extras = [
        ...(request.recentErrors ?? []),
        ...(request.context ? [request.context] : []),
      ];
      // The reporter's own recent errors, when they happened before the recording or without one.
      if (extras.length > 0) this.writeClientEvents(rec, deviceName, null, extras);
      this.halt(null);
      this.current = null;
      await rec.files.close();
      const report = await this.finish(rec, deviceName, request);
      await this.prune();
      return report;
    });
  }

  /** Reports on disk, newest first. */
  async reports(): Promise<ReportDto[]> {
    const entries = await readdir(this.deps.recordingsDir, { withFileTypes: true }).catch(() => []);
    const reports = await Promise.all(
      entries
        .filter((entry) => entry.isDirectory() && REPORT_ID.test(entry.name))
        .map(async (entry) => {
          const path = join(this.deps.recordingsDir, entry.name, RECORDING_FILES.report);
          const text = await readFile(path, 'utf8').catch(() => null);
          if (text === null) return null;
          try {
            const parsed = reportSchema.safeParse(JSON.parse(text));
            return parsed.success ? parsed.data : null;
          } catch {
            return null;
          }
        }),
    );
    return reports
      .filter((report): report is ReportDto => report !== null)
      .sort((a, b) => b.id.localeCompare(a.id));
  }

  /** The zip of a report. */
  async reportArchive(id: string): Promise<Buffer> {
    if (!REPORT_ID.test(id)) throw new ReportNotFoundError();
    try {
      return await readFile(join(this.deps.recordingsDir, `${id}.zip`));
    } catch {
      throw new ReportNotFoundError();
    }
  }

  /** Stops whatever is recording without a report (the server is shutting down). */
  async dispose(): Promise<void> {
    const rec = this.current;
    if (!rec) return;
    this.halt(null);
    await rec.files.close();
    await rec.files.writeJson(RECORDING_FILES.session, this.session(rec));
  }

  // ------------------------------------------------------------------------------------ internals

  private serial<T>(task: () => Promise<T>): Promise<T> {
    const run = this.queue.then(task, task);
    this.queue = run.catch(() => undefined);
    return run;
  }

  private iso(): string {
    return new Date(this.deps.clock.now()).toISOString();
  }

  private async newId(): Promise<string> {
    const base = new Date(this.deps.clock.now()).toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const taken = new Set(await readdir(this.deps.recordingsDir).catch(() => []));
    let id = base;
    for (let n = 2; taken.has(id) || taken.has(`${id}.zip`); n += 1) id = `${base}-${String(n)}`;
    return id;
  }

  private async open(deviceName: string, kind: Recording['kind']): Promise<Recording> {
    const id = await this.newId();
    const files = await RecordingFiles.create(join(this.deps.recordingsDir, id), (error) => {
      this.deps.onError(error, 'recording file');
    });
    const rec: Recording = {
      id,
      kind,
      startedAt: this.deps.clock.now(),
      startedBy: deviceName,
      files,
      healthAtStart: this.deps.health(),
      devices: new Set([deviceName]),
      latest: new Map(),
      recordedKey: new Map(),
      commandStatus: new Map(),
      state: 'recording',
      stoppedReason: null,
      endedAt: null,
      stops: [],
    };
    rec.stops.push(
      this.deps.tapServerLog((line) => {
        rec.files.append('serverLog', `${this.iso()} ${redactLogLine(line.trimEnd())}`);
        this.checkSize(rec);
      }),
    );
    if (kind === 'recording') this.restoreLogLevel = this.deps.setLogLevel('debug');
    // Last: subscribing writes every channel's snapshot at once.
    rec.stops.push(
      this.deps.observe((message) => {
        this.onTelemetry(rec, message);
      }, RECORDING_INTERVAL_MS),
    );
    return rec;
  }

  private onTelemetry(rec: Recording, message: ServerMessage): void {
    if (message.kind !== 'snapshot' && message.kind !== 'event') return;
    const { channel, payload } = message;
    rec.latest.set(channel, payload);
    const key = JSON.stringify(stripSampledAt(payload));
    if (
      message.kind === 'snapshot' ||
      SAMPLED.has(channel) ||
      rec.recordedKey.get(channel) !== key
    ) {
      rec.recordedKey.set(channel, key);
      rec.files.appendJson('telemetry', {
        t: this.iso(),
        kind: message.kind,
        channel,
        seq: message.kind === 'event' ? message.seq : undefined,
        payload: redactValue(payload),
      });
    }
    if (channel === 'commands') {
      for (const execution of commandsOf(payload)) {
        const id = String(execution.id);
        const status = String(execution.status);
        if (rec.commandStatus.get(id) === status) continue;
        rec.commandStatus.set(id, status);
        rec.files.appendJson('commands', { t: this.iso(), ...execution });
      }
    }
    this.checkSize(rec);
  }

  private writeClientEvents(
    rec: Recording,
    deviceName: string,
    sentAt: string | null,
    events: readonly ClientEvent[],
  ): void {
    rec.devices.add(deviceName);
    const sent = sentAt === null ? Number.NaN : Date.parse(sentAt);
    const skewMs = Number.isFinite(sent) ? this.deps.clock.now() - sent : 0;
    for (const event of events) {
      const clientT = Date.parse(event.t);
      const t = Number.isFinite(clientT) ? new Date(clientT + skewMs).toISOString() : this.iso();
      rec.files.appendJson(
        'client',
        redactValue({ ...event, t, clientT: event.t, device: deviceName }),
      );
    }
    this.checkSize(rec);
  }

  private checkSize(rec: Recording): void {
    if (rec.state === 'recording' && rec.files.sizeBytes >= this.limits.maxBytes) {
      this.halt('size');
    }
  }

  /** Stops listening; the files stay open until the report (or discard) closes them. */
  private halt(reason: Recording['stoppedReason']): void {
    const rec = this.current;
    if (rec?.state !== 'recording') return;
    rec.state = 'stopped';
    rec.stoppedReason = reason;
    rec.endedAt = this.deps.clock.now();
    for (const stop of rec.stops.splice(0)) stop();
    this.cancelLimit?.();
    this.cancelLimit = null;
    if (this.restoreLogLevel !== null) {
      this.deps.setLogLevel(this.restoreLogLevel);
      this.restoreLogLevel = null;
    }
    if (reason !== null) {
      this.deps.onError(new Error(`recording stopped: ${reason} limit reached`), 'recording');
    }
  }

  private session(rec: Recording): Record<string, unknown> {
    const { commit, version } = this.deps.build;
    return {
      mode: 'in-app',
      kind: rec.kind,
      startedAt: new Date(rec.startedAt).toISOString(),
      endedAt: new Date(rec.endedAt ?? this.deps.clock.now()).toISOString(),
      recorder: 'in-app',
      gitCommit: commit.replace(/-dirty$/, ''),
      gitBranch: null,
      gitDirty: commit.endsWith('-dirty'),
      apiVersion: version,
      os: this.deps.os,
      apiUrl: 'in-app',
      startedBy: rec.startedBy,
      devices: [...rec.devices],
      stoppedReason: rec.stoppedReason,
      healthAtStart: rec.healthAtStart,
      healthAtEnd: this.deps.health(),
    };
  }

  private async finish(
    rec: Recording,
    deviceName: string,
    request: CreateReportRequest,
  ): Promise<ReportDto> {
    const dir = rec.files.dir;
    await rec.files.writeJson(RECORDING_FILES.session, this.session(rec));
    const digest = digestRecording({
      startedAt: rec.startedAt,
      endedAt: rec.endedAt ?? this.deps.clock.now(),
      telemetry: await readJsonl(join(dir, RECORDING_FILES.telemetry)),
      commands: await readJsonl(join(dir, RECORDING_FILES.commands)),
      serverLog: await readServerLog(join(dir, RECORDING_FILES.serverLog)),
      clientEvents: await readJsonl(join(dir, RECORDING_FILES.client)),
      notes: (await readJsonl(join(dir, RECORDING_FILES.notes))).length,
    });
    const draft: ReportDto = {
      id: rec.id,
      kind: rec.kind,
      createdAt: this.iso(),
      description: request.description,
      expected: request.expected ?? null,
      reportedBy: deviceName,
      apiVersion: this.deps.build.version,
      apiCommit: this.deps.build.commit,
      sizeBytes: 0,
      digest,
    };
    await rec.files.writeJson(RECORDING_FILES.report, draft);
    const names = await readdir(dir);
    const modifiedAt = new Date(this.deps.clock.now());
    const zip = createZip(
      await Promise.all(
        names.sort().map(async (name) => ({
          name: `${rec.id}/${name}`,
          data: await readFile(join(dir, name)),
          modifiedAt,
        })),
      ),
    );
    await writeFile(join(this.deps.recordingsDir, `${rec.id}.zip`), zip);
    const report: ReportDto = { ...draft, sizeBytes: zip.length };
    await rec.files.writeJson(RECORDING_FILES.report, report);
    return report;
  }

  /** Keeps the newest reports; recordings made by `pnpm record` (no report.json) are not touched. */
  private async prune(): Promise<void> {
    const reports = await this.reports();
    for (const old of reports.slice(this.limits.keepReports)) {
      await rm(join(this.deps.recordingsDir, old.id), { recursive: true, force: true });
      await rm(join(this.deps.recordingsDir, `${old.id}.zip`), { force: true });
    }
  }
}
