# ADR-0016: Online network from VATSIM public data, one demand-driven poller, the pilot followed by CID

- **Status:** Accepted
- **Date:** 2026-11-21

## Context

Phase 9 delivers the Online Flying workspace:

- online ATC grouped by facility (FR-NET-02);
- frequencies and ATIS (FR-NET-03);
- coverage and traffic on the map (FR-NET-04/05);
- an ATC assistant (FR-NET-06).

It also brings forward the METAR part of FR-OPS-10, live METARs. The pilot asked to follow their own connection by typing their VATSIM CID. Five decisions are hard to reverse:

1. where network data comes from, and who fetches it;
2. how stations are placed on airports and sectors;
3. how the pilot is identified (OAuth or CID);
4. where METARs come from and how they are decoded;
5. how network traffic joins the simulator's traffic on the map.

## Decision

### Public VATSIM data only, fetched by the API for every client

- **`packages/vatsim` holds the adapters (ACLs):**
  - data feed v3 (`data.vatsim.net/v3/vatsim-data.json`);
  - VATSpy reference data, whose current release comes from `api.vatsim.net/api/map_data/`;
  - the METAR service (`metar.vatsim.net`);
  - the public member API (`api.vatsim.net/v2/members/{cid}` and `/stats`).

  Each feed entry is validated on its own: one odd entry is dropped, never the whole picture. Observers, ATIS-only connections and positions without a COM-band frequency (`199.998`) are not controllers. Member names are never read, and the CIDs of other members never reach the clients.

- **Ports in `application`:** `NetworkFeedSource`, `AirspaceReferenceSource`, `NetworkMemberSource` and `MetarSource`. `OnlineNetworkService` and `WeatherService` hold the logic. Mock sources (`infrastructure/mock-network`) power `dev:mock` and e2e. In those runs CID `1000001` flies the simulated aircraft.
- **One poller, on demand (R12).** The feed is fetched at most every 15 s, the rate at which VATSIM regenerates it. It is fetched only while a client has asked for network data in the last 5 minutes. A request older than one poll triggers a single-flight fetch. Nothing is fetched at start-up, so a pilot who never opens Online Flying costs VATSIM nothing. A failed fetch keeps the last picture and marks it `stale`. With no picture at all, the routes answer `503 NETWORK_UNAVAILABLE`.
- **Transport (ADR-0005).** The `network` WS channel pushes only the feed status: `idle`, `ok`, `stale`, `unavailable` or `disabled`, with the picture time. The web bridge invalidates every `['network', 'data', …]` query on each event, so only the data on screen is refetched over REST. Data queries never poll on their own.
- `RC_NETWORK=vatsim|mock|none` and `RC_WEATHER=vatsim|mock|none`, plus one URL variable per VATSIM endpoint.

### Stations are placed with VATSpy, grouped in the domain

