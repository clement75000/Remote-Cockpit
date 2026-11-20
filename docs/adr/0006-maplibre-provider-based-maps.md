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

## Rationale

| Lens            | Rationale                                                                      |
| --------------- | ------------------------------------------------------------------------------ |
| Aviation        | Accurate, geo-referenced airport diagrams support runway-incursion prevention. |
| UX              | Smooth 60 fps pan and zoom, rotation for track-up.                             |
| Technical       | Open-source, vector, style-driven theming (Day/Dark/Night).                    |
| Maintainability | A single map wrapper; providers are adapters.                                  |
| Scalability     | Add Navigraph or OpenAIP as further providers without UI change.               |
