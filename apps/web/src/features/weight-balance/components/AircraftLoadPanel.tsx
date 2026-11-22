import { Button, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
import { useId, type ReactNode } from 'react';
import { formatCg, type AircraftLoadView } from '../models/loadsheet-view';
import { useWeightBalanceStyles } from './styles';
import { IconHeading } from '../../../shared/components/IconHeading';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { formatMass } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  list: {
    display: 'grid',
    gridTemplateColumns: 'auto 1fr',
    columnGap: tokens.spacingHorizontalL,
    rowGap: tokens.spacingVerticalXS,
    margin: 0,
  },
  value: { margin: 0, textAlign: 'right' },
  send: { minHeight: touchTarget.flightControl, fontWeight: tokens.fontWeightBold },
  status: { minHeight: '1.5em' },
});

export interface AircraftLoadPanelProps {
  /** `null`: the aircraft reports no load. */
  readonly load: AircraftLoadView | null;
  readonly boarding: boolean;
  readonly refuelling: boolean;
  /** `null`: this aircraft cannot be loaded from the app. */
  readonly onSend: (() => void) | null;
  readonly sendDisabledReason: string | null;
  /** Lifecycle of the last loadsheet sent. */
  readonly commandStatus: ReactNode;
}

const cgPair = (cg: AircraftLoadView['zeroFuelCg']) =>
  cg.aircraft === null
    ? formatCg(cg.computed)
    : `${formatCg(cg.aircraft)} (app ${formatCg(cg.computed)})`;

/** What the aircraft carries and the guarded SEND TO AIRCRAFT (FR-OPS-03). Presentational. */
export function AircraftLoadPanel(props: AircraftLoadPanelProps) {
  const { load, boarding, refuelling, onSend, sendDisabledReason, commandStatus } = props;
  const styles = useStyles();
  const wb = useWeightBalanceStyles();
  const id = useId();
  const unit = usePreferencesStore((state) => state.massUnit);
  const activity = [boarding ? 'BOARDING' : null, refuelling ? 'REFUELLING' : null].filter(Boolean);
  return (
    <section className={wb.panel} aria-labelledby={`${id}-title`}>
      <div className={wb.header}>
        <IconHeading icon="load" id={`${id}-title`} className={wb.panelTitle}>
          AIRCRAFT
        </IconHeading>
        <UnitSwitch kind="mass" />
      </div>
      {load ? (
        <dl className={mergeClasses(styles.list, wb.mono)}>
          <dt>PAX</dt>
          <dd className={styles.value}>{load.passengers}</dd>
          <dt>CARGO</dt>
          <dd className={styles.value}>{formatMass(load.cargo, unit)}</dd>
          <dt>FUEL</dt>
          <dd className={styles.value}>{formatMass(load.fuel, unit)}</dd>
          <dt>ZFW</dt>
          <dd className={styles.value}>{formatMass(load.zeroFuelWeight, unit)}</dd>
          <dt>GW</dt>
          <dd className={styles.value}>{formatMass(load.grossWeight, unit)}</dd>
          <dt>ZFWCG</dt>
          <dd className={styles.value}>{cgPair(load.zeroFuelCg)} %</dd>
          <dt>GWCG</dt>
          <dd className={styles.value}>{cgPair(load.grossWeightCg)} %</dd>
        </dl>
      ) : (
        <p className={wb.muted}>No load reported by the aircraft.</p>
      )}
      <div className={styles.status} role="status">
        {activity.length > 0 ? activity.join(' · ') : null}
      </div>
      {onSend && (
        <>
          <Button
            className={styles.send}
            appearance="primary"
            size="large"
            disabled={sendDisabledReason !== null}
            onClick={onSend}
          >
            SEND TO AIRCRAFT
          </Button>
          {sendDisabledReason && <span className={wb.muted}>{sendDisabledReason}</span>}
          {commandStatus}
        </>
      )}
    </section>
  );
}
