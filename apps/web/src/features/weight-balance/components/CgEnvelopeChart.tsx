import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { ENVELOPE_CHART as C, type EnvelopeChartGeometry } from '../models/envelope-chart';
import { formatMass } from '../../../shared/format/units';
import { usePreferencesStore, type MassUnit } from '../../../shared/state/preferences-store';
import { formatCg, type LoadsheetView } from '../models/loadsheet-view';

const useStyles = makeStyles({
  svg: { width: '100%', height: 'auto', maxHeight: '420px', display: 'block' },
  grid: { stroke: tokens.colorNeutralStroke2, strokeDasharray: '2 6' },
  tick: {
    fill: tokens.colorNeutralForeground3,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '14px',
  },
  takeoff: { fill: 'none', stroke: tokens.colorNeutralForeground1, strokeWidth: 2 },
  landing: {
    fill: 'none',
    stroke: tokens.colorNeutralForeground2,
    strokeWidth: 2,
    strokeDasharray: '8 4',
  },
  zeroFuel: {
    fill: 'none',
    stroke: tokens.colorNeutralForeground3,
    strokeWidth: 2,
    strokeDasharray: '2 4',
  },
  point: {
    fill: tokens.colorNeutralForeground1,
    stroke: tokens.colorNeutralBackground1,
    strokeWidth: 2,
  },
  outside: { fill: aviationVars.avWarning, stroke: tokens.colorNeutralBackground1, strokeWidth: 2 },
  label: {
    fill: tokens.colorNeutralForeground1,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '15px',
    fontWeight: tokens.fontWeightBold,
  },
  aircraft: { fill: 'none', stroke: aviationVars.avSelected, strokeWidth: 3 },
  legend: {
    fill: tokens.colorNeutralForeground3,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '13px',
  },
});

export interface CgEnvelopeChartProps {
  readonly view: LoadsheetView;
  readonly geometry: EnvelopeChartGeometry;
}

function describe(view: LoadsheetView, unit: MassUnit): string {
  const rows = view.rows.map(
    (r) =>
      `${r.label} ${formatMass(r.weight, unit)} at ${formatCg(r.cg)} % MAC${r.cgOutOfLimits ? ', outside the envelope' : ''}`,
  );
  return `CG envelope chart. ${rows.join('; ')}.`;
}

/** The CG envelopes with ZFW, TOW and LW plotted (FR-OPS-02, W-5). Presentational. */
export function CgEnvelopeChart({ view, geometry: g }: CgEnvelopeChartProps) {
  const styles = useStyles();
  const bottom = C.height - C.bottom;
  const unit = usePreferencesStore((state) => state.massUnit);
  return (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${String(C.width)} ${String(C.height)}`}
      role="img"
      aria-label={describe(view, unit)}
    >
      {g.xTicks.map((t) => (
        <g key={`x${t.label}`}>
          <line className={styles.grid} x1={t.x} x2={t.x} y1={C.top} y2={bottom} />
          <text className={styles.tick} x={t.x} y={bottom + 20} textAnchor="middle">
            {t.label}
          </text>
        </g>
      ))}
      {g.yTicks.map((t) => (
        <g key={`y${t.label}`}>
          <line className={styles.grid} x1={C.left} x2={C.width - C.right} y1={t.y} y2={t.y} />
          <text className={styles.tick} x={C.left - 8} y={t.y + 5} textAnchor="end">
            {t.label}
          </text>
        </g>
      ))}
      <text className={styles.legend} x={C.left - 8} y={C.height - 6} textAnchor="end">
        t
      </text>
      <text className={styles.legend} x={C.width - C.right} y={C.height - 6} textAnchor="end">
        % MAC · — TOW · - - LW · ··· ZFW
      </text>
      <path className={styles.takeoff} d={g.envelopes.takeoff} />
      <path className={styles.landing} d={g.envelopes.landing} />
      <path className={styles.zeroFuel} d={g.envelopes.zeroFuel} />
      {g.aircraft && (
        <circle className={styles.aircraft} cx={g.aircraft.x} cy={g.aircraft.y} r={10} />
      )}
      {g.points.map((p) => (
        <g key={p.condition}>
          <circle className={p.outside ? styles.outside : styles.point} cx={p.x} cy={p.y} r={6} />
          <text className={styles.label} x={p.x + 10} y={p.y + 5}>
            {p.label}
          </text>
        </g>
      ))}
    </svg>
  );
}
