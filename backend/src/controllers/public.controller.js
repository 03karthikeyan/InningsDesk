import {
  getPublicCommentary,
  getPublicMatch,
  getPublicScorecard,
  listLivePublicMatches,
  listPublicMatches,
} from '../services/public.service.js';
import { sendSuccess } from '../utils/apiResponse.js';

export async function listPublicMatchesHandler(req, res) {
  const result = await listPublicMatches(req.query);
  return sendSuccess(res, {
    message: 'Public matches retrieved',
    data: result,
  });
}

export async function listLiveMatchesHandler(_req, res) {
  const matches = await listLivePublicMatches();
  return sendSuccess(res, {
    message: 'Live matches retrieved',
    data: { matches },
  });
}

export async function getPublicMatchHandler(req, res) {
  const result = await getPublicMatch(req.params.publicId);
  return sendSuccess(res, {
    message: 'Public match retrieved',
    data: result,
  });
}

export async function getPublicScorecardHandler(req, res) {
  const scorecard = await getPublicScorecard(req.params.publicId);
  return sendSuccess(res, {
    message: 'Public scorecard retrieved',
    data: scorecard,
  });
}

export async function getPublicCommentaryHandler(req, res) {
  const { commentary, meta, ...rest } = await getPublicCommentary(
    req.params.publicId,
    req.query
  );
  return sendSuccess(res, {
    message: 'Public commentary retrieved',
    data: { ...rest, commentary },
    meta,
  });
}
