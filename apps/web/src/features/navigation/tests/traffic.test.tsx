import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { TrafficTarget } from '@remote-cockpit/domain';
import { resolveTheme } from '@remote-cockpit/ui';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { applyServerMessage } from '../../../shared/telemetry/bridge';
import type { MapViewProps } from '../map/MapView';
import { MovingMap } from '../components/MovingMap';
import { ALL_LAYERS_VISIBLE } from '../models/map-layers';
import { buildMapStyle } from '../models/map-style';
import { trafficFeatures, trafficLabel } from '../models/traffic-layers';

vi.mock('../map/MapView', () => ({
  MapView: (props: MapViewProps) => (
    <div
      data-testid="map-view"
      data-traffic={props.traffic?.targets.length ?? 0}
      data-own={String(props.traffic?.ownAltitudeFt ?? '')}
    />
  ),
}));

const TARGET: TrafficTarget = {
  id: 'sim-7',
  callsign: 'AFR1234',
  aircraftType: 'A320',
  position: { lat: 49.1, lon: 2.6 },
  altitudeFt: 6_500,
  headingTrue: 270,
  groundSpeedKt: 210,
  verticalSpeedFpm: 900,
  onGround: false,
  source: 'simulator',
};

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({
    theme: { kind: 'preset', id: 'dark' },
    mapLayers: ALL_LAYERS_VISIBLE,
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('no network in tests'))),
  );
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('traffic on the map', () => {
  it('labels airborne traffic like a TCAS display and ground traffic by callsign', () => {
    expect(trafficLabel(TARGET, 6_000)).toBe('AFR1234 +05↑');
    expect(trafficLabel({ ...TARGET, onGround: true }, 6_000)).toBe('AFR1234');
    expect(trafficLabel({ ...TARGET, callsign: null }, null)).toBe('A320');
    const [feature] = trafficFeatures([TARGET], 6_000).features;
    expect(feature?.properties).toEqual({ heading: 270, name: 'AFR1234 +05↑', onGround: false });
    expect(feature?.geometry.coordinates).toEqual([2.6, 49.1]);
  });

  it('draws traffic above the airport and routes, below the own-ship, in the traffic group', () => {
    const style = buildMapStyle([], resolveTheme({ kind: 'preset', id: 'dark' }), {
      traffic: { targets: [TARGET], ownAltitudeFt: 6_000 },
      visibility: { ...ALL_LAYERS_VISIBLE, traffic: false },
    });
    const ids = style.layers.map((l) => l.id);
    expect(ids.indexOf('traffic-symbol')).toBeGreaterThan(ids.indexOf('flight-plan-leg'));
    expect(ids.indexOf('traffic-symbol')).toBeLessThan(ids.indexOf('ownship'));
    const symbol = style.layers.find((l) => l.id === 'traffic-symbol');
    expect(symbol?.layout).toMatchObject({ visibility: 'none' });
  });

  it('receives traffic over the WebSocket and hands it to the map with the own altitude', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(queryKeys.mapSources(), []);
    queryClient.setQueryData(queryKeys.aircraftState(), {
      sampledAt: Date.now(),
      position: {
        lat: 49.0,
        lon: 2.5,
        altitudeMsl: 6_000,
        indicatedAltitude: 6_000,
        heading: 90,
        track: 90,
        groundSpeed: 250,
        indicatedAirspeed: 220,
        verticalSpeed: 0,
        onGround: false,
      },
    });
    expect(
      applyServerMessage(queryClient, {
        v: 1,
        kind: 'snapshot',
        channel: 'traffic',
        payload: [TARGET],
      }),
    ).toBe(true);
    render(
      <AppProviders queryClient={queryClient}>
        <MovingMap />
      </AppProviders>,
    );
    const view = await screen.findByTestId('map-view');
    expect(view.dataset.traffic).toBe('1');
    expect(view.dataset.own).toBe('6000');
  });
});
