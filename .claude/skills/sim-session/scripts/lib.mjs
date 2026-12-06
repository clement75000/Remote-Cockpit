/* global window, PopStateEvent -- go() navigates inside the page */
// Helpers shared by the sim-session steps. Actions go through the app's visible UI (so a recording
// shows them); telemetry and fallbacks go through the app's own REST API with the device token.
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Sim camera views matched to the cockpit area being worked. INSTR n = instrument index n-1. */
export const CAM = {
  pilot: { view: 'pilot', index: 1 },
  front: { view: 'quickview', index: 0 },
  fcu: { view: 'instrument', index: 1 },
  autobrkGear: { view: 'instrument', index: 2 },
  pedestal: { view: 'instrument', index: 5 },
  flapsBrake: { view: 'instrument', index: 6 },
  overhead: { view: 'instrument', index: 7 },
  drone: 'drone',
  showcase: 'showcase',
  external: 'external',
};

/**
 * Shot lists per phase for the camera director: [camera, seconds]. Outside shots are long (the
 * drone and showcase need time to read), cockpit shots short; inside and outside alternate.
 * Phases where the pilot flies or taxis by hand have NO shot list: the camera is theirs.
 */
export const SCENES = {
  gate: [
    ['drone', 12],
    ['showcase', 10],
    [CAM.front, 7],
    ['external', 10],
    ['drone', 12],
  ],
  cockpitWork: [
    [CAM.pilot, 9],
    [CAM.front, 6],
  ],
  boarding: [
    ['drone', 12],
    ['showcase', 10],
    [CAM.front, 7],
    ['drone', 12],
  ],
  pushback: [
    ['drone', 14],
    ['showcase', 10],
    ['external', 9],
    ['drone', 12],
    [CAM.pilot, 6],
  ],
  engineStart: [
    [CAM.pedestal, 7],
    ['drone', 11],
    [CAM.pilot, 6],
    ['showcase', 9],
  ],
  climb: [
    ['drone', 14],
    ['external', 10],
    [CAM.pilot, 8],
    ['showcase', 12],
    [CAM.front, 7],
    ['drone', 14],
  ],
  cruise: [
    ['drone', 16],
    ['showcase', 14],
    [CAM.pilot, 10],
    ['external', 12],
  ],
};
/** Cockpit area → camera, so each action is shown where it happens. */
export const AREA = {
  overhead: CAM.overhead,
  fcu: CAM.fcu,
  efis: CAM.fcu,
  pedestal: CAM.pedestal,
  engines: CAM.pedestal,
  thrust: CAM.pedestal,
  flaps: CAM.flapsBrake,
  parkingBrake: CAM.flapsBrake,
  autobrake: CAM.autobrkGear,
  gear: CAM.autobrkGear,
  checklist: CAM.pilot,
  outside: 'drone',
};
const MIN_SHOT_S = 4;

