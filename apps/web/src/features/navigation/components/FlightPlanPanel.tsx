import {
  Body1,
  Button,
  Caption1,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { formatAltitude, formatDuration } from '../models/flight-plan-format';
import {
  useFlightPlan,
  useFlightPlanImports,
  useFlightPlanProgress,
  useFmsLink,
} from '../hooks/use-flight-plan';
import { useScrollToActiveLeg } from '../hooks/use-scroll-to-active-leg';
import { Card } from '../../../shared/components/Card';
import { FlightPlanLegs } from './FlightPlanLegs';

const useStyles = makeStyles({
  row: {
    display: 'flex',
    flexWrap: 'wrap',
    alignItems: 'flex-end',
    gap: tokens.spacingHorizontalS,
  },
  field: { flexGrow: 1, minWidth: '12em', maxWidth: '24em' },
  button: { minHeight: touchTarget.standard },
  hiddenInput: { display: 'none' },
  mono: { fontFamily: tokens.fontFamilyMonospace },
  muted: { color: tokens.colorNeutralForeground3 },
  caution: { color: aviationVars.avCaution },
  managed: { color: aviationVars.avManaged },
  normal: { color: aviationVars.avNormal },
  summary: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(10em, 1fr))',
    gap: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalL}`,
  },
  tableWrap: { maxHeight: '22em', overflowY: 'auto' },
  /**
   * Dedicated F-PLN page: the panel takes at least the page and the legs table the remaining
   * height. A minimum, not a fixed height: when the header block (imports, FMS note, summary,
   * route) leaves less than the table's floor, the card grows and the page scrolls instead of the
   * table spilling out of the card.
   */
  fillRoot: { minHeight: '100%', boxSizing: 'border-box' },
  fillTable: {
    maxHeight: 'none',
    flexGrow: 1,
    flexBasis: 0,
    minHeight: '12em',
    // Phones: no scroll box inside the scrolling page; the whole plan in the page's own scroll.
    '@media (max-width: 599px)': { flexBasis: 'auto', minHeight: 'auto', overflowY: 'visible' },
  },
});

/**
 * Flight plan module (FR-NAV-09): load the plan from SimBrief or an MSFS `.pln` file, then read it
 * like the FMS F-PLN page. The active leg comes from the server's sequencing, so every device
 * shows the same one.
 */
export function FlightPlanPanel({ fill = false }: { readonly fill?: boolean } = {}) {
  const styles = useStyles();
  const plan = useFlightPlan().data ?? null;
  const fms = useFmsLink().data ?? null;
  const progress = useFlightPlanProgress();
  const { simBrief, planFile, clear } = useFlightPlanImports();
  const pilot = usePreferencesStore((s) => s.simBriefPilot);
  const setPilot = usePreferencesStore((s) => s.setSimBriefPilot);
  const [draft, setDraft] = useState(pilot);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadSimBrief = (event: SyntheticEvent) => {
    event.preventDefault();
    const value = (pilot || draft).trim();
    if (!value) return;
    if (!pilot) setPilot(value);
    simBrief.mutate(value);
  };
  const loadFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // the same file can be chosen again
    if (!file) return;
    planFile.mutate({ fileName: file.name, content: await file.text() });
  };

  const active = plan && progress?.planId === plan.id ? progress : null;
  const error = simBrief.error ?? planFile.error ?? clear.error;
  const pending = simBrief.isPending || planFile.isPending;
  const legsBox = useRef<HTMLDivElement>(null);
  useScrollToActiveLeg(legsBox, active?.planId ?? null, active?.activeLegIndex ?? null);
  const hasConstraints = plan?.legs.some((leg) => leg.constraints.length > 0) ?? false;

  return (
    <Card
      id="flight-plan-title"
      icon="flightPlan"
      title="Flight plan"
      titleStyle="sentence"
      density="comfortable"
      className={fill ? styles.fillRoot : undefined}
    >
      <form className={styles.row} onSubmit={loadSimBrief} aria-label="Load flight plan">
        {pilot ? (
          <Caption1 className={styles.muted}>
            SimBrief pilot <strong>{pilot}</strong> ·{' '}
            <Link to="/settings/preferences">Change in Settings</Link>
          </Caption1>
        ) : (
          <Field
            className={styles.field}
            label="SimBrief username or pilot ID"
            hint="Saved to Settings › Preferences › Pilot identity."
          >
            <Input
              value={draft}
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              onChange={(_, data) => {
                setDraft(data.value);
              }}
            />
          </Field>
        )}
        <Button
          className={styles.button}
          type="submit"
          appearance="primary"
          disabled={pending || !(pilot || draft).trim()}
        >
          {simBrief.isPending ? 'Loading…' : 'Load latest OFP'}
        </Button>
        <Button
          className={styles.button}
          disabled={pending}
          onClick={() => fileInput.current?.click()}
        >
          {planFile.isPending ? 'Reading…' : 'Open .pln file'}
        </Button>
        <input
          ref={fileInput}
          className={styles.hiddenInput}
          type="file"
          accept=".pln,.PLN"
          aria-label="MSFS flight plan file"
          onChange={(event) => {
            void loadFile(event);
          }}
        />
        {plan ? (
          <Button
            className={styles.button}
            disabled={clear.isPending}
            onClick={() => {
              clear.mutate();
            }}
          >
            Clear plan
          </Button>
        ) : null}
      </form>
      {error ? (
        <Body1 role="alert" className={styles.caution}>
          {error.message}
        </Body1>
      ) : null}
      {fms && fms.status !== 'disabled' ? (
        <Caption1
          block
          role="status"
          className={fms.status === 'connected' ? styles.normal : styles.muted}
        >
          {fms.status === 'connected'
            ? 'FMS link: this is the aircraft MCDU plan. Imports apply only when the FMS cannot be read.'
            : fms.status === 'empty'
              ? 'FMS link: the MCDU has no flight plan, so neither does the app. Enter it in the MCDU (INIT / F-PLN) and it appears here.'
              : `FMS link: ${fms.detail}`}
        </Caption1>
      ) : null}
      {plan?.pendingRevision ? (
        <Caption1 block className={styles.caution}>
          A temporary revision is waiting in the MCDU: it appears here once inserted.
        </Caption1>
      ) : null}

      {plan ? (
        <>
          <div className={styles.summary}>
            <Body1 className={styles.mono}>
              <strong>
                {plan.origin.icao}
                {plan.origin.runway ? `/${plan.origin.runway}` : ''} → {plan.destination.icao}
                {plan.destination.runway ? `/${plan.destination.runway}` : ''}
              </strong>
            </Body1>
            {plan.callsign ? <Body1 className={styles.mono}>{plan.callsign}</Body1> : null}
            <Body1 className={styles.mono}>CRZ {formatAltitude(plan.cruiseAltitudeFt)}</Body1>
            <Body1 className={styles.mono}>{plan.totalDistanceNm.toFixed(0)} NM</Body1>
            {plan.alternate ? (
              <Body1 className={styles.mono}>ALTN {plan.alternate.icao}</Body1>
            ) : null}
            {active ? (
              <Body1 className={mergeClasses(styles.mono, styles.managed)}>
                DTG {active.distanceToDestinationNm.toFixed(0)} NM
              </Body1>
            ) : null}
          </div>
          <Caption1 block className={styles.mono}>
            {[
              plan.sid && `SID ${plan.sid}`,
              plan.star && `STAR ${plan.star}`,
              plan.approach && `APP ${plan.approach}`,
            ]
              .filter(Boolean)
              .join(' · ') || 'No procedures in this plan'}
          </Caption1>
          {plan.route ? (
            <Caption1 block className={mergeClasses(styles.mono, styles.muted)}>
              {plan.route}
            </Caption1>
          ) : null}
          <div ref={legsBox} className={mergeClasses(styles.tableWrap, fill && styles.fillTable)}>
            <FlightPlanLegs
              plan={plan}
              activeLegIndex={active?.activeLegIndex ?? null}
              distanceToNextNm={active?.distanceToNextNm ?? null}
            />
          </div>
          {active?.timeToNextS != null ? (
            <Caption1 block className={styles.muted}>
              Next waypoint in {formatDuration(active.timeToNextS)}
            </Caption1>
          ) : null}
          <Caption1 block className={styles.muted}>
            {hasConstraints
              ? 'Constraints in magenta, planned altitudes otherwise.'
              : 'Altitudes are planned values: this source does not include procedure constraints.'}{' '}
            {plan.source === 'fms'
              ? 'Source: the aircraft FMS (MCDU), followed live.'
              : `Source: ${plan.source === 'simbrief' ? 'SimBrief OFP' : 'MSFS flight plan file'}, loaded ${new Date(plan.importedAt).toLocaleString()}. Not synchronised with the aircraft FMS.`}
          </Caption1>
        </>
      ) : (
        <Caption1 className={styles.muted}>
          No flight plan. Load your latest SimBrief OFP, or an MSFS .pln file (World Map, Little
          Navmap, SimBrief downloads).
        </Caption1>
      )}
    </Card>
  );
}
