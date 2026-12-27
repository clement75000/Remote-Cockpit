# Running Remote Cockpit

How to start the server, and which mode to use when. Requirements: Node ≥ 22 and the pnpm version
pinned in `package.json` (`packageManager`). Without pnpm installed, use `npx pnpm@<version>`;
`start.ps1` does this for you.

## Which mode?

| Mode     | Simulator                          | Web app                             | Use it for                                  |
| -------- | ---------------------------------- | ----------------------------------- | ------------------------------------------- |
| **prod** | Real MSFS (SimBridge + SimConnect) | Built, served by the API on `:4380` | Flying: open it on the tablet over the LAN  |
| **dev**  | Real MSFS                          | Vite with hot reload on `:5173`     | Developing against the real simulator       |
| **mock** | Simulated A32NX, no MSFS needed    | Vite with hot reload on `:5173`     | Developing or demoing without the simulator |

## Quick start (Windows): `start.ps1`

```powershell
.\start.ps1                # prod: build, then serve API + web on http://<this-pc>:4380 (LAN)
.\start.ps1 prod -Local    # prod, reachable from this PC only (binds 127.0.0.1)
.\start.ps1 prod -NoBuild  # prod, reuse the existing build (faster restart)
.\start.ps1 dev            # API on the real simulator (:4380) + web with hot reload (:5173)
.\start.ps1 mock           # same as dev, with the simulated A32NX; pairing code 424242
```

What the script does for you:

- runs `pnpm install --frozen-lockfile` if `node_modules` is missing;
- leaves your PowerShell window untouched: every `RC_*` variable and the current folder are
  restored on exit;
- honours `RC_*` variables you set beforehand (e.g. `$env:RC_AIRPORT_DATA='overpass'`), but
  ignores mock-only settings (`RC_SIM_PROVIDER=mock`, `RC_AIRPORT_DATA=mock`, `RC_MOCK_SCENARIO`)
  in dev and prod, and never allows a fixed `RC_DEV_PAIRING_CODE` in prod;
- in prod, loads optional overrides from a root `.env` file (see `.env.example`);
- starts the servers with `node` directly, so Ctrl+C stops them at once (no
  "Terminate batch job (Y/N)?" hang).

## pnpm commands (any OS)

```sh
pnpm install
pnpm dev                                        # = start.ps1 dev   (node scripts/dev.mjs)
node scripts/dev.mjs --mock                     # = start.ps1 mock  (API on mock + web)
pnpm --filter @remote-cockpit/api dev:mock      # API only, simulated A32NX, watch mode
pnpm --filter @remote-cockpit/api start:mock    # API only, simulated A32NX, no watch
pnpm build && pnpm --filter @remote-cockpit/api start   # prod: API serves apps/web/dist on :4380
```

Note: `pnpm start` binds to `127.0.0.1` by default; set `RC_HOST=0.0.0.0` to reach it from a
tablet (pairing is still required).

## Mock mode in detail

Mock mode loads `apps/api/.env.mock`:

| Setting                      | Effect                                                         |
| ---------------------------- | -------------------------------------------------------------- |
| `RC_SIM_PROVIDER=mock`       | Simulated A32NX instead of MSFS                                |
| `RC_DEV_PAIRING_CODE=424242` | Fixed pairing code, so you don't need to read it from the logs |
| `RC_AIRPORT_DATA=mock`       | Built-in airport layouts, no Overpass/OSM requests             |
| `RC_NETWORK=mock`            | Mock VATSIM network around Paris; track CID `1000001`          |
| `RC_WEATHER=mock`            | Mock METARs                                                    |

Choose the scenario with `RC_MOCK_SCENARIO=flight` (default, airborne) or `ground` (parked, for
the taxi assistant):

```powershell
$env:RC_MOCK_SCENARIO='ground'; .\start.ps1 mock
```

`RC_MOCK_TIME_SCALE` (1–10, default 1) runs the scenario faster than real time, at the same
sample rate. The e2e servers use 3.

Never use mock mode on an untrusted network: the pairing code is fixed and public.

## Pairing a device

Open the web app (`http://<this-pc>:4380` in prod, `http://localhost:5173` in dev/mock) and enter
the pairing code. In prod and dev the code is printed in the API logs; in mock it is `424242`.
Paired device tokens are stored (hashed) in `RC_DATA_DIR` (default `.data`).

