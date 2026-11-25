import type { OverheadIndicatorId, OverheadPushbuttonId } from '@remote-cockpit/domain';
import type { PushbuttonSpec } from './pushbuttons';

/** How an overhead pushbutton is printed on the panel and spoken, and its lens legends. */
export interface OverheadButtonInfo {
  /** Printed above the button, one entry per line. */
  readonly title: readonly string[];
  /** Spoken name. */
  readonly name: string;
  readonly spec: PushbuttonSpec;
}

const fault = { text: 'FAULT', tone: 'amber' } as const;
const off = { text: 'OFF', tone: 'white' } as const;
const faultOff: PushbuttonSpec = { upper: fault, lower: off, onDescription: 'on' };
const faultOffAuto: PushbuttonSpec = { upper: fault, lower: off, onDescription: 'auto' };

/** Legends as printed on the A320 lenses (FAULT amber, OFF/ALTN/MAN white, ON blue). */
export const OVERHEAD_BUTTONS: Readonly<
  Record<OverheadPushbuttonId | OverheadIndicatorId, OverheadButtonInfo>
> = {
  gen1: { title: ['GEN 1'], name: 'Generator 1', spec: faultOff },
  gen2: { title: ['GEN 2'], name: 'Generator 2', spec: faultOff },
  apuGen: { title: ['APU GEN'], name: 'APU generator', spec: faultOff },
  busTie: { title: ['BUS TIE'], name: 'Bus tie', spec: { lower: off, onDescription: 'auto' } },
  acEssFeed: {
    title: ['AC ESS FEED'],
    name: 'AC essential feed',
    spec: { upper: fault, lower: { text: 'ALTN', tone: 'white' }, onDescription: 'normal' },
  },
  commercial: {
    title: ['COMMERCIAL'],
    name: 'Commercial',
    spec: { lower: off, onDescription: 'on' },
  },
  galyCab: { title: ['GALY & CAB'], name: 'Galley and cabin', spec: faultOffAuto },
  idg1: { title: ['IDG 1'], name: 'IDG 1 disconnect', spec: faultOff },
  idg2: { title: ['IDG 2'], name: 'IDG 2 disconnect', spec: faultOff },
  hydEng1Pump: { title: ['ENG 1 PUMP'], name: 'Green engine 1 pump', spec: faultOffAuto },
  hydEng2Pump: { title: ['ENG 2 PUMP'], name: 'Yellow engine 2 pump', spec: faultOffAuto },
  hydBlueElecPump: { title: ['ELEC PUMP'], name: 'Blue electric pump', spec: faultOffAuto },
  hydYellowElecPump: {
    title: ['ELEC PUMP'],
    name: 'Yellow electric pump',
    spec: { upper: fault, lower: { text: 'ON', tone: 'blue' }, onDescription: 'auto' },
  },
  hydPtu: { title: ['PTU'], name: 'Power transfer unit', spec: faultOffAuto },
  fuelModeSel: {
    title: ['MODE SEL'],
    name: 'Fuel mode selector',
    spec: { upper: fault, lower: { text: 'MAN', tone: 'white' }, onDescription: 'auto' },
  },
};
