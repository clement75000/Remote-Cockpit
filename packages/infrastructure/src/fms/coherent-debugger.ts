/**
 * Minimal client for the Coherent GT debugger that MSFS (2020 and 2024) exposes when Developer
 * Mode is on (Options > General > Developers): `GET /pagelist.json` lists the UI and avionics
 * pages, and `ws://…/devtools/page/<id>` speaks the WebKit inspector protocol. Used read-only:
 * one `Runtime.evaluate` per connection, closed straight away so the simulator's own developer
 * tools stay free to attach.
 */
export interface DebuggerPage {
  readonly id: string;
  readonly title: string;
}

export const DEVELOPER_MODE_HINT =
  'Turn on Developer Mode in MSFS (Options > General > Developers): the avionics debugger listens on port 19999 only then.';

export class CoherentDebugger {
  private readonly base: URL;

  constructor(
    baseUrl: string,
    private readonly timeoutMs = 3_000,
  ) {
    this.base = new URL(baseUrl);
  }

  async listPages(): Promise<DebuggerPage[]> {
    const response = await fetch(new URL('/pagelist.json', this.base), {
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (!response.ok) throw new Error(`HTTP ${String(response.status)}`);
    const body: unknown = await response.json();
    if (!Array.isArray(body)) return [];
    return body.flatMap((page: unknown) => {
      if (typeof page !== 'object' || page === null) return [];
      const { id, title } = page as { id?: unknown; title?: unknown };
      if (typeof id !== 'string' && typeof id !== 'number') return [];
      return [{ id: String(id), title: typeof title === 'string' ? title : '' }];
    });
  }

  /** Evaluates `expression` in a page and returns its value (`returnByValue`). */
  evaluate(page: DebuggerPage, expression: string): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const socket = new WebSocket(`ws://${this.base.host}/devtools/page/${page.id}`);
      let settled = false;
      const finish = (outcome: () => void) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        socket.onmessage = null;
        socket.onerror = null;
        try {
          socket.close();
        } catch {
          // already closing
        }
        outcome();
      };
      const timer = setTimeout(() => {
        finish(() => {
          reject(new Error('avionics debugger timeout'));
        });
      }, this.timeoutMs * 2);
      socket.onopen = () => {
        socket.send(
          JSON.stringify({
            id: 1,
            method: 'Runtime.evaluate',
            params: { expression, returnByValue: true },
          }),
        );
      };
      socket.onmessage = (event: MessageEvent) => {
        let message: {
          id?: number;
          error?: { message?: string };
          result?: { result?: { value?: unknown; description?: string }; wasThrown?: boolean };
        };
        try {
          message = JSON.parse(String(event.data)) as typeof message;
        } catch {
          return;
        }
        if (message.id !== 1) return;
        finish(() => {
          if (message.error) reject(new Error(message.error.message ?? 'evaluation failed'));
          else if (message.result?.wasThrown)
            reject(new Error(message.result.result?.description ?? 'script threw in the page'));
          else resolve(message.result?.result?.value);
        });
      };
      socket.onerror = () => {
        finish(() => {
          reject(new Error('avionics debugger connection failed'));
        });
      };
    });
  }
}
