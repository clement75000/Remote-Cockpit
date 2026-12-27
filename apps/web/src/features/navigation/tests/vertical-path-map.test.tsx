import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient } from '@tanstack/react-query';
import type { MapTerrainSourceDto } from '@remote-cockpit/shared';
import { AppProviders } from '../../../app/AppProviders';
import { queryKeys } from '../../../shared/api/query-keys';
import { usePreferencesStore } from '../../../shared/state/preferences-store';
import { usePairingStore } from '../../../shared/state/pairing-store';
import { VerticalPathMap } from '../components/VerticalPathMap';
import type { MapViewProps } from '../map/MapView';
import { INITIAL_MAP_VIEWS, useMapViewStore } from '../state/map-view-store';
import { planOf, profileOf } from './scene-fixtures';

// jsdom has no WebGL: replace the MapLibre component with a probe that keeps its props.
let props: MapViewProps | null = null;
const zoomIn = vi.fn();
const zoomOut = vi.fn();
vi.mock('../map/MapView', () => ({
  MapView: (given: MapViewProps) => {
    props = given;
    if (given.ref && typeof given.ref === 'object')
      given.ref.current = { zoomIn, zoomOut, zoomTo: vi.fn() };
    return <div data-testid="map-view" />;
  },
}));

const plan = planOf(
  { ident: 'ORIG', at: [45, 0] },
  { ident: 'DEST', at: [45, 8], segment: 'destination' },
);
const position = {
  lat: 45,
  lon: 4,
  altitudeMsl: 35_400,
  indicatedAltitude: 35_000,
  heading: 90,
  track: 90,
  groundSpeed: 450,
  indicatedAirspeed: 280,
  verticalSpeed: 0,
  onGround: false,
};

const terrain: MapTerrainSourceDto = {
  id: 'dem',
  name: 'DEM',
  kind: 'raster-dem',
  encoding: 'terrarium',
  tiles: ['https://dem.test/{z}/{x}/{y}.png'],
  tileSize: 256,
  minZoom: 0,
  maxZoom: 12,
  attribution: '© Heights',
};

function renderMap({
  sampledAt = Date.now(),
  offered = null,
}: { sampledAt?: number; offered?: MapTerrainSourceDto | null } = {}) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  queryClient.setQueryData(queryKeys.mapSources(), { sources: [], terrain: offered });
  queryClient.setQueryData(queryKeys.flightPlan(), plan);
  queryClient.setQueryData(queryKeys.verticalProfile(), profileOf(plan));
  queryClient.setQueryData(
    queryKeys.aircraftState(),
    { sampledAt, position },
    { updatedAt: sampledAt },
  );
  const onUnavailable = vi.fn();
  render(
    <AppProviders queryClient={queryClient}>
      <VerticalPathMap description="Cruise FL350" onUnavailable={onUnavailable} />
    </AppProviders>,
  );
  return { onUnavailable };
}
const button = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  props = null;
  useMapViewStore.setState({ views: INITIAL_MAP_VIEWS, view3d: 'behind' });
  usePreferencesStore.setState({ vnavTerrain: true });
  usePairingStore.setState({ token: 'tok', deviceId: 'd1' });
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.reject(new TypeError('no network in tests'))),
  );
});

describe('3D vertical path', () => {
  it('describes itself in words and is labelled advisory', () => {
    renderMap();
    const region = screen.getByRole('region', { name: 'Vertical path in 3D' });
    const describedBy = region.getAttribute('aria-describedby') ?? '';
    expect(document.getElementById(describedBy)?.textContent).toBe('Cruise FL350');
    expect(region.textContent).toContain('ADVISORY');
  });

  it('gives the map the route, the altitude and the tilt, and nothing of the flat maps', () => {
    renderMap();
    expect(props).toMatchObject({
      maxPitch: 60,
      airport: null,
      route: null,
      traffic: null,
      coverage: null,
      flightPlan: { plan: { id: 'plan-1' }, idents: false },
      sample: { altitudeFt: 35_000 },
    });
    expect(props?.flightPlan).not.toHaveProperty('profileMarkers');
  });

  it('chooses the view with keys that say which one is shown', () => {
    renderMap();
    expect(screen.getByRole('toolbar', { name: '3D view controls' })).not.toBeNull();
    expect(button('Behind the aircraft').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Side view of the path'));
    expect(button('Side view of the path').getAttribute('aria-pressed')).toBe('true');
    expect(button('Behind the aircraft').getAttribute('aria-pressed')).toBe('false');
    expect(button('Top view').getAttribute('aria-pressed')).toBe('false');
    expect(useMapViewStore.getState().view3d).toBe('side');
  });

  it('offers the way back after the pilot moved the map; a view key also returns', () => {
    renderMap();
    expect(screen.queryByRole('button', { name: 'Recenter on aircraft' })).toBeNull();
    act(() => props?.onUserMoved());
    expect(button('Behind the aircraft').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(button('Recenter on aircraft'));
    expect(props?.follow).toBe(true);
    act(() => props?.onUserMoved());
    expect(props?.follow).toBe(false);
    fireEvent.click(button('Top view'));
    expect(props?.follow).toBe(true);
    // The other maps keep their own view.
    expect(useMapViewStore.getState().views.map).toEqual(INITIAL_MAP_VIEWS.map);
  });

  it('zooms, and remembers its camera', () => {
    renderMap();
    fireEvent.click(button('Zoom in'));
    fireEvent.click(button('Zoom out'));
    expect([zoomIn, zoomOut].map((f) => f.mock.calls.length)).toEqual([1, 1]);
    const camera = { center: { lat: 45, lon: 4 }, zoom: 9, bearing: 0, pitch: 60 };
    act(() => props?.onCameraChange(camera));
    expect(useMapViewStore.getState().views.vnav.camera).toEqual(camera);
  });

  it('hands over to the side view without WebGL', () => {
    const { onUnavailable } = renderMap();
    act(() => props?.onUnsupported?.());
    expect(onUnavailable).toHaveBeenCalledOnce();
  });

  it('says when the position is old or the base map is missing', async () => {
    renderMap({ sampledAt: Date.now() - 60_000 });
    await waitFor(() => {
      expect(screen.getByRole('status').textContent).toContain('Position not updating');
    });
  });

  it('shows the terrain by default, never without saying what it is not for', () => {
    renderMap({ offered: terrain });
    expect(props?.terrain?.source).toEqual(terrain);
    expect(props?.terrain?.exaggeration()).toBe(1);
    expect(screen.getByText('TERRAIN NOT FOR CLEARANCE')).not.toBeNull();
    const before = props?.extend;
    expect(button('Terrain').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Terrain'));
    expect(button('Terrain').getAttribute('aria-pressed')).toBe('false');
    expect(props?.terrain).toBeNull();
    expect(screen.queryByText('TERRAIN NOT FOR CLEARANCE')).toBeNull();
    // Remembered, and the view stays: the same scene, still following.
    expect(localStorage.getItem('rc.preferences')).toContain('"vnavTerrain":false');
    expect(props?.extend).toBe(before);
    expect(props?.follow).toBe(true);
    fireEvent.click(button('Terrain'));
    expect(props?.terrain).not.toBeNull();
  });

  it('has no terrain key when the server offers none', () => {
    renderMap();
    expect(screen.queryByRole('button', { name: 'Terrain' })).toBeNull();
    expect(screen.queryByText('TERRAIN NOT FOR CLEARANCE')).toBeNull();
    expect(props?.terrain).toBeNull();
  });
});
