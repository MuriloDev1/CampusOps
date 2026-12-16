import cors from '@fastify/cors';
import type { PrismaClient } from '@prisma/client';
import Fastify, { type FastifyInstance } from 'fastify';
import { parseCorsOrigins, type AppEnv } from './config/env.js';
import { registerErrorHandler } from './lib/errors.js';
import { prisma as defaultPrisma } from './lib/prisma.js';
import { createRealtimeHub, type RealtimeHub } from './lib/socket.js';
import { registerAuthRoutes } from './routes/auth.routes.js';
import { registerHandoffRoutes } from './routes/handoffs.routes.js';
import { registerHealthRoutes } from './routes/health.routes.js';
import { registerKnowledgeRoutes } from './routes/knowledge.routes.js';
import { registerScheduleRoutes } from './routes/schedules.routes.js';
import { registerStateRoutes } from './routes/state.routes.js';
import { registerUserRoutes } from './routes/users.routes.js';
import { ScheduleSyncWorker } from './workers/schedule-sync.worker.js';

export interface CampusOpsServerContext {
  app: FastifyInstance;
  prisma: PrismaClient;
  realtime: RealtimeHub;
  scheduleWorker: ScheduleSyncWorker;
}

export async function buildServer(
  env: AppEnv,
  prisma: PrismaClient = defaultPrisma,
): Promise<CampusOpsServerContext> {
  const app = Fastify({
    logger:
      env.NODE_ENV === 'test'
        ? false
        : {
            level: env.NODE_ENV === 'development' ? 'info' : 'warn',
          },
  });

  const corsOrigin = parseCorsOrigins(env.CORS_ORIGIN, env.NODE_ENV);

  await app.register(cors, {
    origin: corsOrigin,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    credentials: true,
  });

  // Permite requisições DELETE (ou sem payload) mesmo quando o cliente envia Content-Type: application/json com corpo vazio
  app.addContentTypeParser('application/json', { parseAs: 'string' }, (req, body, done) => {
    const raw = typeof body === 'string' ? body.trim() : '';
    if (!raw) {
      done(null, undefined);
      return;
    }
    try {
      done(null, JSON.parse(raw));
    } catch (err) {
      const parseErr = err as Error & { statusCode?: number };
      parseErr.statusCode = 400;
      done(parseErr, undefined);
    }
  });

  registerErrorHandler(app);

  const realtime = createRealtimeHub(app.server, corsOrigin, app.log);

  const scheduleWorker = new ScheduleSyncWorker({
    prisma,
    realtime,
    logger: app.log,
    config: {
      enabled: env.SCHEDULE_SYNC_ENABLED,
      sourceUrl: env.SCHEDULE_SYNC_URL,
      intervalMs: env.SCHEDULE_SYNC_INTERVAL_MS,
      timeoutMs: env.SCHEDULE_SYNC_TIMEOUT_MS,
      cookie: env.SCHEDULE_SYNC_COOKIE,
    },
  });

  registerHealthRoutes(app, prisma, scheduleWorker);
  registerAuthRoutes(app, prisma, realtime);
  registerStateRoutes(app, prisma);
  registerUserRoutes(app, prisma, realtime);
  registerHandoffRoutes(app, prisma, realtime);
  registerScheduleRoutes(app, prisma, realtime, scheduleWorker);
  registerKnowledgeRoutes(app, prisma, realtime);

  return {
    app,
    prisma,
    realtime,
    scheduleWorker,
  };
}
