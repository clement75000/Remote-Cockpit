// Read-only sanity check before a session: API health, sim link, telemetry, aircraft state.
import { helpers } from '../lib.mjs';

export default async (ctx) => {
  const { log } = ctx;
  const { api, tele, go } = helpers(ctx);
  await go('/', 2);
  const health = await api('/health');
  log(`health: ${JSON.stringify(health.json?.simulator)}`);
  if (health.json?.simulator?.connection !== 'connected')
    throw new Error('simulator not connected');
  const t = await tele();
  if (!t.ok) throw new Error('no aircraft telemetry (aircraft not loaded, or not paired)');
  log(
    `aircraft: HDG ${t.hdg.toFixed(0)} ALT ${t.alt.toFixed(0)} GS ${t.gs.toFixed(0)} onGround ${t.onGround} ` +
      `parkingBrake ${t.parkingBrake} engines ${t.enginesRunning}/2 APU avail ${t.apuAvail} stale ${t.stale}`,
  );
};
