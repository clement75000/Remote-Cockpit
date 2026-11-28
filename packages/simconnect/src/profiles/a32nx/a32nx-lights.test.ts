import { timestamp } from '@remote-cockpit/domain';
import { describe, expect, it } from 'vitest';
import { a32nxCockpitValues } from '../../testing/a32nx-sample';
import { toA32nxCockpitState } from './a32nx-cockpit-state';

const lights = (overrides: Parameters<typeof a32nxCockpitValues>[0]) =>
  toA32nxCockpitState(a32nxCockpitValues(overrides), timestamp(0))?.overhead.lights;

describe('A32NX pushbutton lens lights', () => {
  it('lights BAT OFF only with the DC BAT bus powered, as the aircraft does', () => {
    expect(lights({ bat1: 0, dcBatPowered: 1 })?.batteries.bat1).toEqual({
      upper: false,
      lower: true,
    });
    // External power cut: the bus dies and the lens goes dark, whatever the switch.
    expect(lights({ bat1: 0, dcBatPowered: 0 })?.batteries.bat1.lower).toBe(false);
  });

  it('lights BAT FAULT on its bus only', () => {
    const fault = { bat2Fault: 1, acEssShedPowered: 0, acStatInvPowered: 0 };
    expect(lights(fault)?.batteries.bat2.upper).toBe(false);
    expect(lights({ ...fault, acStatInvPowered: 1 })?.batteries.bat2.upper).toBe(true);
  });

  it('lights every legend on ANN LT TEST with DC 2 powered', () => {
    const test = lights({ annLt: 0, dc2Powered: 1 });
    expect(test?.fuelPumps.l1).toEqual({ upper: true, lower: true });
    expect(test?.crossfeed).toEqual({ upper: true, lower: true });
    expect(lights({ annLt: 0, dc2Powered: 0 })?.fuelPumps.l1).toEqual({
      upper: false,
      lower: false,
    });
  });

  it('goes dark with its bus, switch unchanged: X FEED on AC ESS SHED', () => {
    // Recorded: external power cut, X FEED still selected and open, lens dark in the aircraft.
    expect(lights({ fuelXfeed: 1, fuelXfeedOpen: 1, acEssShedPowered: 0 })?.crossfeed).toEqual({
      upper: false,
      lower: false,
    });
    expect(lights({ fuelC2: 0, ac1Powered: 0 })?.fuelPumps.c2.lower).toBe(false);
    expect(lights({ fuelC2: 0, ac1Powered: 1 })?.fuelPumps.c2.lower).toBe(true);
  });

  it('lights a tank pump FAULT when on with low line pressure', () => {
    expect(lights({ fuelL2: 1, fuelLineL2: 2 })?.fuelPumps.l2.upper).toBe(true);
    expect(lights({ fuelL2: 1, fuelLineL2: 20 })?.fuelPumps.l2.upper).toBe(false);
  });

  it('shows EXT PWR AVAIL until selected, then ON on AC 1', () => {
    expect(lights({ extPwrAvailable: 1, extPwrOn: 0 })?.externalPower).toEqual({
      upper: true,
      lower: false,
    });
    expect(lights({ extPwrAvailable: 1, extPwrOn: 1 })?.externalPower).toEqual({
      upper: false,
      lower: true,
    });
    expect(lights({ extPwrAvailable: 1, extPwrOn: 1, ac1Powered: 0 })?.externalPower.lower).toBe(
      false,
    );
  });

  it('lights PACK OFF on its bus and WING ON from the selected system', () => {
    expect(lights({ pack1: 0 })?.packs.pack1.lower).toBe(true);
    expect(lights({ pack1: 0, acEssShedPowered: 0 })?.packs.pack1.lower).toBe(false);
    // PACK 2 also lights on the static inverter bus.
    expect(lights({ pack2: 0, acEssShedPowered: 0, acStatInvPowered: 1 })?.packs.pack2.lower).toBe(
      true,
    );
    expect(lights({ antiIceWing: 1, wingAntiIceSelected: 0 })?.antiIce.wing.lower).toBe(false);
    expect(lights({ wingAntiIceSelected: 1 })?.antiIce.wing.lower).toBe(true);
    expect(lights({ probeWindowHeat: 1, ac2Powered: 0 })?.probeWindowHeat.lower).toBe(false);
  });

  it('lights CREW SUPPLY OFF, MODE SEL MAN and DITCHING ON on their buses', () => {
    expect(lights({ crewOxygenOff: 1 })?.crewOxygen.lower).toBe(true);
    expect(lights({ crewOxygenOff: 1, acEssShedPowered: 0 })?.crewOxygen.lower).toBe(false);
    expect(lights({ pressModeSelAuto: 0 })?.pressModeSel.lower).toBe(true);
    expect(lights({ pressModeSelFault: 1 })?.pressModeSel.upper).toBe(true);
    const ditching = { pressDitching: 1, acEssShedPowered: 0 };
    expect(lights({ ...ditching, acStatInvPowered: 0 })?.ditching.lower).toBe(false);
    expect(lights({ ...ditching, acStatInvPowered: 1 })?.ditching.lower).toBe(true);
  });

  it('lights ELEC and HYD legends out of the normal position, on their buses', () => {
    expect(lights({ gen1: 0 })?.pushbuttons.gen1).toEqual({ upper: false, lower: true });
    expect(lights({ gen1: 1, gen1Fault: 1 })?.pushbuttons.gen1.upper).toBe(true);
    expect(lights({ acEssFeed: 0, ac2Powered: 0 })?.pushbuttons.acEssFeed.lower).toBe(false);
    expect(lights({ hydEng1Pump: 0 })?.pushbuttons.hydEng1Pump.lower).toBe(true);
    expect(lights({ idg2Fault: 1 })?.pushbuttons.idg2.upper).toBe(true);
  });

  it('lights fuel MODE SEL FAULT from the tank weights, MAN from the switch', () => {
    const imbalance = { fuelTankCentreLb: 2_000, fuelTankLeftLb: 9_000 };
    expect(lights(imbalance)?.pushbuttons.fuelModeSel.upper).toBe(true);
    expect(lights({ ...imbalance, fuelTankCentreLb: 400 })?.pushbuttons.fuelModeSel.upper).toBe(
      false,
    );
    expect(lights({ fuelModeSelManual: 1 })?.pushbuttons.fuelModeSel.lower).toBe(true);
  });

  it('lights the FIRE panel as the aircraft: SQUIB once released, DISCH once discharged', () => {
    const fire = (overrides: Parameters<typeof a32nxCockpitValues>[0]) =>
      toA32nxCockpitState(a32nxCockpitValues(overrides), timestamp(0))?.firePanel;
    // Recorded: ENG 1 FIRE pushed (released), both AGENT SQUIB lights on.
    const released = fire({ fireEng1: 1 });
    expect(released?.lights.agents.eng1Agent1).toEqual({ upper: true, lower: false });
    expect(released?.lights.agents.eng1Agent2.upper).toBe(true);
    expect(released?.lights.agents.eng2Agent1.upper).toBe(false);
    expect(fire({ eng1Agent2: 1 })?.lights.agents.eng1Agent2.lower).toBe(true);
    // TEST lights the FIRE pushbutton and both legends; a real fire lights the pushbutton.
    expect(fire({ fireTestApu: 1 })?.lights.handles.apu).toBe(true);
    expect(fire({ fireTestApu: 1 })?.lights.agents.apuAgent).toEqual({ upper: true, lower: true });
    expect(fire({ eng2OnFire: 1 })?.lights.handles.eng2).toBe(true);
    expect(fire({ fireGuardEng1: 1 })?.guards.eng1).toBe(true);
  });

  it('lights ADIRS IR/ADR OFF and FAULT on their AC bus, and ON BAT', () => {
    expect(lights({ adirsIr2: 0 })?.pushbuttons.adirsIr2.lower).toBe(true);
    expect(lights({ adirsIr2: 0, ac2Powered: 0 })?.pushbuttons.adirsIr2.lower).toBe(false);
    expect(lights({ adirsAdr3Fault: 1 })?.pushbuttons.adirsAdr3.upper).toBe(true);
    expect(lights({ adirsOnBat: 1 })?.pushbuttons.adirsOnBat.upper).toBe(true);
  });

  it('reads the AIR COND knobs: PACK FLOW, X BLEED and zone temperatures', () => {
    const airCond = toA32nxCockpitState(
      a32nxCockpitValues({ packFlow: 2, xBleed: 0, zoneCockpit: 0, zoneAftCabin: 300 }),
      timestamp(0),
    )?.overhead.airCond;
    expect(airCond?.packFlow).toBe('hi');
    expect(airCond?.xBleed).toBe('shut');
    expect(airCond?.zoneTemps).toEqual({ cockpit: 18, fwdCabin: 24, aftCabin: 30 });
  });

  it('shows X FEED OPEN from the valve and ON from the switch', () => {
    expect(lights({ fuelXfeed: 1, fuelXfeedOpen: 0 })?.crossfeed).toEqual({
      upper: false,
      lower: true,
    });
  });
});
