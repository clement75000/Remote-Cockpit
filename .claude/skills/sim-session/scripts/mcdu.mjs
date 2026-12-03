// MCDU cards: every value the PILOT types in the FMS, built from the app (OFP through the REST API,
// loadsheet and takeoff perf from the app's pages) and flight.json. Steps log them and append them
// to <session>/mcdu.txt; Claude hands each card to the pilot when it asks for the MCDU work.
import { appendFileSync } from 'node:fs';
import { join } from 'node:path';

const t = (kg) => (kg == null || !Number.isFinite(kg) ? '?' : (kg / 1000).toFixed(1));
const fl = (ft) => (ft == null ? '?' : `FL${String(Math.round(ft / 100)).padStart(3, '0')}`);
const num = (s) => {
  const n = Number(String(s ?? '').replace(/[^\d.]/g, ''));
  return Number.isFinite(n) && String(s ?? '').match(/\d/) ? n : null;
};

/** Active flight plan (OFP figures included) from the app's REST API. GET /flight-plan stays null
 *  until the MCDU has a flight plan (FMS link), so before INIT fall back to the SimBrief import,
 *  which returns the OFP without touching the aircraft. */
export const flightPlan = async (api, config) => {
  const plan = (await api('/flight-plan')).json?.plan ?? null;
  if ((plan?.ofp && plan?.origin?.elevationFt != null) || !config?.simbriefId) return plan;
  return (await api('/flight-plan/simbrief', { username: config.simbriefId })).json?.plan ?? plan;
};

/** Loadsheet rows (kg) read cell by cell: { ZFW: { kg, cg }, TOW: {...}, LW: {...} }. */
export const readLoadsheet = async (page) => {
  const sheet = page.getByRole('region', { name: 'LOADSHEET', exact: true });
  await sheet
    .getByRole('button', { name: 'kg', exact: true })
    .click({ timeout: 1500 })
    .catch(() => undefined);
  const rows = {};
  for (const name of ['ZFW', 'TOW', 'LW']) {
    const cells = await sheet
      .getByRole('row', { name: new RegExp(`^${name}\\b`) })
      .getByRole('cell')
      .allTextContents()
      .catch(() => []);
    rows[name] = { kg: num(cells[0]), cg: num(cells[2]) };
  }
  return rows;
};

/** INIT A / INIT B card (after 20-planning). */
export const initCard = (plan, load) => {
  const ofp = plan?.ofp;
  const block = ofp?.fuel?.blockKg ?? plan?.plannedLoad?.blockFuelKg;
  const taxi = ofp?.fuel?.taxiKg ?? plan?.plannedLoad?.taxiFuelKg;
  const zfw = load?.ZFW?.kg ?? ofp?.weights?.zeroFuelKg;
  return [
    `MCDU INIT A — INIT REQUEST fills these; check them:`,
    `  FROM/TO      ${plan?.origin?.icao ?? '?'}/${plan?.destination?.icao ?? '?'}   ALTN ${plan?.alternate?.icao ?? '—'}`,
    `  FLT NBR      ${plan?.callsign ?? '?'}`,
    `  COST INDEX   ${ofp?.costIndex ?? '?'}`,
    `  CRZ FL       ${fl(plan?.cruiseAltitudeFt)}`,
    `  F-PLN        RWY ${plan?.origin?.runway ?? '?'}  SID ${plan?.sid ?? '?'}` +
      (plan?.star ? `   (arrival: ${plan.star} — set in descent)` : ''),
    `MCDU INIT B (tonnes):`,
    `  ZFW/ZFWCG    ${t(zfw)}/${load?.ZFW?.cg ?? '?'}`,
    `  BLOCK        ${t(block)}   (taxi ${t(taxi)}, T.O fuel ${t(block != null && taxi != null ? block - taxi : null)})`,
  ].join('\n');
};

/** PERF TAKE OFF card (after 30-cockpit-prep), from the app's takeoff result region. */
export const perfCard = (plan, text, config) => {
  const m = (re) => text.match(re)?.[1] ?? '?';
  const elev = plan?.origin?.elevationFt;
  const redAcc = elev == null ? '?' : String(Math.round((elev + 1500) / 10) * 10);
  const trans = config.transitionAltitudeFt ?? plan?.ofp?.originTransition?.altitudeFt ?? '?';
  const ths = config.toTrim ?? null;
  return [
    `MCDU PERF TAKE OFF — ${/TAKEOFF POSSIBLE/.test(text) ? 'takeoff possible' : 'CHECK: app does not say TAKEOFF POSSIBLE'}:`,
    `  RWY          ${m(/Computed for:\s*\w{4}\s+(\w+)/)}`,
    `  V1/VR/V2     ${m(/V1\s*(\d{2,3})/)}/${m(/VR\s*(\d{2,3})/)}/${m(/V2\s*(\d{2,3})/)}`,
    `  FLAPS/THS    ${config.flaps ?? m(/CONF\s*(\d)/)}/${ths ? ths.replace(/^([\d.]+)\s*(UP|DN)$/i, (_, v, d) => `${d.toUpperCase()}${v}`) : '? (ask the pilot: set toTrim)'}   (CONF ${m(/CONF\s*([\d+F]+)/)})`,
    `  FLEX TO TEMP ${m(/FLEX\s*(\d{1,2})/)}`,
    `  TRANS ALT    ${trans}`,
    `  THR RED/ACC  ${redAcc}/${redAcc}   ENG OUT ACC ${redAcc}   (field ${elev ?? '?'} ft + 1500; unless the SID says otherwise)`,
    `FCU            ALT ${config.initialAltitudeFt ?? '?'}   (cleared after takeoff ${fl(config.clearedLevelFt)})`,
  ].join('\n');
};

/** Logs a card and appends it to <session>/mcdu.txt. */
export const giveCard = ({ log, session }, card) => {
  log(`\n${card}`);
  appendFileSync(join(session, 'mcdu.txt'), `${card}\n\n`);
};
