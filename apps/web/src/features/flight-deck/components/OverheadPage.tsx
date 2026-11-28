import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { useCardCameraFollow } from '../hooks/use-camera';
import { FitHeight } from '../../../shared/components/FitHeight';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import type { OverheadTab } from '../models/overhead-tabs';
import { CameraShortcut } from './CameraShortcut';
import { CardCameraContext } from './card-camera-context';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { OverheadGroup } from './OverheadGroup';
import { useControlStyles } from './control-styles';
import {
  CardDensityContext,
  InPanelMaterial,
  PanelMaterial,
} from '../../../shared/components/Card';

const useStyles = makeStyles({
  group: { position: 'relative' },
  /**
   * On the header line of the top-right card, as the card camera keys sit on other pages (OVHD
   * cards carry none): its own row cost 48 px, the difference between fitting a 700 px screen or not.
   */
  camera: {
    position: 'absolute',
    zIndex: 1,
    top: `calc(${tokens.spacingVerticalS} + ${tokens.strokeWidthThin})`,
    right: `calc(${tokens.spacingHorizontalM} + ${tokens.strokeWidthThin})`,
    display: 'flex',
  },
});

/** Where the OVHD section's camera views are saved: one set for all its pages and cards. */
const OVERHEAD_CARD = 'overhead-page';

export interface OverheadPageProps {
  /** The overhead group this page shows (one OVHD page key each). */
  readonly group: OverheadTab;
}

/**
 * OVHD section page: one group of the A320 overhead (ADIRS, FIRE, HYD/FUEL, ELEC, AIR), sized to
 * fit one screen. Panels keep their overhead order; pushbuttons are lit exactly as the aircraft
 * lights them. One camera shortcut serves the whole section; the cards carry none.
 */
export function OverheadPage({ group }: OverheadPageProps) {
  const control = useControlStyles();
  const styles = useStyles();
  const follow = useCardCameraFollow(OVERHEAD_CARD);
  const systems = useSystems().data;
  const can = useCapability();
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <FitHeight>
      <CardDensityContext.Provider value="compact">
        {/* Every OVHD card in the overhead's paint, lettering and fasteners. */}
        <PanelMaterial texture="a320" integral={systems.panelLights.ovhdInteg}>
          <div
            className={mergeClasses(control.overheadGroup, control.compactCards, styles.group)}
            onClickCapture={follow}
          >
            <InPanelMaterial className={styles.camera}>
              <CameraShortcut card={OVERHEAD_CARD} title="OVHD" />
            </InPanelMaterial>
            <CardCameraContext.Provider value={false}>
              <OverheadGroup tab={group} systems={systems} commands={commands} can={can} />
            </CardCameraContext.Provider>
            <GuardDialog
              request={commands.guardRequest}
              onConfirm={commands.confirmGuard}
              onCancel={commands.cancelGuard}
            />
          </div>
        </PanelMaterial>
      </CardDensityContext.Provider>
    </FitHeight>
  );
}