## Recording a session

To capture a play session for debugging (commands, WS telemetry, your notes):

```sh
pnpm record              # dev on the real simulator
pnpm record mock         # dev on the simulated A32NX
pnpm record prod         # built app on :4380 (run pnpm build first)
node scripts/flight-recorder/record.mjs --attach http://127.0.0.1:4380 --code 123456
```

Type a note and press Enter to mark a moment; Ctrl+C stops and writes
`.data/recordings/<timestamp>/` with a `summary.md`. Re-run the analysis with
`pnpm record:analyze`.

### Standalone recorder for beta testers

Testers who run the installed app have no repository or Node.js. Build the recorder as one
Windows executable (needs Node ≥ 25.5) and send them the file:

```sh
pnpm record:exe          # → dist/recorder/RemoteCockpitRecorder.exe
```

What the tester does:

1. Start Remote Cockpit as usual, then double-click `RemoteCockpitRecorder.exe`. The `.exe` is not
   code-signed, so the first launch needs SmartScreen's "More info" → "Run anyway".
2. Type the 6-digit pairing code shown in the Remote Cockpit server window.
3. Fly. Whenever something looks wrong, type a short note in the recorder window and press Enter.
4. Type `stop` and press Enter. The recorder writes `recordings\<timestamp>.zip` next to the `.exe`
   and opens it in Explorer. The tester sends you that zip.

Unzip it into `.data/recordings/` and run `/flight-debug <folder>` in Claude Code. `session.json`
records the commit the recorder was built from and the tester's Windows version. The
`simulator.connection` channel shows the simulator version (2020/2024).

Limitation: an attached recorder cannot see the server's own output, so `api.log` stays empty.
Ask the tester to copy the server window's text if the summary points to a server-side problem.
Command results, notes and all telemetry are still recorded.

## Useful settings

All optional; full list with defaults in `.env.example`.

| Variable              | Values                                | Default                 |
| --------------------- | ------------------------------------- | ----------------------- |
| `RC_HOST` / `RC_PORT` | bind address / port                   | `127.0.0.1` / `4380`    |
| `RC_SIM_PROVIDER`     | `none` \| `mock` \| `simbridge`       | `simbridge`             |
| `RC_SIMBRIDGE_URL`    | SimBridge address                     | `http://127.0.0.1:8380` |
| `RC_AIRPORT_DATA`     | `overpass` \| `mock` \| `none`        | `overpass`              |
| `RC_NETWORK`          | `vatsim` \| `mock` \| `none`          | `vatsim`                |
| `RC_WEATHER`          | `vatsim` \| `mock` \| `none`          | `vatsim`                |
| `RC_FMS_LINK`         | `auto` \| `on` \| `off`               | `auto`                  |
| `RC_MAP_TILES`        | `openstreetmap` \| `custom` \| `none` | `openstreetmap`         |
| `RC_MAP_TERRAIN`      | `terrarium` \| `custom` \| `none`     | `terrarium`, see below  |
| `RC_DATA_DIR`         | folder for pairings and caches        | `.data`                 |
| `RC_LOG_LEVEL`        | pino log level                        | `info`                  |

With `RC_MAP_TERRAIN=terrarium`, the browser loads the ground heights of **FLT › VNAV › 3D** from Amazon S3, for the area on screen. That is the default with the OpenStreetMap base map. When `RC_MAP_TILES` is `none` or `custom`, the default is `none`, so an offline setup contacts no new server. Set `none` to never request them. `custom` takes `RC_MAP_TERRAIN_URL`, for example a tile server on your network.

## Tests and checks

```sh
pnpm lint && pnpm typecheck && pnpm test
pnpm e2e                                        # reuses a running pnpm dev
E2E_WEB_PORT=5183 E2E_API_PORT=4390 pnpm e2e    # isolated servers (ground scenario, mock clock ×3)
```

The e2e suite runs in two projects. `tablet-landscape` runs every test. `tablet-portrait` runs
only tests tagged `@layout` (`test('…', { tag: '@layout' }, …)`): tag a test there when what it
checks depends on the orientation.
