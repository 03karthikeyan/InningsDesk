import { env } from './env.js';

export function buildCorsOptions() {
  const allowedOrigins = new Set(env.corsOrigins);

  return {
    origin(origin, callback) {
      // Allow non-browser clients (curl, health checks, server-to-server)
      if (!origin) {
        return callback(null, true);
      }

      if (allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      const error = new Error(`Origin not allowed by CORS: ${origin}`);
      error.statusCode = 403;
      return callback(error);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'Idempotency-Key'],
  };
}
