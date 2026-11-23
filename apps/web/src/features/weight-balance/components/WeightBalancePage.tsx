import { Body1, makeStyles, tokens } from '@fluentui/react-components';
import {
  A320NEO_WEIGHT_BALANCE,
  seatCount,
  weightBalanceDefinitionFor,
} from '@remote-cockpit/performance';
import { useMemo } from 'react';
import { useAircraftIdentity } from '../../../shared/api/use-telemetry-queries';
import { CommandStatus, GuardDialog, useFlightDeckCommands, useSystems } from '../../flight-deck';
import { SimBriefLoadBar, useFlightPlan } from '../../navigation';
import { useAircraftLoad } from '../hooks/use-aircraft-load';
import { envelopeChart } from '../models/envelope-chart';
import {
  aircraftLoadView,
  defaultDraft,
  draftFromPlannedLoad,
  loadsheetCommand,
  loadsheetView,
} from '../models/loadsheet-view';
import { useLoadsheetStore } from '../state/loadsheet-store';
import { AircraftLoadPanel } from './AircraftLoadPanel';
import { CgEnvelopeChart } from './CgEnvelopeChart';
import { LoadEntryPanel } from './LoadEntryPanel';
import { WeightsTable } from './WeightsTable';
import { useWeightBalanceStyles } from './styles';
import { IconHeading } from '../../../shared/components/IconHeading';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

const useStyles = makeStyles({
  root: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'minmax(0, 1fr)',
    alignItems: 'start',
    '@media (min-width: 900px)': { gridTemplateColumns: 'minmax(0, 5fr) minmax(0, 6fr)' },
  },
  wide: { gridColumn: '1 / -1' },
  column: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalM, minWidth: 0 },
});

const TARGET = 'loading.loadsheet';

/** Operations › Weight & Balance (W-5, FR-OPS-01…03): loadsheet, CG envelope, push to the aircraft. */
export function WeightBalancePage() {
  const styles = useStyles();
  const wb = useWeightBalanceStyles();
  const identity = useAircraftIdentity().data ?? null;
  // Plan for the A320neo until an aircraft is detected; an aircraft without data has no page.
  const definition = identity
    ? weightBalanceDefinitionFor(identity.typeId)
    : A320NEO_WEIGHT_BALANCE;
  const stored = useLoadsheetStore((state) => state.draft);
  const { setField, setDraft, clear } = useLoadsheetStore();
  const plannedLoad = useFlightPlan().data?.plannedLoad ?? null;
  const load = useAircraftLoad().data ?? null;
  const loading = useSystems().data?.loading ?? null;
  const commands = useFlightDeckCommands();
  const canBoard = identity?.capabilities.includes('boarding') ?? false;

  const draft = useMemo(
    () => (definition ? (stored ?? defaultDraft(definition)) : null),
    [definition, stored],
  );
  const view = useMemo(
    () => (definition && draft ? loadsheetView(definition, draft) : null),
    [definition, draft],
  );
  const actual = definition && load ? aircraftLoadView(definition, load) : null;
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const geometry = useMemo(
    () =>
      definition && view
        ? envelopeChart(
            definition,
            view.sheet,
            actual ? { weight: actual.grossWeight, cg: actual.grossWeightCg.computed } : null,
            massUnit,
          )
        : null,
    [definition, view, actual, massUnit],
  );

  if (!definition || !draft || !view || !geometry)
    return <Body1>No weight and balance data for this aircraft.</Body1>;

  const lifecycle = commands.lifecycle([TARGET]);
  const reason = !view.sendable
    ? 'The loadsheet breaks a limit: correct it before sending.'
    : lifecycle.status === 'pending'
      ? 'Sending…'
      : null;
  return (
    <div className={styles.root}>
      <div className={styles.wide}>
        <SimBriefLoadBar />
      </div>
      <div className={styles.column}>
        <LoadEntryPanel
          draft={draft}
          seats={seatCount(definition)}
          onChange={(field, value) => {
            setField(draft, field, value);
          }}
          onFromOfp={
            plannedLoad
              ? () => {
                  setDraft(draftFromPlannedLoad(definition, plannedLoad));
                }
              : null
          }
          onClear={clear}
        />
        <WeightsTable view={view} />
      </div>
      <div className={styles.column}>
        <section className={wb.panel} aria-label="CG envelope">
          <div className={wb.header}>
            <IconHeading icon="envelope" className={wb.panelTitle}>
              CG ENVELOPE
            </IconHeading>
            <UnitSwitch kind="mass" />
          </div>
          <CgEnvelopeChart view={view} geometry={geometry} />
        </section>
        <AircraftLoadPanel
          load={actual}
          boarding={loading?.boardingActive ?? false}
          refuelling={loading?.refuelActive ?? false}
          onSend={
            canBoard
              ? () => {
                  commands.send(loadsheetCommand(view.plan, draft));
                }
              : null
          }
          sendDisabledReason={reason}
          commandStatus={<CommandStatus lifecycle={lifecycle} control="Loadsheet" />}
        />
      </div>
      <GuardDialog
        request={commands.guardRequest}
        onConfirm={commands.confirmGuard}
        onCancel={commands.cancelGuard}
      />
    </div>
  );
}
