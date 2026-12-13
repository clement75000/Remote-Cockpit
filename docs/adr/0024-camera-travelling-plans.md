# ADR-0024: Camera travelling plans are flight deck commands, flown per frame by the SimConnect transport

- **Status:** Accepted
- **Date:** 2026-12-11

## Context

Pilots who record their flights want cinematic shots: an orbit at the gate, a roadside camera on the taxiway, a flyby, a tail chase. In MSFS that means flying the drone camera by hand, which is impossible while flying the aircraft. We first tried a camera director in the sim-session skill, which chose and played takes from the chat while recording. It worked, but the pilot could not see what was coming, and a take could start just when the pilot needed a specific view. The pilot is the one who knows when a shot is safe, so the pilot should trigger it.

Live tests on MSFS 2020 showed:

- The drone camera cannot be placed: its SimVars set only speed, FOV and lock modes.
- `SimConnect_CameraSetRelative6DOF` can place it. It puts the camera in state 7, which reads as mode `other`, at a position relative to the **pilot's eyepoint** (aircraft frame: x right, y up, z forward, in metres).
  - Positive pitch looks up.
  - The heading must be within -180…180, otherwise the frame is refused with exception 31.
  - The camera has no collision.
  - The move is as smooth as the frames that place it.

Three decisions are hard to reverse:

1. what triggers a move, and whether it gets read-back;
2. where the path maths lives;
3. what happens to the pilot's view when a move ends or is interrupted.

## Decision

### Two new commands, triggered from CAM › VIEWS

- `AircraftCommand` gains `camera.travel { plan }` and `camera.stopTravel`. Both need the `camera` capability, share the target `camera.travel` (a new plan supersedes a pending one) and go through the usual pipeline ([ADR-0014](0014-flight-deck-commands.md)).
  - `camera.travel` is confirmed when the camera shows the 6DOF state (`other`).
  - `camera.stopTravel` is confirmed when the camera leaves it.
- The rules refuse:
  - an unknown plan with `UNKNOWN_TRAVEL_PLAN`;
  - a plan that does not fit what the aircraft is doing with `TRAVEL_PLAN_NOT_NOW` and a sentence ("Only on the ground.", "Taxi speed only.");
  - a stop with nothing playing with `NO_TRAVEL_RUNNING`.
- A plan **starts the moment it is pressed**. There are no armed plans that wait for a trigger such as rotation or touchdown: the pilot decides when.
- The web app shows a TRAVELLING panel on CAM › VIEWS:
  - one button per plan, with its length;
  - plans that do not fit are greyed out, with the reason as a tooltip;
  - a STOP button;
  - a countdown for the plan that is playing, derived from the last confirmed `camera.travel` in the command log while the camera shows `other`. No new channel.

### Plans are a fixed catalogue in the domain

- `packages/domain/src/cockpit/camera-travel.ts` holds the plans and the pure path maths. There are 20 plans. Twelve moves were ported from the director's shots; three plans of held shots, four more ground moves and the walk-around came later:
  - on the ground: **walk-around** (the pre-flight check on foot, at eye height: its path segments take heights from the ground, `fromGround`), gate orbit, crane reveal, taxiway roadside, taxi follow, nose gear, engine (close-up), high arc (parked), take-off chase (above 30 kt, through rotation);
  - in flight: high orbit, wing view, head-on pass, air flyby, tail chase, side arc, gear and belly, low hang, and **Fixed cuts** (seven still 6DOF shots around the aircraft, cutting from one to the next);
  - anywhere: **Seats & windows** (id `interiorCuts`, first named Interior) and **Exterior cams** (id `exteriorCuts`), sequences of the aircraft's own views (see below).
- A plan is a list of segments, and each segment has a duration and an easing:
  - **orbit** around the aircraft;
  - **path**: a Catmull-Rom spline through keys in the aircraft frame;
  - **fixed**: a point in the world, laid out ahead of the aircraft when the segment starts. The aircraft then rolls past it (taxiway roadside).
