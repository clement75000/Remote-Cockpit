import { makeStyles, tokens } from '@fluentui/react-components';
import { useRef, useState } from 'react';
import type { FcuKnob } from '@remote-cockpit/domain';
import { AnnunciatorButton } from '@remote-cockpit/ui';
import { useAircraftState } from '../../../shared/api/use-telemetry-queries';
import { MEDIA, useMediaQuery } from '../../../shared/hooks/use-media-query';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { useAutoflight, useCapability, useCommandLog, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { useCardCameraFollow } from '../hooks/use-camera';
import { annunciator, latestExecution } from '../models/command-lifecycle';
import {
  AUTOFLIGHT_BUTTONS,
  CRITICAL_BUTTONS,
  acceleratedDelta,
  buttonArmed,
  buttonLegend,
  buttonLit,
  commandValue,
  fcuWindows,
  stepCommand,
  type FcuWindowView,
} from '../models/fcu';
import { CameraShortcut } from './CameraShortcut';
import { CommandStatus } from './CommandStatus';
import { ControlsUnavailable } from './ControlsUnavailable';
import { FcuKnobPanel } from './FcuKnobPanel';
import { FcuModeRow } from './FcuModeRow';
import { FcuWindow } from './FcuWindow';
import { GuardDialog } from './GuardDialog';
import { MasterLights } from './MasterLights';
import { MASTER_LIGHT_KEYS, masterTarget } from '../models/master-lights';
import { PanelMaterial, PanelSurface } from '../../../shared/components/Card';

const useStyles = makeStyles({
  root: {
    position: 'relative',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
  },
  // The glareshield, left to right, on one row from tablets up (docs/architecture/17 §8.2.1).
  glareshield: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
    '@media (min-width: 900px)': {
      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr) minmax(0, 1.2fr) minmax(0, 1fr)',
    },
  },
  autoflight: {
    display: 'grid',
    gap: tokens.spacingHorizontalS,
    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
    '@media (min-width: 600px)': { gridTemplateColumns: 'repeat(6, minmax(0, 1fr))' },
  },
  status: { minHeight: '20px' },
  /**
   * From tablets up, in the middle of the mode row, between FD · LS and the FCU's toggles: its own
   * row cost the autoflight keys their place on screen. On phones, its own row.
   */
  camera: {
    display: 'flex',
    justifyContent: 'flex-end',
    '@media (min-width: 600px)': {
      position: 'absolute',
      zIndex: 1,
      top: `calc(${tokens.spacingHorizontalM} + ${tokens.strokeWidthThin})`,
      left: '50%',
      transform: 'translateX(-50%)',
    },
  },
});

/** Each control the status line can speak for: its targets and spoken name. */
interface StatusSource {
  readonly targets: readonly string[];
  readonly label: string;
}

const RECENT_MS = 1_500;
/** Where the FCU page's camera views are saved. */
const FCU_CARD = 'fcu-page';

