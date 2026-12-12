import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { formatSigned } from '../models/performance-view';
import type { RunwayDiagram } from '../models/runway-diagram';
import { designatorY, RunwayArea, RunwayMarker, GEOMETRY as G } from './RunwayDrawingShapes';
import { lengthFromM } from '../../../shared/format/units';
import type { LengthUnit } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  /**
   * Tall and narrow: centred, never wider than it reads well, nor taller than the screen leaves
   * under the shell, the card's headline and its table (~560 px), so the card fits beside the
   * entries on a desktop. Never narrower than its viewBox (the card allowing), so its labels stay
   * at least their drawing size, above the 13 px floor.
   */
  svg: {
    display: 'block',
    width: '100%',
    maxWidth: `min(360px, calc((100dvh - 560px) * ${String(G.width)} / ${String(G.height)}))`,
    minWidth: `min(100%, ${String(G.width)}px)`,
    height: 'auto',
    marginInline: 'auto',
  },
  text: {
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: `${String(G.fontSize)}px`,
    fontWeight: tokens.fontWeightSemibold,
    fill: tokens.colorNeutralForeground1,
  },
  available: { stroke: tokens.colorNeutralForeground1, strokeWidth: 1.5 },
  // Status colours mean within or exceeded only; every bar is also written out below.
  within: { fill: aviationVars.avNormal },
  exceeded: { fill: aviationVars.avWarning },
  bracketWithin: { stroke: aviationVars.avNormal, strokeWidth: 1.5, fill: 'none' },
  bracketExceeded: { stroke: aviationVars.avWarning, strokeWidth: 1.5, fill: 'none' },
  marginWithin: { fill: aviationVars.avNormal },
  marginExceeded: { fill: aviationVars.avWarning },
});

/** Column names that would not fit under a column; the list below spells them out. */
const SHORT_LABELS: Readonly<Record<string, string>> = { ACTUAL: 'ACT' };

export interface RunwayDrawingProps {
  readonly diagram: RunwayDiagram;
  readonly unit: LengthUnit;
}

/**
 * The runway drawn vertically, as the pilot looks down it: the start at the bottom, the
 * distances as columns beside it, each with its available-distance tick, and the margin
 * bracketed on the column that sets it. The card around it says the same in words.
 */
export function RunwayDrawing({ diagram, unit }: RunwayDrawingProps) {
  const styles = useStyles();
  const y = (metres: number): number =>
    G.start - (Math.min(diagram.extent, Math.max(0, metres)) / diagram.extent) * (G.start - G.end);
  const span = marginSpan(diagram, y);
  const marginOk = diagram.margin >= 0;
  return (
    <svg
      className={styles.svg}
      viewBox={`0 0 ${String(G.width)} ${String(G.height)}`}
      aria-hidden="true"
      focusable="false"
    >
      {diagram.areas.map((area) => (
        <RunwayArea key={area.kind} area={area} y={y} />
      ))}
      {diagram.designator && (
        <text
          className={styles.text}
          x={G.runwayX + G.runwayWidth / 2}
          y={designatorY(
            diagram.mode,
            y(diagram.areas.find((a) => a.kind === 'runway')?.from ?? 0),
          )}
          textAnchor="middle"
        >
          {diagram.designator}
        </text>
      )}
      {diagram.markers.map((marker) => (
        <RunwayMarker key={marker.kind} marker={marker} y={y} />
      ))}
      {diagram.bars.map((bar, index) => {
        const x = G.barX + index * G.barPitch;
        const top = y(bar.to);
        return (
          <g key={bar.label}>
            <rect
              className={bar.within ? styles.within : styles.exceeded}
              x={x}
              y={top}
              width={G.barWidth}
              height={Math.max(1, y(bar.from) - top)}
            />
            <line
              className={styles.available}
              x1={x - 3}
              x2={x + G.barWidth + 3}
              y1={y(bar.from + bar.available)}
              y2={y(bar.from + bar.available)}
            />
            <text
              className={styles.text}
              x={x + G.barWidth / 2}
              y={G.start + 12}
              textAnchor="middle"
            >
              {SHORT_LABELS[bar.label] ?? bar.label}
            </text>
          </g>
        );
      })}
      {span && (
        <g>
          <path
            className={marginOk ? styles.bracketWithin : styles.bracketExceeded}
            d={bracket(span.x, span.from, span.to)}
          />
          <text
            className={mergeClasses(
              styles.text,
              marginOk ? styles.marginWithin : styles.marginExceeded,
            )}
            x={span.x + 6}
            y={(span.from + span.to) / 2 + 3}
          >
            {formatSigned(lengthFromM(diagram.margin, unit), unit)}
          </text>
        </g>
      )}
    </svg>
  );
}

/** A square bracket on the right of a column, between two heights. */
const bracket = (x: number, y1: number, y2: number): string =>
  `M ${String(x - 3)} ${String(y1)} H ${String(x)} V ${String(y2)} H ${String(x - 3)}`;

/** Where the margin bracket goes: beside the column that sets it, from required to available. */
function marginSpan(diagram: RunwayDiagram, y: (metres: number) => number) {
  const index = diagram.limiting;
  const bar = index === null ? undefined : diagram.bars[index];
  if (index === null || bar?.required == null) return null;
  return {
    x: G.barX + index * G.barPitch + G.barWidth + 5,
    from: y(bar.from + bar.required),
    to: y(bar.from + bar.available),
  };
}
