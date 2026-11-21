import type {
  AdirsId,
  AdirsMode,
  AntiIceId,
  AutobrakeMode,
  BatteryId,
  CallId,
  FuelPumpId,
  PackId,
  WiperId,
  WiperSpeed,
} from '@remote-cockpit/domain';
import type { SwitchOption } from '@remote-cockpit/ui';

/** A panel control: its key, panel legend and spoken name. */
export interface Labelled<K extends string> {
  readonly id: K;
  readonly label: string;
  readonly name: string;
}

/** Overhead ADIRS panel, left to right as on the A320: 1, 3, 2. */
export const ADIRS: readonly Labelled<AdirsId>[] = [
  { id: 'ir1', label: 'IR 1', name: 'ADIRS 1 mode selector' },
  { id: 'ir3', label: 'IR 3', name: 'ADIRS 3 mode selector' },
  { id: 'ir2', label: 'IR 2', name: 'ADIRS 2 mode selector' },
];
export const ADIRS_OPTIONS: readonly SwitchOption<AdirsMode>[] = [
  { value: 'off', label: 'OFF' },
  { value: 'nav', label: 'NAV' },
  { value: 'att', label: 'ATT' },
];

export const BATTERIES: readonly Labelled<BatteryId>[] = [
  { id: 'bat1', label: 'BAT 1', name: 'Battery 1' },
  { id: 'bat2', label: 'BAT 2', name: 'Battery 2' },
];
export const OFF_AUTO_OPTIONS: readonly SwitchOption<'off' | 'auto'>[] = [
  { value: 'off', label: 'OFF' },
  { value: 'auto', label: 'AUTO' },
];

/** FUEL panel, left to right. */
export const FUEL_PUMPS: readonly Labelled<FuelPumpId>[] = [
  { id: 'l1', label: 'L TK 1', name: 'Left tank pump 1' },
  { id: 'l2', label: 'L TK 2', name: 'Left tank pump 2' },
  { id: 'c1', label: 'CTR TK L', name: 'Centre tank left transfer' },
  { id: 'c2', label: 'CTR TK R', name: 'Centre tank right transfer' },
  { id: 'r1', label: 'R TK 1', name: 'Right tank pump 1' },
  { id: 'r2', label: 'R TK 2', name: 'Right tank pump 2' },
];

export const PACKS: readonly Labelled<PackId>[] = [
  { id: 'pack1', label: 'PACK 1', name: 'Pack 1' },
  { id: 'pack2', label: 'PACK 2', name: 'Pack 2' },
];

export const ANTI_ICE: readonly Labelled<AntiIceId>[] = [
  { id: 'wing', label: 'WING', name: 'Wing anti-ice' },
  { id: 'eng1', label: 'ENG 1', name: 'Engine 1 anti-ice' },
  { id: 'eng2', label: 'ENG 2', name: 'Engine 2 anti-ice' },
];
/** PROBE/WINDOW HEAT: AUTO (out) heats with an engine running; ON forces it. */
export const PROBE_HEAT_OPTIONS: readonly SwitchOption<'auto' | 'on'>[] = [
  { value: 'auto', label: 'AUTO' },
  { value: 'on', label: 'ON' },
];

export const WIPERS: readonly Labelled<WiperId>[] = [
  { id: 'left', label: 'WIPER CAPT', name: "Captain's wiper" },
  { id: 'right', label: 'WIPER F/O', name: "First officer's wiper" },
];
export const WIPER_OPTIONS: readonly SwitchOption<WiperSpeed>[] = [
  { value: 'off', label: 'OFF' },
  { value: 'slow', label: 'SLOW' },
  { value: 'fast', label: 'FAST' },
];

export const CALLS: readonly Labelled<CallId>[] = [
  { id: 'mech', label: 'MECH', name: 'Call the mechanic' },
  { id: 'all', label: 'ALL', name: 'Call all cabin crew stations' },
  { id: 'fwd', label: 'FWD', name: 'Call the forward cabin crew station' },
  { id: 'aft', label: 'AFT', name: 'Call the aft cabin crew station' },
];

export const AUTOBRAKE_OPTIONS: readonly SwitchOption<AutobrakeMode>[] = [
  { value: 'off', label: 'OFF' },
  { value: 'lo', label: 'LO' },
  { value: 'med', label: 'MED' },
  { value: 'max', label: 'MAX' },
];
