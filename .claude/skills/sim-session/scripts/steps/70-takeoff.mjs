// BEFORE TAKEOFF flow and checklist at the holding point; the PILOT lines up and releases the
// brakes; the app sets FLX; the PILOT rotates. Then the app: gear up, AP1, CL at thrust reduction,
// flaps 0, ground spoilers disarmed, lights, STD above the transition altitude, the cleared level,
// AFTER TAKEOFF checklist, landing lights off at FL100. Ends above FL110 or on <session>/STOP.
// Camera: the pilot's (locked since 60-after-start: holding point, lineup, takeoff) until AP1 is
// on, then the director's climb scene. The BEFORE TAKEOFF flow below makes no cuts.
import { helpers, SCENES } from '../lib.mjs';

export default async (ctx) => {
  const { page, log, shot, wait, config } = ctx;
  const { go, press, tele, until, checklist, cam, act, manual, auto, stopRequested } = helpers(ctx);
  const field = (await tele()).alt;

  // Taxi phase until AP1: never cut, even if the lock file was lost.
  manual('taxis / lines up / takes off');

  // TAXI checklist, in case 65-taxi never saw the aircraft roll (no-op when already complete).
  log(`taxi: ${await checklist('taxi')}`);

  // BEFORE TAKEOFF flow at the holding point.
  await go('/flight/radio');
  await press('TA/RA', { inGroup: 'radio:TCAS mode', role: 'radio' });
  await press('AUTO', { inGroup: 'radio:Transponder mode', role: 'radio' });
  await go('/overhead/press-lt');
  for (const sw of [
    'Strobe lights',
    'Strobe lights',
    'Landing lights L',
    'Landing lights L',
    'Landing lights R',
    'Landing lights R',
    'Nose light',
  ])
    await press(`${sw}: move up`, { pause: 0.9 });
  // Cabin call (CALLS ALL) before the CABIN … READY item: a tap, so the video shows it.
  await press('Call all cabin crew stations', {
    pause: 1.5,
    fallback: { type: 'calls.press', call: 'all' },
  });
  log('cabin call: ALL');
  log(`before takeoff: ${await checklist('before-takeoff')}`);

  // Lineup: still the pilot's camera.
  await go('/aircraft/controls', 1);
  log('WAITING FOR LINEUP: runway heading, parking brake off, under 5 kt');
  await until(
    'lined up',
    (t) =>
      t.onGround &&
      Math.abs(((t.hdg - config.runwayHeading + 540) % 360) - 180) < 8 &&
      t.parkingBrake === false &&
      t.gs < 5,
    { timeoutS: 30 * 60 },
  );
  await wait(2);
  await press('FLX/MCT', { inGroup: 'Thrust lever detent', pause: 1 });
  log('FLX SET: pilot rotates at VR');
  await shot('flex');

  const done = new Set();
  const once = async (k, fn) => {
    if (!done.has(k)) {
      done.add(k);
      await fn();
    }
  };
  const climbShots = SCENES.climb;
  let shotIdx = 0;
  let shotUntil = 0;
  const end = Date.now() + 20 * 60_000;
  while (!stopRequested() && Date.now() < end) {
    const t = await tele();
    if (!t.ok) {
      await wait(1);
      continue;
    }
    const agl = t.alt - field;
    if (!t.onGround && agl > 50 && t.vs > 200)
      await once('gear', async () => {
        await press('UP', { inGroup: 'Landing gear lever', pause: 0.5, optional: true });
        log(`gear up at ${agl.toFixed(0)} ft AGL`);
      });
    if (done.has('gear') && agl > 250 && !t.ap1)
      await once('ap1', async () => {
        await go('/flight/fcu', 1);
        await press('Autopilot 1, off', { pause: 1, optional: true });
        log(`AP1 at ${agl.toFixed(0)} ft AGL`);
      });
    if (t.ap1 && !done.has('director')) {
      done.add('director');
      // Logged whoever engaged it (pilot or step): the edit cuts on this line.
      log(`AP1 on at ${agl.toFixed(0)} ft AGL`);
      auto();
    }
    if (agl > 1450)
      await once('climb', async () => {
        await go('/aircraft/controls', 1);
        await press('CL', { inGroup: 'Thrust lever detent', pause: 1 });
      });
    if (done.has('climb') && t.ias > 205)
      await once('flaps', async () => {
        await act('flaps');
        await go('/aircraft/controls', 1);
        await press('0', {
          inGroup: 'Flaps lever',
          fallback: { type: 'flaps.set', position: '0' },
        });
        await press('DISARM', {
          inGroup: 'Ground spoilers',
          fallback: { type: 'speedbrake.arm', armed: false },
        });
        await go('/overhead/press-lt', 1);
        await press('Nose light: move down', { pause: 0.8 });
        await press('Nose light: move down', { pause: 0.8 });
        await press('Runway turn-off lights: move down');
      });
    if (t.alt > config.transitionAltitudeFt && t.vs > 0)
      await once('std', async () => {
        await act('efis');
        await go('/flight/efis', 1);
        for (const b of await page.getByRole('button', { name: /baro knob: pull/ }).all())
          await b
            .click({ timeout: 4000 })
            .then(() => wait(0.8))
            .catch(() => undefined);
        log('baro STD');
      });
    if (done.has('std') && t.alt > config.initialAltitudeFt - 300)
      await once('cleared', async () => {
        await act('fcu');
        await go('/flight/fcu', 1);
        const steps = Math.round((config.clearedLevelFt - config.initialAltitudeFt) / 1000);
        for (let i = 0; i < steps; i++)
          await press('Selected altitude: increase by 1000', { pause: 0.35 });
        await press('Pull ALT knob', { pause: 2 });
        log(`cleared ${config.clearedLevelFt} ft`);
        await act('checklist');
        log(`after takeoff: ${await checklist('after-takeoff')}`);
        await go('/flight/map', 1);
      });
    if (done.has('cleared') && t.alt > 10_000)
      await once('fl100', async () => {
        await act('overhead');
        await go('/overhead/press-lt', 1);
        for (const sw of [
          'Landing lights L',
          'Landing lights L',
          'Landing lights R',
          'Landing lights R',
        ])
          await press(`${sw}: move down`, { pause: 0.6 });
        await go('/flight/map', 1);
      });
    if (done.has('fl100') && t.alt > 11_000) break;
    // Director: climb shots between actions, once AP1 is on.
    if (done.has('director') && Date.now() > shotUntil) {
      const [spec, dwell] = climbShots[shotIdx++ % climbShots.length];
      await cam(spec);
      shotUntil = Date.now() + dwell * 1000;
    }
    await wait(1);
  }
  await shot('climb');
};
