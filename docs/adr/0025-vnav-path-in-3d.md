# ADR-0025: The VNAV path in 3D — a WebGL layer on the MapLibre map, placed by the web app

- **Status:** Accepted
- **Date:** 2026-12-27

## Context

The side view of Flight › VNAV (W-4, [ADR-0013](0013-vnav-computed-advisory-profile.md)) shows altitude against distance. It does not show where over the ground the path climbs, levels off and descends. FR-NAV-13 adds the path over the map: the computed profile at its altitudes, the constraints it must pass, and the aircraft above, on or below it.

- The app already has a map: MapLibre ([ADR-0006](0006-maplibre-provider-based-maps.md)), with its tiles, themes, flight plan layers and follow loop. MapLibre can tilt, but its own layers draw lines and symbols on the ground only.
- The server sends the profile as altitude against distance from the origin, and the flight plan as legs. Both are already in the client.
- The browser often runs on the simulator PC. Every frame it draws is GPU time taken from MSFS.

Three decisions are hard to reverse: what draws in 3D, where the path gets its positions, and how altitude is scaled.

## Decision

- **`PROFILE | 3D` on Flight › VNAV.** PROFILE stays the default, and the choice is remembered per device ([ADR-0008](0008-react-query-zustand-split.md)). The readouts, the ADVISORY label and the constraint table stay in both. The map is a separate chunk, loaded when 3D is first opened, and removed when the pilot goes back to PROFILE.
- **A MapLibre custom layer draws the path, a 2D canvas draws the rest.** No new dependency.
  - The layer (`path-3d`) draws two triangle meshes: a ribbon at the predicted altitude, and a translucent curtain from it to the ground. Both use the **advisory** colour. The route on the ground keeps the flight plan layers, so managed magenta still means the FMS.
  - The canvas draws the poles of T/C, T/D and BOD, the constraints (▽ ceiling, △ floor, both for a window; amber when the profile does not meet them), the aircraft with a line to the path that shows its deviation, and the labels. Text and thin lines are sharp there, and always face the pilot.
  - Labels are placed in order of importance and never overlap: one without a free place is left out. A small map names only T/C, T/D, BOD and the next constraint. The page describes the path in words for screen readers, as the side view does.
