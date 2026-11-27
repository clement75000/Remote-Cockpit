import { Badge, Caption1 } from '@fluentui/react-components';
import type { NetworkFlightPlanDto } from '@remote-cockpit/shared';
import { cruiseLevel, hhmm } from '../models/network-view';
import { useOnlineStyles } from './online-styles';
import { Card } from '../../../shared/components/Card';

/** The flight plan filed on the network, as ATC sees it. */
export function FiledPlanCard({ plan }: { readonly plan: NetworkFlightPlanDto }) {
  const styles = useOnlineStyles();
  const rows: [string, string | null][] = [
    ['Aircraft', plan.aircraftType],
    ['Alternate', plan.alternate],
    [
      'Cruise',
      [
        cruiseLevel(plan.cruiseAltitude),
        plan.cruiseTasKt === null ? null : `TAS ${String(plan.cruiseTasKt)} kt`,
      ]
        .filter(Boolean)
        .join(' · ') || null,
    ],
    ['Off-block', hhmm(plan.departureTime) === null ? null : `${hhmm(plan.departureTime) ?? ''}Z`],
    ['En route', hhmm(plan.enrouteTime)],
    ['Endurance', hhmm(plan.fuelTime)],
    ['Assigned squawk', plan.assignedSquawk],
  ];
  return (
    <Card
      as="article"
      id="filed-plan-title"
      label="Filed flight plan"
      icon="filedPlan"
      title={`${plan.departure ?? '????'} → ${plan.arrival ?? '????'}`}
      titleStyle="ident"
      tags={<Badge appearance="outline">{plan.flightRules}</Badge>}
      actions={<Caption1>Revision {plan.revision}</Caption1>}
    >
      <dl className={styles.facts}>
        {rows
          .filter((row): row is [string, string] => row[1] !== null)
          .map(([term, value]) => (
            <div key={term} style={{ display: 'contents' }}>
              <dt className={styles.muted}>{term}</dt>
              <dd className={styles.fact}>{value}</dd>
            </div>
          ))}
      </dl>
      <Caption1 className={styles.muted}>Route</Caption1>
      <p className={styles.text}>{plan.route || '—'}</p>
      {plan.remarks ? (
        <>
          <Caption1 className={styles.muted}>Remarks</Caption1>
          <p className={styles.text}>{plan.remarks}</p>
        </>
      ) : null}
    </Card>
  );
}
