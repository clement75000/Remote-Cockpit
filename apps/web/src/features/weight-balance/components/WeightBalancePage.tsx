import { Body1, makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';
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
import { envelopeChart, type ChartSize } from '../models/envelope-chart';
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
import { Card } from '../../../shared/components/Card';
import { UnitSwitch } from '../../../shared/components/UnitSwitch';
import { usePreferencesStore } from '../../../shared/state/preferences-store';

/**
 * Narrowest LOAD column that keeps a stepper row on one line: label, two keys of the density's
 * size, the field, the unit, gaps and the card's padding (the keys grow with cockpit density).
 */
const LOAD_COLUMN = `calc(2 * ${touchTarget.standard} + 17rem)`;

const useStyles = makeStyles({
  /** The page's own width decides the layout (container query), not the screen's. */
  frame: { containerType: 'inline-size', height: '100%' },
  /**
   * Narrow: one column, entry first. Medium: loadsheet across, entry beside chart + aircraft.
   * Wide: entry on the left, loadsheet above chart and aircraft; the chart row takes the height
   * left, so the whole page fits one screen and SEND stays in view. Content taller than the
   * screen grows the rows and the page region scrolls. The container ranges never overlap:
   * Griffel orders `@container` rules as strings, not by width.
   */
  root: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    height: '100%',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateAreas: '"bar" "load" "sheet" "chart" "acft"',
    alignContent: 'start',
    alignItems: 'start',
    '@container (min-width: 660px) and (max-width: 999px)': {
      gridTemplateColumns: `minmax(${LOAD_COLUMN}, 1fr) minmax(260px, 1fr)`,
      gridTemplateRows: 'auto auto 1fr auto',
      gridTemplateAreas: '"bar bar" "sheet sheet" "load chart" "load acft"',
      alignItems: 'stretch',
    },
    '@container (min-width: 1000px)': {
      gridTemplateColumns: `minmax(${LOAD_COLUMN}, 4fr) minmax(0, 5fr) minmax(280px, 3fr)`,
      gridTemplateRows: 'auto auto 1fr',
      // The SimBrief bar sits over the loadsheet, so the entry starts at the top.
      gridTemplateAreas: '"load bar bar" "load sheet sheet" "load chart acft"',
      alignItems: 'stretch',
    },
  },
  bar: { gridArea: 'bar', minWidth: 0 },
  load: { gridArea: 'load' },
  sheet: { gridArea: 'sheet' },
  chart: { gridArea: 'chart' },
  acft: { gridArea: 'acft' },
  /** Beside the entry, the chart fills its row (and never shrinks below readable). */
  plot: {
    '@container (min-width: 660px)': {
      aspectRatio: 'auto',
      maxHeight: 'none',
      flexGrow: 1,
      minHeight: '200px',
    },
  },
});

const TARGET = 'loading.loadsheet';

/** Operations › Weight & Balance (W-5, FR-OPS-01…03): loadsheet, CG envelope, push to the aircraft. */
export function WeightBalancePage() {
  const styles = useStyles();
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
  const actual = useMemo(
    () => (definition && load ? aircraftLoadView(definition, load) : null),
    [definition, load],
  );
  const massUnit = usePreferencesStore((state) => state.massUnit);
  const actualPoint = useMemo(
    () => (actual ? { weight: actual.grossWeight, cg: actual.grossWeightCg.computed } : null),
    [actual],
  );
  if (!definition || !draft || !view)
    return <Body1>No weight and balance data for this aircraft.</Body1>;

  // The chart measures its room and asks for its geometry at that size (cheap, pure).
  const geometry = (size: ChartSize) =>
    envelopeChart(definition, view.sheet, actualPoint, massUnit, size);
  const lifecycle = commands.lifecycle([TARGET]);
  const reason = !view.sendable
    ? 'The loadsheet breaks a limit: correct it before sending.'
    : lifecycle.status === 'pending'
      ? 'Sending…'
      : null;
  return (
    <div className={styles.frame}>
      <div className={styles.root}>
        <div className={styles.bar}>
          <SimBriefLoadBar />
        </div>
        <LoadEntryPanel
          className={styles.load}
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
        <WeightsTable className={styles.sheet} view={view} />
        <Card
          className={styles.chart}
          id="cg-envelope-title"
          icon="envelope"
          title="CG ENVELOPE"
          density="comfortable"
          actions={<UnitSwitch kind="mass" />}
        >
          <CgEnvelopeChart className={styles.plot} view={view} geometry={geometry} />
        </Card>
        <AircraftLoadPanel
          className={styles.acft}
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
        <GuardDialog
          request={commands.guardRequest}
          onConfirm={commands.confirmGuard}
          onCancel={commands.cancelGuard}
        />
      </div>
    </div>
  );
}
