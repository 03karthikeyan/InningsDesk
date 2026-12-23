import { Router } from 'express';
import { USER_ROLES } from '../constants/index.js';
import {
  addPlayerHandler,
  createMatchHandler,
  endMatchHandler,
  getMatchHandler,
  getPlayersHandler,
  listMatchesHandler,
  startMatchHandler,
  updateMatchHandler,
  updatePlayerHandler,
} from '../controllers/match.controller.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import {
  addPlayerSchema,
  createMatchSchema,
  endMatchSchema,
  listMatchesQuerySchema,
  matchIdParamSchema,
  playerParamSchema,
  startMatchSchema,
  updateMatchSchema,
  updatePlayerSchema,
} from '../validators/match.validators.js';

import {
  changeBowlerHandler,
  changeStrikerHandler,
  claimSessionHandler,
  correctBallHandler,
  editCommentaryHandler,
  endInningsHandler,
  getScorecardHandler,
  recordBallHandler,
  releaseSessionHandler,
  selectBatterHandler,
  startInningsHandler,
  undoBallHandler,
} from '../controllers/scoring.controller.js';
import {
  changeBowlerSchema,
  changeStrikerSchema,
  correctBallSchema,
  editCommentaryParamSchema,
  editCommentarySchema,
  endInningsSchema,
  recordBallSchema,
  selectBatterSchema,
  startInningsSchema,
  undoSchema,
} from '../validators/scoring.validators.js';

const router = Router();

router.use(authenticate);

// Match lifecycle
router.post(
  '/',
  authorize(USER_ROLES.ADMIN),
  validate({ body: createMatchSchema }),
  asyncHandler(createMatchHandler)
);
router.get(
  '/',
  validate({ query: listMatchesQuerySchema }),
  asyncHandler(listMatchesHandler)
);
router.get(
  '/:id',
  validate({ params: matchIdParamSchema }),
  asyncHandler(getMatchHandler)
);
router.patch(
  '/:id',
  authorize(USER_ROLES.ADMIN),
  validate({ params: matchIdParamSchema, body: updateMatchSchema }),
  asyncHandler(updateMatchHandler)
);
router.post(
  '/:id/start',
  validate({ params: matchIdParamSchema, body: startMatchSchema }),
  asyncHandler(startMatchHandler)
);
router.post(
  '/:id/end',
  validate({ params: matchIdParamSchema, body: endMatchSchema }),
  asyncHandler(endMatchHandler)
);

// Player management
router.get(
  '/:id/players',
  validate({ params: matchIdParamSchema }),
  asyncHandler(getPlayersHandler)
);
router.post(
  '/:id/players',
  validate({ params: matchIdParamSchema, body: addPlayerSchema }),
  asyncHandler(addPlayerHandler)
);
router.patch(
  '/:id/players/:playerId',
  validate({ params: playerParamSchema, body: updatePlayerSchema }),
  asyncHandler(updatePlayerHandler)
);

// Scoring operations
router.post(
  '/:id/innings/start',
  validate({ params: matchIdParamSchema, body: startInningsSchema }),
  asyncHandler(startInningsHandler)
);
router.post(
  '/:id/score',
  validate({ params: matchIdParamSchema, body: recordBallSchema }),
  asyncHandler(recordBallHandler)
);
router.post(
  '/:id/undo',
  validate({ params: matchIdParamSchema, body: undoSchema }),
  asyncHandler(undoBallHandler)
);
router.post(
  '/:id/correct',
  validate({ params: matchIdParamSchema, body: correctBallSchema }),
  asyncHandler(correctBallHandler)
);
router.post(
  '/:id/change-bowler',
  validate({ params: matchIdParamSchema, body: changeBowlerSchema }),
  asyncHandler(changeBowlerHandler)
);
router.post(
  '/:id/change-striker',
  validate({ params: matchIdParamSchema, body: changeStrikerSchema }),
  asyncHandler(changeStrikerHandler)
);
router.post(
  '/:id/select-batter',
  validate({ params: matchIdParamSchema, body: selectBatterSchema }),
  asyncHandler(selectBatterHandler)
);
router.post(
  '/:id/end-innings',
  validate({ params: matchIdParamSchema, body: endInningsSchema }),
  asyncHandler(endInningsHandler)
);
router.patch(
  '/:id/balls/:ballId/commentary',
  validate({ params: editCommentaryParamSchema, body: editCommentarySchema }),
  asyncHandler(editCommentaryHandler)
);
router.get(
  '/:id/scorecard',
  validate({ params: matchIdParamSchema }),
  asyncHandler(getScorecardHandler)
);
router.post(
  '/:id/scorer-session/claim',
  validate({ params: matchIdParamSchema }),
  asyncHandler(claimSessionHandler)
);
router.post(
  '/:id/scorer-session/release',
  validate({ params: matchIdParamSchema }),
  asyncHandler(releaseSessionHandler)
);

export default router;
