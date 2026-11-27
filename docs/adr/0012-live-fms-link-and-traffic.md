# ADR-0012: Live FMS flight plan and simulator traffic

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

- **Flight plan.** ADR-0011 loads plans from SimBrief or MSFS `.pln` files. Pilots asked for **the plan the aircraft is actually flying**, followed live: ATC changes the runway, a SID or STAR is added, constraints are modified in the MCDU. That plan lives in the aircraft's FMS, which runs as JavaScript in the avionics pages (FlyByWire A32NX). SimConnect cannot list it, and the A32NX exposes no stable variables for it (risk R3).
- **Traffic.** The moving map must also show the other aircraft around the user: AI traffic and multiplayer in MSFS now, online network traffic later (Phase 9).

## Decision

### FMS link (read-only, through the MSFS avionics debugger)

- **Transport.** When **Developer Mode** is on, MSFS 2020 and 2024 expose the Coherent GT debugger on port 19999 of the simulator PC. `GET /pagelist.json` lists the avionics pages; `ws://…/devtools/page/<id>` speaks the WebKit inspector protocol. Every 2 s the server evaluates one **read-only** script in the `A32NX_MCDU` page and closes the socket, so the simulator's own developer tools stay usable. To keep the work inside the avionics small, the page id is remembered (looked up again only when it stops answering) and each poll evaluates a tiny change probe (plan version, active leg, pending revision, flight number, CRZ FL, T/C and T/D); the full plan is serialised only when the probe changes, and at least every 30 s. The same approach is proven on the Working Title CJ4 in a sibling project.
- **What is read** (`a32nx-mcdu` → `fsInstrument.legacyFms.flightPlanService.active`, verified on a live A32NX at EDDM):
  - legs and discontinuities;
  - segments (SID / en route / STAR / approach via / approach / missed approach);
  - ARINC 424 leg types;
  - published and **pilot-entered** speed/altitude constraints;
  - the FMS active leg and a pending temporary revision;
  - flight number, cruise level, runways, procedures and alternate;
  - FBW's T/C and T/D pseudo-waypoints.

  Segments are identified by object identity, not class names, which may be minified in other builds.

- **Anti-corruption layer** (`infrastructure/src/fms`): a zod-validated snapshot is mapped to `FlightPlanInput`.
  - ARINC altitude descriptors: `@ G I X` at, `+ H J V` at or above, `- Y` at or below, `B` window, `C` at or above altitude 2.
  - The origin runway entry is dropped, discontinuities become `discontinuityAfter`, and legs without a fix use FBW's computed path end.
  - Tests run against a snapshot recorded from a real MCDU.
- **The app follows the aircraft.** While the FMS can be read, the app shows the FMS plan with the FMS's own active leg (no sequencing guess). It is republished only when its content changes. An empty MCDU means no plan in the app, even if a plan was imported, because that is what the aircraft holds (for example after a new or restarted flight). Imported plans apply only once the FMS can't be read: after 3 failed reads in a row (simulator closed, Developer Mode off), or for aircraft without the link.
- **New flight.** SimConnect's `FlightLoaded` system event (a new flight, a restart or a saved flight) becomes `simulator.flightLoaded`. It clears the imported plan of the previous flight and restarts sequencing.
- **Settings and status.**
  - `RC_FMS_LINK=auto|on|off` (`auto` = on with the real simulator) and `RC_AVIONICS_DEBUGGER_URL`.
  - The link state is reported with what to do: Developer Mode off, aircraft not loaded, plan empty.

### Traffic

- **Simulator.** `SimConnectTransport` requests the aircraft within 40 NM every 2 s (`SimConnect_RequestDataOnSimObjectType`, `AIRCRAFT`). It reads callsign (airline + flight number, else ATC id), model, position, altitude, heading, ground speed, vertical speed and on-ground. The user aircraft is the object at the user's own position and is left out.
- **Flow.** A `traffic.updated` domain event feeds the `TrafficService`, which keeps the latest picture and clears it on disconnect. The `traffic` WS channel carries it at 1 Hz.
- **Mock.** The Mock provider publishes three synthetic aircraft around CDG (arrival, holding, taxiing).
- **Display.** Small aircraft symbols rotated to heading, in the "selected" cyan. TCAS-style labels: callsign and relative altitude in hundreds of feet with a trend arrow at ±500 ft/min (`AFR1234 +05↑`); ground traffic shows the callsign only. It is part of the **Traffic** group of the map layer filter. Network traffic (Phase 9) will publish the same `TrafficTarget`s with `source: 'network'`.

## Consequences

- ✅ The app shows the route the aircraft really flies, including ATC changes made in the MCDU, with real constraints. This answers most of risk R3 for the A32NX.
- ✅ Read-only: the script calls no method that changes the plan.
- ⚠️ Requires Developer Mode, and depends on FBW internals. If an A32NX update renames them, the link reports "this A32NX version may not be supported" and the app falls back to imported plans. The fix is confined to `a32nx-fms-script.ts` and its recorded fixture.
- ⚠️ T/C and T/D appear only once FBW has computed its vertical profile (performance data complete).
- ⚠️ No TCAS logic: traffic is a situational picture, not collision avoidance.

## Rationale

| Lens            | Rationale                                                                                                  |
| --------------- | ---------------------------------------------------------------------------------------------------------- |
| Aviation        | The plan and active leg are the aircraft's own; traffic labels follow TCAS display conventions.            |
| UX              | No export or import step: the tablet follows the MCDU. Traffic can be hidden with the layer filter.        |
| Technical       | One evaluated script per poll, closed socket; zod-validated ACL; recorded real snapshot as test fixture.   |
| Maintainability | Aircraft-specific code in one script + mapper; other aircraft (CJ4, A380X) add a reader behind the port.   |
| Scalability     | One server-side poll whatever the number of devices; traffic merged from several sources into one channel. |
