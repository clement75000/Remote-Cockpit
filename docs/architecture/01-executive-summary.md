# 01 — Executive Summary & Product Vision

> Deliverables covered: **(1) Executive Summary**, **(2) Product Vision**

## 1. Executive Summary

**Remote-Cockpit** is a Pilot Operations Platform for Microsoft Flight Simulator (2020 and 2024). It runs in a browser on a tablet, a second monitor, a desktop or a home-cockpit touchscreen. From there the pilot can work the aircraft, see where they are, and handle the operational paperwork of an airline flight without looking at the virtual cockpit.

It combines in one coherent tool what pilots today spread across five or six utilities:

| Capability                                         | Replaces / complements                         |
| -------------------------------------------------- | ---------------------------------------------- |
| Remote FCU, lighting, engines, systems, ground ops | Virtual-cockpit mouse clicking, keyboard binds |
| Moving map, airport diagrams, taxi assistant       | Alt-tabbing to Navigraph / LittleNavMap        |
| Flight plan, VNAV vertical profile                 | Mental arithmetic, MCDU page flipping          |
| W&B, performance, checklists, briefings, weather   | Paper, spreadsheets, the in-sim flyPad         |
| VATSIM controllers, ATIS, frequencies, traffic     | vatspy, VATSIM Radar, browser tabs             |

**Primary aircraft:** FlyByWire A32NX. The architecture is **aircraft-agnostic**: support for the A380X, Fenix A320, CJ4 and PMDG types is added through _aircraft profiles_, not code changes in the core.

**Integration strategy:** **SimBridge + SimConnect**, composed behind one `ISimulatorProvider` port. SimBridge is used for what it provides (MCDU, SimBrief, terrain). SimConnect, with the MobiFlight WASM module for LVARs and H-events, provides live state and commands. SimBridge exposes no general variable API, so this composite is required to meet the Flight Deck requirements. See [ADR-0003](../adr/0003-simbridge-plus-simconnect.md).

**Architecture:**

- Clean Architecture and DDD in a pnpm/Turborepo monorepo.
- Pure, simulator-independent domain packages, which carry the 80%+ test-coverage target.
- A Fastify backend as the single composition root and the only place that talks to the simulator.
- A React 19 + Fluent UI v9 frontend organised by **pilot workspaces**, not technical systems.

**Delivery:** 13 phases (0–12). Each one is a shippable increment with a strict Definition of Done. This document set plus the Phase 0 foundation is the first increment.

## 2. Product Vision

> _"Everything the pilot needs, nothing they don't, exactly when they need it."_

### Vision statement

Give every simulator pilot the operational support of an airline flight deck: an EFB, an airport moving map, a vertical-profile monitor and a crew-coordination aid. The aim is less workload and better situational awareness in **every phase of flight**, from cold & dark to securing the aircraft.

### Design tenets

1. **Workflow before system.** Screens follow what the pilot is doing ("I'm taxiing", "I'm preparing descent"), not how the aircraft is built ("the hydraulic bus").
2. **Glanceable first.** The most important value on any screen can be read in under one second at arm's length.
3. **Never surprise the pilot.** Every command shows Pending → Confirmed / Failed. Nothing happens silently, and nothing irreversible happens without a guard.
4. **Advisory, not authoritative.** Computed VNAV, performance and taxi routes are decision _support_. The aircraft FMS, the ATC instruction and the pilot remain the authority. This is stated visibly.
5. **Aircraft-honest.** Modules appear only when the active aircraft supports them, so no control ever appears that does nothing.
6. **Operational vocabulary.** The UI uses the pilot's terms: FCU, SEL ALT, TOD, ZFW, FLEX, HOLD SHORT, CTR.

### Rationale

| Lens            | Rationale                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------------ |
| Aviation        | Mirrors airline EFB and crew-procedure philosophy: task sharing, read-back, phase-based checklists.    |
| UX              | One tool and one mental model per phase reduce head-down time and context switching.                   |
| Technical       | The composite provider and aircraft profiles isolate volatile simulator APIs from stable domain logic. |
| Maintainability | Workspace-based features can be developed, tested and released independently.                          |
| Scalability     | New aircraft, map providers or online networks are plugged in as adapters without touching the core.   |

### Explicit non-goals

- Replacing the in-sim MCDU or FMS logic. The app never _computes the aircraft's_ flight plan.
- Automating ATC communication, or any voice/text transmission on VATSIM. This is forbidden by design.
- Real-world operational use. All outputs are marked **"For simulation use only."**
