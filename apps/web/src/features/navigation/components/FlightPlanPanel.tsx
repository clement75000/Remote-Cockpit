import {
  Body1,
  Button,
  Caption1,
  Card,
  Field,
  Input,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { Fragment, useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';
import { Link } from 'react-router';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import {
  SEGMENT_LABEL,
  formatAltitude,
  formatConstraint,
  formatDuration,
  legIdent,
  VECTOR_LEGS,
} from '../models/flight-plan-format';
import {
  useFlightPlan,
  useFlightPlanImports,
  useFlightPlanProgress,
  useFmsLink,
} from '../hooks/use-flight-plan';
import { IconHeading } from '../../../shared/components/IconHeading';

const useStyles = makeStyles({
  root: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM },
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
  separator: {
    textAlign: 'center',
    color: tokens.colorNeutralForeground3,
    letterSpacing: '0.08em',
  },
  missed: { color: tokens.colorNeutralForeground3, fontStyle: 'italic' },
  summary: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(10em, 1fr))',
    gap: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalL}`,
  },
  tableWrap: { maxHeight: '22em', overflowY: 'auto' },
  /** Dedicated F-PLN page: the panel takes the page and the legs table the remaining height. */
  fillRoot: { height: '100%', boxSizing: 'border-box', minHeight: 0 },
  fillTable: { maxHeight: 'none', flexGrow: 1, minHeight: '12em' },
  table: { width: '100%', borderCollapse: 'collapse', fontFamily: tokens.fontFamilyMonospace },
  th: {
    position: 'sticky',
    top: 0,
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
  flown: { color: tokens.colorNeutralForeground3 },
  active: { backgroundColor: tokens.colorNeutralBackground3, fontWeight: tokens.fontWeightBold },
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
  const hasConstraints = plan?.legs.some((leg) => leg.constraints.length > 0) ?? false;

  return (
    <Card
      className={mergeClasses(styles.root, fill && styles.fillRoot)}
      aria-labelledby="flight-plan-title"
    >
      <IconHeading icon="flightPlan" id="flight-plan-title" variant="subtitle">
        Flight plan
      </IconHeading>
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
          <div className={mergeClasses(styles.tableWrap, fill && styles.fillTable)}>
            <table className={styles.table} aria-label="Flight plan legs">
              <thead>
                <tr>
                  <th className={styles.th} scope="col">
                    WPT
                  </th>
                  <th className={styles.th} scope="col">
                    VIA
                  </th>
                  <th className={styles.th} scope="col">
                    SEG
                  </th>
                  <th className={styles.th} scope="col">
                    TRK
                  </th>
                  <th className={styles.th} scope="col">
                    DIST
                  </th>
                  <th className={styles.th} scope="col">
                    ALT
                  </th>
                </tr>
              </thead>
              <tbody>
                {plan.legs.map((leg, index) => {
                  const isActive = active?.activeLegIndex === index;
                  const flown = active !== null && index < active.activeLegIndex;
                  const missed = leg.segment === 'missedApproach';
                  const firstMissed = missed && plan.legs[index - 1]?.segment !== 'missedApproach';
                  const vector = leg.legType !== null && VECTOR_LEGS.has(leg.legType);
                  return (
                    <Fragment key={`${String(index)}-${leg.to.ident}`}>
                      {firstMissed ? (
                        <tr>
                          <td className={mergeClasses(styles.td, styles.separator)} colSpan={6}>
                            MISSED APPROACH
                          </td>
                        </tr>
                      ) : null}
                      <tr
                        className={mergeClasses(
                          flown && styles.flown,
                          missed && styles.missed,
                          isActive && styles.active,
                        )}
                        aria-current={isActive ? 'step' : undefined}
                      >
                        <th
                          className={mergeClasses(styles.td, isActive && styles.managed)}
                          scope="row"
                        >
                          {legIdent(leg.to.ident, leg.legType)}
                        </th>
                        <td className={styles.td}>{leg.via ?? 'DCT'}</td>
                        <td className={styles.td}>{SEGMENT_LABEL[leg.segment]}</td>
                        <td className={styles.td}>
                          {vector ? '—' : `${String(leg.courseTrue).padStart(3, '0')}°T`}
                        </td>
                        <td className={styles.td}>
                          {isActive
                            ? active.distanceToNextNm.toFixed(1)
                            : leg.distanceNm.toFixed(0)}
                        </td>
                        <td className={styles.td}>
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
                          <td className={mergeClasses(styles.td, styles.separator)} colSpan={6}>
                            — F-PLN DISCONTINUITY —
                          </td>
                        </tr>
                      ) : null}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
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
