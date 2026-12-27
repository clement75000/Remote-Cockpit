import { makeStyles, tokens } from '@fluentui/react-components';
import { touchTarget } from '@remote-cockpit/ui';

export const useMapViewStyles = makeStyles({
  // MapLibre's stylesheet forces `position: relative` on the container, so size it in normal
  // flow; the parent frame has an explicit height.
  container: {
    width: '100%',
    height: '100%',
    // MapLibre's attribution control is white by default: follow the theme instead, so it does
    // not glare in Night mode.
    '& .maplibregl-ctrl.maplibregl-ctrl-attrib': {
      backgroundColor: tokens.colorNeutralBackground2,
      color: tokens.colorNeutralForeground2,
    },
    '& .maplibregl-ctrl-attrib a': { color: tokens.colorNeutralForeground2 },
    // Keep the attribution left of the map keys' column (MapControls), never under it. A page
    // with wider keys says how wide.
    '& .maplibregl-ctrl-bottom-right': {
      right: `calc(${tokens.spacingHorizontalS} + var(--rc-map-keys, ${touchTarget.minimum}))`,
    },
  },
  /** The attribution button's icon is a dark image: invert it on dark themes. */
  darkControls: { '& .maplibregl-ctrl-attrib-button': { filter: 'invert(1)' } },
  unsupported: {
    width: '100%',
    height: '100%',
    display: 'grid',
    placeItems: 'center',
    padding: tokens.spacingHorizontalL,
    textAlign: 'center',
    color: tokens.colorNeutralForeground2,
  },
});
