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

## Rationale

| Lens            | Rationale                                                                      |
| --------------- | ------------------------------------------------------------------------------ |
| Aviation        | Accurate, geo-referenced airport diagrams support runway-incursion prevention. |
| UX              | Smooth 60 fps pan and zoom, rotation for track-up.                             |
| Technical       | Open-source, vector, style-driven theming (Day/Dark/Night).                    |
| Maintainability | A single map wrapper; providers are adapters.                                  |
| Scalability     | Add Navigraph or OpenAIP as further providers without UI change.               |
