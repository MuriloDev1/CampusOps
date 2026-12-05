import type { PrismaClient } from '@prisma/client';
import type { FastifyInstance } from 'fastify';
import type { ScheduleSyncWorker } from '../workers/schedule-sync.worker.js';

export function registerHealthRoutes(
  app: FastifyInstance,
  prisma: PrismaClient,
  worker: ScheduleSyncWorker,
): void {
  app.get('/health', async (_request, reply) => {
    let dbStatus: 'ok' | 'error' = 'ok';
    try {
      await prisma.$queryRaw`SELECT 1`;
    } catch {
      dbStatus = 'error';
    }

    const statusCode = dbStatus === 'ok' ? 200 : 503;
    return reply.status(statusCode).send({
      status: dbStatus === 'ok' ? 'ok' : 'degraded',
      database: dbStatus,
      worker: worker.getStatus(),
      timestamp: new Date().toISOString(),
    });
  });
}
