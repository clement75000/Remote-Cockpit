# ADR-0010: Taxi assistant — clearance parsing, ordered routing, client-side monitoring

- **Status:** Accepted
- **Date:** 2026-11-20

## Context

Phase 4 turns a typed ATC taxi clearance into guidance (FR-NAV-05 to 08):

- parse the phraseology;
- draw the cleared route;
- count down to the clearance limit;
- alert on deviations, on runways ahead and on passing the hold-short point.

The airport data comes from OSM (ADR-0006). It has unnamed connectors, holding points that are sometimes missing, and no hotspots. Alerts must arrive within a fraction of a second of the aircraft moving.

## Decision

- **Parser (pure, `maps/core/taxi`).**
  - It is a small recursive-descent parser over the ICAO phraseology:
    - `TAXI [TO <runway | HOLDING POINT x [RUNWAY r] | STAND s>] VIA <taxiways> [CROSS RUNWAY r [AND r]] [HOLD SHORT [OF] <runway | TAXIWAY t>]`;
    - case and punctuation are ignored;
    - runway designators are normalised (`9` → `09`).
  - It returns a structured clearance or an error that says what was expected.
  - The app shows a canonical **read-back**, so the pilot catches a misunderstanding before moving, as with a real read-back to ATC.
- **Resolver (pure, run on the server).** It runs Dijkstra over the state `(graph node, index in the VIA list)`:
  - **Order is enforced:** a taxiway may only be left for the next taxiway in the clearance.
  - **Unnamed connectors** are allowed at a cost penalty (×2). Before the first cleared taxiway, taxilanes and the taxiway the aircraft is on are also allowed, so the route can leave a stand.
  - **Runways are never taxied along:** only crossed at shared vertices. Each crossing is reported with whether the clearance covers it. An uncleared crossing produces a warning, never a silent route.
  - **The limit is a holding point linked to the runway, close to the last cleared taxiway.** Without one in the data, the position is estimated 90 m from the centreline (Annex 14, code C/D instrument runway) and marked _estimated_.
  - The route starts from the aircraft's position, snapped to the nearest taxiway within 150 m.
- **Monitoring runs on the tablet.** `trackTaxiProgress` is pure and cheap, so the client runs it on every 5 Hz sample with no round trip. It reports:
  - remaining distance and the next taxiway;
  - limit ahead (≤ 100 m), limit reached, limit passed;
  - off route (> 15 m), wrong taxiway;
  - runway ahead (crossing on the route, or any runway within ±45° of the heading and ≤ 100 m);
  - on runway, cleared or not.
- **Presentation.**
  - Flight-deck wording: upper-case titles, red for warnings, amber for cautions, never colour alone.
  - Warnings use an assertive live region and cautions a polite one. Changing distances sit outside the live regions, so screen readers are not flooded.
  - The route is drawn in managed magenta, as the active route on a navigation display. Its limit is a red stop marker.
- **Advisory only.** Every screen says so. The assistant never replaces ATC, the chart or the lookout.

### Amendment (real-data validation, LSZH)

- **Apron movement before the clearance.** ATC clearances name taxiways from the point where the aircraft joins the manoeuvring area. Getting there from a stand uses apron taxilanes the clearance does not name. Before the first VIA taxiway, the resolver therefore allows any taxiway, at a 1.5× cost for named ones not belonging to the start.
- **The route starts at the aircraft.** When the nearest mapped taxi line is more than 10 m away (stands often are), the route begins with a link from the aircraft. This avoids a false OFF ROUTE alert at the stand.
- **Uncleared runway crossings are a last resort.** Each one costs the equivalent of 20 km of taxiing. A crossing appears only when no other route exists, and is then flagged as needing clearance.

## Consequences

- ✅ The full clearance → route → alert chain is testable without a simulator: a ground-only mock loop (`RC_MOCK_SCENARIO=ground`) drives an end-to-end test.
- ✅ The Mock provider flies real Paris-CDG geometry (an OpenStreetMap extract in `packages/infrastructure/src/mock-simulator/lfpg-departure.ts`). It departs stand R01, taxis `VIA N B Q Q5 HOLD SHORT 27L` exactly on the centrelines, then takes off from 27L. The offline mock airport is the same subset, so mock and real airport data agree, and tests use real taxiway names.
- ✅ Route resolution stays next to the airport cache. Monitoring has zero latency and works through brief network drops.
- ⚠️ Quality depends on the data (R6). Missing holding points become estimated positions, and fragmented graphs become "no route" with an explanation. A charted source (Navigraph, R11) would improve both.
- ⚠️ Phraseology varies by country. The parser covers ICAO forms and common shortcuts. Unknown words are reported, never guessed.

## Rationale

| Lens            | Rationale                                                                                                   |
| --------------- | ----------------------------------------------------------------------------------------------------------- |
| Aviation        | Read-back, explicit crossing clearance and hold-short alerts target runway incursions, the top ground risk. |
| UX              | One input line; the route appears on the map the pilot is already watching; alerts are worded, not coded.   |
| Technical       | An ordered state-space search expresses "follow these taxiways in this order" exactly; pure functions.      |
| Maintainability | Parser, resolver and tracker are separate pure modules with ≥ 90 % coverage enforced in CI.                 |
| Scalability     | Provider-independent: any source that shares vertices at intersections (OSM, AMDB) works unchanged.         |
