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
  API_HOST: z.string().min(1).default('0.0.0.0'),
  CORS_ORIGIN: z.string().min(1).default('http://localhost:5173'),
  SCHEDULE_SYNC_ENABLED: booleanFromEnv,
  SCHEDULE_SYNC_URL: z.string().url().default('https://centroapoio.com.br'),
  SCHEDULE_SYNC_INTERVAL_MS: z.coerce.number().int().min(15_000).default(5 * 60 * 1000),
  SCHEDULE_SYNC_TIMEOUT_MS: z.coerce.number().int().min(1_000).max(60_000).default(10_000),
  SCHEDULE_SYNC_COOKIE: z.string().optional(),
});

export type AppEnv = z.infer<typeof envSchema>;

export function loadEnv(): AppEnv {
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    const details = parsed.error.issues
      .map((issue) => `${issue.path.join('.')}: ${issue.message}`)
      .join('; ');
    throw new Error(`Variáveis de ambiente inválidas: ${details}`);
  }
  return parsed.data;
}

export function parseCorsOrigins(corsOrigin: string): boolean | string | string[] {
  const trimmed = corsOrigin.trim();
  if (trimmed === '*') {
    return true;
  }

  const origins = trimmed
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  if (origins.length <= 1) {
    return origins[0] ?? 'http://localhost:5173';
  }

  return origins;
}
