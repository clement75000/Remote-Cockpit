import { Body1, Caption1 } from '@fluentui/react-components';
import { StatusLight } from '@remote-cockpit/ui';
import type { NetworkMemberDto } from '@remote-cockpit/shared';
import { formatAltitude, formatHeading, formatSpeed } from '../../../shared/format/aviation-format';
import { connectedFor, sessionSummary, squawkCheck } from '../models/network-view';
import { useOnlineStyles } from './online-styles';
import { IconTile } from '../../../shared/components/IconHeading';

export interface MemberCardProps {
  readonly member: NetworkMemberDto;
  /** XPDR code read back from the aircraft, `null` without one. */
  readonly aircraftTransponder: string | null;
  readonly now: number;
}

const TONE = { normal: 'normal', advisory: 'caution', neutral: 'neutral' } as const;

/** The pilot's own connection: status, callsign, what the network sees, squawk check. */
export function MemberCard({ member, aircraftTransponder, now }: MemberCardProps) {
  const styles = useOnlineStyles();
  const summary = sessionSummary(member);
  const pilot = member.pilot;
  const squawk = squawkCheck(
    summary.flightPlan?.assignedSquawk ?? null,
    aircraftTransponder,
    pilot?.transponder ?? null,
  );
  const profile = member.profile;
  const facts: [string, string][] = [];
  if (pilot) {
    facts.push(
      ['Online for', `${connectedFor(pilot.logonAt, now)} · ${pilot.server}`],
      [
        'Seen at',
        `${formatAltitude(pilot.altitudeFt)} ft · ${formatSpeed(pilot.groundSpeedKt)} kt · ${formatHeading(pilot.headingTrue)}°`,
      ],
    );
  }
  if (member.controller)
    facts.push(['Position', `${member.controller.callsign} ${member.controller.frequency}`]);
  if (profile) {
    const rating = [
      profile.pilotRating,
      profile.atcRating && profile.atcRating !== 'OBS' ? profile.atcRating : null,
    ]
      .filter(Boolean)
      .join(' · ');
    if (rating) facts.push(['Rating', rating]);
    if (profile.pilotHours !== null) facts.push(['Pilot hours', profile.pilotHours.toFixed(1)]);
    const area = [profile.division, profile.region].filter(Boolean).join(' · ');
    if (area) facts.push(['Division', area]);
  }

  return (
    <article className={styles.card} aria-label="Your VATSIM connection">
      <div className={styles.cardHeader}>
        <IconTile icon="pilot" />
        <StatusLight tone={TONE[summary.tone]} label={summary.label} />
        {summary.callsign ? <span className={styles.code}>{summary.callsign}</span> : null}
        <Caption1 className={styles.push}>CID {member.cid}</Caption1>
      </div>
      {member.status === 'offline' ? (
        <Body1>
          The network does not show this CID. Connect with your pilot client (vPilot, xPilot…); this
          page follows you within 15 s.
        </Body1>
      ) : null}
      {facts.length > 0 ? (
        <dl className={styles.facts}>
          {facts.map(([term, value]) => (
            <div key={term} style={{ display: 'contents' }}>
              <dt className={styles.muted}>{term}</dt>
              <dd className={styles.fact}>{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {squawk.status !== 'unassigned' ? (
        <StatusLight
          tone={squawk.status === 'match' ? 'normal' : 'caution'}
          label={
            squawk.status === 'match'
              ? `Squawk ${squawk.assigned ?? ''} set`
              : `Squawk ${squawk.assigned ?? ''} assigned, transponder shows ${squawk.set ?? 'nothing'}`
          }
        />
      ) : null}
    </article>
  );
}
