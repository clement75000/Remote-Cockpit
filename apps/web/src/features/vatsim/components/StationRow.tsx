import { Badge, Button, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import type { NetworkControllerDto } from '@remote-cockpit/shared';
import { FACILITY_NAMES, comFrequency, tunedOn } from '../models/network-view';

const useStyles = makeStyles({
  /** Who (facility over callsign), frequency, key: fits a 300 px card without breaking a callsign. */
  row: {
    display: 'grid',
    gridTemplateColumns: 'minmax(0, 1fr) auto auto',
    alignItems: 'center',
    gap: tokens.spacingHorizontalS,
    minHeight: touchTarget.standard,
  },
  who: { display: 'flex', flexDirection: 'column', minWidth: 0 },
  facility: { fontFamily: tokens.fontFamilyMonospace, fontWeight: tokens.fontWeightBold },
  callsign: {
    color: tokens.colorNeutralForeground2,
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    whiteSpace: 'nowrap',
  },
  frequency: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase500,
    fontWeight: tokens.fontWeightSemibold,
    fontVariantNumeric: 'tabular-nums',
  },
  // The page's main action: full reading size, the whole key the hit area.
  tune: {
    minHeight: touchTarget.standard,
    minWidth: '6.5em',
    fontSize: tokens.fontSizeBase300,
    userSelect: 'none',
  },
  /** ACTIVE / STBY in the key's place, same width, so the row does not shift when tuned. */
  tuned: { minWidth: '6.5em', justifyContent: 'center', fontSize: tokens.fontSizeBase300 },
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
      <span className={styles.who}>
        <span className={styles.facility} title={name}>
          {controller.facility}
        </span>
        <span className={styles.callsign}>{controller.callsign}</span>
      </span>
      <span className={styles.frequency} aria-label={`${name} frequency ${controller.frequency}`}>
        {controller.frequency}
      </span>
      {tuned ? (
        <Badge
          className={styles.tuned}
          size="extra-large"
          appearance="tint"
          color={tuned === 'active' ? 'success' : 'informative'}
        >
          {tuned === 'active' ? 'ACTIVE' : 'STBY'}
        </Badge>
      ) : (
        <Button
          className={styles.tune}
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
