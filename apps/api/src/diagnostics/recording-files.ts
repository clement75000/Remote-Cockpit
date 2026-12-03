import { createWriteStream, type WriteStream } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/**
 * The files of one recording, as `scripts/flight-recorder/record.mjs` writes them; `ui.jsonl`
 * and `report.json` are the in-app recorder's own.
 */
export const RECORDING_FILES = {
  serverLog: 'api.log',
  telemetry: 'ws.jsonl',
  commands: 'commands.jsonl',
  notes: 'notes.jsonl',
  client: 'ui.jsonl',
  session: 'session.json',
  report: 'report.json',
} as const;

export type StreamedFile = 'serverLog' | 'telemetry' | 'commands' | 'notes' | 'client';
const STREAMED: readonly StreamedFile[] = ['serverLog', 'telemetry', 'commands', 'notes', 'client'];

/** Appends lines to the streamed files of one recording folder and counts what it wrote. */
export class RecordingFiles {
  private readonly streams: ReadonlyMap<StreamedFile, WriteStream>;
  private bytes = 0;
  private closed = false;

  private constructor(
    readonly dir: string,
    streams: ReadonlyMap<StreamedFile, WriteStream>,
  ) {
    this.streams = streams;
  }

  static async create(dir: string, onError: (error: unknown) => void): Promise<RecordingFiles> {
    await mkdir(dir, { recursive: true });
    const streams = new Map<StreamedFile, WriteStream>();
    for (const file of STREAMED) {
      const stream = createWriteStream(join(dir, RECORDING_FILES[file]), { flags: 'a' });
      stream.on('error', onError);
      streams.set(file, stream);
    }
    return new RecordingFiles(dir, streams);
  }

  get sizeBytes(): number {
    return this.bytes;
  }

  append(file: StreamedFile, line: string): void {
    if (this.closed) return;
    const text = line.endsWith('\n') ? line : `${line}\n`;
    this.bytes += Buffer.byteLength(text);
    this.streams.get(file)?.write(text);
  }

  appendJson(file: StreamedFile, record: unknown): void {
    this.append(file, JSON.stringify(record));
  }

  /** Flushes and closes every stream; later appends are ignored. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    await Promise.all(
      [...this.streams.values()].map(
        (stream) =>
          new Promise<void>((resolve) => {
            stream.end(() => {
              resolve();
            });
          }),
      ),
    );
  }

  async writeJson(name: string, value: unknown): Promise<void> {
    await writeFile(join(this.dir, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  }
}

/** The lines of a JSONL file, parsed; missing files and broken lines are skipped. */
export async function readJsonl(path: string): Promise<unknown[]> {
  const text = await readFile(path, 'utf8').catch(() => '');
  return text.split(/\r?\n/).flatMap((line) => {
    if (line.trim() === '') return [];
    try {
      const parsed: unknown = JSON.parse(line);
      return [parsed];
    } catch {
      return [];
    }
  });
}

/** `api.log` lines are `<iso> <pino json>`: the JSON objects, without the time prefix. */
export async function readServerLog(path: string): Promise<unknown[]> {
  const text = await readFile(path, 'utf8').catch(() => '');
  return text.split(/\r?\n/).flatMap((line) => {
    const json = line.slice(line.indexOf(' ') + 1);
    if (!json.startsWith('{')) return [];
    try {
      const parsed: unknown = JSON.parse(json);
      return [parsed];
    } catch {
      return [];
    }
  });
}
