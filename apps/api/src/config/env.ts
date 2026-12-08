import { z } from 'zod';

const booleanFromEnv = z
  .union([z.boolean(), z.string()])
  .optional()
  .transform((value) => {
    if (typeof value === 'boolean') return value;
    if (typeof value === 'string') {
      return ['1', 'true', 'yes', 'on'].includes(value.trim().toLowerCase());
    }
    return true;
  });

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  DATABASE_URL: z.string().min(1, 'DATABASE_URL é obrigatória'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  HOST: z.string().min(1).optional(),
  API_HOST: z.string().min(1).optional(),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  SCHEDULE_SYNC_ENABLED: booleanFromEnv,
  SCHEDULE_SYNC_URL: z.string().url().default('https://centroapoio.com.br'),
  SCHEDULE_SYNC_INTERVAL_MS: z.coerce.number().int().min(15_000).default(5 * 60 * 1000),
  SCHEDULE_SYNC_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000),
  SCHEDULE_SYNC_COOKIE: z.string().optional(),
});

export type AppEnv = Omit<z.infer<typeof envSchema>, 'API_HOST'> & {
  API_HOST: string;
};

export function loadEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Variáveis de ambiente inválidas: ${details}`);
  }
  return {
    ...parsed.data,
    API_HOST: parsed.data.API_HOST ?? parsed.data.HOST ?? '0.0.0.0',
  };
}

const DEV_LAN_ORIGIN_PATTERNS: readonly RegExp[] = [
  /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/,
  /^https?:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/,
  /^https?:\/\/10\.\d{1,3}\.\d{1,3}\.\d{1,3}(:\d+)?$/,
  /^https?:\/\/172\.(1[6-9]|2\d|3[0-1])\.\d{1,3}\.\d{1,3}(:\d+)?$/,
];

export type CorsOriginOption = boolean | string | RegExp | Array<string | RegExp>;

export function parseCorsOrigins(
  corsOrigin: string,
  nodeEnv: AppEnv['NODE_ENV'] = 'development',
): CorsOriginOption {
  const trimmed = corsOrigin.trim();
  if (trimmed === '*') {
    return true;
  }

  const origins = trimmed
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (nodeEnv !== 'production') {
    return [...origins, ...DEV_LAN_ORIGIN_PATTERNS];
  }

  if (origins.length <= 1) {
    return origins[0] ?? 'http://localhost:5173';
  }

  return origins;
}
