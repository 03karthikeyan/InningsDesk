import {
  changeBowler,
  changeStriker,
  claimScorerSession,
  correctBall,
  editBallCommentary,
  endInnings,
  getScorecard,
  recordBall,
  releaseScorerSession,
  selectNextBatter,
  startInnings,
  undoLastBall,
} from '../services/scoring.service.js';
import { broadcastMatchUpdate } from '../socket/emitter.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function startInningsHandler(req, res) {
  const result = await startInnings(req.params.id, req.body, req.user);
  void broadcastMatchUpdate(result.scorecard?.match?.publicId, 'match:innings_changed', {
    inningsNumber: result.innings.inningsNumber,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: `Innings ${result.innings.inningsNumber} started`,
    data: result,
  });
}

export async function recordBallHandler(req, res) {
  const headerKey = req.get('Idempotency-Key') || undefined;
  const result = await recordBall(req.params.id, req.body, headerKey, req.user);
  if (!result.duplicate) {
    const publicId = result.scorecard?.match?.publicId;
    void broadcastMatchUpdate(publicId, 'match:ball', {
      sequence: result.ballEvent?.sequence,
    });
    if (result.scorecard?.match?.status === 'completed') {
      void broadcastMatchUpdate(publicId, 'match:ended');
    }
  }
  return sendSuccess(res, {
    statusCode: result.duplicate ? 200 : 201,
    message: result.duplicate ? 'Duplicate delivery ignored' : 'Delivery recorded',
    data: result,
  });
}

export async function undoBallHandler(req, res) {
  const result = await undoLastBall(req.params.id, req.body, req.user);
  void broadcastMatchUpdate(result.scorecard?.match?.publicId, 'match:correction', {
    action: 'undo',
    undoneSequence: result.undoneSequence,
  });
  return sendSuccess(res, {
    message: 'Last delivery undone',
    data: result,
  });
}

export async function correctBallHandler(req, res) {
  const result = await correctBall(req.params.id, req.body, req.user);
  void broadcastMatchUpdate(result.scorecard?.match?.publicId, 'match:correction', {
    action: 'correct',
  });
  return sendSuccess(res, {
    message: 'Delivery corrected',
    data: result,
  });
}

export async function changeBowlerHandler(req, res) {
  const result = await changeBowler(req.params.id, req.body, req.user);
  void broadcastMatchUpdate(result.state?.publicId, 'match:state_changed');
  return sendSuccess(res, {
    message: 'Bowler updated',
    data: result,
  });
}

export async function changeStrikerHandler(req, res) {
  const result = await changeStriker(req.params.id, req.body, req.user);
  void broadcastMatchUpdate(result.state?.publicId, 'match:state_changed');
  return sendSuccess(res, {
    message: 'Striker updated',
    data: result,
  });
}

export async function selectBatterHandler(req, res) {
  const result = await selectNextBatter(req.params.id, req.body, req.user);
  void broadcastMatchUpdate(result.state?.publicId, 'match:state_changed');
  return sendSuccess(res, {
    message: 'Next batter selected',
    data: result,
  });
}

export async function endInningsHandler(req, res) {
  const result = await endInnings(req.params.id, req.body, req.user);
  const publicId = result.scorecard?.match?.publicId;
  void broadcastMatchUpdate(publicId, 'match:innings_changed', {
    ended: true,
    inningsNumber: result.innings.inningsNumber,
  });
  if (result.scorecard?.match?.status === 'completed') {
    void broadcastMatchUpdate(publicId, 'match:ended');
  }
  return sendSuccess(res, {
    message: 'Innings ended',
    data: result,
  });
}

export async function editCommentaryHandler(req, res) {
  const result = await editBallCommentary(
    req.params.id,
    req.params.ballId,
    req.body,
    req.user
  );
  void broadcastMatchUpdate(result.publicId, 'match:correction', {
    action: 'commentary_edit',
  });
  return sendSuccess(res, {
    message: 'Commentary updated',
    data: result,
  });
}

export async function claimSessionHandler(req, res) {
  const session = await claimScorerSession(req.params.id, req.body, req.user);
  return sendSuccess(res, {
    message: 'Scorer session claimed',
    data: session,
  });
}

export async function releaseSessionHandler(req, res) {
  const result = await releaseScorerSession(req.params.id, req.body, req.user);
  return sendSuccess(res, {
    message: 'Scorer session released',
    data: result,
  });
}

export async function getScorecardHandler(req, res) {
  const scorecard = await getScorecard(req.params.id, req.user);
  return sendSuccess(res, {
    message: 'Scorecard retrieved',
    data: scorecard,
  });
}