- `createTravelRun(plan).frame(elapsedSec, pose)` gives the camera position, pitch and heading for each frame. It keeps the camera at least 1.5 m above the ground under the aircraft.
- **Every plan keeps the camera within 55 m of the aircraft** (`TRAVEL_MAX_DISTANCE_M`, checked by a test for every plan at its slowest and fastest speeds). Found live on the A32NX in MSFS 2020, with objects level of detail at 100: between 60 and 90 m the simulator draws the aircraft's coarser model, which has its gear doors open and a blurred livery. The flyby plans therefore move the camera relative to the aircraft, instead of waiting in the sky for it to fly in from a kilometre away, and a fixed camera ends its plan once the aircraft is further than 55 m.
- Users cannot write plans. The shared contract lists the plan ids (`CAMERA_TRAVEL_PLANS`), and a domain test checks that the catalogue matches it.

### View sequences and held shots

- A plan can be a **view sequence** instead of segments: a list of the simulator's own views (`views`), each held for a time. **Seats & windows** is one: the captain's seat, the copilot's seat, the passenger windows over the engine, over the wing, aft and forward, then the captain's seat again. On the A32NX these are pilot seats 1 and 4 and fixed cameras 13, 15, 17 and 0.
  - **Exterior cams** is another: the aircraft's fixed cameras 0 to 12 in turn, which AIRCRAFT CAMS numbers CAM 1 to 13. On the A32NX these are all its cameras outside the aircraft; 13 to 18 are the passenger windows. At 13 shots it is the only plan besides the walk-around longer than 45 s at the default hold.
  - The **fixed cameras** are MSFS's cameras placed on the aircraft by its author (CAMERA STATE 5, CAMERA VIEW TYPE 5): the passenger windows and shots of the fuselage, wing and tail. They are a camera view type of their own, `fixed`, which CAM › VIEWS also offers one by one under AIRCRAFT CAMERAS. The A32NX has 19.
  - The transport writes each view in turn with the usual camera translation. It does not place a 6DOF camera. `camera.travel` is confirmed when the camera shows the first view of the sequence.
  - A sequence plays whatever the aircraft is doing. The rules refuse it with `TRAVEL_PLAN_NOT_NOW` ("This aircraft does not have these views.") when the aircraft has fewer views than the sequence needs.
  - A sequence ends without giving the view back when the camera shows a view the sequence did not write, after a 1.5 s grace. Found live: the simulator sometimes shows a nearby view for the one asked (seat 3 for seat 4). The view it settles on during the grace counts as the sequence's own.
- **The pilot sets how long a shot is held.** Plans marked `holds` (Fixed cuts, Seats & windows and Exterior cams) take `camera.travel { plan, holdSec }`, from 2 to 30 s (`TRAVEL_HOLD_MIN_SEC`, `TRAVEL_HOLD_MAX_SEC`, default 6). `withHold(plan, holdSec)` sets every shot of such a plan to that length. Other plans ignore it. The rules refuse a hold out of range with `TRAVEL_HOLD_OUT_OF_RANGE`.
  - The hold is a per-device setting ([ADR-0008](0008-react-query-zustand-split.md)), in PREFS › Cameras. The TRAVELLING panel shows it next to a link to that setting and sends it with the plan. The panel's plan lengths and countdown use it too.

### The SimConnect transport flies the camera

