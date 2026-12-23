import { Router } from 'express';
import { env } from '../config/env.js';
import { getDatabaseStatus } from '../config/db.js';
import { sendSuccess } from '../utils/apiResponse.js';

const router = Router();

router.get('/', (_req, res) => {
  const db = getDatabaseStatus();

  return sendSuccess(res, {
    message: 'InningsDesk API is healthy',
    data: {
      service: 'inningsdesk-backend',
      status: 'ok',
      environment: env.nodeEnv,
      uptimeSeconds: Math.round(process.uptime()),
      database: db.status,
      timestamp: new Date().toISOString(),
    },
  });
});

export default router;
