import type { ReactElement } from 'react';
import {
  Button,
  Menu,
  MenuItemCheckbox,
  MenuList,
  MenuPopover,
  MenuTrigger,
  makeStyles,
  mergeClasses,
  tokens,
} from '@fluentui/react-components';
import {
  Add20Regular,
  Airplane20Regular,
  ArrowUpRight20Regular,
  Branch20Regular,
  CircleMultipleConcentric20Regular,
  Building20Regular,
  CompassNorthwest20Regular,
  Flowchart20Regular,
  Map20Regular,
  PeopleCommunity20Regular,
  Radar20Regular,
  Tag20Regular,
  Layer20Regular,
  Navigation20Regular,
  Subtract20Regular,
} from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import { ZOOM_PRESETS, type MapOrientation } from '../models/map-camera';
import {
  MAP_LAYER_GROUPS,
  type MapLayerGroup,
  type MapLayerVisibility,
} from '../models/map-layers';
import { RecenterKey } from './RecenterKey';
import { useMapControlStyles } from './map-control-styles';

const LAYER_ICONS: Readonly<Record<MapLayerGroup, ReactElement>> = {
  basemap: <Map20Regular />,
  airport: <Building20Regular />,
  airportLabels: <Tag20Regular />,
  flightPlan: <Flowchart20Regular />,
  taxiRoute: <Branch20Regular />,
  traffic: <Airplane20Regular />,
  networkTraffic: <PeopleCommunity20Regular />,
  atcCoverage: <Radar20Regular />,
  trackVector: <ArrowUpRight20Regular />,
  rangeRings: <CircleMultipleConcentric20Regular />,
};

const useStyles = makeStyles({
  presets: { display: 'flex', flexDirection: 'column', gap: tokens.spacingVerticalXS },
  layerPopover: { padding: tokens.spacingVerticalXXS, minWidth: '200px' },
  // Compact rows that still meet the minimum touch target, with a larger, bolder label.
  layerItem: {
    minHeight: touchTarget.minimum,
    paddingBlock: 0,
    gap: tokens.spacingHorizontalS,
    fontSize: tokens.fontSizeBase400,
    fontWeight: tokens.fontWeightSemibold,
  },
});

export interface MapControlsProps {
  readonly orientation: MapOrientation;
  readonly onToggleOrientation: () => void;
  readonly follow: boolean;
  readonly onRecenter: () => void;
  readonly onZoomIn: () => void;
  readonly onZoomOut: () => void;
  readonly onZoomTo: (zoom: number) => void;
  /** GATE / TAXI / RWY presets: on the airport diagram only. */
  readonly presets: boolean;
  readonly layers: MapLayerVisibility;
  readonly onLayerChange: (group: MapLayerGroup, visible: boolean) => void;
}

/** Large, always-reachable map controls (NFR-05), with one-touch zoom presets. */
export function MapControls(props: MapControlsProps) {
  const styles = useStyles();
  const keys = useMapControlStyles();
  const trackUp = props.orientation === 'trackUp';
  return (
    <>
      {props.follow ? null : <RecenterKey onRecenter={props.onRecenter} />}
      <div
        className={keys.root}
        role="toolbar"
        aria-label="Map controls"
        aria-orientation="vertical"
      >
        {props.presets ? (
          <div className={styles.presets}>
            {ZOOM_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                className={keys.button}
                aria-label={preset.name}
                onClick={() => {
                  props.onZoomTo(preset.zoom);
                }}
              >
                {preset.label}
              </Button>
            ))}
          </div>
        ) : null}
        <Button
          className={keys.button}
          icon={<Add20Regular />}
          aria-label="Zoom in"
          onClick={props.onZoomIn}
        />
        <Button
          className={keys.button}
          icon={<Subtract20Regular />}
          aria-label="Zoom out"
          onClick={props.onZoomOut}
        />
        <Button
          className={mergeClasses(keys.button, keys.labelled)}
          icon={trackUp ? <Navigation20Regular /> : <CompassNorthwest20Regular />}
          aria-label={trackUp ? 'Track up, switch to north up' : 'North up, switch to track up'}
          title={trackUp ? 'TRK UP' : 'N UP'}
          onClick={props.onToggleOrientation}
        >
          {trackUp ? 'TRK' : 'N'}
        </Button>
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
            <Button className={keys.button} icon={<Layer20Regular />} aria-label="Map layers" />
          </MenuTrigger>
          <MenuPopover className={styles.layerPopover}>
            <MenuList aria-label="Map layers">
              {MAP_LAYER_GROUPS.map((group) => (
                <MenuItemCheckbox
                  key={group.id}
                  className={styles.layerItem}
                  icon={LAYER_ICONS[group.id]}
                  name="layers"
                  value={group.id}
                >
                  {group.label}
                </MenuItemCheckbox>
              ))}
            </MenuList>
          </MenuPopover>
        </Menu>
      </div>
    </>
  );
}
