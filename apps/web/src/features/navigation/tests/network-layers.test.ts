import { describe, expect, it } from 'vitest';
import type { TrafficTarget } from '@remote-cockpit/domain';
import type { NetworkCoverageDto } from '@remote-cockpit/shared';
import { resolveTheme } from '@remote-cockpit/ui';
import { coverageFeatures, coverageLayers } from '../models/coverage-layers';
import { ALL_LAYERS_VISIBLE, applyLayerVisibility, layerGroupOf } from '../models/map-layers';
import { buildMapStyle } from '../models/map-style';
import { mergeTraffic } from '../models/traffic-merge';

const target = (callsign: string | null, source: TrafficTarget['source']): TrafficTarget => ({
  id: `${source}:${callsign ?? 'x'}`,
  callsign,
  aircraftType: 'A320',
  position: { lat: 49, lon: 2.5 },
  altitudeFt: 5000,
  headingTrue: 90,
  groundSpeedKt: 250,
  verticalSpeedFpm: 0,
  onGround: false,
  source,
});

const COVERAGE: NetworkCoverageDto = {
  updatedAt: 0,
  areas: [
    {
      id: 'LFFF',
      kind: 'sector',
      callsigns: ['LFFF_CTR', 'LFFF_U_CTR'],
      facility: 'CTR',
      name: 'Paris',
      label: { lat: 48.75, lon: 2.33 },
      rings: [
        [
          [0.5, 47.5],
          [4.5, 47.5],
          [4.5, 50],
          [0.5, 47.5],
        ],
      ],
    },
    {
      id: 'LFPG-approach',
      kind: 'approach',
      callsigns: ['LFPG_APP'],
      facility: 'APP',
      name: null,
      label: null,
      rings: [
        [
          [2, 49],
          [3, 49],
          [2, 49],
        ],
      ],
    },
  ],
};

describe('VATSIM traffic on the map', () => {
  it('adds network aircraft the simulator does not show, never the own connection', () => {
    const simulator = [
      target('AFR1234', 'simulator'),
      target('bAw307 ', 'simulator'),
      target(null, 'simulator'),
    ];
    const network = [
      target('BAW307', 'network'),
      target('EZY12AB', 'network'),
      target('DLH1029', 'network'),
    ];
    expect(mergeTraffic(simulator, network, 'DLH1029').map((t) => t.id)).toEqual([
      'simulator:AFR1234',
      'simulator:bAw307 ',
      'simulator:x',
      'network:EZY12AB',
    ]);
    expect(mergeTraffic(simulator, [], null)).toBe(simulator);
    expect(mergeTraffic(simulator, [target('AFR1234', 'network')], null)).toBe(simulator);
  });
});

describe('ATC coverage layer', () => {
  it('draws each area and one label naming its stations', () => {
    const features = coverageFeatures(COVERAGE).features;
    expect(features.map((f) => f.properties.kind)).toEqual(['sector', 'label', 'approach']);
    expect(features[1]).toMatchObject({
      properties: { name: 'LFFF_CTR LFFF_U_CTR' },
      geometry: { coordinates: [2.33, 48.75] },
    });
    expect(coverageFeatures(null).features).toEqual([]);
  });

  it('is part of the map style and of the ATC coverage filter group', () => {
    const built = resolveTheme({ kind: 'preset', id: 'dark' });
    const ids = coverageLayers(built).map((layer) => layer.id);
    expect(ids).toEqual([
      'coverage-fill',
      'coverage-line',
      'coverage-approach-line',
      'coverage-label',
    ]);
    expect(ids.map(layerGroupOf)).toEqual([
      'atcCoverage',
      'atcCoverage',
      'atcCoverage',
      'atcCoverage',
    ]);
    const style = buildMapStyle([], built, { coverage: COVERAGE });
    expect(style.sources.coverage).toMatchObject({ type: 'geojson' });
    const hidden = applyLayerVisibility(coverageLayers(built), {
      ...ALL_LAYERS_VISIBLE,
      atcCoverage: false,
    });
    expect(hidden.every((layer) => layer.layout?.visibility === 'none')).toBe(true);
  });
});
