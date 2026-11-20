# 02 — User Personas

> Deliverable covered: **(3) User Personas**

Personas drive prioritisation. Each feature in [03-requirements](03-requirements.md) is tagged with the personas it serves.

---

## P1 — "Line Pilot" Alex (airline-procedure simmer)

|             |                                                                              |
| ----------- | ---------------------------------------------------------------------------- |
| Setup       | Single 34" monitor, MSFS 2024, FBW A32NX, iPad on a stand                    |
| Flies       | 2–3 sectors a week, full SimBrief OFP, cold & dark to parking                |
| Goals       | Fly by the book: correct W&B, performance, checklists, briefings             |
| Pain points | Alt-tabbing breaks immersion; flyPad is small; no vertical-profile awareness |
| Needs most  | Operations (EFB), Checklists, VNAV, Performance                              |
| Quote       | _"I want my tablet to be my EFB, like the real thing."_                      |

## P2 — "Online Regular" Sam (VATSIM pilot)

|             |                                                                          |
| ----------- | ------------------------------------------------------------------------ |
| Setup       | Laptop + second monitor, MSFS 2020, A32NX, flies events                  |
| Flies       | Busy event airports (EGLL, KJFK, EDDF)                                   |
| Goals       | Never get lost taxiing; know who to call and on which frequency          |
| Pain points | Complex taxi clearances, missed frequency handoffs, unknown ATC coverage |
| Needs most  | Taxi Assistant, Airport Maps, VATSIM controllers/ATIS, ATC awareness     |
| Quote       | _"Taxi via A, A3, B, hold short 26L... where is A3?"_                    |

## P3 — "Home Cockpit Builder" Jordan

|             |                                                                             |
| ----------- | --------------------------------------------------------------------------- |
| Setup       | Physical A320 shell, 3 projectors, 2 touchscreens, no mouse in the cockpit  |
| Flies       | Long sessions; wants zero mouse interaction                                 |
| Goals       | Touchscreen overhead/FCU substitutes; large, reliable controls              |
| Pain points | Cannot reach the virtual cockpit with a mouse; latency in existing tools    |
| Needs most  | Flight Deck workspace, touch targets, low latency, kiosk/fullscreen layouts |
| Quote       | _"Every button must work the first time, with gloves-sized targets."_       |

## P4 — "Casual Explorer" Robin

|             |                                                                   |
| ----------- | ----------------------------------------------------------------- |
| Setup       | Desktop, occasional flights, learning the Airbus                  |
| Flies       | Short hops, often from a hot start                                |
| Goals       | Understand what to do next; not get overwhelmed                   |
| Pain points | Too many systems, unclear procedures                              |
| Needs most  | Guided checklists, ECAM quick actions, moving map, clear defaults |
| Quote       | _"Just tell me the next step."_                                   |

---

## Persona → workspace priority

| Workspace        | P1 Alex | P2 Sam | P3 Jordan | P4 Robin |
| ---------------- | ------- | ------ | --------- | -------- |
| Flight Deck      | ●●      | ●      | ●●●       | ●●       |
| Navigation       | ●●●     | ●●●    | ●●        | ●●       |
| Operations (EFB) | ●●●     | ●●     | ●●        | ●●       |
| Online Flying    | ●       | ●●●    | ●         | ○        |

### Rationale

| Lens            | Rationale                                                                                                               |
| --------------- | ----------------------------------------------------------------------------------------------------------------------- |
| Aviation        | Reflects real crew roles. P1 is the procedure-driven PM, P2 the ATC-facing PF, P3 the hardware-integrated flight deck.  |
| UX              | Explicit personas prevent designing for "everyone" and give defaults: Robin gets guidance, Jordan gets density control. |
| Technical       | P3's latency needs set the telemetry NFRs (< 150 ms command round-trip).                                                |
| Maintainability | Features trace to personas, so dead features are easy to identify and remove.                                           |
| Scalability     | New personas (e.g. a virtual-airline dispatcher) map onto existing workspaces.                                          |
