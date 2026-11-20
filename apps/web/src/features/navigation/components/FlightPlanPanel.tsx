import {
  Body1,
  Button,
  Caption1,
  Card,
  Field,
  Input,
  Subtitle2,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import { useRef, useState, type ChangeEvent, type SyntheticEvent } from 'react';
import { aviationVars, touchTarget } from '@remote-cockpit/ui';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import {
  SEGMENT_LABEL,
  formatAltitude,
  formatConstraint,
  formatDuration,
} from '../models/flight-plan-format';
import {
  useFlightPlan,
  useFlightPlanImports,
  useFlightPlanProgress,
} from '../hooks/use-flight-plan';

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
  summary: {
    display: 'grid',
    gridTemplateColumns: 'repeat(auto-fill, minmax(10em, 1fr))',
    gap: `${tokens.spacingVerticalXS} ${tokens.spacingHorizontalL}`,
  },
  tableWrap: { maxHeight: '22em', overflowY: 'auto' },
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
export function FlightPlanPanel() {
  const styles = useStyles();
  const plan = useFlightPlan().data ?? null;
  const progress = useFlightPlanProgress();
  const { simBrief, planFile, clear } = useFlightPlanImports();
  const pilot = usePreferencesStore((s) => s.simBriefPilot);
  const setPilot = usePreferencesStore((s) => s.setSimBriefPilot);
  const [draft, setDraft] = useState(pilot);
  const fileInput = useRef<HTMLInputElement>(null);

  const loadSimBrief = (event: SyntheticEvent) => {
    event.preventDefault();
    const value = draft.trim();
    if (!value) return;
    setPilot(value);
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
    <Card className={styles.root} aria-labelledby="flight-plan-title">
      <Subtitle2 as="h2" id="flight-plan-title">
        Flight plan
      </Subtitle2>
      <form className={styles.row} onSubmit={loadSimBrief} aria-label="Load flight plan">
        <Field className={styles.field} label="SimBrief username or pilot ID">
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
        <Button
          className={styles.button}
          type="submit"
          appearance="primary"
          disabled={pending || !draft.trim()}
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
          <div className={styles.tableWrap}>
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
                  return (
                    <tr
                      key={`${String(index)}-${leg.to.ident}`}
                      className={mergeClasses(flown && styles.flown, isActive && styles.active)}
                      aria-current={isActive ? 'step' : undefined}
                    >
                      <th
                        className={mergeClasses(styles.td, isActive && styles.managed)}
                        scope="row"
                      >
                        {leg.to.ident}
                      </th>
                      <td className={styles.td}>{leg.via ?? 'DCT'}</td>
                      <td className={styles.td}>{SEGMENT_LABEL[leg.segment]}</td>
                      <td className={styles.td}>{String(leg.courseTrue).padStart(3, '0')}°T</td>
                      <td className={styles.td}>
                        {isActive ? active.distanceToNextNm.toFixed(1) : leg.distanceNm.toFixed(0)}
                      </td>
                      <td className={styles.td}>
                        {leg.constraints.length > 0 ? (
                          <span className={styles.managed}>
                            {leg.constraints.map(formatConstraint).join(' ')}
                          </span>
                        ) : (
                          formatAltitude(leg.plannedAltitudeFt)
                        )}
                      </td>
                    </tr>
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
            Source: {plan.source === 'simbrief' ? 'SimBrief OFP' : 'MSFS flight plan file'}, loaded{' '}
            {new Date(plan.importedAt).toLocaleString()}. Not synchronised with the aircraft FMS.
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
