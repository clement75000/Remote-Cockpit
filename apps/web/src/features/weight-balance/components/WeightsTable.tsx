import {
  MessageBar,
  MessageBarBody,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useId } from 'react';
import { formatCg, type LoadsheetView } from '../models/loadsheet-view';
import { useWeightBalanceStyles } from './styles';
import { IconHeading } from '../../../shared/components/IconHeading';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { formatMassValue } from '../../../shared/format/units';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  table: {
    borderCollapse: 'collapse',
    width: '100%',
    fontSize: tokens.fontSizeBase400,
    '@media (max-width: 599px)': { fontSize: tokens.fontSizeBase300 },
  },
  cell: {
    textAlign: 'right',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    '@media (max-width: 599px)': { paddingInline: tokens.spacingHorizontalXS },
    borderBottom: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  head: {
    textAlign: 'right',
    color: tokens.colorNeutralForeground3,
    fontWeight: tokens.fontWeightRegular,
  },
  first: { textAlign: 'left' },
  summary: { display: 'flex', flexWrap: 'wrap', gap: tokens.spacingHorizontalL },
});

export interface WeightsTableProps {
  readonly view: LoadsheetView;
}

/** ZFW, TOW and LW against their limits, with CGs (FR-OPS-01/02). Presentational. */
export function WeightsTable({ view }: WeightsTableProps) {
  const styles = useStyles();
  const wb = useWeightBalanceStyles();
  const id = useId();
  const { sheet } = view;
  const unit = usePreferencesStore((state) => state.massUnit);
  const kg = (value: number) => formatMassValue(value, unit);
  return (
    <section className={wb.panel} aria-labelledby={`${id}-title`}>
      <div className={wb.header}>
        <IconHeading icon="weights" id={`${id}-title`} className={wb.panelTitle}>
          LOADSHEET
        </IconHeading>
        <UnitSwitch kind="mass" />
      </div>
      <table className={mergeClasses(styles.table, wb.mono)}>
        <thead>
          <tr>
            <th scope="col" className={mergeClasses(styles.head, styles.first)}>
              <span className={wb.muted}>{unit}</span>
            </th>
            <th scope="col" className={styles.head}>
              Actual
            </th>
            <th scope="col" className={styles.head}>
              Max
            </th>
            <th scope="col" className={styles.head}>
              CG % MAC
            </th>
            <th scope="col" className={styles.head}>
              Status
            </th>
          </tr>
        </thead>
        <tbody>
          {view.rows.map((row) => {
            const problems = [
              row.overweight ? row.limitLabel : null,
              row.cgOutOfLimits ? 'CG' : null,
            ].filter((p) => p !== null);
            return (
              <tr key={row.condition}>
                <th scope="row" className={mergeClasses(styles.cell, styles.first)}>
                  {row.label}
                </th>
                <td className={styles.cell}>{kg(row.weight)}</td>
                <td className={mergeClasses(styles.cell, wb.muted)}>{kg(row.limit)}</td>
                <td
                  className={mergeClasses(styles.cell, row.cgOutOfLimits ? wb.exceeded : undefined)}
                >
                  {formatCg(row.cg)}
                </td>
                <td className={mergeClasses(styles.cell, problems.length ? wb.exceeded : wb.ok)}>
                  {problems.length ? `✕ ${problems.join(' ')}` : '✓ OK'}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <div className={mergeClasses(styles.summary, wb.mono)}>
        <span>PAX {sheet.passengers}</span>
        <span>
          PAYLOAD {kg(sheet.payload)} {unit}
        </span>
        <span>
          TOF {kg(sheet.takeoffFuel)} {unit}
        </span>
        <span className={sheet.underload < 0 ? wb.exceeded : undefined}>
          UNDERLOAD {kg(sheet.underload)} {unit} (
          {view.rows.find((r) => r.condition === sheet.limitedBy)?.limitLabel})
        </span>
      </div>
      {view.messages.map((message) => (
        <MessageBar key={message} intent="error">
          <MessageBarBody>{message}</MessageBarBody>
        </MessageBar>
      ))}
    </section>
  );
}
