# 14 — Security Design

> Deliverable covered: **(18) Security Design**

## 18.1 Threat model (STRIDE summary)

The backend can **command an aircraft and the simulator PC's local services**, and it is reachable over the home LAN.

| Threat                 | Example                                                             | Control                                                           |
| ---------------------- | ------------------------------------------------------------------- | ----------------------------------------------------------------- |
| Spoofing               | Another device on the LAN (guest Wi-Fi, IoT) sends commands         | Device pairing + bearer tokens                                    |
| Tampering              | Malformed payload tries to inject an arbitrary LVAR/calculator code | Intent-only commands, zod validation, profile whitelist           |
| Repudiation            | "Who turned the engine master off?"                                 | Command audit log (device id, command, timestamp, result)         |
| Information disclosure | VATSIM OAuth secret or SimBrief username leaked                     | Secrets only in backend env; never sent to the client             |
| Denial of service      | Command flooding destabilises the sim                               | Per-device rate limit (e.g. 20 cmd/s), bounded queues             |
| Elevation of privilege | Using the API to read arbitrary files via the SimBridge file API    | The backend never proxies arbitrary paths; no generic passthrough |

## 18.2 Controls

### Network exposure

- The default bind is `127.0.0.1`. LAN exposure (`RC_HOST=0.0.0.0`) is an explicit opt-in, with a startup log warning.
- CORS: an allowlist of the configured web origins. No wildcards with credentials.
- HTTP rate limit (`@fastify/rate-limit`): 1200 requests per minute per LAN device, answered with 429 beyond that. Requests from the PC itself (`127.0.0.1`, `::1`) and the `/ws` upgrade are exempt: local processes already have full access, and each device keeps one socket that must authenticate first.
- Optional TLS with a self-signed certificate generated on first run, for browsers that need secure contexts (e.g. wake-lock).

### Device pairing (Phase 1)

1. The backend logs a 6-digit pairing code in its console. Only one code is valid at a time, and it rotates:
   - after 10 minutes;
   - after a successful pairing;
   - after 5 wrong guesses. This caps brute force at 5 tries per 10⁶ codes.
2. The client posts the code to `POST /api/v1/pairing` and receives a random 256-bit device token. Only the token's SHA-256 is stored, in `<RC_DATA_DIR>/devices.json`, written atomically. Codes are compared in constant time.
3. The token is sent as a bearer token on REST and as the first WS message.
4. `RC_DEV_PAIRING_CODE` fixes the code for development and e2e. The API logs a warning when it is set.

**Implemented in Phase 1:** steps 1 to 4.
**Still planned:**

- QR code and a `/settings` page;
- revoking devices from the UI (for now, delete the entry from `devices.json`);
- read-only `view` scope versus `command` scope. Deferred past Phase 7: every paired device may send commands. Guarded actions are enforced by the server ([ADR-0014](../adr/0014-flight-deck-commands.md)), whatever the client.

### Input handling

- Every REST body, WS message and external API response is parsed with zod. Invalid input is rejected with Problem Details.
- `AircraftCommand` is a closed union. Profiles alone define `SimAction`s; calculator-code strings are constants in profiles, never built from user input.
- The taxi instruction parser is a strict tokenizer (allowlisted characters, max length 120).
- Parsers of uploaded or downloaded text (`.pln` flight plans, METARs, tile URL templates) avoid backtracking regexes: they scan with `indexOf` or loops, so a crafted input can't hang the API (CodeQL `js/polynomial-redos`). Tests check large crafted inputs finish quickly.

### Secrets & third parties

- VATSIM Connect uses OAuth2 Authorization Code + PKCE. The token exchange happens on the backend, the client secret never reaches the browser, and access tokens are kept server-side.
- The browser loads map tiles straight from their servers, so these see the pilot's IP address and the area on screen: OpenStreetMap for the base map (`RC_MAP_TILES`), Amazon S3 for the terrain of FLT › VNAV › 3D while its `TERRAIN` key is on (`RC_MAP_TERRAIN`). Each can point at a server of your own or be `none`. Terrain is only on by default beside the OpenStreetMap base map.
- `.env` files are git-ignored, and `.env.example` documents the variables.
- Dependency hygiene: `pnpm audit` in CI, Renovate/Dependabot for updates, pinned versions, lockfile committed.

### Safety-related UI controls (defence in depth)

- `GuardedAction` for ENG MASTER, APU, doors and loadsheet push.
- In-flight rejection rules in the domain, e.g. a door command is rejected when airborne.

### Rationale

| Lens            | Rationale                                                                                 |
| --------------- | ----------------------------------------------------------------------------------------- |
| Aviation        | Guarded switches and an audit trail mirror flight-deck guards and the CVR/FDR philosophy. |
| UX              | Pairing is a one-time, 10-second QR flow, after which access is seamless.                 |
| Technical       | A closed command set removes a whole injection class against the sim.                     |
| Maintainability | Security controls are centralised in the API, the one entry point.                        |
| Scalability     | Scoped tokens allow multi-device setups (a view-only tablet for a second "crew member").  |
