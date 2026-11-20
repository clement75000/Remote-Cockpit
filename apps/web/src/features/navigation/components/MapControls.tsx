import { Button, makeStyles, tokens } from '@fluentui/react-components';
import {
  Add24Regular,
  CompassNorthwest24Regular,
  Navigation24Regular,
  Subtract24Regular,
  Target24Regular,
} from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import type { MapOrientation } from '../models/map-camera';

const useStyles = makeStyles({
  root: {
    position: 'absolute',
    top: tokens.spacingVerticalM,
    right: tokens.spacingHorizontalM,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
  },
  button: {
    minWidth: touchTarget.standard,
    minHeight: touchTarget.standard,
    boxShadow: tokens.shadow8,
  },
});

export interface MapControlsProps {
  readonly orientation: MapOrientation;
  readonly onToggleOrientation: () => void;
  readonly follow: boolean;
  readonly onRecenter: () => void;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
}

/** Large, always-reachable map controls (NFR-05). */
export function MapControls(props: MapControlsProps) {
  const styles = useStyles();
  const trackUp = props.orientation === 'trackUp';
  return (
    <div
      className={styles.root}
      role="toolbar"
      aria-label="Map controls"
      aria-orientation="vertical"
    >
      <Button
        className={styles.button}
        icon={trackUp ? <Navigation24Regular /> : <CompassNorthwest24Regular />}
        aria-label={trackUp ? 'Track up, switch to north up' : 'North up, switch to track up'}
        title={trackUp ? 'TRK UP' : 'N UP'}
        onClick={props.onToggleOrientation}
      >
        {trackUp ? 'TRK' : 'N'}
      </Button>
      {props.follow ? null : (
        <Button
          className={styles.button}
          appearance="primary"
          icon={<Target24Regular />}
          aria-label="Recenter on aircraft"
          onClick={props.onRecenter}
        />
      )}
      <Button
        className={styles.button}
        icon={<Add24Regular />}
        aria-label="Zoom in"
        onClick={props.onZoomIn}
      />
      <Button
        className={styles.button}
        icon={<Subtract24Regular />}
        aria-label="Zoom out"
        onClick={props.onZoomOut}
      />
    </div>
  );
}
