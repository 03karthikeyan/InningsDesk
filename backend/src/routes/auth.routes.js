import { Router } from 'express';
import {
  createScorer,
  getScorers,
  login,
  logout,
  me,
  patchScorer,
  refresh,
} from '../controllers/auth.controller.js';
import { USER_ROLES } from '../constants/index.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { authRateLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  createScorerSchema,
  loginSchema,
  refreshSchema,
  scorerIdParamSchema,
  updateScorerSchema,
} from '../validators/auth.validators.js';

const router = Router();

router.post('/login', authRateLimiter, validate({ body: loginSchema }), asyncHandler(login));
router.post('/refresh', authRateLimiter, validate({ body: refreshSchema }), asyncHandler(refresh));
router.post('/logout', asyncHandler(logout));
router.get('/me', authenticate, asyncHandler(me));

// Admin-only scorer account management
router.get('/scorers', authenticate, authorize(USER_ROLES.ADMIN), asyncHandler(getScorers));
router.post(
  '/scorers',
  authenticate,
  authorize(USER_ROLES.ADMIN),
  validate({ body: createScorerSchema }),
  asyncHandler(createScorer)
);
router.patch(
  '/scorers/:id',
  authenticate,
  authorize(USER_ROLES.ADMIN),
  validate({ params: scorerIdParamSchema, body: updateScorerSchema }),
  asyncHandler(patchScorer)
);

export default router;
