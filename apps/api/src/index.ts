import 'dotenv/config';
import { buildServer } from './app.js';
import { loadEnv } from './config/env.js';
import { disconnectPrisma, prisma } from './lib/prisma.js';

async function bootstrap(): Promise<void> {
  const env = loadEnv();
  const { app, realtime, scheduleWorker } = await buildServer(env, prisma);

  let shuttingDown = false;
  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;

    app.log.info({ signal }, 'Encerrando servidor CampusOps API...');
    scheduleWorker.stop();

    try {
      await realtime.close();
      await app.close();
      await disconnectPrisma();
      process.exit(0);
    } catch (error) {
      app.log.error({ err: error }, 'Erro durante o encerramento gracioso da API');
      process.exit(1);
    }
  };

  process.once('SIGINT', () => {
    void shutdown('SIGINT');
  });
  process.once('SIGTERM', () => {
    void shutdown('SIGTERM');
  });

  await app.listen({
    port: env.API_PORT,
    host: env.API_HOST,
  });

  scheduleWorker.start();
  app.log.info(
    `CampusOps API online em http://${env.API_HOST}:${env.API_PORT} (WebSocket Socket.io ativo)`,
  );
}

bootstrap().catch((error) => {
  console.error('❌ Falha fatal ao iniciar CampusOps API:', error);
  process.exit(1);
});
