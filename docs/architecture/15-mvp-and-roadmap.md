# 15 — MVP Plan & Development Roadmap

> Deliverables covered: **(19) MVP Plan**, **(21) Development Roadmap**

## 19. MVP definition

The **MVP is Phases 0–4**: a tablet companion that connects to the A32NX, shows the aircraft on a moving map and an airport diagram, and guides taxi from an ATC clearance. This is the narrowest slice that delivers the core value, situational awareness on the ground and in the air, and exercises every architectural layer:

- provider
- domain
- application
- API
- WS
- React Query
- UI

**MVP success criteria:**

- P2 (Sam) can taxi at a major airport from a typed clearance without opening another tool.
- Connection loss is visible and recovers by itself.
- Domain/application coverage is ≥ 80%, and the e2e Startup + Taxi flows are green against the Mock provider.

## 21. Roadmap (no phase skipped; each ships a working increment)

| Phase                      | Increment                                                                                                                                               | Exit criteria (in addition to the Definition of Done)                        |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| **0 Foundation**           | Monorepo, tooling, CI, standards, docs, layered packages, shell with 4 workspaces + themes, `/health`                                                   | CI green; boundary violation fails lint; docs complete                       |
| **1 Connectivity** ✅      | `ISimulatorProvider` contract suite; Mock + Test providers; SimConnect adapter + A32NX profile (read); SimBridge client (health); pairing; status strip | Live A32NX shows connection, aircraft, phase; Mock passes the contract suite |
| **2 Moving map** ✅        | MapLibre + OSM tiles behind `IMapProvider`; aircraft symbol, track vector, GS; north-up/track-up                                                        | Position 5 Hz smooth; auto-centre + pan-break                                |
| **3 Airport maps** ✅      | OSM Overpass airport adapter → `Airport` + `TaxiGraph`; runways, taxiways, stands, holding points; cache                                                | Aircraft geo-referenced at 5 major airports (error < 5 m)                    |
| **4 Taxi assistant** ✅    | Parser, resolver, progress tracker, deviation + hold-short alerts                                                                                       | E2E taxi flow green; parser/resolver ≥ 90% coverage                          |
| **5 Flight plan** ✅       | Flight plan source (SimBrief OFP + sim plan); legs, procedures, constraints on map; sequencing                                                          | Active leg matches the FMS on 3 test routes                                  |
| **6 VNAV** ✅              | Vertical profile calculator, TOC/TOD/BOD, deviation, descent advisor                                                                                    | Within ±2 NM of FMS TOD on test routes (advisory label)                      |
| **7 Flight Deck ctrls** ✅ | Commands + read-back; FCU, AP, lighting, engines/APU, radios, ground                                                                                    | p95 round-trip < 150 ms; guarded actions                                     |
| **8 Checklists** ✅        | 15 A320 normal checklists, auto-sensing, persistence                                                                                                    | E2E checklist completion; survives reload                                    |
| **9 VATSIM** ✅            | Feed adapter, controllers/frequencies/ATIS, coverage, traffic, OAuth, ATC assistant                                                                     | Correct facility grouping for 10 sample snapshots                            |
| **10 Weight & Balance** ✅ | Loadsheet, CG envelope, limits, optional boarding push                                                                                                  | Matches reference loadsheets within 0.1% MAC                                 |
| **11 Performance** 🚧      | Licensing ADR; clean-room takeoff/landing model; warnings                                                                                               | Within published tolerance on reference cases; "sim only" label              |
| **12 Enhanced EFB** ✅     | Weather, SimBrief OFP viewer, departure/arrival briefings                                                                                               | Briefings generated from OFP + weather                                       |

**Pilot-first UX track** (between Phases 11 and 12): UX-0 to UX-9 of [17-pilot-ux-redesign](17-pilot-ux-redesign.md) are delivered. They cover six sections and Home, the global alerts, FCU v2, checklist v2 with focus mode, taxi v2 with touch clearance entry, display preferences, and the TRK-FPA, ALT increment and pushback read-back. Their decision is [ADR-0019](../adr/0019-pilot-first-navigation-and-home.md).

Pushback v1 (FR-FD-08, partly): a PUSHBACK card on Airport › SERVICES calls and releases the tug and drives it with speed and steering sliders and STOP, each confirmed by read-back. There is no pushback map yet; the factor signs and the tug call through `PUSHBACK WAIT` still need checking against a live A32NX.

Ground operations view (issue #117): an AIRCRAFT card heads Airport › SERVICES with an original top-down outline of the aircraft. Its chips mark the three doors (closed green, open or moving amber), the jet bridge, GPU, baggage and catering trucks, and the refuelling and boarding state, each where it happens. Door and vehicle chips send the same commands as DOORS and GROUND SERVICES; doors ask for confirmation first, as there. The simulator does not report the jet bridge or the trucks, so their chips stay neutral; refuelling and boarding are displays, started from Weight & Balance.

Phase 11 status: the licensing ADR ([ADR-0018](../adr/0018-clean-room-takeoff-landing-performance.md)), the model, the warnings, the label and the Operations › PERF pages are delivered. The exit criterion is open until the flyPad reference cases in `packages/performance/src/takeoff-landing/reference-cases.ts` are recorded and met. Follow-up (issue #115, ADR-0018 amendment 1): clearway, stopway and displaced threshold entries, the takeoff run required, and a runway margin diagram beside the result. The airport data does not provide the declared distances yet, so the pilot types them from the chart.

Phase 12 status: Operations › OFP (fuel, weights, times, planned METAR/TAF) and Operations › BRIEF (departure and arrival briefings with threats) are delivered. The briefings are generated from the SimBrief OFP and the live METARs, falling back to the OFP's ([ADR-0020](../adr/0020-briefings-from-ofp-and-weather.md)). TAF decoding and winds aloft (the rest of FR-OPS-10) are future work.

**Cadence:** each phase closes with an architecture review ("did this phase add debt?"), a docs update and a tagged release (`v0.<phase>.0`).

### Rationale

| Lens            | Rationale                                                                                                      |
| --------------- | -------------------------------------------------------------------------------------------------------------- |
| Aviation        | The early phases target the highest-risk real-world area for simmers: ground navigation and runway incursions. |
| UX              | Value from the first increment; every phase is usable on its own.                                              |
| Technical       | Phase 1 builds the riskiest integration (the composite provider) first, which retires risk early.              |
| Maintainability | Strict phase exit criteria prevent half-finished features piling up.                                           |
| Scalability     | Infrastructure (map provider, contract suite) lands before the features that multiply on it.                   |
