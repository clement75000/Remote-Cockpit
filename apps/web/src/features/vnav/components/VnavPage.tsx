import { Badge, Body1, Caption1, makeStyles, shorthands, tokens } from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { useVnav } from '../hooks/use-vnav';
import { NO_PROFILE_TEXT, referenceSummary } from '../models/vnav-view';
import { ConstraintTable } from './ConstraintTable';
import { VerticalProfileChart } from './VerticalProfileChart';
import { VnavReadouts } from './VnavReadouts';
import { IconHeading } from '../../../shared/components/IconHeading';

export interface VnavPageProps {
  /** Whether the active flight plan exists (the profile is derived from it). */
  readonly hasPlan: boolean;
}

const useStyles = makeStyles({
  root: {
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
    height: '100%',
    minHeight: 0,
    overflowY: 'auto',
  },
  header: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: tokens.spacingHorizontalM,
  },
  advisory: { color: aviationVars.avAdvisory, ...shorthands.borderColor(aviationVars.avAdvisory) },
  chart: {
    flexGrow: 1,
    minHeight: '260px',
    border: `${tokens.strokeWidthThin} solid ${tokens.colorNeutralStroke2}`,
    borderRadius: tokens.borderRadiusMedium,
    backgroundColor: tokens.colorNeutralBackground2,
  },
  muted: { color: tokens.colorNeutralForeground3 },
});

/**
 * Navigation › VNAV (W-4, FR-NAV-10..12): the computed vertical profile with TOC/TOD/BOD and the
 * constraints, the aircraft on it, its deviation and the descent advice. Its own page: this is
 * what the pilot watches before and during the descent. Everything is labelled ADVISORY.
 */
export function VnavPage({ hasPlan }: VnavPageProps) {
  const styles = useStyles();
  const { profile, status, stale } = useVnav();
  const reference = profile ? referenceSummary(profile) : null;
  return (
    <section className={styles.root} aria-labelledby="vnav-title">
      <div className={styles.header}>
        <IconHeading icon="vnav" id="vnav-title" variant="subtitle">
          Vertical profile
        </IconHeading>
        <Badge appearance="outline" className={styles.advisory}>
          ADVISORY
        </Badge>
        <Caption1 className={styles.muted}>
          Computed by the app, still air. The aircraft FMS remains the authority.
        </Caption1>
      </div>
      {profile ? (
        <>
          <VnavReadouts profile={profile} status={status} stale={stale} />
          <div className={styles.chart}>
            <VerticalProfileChart profile={profile} status={status} />
          </div>
          {reference ? <Body1>{reference}</Body1> : null}
          <ConstraintTable
            profile={profile}
            aircraftDistanceFromOriginNm={status && !stale ? status.distanceFromOriginNm : null}
          />
        </>
      ) : (
        <Body1>{hasPlan ? NO_PROFILE_TEXT.noProfile : NO_PROFILE_TEXT.noPlan}</Body1>
      )}
    </section>
  );
}