export function helpers(ctx) {
  const { page, BASE, log, wait, session, config } = ctx;
  const camerasOn = config.camera !== 'off';

  /** First load of the app in this browser (retried: the profile may still be restoring a page). */
  const ensureApp = async (path = '/') => {
    for (let i = 0; i < 3 && !page.url().startsWith(BASE); i++)
      await page.goto(BASE + path, { waitUntil: 'domcontentloaded' }).catch(async (e) => {
        log(`load retry: ${String(e.message).split('\n')[0]}`);
        await wait(1);
      });
    if (!page.url().startsWith(BASE)) throw new Error(`cannot open ${BASE}`);
  };

  // --- REST API with the paired device token -------------------------------------------------
  const api = async (path, body) => {
    await ensureApp();
    return page.evaluate(
      async ({ path, body }) => {
        const token = JSON.parse(localStorage.getItem('rc.pairing') ?? '{}')?.state?.token;
        const r = await fetch(`/api/v1${path}`, {
          method: body ? 'POST' : 'GET',
          headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
          ...(body ? { body: JSON.stringify(body) } : {}),
        });
        const text = await r.text();
        let json = null;
        try {
          json = JSON.parse(text);
        } catch {
          /* best effort */
        }
        return { status: r.status, json, text: text.slice(0, 200) };
      },
      { path, body },
    );
  };
  /** Sends one aircraft command (same path as the UI). Returns "status body". */
  const send = async (command, guardConfirmed = false) => {
    const r = await api('/commands', { command, ...(guardConfirmed ? { guardConfirmed } : {}) });
    return `${r.status} ${r.text}`;
  };

  /** Aircraft state as numbers: never parse the UI text for this. */
  const tele = async () => {
    const [s, sys, af] = await Promise.all([
      api('/aircraft/state'),
      api('/aircraft/systems'),
      api('/aircraft/autoflight'),
    ]);
    const p = s.json?.position;
    const g = sys.json?.ground;
    const eng = sys.json?.engines;
    const ageMs = s.json ? Date.now() - s.json.sampledAt : Infinity;
    return {
      ok: Boolean(p),
      stale: ageMs > 5000,
      ias: p?.indicatedAirspeed ?? NaN,
      alt: p?.indicatedAltitude ?? NaN,
      msl: p?.altitudeMsl ?? NaN,
      vs: p?.verticalSpeed ?? NaN,
      hdg: p?.heading ?? NaN,
      gs: p?.groundSpeed ?? NaN,
      onGround: p?.onGround ?? true,
      parkingBrake: g?.parkingBrake ?? null,
      tug: g?.tug ?? null,
      apuAvail: sys.json?.apu?.available ?? false,
      enginesRunning: ['engine1', 'engine2'].filter((e) => eng?.[e]?.state === 'running').length,
      ap1: af.json?.ap1 ?? false,
    };
  };
  const until = async (label, predicate, { timeoutS = 600, everyS = 1 } = {}) => {
    const end = Date.now() + timeoutS * 1000;
    while (Date.now() < end) {
      if (stopRequested()) throw new Error('STOP requested');
      const t = await tele();
      if (t.ok && (await predicate(t))) {
        log(`${label}: ok`);
        return t;
      }
      await wait(everyS);
    }
    throw new Error(`timed out waiting for ${label}`);
  };

  // --- UI ----------------------------------------------------------------------------------------
  const dismiss = async () => {
    for (const b of await page.getByRole('button', { name: /^Dismiss/ }).all())
      await b.click({ timeout: 1500 }).catch(() => undefined);
  };
  /**
   * Navigates inside the app (client-side): never reloads, so client state survives (taxi route,
   * W&B OFP, typed entries). Falls back to a full load only when the app is not open yet.
   */
  const go = async (path, settle = 1.5) => {
    if (!page.url().startsWith(BASE)) await ensureApp(path);
    else if (new URL(page.url()).pathname !== path)
      await page.evaluate((p) => {
        window.history.pushState({}, '', p);
        window.dispatchEvent(new PopStateEvent('popstate'));
      }, path);
    // edit.mjs reads "page …" lines as app use: the PiP shows while the app changes screen.
    log(`page ${path}`);
    await wait(settle);
    await dismiss();
  };
  const region = (name) => page.getByRole('region', { name, exact: true });
  /**
   * Clicks a control by accessible name, optionally inside a card (region) or a group
   * ('radio:Name' for radiogroups). Lever switches: use their "X: move up/down" buttons — the
   * position labels sit under invisible hit areas. `fallback`: an API command if the click fails.
   */
  const press = async (
    name,
    { inRegion, inGroup, role = 'button', pause = 1.2, fallback, optional } = {},
  ) => {
    await dismiss();
    let scope = page.locator('main');
    if (inRegion) scope = region(inRegion);
    if (inGroup)
      scope = scope.getByRole(inGroup.startsWith('radio:') ? 'radiogroup' : 'group', {
        name: inGroup.replace(/^radio:/, ''),
        exact: true,
      });
    const target = scope.getByRole(role, { name, exact: true }).first();
    try {
      await target.scrollIntoViewIfNeeded({ timeout: 8000 });
      await target.click({ timeout: fallback || optional ? 6000 : 20_000 });
      log(`pressed ${inGroup ?? inRegion ?? ''} › ${name}`);
    } catch (e) {
      if (fallback) log(`click ${name} blocked, sent through the API: ${await send(fallback)}`);
      else if (optional) log(`skipped ${name}: ${String(e.message).slice(0, 80)}`);
      else throw e;
    }
    await wait(pause);
  };
  /** Opens a checklist and presses CHECK until done (sensed items tick themselves). */
  const checklist = async (id, { maxPresses = 14, pause = 1.4 } = {}) => {
    await go(`/ops/checklists/${id}`, 2);
    const main = page.locator('main');
    for (let i = 0; i < maxPresses; i++) {
      await dismiss();
      const check = main.getByRole('button', { name: /^CHECK / }).first();
      if ((await check.count()) === 0) break;
      const label = (await check.textContent()) ?? '';
      await check
        .click({ timeout: 5000 })
        .catch((e) => log(`CHECK click failed: ${String(e.message).slice(0, 80)}`));
      log(`checklist ${id}: ${label}`);
      await wait(pause);
    }
    await wait(2);
    const complete = await page
      .getByText('Checklist complete')
      .isVisible()
      .catch(() => false);
    const open = [];
    for (const box of await main.getByRole('checkbox').all())
      if (!(await box.isChecked().catch(() => true)))
        open.push(await box.getAttribute('aria-label'));
    const progress = complete ? 'COMPLETE' : `open: ${open.join(' | ')}`;
    log(`checklist ${id} → ${progress}`);
    return progress;
  };

  // --- Camera director ------------------------------------------------------------------------------
  // Rules: cut on action (show the panel being worked, then hold it ≥ MIN_SHOT_S); never cut the
  // same view twice; never cut while the pilot has the camera; outside shots for ground services,
  // pushback and the climb; config.camera 'off' disables everything.
  // The pilot's camera is a LOCK FILE, <session>/PILOT, so it holds across steps: manual(reason)
  // writes it when the pilot takes over (MCDU after 20 and 30, taxi from 60 until AP1); while it
  // exists no step cuts. Only auto() (AP1 on, in 70) or `run-step --pilot-ready` (after the
  // pilot's "ready" for MCDU work — never for taxi) removes it.
  let current = null;
  let lastCut = 0;
  const lockFile = join(session, 'PILOT');
  const pilotHasCamera = () => existsSync(lockFile);
  const key = (spec) => JSON.stringify(spec);
  /** spec: 'drone' | 'cockpit' | 'external' | 'showcase' | 'fixed' | { view, index }. */
  const cam = async (spec) => {
    if (!camerasOn || pilotHasCamera() || key(spec) === current) return;
    const since = (Date.now() - lastCut) / 1000;
    if (since < MIN_SHOT_S) await wait(MIN_SHOT_S - since);
    const command =
      typeof spec === 'string'
        ? { type: 'camera.setMode', mode: spec }
        : { type: 'camera.selectView', view: spec.view, index: spec.index };
    log(`camera ${key(spec)} → ${(await send(command)).slice(0, 3)}`);
    current = key(spec);
    lastCut = Date.now();
  };
  /** Cuts to the cockpit area about to be worked (see AREA). */
  const act = (area) => cam(AREA[area] ?? area);
  const sceneCursor = {};
  /** Plays a phase's shot list (SCENES) for `seconds`, resuming where it left off last time. */
  const scene = async (name, seconds) => {
    const shots = SCENES[name] ?? [];
    const end = Date.now() + seconds * 1000;
    while (Date.now() < end) {
      if (stopRequested()) throw new Error('STOP requested');
      if (!shots.length || pilotHasCamera() || !camerasOn) {
        await wait(Math.max(0, (end - Date.now()) / 1000));
        break;
      }
      const i = (sceneCursor[name] = ((sceneCursor[name] ?? -1) + 1) % shots.length);
      const [spec, dwell] = shots[i];
      await cam(spec);
      await wait(Math.min(dwell, Math.max(0, (end - Date.now()) / 1000)));
    }
  };
  /** The pilot works the MCDU, taxis or flies by hand: no cuts, in any step, until released. */
  const manual = (reason = 'flies by hand') => {
    writeFileSync(
      lockFile,
      `${reason}
`,
    );
    log(`camera: pilot has the camera (${reason})`);
  };
  /** AP1 on: the director has the camera again. */
  const auto = () => {
    rmSync(lockFile, { force: true });
    current = null;
    log('camera: director');
  };
  /** Back-compat: wait `seconds` cycling `shots` every `every` s. Prefer scene(). */
  const hold = async (seconds, shots, every = 12) => {
    const end = Date.now() + seconds * 1000;
    let i = 0;
    while (Date.now() < end) {
      if (stopRequested()) throw new Error('STOP requested');
      if (shots?.length) await cam(shots[i++ % shots.length]);
      await wait(Math.min(every, Math.max(0, (end - Date.now()) / 1000)));
    }
  };

  // --- Control -------------------------------------------------------------------------------------
  const stopRequested = () => existsSync(join(session, 'STOP'));

  return {
    api,
    send,
    tele,
    until,
    go,
    region,
    press,
    checklist,
    cam,
    act,
    scene,
    manual,
    auto,
    hold,
    dismiss,
    stopRequested,
  };
}
