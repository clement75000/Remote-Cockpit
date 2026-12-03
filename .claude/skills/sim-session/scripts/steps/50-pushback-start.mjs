// Pushback (slow, closed-loop steering to config.pushback.targetHeading) with engine start during
// the push, in ENGINE START checklist order. run-step stops the tug if anything fails.
// Steering sense (A32NX, verified): positive tug steer turns the NOSE LEFT (heading decreases).
import { helpers, CAM, SCENES } from '../lib.mjs';

const err = (hdg, target) => ((hdg - target + 540) % 360) - 180; // + : nose right of target
const clamp = (v, a) => Math.max(-a, Math.min(a, v));

export default async (ctx) => {
  const { page, log, shot, wait, config } = ctx;
  const { go, press, tele, until, cam, send, scene, checklist, stopRequested } = helpers(ctx);
  const { targetHeading, speed } = config.pushback;

  await cam('drone');
  await go('/airport/services');
  await press('CALL', { inGroup: 'Pushback tug' });
  await until('tug attached', (t) => t.tug?.status === 'attached', { timeoutS: 90 });
  await scene('pushback', 5);
  await press('OFF', { inRegion: 'PUSHBACK', inGroup: 'Parking brake' });
  log(`push from HDG ${(await tele()).hdg.toFixed(0)}`);
  await page.getByRole('slider', { name: 'Tug speed' }).fill(String(-Math.abs(speed)));
  await scene('pushback', 8);

  await go('/aircraft/controls');
  await cam(CAM.pedestal);
  await press('IGN/START', {
    inGroup: 'radio:Engine mode selector',
    role: 'radio',
    fallback: { type: 'engine.mode', mode: 'ignStart' },
  });
  await press('Engine 2 master: on');

  let sign = 1;
  let lastErr = err((await tele()).hdg, targetHeading);
  let eng1 = false;
  const views = SCENES.pushback.map(([spec]) => spec);
  const deadline = Date.now() + 180_000;
  for (let i = 0; Date.now() < deadline && !stopRequested(); i++) {
    const t = await tele();
    const e = err(t.hdg, targetHeading);
    if (Math.abs(e) < 4) break;
    await send({ type: 'pushback.steer', factor: sign * clamp(e * 0.012, 0.45) });
    if (i > 0 && i % 6 === 0) {
      if (Math.abs(e) > Math.abs(lastErr) + 2) {
        sign = -sign;
        log(`heading ${t.hdg.toFixed(0)} moving away: steering reversed`);
      }
      lastErr = e;
    }
    if (!eng1 && t.enginesRunning >= 1) {
      await press('Engine 1 master: on');
      eng1 = true;
    }
    if (i % 10 === 0) await cam(views[(i / 10) % views.length]);
    await wait(1);
  }
  await send({ type: 'pushback.steer', factor: 0 });
  await wait(3);
  await send({ type: 'pushback.speed', factor: 0 });
  log(`tug stopped at HDG ${(await tele()).hdg.toFixed(0)}`);
  await until('stopped', (t) => t.gs < 0.5, { timeoutS: 30 });

  await cam('drone');
  await go('/airport/services');
  await press('ON', { inRegion: 'PUSHBACK', inGroup: 'Parking brake' });
  await press('RELEASE', { inGroup: 'Pushback tug' });
  await shot('pushed');
  await scene('pushback', 6);

  await go('/aircraft/controls');
  await cam(CAM.pedestal);
  if (!eng1) {
    await until('engine 2 running', (t) => t.enginesRunning >= 1, { timeoutS: 120 });
    await press('Engine 1 master: on');
  }
  await until('both engines running', (t) => t.enginesRunning === 2, { timeoutS: 150 });

  await cam(CAM.pilot);
  const progress = await checklist('engine-start');
  if (progress !== 'COMPLETE') throw new Error(`engine start: ${progress}`);
};
