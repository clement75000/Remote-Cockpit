import {
  Button,
  Menu,
  MenuItemCheckbox,
  MenuList,
  MenuPopover,
  MenuTrigger,
  makeStyles,
  tokens,
} from '@fluentui/react-components';
import {
  Add24Regular,
  CompassNorthwest24Regular,
  Layer24Regular,
  Navigation24Regular,
  Subtract24Regular,
  Target24Regular,
} from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import type { MapOrientation } from '../models/map-camera';
import {
  MAP_LAYER_GROUPS,
  type MapLayerGroup,
  type MapLayerVisibility,
} from '../models/map-layers';

const useStyles = makeStyles({
  root: {
    position: 'absolute',
    top: tokens.spacingVerticalM,
    right: tokens.spacingHorizontalM,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalS,
  },
  /** Touch-friendly menu rows. */
  layerItem: { minHeight: touchTarget.standard },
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
  readonly layers: MapLayerVisibility;
  readonly onLayerChange: (group: MapLayerGroup, visible: boolean) => void;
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
      <Menu
        checkedValues={{
          layers: MAP_LAYER_GROUPS.filter((g) => props.layers[g.id]).map((g) => g.id),
        }}
        onCheckedValueChange={(_, data) => {
          for (const group of MAP_LAYER_GROUPS) {
            const visible = data.checkedItems.includes(group.id);
            if (visible !== props.layers[group.id]) props.onLayerChange(group.id, visible);
          }
        }}
      >
        <MenuTrigger disableButtonEnhancement>
          <Button className={styles.button} icon={<Layer24Regular />} aria-label="Map layers" />
        </MenuTrigger>
        <MenuPopover>
          <MenuList aria-label="Map layers">
            {MAP_LAYER_GROUPS.map((group) => (
              <MenuItemCheckbox
                key={group.id}
                className={styles.layerItem}
                name="layers"
                value={group.id}
              >
                {group.label}
              </MenuItemCheckbox>
            ))}
          </MenuList>
        </MenuPopover>
      </Menu>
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
