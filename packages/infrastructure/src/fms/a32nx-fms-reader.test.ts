import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { A32nxFmsReader } from './a32nx-fms-reader';
import { A32NX_FMS_PROBE_SCRIPT, A32NX_FMS_SCRIPT } from './a32nx-fms-script';
import type { DebuggerPage } from './coherent-debugger';

const RECORDED = readFileSync(new URL('./fixtures/a32nx-eddm-lfpg.json', import.meta.url), 'utf8');
const MCDU: DebuggerPage = { id: '7', title: 'A32NX_MCDU' };

/** A fake Coherent GT debugger: counts page lookups and the scripts evaluated. */
function setup(fullReadEveryMs = 30_000) {
  const state = { key: 'v|1|3', pages: [MCDU] as DebuggerPage[], failPage: null as string | null };
  const calls = { listPages: 0, probe: 0, full: 0 };
  let now = 0;
  const reader = new A32nxFmsReader({
    debuggerUrl: 'http://127.0.0.1:19999',
    now: () => now,
    fullReadEveryMs,
    debuggerClient: {
      listPages: () => {
        calls.listPages += 1;
        return Promise.resolve(state.pages);
      },
      evaluate: (page, script) => {
        if (page.id === state.failPage) return Promise.reject(new Error('closed'));
        if (script === A32NX_FMS_PROBE_SCRIPT) {
          calls.probe += 1;
          return Promise.resolve(state.key);
        }
        if (script === A32NX_FMS_SCRIPT) {
          calls.full += 1;
          return Promise.resolve(RECORDED);
        }
        return Promise.reject(new Error('unexpected script'));
      },
    },
  });
  return {
    reader,
    state,
    calls,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('A32nxFmsReader', () => {
  it('serialises the full plan only when the probe key changes', async () => {
    const { reader, state, calls, advance } = setup();
    const first = await reader.read();
    expect(first.status).toBe('connected');
    advance(2_000);
    expect(await reader.read()).toBe(first); // unchanged: the last read is reused
    expect(calls).toEqual({ listPages: 1, probe: 2, full: 1 });

    state.key = 'v|2|3'; // the pilot edited the plan
    advance(2_000);
    await reader.read();
    expect(calls.full).toBe(2);
  });

  it('reads the full plan again after a while even without a change', async () => {
    const { reader, calls, advance } = setup(10_000);
    await reader.read();
    advance(10_000);
    await reader.read();
    expect(calls.full).toBe(2);
  });

  it('always reads the full plan when the build has no plan version', async () => {
    const { reader, state, calls } = setup();
    state.key = 'unversioned';
    await reader.read();
    await reader.read();
    expect(calls.full).toBe(2);
  });

  it('reports an empty FMS from the probe alone', async () => {
    const { reader, state, calls } = setup();
    state.key = 'no-plan';
    expect((await reader.read()).status).toBe('empty');
    expect(calls.full).toBe(0);
  });

  it('looks the MCDU page up again when the remembered one stops answering', async () => {
    const { reader, state, calls } = setup();
    await reader.read();
    state.failPage = '7';
    state.pages = [{ id: '9', title: 'A32NX_MCDU' }]; // aircraft reloaded
    expect((await reader.read()).status).toBe('connected');
    expect(calls.listPages).toBe(2);
  });

  it('reports a missing MCDU', async () => {
    const { reader, state } = setup();
    state.pages = [];
    expect((await reader.read()).status).toBe('noAircraft');
  });
});
