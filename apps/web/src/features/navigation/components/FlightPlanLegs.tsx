import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { AirplaneLanding16Regular, AirplaneTakeOff16Regular } from '@fluentui/react-icons';
import { Fragment } from 'react';
import { aviationVars } from '@remote-cockpit/ui';
import type { FlightPlan } from '@remote-cockpit/domain';
import {
  SEGMENT_LABEL,
  VECTOR_LEGS,
  formatAltitude,
  formatConstraint,
  legIdent,
} from '../models/flight-plan-format';
import { legPointDistances, markersByLeg } from '../models/flight-plan-markers';
import { procedureHeader, procedureMarks } from '../models/flight-plan-procedures';
import { ProfileMarkerRow } from './ProfileMarkerRow';

const useStyles = makeStyles({
  table: { width: '100%', borderCollapse: 'collapse', fontFamily: tokens.fontFamilyMonospace },
  th: {
    position: 'sticky',
    top: 0,
    zIndex: 1,
    textAlign: 'left',
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    backgroundColor: tokens.colorNeutralBackground1,
    color: tokens.colorNeutralForeground3,
    fontWeight: tokens.fontWeightSemibold,
  },
  td: {
    padding: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalS}`,
    borderTop: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
  },
  managed: { color: aviationVars.avManaged },
  separator: {
    textAlign: 'center',
    color: tokens.colorNeutralForeground3,
    letterSpacing: '0.08em',
  },
  flown: { color: tokens.colorNeutralForeground3 },
  missed: { color: tokens.colorNeutralForeground3, fontStyle: 'italic' },
  /** T/C, T/D pseudo-waypoints: not waypoints the aircraft flies to, so set back from the legs. */
  pseudo: { color: tokens.colorNeutralForeground2 },
  active: { backgroundColor: tokens.colorNeutralBackground3, fontWeight: tokens.fontWeightBold },
  /** Procedure legs and their header, coloured so the SID and STAR stand out from en-route. */
  sid: { color: tokens.colorPaletteRoyalBlueForeground2 },
  star: { color: tokens.colorPaletteTealForeground2 },
  header: {
    paddingTop: tokens.spacingVerticalS,
    fontWeight: tokens.fontWeightSemibold,
    letterSpacing: '0.04em',
  },
  headerContent: { display: 'inline-flex', alignItems: 'center', gap: tokens.spacingHorizontalXS },
});

const COLUMNS = ['WPT', 'VIA', 'SEG', 'TRK', 'DIST', 'ALT'] as const;

export interface FlightPlanLegsProps {
  readonly plan: FlightPlan;
  /** Index of the leg being flown, `null` when the plan is not being followed. */
  readonly activeLegIndex: number | null;
  readonly distanceToNextNm: number | null;
}

/**
 * F-PLN legs table. SID and STAR legs are coloured and open with a header naming the procedure,
 * so the terminal procedures stand out from the en-route legs at a glance. Flown legs stay dimmed.
 * The FMS T/C and T/D sit between the legs as `(T/C)` / `(T/D)` rows, as on the MCDU.
 */
export function FlightPlanLegs({ plan, activeLegIndex, distanceToNextNm }: FlightPlanLegsProps) {
  const styles = useStyles();
  const marks = procedureMarks(plan.legs);
  const profileMarkers = markersByLeg(plan);
  return (
    <table className={styles.table} aria-label="Flight plan legs">
      <thead>
        <tr>
          {COLUMNS.map((column) => (
            <th key={column} className={styles.th} scope="col">
              {column}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {plan.legs.map((leg, index) => {
          const mark = marks[index] ?? null;
          const isActive = activeLegIndex === index;
          const flown = activeLegIndex !== null && index < activeLegIndex;
          const missed = leg.segment === 'missedApproach';
          const firstMissed = missed && plan.legs[index - 1]?.segment !== 'missedApproach';
          const vector = leg.legType !== null && VECTOR_LEGS.has(leg.legType);
          const cell = styles.td;
          const legMarkers = profileMarkers.get(index) ?? [];
          const distances = legPointDistances(
            leg.distanceNm,
            legMarkers,
            isActive ? distanceToNextNm : null,
          );
          return (
            <Fragment key={`${String(index)}-${leg.to.ident}`}>
              {mark?.first ? (
                <tr>
                  <td
                    className={mergeClasses(styles.td, styles.header, styles[mark.kind])}
                    colSpan={COLUMNS.length}
                  >
                    <span className={styles.headerContent}>
                      {mark.kind === 'sid' ? (
                        <AirplaneTakeOff16Regular aria-hidden />
                      ) : (
                        <AirplaneLanding16Regular aria-hidden />
                      )}
                      {procedureHeader(mark.kind, plan, leg.via)}
                    </span>
                  </td>
                </tr>
              ) : null}
              {legMarkers.map((marker, k) => (
                <ProfileMarkerRow
                  key={marker.kind}
                  marker={marker}
                  distance={distances[k]?.label ?? ''}
                  cruiseAltitudeFt={plan.cruiseAltitudeFt}
                  flown={flown || (distances[k]?.passed ?? false)}
                  classes={{ cell, row: styles.pseudo, flown: styles.flown }}
                />
              ))}
              {firstMissed ? (
                <tr>
                  <td
                    className={mergeClasses(styles.td, styles.separator)}
                    colSpan={COLUMNS.length}
                  >
                    MISSED APPROACH
                  </td>
                </tr>
              ) : null}
              <tr
                className={mergeClasses(
                  mark !== null && styles[mark.kind],
                  flown && styles.flown,
                  missed && styles.missed,
                  isActive && styles.active,
                )}
                aria-current={isActive ? 'step' : undefined}
              >
                <th className={mergeClasses(cell, isActive && styles.managed)} scope="row">
                  {legIdent(leg.to.ident, leg.legType)}
                </th>
                <td className={cell}>{leg.via ?? 'DCT'}</td>
                <td className={cell}>{SEGMENT_LABEL[leg.segment]}</td>
                <td className={cell}>
                  {vector ? '—' : `${String(leg.courseTrue).padStart(3, '0')}°T`}
                </td>
                <td className={cell}>{distances[distances.length - 1]?.label}</td>
                <td className={cell}>
                  {leg.constraints.length > 0 ? (
                    <span className={styles.managed}>
                      {leg.constraints.map(formatConstraint).join(' ')}
                      {leg.pilotEntered ? ' (pilot)' : ''}
                    </span>
                  ) : (
                    formatAltitude(leg.plannedAltitudeFt)
                  )}
                </td>
              </tr>
              {leg.discontinuityAfter ? (
                <tr>
                  <td
                    className={mergeClasses(styles.td, styles.separator)}
                    colSpan={COLUMNS.length}
                  >
                    — F-PLN DISCONTINUITY —
                  </td>
                </tr>
              ) : null}
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
