// B-roll for the edit: clean shots, no app actions. SCENE=gate|pushback|climb|cruise SECONDS=90.
// Only while nobody hand-flies (on the ground parked, or with AP1 on).
import { helpers } from '../lib.mjs';

export default async (ctx) => {
  const { log } = ctx;
  const { go, tele, scene } = helpers(ctx);
  await go('/flight/map', 1);
  const t = await tele();
  if (!t.onGround && !t.ap1) throw new Error('AP1 is off: the pilot is flying, no camera cuts');
  const name = process.env.SCENE ?? (t.onGround ? 'gate' : 'cruise');
  log(`b-roll: ${name}`);
  await scene(name, Number(process.env.SECONDS ?? 90));
};
