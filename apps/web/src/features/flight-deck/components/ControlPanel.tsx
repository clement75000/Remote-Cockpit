import { mergeClasses } from '@fluentui/react-components';
import type { ReactNode } from 'react';
import type { IconName } from '../../../shared/icons';
import { useCardCameraFollow } from '../hooks/use-camera';
import { CardHeading } from './CardHeading';
import { useCardCameraDefault } from './card-camera-context';
import { useControlStyles } from './control-styles';

/** The icon of each panel legend, so panels are told apart at a glance (docs/architecture/17 §6). */
export const PANEL_ICONS: Readonly<Record<string, IconName>> = {
  ADIRS: 'adirs',
  ELEC: 'electrical',
  FUEL: 'fuel',
  'AIR COND': 'airCond',
  'ANTI ICE': 'antiIce',
  WIPERS: 'wipers',
  ENGINES: 'engines',
  APU: 'apu',
  FIRE: 'fire',
  'THRUST LEVERS': 'flightControls',
  'SPEED BRAKE': 'speedBrake',
  FLAPS: 'flaps',
  'PITCH TRIM': 'pitchTrim',
  'RUDDER TRIM': 'rudderTrim',
  BRAKES: 'brakes',
  'LDG GEAR': 'landingGear',
  'PARK BRK': 'brakes',
  'AUTO BRK': 'brakes',
  'A/SKID & N/W STRG': 'brakes',
  DOORS: 'services',
  'EXT LT': 'lighting',
  'SIGNS · INT LT': 'signs',
  CALLS: 'calls',
  OXYGEN: 'oxygen',
  'DISPLAY BRIGHTNESS': 'brightness',
  'ATC · TCAS': 'transponder',
  'CABIN PRESS': 'airCond',
  'INT LT': 'signs',
  'PANEL LIGHTING': 'brightness',
  'COMMAND ROUND TRIP': 'roundTrip',
};

/** The icon of a panel: its own, else by legend (EFIS, COM and NAV panels by their prefix). */
export function panelIcon(title: string): IconName {
  const known = PANEL_ICONS[title];
  if (known) return known;
  if (title.startsWith('EFIS')) return 'efis';
  if (title.startsWith('COM')) return 'radio';
  if (title.startsWith('NAV')) return 'adirs';
  return 'overhead';
}

export interface ControlPanelProps {
  /** Panel legend, e.g. "ADIRS". */
  readonly title: string;
  /** Unique id of the heading, which names the section. */
  readonly id: string;
  readonly children: ReactNode;
  /** Spans two rows of the page grid (a tall instrument beside shorter panels). */
  readonly tall?: boolean;
  /** Spans the whole row of the page grid (a card whose sections sit side by side). */
  readonly wide?: boolean;
  /** Overrides the icon looked up from the legend. */
  readonly icon?: IconName;
  /** Camera views saved on the card (default on; off for diagnostics and on OVHD pages). */
  readonly camera?: boolean;
}

/** One cockpit panel: a titled card of controls, laid side by side as the card width allows. */
export function ControlPanel({
  title,
  id,
  children,
  tall = false,
  wide = false,
  icon,
  camera: cameraProp,
}: ControlPanelProps) {
  const control = useControlStyles();
  const camera = useCardCameraDefault() && cameraProp !== false;
  const follow = useCardCameraFollow(id);
  return (
    <section
      className={mergeClasses(control.panel, tall && control.tall, wide && control.wide)}
      aria-labelledby={id}
      onClickCapture={camera ? follow : undefined}
    >
      <CardHeading icon={icon ?? panelIcon(title)} id={id} title={title} camera={camera}>
        {title}
      </CardHeading>
      <div className={control.switches}>{children}</div>
    </section>
  );
}