- **The web app places the path; the API does not change.** `buildPath3d(plan, profile)` is a pure function. The path breaks where the route does (discontinuities, vector legs) and leaves out the missed approach. The map draws a leg as a straight line in Mercator, while distance is measured on the great circle, so each point is moved onto the drawn line: the curtain stands on the route even on an ocean leg.
- **One vertical scale, in steps.** A route is about a hundred times longer than it is high. `verticalExaggeration` stretches altitude ×1, ×2, ×5, ×10 or ×20: the largest step that keeps the top of the path below 60 % of the camera's height, with a margin so that it does not flicker around a step. The scale is shown (`VERT ×5`). Everything drawn at an altitude uses this one factor.
- **The camera looks at the aircraft in the air**, not at the ground below it, so the aircraft stays in the middle of the map at any zoom. `BEHIND` looks along the track, `SIDE` across it (flying to the right, as on the side view) and `TOP` from above. This does not touch the north-up / track-up choice of the other maps.
- **The aircraft is drawn at its indicated altitude**, which is what the deviation readout uses. Without a live status for the plan, the deviation is not drawn.
- **It never animates.** The view uses the follow loop of the other maps: at most two frames a second, and none while the picture would look the same. A parked aircraft costs nothing.
- **Terrain, with a switch.** The ground has its real shape, with a light hill shading. See [Terrain](#terrain).
- **Without WebGL** the page shows the side view with a short message.

### Terrain

- **On by default, `TERRAIN` turns it off.** The key is with the view keys, and the choice is remembered per device. Off means no elevation tiles are requested and the ground is flat. Turning it on or off keeps the camera, the path and the follow state. The key is hidden when the server offers no terrain.
- **Only this view.** MAP and TAXI stay flat and never request elevation tiles.
- **The server chooses the source** (`RC_MAP_TERRAIN`, [ADR-0006](0006-maplibre-provider-based-maps.md)), next to the base map in `GET /api/v1/map/sources`. The default is the Terrain Tiles of the AWS Open Data programme: free, worldwide, no key. With a custom base map or none, the default is no terrain, so an offline setup contacts no new server. The browser loads them itself, as it does the base map. Zoom stops at 12, about 25 m a pixel in Europe: most of the data is no finer, and each further level is four times the downloads.
- **Not for clearance.** `TERRAIN NOT FOR CLEARANCE` stands on the map whenever terrain is shown. The shading is grey in every theme, and no colour ever tells a height, so that it cannot be taken for a terrain warning display (EGPWS, TERR ON ND).
- **The one vertical scale applies.** Terrain is stretched by the same factor as the path, so what clears a ridge in the picture clears it in the data. The scale also leaves room for the highest ground around, which may be higher than the path.
- **A mountain hides what is behind it.** The path is hidden by the terrain's own depth test, and the canvas works it out by walking along the line of sight. The aircraft and its deviation always show: they are what the view is for. 60 m of tolerance keeps the ends of the path visible at a runway, because barometric altitudes and the terrain model differ by a few tens of metres.
- **The camera stays out of the mountains.** MapLibre lifts it over the terrain, and the follow loop returns to the zoom and tilt the pilot had once there is room again.
- **The sea is flat.** The tiles include the sea floor. Heights below sea level are raised to 0 m while a tile loads, which also raises the few dry places below sea level.
- **Without a connection the ground is flat.** After four failures in a row the app asks for no elevation tiles for 30 seconds. Terrain never raises the "base map unavailable" notice.

## Alternatives

- **deck.gl or three.js** on the map: a large dependency for two meshes, with its own camera to keep in step with the map's.
- **Extruded polygons** (`fill-extrusion`): columns with flat tops, so a slope becomes a staircase, and the walls cannot be drawn as a thin sheet.
- **SimBridge's terrain**: a picture of the aircraft's own display, not heights, and only around the aircraft.
- **Elevation tiles through our API**: one more service to cache and limit on the simulator PC, for data the browser can load itself.
- **Terrain coloured by height**: easier to read, but red, amber and green over terrain mean a warning in a cockpit.
- **Positions computed by the server**: more data on the wire, and the server would need to know that the map is Mercator.

## Consequences

- ✅ The 3D view shares the map's tiles, themes and gestures, and every plan source works.
- ✅ The geometry, the scale and the label placement are pure functions with tests.
- ⚠️ The custom layer depends on MapLibre's Mercator matrix. A globe projection would need another shader.
- ⚠️ Heights are stretched when zoomed out, so slopes look steeper than they are. The label says by how much.
- ⚠️ With terrain on, the browser requests tiles from Amazon S3 for the area it shows, which tells Amazon that area and the pilot's IP address. `RC_MAP_TERRAIN=none` or a server of one's own avoids it.
- ⚠️ A frame costs more with terrain on. The two frames a second and the still picture when parked keep the total low, and the switch removes it.
- ⚠️ The terrain is not the simulator's: the two can differ by tens of metres, more at airports that scenery add-ons reshape.
- ⚠️ When the aircraft is off its route, the deviation line stands beside the ribbon, at the aircraft's own position.

## Rationale

| Lens            | Rationale                                                                                                     |
| --------------- | ------------------------------------------------------------------------------------------------------------- |
| Aviation        | Shows where the path meets each constraint and how far the aircraft is from it; computed data stays advisory. |
| UX              | One switch on a known page; three views on one key each; labels that never cover each other.                  |
| Technical       | MapLibre's own extension point, 64-bit positions relative to the route, no new dependency, no new API.        |
| Maintainability | Pure models for geometry, scale and labels; the map knows only "extra layers, an overlay and a camera".       |
| Scalability     | Work happens once per plan and on frames that change; terrain uses the same scale.                            |
