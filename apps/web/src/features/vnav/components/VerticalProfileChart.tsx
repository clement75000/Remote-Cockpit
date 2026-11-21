import { makeStyles, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import type { VerticalProfileDto, VnavStatusDto } from '@remote-cockpit/shared';
import { CHART, profileChart } from '../models/profile-chart';
import { formatLevel } from '../models/vnav-view';

export interface VerticalProfileChartProps {
  readonly profile: VerticalProfileDto;
  readonly status: VnavStatusDto;
}

const useStyles = makeStyles({
  svg: { width: '100%', height: '100%', display: 'block' },
  frame: { fill: 'none', stroke: tokens.colorNeutralStroke1 },
  grid: { stroke: tokens.colorNeutralStroke2, strokeDasharray: '2 6' },
  tick: {
    fill: tokens.colorNeutralForeground3,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '14px',
  },
  /** Computed (advisory) path: advisory colour, never the managed magenta of the FMS. */
  path: { fill: 'none', stroke: aviationVars.avAdvisory, strokeWidth: 3, strokeLinejoin: 'round' },
  marker: { fill: tokens.colorNeutralBackground1, stroke: aviationVars.avAdvisory, strokeWidth: 2 },
  markerLabel: {
    fill: aviationVars.avAdvisory,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '15px',
    fontWeight: tokens.fontWeightBold,
  },
  reference: { stroke: aviationVars.avManaged, strokeWidth: 2, strokeDasharray: '6 4' },
  referenceLabel: {
    fill: aviationVars.avManaged,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '14px',
  },
  constraint: { fill: 'none', stroke: tokens.colorNeutralForeground2, strokeWidth: 2 },
  missed: { fill: 'none', stroke: aviationVars.avCaution, strokeWidth: 2 },
  constraintLabel: {
    fill: tokens.colorNeutralForeground2,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: '13px',
  },
  aircraft: {
    fill: tokens.colorNeutralForeground1,
    stroke: tokens.colorNeutralBackground1,
    strokeWidth: 1.5,
  },
});

/** Accessible summary of what the chart shows. */
function describe(profile: VerticalProfileDto, status: VnavStatusDto): string {
  const toGo = (nm: number) => Math.round(profile.totalDistanceNm - nm);
  const parts = [
    `Computed vertical profile, advisory. Cruise ${formatLevel(profile.cruiseAltitudeFt)}`,
    `top of climb ${String(toGo(profile.toc.distanceFromOriginNm))} nautical miles to go`,
    `top of descent ${String(toGo(profile.tod.distanceFromOriginNm))} nautical miles to go`,
    `bottom of descent at ${formatLevel(profile.bod.altitudeFt)}`,
  ];
  if (status)
    parts.push(
      `aircraft ${String(Math.round(profile.totalDistanceNm - status.distanceFromOriginNm))} nautical miles to go`,
    );
  return `${parts.join(', ')}.`;
}

/** Side view of the profile (W-4): presentational, geometry from `profileChart`. */
export function VerticalProfileChart({ profile, status }: VerticalProfileChartProps) {
  const styles = useStyles();
  const g = profileChart(profile, status);
  const bottom = CHART.height - CHART.bottom;
  return (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${String(CHART.width)} ${String(CHART.height)}`}
      role="img"
      aria-label={describe(profile, status)}
    >
      {g.yTicks.map((t) => (
        <g key={`y${t.label}`}>
          <line
            className={styles.grid}
            x1={CHART.left}
            x2={CHART.width - CHART.right}
            y1={t.y}
            y2={t.y}
          />
          <text className={styles.tick} x={CHART.left - 8} y={t.y + 5} textAnchor="end">
            {t.label}
          </text>
        </g>
      ))}
      {g.xTicks.map((t) => (
        <text
          key={`x${t.label}`}
          className={styles.tick}
          x={t.x}
          y={bottom + 24}
          textAnchor="middle"
        >
          {t.label}
        </text>
      ))}
      <rect
        className={styles.frame}
        x={CHART.left}
        y={CHART.top}
        width={CHART.width - CHART.left - CHART.right}
        height={bottom - CHART.top}
      />
      {g.referenceTod ? (
        <g>
          <line
            className={styles.reference}
            x1={g.referenceTod.x}
            x2={g.referenceTod.x}
            y1={g.referenceTod.y - 16}
            y2={bottom}
          />
          <text className={styles.referenceLabel} x={g.referenceTod.x + 6} y={g.referenceTod.y - 4}>
            FMS T/D
          </text>
        </g>
      ) : null}
      <path className={styles.path} d={g.path} />
      {g.constraints.map((c) => (
        <g key={`${c.ident}-${String(c.x)}`}>
          {c.below ? (
            <path
              className={c.met ? styles.constraint : styles.missed}
              d={`M${String(c.x - 7)},${String(c.y - 14)} h14 l-7,10 z`}
            />
          ) : null}
          {c.above ? (
            <path
              className={c.met ? styles.constraint : styles.missed}
              d={`M${String(c.x - 7)},${String(c.y + 14)} h14 l-7,-10 z`}
            />
          ) : null}
          <text className={styles.constraintLabel} x={c.x} y={c.y + 32} textAnchor="middle">
            {c.ident}
          </text>
        </g>
      ))}
      {g.markers.map((m) => (
        <g key={m.kind}>
          <circle className={styles.marker} cx={m.x} cy={m.y} r={6} />
          <text className={styles.markerLabel} x={m.x} y={m.y - 12} textAnchor="middle">
            {m.label}
          </text>
        </g>
      ))}
      {g.aircraft ? (
        <path
          className={styles.aircraft}
          d={`M${String(g.aircraft.x + 12)},${String(g.aircraft.y)} l-20,-8 v16 z`}
        />
      ) : null}
    </svg>
  );
}
