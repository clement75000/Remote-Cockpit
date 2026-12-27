import { useState, type ReactNode } from 'react';
import {
  Badge,
  Body1,
  Caption1,
  makeStyles,
  mergeClasses,
  shorthands,
  tokens,
} from '@fluentui/react-components';
import { aviationVars } from '@remote-cockpit/ui';
import { useVnav } from '../hooks/use-vnav';
import { NO_PROFILE_TEXT, describeProfile, referenceSummary } from '../models/vnav-view';
import { ConstraintTable } from './ConstraintTable';
import { VerticalProfileChart } from './VerticalProfileChart';
import { VnavReadouts } from './VnavReadouts';
import { VnavViewSwitch } from './VnavViewSwitch';
import { IconHeading } from '../../../shared/components/IconHeading';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

/** What the page gives the 3D view it shows (the map belongs to `navigation`, ADR-0025). */
export interface Path3dSlot {
  /** What the view shows, in words. */
  readonly description: string;
  /** No usable WebGL: the page goes back to the side view. */
  readonly onUnavailable: () => void;
}

export interface VnavPageProps {
  /** Whether the active flight plan exists (the profile is derived from it). */
  readonly hasPlan: boolean;
  /** The path over the map in 3D; without it the page has the side view only. */
  readonly renderPath3d?: (slot: Path3dSlot) => ReactNode;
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
  /**
   * More height than the chart, but no more than fits under the readouts, so that all the map's
   * keys are in reach; the table follows below. Phones scroll by the readouts beside it.
   */
  map: {
    position: 'relative',
    overflow: 'hidden',
    minHeight: 'clamp(290px, calc(100dvh - 450px), 760px)',
    // The heading takes a second line there.
    '@media (orientation: portrait)': { minHeight: 'clamp(290px, calc(100dvh - 490px), 760px)' },
    '@media (max-width: 599px)': { minHeight: '56dvh' },
    '@media (max-height: 499px)': { minHeight: '260px' },
  },
  muted: { color: tokens.colorNeutralForeground3 },
});

/**
 * Flight › VNAV (W-4, FR-NAV-10..13): the computed vertical profile with TOC/TOD/BOD and the
 * constraints, from the side or over the map in 3D, the aircraft on it, its deviation and the
 * descent advice. Its own page: this is
 * what the pilot watches before and during the descent. Everything is labelled ADVISORY.
 */
export function VnavPage({ hasPlan, renderPath3d }: VnavPageProps) {
  const styles = useStyles();
  const { profile, status, stale } = useVnav();
  const view = usePreferencesStore((s) => s.vnavView);
  const [unavailable, setUnavailable] = useState(false);
  const wants3d = renderPath3d !== undefined && view === '3d';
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
        {renderPath3d ? <VnavViewSwitch /> : null}
      </div>
      {profile ? (
        <>
          <VnavReadouts profile={profile} status={status} stale={stale} />
          {wants3d && unavailable ? (
            <Body1 role="note">
              The 3D view needs WebGL, which this browser or device does not provide. Showing the
              side view.
            </Body1>
          ) : null}
          {wants3d && !unavailable ? (
            <div className={mergeClasses(styles.chart, styles.map)}>
              {renderPath3d({
                description: describeProfile(profile, status),
                onUnavailable: () => {
                  setUnavailable(true);
                },
              })}
            </div>
          ) : (
            <div className={styles.chart}>
              <VerticalProfileChart profile={profile} status={status} />
            </div>
          )}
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
