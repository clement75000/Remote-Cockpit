import type { GeoPoint } from '@remote-cockpit/domain';

/**
 * A ~10 km grid cell (0.1°) for query keys: network data is asked again when the aircraft moves
 * to another cell, not on every position sample.
 */
export function positionCell(position: GeoPoint): string {
  return `${(Math.round(position.lat * 10) / 10).toFixed(1)},${(Math.round(position.lon * 10) / 10).toFixed(1)}`;
}

/** The centre of a cell: the position actually asked about, stable within the cell. */
export function cellCentre(position: GeoPoint): GeoPoint {
  return { lat: Math.round(position.lat * 10) / 10, lon: Math.round(position.lon * 10) / 10 };
}
