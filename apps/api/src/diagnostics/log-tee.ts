/** Something pino can write to: one call per log line, newline included. */
export interface LogDestination {
  write(line: string): void;
}

/**
 * The server's log destination: every line goes to `out` (stdout; the installer's log file) and,
 * while a problem recording runs, to the recording too.
 */
export class LogTee implements LogDestination {
  private sink: ((line: string) => void) | null = null;

  constructor(private readonly out: LogDestination) {}

  write(line: string): void {
    this.out.write(line);
    this.sink?.(line);
  }

  /** Sends every following line to `sink` as well, until the returned function is called. */
  attach(sink: (line: string) => void): () => void {
    this.sink = sink;
    return () => {
      if (this.sink === sink) this.sink = null;
    };
  }
}