/** Flight › FCU (FR-FD-01/02, docs/architecture/17 §8.2): the glareshield, left to right. */
export function FcuPage() {
  const styles = useStyles();
  const follow = useCardCameraFollow(FCU_CARD);
  const autoflight = useAutoflight().data;
  const systems = useSystems().data ?? null;
  const position = useAircraftState().data?.position;
  const log = useCommandLog().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  const phone = useMediaQuery(MEDIA.phone);
  const haptics = usePreferencesStore((state) => state.haptics);
  const [knob, setKnob] = useState<FcuKnob>('altitude');
  // By window label too: a V/S just sent is no base for an angle, nor a speed for a Mach number.
  const sent = useRef(new Map<string, { readonly value: number; readonly at: number }>());
  if (!autoflight) return <ControlsUnavailable />;

  const fcu = can('fcu');
  const views = fcu ? fcuWindows(autoflight, position) : [];
  const step = (view: FcuWindowView, delta: number, accelerated: boolean) => {
    const window = `${view.knob} ${view.label}`;
    const recent = sent.current.get(window);
    const justSent = recent && Date.now() - recent.at < RECENT_MS ? recent.value : null;
    const command = stepCommand(
      view.knob,
      acceleratedDelta(view, delta, accelerated),
      autoflight,
      position,
      log,
      justSent,
    );
    const value = commandValue(command);
    if (value !== null) sent.current.set(window, { value, at: Date.now() });
    commands.send(command);
  };
  const push = (view: FcuWindowView) => {
    commands.send({ type: 'fcu.push', knob: view.knob });
  };
  const pull = (view: FcuWindowView) => {
    commands.send({ type: 'fcu.pull', knob: view.knob });
  };
  const buttons = AUTOFLIGHT_BUTTONS.filter(({ button }) => button !== 'fd');
  const sources: readonly StatusSource[] = [
    ...views.map((view) => ({ targets: view.targets, label: view.accessibleLabel })),
    ...AUTOFLIGHT_BUTTONS.map(({ button, accessibleName }) => ({
      targets: [`autoflight.${button}`],
      label: accessibleName,
    })),
    { targets: ['fcu.trkFpa'], label: 'HDG-V/S / TRK-FPA' },
    { targets: ['fcu.altitudeIncrement'], label: 'Altitude increment' },
    { targets: ['efis.capt.ls'], label: 'Captain LS' },
    ...MASTER_LIGHT_KEYS.map(({ id, name }) => ({ targets: [masterTarget(id)], label: name })),
  ];
  // One status line in a fixed place: the control commanded last (a pending one first).
  const latest =
    sources.find((source) => commands.lifecycle(source.targets).status === 'pending') ??
    sources
      .map((source) => ({ source, at: latestExecution(log, source.targets)?.submittedAt ?? -1 }))
      .filter((entry) => entry.at >= 0)
      .toSorted((a, b) => b.at - a.at)[0]?.source;

  return (
    // The glareshield: one panel in the overhead's paint, lettering lit by the main panel and
    // pedestal integral lighting (the aircraft's FCU lighting is not read separately).
    <PanelMaterial texture="a320" integral={systems?.panelLights.integMainPanel ?? null}>
      <PanelSurface className={styles.root} onClickCapture={follow}>
        <div className={styles.camera}>
          <CameraShortcut card={FCU_CARD} title="FCU" />
        </div>
        <FcuModeRow
          autoflight={autoflight}
          systems={systems}
          fcu={fcu}
          efis={can('efis')}
          lifecycle={commands.lifecycle}
          send={commands.send}
          masters={
            systems && can('efis') ? (
              <MasterLights lights={systems.masterLights} commands={commands} />
            ) : null
          }
        />
        {fcu && phone ? (
          <FcuKnobPanel
            views={views}
            selected={knob}
            onSelect={setKnob}
            lifecycle={(view) => commands.lifecycle(view.targets)}
            onStep={step}
            onPush={push}
            onPull={pull}
            haptics={haptics}
          />
        ) : null}
        {fcu && !phone ? (
          <div className={styles.glareshield}>
            {views.map((view) => (
              <FcuWindow
                key={view.knob}
                view={view}
                lifecycle={commands.lifecycle(view.targets)}
                disabled={false}
                haptics={haptics}
                onStep={(delta, accelerated) => {
                  step(view, delta, accelerated);
                }}
                onPush={() => {
                  push(view);
                }}
                onPull={() => {
                  pull(view);
                }}
              />
            ))}
          </div>
        ) : null}
        {can('autopilot') ? (
          <section className={styles.autoflight} aria-label="Autoflight">
            {buttons.map(({ button, label, accessibleName }) => {
              const lit = buttonLit(autoflight, button);
              const shown = annunciator(lit, commands.lifecycle([`autoflight.${button}`]));
              const legend = buttonLegend(autoflight, button);
              return (
                <AnnunciatorButton
                  key={button}
                  label={label}
                  accessibleName={accessibleName}
                  state={shown.state}
                  lit={shown.lit}
                  armed={buttonArmed(autoflight, button)}
                  size={CRITICAL_BUTTONS.has(button) ? 'critical' : 'control'}
                  {...(legend ? { legend } : {})}
                  onPress={() => {
                    commands.send({ type: 'autoflight.set', button, on: !lit });
                  }}
                />
              );
            })}
          </section>
        ) : null}
        <div className={styles.status}>
          {latest ? (
            <CommandStatus lifecycle={commands.lifecycle(latest.targets)} control={latest.label} />
          ) : null}
        </div>
        <GuardDialog commands={commands} />
      </PanelSurface>
    </PanelMaterial>
  );
}
