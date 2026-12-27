import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { isValidTileTemplate, type TerrainEncoding } from '@remote-cockpit/maps';
import { DEFAULT_SIMBRIEF_URL } from '@remote-cockpit/infrastructure';
import {
  DEFAULT_OVERPASS_ENDPOINT,
  DEFAULT_TERRAIN_MAX_ZOOM,
} from '@remote-cockpit/maps/providers';
import {
  DEFAULT_VATSIM_API_URL,
  DEFAULT_VATSIM_DATA_URL,
  DEFAULT_VATSIM_MAP_DATA_URL,
  DEFAULT_VATSIM_METAR_URL,
} from '@remote-cockpit/vatsim';

/**
 * Built web app. `src/` (dev, tsx) and `dist/` (bundle) are both one level below `apps/api`,
 * so the same relative path resolves to `apps/web/dist` in either case.
 */
const DEFAULT_WEB_DIST = fileURLToPath(new URL('../../web/dist', import.meta.url));

const configSchema = z
  .object({
    RC_HOST: z.string().min(1).default('127.0.0.1'),
    RC_PORT: z.coerce.number().int().min(1).max(65_535).default(4380),
    RC_WEB_ORIGIN: z
      .string()
      .default('http://localhost:5173')
      .transform((value) => value.split(',').map((origin) => origin.trim()))
      .pipe(z.array(z.url()).min(1)),
    RC_SIM_PROVIDER: z.enum(['none', 'mock', 'simbridge']).default('simbridge'),
    RC_MOCK_SCENARIO: z.enum(['flight', 'ground']).default('flight'),
    RC_MOCK_TIME_SCALE: z.coerce.number().min(1).max(10).default(1),
    RC_SIMBRIDGE_URL: z.url().default('http://127.0.0.1:8380'),
    RC_DATA_DIR: z.string().min(1).default('.data'),
    RC_WEB_DIST: z.string().min(1).default(DEFAULT_WEB_DIST),
    RC_DEV_PAIRING_CODE: z
      .string()
      .regex(/^\d{6}$/, 'must be 6 digits')
      .optional(),
    RC_MAP_TILES: z.enum(['openstreetmap', 'custom', 'none']).default('openstreetmap'),
    RC_MAP_TILE_URL: z.string().optional(),
    RC_MAP_ATTRIBUTION: z.string().default('Map data © contributors'),
    RC_MAP_MAX_ZOOM: z.coerce.number().int().min(1).max(22).default(19),
    // Ground heights of the 3D view (ADR-0025), fetched by the browser while terrain is shown.
    // Unset, they follow the base map: a setup without public tiles contacts no new server.
    RC_MAP_TERRAIN: z.enum(['terrarium', 'custom', 'none']).optional(),
    RC_MAP_TERRAIN_URL: z.string().optional(),
    RC_MAP_TERRAIN_ENCODING: z.enum(['terrarium', 'mapbox']).default('terrarium'),
    RC_MAP_TERRAIN_ATTRIBUTION: z.string().default('Terrain data © contributors'),
    RC_MAP_TERRAIN_MAX_ZOOM: z.coerce
      .number()
      .int()
      .min(1)
      .max(15)
      .default(DEFAULT_TERRAIN_MAX_ZOOM),
    RC_AIRPORT_DATA: z.enum(['overpass', 'mock', 'none']).default('overpass'),
    // One or more interpreter URLs, comma-separated, tried in turn (own instance first).
    RC_OVERPASS_URL: z
      .string()
      .default(DEFAULT_OVERPASS_ENDPOINT)
      .transform((value) =>
        value
          .split(',')
          .map((url) => url.trim())
          .filter(Boolean),
      )
      .pipe(z.array(z.url()).min(1)),
    RC_SIMBRIEF_URL: z.url().default(DEFAULT_SIMBRIEF_URL),
    // Live flight plan from the aircraft FMS through the MSFS avionics debugger (ADR-0012).
    RC_FMS_LINK: z.enum(['auto', 'on', 'off']).default('auto'),
    RC_AVIONICS_DEBUGGER_URL: z.url().default('http://127.0.0.1:19999'),
    // Online network (Phase 9, ADR-0016): the VATSIM public data, or the Mock network.
    RC_NETWORK: z.enum(['vatsim', 'mock', 'none']).default('vatsim'),
    RC_WEATHER: z.enum(['vatsim', 'mock', 'none']).default('vatsim'),
    RC_VATSIM_DATA_URL: z.url().default(DEFAULT_VATSIM_DATA_URL),
    RC_VATSIM_MAP_DATA_URL: z.url().default(DEFAULT_VATSIM_MAP_DATA_URL),
    RC_VATSIM_METAR_URL: z.url().default(DEFAULT_VATSIM_METAR_URL),
    RC_VATSIM_API_URL: z.url().default(DEFAULT_VATSIM_API_URL),
    RC_LOG_LEVEL: z
      .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
      .default('info'),
    // The API shares the PC with the simulator: below normal, the OS always runs MSFS first.
    RC_PROCESS_PRIORITY: z.enum(['below-normal', 'normal']).default('below-normal'),
  })
  .superRefine((env, ctx) => {
    for (const [setting, url] of [
      ['RC_MAP_TILES', 'RC_MAP_TILE_URL'],
      ['RC_MAP_TERRAIN', 'RC_MAP_TERRAIN_URL'],
    ] as const) {
      if (env[setting] !== 'custom') continue;
      const template = env[url];
      if (template && isValidTileTemplate(template)) continue;
      ctx.addIssue({
        code: 'custom',
        path: [url],
        message: `must be an http(s) URL template with {z}, {x} and {y} when ${setting}=custom`,
      });
    }
  });

