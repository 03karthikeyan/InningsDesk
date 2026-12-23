import http from 'node:http';
import { createApp } from './app.js';
import { env } from './config/env.js';
import { connectDatabase, disconnectDatabase } from './config/db.js';
import { closeSocket, initializeSocket } from './socket/index.js';
import { logger } from './utils/logger.js';

async function bootstrap() {
  const app = createApp();
  const server = http.createServer(app);

  initializeSocket(server);
  if (env.jwtAccessSecretIsEphemeral) {
    logger.warn(
      'JWT secrets are not set in env; using ephemeral secrets for this process (configure JWT_ACCESS_SECRET and JWT_REFRESH_SECRET in .env)'
    );
  }
  await connectDatabase(env.mongoUri);

  server.listen(env.port, () => {
    logger.info('InningsDesk server listening', {
      port: env.port,
      environment: env.nodeEnv,
      corsOrigins: env.corsOrigins,
    });
  });

  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    logger.info('Graceful shutdown initiated', { signal });

    try {
      await closeSocket();
      await new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
      await disconnectDatabase();
      logger.info('Graceful shutdown complete');
      process.exit(0);
    } catch (error) {
      logger.error('Error during shutdown', { message: error.message });
      process.exit(1);
    }
  }

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));

  process.on('unhandledRejection', (reason) => {
    logger.error('Unhandled promise rejection', {
      message: reason instanceof Error ? reason.message : String(reason),
    });
  });
}

bootstrap().catch((error) => {
  logger.error('Fatal startup error', { message: error.message });
  process.exit(1);
});
