import type { Map as MapLibreMap } from 'maplibre-gl';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { parseLabelImageId } from '../models/airport-layers';
import { LABEL_PIXEL_RATIO, drawLabel } from './label-icon';
import { OWNSHIP_PIXEL_RATIO, drawOwnshipIcon } from './ownship-icon';

/**
 * Draws the style's icons and labels when MapLibre first needs them. Icon and label ids embed the
 * theme id, so a theme change asks for new images here.
 */
export function resolveMissingImages(map: MapLibreMap, built: () => BuiltTheme): void {
  map.setMissingStyleImageResolver((id) => {
    if (map.hasImage(id)) return;
    const { theme } = built();
    if (id.startsWith('traffic-icon-')) {
      const icon = drawOwnshipIcon({
        fill: theme.avSelected,
        outline: theme.colorNeutralBackground1,
      });
      if (icon) map.addImage(id, icon, { pixelRatio: OWNSHIP_PIXEL_RATIO });
      return;
    }
    const label = parseLabelImageId(id);
    const image = label ? drawLabel(label.style, label.text, theme) : null;
    if (image) map.addImage(id, image, { pixelRatio: LABEL_PIXEL_RATIO });
  });
}
