import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { PANEL_SEAM } from '@remote-cockpit/ui';
import { useCardCameraFollow } from '../hooks/use-camera';
import { FitHeight } from '../../../shared/components/FitHeight';
import { useCapability, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import type { OverheadTab } from '../models/overhead-tabs';
import { domeLight } from '../models/panels';
import { CameraShortcut } from './CameraShortcut';
import { CardCameraContext } from './card-camera-context';
import { ControlsUnavailable } from './ControlsUnavailable';
import { GuardDialog } from './GuardDialog';
import { OverheadGroup } from './OverheadGroup';
import { useControlStyles } from './control-styles';
import {
  CardDensityContext,
  InPanelMaterial,
  PanelFrame,
  PanelMaterial,
} from '../../../shared/components/Card';

const useStyles = makeStyles({
  /**
   * On the top-right card's corner, above a side legend's printed line (OVHD cards carry no camera
   * keys of their own): its own row cost 48 px, the difference between fitting a 700 px screen or not.
   * Placed where a card header's camera key sits (FIRE/FUEL's ADIRS card, the other sections).
   */
  camera: {
    position: 'absolute',
    zIndex: 1,
    // Inside the frame's seam, then where it sat on the card.
    top: `calc(${PANEL_SEAM} + ${tokens.spacingVerticalM} + ${tokens.strokeWidthThin})`,
    right: `calc(${PANEL_SEAM} + ${tokens.spacingHorizontalM} + ${tokens.strokeWidthThin})`,
    display: 'flex',
  },
  /**
   * Over a side legend (ELEC/AIR): where ELEC's schematic goes compact (card under 46rem), its
   * keys fill the card's top row and the saved-view chips would cover their names: the camera keys
   * take a row of their own there.
   */
  cameraOverLegend: {
    '@container (max-width: 52rem)': {
      position: 'static',
      gridColumn: '1 / -1',
      justifySelf: 'end',
    },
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
  // The page's one camera shortcut (views saved for the whole OVHD section): in the ADIRS card's
  // header on FIRE/FUEL, where it has room; floating over the top-right card elsewhere.
  const inAdirs = group === 'adirs' && can('overhead');
  const camera = <CameraShortcut card={OVERHEAD_CARD} title="OVHD" />;

  return (
    <FitHeight>
      <CardDensityContext.Provider value="compact">
        {/* Every OVHD card in the overhead's paint, lettering and fasteners, set in its frame
            and lit as one: by day, or by the DOME light at night. */}
        <PanelMaterial
          texture="a320"
          integral={systems.panelLights.ovhdInteg}
          dome={domeLight(systems.lighting.dome)}
        >
          <PanelFrame
            className={mergeClasses(control.overheadGroup, control.compactCards)}
            onClickCapture={follow}
          >
            {inAdirs ? null : (
              <InPanelMaterial
                className={mergeClasses(
                  styles.camera,
                  group === 'elecAir' && styles.cameraOverLegend,
                )}
              >
                {camera}
              </InPanelMaterial>
            )}
            <CardCameraContext.Provider value={false}>
              <OverheadGroup
                tab={group}
                systems={systems}
                commands={commands}
                can={can}
                {...(inAdirs ? { camera } : {})}
              />
            </CardCameraContext.Provider>
            <GuardDialog commands={commands} />
          </PanelFrame>
        </PanelMaterial>
      </CardDensityContext.Provider>
    </FitHeight>
  );
}