export type SimProviderSetting = z.infer<typeof configSchema>['RC_SIM_PROVIDER'];

export type AirportDataSetting = z.infer<typeof configSchema>['RC_AIRPORT_DATA'];

export type NetworkSetting = z.infer<typeof configSchema>['RC_NETWORK'];

export interface VatsimUrls {
  readonly data: string;
  readonly mapData: string;
  readonly metar: string;
  readonly api: string;
}

export type MapTilesSetting =
  | { readonly kind: 'openstreetmap' }
  | {
      readonly kind: 'custom';
      readonly url: string;
      readonly attribution: string;
      readonly maxZoom: number;
    }
  | { readonly kind: 'none' };

export type MapTerrainSetting =
  | { readonly kind: 'terrarium' }
  | {
      readonly kind: 'custom';
      readonly url: string;
      readonly encoding: TerrainEncoding;
      readonly attribution: string;
      readonly maxZoom: number;
    }
  | { readonly kind: 'none' };

export interface AppConfig {
  readonly host: string;
  readonly port: number;
  readonly webOrigins: readonly string[];
  readonly simProvider: SimProviderSetting;
  readonly simBridgeUrl: string;
  /** Mock provider script: a full circuit, or a ground-only taxi loop (e2e). */
  readonly mockScenario: 'flight' | 'ground';
  /** Mock provider scenario seconds per real second (e2e runs the script faster). */
  readonly mockTimeScale: number;
  /** Absolute directory for persistent state (paired devices). */
  readonly dataDir: string;
  /** Absolute directory of the built web app, served when it exists. */
  readonly webDist: string;
  /** Fixed pairing code for development/e2e only. */
  readonly devPairingCode: string | null;
  readonly mapTiles: MapTilesSetting;
  /** Ground heights for the 3D view of the vertical path. */
  readonly mapTerrain: MapTerrainSetting;
  /** Airport layout provider (Phase 3). `mock` serves the Mock scenario's synthetic airport. */
  readonly airportData: AirportDataSetting;
  readonly overpassUrls: readonly string[];
  /** SimBrief OFP fetcher (Phase 5); configurable for tests or a proxy. */
  readonly simBriefUrl: string;
  /** Read the live flight plan from the aircraft FMS (`auto`: with the real simulator only). */
  readonly fmsLink: boolean;
  readonly avionicsDebuggerUrl: string;
  /** Online network data (Phase 9): VATSIM, the Mock network, or none. */
  readonly network: NetworkSetting;
  /** METAR source (Phase 9). */
  readonly weather: NetworkSetting;
  readonly vatsimUrls: VatsimUrls;
  readonly logLevel: z.infer<typeof configSchema>['RC_LOG_LEVEL'];
  /** OS scheduling priority of the API process. */
  readonly processPriority: z.infer<typeof configSchema>['RC_PROCESS_PRIORITY'];
}

