import { Badge, Button, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import type { NetworkControllerDto } from '@remote-cockpit/shared';
import { FACILITY_NAMES, comFrequency, tunedOn } from '../models/network-view';

const useStyles = makeStyles({
  row: {
    display: 'grid',
    gridTemplateColumns: '3.5em minmax(0, 1fr) auto auto',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
  },
  facility: { fontFamily: tokens.fontFamilyMonospace, fontWeight: tokens.fontWeightBold },
  callsign: { overflowWrap: 'anywhere', color: tokens.colorNeutralForeground2 },
  frequency: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase500,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums',
  },
  tune: { minHeight: touchTarget.standard, minWidth: '5.5em' },
});

export interface StationRowProps {
  readonly controller: NetworkControllerDto;
  /** COM1 read back from the aircraft; `null` without one (no tune button state). */
  readonly com1: { readonly active: number; readonly standby: number } | null;
  /** Sets COM1 standby; `null` when the aircraft cannot be commanded. */
  readonly onTune: ((frequency: number) => void) | null;
}

/** One ATC position: facility, callsign, frequency, and a key to set it in COM1 standby. */
export function StationRow({ controller, com1, onTune }: StationRowProps) {
  const styles = useStyles();
  const khz = comFrequency(controller.frequency);
  const tuned = tunedOn(controller.frequency, com1);
  const name = FACILITY_NAMES[controller.facility];
  return (
    <li className={styles.row}>
      <span className={styles.facility} title={name}>
        {controller.facility}
      </span>
      <span className={styles.callsign}>{controller.callsign}</span>
      <span className={styles.frequency} aria-label={`${name} frequency ${controller.frequency}`}>
        {controller.frequency}
      </span>
      {tuned ? (
        <Badge appearance="tint" color={tuned === 'active' ? 'success' : 'informative'}>
          {tuned === 'active' ? 'ACTIVE' : 'STBY'}
        </Badge>
      ) : (
        <Button
          className={styles.tune}
          size="small"
          disabled={khz === null || onTune === null}
          aria-label={`Set ${controller.callsign} ${controller.frequency} in COM1 standby`}
          onClick={() => {
            if (khz !== null) onTune?.(khz);
          }}
        >
          COM1 STBY
        </Button>
      )}
    </li>
  );
}
