# ADR-0021: Simulator cameras are flight deck commands, written as SimVars, with views saved per card

- **Status:** Accepted
- **Date:** 2026-11-22

## Context

Pilots switch simulator views all the time: the pilot seat, an instrument close-up to watch a switch move, an external view to check a door. Doing it from the keyboard means leaving the tablet. Three decisions are hard to reverse:

1. how camera changes reach the simulator, and whether they get read-back like other commands;
2. where camera state lives;
3. how a card knows which view shows its panel, when instrument view numbers differ in every aircraft.

## Decision

### Camera commands are aircraft commands with read-back

- `AircraftCommand` gains `camera.setMode`, `camera.selectView` (`pilot | instrument | quickview | externalQuickview`, index) and `camera.reset`. They need the new `camera` capability. They are validated, run through the same pipeline and are confirmed by read-back ([ADR-0014](0014-flight-deck-commands.md)). Both view commands share the target `camera.view`, so a newer one supersedes a pending one.
- They are written as settable SimVars (MSFS SDK, Camera Variables): `CAMERA STATE`, `CAMERA VIEW TYPE AND INDEX:0/1` and `CAMERA REQUEST ACTION` (1 = reset). This adds a `setSimVar` `SimAction`. Its names still come only from profile constants, never from client input.
- Saved custom cameras (Alt+0–9) are not supported. The SDK can save them (`CAMERA ACTION COCKPIT VIEW SAVE`) but cannot load them, and keystroke injection would break the rule that the API only talks to the simulator through SimConnect.

### Camera state rides with the flight deck state

- `CockpitState.camera` (`mode`, `view`, `viewCounts` from `CAMERA VIEW TYPE AND INDEX MAX:n`; `null` when unread) is read in the per-frame cockpit subscription and sent on `aircraft.systems`. No new channel.
- Cameras belong to the simulator, not to the aircraft. `withCamera(mapping)` (`packages/simconnect/src/profiles/camera.ts`) appends the camera variables to any profile's mapping and translates camera commands itself. The A32NX profile v6 uses it. The generic profile has no flight deck mapping, so it has no cameras yet.

### Views are saved per card by the pilot, not guessed

- The simulator numbers instrument views and quickviews per aircraft and does not name them. The web app therefore ships no "FCU = instrument 3" table. Each card has a camera button: SAVE CURRENT VIEW pins what the simulator shows now, and ADD A VIEW picks any view the aircraft reports by name. Up to six views per card; the first two appear as one-press chips in the header.
- The views are the server's, keyed by the card's heading id, in **one set per aircraft type and simulator** (`FBW_A32NX@msfs2024`): view numbers mean different panels in different aircraft, and may differ between MSFS 2020 and 2024. `CameraShortcutsService` keeps them in `RC_DATA_DIR/camera-shortcuts.json` (written atomically, validated on read). `GET /api/v1/camera/shortcuts` returns the set of the aircraft flown now; `PUT /api/v1/camera/shortcuts/:card` replaces one card's list (409 without an aircraft). The set is pushed on the `cameraShortcuts` channel on change, on a new aircraft and on disconnect, so every device shows the same views.
- FOLLOW and the RETURN view stay per device (Zustand, `rc.camera-shortcuts`, [ADR-0008](0008-react-query-zustand-split.md)): they are how one device is used, not facts about the simulator. Views saved in a browser before they moved to the server are uploaded once, for cards with no server views, then forgotten.
- FOLLOW (off by default) brings a card's first saved view up when one of its controls is pressed. It runs in the click capture phase, so the camera command goes out first, and it never delays or blocks the aircraft command. RETURN goes back to the view before the last jump.
- Cameras get their own rail section, CAM (`/camera/views`), between Aircraft and Airport. It lists every mode and every view the aircraft reports, with RESET VIEW and RETURN. This makes seven sections instead of the six of [ADR-0019](0019-pilot-first-navigation-and-home.md): views are used throughout the flight, so they are kept one touch from anywhere, like the other sections.

## Consequences

- A camera switch shows pending → confirmed like any switch. A switch refused while a menu or the replay is shown ends as failed, with a hint.
- Saved views are shared by every device and survive reinstalling the browser; they live with the API's data. A card id that changes (a renamed heading) loses its saved views.
- When the SDK can load custom cameras, or names instrument views, a profile can add defaults without changing the protocol.
