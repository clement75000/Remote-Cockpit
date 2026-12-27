# ADR-0006: MapLibre GL rendering with provider-based map data

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

The app needs a moving map and geo-referenced airport diagrams from interchangeable sources (OSM, OpenAIP, later Navigraph), on tablets.

## Decision

- **Rendering:** MapLibre GL JS (open source, WebGL, vector styles). It is wrapped in a `MapView` component owned by `features/navigation`, so no feature talks to MapLibre directly.
- **Data:** ports `IMapTileProvider` (base layers) and `IAirportDataProvider` (airport geometry → domain `Airport`). OSM Overpass is the first airport provider, with results cached server-side.
- **Coordinates:** WGS84 throughout the domain. Projection is a rendering concern only.

## Consequences

- ✅ No provider lock-in; offline caching possible; GPU performance on tablets.
- ⚠️ OSM data quality varies (risk R6), so graph validation is needed.

## Addendum (Phase 2 implementation)

- **Tile source chosen by the server.**
  - `RC_MAP_TILES=openstreetmap|custom|none`, with `RC_MAP_TILE_URL` for a self-hosted or offline tile server.
  - The source reaches clients through `GET /api/v1/map/sources`, so the web app never hard-codes a provider.
  - Providers live in `@remote-cockpit/maps/providers`, which only `apps/api` may import (lint-enforced).
- **OpenStreetMap tile usage policy.** Attribution is always shown. Automated tests run with `RC_MAP_TILES=none` and never request OSM tiles. Heavy use must switch to `custom`.
- **Terrain for the 3D view** (added with [ADR-0025](0025-vnav-path-in-3d.md)). `RC_MAP_TERRAIN=terrarium|custom|none` chooses the elevation tiles in the same way, in the same response. Automated tests run with `RC_MAP_TERRAIN=none`, or with tiles of their own.
- **Theme-driven map.**
  - Background, track vector and own-ship colours come from the active theme.
  - Raster toning (brightness cap, saturation, contrast) is part of each `ThemeDefinition` (ADR-0009), so Night dims and desaturates the base map.
  - The own-ship icon is drawn on a canvas in theme colours. Its image id contains the theme id, so a theme change triggers a redraw through MapLibre's missing-image resolver.
- **Smooth 5 Hz → 30 fps.** Between samples the own-ship is dead-reckoned along track at ground speed (`predictPosition`, capped at 1 s), with a 1-minute track vector.
- **Follow mode.** The camera follows the aircraft until the pilot drags or rotates the map, then a Recenter button appears. The drag is detected at pointer level, because the per-frame `jumpTo` cancels MapLibre's own drag gesture before `dragstart` fires.
- **Bundling.**
  - MapLibre is lazy-loaded with the Navigation workspace.
  - Its worker is registered with `setWorkerUrl` from a Vite `?url` import, because bundler pre-bundling breaks MapLibre's relative worker path.
  - Without WebGL, the map shows an explanatory fallback.

## Addendum (Phase 3 implementation)

- **Airport data source.** `RC_AIRPORT_DATA=overpass|mock|none`. Overpass (OpenStreetMap) is the first provider (`@remote-cockpit/maps/providers`). It makes two queries per airport: the aerodrome by `icao` tag, then every `aeroway` feature in its padded bounding box. `RC_OVERPASS_URL` can point at a self-hosted instance.
- **Anti-corruption layer.** OSM tags stop in `overpass-mapper.ts`:
  - runway and taxiway areas are ignored, because only centrelines are routable;
  - widths can be in metres or feet;
  - a stand's position is the end of its `parking_position` line;
  - each closed outer ring of an apron or terminal multipolygon becomes its own area.
  - The Overpass JSON is validated with zod before mapping.
- **Shielding the provider.** `AirportMapService` (application) caches built airports in memory (LRU) and source data on disk (`RC_DATA_DIR/airports/<ICAO>.json`, refreshed after 28 days). It coalesces concurrent requests and serves an expired entry, marked `stale`, when the provider is down (NFR-15). It caches nearest-airport searches per ~5 km grid cell.
- **One map.** The diagram is drawn on the moving map (from zoom 11) rather than on a separate map. Taxi guidance in Phase 4 then sits on the same picture as the own-ship.
  - The airport is a GeoJSON source carried inside the style. A theme change therefore keeps it, and a new airport reaches MapLibre as a style-diff data update.
  - Runways and taxiways are drawn at their real width in metres at every zoom.
- **Labels without a glyph server.** Taxiway, runway, holding-point and stand labels are canvas-drawn images in theme colours, resolved through `setMissingStyleImageResolver` like the own-ship. The map keeps working offline.
  - Taxiway labels look like taxiway location signs.
  - Runway labels are framed in warning red, like mandatory signs.
  - Taxiway centrelines use the new `avTaxiway` aviation token (ICAO yellow; ADR-0009 enforces its contrast).
- **Geo-referencing check (FR-NAV-04).** The map shows the aircraft's position on the airport (`POS`) and its distance from the runway or taxiway centreline (`CL`).
  - With the aircraft lined up on a centreline in MSFS, `CL` is the combined error of the scenery and the airport data, and must stay under 5 m.
  - The location maths itself is exact to the centimetre.
- **Hotspots.** OpenStreetMap has no established hotspot tagging. The model supports hotspots, and the UI says when a source provides none, so pilots refer to the official chart. A charted source (Navigraph) is the planned remedy (R11).

## Addendum (real-data validation)

Checked against live OpenStreetMap data for LFPG, EGLL and LSZH. Runway lengths now match the published figures within 1–2 %.

- **The public Overpass instance is often at capacity.** It answers HTTP 502 "at capacity" and asks clients to retry with exponential backoff. The adapter now retries up to 5 times (waiting 2, 4, 8, then 16 s) on 429/5xx, network failures, timeouts and truncated results (`remark`). A first load takes about 60–90 s under load; later loads come from the 28-day cache.
  - `RC_OVERPASS_URL` takes a comma-separated list, tried in turn, so a self-hosted instance can come first.
  - The outbound timeout is 120 s.
  - The public endpoint rejects generic clients (HTTP 406 for curl's default User-Agent). The app's `remote-cockpit/<version>` is accepted.
- **Aerodrome position.** `out tags bb` returns bounds but no centre (Overpass allows one geometry mode per `out`), so the reference point is the middle of the bounds.
- **Runways mapped in pieces.**
  - Displaced thresholds are separate ways (`runway=displaced_threshold`). `buildAirport` joins aligned pieces that touch end to end and do not carry conflicting designators.
  - Helicopter FATOs tagged as runways (`H01/H19`) are ignored.
  - Unnamed fragments under 400 m are dropped.

## Rationale

| Lens            | Rationale                                                                      |
| --------------- | ------------------------------------------------------------------------------ |
| Aviation        | Accurate, geo-referenced airport diagrams support runway-incursion prevention. |
| UX              | Smooth 60 fps pan and zoom, rotation for track-up.                             |
| Technical       | Open-source, vector, style-driven theming (Day/Dark/Night).                    |
| Maintainability | A single map wrapper; providers are adapters.                                  |
| Scalability     | Add Navigraph or OpenAIP as further providers without UI change.               |
