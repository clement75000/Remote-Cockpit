import type { LayerSpecification } from 'maplibre-gl';
import { relativeAltitudeLabel, type TrafficTarget } from '@remote-cockpit/domain';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { labelImage } from './airport-layers';

/**
 * Traffic on the moving map: other aircraft as small aircraft symbols rotated to their heading,
 * labelled like a TCAS display: callsign and relative altitude in hundreds of feet with a trend
 * arrow (`AFR1234 +05↑`). Aircraft on the ground show their callsign only.
 */
export const TRAFFIC_SOURCE = 'traffic';
export const trafficIconId = (themeId: string): string => `traffic-icon-${themeId}`;

type Position = [number, number];

export interface TrafficFeatureCollection {
  type: 'FeatureCollection';
  features: {
    type: 'Feature';
    properties: { heading: number; name: string; onGround: boolean };
    geometry: { type: 'Point'; coordinates: Position };
  }[];
}

export function trafficLabel(target: TrafficTarget, ownAltitudeFt: number | null): string {
  const callsign = target.callsign ?? target.aircraftType ?? '';
  if (target.onGround || ownAltitudeFt === null) return callsign;
  return `${callsign} ${relativeAltitudeLabel(target, ownAltitudeFt)}`.trim();
}

export function trafficFeatures(
  targets: readonly TrafficTarget[],
  ownAltitudeFt: number | null,
): TrafficFeatureCollection {
  return {
    type: 'FeatureCollection',
    features: targets.map((target) => ({
      type: 'Feature',
      properties: {
        heading: target.headingTrue,
        name: trafficLabel(target, ownAltitudeFt),
        onGround: target.onGround,
      },
      geometry: { type: 'Point', coordinates: [target.position.lon, target.position.lat] },
    })),
  };
}

export function trafficLayers(built: BuiltTheme): LayerSpecification[] {
  const { definition } = built;
  return [
    {
      id: 'traffic-symbol',
      type: 'symbol',
      source: TRAFFIC_SOURCE,
      layout: {
        'icon-image': trafficIconId(definition.id),
        'icon-size': ['case', ['get', 'onGround'], 0.45, 0.6],
        'icon-rotate': ['get', 'heading'],
        'icon-rotation-alignment': 'map',
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
      },
    },
    {
      id: 'traffic-label',
      type: 'symbol',
      source: TRAFFIC_SOURCE,
      filter: ['!=', ['get', 'name'], ''],
      layout: {
        'icon-image': labelImage('traffic', definition.id),
        'icon-offset': [0, 22],
        'icon-allow-overlap': true,
      },
    },
  ];
}
