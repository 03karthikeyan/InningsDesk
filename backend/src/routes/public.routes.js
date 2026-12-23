import { Router } from 'express';
import {
  getPublicCommentaryHandler,
  getPublicMatchHandler,
  getPublicScorecardHandler,
  listLiveMatchesHandler,
  listPublicMatchesHandler,
} from '../controllers/public.controller.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  commentaryQuerySchema,
  publicIdParamSchema,
  publicMatchesQuerySchema,
} from '../validators/public.validators.js';

const router = Router();

router.get(
  '/matches',
  validate({ query: publicMatchesQuerySchema }),
  asyncHandler(listPublicMatchesHandler)
);
router.get('/matches/live', asyncHandler(listLiveMatchesHandler));
router.get(
  '/matches/:publicId',
  validate({ params: publicIdParamSchema }),
  asyncHandler(getPublicMatchHandler)
);
router.get(
  '/matches/:publicId/scorecard',
  validate({ params: publicIdParamSchema }),
  asyncHandler(getPublicScorecardHandler)
);
router.get(
  '/matches/:publicId/commentary',
  validate({ params: publicIdParamSchema, query: commentaryQuerySchema }),
  asyncHandler(getPublicCommentaryHandler)
);

export default router;
