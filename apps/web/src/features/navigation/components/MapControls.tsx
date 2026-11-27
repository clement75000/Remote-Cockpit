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
  Target24Regular,
} from '@fluentui/react-icons';
import { touchTarget } from '@remote-cockpit/ui';
import { ZOOM_PRESETS, type MapOrientation } from '../models/map-camera';
import {
  MAP_LAYER_GROUPS,
  type MapLayerGroup,
  type MapLayerVisibility,
} from '../models/map-layers';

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

/** Phones and landscape phones: the smallest keys, hugging the edge, so the map stays visible. */
const SMALL = '@media (max-width: 767px), (max-height: 499px)';

const useStyles = makeStyles({
  // Lower right edge: the thumb of a hand holding the tablet (docs/architecture/17 §8.4.1).
  root: {
    position: 'absolute',
    right: tokens.spacingHorizontalS,
    // A bottom sheet over the map (phones) sets how much room it takes. The attribution badge
    // sits left of this column (MapView), so the keys can use the whole edge.
    bottom: `var(--rc-map-bottom, ${tokens.spacingVerticalS})`,
    display: 'flex',
    flexDirection: 'column',
    gap: tokens.spacingVerticalXS,
    // A short map: the column scrolls rather than running off the top.
    maxHeight: `calc(100% - ${tokens.spacingVerticalS} - var(--rc-map-bottom, ${tokens.spacingVerticalS}))`,
    overflowY: 'auto',
    scrollbarWidth: 'none',
  },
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
  // Compact keys that still meet the minimum touch target (NFR-05).
  button: {
    width: touchTarget.minimum,
    minWidth: touchTarget.minimum,
    height: touchTarget.minimum,
    minHeight: touchTarget.minimum,
    paddingInline: 0,
    boxShadow: tokens.shadow8,
    fontFamily: tokens.fontFamilyMonospace,
    fontSize: tokens.fontSizeBase200,
    fontWeight: tokens.fontWeightBold,
  },
  // The orientation key carries a label next to its icon: let it widen.
  labelled: { width: 'auto', paddingInline: tokens.spacingHorizontalXS },
  // After a pan: a large pill at the lower left, away from the zoom keys.
  recenter: {
    position: 'absolute',
    left: tokens.spacingHorizontalM,
    // Above the attribution badge (a pan collapses it to its 24 px info key).
    bottom: `var(--rc-map-bottom, 40px)`,
    minHeight: touchTarget.standard,
    paddingInline: tokens.spacingHorizontalL,
    borderRadius: tokens.borderRadiusCircular,
    [SMALL]: {
      left: tokens.spacingHorizontalS,
      minHeight: touchTarget.minimum,
    },
    boxShadow: tokens.shadow16,
    fontFamily: tokens.fontFamilyMonospace,
    fontWeight: tokens.fontWeightBold,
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
  const trackUp = props.orientation === 'trackUp';
  return (
    <>
      {props.follow ? null : (
        <Button
          className={styles.recenter}
          appearance="primary"
          icon={<Target24Regular />}
          aria-label="Recenter on aircraft"
          onClick={props.onRecenter}
        >
          RECENTER
        </Button>
      )}
      <div
        className={styles.root}
        role="toolbar"
        aria-label="Map controls"
        aria-orientation="vertical"
      >
        {props.presets ? (
          <div className={styles.presets}>
            {ZOOM_PRESETS.map((preset) => (
              <Button
                key={preset.id}
                className={styles.button}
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
          className={styles.button}
          icon={<Add20Regular />}
          aria-label="Zoom in"
          onClick={props.onZoomIn}
        />
        <Button
          className={styles.button}
          icon={<Subtract20Regular />}
          aria-label="Zoom out"
          onClick={props.onZoomOut}
        />
        <Button
          className={mergeClasses(styles.button, styles.labelled)}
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
            <Button className={styles.button} icon={<Layer20Regular />} aria-label="Map layers" />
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