- `withCamera` translates `camera.travel` into a `cameraTravel` `SimAction`. It carries the plan, a fallback eyepoint (the profile's, `[0, 2.5, 15]` by default) and the camera state to give back. `camera.stopTravel` becomes `cameraTravelStop`. The session gains `setCamera6dof`, which clamps the heading and the pitch.
- While a plan plays, the transport subscribes to the aircraft pose on **every simulator frame** (`TRAVEL_POSE_SIMVARS`: AGL, position, altitude, true heading, ground speed, simulation time, `EYEPOINT POSITION`). Each frame goes through the domain run and `setCamera6dof`, minus the eyepoint the simulator gives; the fallback is used only when it gives none (all zeros). The subscription exists only while a plan plays.
- When a plan ends:
  - **when its time is up, or on STOP**, the pilot's view from before the plan comes back. A plan started while another one plays keeps the view from before the first.
  - **when the pilot picks a view** in the app, or in the simulator (the camera stops reading `other`), the plan stops **without** giving the view back: the pilot chose that view.
  - **if the 6DOF camera does not show within 1.5 s** (a menu, the replay), the plan is dropped.
  - **when the session closes**, the plan is cleaned up.
- Plans are timed by the **simulator clock** (`SIMULATION TIME`, read with the pose), not by the time frames arrive. Found live: at about 31 fps, frame arrival differed from the simulator clock by 2 ms on average and up to 14 ms, which shook the aircraft slightly in the picture.
- After a camera mode change, the transport **writes the view again 300 ms and 900 ms later**. Found live: the mode change completes after the view written with it, then shows that mode's last or default view, so without the rewrite a sequence showed fixed camera 0 for 13, or seat 4 for seat 1. This applies to every view picked in another mode, not only to plans. That fallback view (fixed camera 0 above the tail for passenger window 13, seat 4 for seat 1) still showed until the 300 ms rewrite. Logged frame by frame with Shot Director's module: the simulator reads the view written for one frame, then the mode's fallback. So any view written with a mode change is watched for 1.5 s on the flight deck readings: written again on the first reading of the new mode (to land with the fallback), then at once on any reading that shows another view of that mode, at most three times, so a view the simulator settles on (fixed 18 for a fixed 19 the aircraft lacks) is not fought. This covers sequences, the view given back after a plan and views picked in the app; a sequence also asks every 300 ms within its grace.
- STOP and a picked view take effect **on the next frame**: the transport stops placing the camera and writes the view from inside that frame. Found live: a view written between two frames often lost to the 6DOF placement sent in the same frame, and the camera stayed in the 6DOF state. If no frame comes within 0.5 s, the view is written anyway.
- The mock simulator shows the `other` mode while a plan plays and gives the pilot seat back when the plan's time is up or on STOP. Mock mode therefore exercises the panel without MSFS.

### Out of scope

- The drone camera, because it cannot be placed.
- Triggered or armed plans, because the pilot triggers each move.
- Plans the user writes.
- The MSFS 2024 Camera API, because 6DOF works in both simulators.

## Consequences

- The sim-session and media-studio skills have nothing to do with camera moves. A recording captures whatever the pilot played.
- A move costs one SimConnect write per frame while it plays, and nothing otherwise.
- With MSFS's TAA anti-aliasing, textures blink while a plan moves the camera; with FXAA they do not (found live on MSFS 2020). The app cannot read or change that setting, so the panel and the tutorial tell the pilot.
- The camera ignores terrain and buildings apart from the ground under the aircraft. Plans keep their distance (the gear and belly shot stays at least 12 m from the fuselage centreline).
- Adding a plan takes a catalogue entry in the domain and its id in the shared contract; the tests catch a mismatch.
- A view sequence depends on the aircraft's own views. Seats & windows and Exterior cams are written for the A32NX's seats and fixed cameras; another aircraft's views may show something else, or the plan is refused when it has fewer views.
- The eyepoint comes from the simulator (`EYEPOINT POSITION`, an XYZ structure in feet). The profile's eyepoint is only a fallback.

### Amendment (2026-12-13): the eyepoint is read, not assumed

The A32NX eyepoint `[0, 2.5, 15]` was a guess. Found live with Shot Director: the simulator gives (−0.53, 1.33, 13.33) m on the A32NX, so every plan played 0.53 m left, 1.17 m low and 1.67 m aft; on a light aircraft (Flight Design CT) the camera ended up under the apron. 6DOF positions are relative to the simulator's eyepoint, so the transport now reads it on every frame of a plan. The plans keep their numbers: along the length they play where they did, and heights are now true (Wing view sits higher over the wing than when it was tuned).
