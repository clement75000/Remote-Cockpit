import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { ValueReadout, aviationVars } from '@remote-cockpit/ui';
import type { VerticalProfileDto, VnavStatusDto } from '@remote-cockpit/shared';
import { formatVerticalSpeed } from '../../../shared/format/aviation-format';
import {
  ADVICE_VIEW,
  PHASE_LABEL,
  deviationView,
  formatAltitudeConstraint,
  formatDistanceTo,
  formatLevel,
  type Tone,
} from '../models/vnav-view';

export interface VnavReadoutsProps {
  readonly profile: VerticalProfileDto;
  readonly status: VnavStatusDto;
  readonly stale: boolean;
}

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalS },
  advice: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalL,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase500,
    fontWeight: tokens.fontWeightBold,
    letterSpacing: '0.04em',
  },
  readouts: {
    display: 'grid',
    // Wide enough for the longest values (`-6 000 fpm`, `+9 990 ft HIGH`) at the hero size:
    // a narrower column lets one readout run into the next.
    gridTemplateColumns: 'repeat(auto-fill, minmax(12em, 1fr))',
    gap: tokens.spacingHorizontalL,
  },
  next: { fontFamily: tokens.fontFamilyMonospace, fontSize: tokens.fontSizeBase400 },
  normal: { color: aviationVars.avNormal },
  caution: { color: aviationVars.avCaution },
  neutral: { color: tokens.colorNeutralForeground2 },
});

/** Advice banner, deviation and the key VNAV numbers (W-4 header). Presentational. */
export function VnavReadouts({ profile, status, stale }: VnavReadoutsProps) {
  const styles = useStyles();
  const tone = (t: Tone) => styles[t];
  const advice = status ? ADVICE_VIEW[status.advice] : null;
  const deviation = status ? deviationView(status.verticalDeviationFt) : null;
  const next = status?.nextConstraint ?? null;
  const live = status !== null && !stale;
  return (
    <div className={styles.root}>
      <div className={styles.advice} role="status" aria-live="polite">
        {advice && live ? (
          <>
            <span className={tone(advice.tone)}>{advice.label}</span>
            <span className={styles.neutral}>{PHASE_LABEL[status.phase]}</span>
          </>
        ) : (
          <span className={styles.neutral}>Waiting for the aircraft position…</span>
        )}
      </div>
      <div className={styles.readouts}>
        <ValueReadout
          label="CRZ"
          accessibleLabel="Cruise altitude"
          value={formatLevel(profile.cruiseAltitudeFt)}
        />
        <ValueReadout
          label="TO T/D"
          accessibleLabel="Distance to top of descent"
          value={status ? formatDistanceTo(status.distanceToTodNm) : null}
          stale={stale}
        />
        <ValueReadout
          label="PATH"
          accessibleLabel="Profile altitude here"
          value={status ? formatLevel(status.profileAltitudeFt) : null}
          stale={stale}
        />
        <ValueReadout
          label="DEV"
          accessibleLabel="Vertical deviation"
          value={deviation?.text ?? null}
          unit={deviation?.unit ?? 'ft'}
          accessibleUnit={deviation?.spokenUnit ?? 'feet'}
          stale={stale}
        />
        <ValueReadout
          label="V/S"
          accessibleLabel="Current vertical speed"
          value={status ? formatVerticalSpeed(status.currentVerticalSpeedFpm) : null}
          unit="fpm"
          stale={stale}
        />
        <ValueReadout
          label="PATH V/S"
          accessibleLabel="Vertical speed along the path"
          value={
            status?.pathVerticalSpeedFpm == null
              ? null
              : formatVerticalSpeed(status.pathVerticalSpeedFpm)
          }
          unit="fpm"
          stale={stale}
        />
      </div>
      {next && live ? (
        <div
          className={mergeClasses(
            styles.next,
            next.requiredVerticalSpeedFpm !== null &&
              next.requiredVerticalSpeedFpm < -3_000 &&
              styles.caution,
          )}
        >
          NEXT CONSTRAINT: {next.ident} {formatAltitudeConstraint(next.constraint)}{' '}
          {next.distanceNm.toFixed(0)} NM
          {next.requiredVerticalSpeedFpm !== null
            ? ` · REQ V/S ${formatVerticalSpeed(next.requiredVerticalSpeedFpm)} fpm · FPA ${next.requiredFlightPathAngleDeg.toFixed(1)}°`
            : ''}
        </div>
      ) : null}
    </div>
  );
}
