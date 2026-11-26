import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { MapViewProps } from '../map/MapView';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { MovingMap } from '../components/MovingMap';

// jsdom has no WebGL: replace the MapLibre component with a probe that exposes its props.
const zoomIn = vi.fn();
vi.mock('../map/MapView', () => ({
  MapView: (props: MapViewProps) => {
    if (props.ref && typeof props.ref === 'object')
      props.ref.current = { zoomIn, zoomOut: vi.fn(), zoomTo: vi.fn() };
    return (
      <div
        data-testid="map-view"
        data-follow={String(props.follow)}
        data-orientation={props.orientation}
        data-sources={props.sources.length}
        data-theme={props.built.definition.id}
      >
        <button type="button" onClick={props.onUserMoved}>
          simulate pan
        </button>
      </div>
    );
  },
}));

const position = {
  lat: 49.0097,
  lon: 2.5479,
  altitudeMsl: 392,
  indicatedAltitude: 392,
  heading: 268,
  track: 271,
  groundSpeed: 15.4,
  indicatedAirspeed: 0,
  verticalSpeed: 0,
  onGround: true,
};

function renderMap(withPosition = true) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.mapSources(), []);
  queryClient.setQueryData(
    queryKeys.aircraftState(),
    withPosition ? { sampledAt: Date.now(), position } : null,
  );
  render(
    <AppProviders queryClient={queryClient}>
      <MovingMap />
    </AppProviders>,
  );
}

beforeEach(() => {
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  usePreferencesStore.setState({
    theme: { kind: 'preset', id: 'dark' },
    mapOrientation: 'northUp',
  });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('no network in tests'))),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
  zoomIn.mockReset();
});

describe('MovingMap', () => {
  it('shows ground speed and track next to the map', async () => {
    renderMap();
    expect(await screen.findByTestId('map-view')).toBeDefined();
    expect(screen.getByRole('group', { name: 'Ground speed, 15 knots' })).toBeDefined();
    expect(screen.getByRole('group', { name: 'Track true, 271 degrees true' })).toBeDefined();
  });

  it('follows the aircraft until the pilot pans, then offers Recenter', async () => {
    renderMap();
    const view = await screen.findByTestId('map-view');
    expect(view.dataset.follow).toBe('true');
    expect(screen.queryByRole('button', { name: 'Recenter on aircraft' })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'simulate pan' }));
    expect(view.dataset.follow).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Recenter on aircraft' }));
    expect(view.dataset.follow).toBe('true');
  });

  it('toggles and remembers north-up / track-up', async () => {
    renderMap();
    const view = await screen.findByTestId('map-view');
    fireEvent.click(screen.getByRole('button', { name: 'North up, switch to track up' }));
    expect(view.dataset.orientation).toBe('trackUp');
    expect(usePreferencesStore.getState().mapOrientation).toBe('trackUp');
    expect(screen.getByRole('button', { name: 'Track up, switch to north up' })).toBeDefined();
  });

  it('forwards zoom buttons to the map and follows theme changes', async () => {
    renderMap();
    const view = await screen.findByTestId('map-view');
    fireEvent.click(screen.getByRole('button', { name: 'Zoom in' }));
    expect(zoomIn).toHaveBeenCalledOnce();
    act(() => {
      usePreferencesStore.setState({ theme: { kind: 'preset', id: 'night' } });
    });
    expect(view.dataset.theme).toBe('night');
  });

  it('says when there is no position yet', async () => {
    renderMap(false);
    expect(await screen.findByText('Waiting for aircraft position…')).toBeDefined();
    expect(screen.getByRole('group', { name: 'Ground speed, not available' })).toBeDefined();
  });
});
