import { z } from 'zod';

const configSchema = z.object({
  RC_HOST: z.string().min(1).default('127.0.0.1'),
  RC_PORT: z.coerce.number().int().min(1).max(65_535).default(4380),
  RC_WEB_ORIGIN: z
    .string()
    .default('http://localhost:5173')
    .transform((value) => value.split(',').map((origin) => origin.trim()))
    .pipe(z.array(z.url()).min(1)),
  // Phase 0 ships no provider. 'mock' and 'simbridge' are added with their implementations in Phase 1.
  RC_SIM_PROVIDER: z.enum(['none']).default('none'),
  RC_LOG_LEVEL: z
    .enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace', 'silent'])
    .default('info'),
});

export interface AppConfig {
  readonly host: string;
  readonly port: number;
  readonly webOrigins: readonly string[];
  readonly simProvider: 'none';
  readonly logLevel: z.infer<typeof configSchema>['RC_LOG_LEVEL'];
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
      logLevel: c.RC_LOG_LEVEL,
    },
  };
}
