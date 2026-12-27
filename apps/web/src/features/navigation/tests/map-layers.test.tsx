import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import { resolveTheme } from '@remote-cockpit/ui';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import type { MapViewProps } from '../map/MapView';
import { MovingMap } from '../components/MovingMap';
import { ALL_LAYERS_VISIBLE, applyLayerVisibility, layerGroupOf } from '../models/map-layers';
import { buildMapStyle } from '../models/map-style';

vi.mock('../map/MapView', () => ({
  MapView: (props: MapViewProps) => (
    <div
      data-testid="map-view"
      data-hidden={Object.entries(props.visibility)
        .filter(([, v]) => !v)
        .map(([k]) => k)
        .join(',')}
    />
  ),
}));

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

describe('map layer groups', () => {
  it('assigns every style layer to a group, except the background and the own-ship', () => {
    expect(layerGroupOf('basemap')).toBe('basemap');
    expect(layerGroupOf('airport-runway')).toBe('airport');
    expect(layerGroupOf('airport-taxiway-label')).toBe('airportLabels');
    expect(layerGroupOf('taxi-route')).toBe('taxiRoute');
    expect(layerGroupOf('flight-plan-leg')).toBe('flightPlan');
    expect(layerGroupOf('traffic-symbol')).toBe('traffic');
    expect(layerGroupOf('ownship')).toBeNull();
    expect(layerGroupOf('background')).toBeNull();
  });

  it('hides switched-off groups with layout visibility, keeping everything else', () => {
    const built = resolveTheme({ kind: 'preset', id: 'dark' });
    const style = buildMapStyle([], built, {
      traffic: { targets: [], ownAltitudeFt: null },
      visibility: { ...ALL_LAYERS_VISIBLE, airport: false, traffic: false },
    });
    const hidden = style.layers.filter(
      (l) => l.layout && 'visibility' in l.layout && l.layout.visibility === 'none',
    );
    expect(
      hidden
        .map((l) => l.id)
        .every(
          (id) =>
            (id.startsWith('airport-') && !id.endsWith('-label')) || id.startsWith('traffic-'),
        ),
    ).toBe(true);
    expect(hidden.some((l) => l.id === 'traffic-symbol')).toBe(true);
    expect(style.layers.find((l) => l.id === 'background')?.layout).toBeUndefined();
    expect(
      applyLayerVisibility(style.layers, ALL_LAYERS_VISIBLE).filter(
        (l) => l.layout && 'visibility' in l.layout && l.layout.visibility === 'none',
      ),
    ).toHaveLength(hidden.length);
  });
});

describe('Layers menu', () => {
  it('toggles a layer group and remembers it', async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    queryClient.setQueryData(queryKeys.mapSources(), { sources: [], terrain: null });
    queryClient.setQueryData(queryKeys.aircraftState(), null);
    render(
      <AppProviders queryClient={queryClient}>
        <MovingMap />
      </AppProviders>,
    );
    expect((await screen.findByTestId('map-view')).dataset.hidden).toBe('');
    fireEvent.click(screen.getByRole('button', { name: 'Map layers' }));
    fireEvent.click(await screen.findByRole('menuitemcheckbox', { name: 'Base map' }));
    expect(usePreferencesStore.getState().mapLayers.basemap).toBe(false);
    expect(screen.getByTestId('map-view').dataset.hidden).toBe('basemap');
  });
});
