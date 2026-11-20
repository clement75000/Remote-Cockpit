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
- Optional TLS with a self-signed certificate generated on first run, for browsers that need secure contexts (e.g. wake-lock).

### Device pairing (Phase 1)

1. The backend shows a 6-digit pairing code and a QR code (console + `/settings` on localhost). It expires after 120 s.
2. The client posts the code to `POST /api/v1/pairing` and receives a random 256-bit device token. Only a hash of the token is stored server-side.
3. The token is sent as a bearer token on REST and WS, and paired devices can be revoked from settings.
4. Read-only scopes (`view`) versus `command` scope: a second monitor can be view-only.

### Input handling

- Every REST body, WS message and external API response is parsed with zod. Invalid input is rejected with Problem Details.
- `AircraftCommand` is a closed union. Profiles alone define `SimAction`s; calculator-code strings are constants in profiles, never built from user input.
- The taxi instruction parser is a strict tokenizer (allowlisted characters, max length 120).

### Secrets & third parties

- VATSIM Connect uses OAuth2 Authorization Code + PKCE. The token exchange happens on the backend, the client secret never reaches the browser, and access tokens are kept server-side.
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
