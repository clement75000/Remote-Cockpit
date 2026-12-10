import { mergeClasses } from '@fluentui/react-components';
import { useId } from 'react';
import { formatCg, type AircraftLoadView } from '../models/loadsheet-view';
import { useWeightBalanceStyles, useWeightTableStyles } from './styles';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { formatMassValue } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

export interface AircraftLoadPanelProps {
  /** `null`: the aircraft reports no load. */
  readonly load: AircraftLoadView | null;
  /** Placement in the page's grid. */
  readonly className?: string | undefined;
}

/** The CG the aircraft reports (the app's when it reports none), and the app's own. */
const cgCells = (cg: AircraftLoadView['zeroFuelCg']) => ({
  cg: formatCg(cg.aircraft ?? cg.computed),
  app: formatCg(cg.computed),
});
const NO_CG = { cg: '', app: '' };

/**
 * What the aircraft carries, in the LOADSHEET's table style; SEND TO AIRCRAFT (FR-OPS-03) is in
 * the page's action bar. Presentational.
 */
export function AircraftLoadPanel(props: AircraftLoadPanelProps) {
  const { load, className } = props;
  const styles = useWeightTableStyles();
  const wb = useWeightBalanceStyles();
  const id = useId();
  const unit = usePreferencesStore((state) => state.massUnit);
  const mass = (kg: number) => formatMassValue(kg, unit);
  const rows: readonly { label: string; value: string; cg: string; app: string }[] = load
    ? [
        { label: 'PAX', value: String(load.passengers), ...NO_CG },
        { label: 'CARGO', value: mass(load.cargo), ...NO_CG },
        { label: 'FUEL', value: mass(load.fuel), ...NO_CG },
        { label: 'ZFW', value: mass(load.zeroFuelWeight), ...cgCells(load.zeroFuelCg) },
        { label: 'GW', value: mass(load.grossWeight), ...cgCells(load.grossWeightCg) },
      ]
    : [];
  return (
    <Card
      id={`${id}-title`}
      icon="load"
      title="AIRCRAFT"
      density="regular"
      className={className}
      actions={<UnitSwitch kind="mass" />}
    >
      {load ? (
        <table className={mergeClasses(styles.table, wb.mono)} aria-label="Aircraft load">
          <thead>
            <tr>
              <th scope="col" className={mergeClasses(styles.head, styles.first)}>
                <span className={wb.muted}>{unit}</span>
              </th>
              <th scope="col" className={styles.head}>
                Actual
              </th>
              <th scope="col" className={styles.head}>
                CG %
              </th>
              <th scope="col" className={styles.head}>
                App
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.label}>
                <th scope="row" className={mergeClasses(styles.cell, styles.first)}>
                  {row.label}
                </th>
                <td className={styles.cell}>{row.value}</td>
                <td className={styles.cell}>{row.cg}</td>
                <td className={mergeClasses(styles.cell, wb.muted)}>{row.app}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className={wb.muted}>No load reported by the aircraft.</p>
      )}
    </Card>
  );
}
