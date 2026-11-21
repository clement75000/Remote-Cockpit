import type { LayerSpecification } from 'maplibre-gl';
import type { NetworkCoverageDto } from '@remote-cockpit/shared';
import type { BuiltTheme } from '@remote-cockpit/ui';
import { labelImage } from './airport-layers';

/**
 * Online ATC coverage (FR-NET-04): sector outlines of the en-route stations and a circle per
 * staffed approach, faint so the route and traffic stay on top. Labels name the sector and the
 * stations covering it.
 */
export const COVERAGE_SOURCE = 'coverage';

type Position = [number, number];

export interface CoverageFeatureCollection {
  type: 'FeatureCollection';
  features: (
    | {
        type: 'Feature';
        properties: { kind: 'sector' | 'approach' };
        geometry: { type: 'Polygon'; coordinates: Position[][] };
      }
    | {
        type: 'Feature';
        properties: { kind: 'label'; name: string };
        geometry: { type: 'Point'; coordinates: Position };
      }
  )[];
}

export function coverageFeatures(coverage: NetworkCoverageDto | null): CoverageFeatureCollection {
  const features: CoverageFeatureCollection['features'] = [];
  for (const area of coverage?.areas ?? []) {
    for (const ring of area.rings)
      features.push({
        type: 'Feature',
        properties: { kind: area.kind },
        geometry: {
          type: 'Polygon',
          coordinates: [ring.map(([lon, lat]): Position => [lon, lat])],
        },
      });
    if (area.label)
      features.push({
        type: 'Feature',
        properties: { kind: 'label', name: area.callsigns.join(' ') },
        geometry: { type: 'Point', coordinates: [area.label.lon, area.label.lat] },
      });
  }
  return { type: 'FeatureCollection', features };
}

export function coverageLayers(built: BuiltTheme): LayerSpecification[] {
  const { theme, definition } = built;
  return [
    {
      id: 'coverage-fill',
      type: 'fill',
      source: COVERAGE_SOURCE,
      filter: ['!=', ['get', 'kind'], 'label'],
      paint: { 'fill-color': theme.colorBrandForeground1, 'fill-opacity': 0.06 },
    },
    {
      id: 'coverage-line',
      type: 'line',
      source: COVERAGE_SOURCE,
      filter: ['==', ['get', 'kind'], 'sector'],
      paint: { 'line-color': theme.colorBrandForeground1, 'line-opacity': 0.55, 'line-width': 1.5 },
    },
    {
      // Approach coverage is an approximation (a circle): dashed.
      id: 'coverage-approach-line',
      type: 'line',
      source: COVERAGE_SOURCE,
      filter: ['==', ['get', 'kind'], 'approach'],
      paint: {
        'line-color': theme.colorBrandForeground1,
        'line-opacity': 0.55,
        'line-width': 1.5,
        'line-dasharray': [2, 2],
      },
    },
    {
      id: 'coverage-label',
      type: 'symbol',
      source: COVERAGE_SOURCE,
      filter: ['==', ['get', 'kind'], 'label'],
      layout: { 'icon-image': labelImage('coverage', definition.id), 'icon-allow-overlap': false },
    },
  ];
}
