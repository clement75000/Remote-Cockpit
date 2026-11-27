import { Body1, makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import type { FlightPlan, Ofp } from '@remote-cockpit/domain';
import { aviationVars } from '@remote-cockpit/ui';
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { SimBriefLoadBar, useFlightPlan } from '../../navigation';
import {
  formatDuration,
  formatUtc,
  formatWindComponent,
  fuelRows,
  weightRows,
} from '../models/ofp-view';
import { useEfbStyles } from './efb-styles';
import { FigureList } from './FigureList';

const useStyles = makeStyles({
  table: { borderCollapse: 'collapse', fontFamily: tokens.fontFamilyMonospace },
  cell: { padding: `${tokens.spacingVerticalXXS} ${tokens.spacingHorizontalS}`, textAlign: 'end' },
  head: { color: tokens.colorNeutralForeground3, fontWeight: tokens.fontWeightRegular },
  over: { color: aviationVars.avWarning, fontWeight: tokens.fontWeightBold },
});

function WeightTable({ weights }: { readonly weights: Ofp['weights'] }) {
  const styles = useStyles();
  const unit = usePreferencesStore((state) => state.massUnit);
  const rows = weightRows(weights, unit);
  if (rows.length === 0) return <Body1>No weights in the OFP.</Body1>;
  const head = mergeClasses(styles.cell, styles.head);
  return (
    <table className={styles.table}>
      <thead>
        <tr>
          <th className={head} scope="col">
            Weight
          </th>
          <th className={head} scope="col">
            Planned
          </th>
          <th className={head} scope="col">
            Max
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.label}>
            <th className={head} scope="row">
              {row.label}
            </th>
            <td className={mergeClasses(styles.cell, row.over && styles.over)}>
              {row.over ? `${row.planned} (over max)` : row.planned}
            </td>
            <td className={styles.cell}>{row.max}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function OfpCards({ plan, ofp }: { readonly plan: FlightPlan; readonly ofp: Ofp }) {
  const styles = useEfbStyles();
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const weather: [string, Ofp['originWeather']][] = [
    [plan.origin.icao, ofp.originWeather],
    [plan.destination.icao, ofp.destinationWeather],
  ];
  if (plan.alternate) weather.push([plan.alternate.icao, ofp.alternateWeather]);
  const aircraft = [ofp.aircraftIcao, ofp.registration].filter((part) => part !== null);
  return (
    <div className={styles.grid}>
      <Card
        as="article"
        id="ofp-flight"
        icon="flightPlan"
        titleStyle="sentence"
        title={`${plan.callsign ?? 'Flight'} ${plan.origin.icao}–${plan.destination.icao}`}
      >
        <FigureList
          rows={[
            ['Aircraft', aircraft.length > 0 ? aircraft.join(' · ') : null],
            ['Off block', formatUtc(ofp.scheduledOut)],
            ['On block', formatUtc(ofp.scheduledIn)],
            ['Flight time', formatDuration(ofp.enrouteTimeMin)],
            ['Air distance', ofp.airDistanceNm === null ? null : `${String(ofp.airDistanceNm)} NM`],
            ['Avg wind', formatWindComponent(ofp.avgWindComponentKt)],
            ['Cost index', ofp.costIndex === null ? null : String(ofp.costIndex)],
            ['Alternate', plan.alternate?.icao ?? null],
          ]}
        />
        <p className={styles.raw}>{plan.route}</p>
      </Card>
      <Card
        as="article"
        id="ofp-fuel"
        icon="fuel"
        title="Fuel"
        titleStyle="sentence"
        actions={<UnitSwitch kind="mass" />}
      >
        <FigureList
          rows={fuelRows(ofp.fuel, massUnit).map((row) => [row.label, row.value] as const)}
        />
      </Card>
      <Card
        as="article"
        id="ofp-weights"
        icon="weights"
        title="Weights"
        titleStyle="sentence"
        actions={<UnitSwitch kind="mass" />}
      >
        <WeightTable weights={ofp.weights} />
      </Card>
      <Card
        as="article"
        id="ofp-weather"
        icon="weather"
        title="Planned weather"
        titleStyle="sentence"
      >
        {weather.map(([icao, text]) => (
          <div key={icao}>
            <Body1>{icao}</Body1>
            <p className={styles.raw}>{text.metar ?? 'No METAR in the OFP'}</p>
            {text.taf ? <p className={styles.raw}>{text.taf}</p> : null}
          </div>
        ))}
      </Card>
    </div>
  );
}

/** Ops › OFP: the SimBrief operational flight plan of the active plan. */
export function OfpPage() {
  const styles = useEfbStyles();
  const plan = useFlightPlan().data ?? null;
  return (
    <section className={styles.root} aria-label="Operational flight plan">
      <SimBriefLoadBar />
      {plan?.ofp ? (
        <OfpCards plan={plan} ofp={plan.ofp} />
      ) : (
        <Body1>
          {plan
            ? 'This plan has no OFP: load it from SimBrief to see fuel, weights and planned weather.'
            : 'No flight plan. Load your latest SimBrief OFP.'}
        </Body1>
      )}
    </section>
  );
}