export interface ConfigError {
  readonly kind: 'invalidConfig';
  readonly issues: readonly string[];
}

export function loadConfig(
  env: Readonly<Record<string, string | undefined>>,
):
  | { readonly ok: true; readonly value: AppConfig }
  | { readonly ok: false; readonly error: ConfigError } {
  const parsed = configSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
    return { ok: false, error: { kind: 'invalidConfig', issues } };
  }
  const c = parsed.data;
  return {
    ok: true,
    value: {
      host: c.RC_HOST,
      port: c.RC_PORT,
      webOrigins: c.RC_WEB_ORIGIN,
      simProvider: c.RC_SIM_PROVIDER,
      simBridgeUrl: c.RC_SIMBRIDGE_URL,
      mockScenario: c.RC_MOCK_SCENARIO,
      mockTimeScale: c.RC_MOCK_TIME_SCALE,
      dataDir: resolve(c.RC_DATA_DIR),
      webDist: resolve(c.RC_WEB_DIST),
      devPairingCode: c.RC_DEV_PAIRING_CODE ?? null,
      mapTiles:
        c.RC_MAP_TILES === 'custom' && c.RC_MAP_TILE_URL
          ? {
              kind: 'custom',
              url: c.RC_MAP_TILE_URL,
              attribution: c.RC_MAP_ATTRIBUTION,
              maxZoom: c.RC_MAP_MAX_ZOOM,
            }
          : c.RC_MAP_TILES === 'none'
            ? { kind: 'none' }
            : { kind: 'openstreetmap' },
      mapTerrain:
        c.RC_MAP_TERRAIN === 'custom' && c.RC_MAP_TERRAIN_URL
          ? {
              kind: 'custom',
              url: c.RC_MAP_TERRAIN_URL,
              encoding: c.RC_MAP_TERRAIN_ENCODING,
              attribution: c.RC_MAP_TERRAIN_ATTRIBUTION,
              maxZoom: c.RC_MAP_TERRAIN_MAX_ZOOM,
            }
          : (c.RC_MAP_TERRAIN ?? (c.RC_MAP_TILES === 'openstreetmap' ? 'terrarium' : 'none')) ===
              'terrarium'
            ? { kind: 'terrarium' }
            : { kind: 'none' },
      airportData: c.RC_AIRPORT_DATA,
      overpassUrls: c.RC_OVERPASS_URL,
      simBriefUrl: c.RC_SIMBRIEF_URL,
      fmsLink:
        c.RC_FMS_LINK === 'on' || (c.RC_FMS_LINK === 'auto' && c.RC_SIM_PROVIDER === 'simbridge'),
      avionicsDebuggerUrl: c.RC_AVIONICS_DEBUGGER_URL,
      network: c.RC_NETWORK,
      weather: c.RC_WEATHER,
      vatsimUrls: {
        data: c.RC_VATSIM_DATA_URL,
        mapData: c.RC_VATSIM_MAP_DATA_URL,
        metar: c.RC_VATSIM_METAR_URL,
        api: c.RC_VATSIM_API_URL,
      },
      logLevel: c.RC_LOG_LEVEL,
      processPriority: c.RC_PROCESS_PRIORITY,
    },
  };
}
