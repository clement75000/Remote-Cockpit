import { makeStyles, mergeClasses, tokens } from '@fluentui/react-components';
import { PanelMaterial } from '../../../shared/components/Card';
import { FitHeight } from '../../../shared/components/FitHeight';
import { useAutoflight, useSystems } from '../hooks/use-cockpit';
import { useFlightDeckCommands } from '../hooks/use-flight-deck-commands';
import { EFIS_SIDES } from '../models/efis';
import { ControlsUnavailable } from './ControlsUnavailable';
import { DisplayBrightnessPanel } from './DisplayBrightnessPanel';
import { EcamPanel } from './EcamPanel';
import { EfisPanel } from './EfisPanel';
import { PanelLightingPanel } from './PanelLightingPanel';
import { RadarPanel } from './RadarPanel';
import { useControlStyles } from './control-styles';

const useStyles = makeStyles({
  page: {
    containerType: 'inline-size',
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalM,
  },
  /**
   * The pedestal cards under the EFIS panels. Narrow: one column, radar first. From 60rem: two
   * columns (WX RADAR over DISPLAY BRIGHTNESS, ECAM over PANEL LIGHTING). From 80rem: three
   * (WX RADAR over PANEL LIGHTING, ECAM, DISPLAY BRIGHTNESS), so the page fits one screen. Each
   * card stretches to its row, so a short card beside a taller column leaves no gap under it.
   */
  lower: {
    display: 'grid',
    gap: tokens.spacingHorizontalM,
    alignItems: 'stretch',
    gridTemplateColumns: 'minmax(0, 1fr)',
    gridTemplateAreas: '"radar" "lighting" "brightness" "ecam"',
    '@container (min-width: 60rem)': {
      gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1.15fr)',
      gridTemplateAreas: '"radar ecam" "brightness lighting"',
    },
    '@container (min-width: 80rem)': {
      gridTemplateColumns: 'minmax(0, 36fr) minmax(0, 43fr) minmax(0, 20fr)',
      gridTemplateAreas: '"radar ecam brightness" "lighting ecam brightness"',
    },
  },
  /** A cell whose card takes the cell's full height. */
  cell: { display: 'grid', minWidth: 0 },
  radar: { gridArea: 'radar' },
  lighting: { gridArea: 'lighting' },
  brightness: { gridArea: 'brightness' },
  ecam: { gridArea: 'ecam' },
});

/** Flight Deck › EFIS: both EFIS control panels (baro, FD / LS, ND keys and knobs), weather radar, the ECAM control panel, display brightness and panel lighting knobs. */
export function EfisPage() {
  const styles = useStyles();
  const control = useControlStyles();
  const systems = useSystems().data;
  const flightDirector = useAutoflight().data?.flightDirector ?? null;
  const commands = useFlightDeckCommands();
  if (!systems) return <ControlsUnavailable />;

  return (
    <FitHeight>
      {/* The glareshield's EFIS panels and the pedestal's: the overhead's paint, lettering lit
          by the main panel and pedestal integral lighting. */}
      <PanelMaterial texture="a320" integral={systems.panelLights.integMainPanel}>
        <div className={styles.page}>
          <div className={control.efisPanels}>
            {EFIS_SIDES.map(({ id, label, name }) => (
              <EfisPanel
                key={id}
                side={id}
                title={label}
                owner={name}
                efis={systems.efis[id]}
                simQnh={systems.simQnh}
                flightDirector={flightDirector}
                commands={commands}
              />
            ))}
          </div>
          <div className={styles.lower}>
            <div className={mergeClasses(styles.cell, styles.radar)}>
              <RadarPanel radar={systems.radar} commands={commands} />
            </div>
            <div className={mergeClasses(styles.cell, styles.lighting)}>
              <PanelLightingPanel values={systems.panelLights} commands={commands} />
            </div>
            <div className={mergeClasses(styles.cell, styles.brightness)}>
              <DisplayBrightnessPanel displays={systems.displays} commands={commands} />
            </div>
            <div className={mergeClasses(styles.cell, styles.ecam)}>
              <EcamPanel
                displays={systems.displays}
                lights={systems.ecamLights}
                commands={commands}
              />
            </div>
          </div>
        </div>
      </PanelMaterial>
    </FitHeight>
  );
}