- `AirspaceIndex` and `groupStations` (`packages/domain/src/network`) are pure.
- **Airport stations.** The first callsign segment names the airport, by ICAO or, for three letters, by IATA/FAA LID (`JFK_TWR` → KJFK). Real airports win over VATSpy alias entries. Empty segments are tolerated (`EDDM_N__TWR`).
- **Facility.** The callsign suffix decides when it names one (`_DEP` is an approach connection serving departures). Otherwise the feed's facility code decides (`_RMP` on code 3 → GND).
- **Airspace stations (CTR, FSS).** The longest callsign prefix decides. It may name a sector position (`LON_S` → London South), a sector code (`LFFF`) or an upper airspace (`EURM` → its sectors' outlines).
- **Unknown places.** A station whose place is unknown is still listed, by its callsign prefix, without a position.
- **Coverage.** Sectors are drawn with their VATSpy outlines. Approach coverage is a 30 NM circle around the airport, drawn dashed because it is approximate: TRACON outlines are not in VATSpy.
- **Cache.** The parsed reference is cached in `RC_DATA_DIR/vatsim/airspace.json`, about 5 MB. It is refreshed weekly, and the stale copy serves when the download fails.
- **Phase 9 exit criterion:** 10 sample snapshots of real callsign shapes group correctly (`network.test.ts`). A trimmed, anonymised real feed groups correctly with the real VATSpy files (`vatsim.test.ts`).

### The pilot is followed by CID, not by VATSIM Connect

- The pilot types their CID on the PILOT page. It is stored on the device, like the SimBrief pilot ID. `GET /network/members/:cid` returns what the network shows of it:
  - the status: `flying`, `controlling`, `prefiled` or `offline`;
  - the connection: callsign, server and where it is seen;
  - the filed plan, with the assigned squawk;
  - the public ratings and hours, cached for 1 hour.
- VATSIM Connect OAuth (FR-NET-01) is **not** implemented:
  - The app transmits nothing to the network (FR-NET-07), so it needs no proof of identity.
  - Everything shown is public.
  - OAuth would need a client registered with VATSIM, plus a secret that a self-hosted install cannot ship.

  FR-NET-01 is therefore deferred. It is reopened only if a feature ever needs the pilot's private data.

- **What the CID enables:**
  - the status-strip indicator (`VATSIM AFR1234`);
  - the flight's airports, completed from the filed plan when no plan is loaded in the app;
  - the assigned squawk checked against the aircraft's transponder read-back;
  - leaving the pilot's own aircraft off the traffic.

### METARs from VATSIM's service, decoded in the domain

- These are the METARs VATSIM controllers work with, so the ATIS and the METAR agree. A pure decoder, `parseMetar` in `packages/domain/src/weather`, reads:
  - wind, including variable, gust, m/s and km/h;
  - visibility, in metres, statute miles and fractions, and CAVOK;
  - weather, clouds and vertical visibility;
  - temperature and dew point;
  - QNH in hPa and inHg;
  - the trend.

  It also derives the FAA flight category. An unknown group is skipped, never fatal, and the raw report is always shown.

- `WeatherService` caches each station for 5 minutes and asks only for the stations that are due, in one request. When the source is down it serves the last reports. `GET /weather/metar?ids=` takes 1 to 12 stations.
- The Operations › WEATHER page and the Online › ATIS page both use the same `MetarCard`. TAF and winds aloft remain Phase 12.

### Network traffic joins the map's traffic, without duplicates

- `GET /network/traffic?near=lat,lon&radiusNm=` returns network pilots as `TrafficTarget`s with `source: 'network'` (ADR-0012). The radius is at most 300 NM. The client asks once per ~10 km cell.
- Pilot clients (vPilot, xPilot) already inject network aircraft into the simulator under their callsign. A network target whose callsign the simulator shows is therefore dropped, as is the pilot's own connection. The filter groups "VATSIM traffic" and "ATC coverage" can be switched off on their own.

### Visual only

- **COM1 STBY.** The key sets a station's frequency in COM1 standby through the existing read-back command (`radio.setStandby`, ADR-0007). The pilot still swaps the frequency and calls ATC.
- **ATC assistant.** It compares the clearance the pilot copied (runway, SID, squawk, initial climb, departure frequency) with the departure loaded in the FMS, the transponder, the FCU altitude and COM1, and the cleared runway with the departure runways the departure airport's ATIS announces. It never sends anything (FR-NET-07). The public feed carries no runway or SID that ATC assigned (controllers keep those in their own clients), so the runway and SID are pre-filled from the start of the filed route (`SID/RWY`), marked _From filed plan, confirm with ATC_, and refilled when ATC amends the route; what the pilot types always wins. The ATIS runways are read from free text, best effort.

## Consequences

- ✅ Works without any VATSIM registration or secret, on any self-hosted install. Works for pilots and controllers alike.
- ✅ One fetch every 15 s at most for all devices, and none while nobody looks.
- ✅ The domain grouping is testable against real callsign shapes. VATSpy updates come in without code changes.
- ⚠️ A CID is not proof of identity: anyone on the paired devices can follow any CID. This is acceptable because the data is public and pairing already gates the API.
- ⚠️ Approach coverage is approximate (circles). SimAware TRACON outlines can replace it behind `AirspaceReferenceSource`.
- ⚠️ The reference download is large (VATSpy boundaries are a few MB from GitHub releases). It is cached weekly, and the stations are still listed, unlocated, until it is available.
- ❌ FR-NET-01 (OAuth) is deferred, not delivered.

## Alternatives considered

- **Each browser polls VATSIM directly.** Rejected. It multiplies the load per device (R12). It exposes the app to CORS changes. And it bypasses the shared cache.
- **Push the whole network picture over WS.** Rejected. About 2 MB per update, and clients need a few kilobytes of it.
- **VATSIM Connect for the CID.** Rejected for now, as above.
- **aviationweather.gov for METARs.** Rejected. Its reports can differ from what VATSIM controllers use, and it has its own rate limits.
